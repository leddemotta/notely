import { Dialog, DialogBody, DialogContent } from '@/components/ui/dialog'
import { LockedView, VaultFormsEmbedded } from '@/components/shared/vault-locked-state'
import { useT } from '@/i18n'
import { useVaultStore } from '@/stores/vault-store'

/**
 * Unlock (or recover / erase) the vault from wherever a locked list was clicked. Mounted once in
 * the app layout; opened with `useVaultStore().requestUnlock()` and closed automatically when the
 * vault unlocks or stops existing.
 */
export function UnlockVaultDialog(): React.JSX.Element {
  const t = useT()
  const open = useVaultStore((state) => state.unlockDialogOpen)
  const moduleName = useVaultStore((state) => state.unlockModuleName)
  const close = useVaultStore((state) => state.closeUnlockDialog)
  const ready = useVaultStore((state) => state.ready)
  const locked = useVaultStore((state) => state.locked)
  const initialized = useVaultStore((state) => state.status.initialized)
  const visible = open && ready && locked && initialized
  return (
    <Dialog open={visible} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-sm" aria-label={t('vault.lockedTitle')}>
        <DialogBody className="py-6">
          <VaultFormsEmbedded>
            <LockedView moduleName={moduleName ?? t('vault.moduleGeneric')} />
          </VaultFormsEmbedded>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
