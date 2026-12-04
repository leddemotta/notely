import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  apiKeyMetaSchema,
  createVaultEntryInputSchema,
  masterPasswordSchema,
  passwordMetaSchema,
  pinSchema,
  toIndexEntry,
  updateVaultEntryInputSchema,
  vaultIndexEntrySchema,
  type CreateVaultEntryInput,
  type UpdateVaultEntryInput,
  type VaultEntrySummary,
  type VaultIndex,
  type VaultIndexEntry,
  type VaultStateEvent,
  type VaultStatus
} from '@shared/schemas/vault'
import type { VaultEntryKind } from '@main/database/schemas/vault'
import type { VaultRepository } from '@main/repositories/vault-repository'
import { readJsonFile, writeJsonFileAtomic } from '@main/utils/atomic-file'
import { logger } from '@main/utils/logger'
import {
  MASTER_KDF_COST,
  PIN_KDF_COST,
  RECOVERY_KDF_COST,
  VaultCryptoError,
  deriveKey,
  kdfParamsSchema,
  newKdfParams,
  newRecoveryKey,
  normalizeRecoveryKey,
  open,
  openText,
  randomKey,
  seal,
  sealText,
  sealedSchema,
  wipe,
  type KdfCost
} from './vault-crypto'
import { ClipboardGuard, type ClipboardAccess } from './clipboard-guard'

/**
 * The encrypted vault (API keys and passwords).
 *
 * Files (all JSON, all values encrypted):
 *   keyring.enc      KDF parameters + the data key (DEK) wrapped by the master-password key (KEK)
 *   credentials.enc  one entry per record: { kind, meta: Sealed, secret: Sealed }
 *   pin.enc          optional: DEK wrapped by a PIN-derived key, then by Windows DPAPI (safeStorage)
 *
 * The keyring may also hold a recovery slot: the same DEK wrapped by a key derived from a random
 * recovery key shown to the user once. It lets a user who forgot the master password set a new one
 * without losing anything. Without it, the only way back in is `reset` (credentials are lost, an
 * encrypted copy is kept as `reset-<timestamp>.notelyvault`).
 *
 * The DEK only lives in this process while unlocked and is zeroed on lock. Record metadata and
 * secrets are sealed separately (AAD = `<id>:meta` / `<id>:secret`) so listing never decrypts a
 * secret; secrets are decrypted one at a time on reveal/copy.
 */

export const KEYRING_FILE = 'keyring.enc'
export const CREDENTIALS_FILE = 'credentials.enc'
export const PIN_FILE = 'pin.enc'
export const THROTTLE_FILE = 'throttle.json'
/** Names and categories under device-bound encryption, so lists show while the vault is locked. */
export const INDEX_FILE = 'index.enc'

const indexFileSchema = z.object({
  format: z.literal('notely-index'),
  version: z.literal(1),
  protected: z.string()
})

const throttleSchema = z.object({
  failures: z.number().int().nonnegative(),
  nextAttemptAt: z.number().nonnegative()
})

const DEK_AAD = 'notely-dek-v1'
const PIN_AAD = 'notely-pin-dek-v1'
const RECOVERY_AAD = 'notely-recovery-dek-v1'
export const MAX_PIN_FAILURES = 5

const keyringSchema = z.object({
  format: z.literal('notely-keyring'),
  version: z.literal(1),
  kdf: kdfParamsSchema,
  wrappedKey: sealedSchema,
  /** Optional recovery slot (added in 1.1.6; older keyrings simply do not have it). */
  recovery: z
    .object({ kdf: kdfParamsSchema, wrappedKey: sealedSchema, createdAt: z.number() })
    .optional(),
  createdAt: z.number(),
  updatedAt: z.number()
})
type Keyring = z.infer<typeof keyringSchema>

const recordSchema = z.object({
  kind: z.enum(['api_key', 'password']),
  meta: sealedSchema,
  secret: sealedSchema,
  createdAt: z.number(),
  updatedAt: z.number()
})
type StoredRecord = z.infer<typeof recordSchema>

const credentialsSchema = z.object({
  format: z.literal('notely-credentials'),
  version: z.literal(1),
  records: z.record(z.string(), recordSchema)
})
type Credentials = z.infer<typeof credentialsSchema>

