import { createContext, useContext, useState } from 'react'
import {
  InfoIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  ShieldPlusIcon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import { MASTER_PASSWORD_MIN_LENGTH } from '@shared/schemas/vault'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/shared/password-input'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/i18n'
import { passwordStrength } from '@/lib/password-strength'
import { attemptErrorMessage } from '@/lib/vault-labels'
import { StrengthMeter } from './strength-meter'
import { useVaultStore } from '@/stores/vault-store'

interface VaultLockedStateProps {
  /** Already translated module name used in the description, e.g. "API keys". */
  moduleName: string
}

/** Shown by the vault pages while the vault is locked, or to create it the first time. */
export function VaultLockedState({ moduleName }: VaultLockedStateProps): React.JSX.Element {
  const ready = useVaultStore((state) => state.ready)
  const initialized = useVaultStore((state) => state.status.initialized)
  if (!ready) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Spinner />
      </div>
    )
  }
  return initialized ? <LockedView moduleName={moduleName} /> : <SetupForm />
}

/**
 * True when the forms render inside a dialog (see `UnlockVaultDialog`): the dialog already
 * provides the frame, so the card drops its own border and centring wrapper.
 */
const EmbeddedContext = createContext(false)

export function VaultFormsEmbedded({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <EmbeddedContext.Provider value={true}>{children}</EmbeddedContext.Provider>
}

/** Unlock, or (forgotten master password) recover with the recovery key, or erase the vault. */
export function LockedView({ moduleName }: VaultLockedStateProps): React.JSX.Element {
  const recoveryKeyEnabled = useVaultStore((state) => state.status.recoveryKeyEnabled)
  const [view, setView] = useState<'unlock' | 'recover' | 'reset'>('unlock')
  if (view === 'recover' && recoveryKeyEnabled) {
    return <RecoverForm onBack={() => setView('unlock')} onNoKey={() => setView('reset')} />
  }
  if (view !== 'unlock') return <ResetForm onBack={() => setView('unlock')} />
  return (
    <UnlockForm
      moduleName={moduleName}
      onForgot={() => setView(recoveryKeyEnabled ? 'recover' : 'reset')}
    />
  )
}

function Card({
  children,
  onSubmit
}: {
  children: React.ReactNode
  onSubmit: (event: React.FormEvent) => void
}) {
  const embedded = useContext(EmbeddedContext)
  if (embedded) {
    return (
      <form onSubmit={onSubmit} className="flex flex-col">
        {children}
      </form>
    )
  }
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
      <form onSubmit={onSubmit} className="bg-card w-full max-w-sm rounded-xl border p-6 shadow-xs">
        {children}
      </form>
    </div>
  )
}

