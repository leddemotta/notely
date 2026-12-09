import { useState } from 'react'
import { CheckIcon, CopyIcon, RefreshCwIcon } from 'lucide-react'
import { toast } from 'sonner'
import {
  DEFAULT_PASSWORD_OPTIONS,
  estimateEntropyBits,
  generatePassword,
  type PasswordGeneratorOptions
} from '@shared/utils/password-generator'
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
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'

interface PasswordGeneratorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When provided, a "Use password" button hands the value to the caller (e.g. a form). */
  onUse?: (password: string) => void
}

export function PasswordGeneratorDialog({
  open,
  onOpenChange,
  onUse
}: PasswordGeneratorDialogProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <GeneratorBody onClose={() => onOpenChange(false)} onUse={onUse} />}
      </DialogContent>
    </Dialog>
  )
}

function GeneratorBody({
  onClose,
  onUse
}: {
  onClose: () => void
  onUse?: (password: string) => void
}) {
  const t = useT()
  const [options, setOptions] = useState<PasswordGeneratorOptions>(DEFAULT_PASSWORD_OPTIONS)
  const [password, setPassword] = useState(() => generatePassword(DEFAULT_PASSWORD_OPTIONS))
  const [error, setError] = useState<string | null>(null)

  const regenerate = (next: PasswordGeneratorOptions) => {
    setOptions(next)
    try {
      setPassword(generatePassword(next))
      setError(null)
    } catch {
      setError(t('generator.error'))
    }
  }

  const bits = estimateEntropyBits(options)
  const strength =
    bits >= 100
      ? t('generator.veryStrong')
      : bits >= 70
        ? t('generator.strong')
        : bits >= 50
          ? t('generator.fair')
          : t('generator.weak')

  const toggle = (key: keyof Omit<PasswordGeneratorOptions, 'length'>, label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        checked={options[key]}
        onCheckedChange={(checked) => regenerate({ ...options, [key]: checked === true })}
      />
      {label}
    </label>
  )

  const copy = async () => {
    try {
      const { clearsInSeconds } = await notely.vault.copyText({ text: password })
      toast.success(t('generator.copiedClears', { seconds: clearsInSeconds }))
    } catch {
      toast.error(t('common.clipboardUnavailable'))
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('generator.title')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('generator.description')}</DialogDescription>
        <div className="flex flex-col gap-4 py-2">
          <div className="flex items-center gap-2">
            <code className="bg-muted min-w-0 flex-1 rounded-md px-3 py-2 font-mono text-sm break-all select-text">
              {password}
            </code>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t('generator.regenerate')}
                    onClick={() => regenerate(options)}
                  />
                }
              >
                <RefreshCwIcon />
              </TooltipTrigger>
              <TooltipContent>{t('generator.regenerate')}</TooltipContent>
            </Tooltip>
          </div>
          <div className="text-muted-foreground flex items-center justify-between text-xs">
            <span className={cn(bits < 50 && 'text-destructive')}>{strength}</span>
            <span>{t('generator.entropy', { bits })}</span>
          </div>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="generator-length" className="w-24">
              {t('generator.length')}
            </FieldLabel>
            <Input
              id="generator-length"
              type="number"
              min={8}
              max={128}
              className="w-24"
              value={options.length}
              onChange={(event) =>
                regenerate({
                  ...options,
                  length: Math.min(128, Math.max(8, Number(event.target.value) || 8))
                })
              }
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            {toggle('uppercase', t('generator.uppercase'))}
            {toggle('lowercase', t('generator.lowercase'))}
            {toggle('numbers', t('generator.numbers'))}
            {toggle('symbols', t('generator.symbols'))}
            {toggle('excludeAmbiguous', t('generator.excludeAmbiguous'))}
          </div>
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t('common.close')}
        </Button>
        <Button variant={onUse ? 'outline' : 'default'} onClick={() => void copy()}>
          <CopyIcon />
          {t('generator.copy')}
        </Button>
        {onUse && (
          <Button
            onClick={() => {
              onUse(password)
              onClose()
            }}
          >
            <CheckIcon />
            {t('generator.use')}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}