const pinFileSchema = z.object({
  format: z.literal('notely-pin'),
  version: z.literal(1),
  kdf: kdfParamsSchema,
  /** base64 of safeStorage.encryptString(JSON.stringify(Sealed DEK)). */
  protected: z.string().min(1),
  failures: z.number().int().nonnegative()
})

export const backupFileSchema = z.object({
  format: z.literal('notely-vault-backup'),
  version: z.literal(1),
  createdAt: z.number(),
  keyring: keyringSchema,
  credentials: credentialsSchema,
  entries: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['api_key', 'password']),
      projectId: z.string().nullable()
    })
  )
})
export type VaultBackup = z.infer<typeof backupFileSchema>

/** Device-bound encryption (Electron safeStorage / DPAPI), injectable for tests. */
export interface DeviceProtection {
  isAvailable(): Promise<boolean>
  encrypt(plain: string): Promise<Buffer>
  decrypt(data: Buffer): Promise<string>
}

export interface VaultSecurityOptions {
  autoLockTimeoutMinutes: number
  clipboardTimeoutSeconds: number
}

export type VaultErrorCode =
  | 'NOT_INITIALIZED'
  | 'ALREADY_INITIALIZED'
  | 'LOCKED'
  | 'INVALID_PASSWORD'
  | 'INVALID_PIN'
  | 'INVALID_RECOVERY_KEY'
  | 'PIN_UNAVAILABLE'
  | 'PIN_DISABLED'
  | 'THROTTLED'
  | 'NOT_FOUND'
  | 'INVALID'
  | 'CORRUPTED'

export class VaultError extends Error {
  constructor(
    readonly code: VaultErrorCode,
    message: string,
    readonly retryAfterMs = 0
  ) {
    super(message)
    this.name = 'VaultError'
  }
}

export interface VaultServiceOptions {
  directory: string
  repository: VaultRepository
  device: DeviceProtection
  clipboard: ClipboardAccess
  security: () => VaultSecurityOptions
  masterKdf?: KdfCost
  pinKdf?: KdfCost
  recoveryKdf?: KdfCost
  now?: () => number
}

type Listener = (event: VaultStateEvent) => void

/** Exponential delay after repeated failures: none for the first 3, then 1 s, 2 s, 4 s … 60 s. */
export function failureDelayMs(failures: number): number {
  if (failures < 3) return 0
  return Math.min(1000 * 2 ** (failures - 3), 60_000)
}

export class VaultService {
  private dek: Buffer | null = null
  private keyring: Keyring | null = null
  private credentials: Credentials = emptyCredentials()
  /** Device-decrypted copy of the non-sensitive index; null when unavailable. */
  private index: VaultIndexEntry[] | null = null
  private pinEnabled = false
  private deviceAvailable = false
  private failures = 0
  private nextAttemptAt = 0
  private lastActivity = 0
  private timer: NodeJS.Timeout | null = null
  private writeChain: Promise<void> = Promise.resolve()
  private attemptChain: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<Listener>()
  private readonly clipboard: ClipboardGuard
  private readonly now: () => number

  constructor(private readonly options: VaultServiceOptions) {
    this.now = options.now ?? Date.now
    this.clipboard = new ClipboardGuard(options.clipboard)
  }

  private file(name: string): string {
    return join(this.options.directory, name)
  }

  /** Reads the keyring/credentials files. Never decrypts anything. */
  async init(): Promise<void> {
    await fs.mkdir(this.options.directory, { recursive: true })
    this.deviceAvailable = await this.options.device.isAvailable().catch(() => false)
    const rawKeyring = await readJsonFile(this.file(KEYRING_FILE))
    if (rawKeyring !== undefined) {
      const parsed = keyringSchema.safeParse(rawKeyring)
      if (!parsed.success) throw new VaultError('CORRUPTED', 'The vault keyring is damaged')
      this.keyring = parsed.data
    }
    const rawCredentials = await readJsonFile(this.file(CREDENTIALS_FILE))
    if (rawCredentials !== undefined) {
      const parsed = credentialsSchema.safeParse(rawCredentials)
      if (!parsed.success)
        throw new VaultError('CORRUPTED', 'The vault credentials file is damaged')
      this.credentials = parsed.data
    }
    const rawPin = await readJsonFile(this.file(PIN_FILE))
    this.pinEnabled = rawPin !== undefined && pinFileSchema.safeParse(rawPin).success
    this.index = this.keyring ? await this.readIndex() : null
    // Throttling survives restarts so relaunching the app does not reset the delay.
    const throttle = throttleSchema.safeParse(
      await readJsonFile(this.file(THROTTLE_FILE)).catch(() => undefined)
    )
    if (throttle.success) {
      this.failures = throttle.data.failures
      this.nextAttemptAt = throttle.data.nextAttemptAt
    }
  }

