# Security

## Threat model

Notely protects project credentials at rest and limits what a compromised renderer could do. It does **not** defend against malware running as the user, a compromised Windows account or an attacker with the master password. Users should validate the vault before storing production credentials.

## Electron hardening (implemented in Phase 1)

| Control                                                                                                                                                                                                                                                                                                                                                                                                                         | Where                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webviewTag: false`                                                                                                                                                                                                                                                                                                                                        | `src/main/window/main-window.ts`                                      |
| Content Security Policy (`default-src 'self'`, no remote scripts, `object-src 'none'`, `frame-ancestors 'none'`)                                                                                                                                                                                                                                                                                                                | `src/renderer/index.html`                                             |
| Navigation and redirects limited to the renderer origin; `window.open` denied, http/https/mailto handed to the default browser                                                                                                                                                                                                                                                                                                  | `src/main/security/window-security.ts`                                |
| `<webview>` attachment blocked, permission requests denied (except sanitized clipboard write and audio-only microphone capture for voice transcription)                                                                                                                                                                                                                                                                         | same                                                                  |
| DevTools disabled in production                                                                                                                                                                                                                                                                                                                                                                                                 | same                                                                  |
| Single-instance lock                                                                                                                                                                                                                                                                                                                                                                                                            | `src/main/index.ts`                                                   |
| IPC: whitelisted channels only, sender verification (main frame of our own window, dev URL or packaged `index.html`), Zod validation of input and output, error envelope without stack traces                                                                                                                                                                                                                                   | `src/main/ipc/create-handler.ts`, `src/main/security/sender.ts`       |
| Preload exposes namespaced methods only — never `ipcRenderer`, Node or generic filesystem access                                                                                                                                                                                                                                                                                                                                | `src/preload/index.ts`                                                |
| External URLs validated (`isAllowedExternalUrl`) before `shell.openExternal`; only named locations can be opened with `shell.openPath`                                                                                                                                                                                                                                                                                          | `src/shared/utils/url.ts`, `src/main/ipc/register.ts`                 |
| Logs redact query strings/fragments of blocked URLs; the logger must never receive secrets                                                                                                                                                                                                                                                                                                                                      | `src/main/utils/logger.ts`                                            |
| Atomic settings writes, corrupt-file quarantine                                                                                                                                                                                                                                                                                                                                                                                 | `src/main/services/settings/settings-service.ts`                      |
| Path-traversal guard helper for project/note paths                                                                                                                                                                                                                                                                                                                                                                              | `isInsideDirectory` in `src/main/services/storage/data-paths.ts`      |
| Secure password generator (Web Crypto, rejection sampling, no `Math.random`)                                                                                                                                                                                                                                                                                                                                                    | `src/shared/utils/password-generator.ts`                              |
| `notely-asset://` protocol serves only files inside `projects/{id}/{assets,logo,notes,originals}`; traversal segments rejected                                                                                                                                                                                                                                                                                                  | `src/main/security/asset-protocol.ts`                                 |
| Media sources: only absolute local paths chosen in a native dialog are linked (`isSafeLocalPath`: no UNC/device paths); the renderer refers to files as `{ sourceId, relativePath }` and the main process re-resolves them inside the source (`isInsideDirectory`) before `shell.openPath`/`showItemInFolder`; `notely-asset://media/…` serves image extensions only; scans skip hidden folders and never follow symbolic links | `src/main/services/media/media-service.ts`                            |
| Every note/folder path is resolved by `NotePaths` and checked with `isInsideDirectory`; titles become safe file names                                                                                                                                                                                                                                                                                                           | `src/main/services/notes/note-paths.ts`, `src/main/utils/fs-names.ts` |
| Pandoc runs through `execFile` with an argument array (never a shell); input is piped on stdin; 120 s timeout                                                                                                                                                                                                                                                                                                                   | `src/main/services/conversion/pandoc.ts`                              |
| Imported HTML is sanitised (allowlist: no scripts, frames, handlers, `javascript:` URLs) before conversion; PDF rendering uses a hidden window with JavaScript disabled                                                                                                                                                                                                                                                         | `html-sanitizer.ts`, `pdf-export.ts`                                  |
| Image uploads are size- and type-checked (25 MB, image extensions/MIME only)                                                                                                                                                                                                                                                                                                                                                    | `src/main/services/assets/asset-service.ts`                           |

