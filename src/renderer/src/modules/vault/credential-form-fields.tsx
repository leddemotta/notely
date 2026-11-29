import { EyeIcon, EyeOffIcon, WandSparklesIcon } from 'lucide-react'
import { useState } from 'react'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '@/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/i18n'

export interface Option {
  value: string
  label: string
}

export function SelectField({
  id,
  label,
  items,
  value,
  onChange
}: {
  id: string
  label: string
  items: Option[]
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select items={items} value={value} onValueChange={(next) => onChange(String(next))}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

/**
 * Secret input. When editing an existing entry the field starts empty and "leave empty to keep"
 * is shown, so the stored secret never has to be sent to the renderer to edit other fields.
 */
export function SecretInput({
  id,
  label,
  value,
  onChange,
  editing,
  multiline,
  onGenerate
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  editing: boolean
  multiline?: boolean
  onGenerate?: () => void
}): React.JSX.Element {
  const t = useT()
  const [visible, setVisible] = useState(false)
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {multiline ? (
        <Textarea
          id={id}
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
          autoComplete="off"
          className="font-mono text-xs"
          placeholder={editing ? t('vault.keepSecret') : ''}
        />
      ) : (
        <InputGroup>
          <InputGroupInput
            id={id}
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete="new-password"
            spellCheck={false}
            className="font-mono"
            placeholder={editing ? t('vault.keepSecret') : ''}
          />
          <InputGroupAddon align="inline-end">
            {onGenerate && (
              <InputGroupButton
                variant="ghost"
                size="icon-xs"
                aria-label={t('passwords.generate')}
                onClick={onGenerate}
              >
                <WandSparklesIcon />
              </InputGroupButton>
            )}
            <InputGroupButton
              variant="ghost"
              size="icon-xs"
              aria-label={visible ? t('secret.hide') : t('vault.show')}
              onClick={() => setVisible((state) => !state)}
            >
              {visible ? <EyeOffIcon /> : <EyeIcon />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      )}
      {editing && <FieldDescription>{t('vault.keepSecretHint')}</FieldDescription>}
    </Field>
  )
}
