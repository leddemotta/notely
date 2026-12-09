import { useState } from 'react'
import { DownloadIcon, UploadIcon } from 'lucide-react'
import { toast } from 'sonner'
import { MASTER_PASSWORD_MIN_LENGTH } from '@shared/schemas/vault'
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { PasswordInput } from '@/components/shared/password-input'
import { Spinner } from '@/components/ui/spinner'
import { StrengthMeter } from '@/components/shared/strength-meter'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { passwordStrength } from '@/lib/password-strength'
import { attemptErrorMessage } from '@/lib/vault-labels'
import { useVaultStore } from '@/stores/vault-store'

const failToast = (fallback: string) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : fallback)

export function ChangeMasterPasswordDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <ChangeMasterForm onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function ChangeMasterForm({ onClose }: { onClose: () => void }) {
  const t = useT()
  const apply = useVaultStore((state) => state.apply)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const mismatch = confirm.length > 0 && confirm !== next
  const canSubmit =
    current.length > 0 && next.length >= MASTER_PASSWORD_MIN_LENGTH && confirm === next && !pending

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setPending(true)
    setError(null)
    try {
      const result = await notely.vault.changePassword({ current, next })
      apply(result.status)
      if (result.error) {
        setError(attemptErrorMessage(t, result.error, result.status.retryAfterMs))
        return
      }
      toast.success(t('security.masterChanged'))
      onClose()
    } catch (failure) {
      failToast(t('settings.saveFailed'))(failure)
    } finally {
      setCurrent('')
      setPending(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t('security.changeMaster')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('security.changeMasterDescription')}</DialogDescription>
        <Field>
          <FieldLabel htmlFor="master-current">{t('security.currentPassword')}</FieldLabel>
          <PasswordInput
            id="master-current"
            autoComplete="current-password"
            autoFocus
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </Field>
        <Field>
          <FieldLabel htmlFor="master-next">{t('security.newPassword')}</FieldLabel>
          <PasswordInput
            id="master-next"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
          <StrengthMeter t={t} score={next.length === 0 ? -1 : passwordStrength(next)} />
          {next.length > 0 && next.length < MASTER_PASSWORD_MIN_LENGTH && (
            <FieldDescription className="text-destructive">
              {t('vault.tooShort', { min: MASTER_PASSWORD_MIN_LENGTH })}
            </FieldDescription>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="master-confirm">{t('vault.confirmPassword')}</FieldLabel>
          <PasswordInput
            id="master-confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            aria-invalid={mismatch}
          />
          {mismatch && (
            <FieldDescription className="text-destructive">{t('vault.mismatch')}</FieldDescription>
          )}
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!canSubmit}>
          {pending && <Spinner />}
          {t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function PinDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        {open && <PinForm onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function PinForm({ onClose }: { onClose: () => void }) {
  const t = useT()
  const apply = useVaultStore((state) => state.apply)
  const [pin, setPin] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pending, setPending] = useState(false)
  const valid = /^\d{4,12}$/.test(pin)
  const canSubmit = valid && pin === confirm && !pending

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setPending(true)
    try {
      apply(await notely.vault.enablePin({ pin }))
      toast.success(t('security.pinEnabled'))
      onClose()
    } catch (failure) {
      failToast(t('settings.saveFailed'))(failure)
    } finally {
      setPin('')
      setConfirm('')
      setPending(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t('security.pinTitle')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('security.pinDescription')}</DialogDescription>
        <Field>
          <FieldLabel htmlFor="pin-new">{t('vault.pin')}</FieldLabel>
          <PasswordInput
            id="pin-new"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 12))}
          />
          <FieldDescription>{t('security.pinRules')}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="pin-confirm">{t('security.confirmPin')}</FieldLabel>
          <PasswordInput
            id="pin-confirm"
            inputMode="numeric"
            autoComplete="off"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value.replace(/\D/g, '').slice(0, 12))}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={!canSubmit}>
          {pending && <Spinner />}
          {t('security.enablePin')}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Export / restore buttons for the encrypted vault backup. */
export function VaultBackupButtons({ disabled }: { disabled: boolean }): React.JSX.Element {
  const t = useT()
  const apply = useVaultStore((state) => state.apply)
  const [restorePath, setRestorePath] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const exportBackup = async () => {
    try {
      const result = await notely.vault.exportBackup()
      if (result) toast.success(t('security.backupExported', { path: result.path }))
    } catch (failure) {
      failToast(t('settings.saveFailed'))(failure)
    }
  }

  const pick = async () => {
    try {
      const result = await notely.vault.pickBackup()
      if (result) {
        setPassword('')
        setError(null)
        setRestorePath(result.name)
      }
    } catch (failure) {
      failToast(t('settings.saveFailed'))(failure)
    }
  }

  const restore = async () => {
    if (!restorePath || password.length === 0) return
    setPending(true)
    setError(null)
    try {
      const result = await notely.vault.importBackup({ password })
      if (result.error) {
        const status = await notely.vault.status()
        apply(status)
        setError(attemptErrorMessage(t, result.error, status.retryAfterMs))
        return
      }
      apply(await notely.vault.status())
      toast.success(t('security.backupRestored', { count: result.imported }))
      setRestorePath(null)
      setPassword('')
    } catch (failure) {
      // The password stays in the field so a typo can be corrected.
      setError(failure instanceof Error ? failure.message : t('settings.saveFailed'))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => void exportBackup()}>
        <DownloadIcon />
        {t('security.exportBackup')}
      </Button>
      <Button variant="outline" size="sm" onClick={() => void pick()}>
        <UploadIcon />
        {t('security.restoreBackup')}
      </Button>
      <AlertDialog
        open={restorePath !== null}
        onOpenChange={(open) => !open && setRestorePath(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('security.restoreTitle')}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('security.restoreDescription')}</AlertDialogDescription>
            <Field>
              <FieldLabel htmlFor="restore-password">{t('security.backupPassword')}</FieldLabel>
              <PasswordInput
                id="restore-password"
                autoComplete="off"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    void restore()
                  }
                }}
              />
              {error && <p className="text-destructive text-xs">{error}</p>}
            </Field>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t('common.cancel')}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending || password.length === 0}
              onClick={() => void restore()}
            >
              {pending && <Spinner />}
              {t('security.restoreConfirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
