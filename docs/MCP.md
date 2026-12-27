# AI agents (MCP)

Notely can be read and changed by AI agents that speak the [Model Context Protocol](https://modelcontextprotocol.io) — Claude Code, Claude Desktop and other MCP clients — while the app is open on the same computer. Nothing goes through the internet and the feature is **off by default**.

## Connecting an agent

1. Open **Settings › AI agents** and turn on **Allow AI agents (MCP)**. The status changes to "On · 0 connected" and an access token is created.
2. Copy the setup for your client. The **Copy** buttons put the text on the clipboard with the real token (the page only ever shows it masked).
   - **Claude Code**: paste the command into a terminal once:
     ```
     claude mcp add notely --transport stdio --scope user --env NOTELY_MCP_TOKEN=<token> -- node "<install dir>\resources\mcp\notely-mcp.cjs"
     ```
   - **Claude Desktop**: add the copied `mcpServers` block to `claude_desktop_config.json` (Settings › Developer › Edit config) and restart Claude Desktop.
   - **Antigravity CLI (`agy`)**: paste the command into a terminal once; it writes the global `%USERPROFILE%\.gemini\config\mcp_config.json`, which the Antigravity app reads too. Check it with `/mcp` inside `agy`:
     ```
     agy mcp add -e NOTELY_MCP_TOKEN=<token> notely -- node "<install dir>\resources\mcp\notely-mcp.cjs"
     ```
   - **Antigravity app (manual)**: or add the copied `mcpServers` block to `mcp_config.json` (MCP servers › Manage › View raw config, or `.agents\mcp_config.json` in a workspace) and refresh the MCP servers. The token is written as a literal value in `env` (Antigravity does not expand `${VAR}` references there).
   - **OpenAI Codex / ChatGPT desktop** (tab ChatGPT / Codex): the Codex CLI, the Codex IDE extension and the ChatGPT desktop app's Codex share `%USERPROFILE%\.codex\config.toml` (`%CODEX_HOME%\config.toml` when that variable is set). **Configure automatically** adds or updates only Notely's tables there; the previous file is copied to `config.toml.notely-backup-<date>-<time>` first, the edit keeps comments and every other line, and it is checked by parsing the file before and after (a file that is not valid TOML, or that defines Notely as an inline table or with dotted keys, is left alone). Or copy the command or the configuration:
     ```
     codex mcp add notely --env NOTELY_MCP_TOKEN=<token> -- node "<install dir>\resources\mcp\notely-mcp.cjs"
     ```
     ```toml
     [mcp_servers.notely]
     command = "node"
     args = ["<install dir>\\resources\\mcp\\notely-mcp.cjs"]

     [mcp_servers.notely.env]
     NOTELY_MCP_TOKEN = "<token>"
     ```
     Restart Codex or the ChatGPT desktop app afterwards and check with `/mcp` inside `codex`. No OpenAI API key is involved.
   - **ChatGPT on the web**: ChatGPT in the browser runs on OpenAI's servers, so it cannot reach the named pipe. It needs a public HTTPS MCP endpoint (Notely never opens one) or OpenAI's [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels): `tunnel-client`, run by you, starts the bridge over STDIO and forwards ChatGPT's requests through an outbound HTTPS connection. It requires an OpenAI Platform organization linked to the ChatGPT workspace, the Tunnels Read + Use permissions, a tunnel created in Platform › Settings › Tunnels and a runtime API key for `tunnel-client`; Notely cannot check that eligibility, never asks for or stores the key, and only builds the commands for your tunnel ID:
     ```powershell
     $env:CONTROL_PLANE_API_KEY = "<runtime API key with Tunnels Read + Use>"
     $env:NOTELY_MCP_TOKEN = "<token>"
     tunnel-client --% init --sample sample_mcp_stdio_local --profile notely --tunnel-id tunnel_… --mcp-command "node \"<bridge, with / instead of \>\""
     tunnel-client doctor --profile notely --explain
     tunnel-client run --profile notely
     ```
     Then in ChatGPT › Plugins › Add custom MCP server choose Connection: Tunnel. The OpenAI documentation does not say whether `tunnel-client` passes its environment to the STDIO server; `tunnel-client doctor` shows it. While the tunnel runs, what ChatGPT reads goes to OpenAI's servers.
3. **Test connection** (on the token row, and in the ChatGPT / Codex tab for the token written in config.toml) starts the bridge with `node` like a client, sends `initialize` and `tools/list`, and reports: works (Node version, number of tools), Node missing or older than 18, token refused, Notely not answering, or no answer in 10 s. Each tab lists the apps connected right now by the name they sent in `initialize` (`clientInfo.name`); nothing is shown as connected otherwise.
4. Node.js 18 or later must be installed (`node` on the PATH): the client starts the bridge script with it.
5. Notely must be running for the tools to work. The bridge stays up when Notely is closed, restarted or not open yet: it lists no tools and answers tool calls with a clear "Notely is not running" error, looks for Notely again every 2 seconds, and once it is back replays the client's `initialize` and sends `notifications/tools/list_changed`, so the client reloads the tools without restarting the server. A refused token still ends the bridge.

**Regenerate** creates a new token, disconnects every agent and makes the old token useless; copy the new setup into each client afterwards.

## What agents can do

| Tool                                                         | What it does                                                                                                                                                           |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_projects`, `get_project`                               | Projects (id, name, status, number of notes)                                                                                                                           |
| `list_tasks`                                                 | A day's board (Doing/Done), a day's To do column, or every task of a project                                                                                           |
| `create_task`, `update_task`, `complete_task`, `delete_task` | Tasks; new ones go to the day's To do column (today by default), General without a project; `mood` (`excited`, `boring`, `blocked`) moves a task up or down its column |
| `list_tags`, `create_tag`                                    | The shared tags; `tags` (names) on `create_task`/`update_task` replaces a task's tags                                                                                  |
| `list_notes`, `read_note`                                    | Folders and notes of a project, Markdown content                                                                                                                       |
| `create_note`, `update_note`                                 | New Markdown note; replace or append content (a version is kept in the note history)                                                                                   |
| `rename_folder`                                              | Renames a notes folder and its directory; the notes inside keep working (names unique among siblings, case ignored)                                                    |
| `list_media`, `rename_media`                                 | Files of the folders linked in a project's Media tab (name, type, size, date); renames them in place: extension kept, nothing overwritten, moved or deleted            |
| `list_quick_notes`, `create_quick_note`                      | The quick notes beside the board                                                                                                                                       |
| `list_bookmarks`, `create_bookmark`                          | Links (metadata is only fetched from the web when `fetchMetadata` is true)                                                                                             |
| `search`                                                     | Full-text search over notes, projects, tasks and bookmarks                                                                                                             |

Changes appear in the open windows right away (`data:changed` event; an open note changed by an agent shows the editor's "changed outside Notely" prompt).

**Never reachable**: the password and API key vault, settings, backups and restore, the data folder, opening files or links, and any file outside Notely. The one exception is the folders you linked in a project's Media tab: agents can list the files there and rename them (`rename_media`), but cannot read their contents, move or delete them, or see where the folders are on disk.

## How it works

```
MCP client ──stdio──▶ node notely-mcp.cjs ──named pipe──▶ Notely main process ──▶ services
```

- `resources/mcp/notely-mcp.cjs` (shipped as `<install dir>\resources\mcp\notely-mcp.cjs`, outside the asar archive) uses only Node built-ins. It connects to `\\.\pipe\notely-mcp-<windows user>`, authenticates, then relays newline-delimited JSON-RPC between stdin/stdout and the pipe.
- `src/main/services/mcp/`:
  - `mcp-auth.ts` — token store (32 random bytes, encrypted with DPAPI through `safeStorage` in `<data>/settings/mcp-token.enc`) and the challenge–response proofs.
  - `mcp-pipe-server.ts` — the named pipe server (no TCP port), handshake, line framing (8 MB limit), at most 8 clients.
  - `mcp-protocol.ts` — the JSON-RPC/MCP subset Notely needs (`initialize`, `ping`, `tools/list`, `tools/call`); input schemas are generated from the Zod schemas.
  - `mcp-tools.ts` — the tools, each calling the same services as the IPC handlers.
  - `mcp-service.ts` — starts/stops the pipe with `settings.mcp.enabled`, builds the client setups.
- `codex-config.ts` — Notely's entry in Codex's `config.toml` (status, backup + verified edit); `mcp-connection-test.ts` — the connection test.
- IPC: `mcp:get-state`, `mcp:copy` (main writes the clipboard), `mcp:copy-tunnel`, `mcp:regenerate-token`, `mcp:list-tools`, `mcp:test-connection`, `mcp:codex-status`, `mcp:codex-configure`; events `mcp:state-changed` and `data:changed`.
- `NOTELY_MCP_PIPE` overrides the pipe path for both ends (used by the tests).

See [SECURITY.md](SECURITY.md#ai-agents-mcp) for the security design.