function UnlockForm({ moduleName, onForgot }: VaultLockedStateProps & { onForgot: () => void }) {
  const t = useT()
  const status = useVaultStore((state) => state.status)
  const unlock = useVaultStore((state) => state.unlock)
  const unlockWithPin = useVaultStore((state) => state.unlockWithPin)
  const [mode, setMode] = useState<'password' | 'pin'>(status.pinEnabled ? 'pin' : 'password')
  const [value, setValue] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const effectiveMode = status.pinEnabled ? mode : 'password'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (value.length === 0 || pending) return
    setPending(true)
    setError(null)
    try {
      const result = effectiveMode === 'pin' ? await unlockWithPin(value) : await unlock(value)
      if (result.error) {
        // Keep what was typed so it can be checked and corrected; only a disabled PIN clears it.
        setError(attemptErrorMessage(t, result.error, result.status.retryAfterMs))
        if (result.error === 'PIN_DISABLED') {
          setMode('password')
          setValue('')
        }
      } else {
        setValue('')
        toast.success(t('vault.unlocked'))
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('vault.unlockFailed'))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card onSubmit={(event) => void submit(event)}>
      <div className="bg-muted mb-4 flex size-10 items-center justify-center rounded-lg">
        <LockKeyholeIcon className="size-5" />
      </div>
      <h2 className="font-heading text-lg font-semibold">{t('vault.lockedTitle')}</h2>
      <p className="text-muted-foreground mt-1 text-sm">
        {t('vault.lockedDescription', { module: moduleName })}
      </p>
      {status.pinEnabled && (
        <Tabs
          value={effectiveMode}
          onValueChange={(next) => {
            setMode(next as 'password' | 'pin')
            setValue('')
            setError(null)
          }}
          className="mt-4"
        >
          <TabsList className="w-full">
            <TabsTrigger value="pin">{t('vault.pinTab')}</TabsTrigger>
            <TabsTrigger value="password">{t('vault.passwordTab')}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      <Field className="mt-4">
        <FieldLabel htmlFor="vault-secret">
          {effectiveMode === 'pin' ? t('vault.pin') : t('vault.masterPassword')}
        </FieldLabel>
        <PasswordInput
          id="vault-secret"
          key={effectiveMode}
          inputMode={effectiveMode === 'pin' ? 'numeric' : undefined}
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoFocus
          aria-invalid={error !== null}
        />
        {error && <p className="text-destructive text-xs">{error}</p>}
      </Field>
      <Button type="submit" className="mt-4 w-full" disabled={pending || value.length === 0}>
        {pending && <Spinner />}
        {pending ? t('vault.unlocking') : t('vault.unlock')}
      </Button>
      <Button type="button" variant="link" size="sm" className="mt-1 w-full" onClick={onForgot}>
        {t('recovery.forgot')}
      </Button>
      <div className="bg-muted/60 text-muted-foreground mt-5 flex gap-2 rounded-md p-3 text-xs">
        <InfoIcon className="mt-0.5 size-3.5 shrink-0" />
        <span>{t('vault.notPartOfVault')}</span>
      </div>
    </Card>
  )
}

function SetupForm() {
  const t = useT()
  const setup = useVaultStore((state) => state.setup)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pending, setPending] = useState(false)
  const strength = passwordStrength(password)
  const tooShort = password.length > 0 && password.length < MASTER_PASSWORD_MIN_LENGTH
  const mismatch = confirm.length > 0 && confirm !== password
  const canSubmit =
    password.length >= MASTER_PASSWORD_MIN_LENGTH && confirm === password && !pending

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setPending(true)
    try {
      await setup(password)
      setPassword('')
      setConfirm('')
      toast.success(t('vault.created'))
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : t('vault.unlockFailed'))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card onSubmit={(event) => void submit(event)}>
      <div className="bg-muted mb-4 flex size-10 items-center justify-center rounded-lg">
        <ShieldPlusIcon className="size-5" />
      </div>
      <h2 className="font-heading text-lg font-semibold">{t('vault.setupTitle')}</h2>
      <p className="text-muted-foreground mt-1 text-sm">{t('vault.setupDescription')}</p>
      <Field className="mt-5">
        <FieldLabel htmlFor="vault-new-password">{t('vault.masterPassword')}</FieldLabel>
        <PasswordInput
          id="vault-new-password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoFocus
          aria-invalid={tooShort}
        />
        <StrengthMeter t={t} score={password.length === 0 ? -1 : strength} />
        {tooShort && (
          <FieldDescription className="text-destructive">
            {t('vault.tooShort', { min: MASTER_PASSWORD_MIN_LENGTH })}
          </FieldDescription>
        )}
      </Field>
      <Field className="mt-3">
        <FieldLabel htmlFor="vault-confirm-password">{t('vault.confirmPassword')}</FieldLabel>
        <PasswordInput
          id="vault-confirm-password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          aria-invalid={mismatch}
        />
        {mismatch && (
          <FieldDescription className="text-destructive">{t('vault.mismatch')}</FieldDescription>
        )}
      </Field>
      <div className="mt-4 flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
        <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
        <span>{t('vault.noRecovery')}</span>
      </div>
      <Button type="submit" className="mt-4 w-full" disabled={!canSubmit}>
        {pending && <Spinner />}
        {t('vault.create')}
      </Button>
    </Card>
  )
}

