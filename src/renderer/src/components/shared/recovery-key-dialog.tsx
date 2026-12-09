import { useEffect, useState } from 'react'
import { CopyIcon, KeyRoundIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { useVaultStore } from '@/stores/vault-store'

/**
 * Creates a recovery key and shows it once. Mounted at the app root and opened through the vault
 * store (right after the vault is created, or from Settings › Security). The key only lives in
 * this component's state and is dropped when the dialog closes.
 */
export function RecoveryKeyDialog(): React.JSX.Element {
  const t = useT()
  const open = useVaultStore((state) => state.recoveryDialogOpen)
  const close = useVaultStore((state) => state.closeRecoveryDialog)
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!open) return
    // State starts empty: `finish` clears it every time the dialog closes.
    let cancelled = false
    notely.vault
      .createRecoveryKey()
      .then((result) => {
        if (!cancelled) setRecoveryKey(result.recoveryKey)
      })
      .catch(() => {
        if (cancelled) return
        toast.error(t('recovery.failed'))
        close()
      })
    return () => {
      cancelled = true
    }
  }, [open, close, t])

  const finish = () => {
    setRecoveryKey(null)
    setSaved(false)
    close()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Closing is only possible once the user confirms the key is saved.
        if (!next && (saved || recoveryKey === null)) finish()
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRoundIcon className="size-4" />
            {t('recovery.saveTitle')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>{t('recovery.saveDescription')}</DialogDescription>
          {recoveryKey ? (
            <div className="flex flex-col gap-3">
              <output
                aria-label={t('recovery.keyLabel')}
                className="bg-muted rounded-lg border px-3 py-3 text-center font-mono text-base tracking-wider break-all select-all"
              >
                {recoveryKey}
              </output>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  void notely.vault
                    .copyText({ text: recoveryKey })
                    .then(({ clearsInSeconds }) =>
                      toast.success(t('recovery.copied', { seconds: clearsInSeconds }))
                    )
                    .catch(() => toast.error(t('settings.saveFailed')))
                }
              >
                <CopyIcon />
                {t('recovery.copy')}
              </Button>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="recovery-saved"
                  checked={saved}
                  onCheckedChange={(value) => setSaved(value === true)}
                />
                <Label htmlFor="recovery-saved" className="text-sm leading-snug font-normal">
                  {t('recovery.saved')}
                </Label>
              </div>
            </div>
          ) : (
            <div className="text-muted-foreground flex items-center gap-2 py-4 text-sm">
              <Spinner />
              {t('recovery.generating')}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" disabled={!saved} onClick={finish}>
            {t('recovery.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