Verified by `tests/unit/ipc-handler.test.ts`, `tests/unit/url.test.ts`, `tests/unit/password-generator.test.ts`, `tests/unit/data-paths.test.ts` and the e2e check that `require`, `process` and `electron` are absent from `window`.

## Vault design (implemented in Phase 5)

```
master password ──Argon2id(salt, m=64MiB, t=3, p=1)──► KEK
random DEK (32 bytes) ──AES-256-GCM(KEK, nonce)──► keyring.enc  { version, kdf params, salt, nonce, tag, wrappedDEK }
each record: meta JSON ──AES-256-GCM(DEK, nonce, AAD="<id>:meta")──► credentials.enc { kind, meta, secret }
             secret    ──AES-256-GCM(DEK, nonce, AAD="<id>:secret")─┘
optional PIN: DEK ──AES-256-GCM(Argon2id(PIN), AAD="notely-pin-dek-v1")──► safeStorage (DPAPI) ──► pin.enc
optional recovery key (160 random bits, Crockford Base32): DEK ──AES-256-GCM(Argon2id(key, m=19MiB, t=2), AAD="notely-recovery-dek-v1")──► keyring.enc { recovery }
```

- One random data-encryption key (DEK) encrypts every record; the DEK is wrapped by the key derived from the master password (KEK). Changing the master password re-wraps the DEK only.
- Random 16-byte salt, 12-byte nonces from `crypto.randomBytes`, authentication tags stored with the ciphertext, record id as additional authenticated data.
- Device-bound PIN: a copy of the DEK is wrapped by a key derived from the PIN (Argon2id, 19 MiB) and then encrypted with Electron `safeStorage` (Windows DPAPI), so the PIN is useless outside this Windows account. After 5 wrong PINs the file is deleted and the master password is required. If `safeStorage` is unavailable, PIN unlock is not offered.
- Recovery key (forgotten master password): a new vault immediately shows a random recovery key once (it can also be created or replaced later in Settings › Security while unlocked; a new key makes the old one stop working). A second copy of the DEK is wrapped by a key derived from it and stored in the keyring's `recovery` slot; the key itself is never stored, logged or kept in a renderer store, and is copied to the clipboard only through the auto-clearing clipboard guard. "Forgot your master password?" on the unlock screen takes the recovery key and a new master password: the DEK is unwrapped, re-wrapped by the new password, and every credential is kept. Attempts share the unlock throttling. Typing is forgiving (case, spaces, dashes, O→0, I/L→1).
- Vault reset (last resort, no recovery key): after typing a confirmation word the vault is deleted so a new one can be created. The keyring and credentials are first written to `vault/reset-<timestamp>.notelyvault` (still encrypted), which can be restored later with the old master password. Anyone with access to the Windows account can reset the vault, but cannot read it.
- Vault backups (`.notelyvault`) contain the keyring and credentials as stored plus the non-sensitive pointers; they open with the master password alone. Restoring verifies the password and every record before replacing anything, and removes the PIN.
- Locked index (1.9.0): so the Passwords and API keys lists can be shown while locked, `vault/index.enc` holds the names, categories, website URLs, credential types, environments and expiry dates of every entry, encrypted with `safeStorage` (DPAPI) like the PIN file. It never contains secrets, login identifiers, notes or descriptions, which still need the master password or PIN. It is rewritten on setup, unlock, create, update and delete, deleted on reset, and skipped when `safeStorage` is unavailable (the lists then wait for the unlock as before). Someone with access to the Windows account can learn which services have an entry, which is the same information the SQLite pointer table already exposed by kind and project.
- Encryption/decryption only in the main process; records decrypted individually on demand; decrypted values are never cached in the renderer or in Zustand; lock clears all keys from memory (buffers zeroed).
- Locking: manual (Ctrl+Shift+L), inactivity timeout, Windows session lock (`powerMonitor` `lock-screen`), suspend, optional minimize. Failed unlock attempts are throttled with exponential delay.
- Clipboard: copied secrets are cleared after the configured timeout only if the clipboard still contains the copied value.

