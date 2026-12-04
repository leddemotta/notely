import { useEffect, useState } from 'react'
import { CopyIcon, EyeIcon, EyeOffIcon, LockIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useVaultStore } from '@/stores/vault-store'

interface SecretFieldProps {
  /** Vault entry whose secret is shown. The value is fetched from the main process on reveal. */
  entryId: string
  /** Seconds a revealed value stays visible before it is hidden again. */
  revealSeconds?: number
  /** Message key of the label used in toasts and aria labels ("API key" / "Password"). */
  labelKey: MessageKey
  className?: string
}

const MASK = '•'.repeat(16)

/**
 * Masked secret with temporary reveal and copy actions. The decrypted value lives only in this
 * component's local state while revealed and is dropped when hidden, on timeout or on lock.
 * Copying happens in the main process, which clears the clipboard after the configured timeout.
 */
export function SecretField({
  entryId,
  revealSeconds = 10,
  labelKey,
  className
}: SecretFieldProps) {
  const t = useT()
  const label = t(labelKey)
  const locked = useVaultStore((state) => state.locked)
  const requestUnlock = useVaultStore((state) => state.requestUnlock)
  const [value, setValue] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const revealed = value !== null && !locked
  const multiline = value?.includes('\n') ?? false

  useEffect(() => {
    if (value === null) return
    const timer = setTimeout(() => setValue(null), revealSeconds * 1000)
    return () => clearTimeout(timer)
  }, [value, revealSeconds])

  const toggle = async () => {
    if (locked) {
      requestUnlock()
      return
    }
    if (revealed) {
      setValue(null)
      return
    }
    setPending(true)
    try {
      const result = await notely.vault.reveal({ id: entryId })
      setValue(result.value)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('vault.unlockFailed'))
    } finally {
      setPending(false)
    }
  }

  const copy = async () => {
    if (locked) {
      requestUnlock()
      return
    }
    try {
      const { clearsInSeconds } = await notely.vault.copy({ id: entryId })
      toast.success(t('secret.copied', { label, seconds: clearsInSeconds }))
    } catch {
      toast.error(t('common.clipboardUnavailable'))
    }
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-1', className)}>
      <code
        className={cn(
          'bg-muted min-w-0 flex-1 truncate rounded-md px-2 py-1 font-mono text-xs select-text',
          multiline && revealed && 'break-all whitespace-pre-wrap'
        )}
        aria-label={
          revealed ? t('secret.revealLabel', { label }) : t('secret.hideLabel', { label })
        }
      >
        {revealed ? value : MASK}
      </code>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={() => void toggle()}
              disabled={pending}
              aria-label={
                revealed ? t('secret.hideLabel', { label }) : t('secret.revealLabel', { label })
              }
            />
          }
        >
          {pending ? (
            <Spinner className="size-3.5" />
          ) : revealed ? (
            <EyeOffIcon className="size-3.5" />
          ) : (
            <EyeIcon className="size-3.5" />
          )}
        </TooltipTrigger>
        <TooltipContent>
          {revealed ? t('secret.hide') : t('secret.reveal', { seconds: revealSeconds })}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={() => void copy()}
              aria-label={t('secret.copyLabel', { label })}
            />
          }
        >
          <CopyIcon className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent>{t('common.copy')}</TooltipContent>
      </Tooltip>
    </div>
  )
}

/**
 * Placeholder for a field hidden while the vault is locked (login identifier, notes…). Clicking
 * it opens the unlock dialog.
 */
export function LockedValue({ className }: { className?: string }): React.JSX.Element {
  const t = useT()
  const requestUnlock = useVaultStore((state) => state.requestUnlock)
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      onClick={() => requestUnlock()}
      className={cn(
        'text-muted-foreground hover:text-foreground -ml-2 gap-1 font-normal',
        className
      )}
    >
      <LockIcon className="size-3" />
      {t('vault.unlockToSee')}
    </Button>
  )
}
