import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { VaultRepository } from '@main/repositories/vault-repository'
import {
  deriveKey,
  newKdfParams,
  newRecoveryKey,
  normalizeRecoveryKey,
  open,
  randomKey,
  seal,
  VaultCryptoError
} from '@main/services/vault/vault-crypto'
import { ClipboardGuard, type ClipboardAccess } from '@main/services/vault/clipboard-guard'
import {
  CREDENTIALS_FILE,
  INDEX_FILE,
  KEYRING_FILE,
  MAX_PIN_FAILURES,
  PIN_FILE,
  VaultService,
  failureDelayMs,
  type DeviceProtection
} from '@main/services/vault/vault-service'

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 }
const PASSWORD = 'correct horse battery staple'

class FakeClipboard implements ClipboardAccess {
  text = ''
  async writeText(text: string) {
    this.text = text
  }
  async readText() {
    return this.text
  }
  clear() {
    this.text = ''
  }
}

/** Stand-in for DPAPI: reversible but not plain text. */
const fakeDevice = (available = true): DeviceProtection => ({
  isAvailable: async () => available,
  encrypt: async (plain) => Buffer.from(`dpapi:${Buffer.from(plain).toString('base64')}`),
  decrypt: async (data) => Buffer.from(data.toString().replace(/^dpapi:/, ''), 'base64').toString()
})

describe('vault crypto', () => {
  it('derives deterministic Argon2id keys and seals with AES-256-GCM', async () => {
    const params = newKdfParams(FAST)
    const a = await deriveKey('secret', params)
    const b = await deriveKey('secret', params)
    const c = await deriveKey('other', params)
    expect(a.equals(b)).toBe(true)
    expect(a.equals(c)).toBe(false)
    expect(a).toHaveLength(32)

    const key = randomKey()
    const sealed = seal(key, Buffer.from('hello'), 'aad-1')
    expect(open(key, sealed, 'aad-1').toString()).toBe('hello')
    expect(() => open(key, sealed, 'aad-2')).toThrow(VaultCryptoError)
    expect(() => open(randomKey(), sealed, 'aad-1')).toThrow(VaultCryptoError)
    const tampered = { ...sealed, data: Buffer.from('jello').toString('base64') }
    expect(() => open(key, tampered, 'aad-1')).toThrow(VaultCryptoError)
    // Unique nonces for identical plaintexts.
    expect(seal(key, Buffer.from('hello'), 'aad-1').nonce).not.toBe(sealed.nonce)
  })

  it('makes readable recovery keys and accepts them typed loosely', () => {
    const key = newRecoveryKey()
    expect(key).toHaveLength(39)
    expect(newRecoveryKey()).not.toBe(key)
    expect(normalizeRecoveryKey(key)).toBe(key.replace(/-/g, ''))
    expect(normalizeRecoveryKey(` ${key.toLowerCase().replace(/-/g, ' ')} `)).toBe(
      key.replace(/-/g, '')
    )
    // Look-alikes: O is read as 0, I and L as 1.
    expect(normalizeRecoveryKey('OOOO-IIII-LLLL-0000-1111-2222-3333-4444')).toBe(
      '00001111111100001111222233334444'
    )
    expect(normalizeRecoveryKey('too-short')).toBeNull()
    expect(normalizeRecoveryKey('UUUU-UUUU-UUUU-UUUU-UUUU-UUUU-UUUU-UUUU')).toBeNull()
  })

  it('throttles with an exponential delay after three failures', () => {
    expect([0, 1, 2, 3, 4, 5, 20].map(failureDelayMs)).toEqual([0, 0, 0, 1000, 2000, 4000, 60000])
  })
})

describe('clipboard guard', () => {
  it('clears only when the clipboard still holds the copied value', async () => {
    const clipboard = new FakeClipboard()
    const guard = new ClipboardGuard(clipboard)
    await guard.write('s3cret', 60_000)
    expect(clipboard.text).toBe('s3cret')
    expect(await guard.clearIfUnchanged()).toBe(true)
    expect(clipboard.text).toBe('')

    await guard.write('s3cret', 60_000)
    await clipboard.writeText('user copied something else')
    expect(await guard.clearIfUnchanged()).toBe(false)
    expect(clipboard.text).toBe('user copied something else')
    guard.dispose()
  })
})