## Mandatory rules checklist

- [x] Enable contextIsolation
- [x] Enable Electron sandbox
- [x] Disable nodeIntegration
- [x] Configure Content Security Policy
- [x] Prevent unauthorized navigation
- [x] Prevent arbitrary window creation
- [x] Validate all IPC requests
- [x] Never expose secrets through application logs (policy + redaction helper; enforced in code review)
- [x] Never use Math.random for passwords
- [x] Never store plaintext passwords / API keys / master passwords (verified by unit and e2e tests)
- [x] Never store secrets in LocalStorage
- [x] Never persist decrypted credentials in Zustand (the vault store holds lock state only; summaries live in page state, secrets in the revealing component)
- [x] Never include secrets in crash reports (no crash reporter is configured)
- [x] Never transmit secrets to external services (the only network use is the bookmark fetcher, which never reads the vault)
- [x] Encrypt credential metadata and sensitive identifiers (names, URLs, logins and notes are inside the sealed metadata)
- [x] Perform encryption and decryption in the Main Process
- [x] Decrypt individual records only when necessary (secrets on reveal/copy only)
- [x] Clear decrypted credentials from application state when locking (DEK zeroed, UI drops summaries)
- [x] Automatically hide revealed credentials (after 10 s and immediately on lock)
- [x] Clear sensitive clipboard content after the timeout (default 30 s) without overwriting newer content
- [x] Support encrypted backups (vault backup in Phase 5)
- [x] Restrict filesystem access to the data root (note/asset services and the asset protocol)
- [x] Sanitize imported HTML / prevent execution of imported document scripts
- [x] Prevent path traversal (`NotePaths.ensureInsideProject`, asset protocol checks)
- [x] Prevent unauthorized access to vault files (no IPC exposes vault paths; contents are ciphertext)
- [x] Exclude decrypted credentials from global search indexes (the vault is never indexed or searched)
- [x] Avoid external favicon or metadata requests containing credential information (the fetcher never touches the vault)

## Notes vs vault

Notes, tasks, projects and bookmarks are stored unencrypted. The UI states this on the vault pages and in Settings › Security.

## Bookmark metadata retrieval (Phase 4)

- Runs only in the main process; the renderer never fetches remote pages.
- Only `http:`/`https:`; URLs with embedded credentials are refused.
- The host is resolved with DNS first and every address must be public. Loopback, `0.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16` (cloud metadata), `100.64/10`, multicast/reserved, IPv6 loopback, link-local, unique-local and IPv4-mapped private addresses are refused, as are `localhost`, `*.localhost` and `*.local`.
- Redirects are followed manually (max 5) and each hop is validated again.
- 10 s timeout, 2 MB HTML limit, 512 KB favicon limit, image content types only.
- HTML is parsed with Cheerio with scripting disabled; nothing from the page is executed or rendered as HTML.
- Favicons are stored as `{bookmarkId}.{ext}` and served by the asset protocol only when the name matches that pattern and stays inside `favicons/`.
- Metadata failures are logged without the URL query string or page content and the bookmark is still saved.

## Backups and restore (Phase 6)

- Backups contain the vault files exactly as stored (still encrypted); no secret is decrypted to build a backup.
- Restore validates the archive before touching anything: manifest format, presence of the database, and every entry name (no absolute paths, drive letters, backslashes or `..`; only known top-level folders). Extraction re-checks that each target stays inside the staging folder.
- A safety backup of the current data is always created before a restore is staged; the restore is applied on the next start, before the database is opened.
- Moving the data directory copies data with a consistent SQLite snapshot and leaves the original folder untouched.

