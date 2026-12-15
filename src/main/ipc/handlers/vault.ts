import { promises as fs } from 'node:fs'
import { basename } from 'node:path'
import { dialog, type BrowserWindow } from 'electron'
import type { VaultAttemptError, VaultAttemptResult } from '@shared/schemas/vault'
import { VaultError, type VaultService } from '@main/services/vault/vault-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'
import { writeJsonFileAtomic } from '@main/utils/atomic-file'
import { isSafeLocalPath } from '@main/services/storage/data-paths'
import { tagGuard } from './tags'

const BACKUP_EXTENSION = 'notelyvault'
const MAX_BACKUP_BYTES = 64 * 1024 * 1024

export function registerVaultHandlers(
  register: RegisterFn,
  services: {
    vault: VaultService
    getMainWindow: () => BrowserWindow | null
    /** Checks the shared tag ids put on an entry (throws on unknown ids). */
    validTagIds?: (ids: string[]) => string[]
  }
): void {
  const { vault } = services
  const withTags = <T extends { tagIds?: string[] }>(record: T): T =>
    services.validTagIds && record.tagIds
      ? { ...record, tagIds: tagGuard(() => services.validTagIds!(record.tagIds!)) }
      : record
  /** The backup file chosen in the native dialog; the renderer never supplies a path. */
  let pickedBackup: string | null = null

  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof VaultError) {
        const code =
          error.code === 'NOT_FOUND'
            ? 'NOT_FOUND'
            : error.code === 'INVALID' || error.code === 'CORRUPTED'
              ? 'VALIDATION_ERROR'
              : 'FORBIDDEN'
        throw new IpcHandlerError(code, error.message, {
          vaultCode: error.code,
          retryAfterMs: error.retryAfterMs
        })
      }
      throw error
    }
  }

  const ATTEMPT_ERRORS: ReadonlySet<string> = new Set<VaultAttemptError>([
    'INVALID_PASSWORD',
    'INVALID_PIN',
    'PIN_DISABLED',
    'PIN_UNAVAILABLE',
    'THROTTLED',
    'INVALID_RECOVERY_KEY'
  ])
  /** Expected unlock failures become data (translatable); anything else stays an error. */
  const attempt = (fn: () => Promise<unknown>): Promise<VaultAttemptResult> =>
    guard(async () => {
      try {
        await fn()
        return { status: vault.status(), error: null }
      } catch (error) {
        if (error instanceof VaultError && ATTEMPT_ERRORS.has(error.code)) {
          return { status: vault.status(), error: error.code as VaultAttemptError }
        }
        throw error
      }
    })

  register('vault:status', () => vault.status())
  register('vault:setup', ({ password }) => guard(() => vault.setup(password)))
  register('vault:unlock', ({ password }) => attempt(() => vault.unlock(password)))
  register('vault:unlock-pin', ({ pin }) => attempt(() => vault.unlockWithPin(pin)))
  register('vault:lock', () => vault.lock('manual'))
  register('vault:activity', () => vault.touch())
  register('vault:change-password', ({ current, next }) =>
    attempt(() => vault.changeMasterPassword(current, next))
  )
  register('vault:recovery-create', () =>
    guard(async () => ({ recoveryKey: await vault.createRecoveryKey() }))
  )
  register('vault:recover', ({ recoveryKey, newPassword }) =>
    attempt(() => vault.recover(recoveryKey, newPassword))
  )
  register('vault:reset', () => guard(() => vault.reset()))
  register('vault:pin-enable', ({ pin }) => guard(() => vault.enablePin(pin)))
  register('vault:pin-disable', () => guard(() => vault.disablePin()))
  register('vault:list', () => guard(() => vault.list()))
  register('vault:list-index', () => vault.listIndex())
  register('vault:create', (input) => guard(() => vault.create(withTags(input))))
  register('vault:update', (input) =>
    guard(() => vault.update({ ...input, record: withTags(input.record) }))
  )
  register('vault:delete', ({ id }) => guard(() => vault.delete(id)))
  register('vault:reveal', ({ id }) => guard(() => ({ value: vault.reveal(id) })))
  register('vault:copy', ({ id }) =>
    guard(async () => ({ clearsInSeconds: await vault.copySecret(id) }))
  )
  register('vault:copy-text', ({ text }) =>
    guard(async () => ({ clearsInSeconds: await vault.copyText(text) }))
  )

  register('vault:export-backup', () =>
    guard(async () => {
      const backup = vault.exportBackup()
      const stamp = new Date().toISOString().slice(0, 10)
      const result = await dialog.showSaveDialog(services.getMainWindow() ?? undefined!, {
        title: 'Export encrypted vault backup',
        defaultPath: `notely-vault-${stamp}.${BACKUP_EXTENSION}`,
        filters: [{ name: 'Notely vault backup', extensions: [BACKUP_EXTENSION] }]
      })
      if (result.canceled || !result.filePath) return null
      if (!isSafeLocalPath(result.filePath)) {
        throw new VaultError('INVALID', 'Choose a location on a local drive')
      }
      await writeJsonFileAtomic(result.filePath, backup)
      return { path: result.filePath }
    })
  )

  register('vault:pick-backup', () =>
    guard(async () => {
      const result = await dialog.showOpenDialog(services.getMainWindow() ?? undefined!, {
        title: 'Restore vault backup',
        properties: ['openFile'],
        filters: [{ name: 'Notely vault backup', extensions: [BACKUP_EXTENSION] }]
      })
      const file = result.filePaths[0]
      if (result.canceled || !file) return null
      if (!isSafeLocalPath(file)) throw new VaultError('INVALID', 'Choose a file on a local drive')
      pickedBackup = file
      return { name: basename(file) }
    })
  )

  register('vault:import-backup', ({ password }) =>
    guard(async () => {
      const path = pickedBackup
      if (!path) throw new VaultError('INVALID', 'Choose a backup file first')
      const stat = await fs.stat(path).catch(() => null)
      if (!stat?.isFile() || stat.size > MAX_BACKUP_BYTES) {
        throw new VaultError('INVALID', 'The backup file cannot be read')
      }
      let raw: unknown
      try {
        raw = JSON.parse(await fs.readFile(path, 'utf8'))
      } catch {
        throw new VaultError('INVALID', 'This is not a Notely vault backup')
      }
      try {
        return { imported: await vault.importBackup(raw, password), error: null }
      } catch (error) {
        if (error instanceof VaultError) {
          if (error.code === 'INVALID_PASSWORD') return { imported: 0, error: 'INVALID_PASSWORD' }
          if (error.code === 'THROTTLED') return { imported: 0, error: 'THROTTLED' }
        }
        throw error
      }
    })
  )
}