describe('vault service', () => {
  let root: string
  let db: DatabaseHandle
  let clipboard: FakeClipboard
  let now: number
  let service: VaultService

  const build = (device = fakeDevice()) =>
    new VaultService({
      directory: join(root, 'vault'),
      repository: new VaultRepository(db.db),
      device,
      clipboard,
      security: () => ({ autoLockTimeoutMinutes: 10, clipboardTimeoutSeconds: 30 }),
      masterKdf: FAST,
      pinKdf: FAST,
      recoveryKdf: FAST,
      now: () => now
    })

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'notely-vault-'))
    db = openDatabase({ path: ':memory:' })
    clipboard = new FakeClipboard()
    now = 1_000_000
    service = build()
    await service.init()
  })

  afterEach(async () => {
    service.dispose()
    db.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  const createKey = () =>
    service.create({
      kind: 'api_key',
      name: 'Example sandbox',
      secret: 'sk_test_fictional_value',
      credentialType: 'secret_key',
      environment: 'testing',
      category: 'Payments',
      websiteUrl: 'https://payments.example.com'
    })

  it('creates the vault and never writes plaintext to disk', async () => {
    expect(service.status()).toMatchObject({ initialized: false, locked: true })
    await expect(service.unlock(PASSWORD)).rejects.toMatchObject({ code: 'NOT_INITIALIZED' })
    await expect(service.setup('short')).rejects.toThrow()
    await service.setup(PASSWORD)
    expect(service.status()).toMatchObject({ initialized: true, locked: false })
    await createKey()
    await service.create({
      kind: 'password',
      name: 'Example mail',
      secret: 'hunter2-fictional',
      loginIdentifier: 'someone@example.com',
      identifierType: 'email'
    })
    const files = await Promise.all(
      [KEYRING_FILE, CREDENTIALS_FILE].map((name) => fs.readFile(join(root, 'vault', name), 'utf8'))
    )
    for (const content of files) {
      for (const plain of [
        PASSWORD,
        'sk_test_fictional_value',
        'Example sandbox',
        'someone@example.com',
        'hunter2',
        'Payments'
      ]) {
        expect(content).not.toContain(plain)
      }
    }
  })

  it('lists summaries without secrets and reveals one secret on demand', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    const list = service.list()
    expect(list).toHaveLength(1)
    expect(JSON.stringify(list)).not.toContain('sk_test_fictional_value')
    expect(list[0]).toMatchObject({ id: created.id, kind: 'api_key', name: 'Example sandbox' })
    expect(service.reveal(created.id)).toBe('sk_test_fictional_value')
  })

  it('locks, refuses access while locked and unlocks again from disk', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    service.lock()
    expect(() => service.list()).toThrow(/locked/)
    expect(() => service.reveal(created.id)).toThrow(/locked/)

    const reopened = build()
    await reopened.init()
    expect(reopened.status()).toMatchObject({ initialized: true, locked: true })
    await reopened.unlock(PASSWORD)
    expect(reopened.reveal(created.id)).toBe('sk_test_fictional_value')
    reopened.dispose()
  })

  it('throttles wrong master passwords', async () => {
    await service.setup(PASSWORD)
    service.lock()
    for (let attempt = 1; attempt <= 2; attempt++) {
      await expect(service.unlock('wrong password!')).rejects.toMatchObject({
        code: 'INVALID_PASSWORD',
        retryAfterMs: 0
      })
    }
    await expect(service.unlock('wrong password!')).rejects.toMatchObject({
      code: 'INVALID_PASSWORD',
      retryAfterMs: 1000
    })
    await expect(service.unlock(PASSWORD)).rejects.toMatchObject({ code: 'THROTTLED' })
    now += 1000
    await service.unlock(PASSWORD)
    expect(service.status().locked).toBe(false)
  })

  it('updates records keeping the secret when omitted, and deletes', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    const updated = await service.update({
      id: created.id,
      record: {
        kind: 'api_key',
        name: 'Renamed',
        credentialType: 'access_token',
        environment: 'production',
        category: ''
      }
    })
    expect(updated.name).toBe('Renamed')
    expect(service.reveal(created.id)).toBe('sk_test_fictional_value')
    await service.update({
      id: created.id,
      record: {
        kind: 'api_key',
        name: 'Renamed',
        credentialType: 'access_token',
        environment: 'production',
        secret: 'rotated_fictional'
      }
    })
    expect(service.reveal(created.id)).toBe('rotated_fictional')
    await expect(
      service.update({
        id: created.id,
        record: { kind: 'password', name: 'x', identifierType: 'email' }
      })
    ).rejects.toMatchObject({ code: 'INVALID' })
    await service.delete(created.id)
    expect(service.list()).toHaveLength(0)
  })

  it('changes the master password by re-wrapping the data key', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    await expect(
      service.changeMasterPassword('nope nope', 'new password 123')
    ).rejects.toMatchObject({ code: 'INVALID_PASSWORD' })
    await service.changeMasterPassword(PASSWORD, 'new password 123')
    service.lock()
    await expect(service.unlock(PASSWORD)).rejects.toMatchObject({ code: 'INVALID_PASSWORD' })
    await service.unlock('new password 123')
    expect(service.reveal(created.id)).toBe('sk_test_fictional_value')
  })

  it('unlocks with a device-bound PIN and disables it after repeated failures', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    await expect(service.enablePin('12')).rejects.toThrow()
    await service.enablePin('4826')
    expect(service.status().pinEnabled).toBe(true)
    const pinFile = await fs.readFile(join(root, 'vault', PIN_FILE), 'utf8')
    expect(pinFile).not.toContain('4826')
    service.lock()
    await service.unlockWithPin('4826')
    expect(service.reveal(created.id)).toBe('sk_test_fictional_value')
    service.lock()
    for (let attempt = 1; attempt < MAX_PIN_FAILURES; attempt++) {
      now += 120_000
      await expect(service.unlockWithPin('0000')).rejects.toMatchObject({ code: 'INVALID_PIN' })
    }
    now += 120_000
    await expect(service.unlockWithPin('0000')).rejects.toMatchObject({ code: 'PIN_DISABLED' })
    expect(service.status().pinEnabled).toBe(false)
    now += 120_000
    await service.unlock(PASSWORD)
  })

  it('does not offer a PIN without device protection', async () => {
    service.dispose()
    service = build(fakeDevice(false))
    await service.init()
    await service.setup(PASSWORD)
    expect(service.status().pinAvailable).toBe(false)
    await expect(service.enablePin('4826')).rejects.toMatchObject({ code: 'PIN_UNAVAILABLE' })
  })

  it('auto-locks after inactivity and clears a copied secret on lock', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    expect(await service.copySecret(created.id)).toBe(30)
    expect(clipboard.text).toBe('sk_test_fictional_value')
    now += 9 * 60_000
    service.checkInactivity()
    expect(service.status().locked).toBe(false)
    now += 60_000
    service.checkInactivity()
    expect(service.status().locked).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(clipboard.text).toBe('')
  })

  it('exports an encrypted backup and restores it with its master password', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    const backup = service.exportBackup()
    expect(JSON.stringify(backup)).not.toContain('sk_test_fictional_value')
    await service.delete(created.id)

    service.lock()
    // A locked vault cannot be replaced.
    await expect(service.importBackup(backup, PASSWORD)).rejects.toMatchObject({ code: 'LOCKED' })
    await service.unlock(PASSWORD)
    await expect(service.importBackup({ format: 'x' }, PASSWORD)).rejects.toMatchObject({
      code: 'INVALID'
    })
    await expect(service.importBackup(backup, 'wrong password!')).rejects.toMatchObject({
      code: 'INVALID_PASSWORD'
    })
    expect(await service.importBackup(backup, PASSWORD)).toBe(1)
    expect(service.status().locked).toBe(false)
    expect(service.reveal(created.id)).toBe('sk_test_fictional_value')
    const files = await fs.readdir(join(root, 'vault'))
    expect(files.some((name) => name.startsWith('pre-import-'))).toBe(true)
  })

  it('restores a backup onto a fresh installation without unlocking', async () => {
    await service.setup(PASSWORD)
    await createKey()
    const backup = service.exportBackup()
    const otherRoot = await fs.mkdtemp(join(tmpdir(), 'notely-vault-fresh-'))
    const fresh = new VaultService({
      directory: join(otherRoot, 'vault'),
      repository: new VaultRepository(db.db),
      device: fakeDevice(),
      clipboard,
      security: () => ({ autoLockTimeoutMinutes: 10, clipboardTimeoutSeconds: 30 }),
      masterKdf: FAST,
      now: () => now
    })
    await fresh.init()
    expect(await fresh.importBackup(backup, PASSWORD)).toBe(1)
    fresh.dispose()
    await fs.rm(otherRoot, { recursive: true, force: true })
  })

  it('keeps the unlock delay across restarts and refuses oversized KDF parameters', async () => {
    await service.setup(PASSWORD)
    service.lock()
    for (let attempt = 0; attempt < 4; attempt++) {
      await service.unlock('wrong password!').catch(() => undefined)
    }
    await service.flush()
    const restarted = build()
    await restarted.init()
    expect(restarted.status().retryAfterMs).toBeGreaterThan(0)
    await expect(restarted.unlock(PASSWORD)).rejects.toMatchObject({ code: 'THROTTLED' })
    restarted.dispose()

    const keyringFile = join(root, 'vault', KEYRING_FILE)
    const keyring = JSON.parse(await fs.readFile(keyringFile, 'utf8'))
    keyring.kdf.memoryKiB = 4 * 1024 * 1024
    await fs.writeFile(keyringFile, JSON.stringify(keyring))
    const tampered = build()
    await expect(tampered.init()).rejects.toMatchObject({ code: 'CORRUPTED' })
  })

  it('recovers a forgotten master password with the recovery key, keeping every credential', async () => {
    await service.setup(PASSWORD)
    const created = await createKey()
    expect(service.status().recoveryKeyEnabled).toBe(false)
    const recoveryKey = await service.createRecoveryKey()
    expect(recoveryKey).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(service.status().recoveryKeyEnabled).toBe(true)
    const keyring = await fs.readFile(join(root, 'vault', KEYRING_FILE), 'utf8')
    expect(keyring).not.toContain(recoveryKey)
    expect(keyring).not.toContain(recoveryKey.replace(/-/g, ''))

    service.lock()
    const NEW_PASSWORD = 'a brand new master password'
    await expect(service.recover('AAAA-BBBB', NEW_PASSWORD)).rejects.toMatchObject({
      code: 'INVALID_RECOVERY_KEY'
    })
    await expect(
      service.recover(
        recoveryKey.replace(/.$/, (c) => (c === '0' ? '1' : '0')),
        NEW_PASSWORD
      )
    ).rejects.toMatchObject({ code: 'INVALID_RECOVERY_KEY' })
    await expect(service.recover(recoveryKey, 'short')).rejects.toThrow()

    // Typed loosely: lower case, spaces instead of dashes.
    await service.recover(recoveryKey.toLowerCase().replace(/-/g, ' '), NEW_PASSWORD)
    expect(service.status()).toMatchObject({ locked: false, recoveryKeyEnabled: true })
    expect(service.reveal(created.id)).toBe('sk_test_fictional_value')

    // The old password no longer opens the vault; the new one and the recovery key do.
    await service.flush()
    const reopened = build()
    await reopened.init()
    await expect(reopened.unlock(PASSWORD)).rejects.toMatchObject({ code: 'INVALID_PASSWORD' })
    await reopened.unlock(NEW_PASSWORD)
    expect(reopened.reveal(created.id)).toBe('sk_test_fictional_value')
    reopened.lock()
    await reopened.recover(recoveryKey, PASSWORD)
    expect(reopened.reveal(created.id)).toBe('sk_test_fictional_value')
    reopened.dispose()
  })

  it('replaces the recovery key (the old one stops working) and refuses recovery without one', async () => {
    await service.setup(PASSWORD)
    await expect(service.recover('anything', 'a new master password')).rejects.toMatchObject({
      code: 'INVALID'
    })
    const first = await service.createRecoveryKey()
    const second = await service.createRecoveryKey()
    expect(second).not.toBe(first)
    service.lock()
    await expect(service.recover(first, 'a new master password')).rejects.toMatchObject({
      code: 'INVALID_RECOVERY_KEY'
    })
    await service.recover(second, 'a new master password')
    expect(service.status().locked).toBe(false)
    service.lock()
    await expect(service.createRecoveryKey()).rejects.toMatchObject({ code: 'LOCKED' })
  })

  it('resets a locked vault, keeping an encrypted copy that restores with the old password', async () => {
    await service.setup(PASSWORD)
    await createKey()
    await service.createRecoveryKey()
    await service.enablePin('4826')
    service.lock()

    const { status, backupFile } = await service.reset()
    expect(status).toMatchObject({
      initialized: false,
      locked: true,
      pinEnabled: false,
      recoveryKeyEnabled: false
    })
    const files = await fs.readdir(join(root, 'vault'))
    expect(files).toEqual([backupFile])
    expect(backupFile).toMatch(/^reset-\d+\.notelyvault$/)
    const copy = await fs.readFile(join(root, 'vault', backupFile), 'utf8')
    expect(copy).not.toContain('sk_test_fictional_value')
    expect(copy).not.toContain('Example sandbox')

    // A new vault can be created, and the old one restored if the old password is remembered.
    await service.setup('a completely new vault password')
    expect(service.list()).toHaveLength(0)
    expect(await service.importBackup(JSON.parse(copy), PASSWORD)).toBe(1)
    expect(service.list()[0]).toMatchObject({ name: 'Example sandbox' })
    expect(service.status().recoveryKeyEnabled).toBe(true)
  })

  it('lists names from the device-bound index while locked, never login data or secrets', async () => {
    expect(service.listIndex()).toEqual({ available: false, entries: [] })
    await service.setup(PASSWORD)
    const key = await createKey()
    const password = await service.create({
      kind: 'password',
      name: 'Staging admin',
      loginIdentifier: 'admin@example.com',
      identifierType: 'email',
      secret: 'fictional-pass-000',
      category: 'Servers',
      notes: 'rotate monthly'
    })
    service.lock()

    const locked = service.listIndex()
    expect(locked.available).toBe(true)
    expect(locked.entries.map((entry) => entry.name).sort()).toEqual([
      'Example sandbox',
      'Staging admin'
    ])
    const serialized = JSON.stringify(locked)
    for (const hidden of [
      'sk_test_fictional_value',
      'fictional-pass-000',
      'admin@example.com',
      'rotate monthly'
    ]) {
      expect(serialized).not.toContain(hidden)
    }
    // On disk the index is device-protected (not plain JSON) and still has no sensitive data.
    const onDisk = await fs.readFile(join(root, 'vault', INDEX_FILE), 'utf8')
    expect(onDisk).not.toContain('Example sandbox')
    expect(onDisk).not.toContain('admin@example.com')

    // The index survives a restart and follows edits and deletions.
    const reopened = build()
    await reopened.init()
    expect(reopened.listIndex().entries).toHaveLength(2)
    await reopened.unlock(PASSWORD)
    await reopened.update({
      id: key.id,
      record: {
        kind: 'api_key',
        name: 'Renamed sandbox',
        credentialType: 'secret_key',
        environment: 'testing',
        category: 'Payments'
      }
    })
    await reopened.delete(password.id)
    reopened.lock()
    expect(reopened.listIndex().entries.map((entry) => entry.name)).toEqual(['Renamed sandbox'])
    reopened.dispose()
  })

  it('offers no locked index without device protection and removes it on reset', async () => {
    service.dispose()
    service = build(fakeDevice(false))
    await service.init()
    await service.setup(PASSWORD)
    await createKey()
    service.lock()
    expect(service.listIndex()).toEqual({ available: false, entries: [] })
    await expect(fs.access(join(root, 'vault', INDEX_FILE))).rejects.toThrow()

    service.dispose()
    service = build()
    await service.init()
    await service.unlock(PASSWORD)
    service.lock()
    expect(service.listIndex().entries).toHaveLength(1)
    await service.reset()
    expect(service.listIndex()).toEqual({ available: false, entries: [] })
    const files = await fs.readdir(join(root, 'vault'))
    expect(files).not.toContain(INDEX_FILE)
  })

  it('requires an unlocked vault to remove the PIN', async () => {
    await service.setup(PASSWORD)
    await service.enablePin('4826')
    service.lock()
    await expect(service.disablePin()).rejects.toMatchObject({ code: 'LOCKED' })
  })
})