function RecoverForm({ onBack, onNoKey }: { onBack: () => void; onNoKey: () => void }) {
  const t = useT()
  const recover = useVaultStore((state) => state.recover)
  const [recoveryKey, setRecoveryKey] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tooShort = password.length > 0 && password.length < MASTER_PASSWORD_MIN_LENGTH
  const mismatch = confirm.length > 0 && confirm !== password
  const canSubmit =
    recoveryKey.trim().length > 0 &&
    password.length >= MASTER_PASSWORD_MIN_LENGTH &&
    confirm === password &&
    !pending

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setPending(true)
    setError(null)
    try {
      const result = await recover(recoveryKey, password)
      if (result.error) {
        setError(attemptErrorMessage(t, result.error, result.status.retryAfterMs))
      } else {
        setRecoveryKey('')
        setPassword('')
        setConfirm('')
        toast.success(t('recovery.recovered'))
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('vault.unlockFailed'))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card onSubmit={(event) => void submit(event)}>
      <div className="bg-muted mb-4 flex size-10 items-center justify-center rounded-lg">
        <KeyRoundIcon className="size-5" />
      </div>
      <h2 className="font-heading text-lg font-semibold">{t('recovery.title')}</h2>
      <p className="text-muted-foreground mt-1 text-sm">{t('recovery.description')}</p>
      <Field className="mt-4">
        <FieldLabel htmlFor="recovery-key">{t('recovery.keyLabel')}</FieldLabel>
        <PasswordInput
          id="recovery-key"
          autoComplete="off"
          autoFocus
          value={recoveryKey}
          onChange={(event) => setRecoveryKey(event.target.value)}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
          className="font-mono"
          aria-invalid={error !== null}
        />
        {error && <p className="text-destructive text-xs">{error}</p>}
      </Field>
      <Field className="mt-3">
        <FieldLabel htmlFor="recovery-new-password">{t('recovery.newPassword')}</FieldLabel>
        <PasswordInput
          id="recovery-new-password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={tooShort}
        />
        <StrengthMeter t={t} score={password.length === 0 ? -1 : passwordStrength(password)} />
        {tooShort && (
          <FieldDescription className="text-destructive">
            {t('vault.tooShort', { min: MASTER_PASSWORD_MIN_LENGTH })}
          </FieldDescription>
        )}
      </Field>
      <Field className="mt-3">
        <FieldLabel htmlFor="recovery-confirm-password">{t('vault.confirmPassword')}</FieldLabel>
        <PasswordInput
          id="recovery-confirm-password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          aria-invalid={mismatch}
        />
        {mismatch && (
          <FieldDescription className="text-destructive">{t('vault.mismatch')}</FieldDescription>
        )}
      </Field>
      <Button type="submit" className="mt-4 w-full" disabled={!canSubmit}>
        {pending && <Spinner />}
        {t('recovery.submit')}
      </Button>
      <div className="mt-2 flex justify-between">
        <Button type="button" variant="link" size="sm" className="px-0" onClick={onBack}>
          {t('recovery.back')}
        </Button>
        <Button type="button" variant="link" size="sm" className="px-0" onClick={onNoKey}>
          {t('recovery.noKey')}
        </Button>
      </div>
    </Card>
  )
}

function ResetForm({ onBack }: { onBack: () => void }) {
  const t = useT()
  const recoveryKeyEnabled = useVaultStore((state) => state.status.recoveryKeyEnabled)
  const reset = useVaultStore((state) => state.reset)
  const [typed, setTyped] = useState('')
  const [pending, setPending] = useState(false)
  const word = t('recovery.resetWord')
  const canSubmit = typed.trim().toUpperCase() === word && !pending

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    setPending(true)
    try {
      const file = await reset()
      toast.success(t('recovery.resetDone', { file }))
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : t('settings.saveFailed'))
      setPending(false)
    }
  }

  return (
    <Card onSubmit={(event) => void submit(event)}>
      <div className="bg-destructive/10 text-destructive mb-4 flex size-10 items-center justify-center rounded-lg">
        <TriangleAlertIcon className="size-5" />
      </div>
      <h2 className="font-heading text-lg font-semibold">{t('recovery.resetTitle')}</h2>
      {!recoveryKeyEnabled && (
        <p className="text-muted-foreground mt-1 text-sm">{t('recovery.noKeyConfigured')}</p>
      )}
      <p className="text-muted-foreground mt-2 text-sm">{t('recovery.resetDescription')}</p>
      <Field className="mt-4">
        <FieldLabel htmlFor="vault-reset-confirm">
          {t('recovery.resetConfirm', { word })}
        </FieldLabel>
        <Input
          id="vault-reset-confirm"
          autoComplete="off"
          spellCheck={false}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </Field>
      <Button type="submit" variant="destructive" className="mt-4 w-full" disabled={!canSubmit}>
        {pending && <Spinner />}
        {t('recovery.resetButton')}
      </Button>
      <Button type="button" variant="link" size="sm" className="mt-1 w-full" onClick={onBack}>
        {t('recovery.back')}
      </Button>
    </Card>
  )
}