  /** Runs unlock-type operations one at a time so concurrent attempts cannot bypass limits. */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.attemptChain.then(task, task)
    this.attemptChain = run.catch(() => undefined)
    return run
  }

  private saveThrottle(): Promise<void> {
    const state = { failures: this.failures, nextAttemptAt: this.nextAttemptAt }
    return this.persist(() =>
      state.failures === 0
        ? fs.rm(this.file(THROTTLE_FILE), { force: true })
        : writeJsonFileAtomic(this.file(THROTTLE_FILE), state)
    ).catch(() => undefined)
  }

  // ---- State ----

  get isUnlocked(): boolean {
    return this.dek !== null
  }

  status(): VaultStatus {
    return {
      initialized: this.keyring !== null,
      locked: this.dek === null,
      pinEnabled: this.pinEnabled && this.deviceAvailable,
      pinAvailable: this.deviceAvailable,
      retryAfterMs: Math.max(0, this.nextAttemptAt - this.now()),
      recoveryKeyEnabled: this.keyring?.recovery !== undefined
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(reason: VaultStateEvent['reason']): void {
    const event = { ...this.status(), reason }
    for (const listener of this.listeners) listener(event)
  }

  /** Records user activity (resets the inactivity timer). */
  touch(): void {
    this.lastActivity = this.now()
  }

  /** Starts the inactivity watchdog (checks every `intervalMs`). */
  startAutoLock(intervalMs = 15_000): void {
    this.stopAutoLock()
    this.timer = setInterval(() => this.checkInactivity(), intervalMs)
    this.timer.unref?.()
  }

  stopAutoLock(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  checkInactivity(): void {
    if (!this.dek) return
    const timeoutMs = this.options.security().autoLockTimeoutMinutes * 60_000
    if (this.now() - this.lastActivity >= timeoutMs) this.lock('timeout')
  }

  lock(reason: VaultStateEvent['reason'] = 'manual'): VaultStatus {
    const wasUnlocked = this.dek !== null
    wipe(this.dek)
    this.dek = null
    void this.clipboard.clearNow()
    if (wasUnlocked) {
      logger.info('Vault locked', { reason })
      this.emit(reason)
    }
    return this.status()
  }

  dispose(): void {
    this.stopAutoLock()
    this.lock('manual')
    this.clipboard.dispose()
  }

  // ---- Setup / unlock ----

  async setup(masterPassword: string): Promise<VaultStatus> {
    if (this.keyring) throw new VaultError('ALREADY_INITIALIZED', 'The vault already exists')
    const password = masterPasswordSchema.parse(masterPassword)
    const dek = randomKey()
    const kdf = newKdfParams(this.options.masterKdf ?? MASTER_KDF_COST)
    const kek = await deriveKey(password, kdf)
    try {
      const now = this.now()
      const keyring: Keyring = {
        format: 'notely-keyring',
        version: 1,
        kdf,
        wrappedKey: seal(kek, dek, DEK_AAD),
        createdAt: now,
        updatedAt: now
      }
      this.credentials = emptyCredentials()
      await this.persist(async () => {
        await writeJsonFileAtomic(this.file(CREDENTIALS_FILE), this.credentials)
        await writeJsonFileAtomic(this.file(KEYRING_FILE), keyring)
      })
      this.keyring = keyring
    } finally {
      wipe(kek)
    }
    this.dek = dek
    this.touch()
    await this.writeIndex()
    logger.info('Vault created')
    this.emit('setup')
    return this.status()
  }

  private assertCanAttempt(): void {
    const wait = this.nextAttemptAt - this.now()
    if (wait > 0) throw new VaultError('THROTTLED', 'Too many attempts. Wait and try again.', wait)
  }

  private async registerFailure(): Promise<number> {
    this.failures += 1
    this.nextAttemptAt = this.now() + failureDelayMs(this.failures)
    await this.saveThrottle()
    return Math.max(0, this.nextAttemptAt - this.now())
  }

  private async registerSuccess(
    dek: Buffer,
    reason: VaultStateEvent['reason']
  ): Promise<VaultStatus> {
    if (this.failures > 0) {
      this.failures = 0
      this.nextAttemptAt = 0
      await this.saveThrottle()
    }
    wipe(this.dek)
    this.dek = dek
    this.touch()
    // Vaults created before the index existed get one on their first unlock.
    await this.writeIndex()
    logger.info('Vault unlocked')
    this.emit(reason)
    return this.status()
  }

  private async unwrapWithPassword(keyring: Keyring, password: string): Promise<Buffer | null> {
    const kek = await deriveKey(password, keyring.kdf)
    try {
      return open(kek, keyring.wrappedKey, DEK_AAD)
    } catch (error) {
      if (error instanceof VaultCryptoError) return null
      throw error
    } finally {
      wipe(kek)
    }
  }

  unlock(masterPassword: string): Promise<VaultStatus> {
    return this.exclusive(() => this.doUnlock(masterPassword))
  }

  private async doUnlock(masterPassword: string): Promise<VaultStatus> {
    if (!this.keyring) throw new VaultError('NOT_INITIALIZED', 'Create the vault first')
    if (this.dek) return this.status()
    this.assertCanAttempt()
    const dek = await this.unwrapWithPassword(this.keyring, masterPassword)
    if (!dek) {
      const wait = await this.registerFailure()
      logger.warn('Vault unlock failed', { failures: this.failures })
      throw new VaultError('INVALID_PASSWORD', 'Wrong master password', wait)
    }
    return this.registerSuccess(dek, 'unlock')
  }

  unlockWithPin(pin: string): Promise<VaultStatus> {
    return this.exclusive(() => this.doUnlockWithPin(pin))
  }

  private async doUnlockWithPin(pin: string): Promise<VaultStatus> {
    if (!this.keyring) throw new VaultError('NOT_INITIALIZED', 'Create the vault first')
    if (this.dek) return this.status()
    if (!this.deviceAvailable) {
      throw new VaultError('PIN_UNAVAILABLE', 'PIN unlock is not available on this device')
    }
    const raw = await readJsonFile(this.file(PIN_FILE))
    const parsed = pinFileSchema.safeParse(raw)
    if (!parsed.success) {
      this.pinEnabled = false
      throw new VaultError('PIN_DISABLED', 'PIN unlock is not configured')
    }
    this.assertCanAttempt()
    const pinFile = parsed.data
    let dek: Buffer | null = null
    if (pinSchema.safeParse(pin).success) {
      const pinKey = await deriveKey(pin, pinFile.kdf)
      try {
        const inner = sealedSchema.parse(
          JSON.parse(await this.options.device.decrypt(Buffer.from(pinFile.protected, 'base64')))
        )
        dek = open(pinKey, inner, PIN_AAD)
      } catch {
        dek = null
      } finally {
        wipe(pinKey)
      }
    }
    if (!dek) {
      const failures = pinFile.failures + 1
      const wait = await this.registerFailure()
      if (failures >= MAX_PIN_FAILURES) {
        await this.removePinFile()
        logger.warn('PIN disabled after repeated failures')
        throw new VaultError('PIN_DISABLED', 'Too many wrong PINs. Use the master password.', wait)
      }
      await this.persist(() => writeJsonFileAtomic(this.file(PIN_FILE), { ...pinFile, failures }))
      throw new VaultError('INVALID_PIN', 'Wrong PIN', wait)
    }
    if (pinFile.failures > 0) {
      await this.persist(() =>
        writeJsonFileAtomic(this.file(PIN_FILE), { ...pinFile, failures: 0 })
      )
    }
    return this.registerSuccess(dek, 'unlock')
  }

  changeMasterPassword(current: string, next: string): Promise<void> {
    return this.exclusive(() => this.doChangeMasterPassword(current, next))
  }

  private async doChangeMasterPassword(current: string, next: string): Promise<void> {
    const keyring = this.requireKeyring()
    this.requireDek()
    const nextPassword = masterPasswordSchema.parse(next)
    this.assertCanAttempt()
    const dek = await this.unwrapWithPassword(keyring, current)
    if (!dek) {
      const wait = await this.registerFailure()
      throw new VaultError('INVALID_PASSWORD', 'The current master password is wrong', wait)
    }
    const kdf = newKdfParams(this.options.masterKdf ?? MASTER_KDF_COST)
    const kek = await deriveKey(nextPassword, kdf)
    try {
      const updated: Keyring = {
        ...keyring,
        kdf,
        wrappedKey: seal(kek, dek, DEK_AAD),
        updatedAt: this.now()
      }
      await this.persist(() => writeJsonFileAtomic(this.file(KEYRING_FILE), updated))
      this.keyring = updated
      this.failures = 0
      this.nextAttemptAt = 0
      logger.info('Master password changed')
    } finally {
      wipe(kek)
      wipe(dek)
    }
  }

  // ---- Recovery ----

  /**
   * Creates a recovery key for the unlocked vault (replacing any previous one, which stops
   * working). The key is returned once, to be shown to the user; only its wrapped DEK is stored.
   */
  createRecoveryKey(): Promise<string> {
    return this.exclusive(async () => {
      const dek = this.requireDek()
      const keyring = this.requireKeyring()
      const recoveryKey = newRecoveryKey()
      const kdf = newKdfParams(this.options.recoveryKdf ?? RECOVERY_KDF_COST)
      const key = await deriveKey(normalizeRecoveryKey(recoveryKey)!, kdf)
      try {
        const now = this.now()
        const updated: Keyring = {
          ...keyring,
          recovery: { kdf, wrappedKey: seal(key, dek, RECOVERY_AAD), createdAt: now },
          updatedAt: now
        }
        await this.persist(() => writeJsonFileAtomic(this.file(KEYRING_FILE), updated))
        this.keyring = updated
      } finally {
        wipe(key)
      }
      this.touch()
      logger.info('Vault recovery key created')
      this.emit('recovery')
      return recoveryKey
    })
  }

  /** Forgotten master password: the recovery key unlocks the vault and sets a new password. */
  recover(recoveryKey: string, newPassword: string): Promise<VaultStatus> {
    return this.exclusive(() => this.doRecover(recoveryKey, newPassword))
  }

  private async doRecover(recoveryKey: string, newPassword: string): Promise<VaultStatus> {
    const keyring = this.requireKeyring()
    if (!keyring.recovery) throw new VaultError('INVALID', 'This vault has no recovery key')
    const password = masterPasswordSchema.parse(newPassword)
    this.assertCanAttempt()
    const canonical = normalizeRecoveryKey(recoveryKey)
    let dek: Buffer | null = null
    if (canonical) {
      const key = await deriveKey(canonical, keyring.recovery.kdf)
      try {
        dek = open(key, keyring.recovery.wrappedKey, RECOVERY_AAD)
      } catch (error) {
        if (!(error instanceof VaultCryptoError)) throw error
      } finally {
        wipe(key)
      }
    }
    if (!dek) {
      const wait = await this.registerFailure()
      logger.warn('Vault recovery failed', { failures: this.failures })
      throw new VaultError('INVALID_RECOVERY_KEY', 'Wrong recovery key', wait)
    }
    const kdf = newKdfParams(this.options.masterKdf ?? MASTER_KDF_COST)
    const kek = await deriveKey(password, kdf)
    try {
      const updated: Keyring = {
        ...keyring,
        kdf,
        wrappedKey: seal(kek, dek, DEK_AAD),
        updatedAt: this.now()
      }
      await this.persist(() => writeJsonFileAtomic(this.file(KEYRING_FILE), updated))
      this.keyring = updated
    } catch (error) {
      wipe(dek)
      throw error
    } finally {
      wipe(kek)
    }
    logger.info('Vault recovered with the recovery key; master password replaced')
    return this.registerSuccess(dek, 'recovery')
  }

  /**
   * Last resort when the master password is forgotten and there is no recovery key: deletes the
   * vault so a new one can be created. The current encrypted files are first saved as
   * `reset-<timestamp>.notelyvault` (restorable with the old master password if it is remembered).
   */
  reset(): Promise<{ status: VaultStatus; backupFile: string }> {
    return this.exclusive(async () => {
      const keyring = this.requireKeyring()
      const snapshot: VaultBackup = {
        format: 'notely-vault-backup',
        version: 1,
        createdAt: this.now(),
        keyring,
        credentials: this.credentials,
        entries: this.options.repository
          .list()
          .filter((row) => this.credentials.records[row.id] !== undefined)
          .map((row) => ({ id: row.id, kind: row.kind, projectId: row.projectId }))
      }
      const backupPath = this.file(`reset-${this.now()}.notelyvault`)
      const records = Object.keys(this.credentials.records).length
      await this.persist(async () => {
        await writeJsonFileAtomic(backupPath, snapshot)
        // Keyring first: without it the vault reads as "not created", whatever else remains.
        await fs.rm(this.file(KEYRING_FILE), { force: true })
        await fs.rm(this.file(CREDENTIALS_FILE), { force: true })
        await fs.rm(this.file(PIN_FILE), { force: true })
        await fs.rm(this.file(THROTTLE_FILE), { force: true })
        await fs.rm(this.file(INDEX_FILE), { force: true })
      })
      this.options.repository.replaceAll([])
      wipe(this.dek)
      this.dek = null
      void this.clipboard.clearNow()
      this.keyring = null
      this.index = null
      this.credentials = emptyCredentials()
      this.pinEnabled = false
      this.failures = 0
      this.nextAttemptAt = 0
      logger.warn('Vault reset', { records })
      this.emit('reset')
      return { status: this.status(), backupFile: basename(backupPath) }
    })
  }

  // ---- PIN ----

  async enablePin(pin: string): Promise<VaultStatus> {
    const dek = this.requireDek()
    if (!this.deviceAvailable) {
      throw new VaultError('PIN_UNAVAILABLE', 'PIN unlock is not available on this device')
    }
    const value = pinSchema.parse(pin)
    const kdf = newKdfParams(this.options.pinKdf ?? PIN_KDF_COST)
    const pinKey = await deriveKey(value, kdf)
    try {
      const inner = seal(pinKey, dek, PIN_AAD)
      const protectedValue = (await this.options.device.encrypt(JSON.stringify(inner))).toString(
        'base64'
      )
      await this.persist(() =>
        writeJsonFileAtomic(this.file(PIN_FILE), {
          format: 'notely-pin',
          version: 1,
          kdf,
          protected: protectedValue,
          failures: 0
        })
      )
      this.pinEnabled = true
    } finally {
      wipe(pinKey)
    }
    this.touch()
    return this.status()
  }

  async disablePin(): Promise<VaultStatus> {
    this.requireDek()
    await this.removePinFile()
    return this.status()
  }

  private async removePinFile(): Promise<void> {
    await this.persist(() => fs.rm(this.file(PIN_FILE), { force: true }))
    this.pinEnabled = false
  }

  // ---- Records ----

  list(): VaultEntrySummary[] {
    const dek = this.requireDek()
    const pointers = new Map(this.options.repository.list().map((row) => [row.id, row]))
    const result: VaultEntrySummary[] = []
    for (const [id, record] of Object.entries(this.credentials.records)) {
      const meta = JSON.parse(openText(dek, record.meta, `${id}:meta`)) as unknown
      const base = {
        id,
        projectId: pointers.get(id)?.projectId ?? null,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt
      }
      if (record.kind === 'api_key') {
        result.push({ ...apiKeyMetaSchema.parse(meta), ...base, kind: 'api_key' })
      } else {
        result.push({ ...passwordMetaSchema.parse(meta), ...base, kind: 'password' })
      }
    }
    return result.sort((a, b) => a.name.localeCompare(b.name))
  }

  async create(input: CreateVaultEntryInput): Promise<VaultEntrySummary> {
    const dek = this.requireDek()
    const data = createVaultEntryInputSchema.parse(input)
    const { kind, projectId, secret, ...meta } = data
    const id = randomUUID()
    this.assertProject(projectId)
    const now = this.now()
    const record: StoredRecord = {
      kind,
      meta: sealText(dek, JSON.stringify(meta), `${id}:meta`),
      secret: sealText(dek, secret, `${id}:secret`),
      createdAt: now,
      updatedAt: now
    }
    await this.saveRecords({ ...this.credentials.records, [id]: record })
    this.options.repository.insert({ id, kind, projectId })
    await this.writeIndex()
    this.touch()
    return this.summary(id)
  }

  async update(input: UpdateVaultEntryInput): Promise<VaultEntrySummary> {
    const dek = this.requireDek()
    const { id, record: data } = updateVaultEntryInputSchema.parse(input)
    const current = this.credentials.records[id]
    if (!current) throw new VaultError('NOT_FOUND', 'Credential not found')
    if (current.kind !== data.kind)
      throw new VaultError('INVALID', 'The credential type cannot change')
    const { kind, projectId, secret, ...meta } = data
    this.assertProject(projectId)
    const record: StoredRecord = {
      kind,
      meta: sealText(dek, JSON.stringify(meta), `${id}:meta`),
      secret: secret !== undefined ? sealText(dek, secret, `${id}:secret`) : current.secret,
      createdAt: current.createdAt,
      updatedAt: this.now()
    }
    await this.saveRecords({ ...this.credentials.records, [id]: record })
    if (this.options.repository.get(id)) this.options.repository.update(id, projectId)
    else this.options.repository.insert({ id, kind, projectId })
    await this.writeIndex()
    this.touch()
    return this.summary(id)
  }

  async delete(id: string): Promise<void> {
    this.requireDek()
    if (!this.credentials.records[id]) throw new VaultError('NOT_FOUND', 'Credential not found')
    const records = { ...this.credentials.records }
    delete records[id]
    await this.saveRecords(records)
    this.options.repository.delete(id)
    await this.writeIndex()
    this.touch()
  }

  // ---- Index (readable while locked) ----

  /**
   * Names, categories and types of every entry. Unlocked, it is derived from the records; locked,
   * it comes from `index.enc`, which only this Windows account can decrypt. Never contains login
   * identifiers, notes, descriptions or secrets.
   */
  listIndex(): VaultIndex {
    if (this.dek) return { available: true, entries: this.list().map(toIndexEntry) }
    if (!this.keyring || this.index === null) return { available: false, entries: [] }
    return { available: true, entries: this.index }
  }

  private async readIndex(): Promise<VaultIndexEntry[] | null> {
    if (!this.deviceAvailable) return null
    const raw = await readJsonFile(this.file(INDEX_FILE)).catch(() => undefined)
    const file = indexFileSchema.safeParse(raw)
    if (!file.success) return null
    try {
      const plain = await this.options.device.decrypt(Buffer.from(file.data.protected, 'base64'))
      const entries = z.array(vaultIndexEntrySchema).safeParse(JSON.parse(plain))
      return entries.success ? entries.data : null
    } catch (error) {
      logger.warn('Vault index unreadable; it is rebuilt on the next unlock', {
        error: error instanceof Error ? error.message : String(error)
      })
      return null
    }
  }

  /** Rewrites the index from the decrypted records; a no-op without device protection. */
  private async writeIndex(): Promise<void> {
    if (!this.deviceAvailable || !this.dek) return
    try {
      const entries = this.list().map(toIndexEntry)
      const protectedValue = (await this.options.device.encrypt(JSON.stringify(entries))).toString(
        'base64'
      )
      await this.persist(() =>
        writeJsonFileAtomic(this.file(INDEX_FILE), {
          format: 'notely-index',
          version: 1,
          protected: protectedValue
        })
      )
      this.index = entries
    } catch (error) {
      logger.warn('Vault index could not be written', {
        error: error instanceof Error ? error.message : String(error)
      })
    }
  }

  /** Decrypts one secret on demand. */
  reveal(id: string): string {
    const dek = this.requireDek()
    const record = this.credentials.records[id]
    if (!record) throw new VaultError('NOT_FOUND', 'Credential not found')
    this.touch()
    return openText(dek, record.secret, `${id}:secret`)
  }

  /** Copies a secret to the clipboard; it is cleared later if still unchanged. */
  copySecret(id: string): Promise<number> {
    return this.copyText(this.reveal(id))
  }

  /** Copies any sensitive text (e.g. a generated password) with the same auto-clear rule. */
  async copyText(value: string): Promise<number> {
    const seconds = this.options.security().clipboardTimeoutSeconds
    await this.clipboard.write(value, seconds * 1000)
    this.touch()
    return seconds
  }

  // ---- Backup ----

  /** Encrypted backup: the keyring and credentials exactly as stored (needs the master password). */
  exportBackup(): VaultBackup {
    this.requireDek()
    return {
      format: 'notely-vault-backup',
      version: 1,
      createdAt: this.now(),
      keyring: this.requireKeyring(),
      credentials: this.credentials,
      entries: this.options.repository
        .list()
        .filter((row) => this.credentials.records[row.id] !== undefined)
        .map((row) => ({ id: row.id, kind: row.kind, projectId: row.projectId }))
    }
  }

  /** Replaces the vault with a backup after checking the backup's master password. */
  importBackup(raw: unknown, masterPassword: string): Promise<number> {
    return this.exclusive(() => this.doImportBackup(raw, masterPassword))
  }

  /**
   * An existing vault must be unlocked first (so a locked vault cannot be replaced behind the
   * user's back); it is saved as `pre-import-<timestamp>.notelyvault` before being replaced.
   */
  private async doImportBackup(raw: unknown, masterPassword: string): Promise<number> {
    if (this.keyring) this.requireDek()
    const parsed = backupFileSchema.safeParse(raw)
    if (!parsed.success) throw new VaultError('INVALID', 'This is not a Notely vault backup')
    const backup = parsed.data
    this.assertCanAttempt()
    const dek = await this.unwrapWithPassword(backup.keyring, masterPassword)
    if (!dek) {
      const wait = await this.registerFailure()
      throw new VaultError('INVALID_PASSWORD', 'Wrong master password for this backup', wait)
    }
    // Verify every record decrypts before touching the current vault.
    try {
      for (const [id, record] of Object.entries(backup.credentials.records)) {
        openText(dek, record.meta, `${id}:meta`)
      }
    } catch {
      wipe(dek)
      throw new VaultError('CORRUPTED', 'The backup is damaged')
    }
    if (this.keyring) {
      const snapshot = this.exportBackup()
      await this.persist(() =>
        writeJsonFileAtomic(this.file(`pre-import-${this.now()}.notelyvault`), snapshot)
      )
    }
    await this.persist(async () => {
      await writeJsonFileAtomic(this.file(CREDENTIALS_FILE), backup.credentials)
      await writeJsonFileAtomic(this.file(KEYRING_FILE), backup.keyring)
      await fs.rm(this.file(PIN_FILE), { force: true })
    })
    this.keyring = backup.keyring
    this.credentials = backup.credentials
    this.pinEnabled = false
    const kinds = new Map(
      Object.entries(backup.credentials.records).map(([id, record]) => [id, record.kind])
    )
    const pointers = backup.entries.filter((entry) => kinds.has(entry.id))
    for (const [id, kind] of kinds) {
      if (!pointers.some((entry) => entry.id === id)) pointers.push({ id, kind, projectId: null })
    }
    this.options.repository.replaceAll(
      pointers.map((entry) => ({
        id: entry.id,
        kind: entry.kind as VaultEntryKind,
        projectId:
          entry.projectId && this.options.repository.projectExists(entry.projectId)
            ? entry.projectId
            : null
      }))
    )
    await this.registerSuccess(dek, 'import')
    logger.info('Vault restored from backup', { records: kinds.size })
    return kinds.size
  }

  // ---- Helpers ----

  private requireKeyring(): Keyring {
    if (!this.keyring) throw new VaultError('NOT_INITIALIZED', 'Create the vault first')
    return this.keyring
  }

  private requireDek(): Buffer {
    if (!this.keyring) throw new VaultError('NOT_INITIALIZED', 'Create the vault first')
    if (!this.dek) throw new VaultError('LOCKED', 'The vault is locked')
    return this.dek
  }

  private assertProject(projectId: string | null): void {
    if (projectId && !this.options.repository.projectExists(projectId)) {
      throw new VaultError('INVALID', 'Project not found')
    }
  }

  private summary(id: string): VaultEntrySummary {
    const entry = this.list().find((item) => item.id === id)
    if (!entry) throw new VaultError('NOT_FOUND', 'Credential not found')
    return entry
  }

  private async saveRecords(records: Credentials['records']): Promise<void> {
    const next: Credentials = { ...this.credentials, records }
    await this.persist(() => writeJsonFileAtomic(this.file(CREDENTIALS_FILE), next))
    this.credentials = next
  }

  /** Resolves when every pending file write has finished. */
  flush(): Promise<void> {
    return this.writeChain
  }

  /** Serialises file writes so concurrent IPC calls cannot interleave. */
  private persist(task: () => Promise<void>): Promise<void> {
    const run = this.writeChain.then(task, task)
    this.writeChain = run.catch(() => undefined)
    return run
  }
}

function emptyCredentials(): Credentials {
  return { format: 'notely-credentials', version: 1, records: {} }
}