## Independent security review (Phase 7)

A separate review of the finished app produced ten findings. All were addressed:

| #   | Finding                                                                                                       | Resolution                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Renderer could set `backup.location` to a UNC path, URI or executable and then open it or write backups there | Location removed from the renderer settings schema; set only via native dialog; local-drive check before every use                                                                                                         |
| 2   | `backup:restore` / `vault:import-backup` accepted renderer paths                                              | Restore by listed backup name or dialog; vault import uses the file picked in the main process                                                                                                                             |
| 3   | Vault import possible while locked; crafted KDF parameters could exhaust memory                               | Import requires an unlocked vault (fresh installs excepted) and snapshots the old vault; KDF bounds; PIN removal requires unlock                                                                                           |
| 4   | Pandoc export could embed local or network files referenced by images                                         | Export sanitiser keeps only data URIs and project-relative images; strips active raw HTML                                                                                                                                  |
| 5   | DNS rebinding between the SSRF check and the request; IPv6/IPv4 gaps                                          | Connect-time validated lookup on `node:http(s)`; full range list                                                                                                                                                           |
| 6   | Window could navigate to any `file://` page                                                                   | Exact renderer file only; drops never navigate; hardening fuses (the file-protocol privilege fuse stays on because the renderer loads ES modules from `file://`)                                                           |
| 7   | Unlock throttling reset by relaunch; concurrent PIN attempts                                                  | Throttle state persisted; attempts serialised                                                                                                                                                                              |
| 8   | Dev `connect-src` in production CSP; raw `originals/` served                                                  | Production CSP rewritten at build; `originals/` not served; `nosniff` + sandbox CSP on assets                                                                                                                              |
| 9   | Derived keys may remain in WASM memory after lock                                                             | Accepted risk: only exploitable by an attacker able to read process memory, who could also read the unlocked data key; documented here                                                                                     |
| 10  | Every window trusted for IPC                                                                                  | Only the ids of the windows Notely creates for its renderer are trusted: the main window and, since v1.15.0, the floating quick note window (same renderer, same hardening); helper windows such as the PDF export are not |

Residual risks: the installer is not code-signed; anyone with access to the unlocked Windows session and the running app can read unlocked vault entries; notes, tasks, projects and bookmarks are stored unencrypted by design.

## Automatic updates (1.1.0)

- The only additional network use: the main process downloads `latest.yml` and, when the user agrees, the installer from `https://github.com/leddemotta/notely/releases`. No identifiers, settings or data are sent. Automatic checks can be turned off in Settings › About.
- electron-updater verifies the downloaded installer against the SHA-512 in `latest.yml` (HTTPS). The installer is not code-signed, so a compromised GitHub account could publish a malicious update: protect the account with 2FA and keep release rights limited.
- Release notes are converted to plain text in the main process and rendered as text.

## Voice transcription (1.9.0)

- Speech-to-text runs entirely on this computer: `@huggingface/transformers` with the `onnx-community/whisper-base` ONNX model in the main process (CPU). No audio or text leaves the machine; no account or API key exists.
- The only network access is the one-time model download from the Hugging Face CDN into `<userData>/models/whisper` (about 150 MB, resumable by retrying). After that the feature works offline. The download is made by the main process, not the renderer (`connect-src 'self'` stays).
- The renderer asks for the microphone with `getUserMedia({ audio: true })`; the permission handlers grant `media` requests for audio only. The audio is tapped as 16 kHz PCM through Web Audio, kept in memory only for the current segment (a few seconds, cut at pauses), sent over the typed IPC channel `speech:transcribe` (Zod: `Float32Array`, max 15 minutes) and discarded once transcribed. Nothing is written to disk, logged (only the duration and character count are logged) or added to the FTS index until the user keeps the text in a note or task.
