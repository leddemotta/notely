import { useState } from 'react'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '@/components/ui/input-group'
import { useT } from '@/i18n'

type PasswordInputProps = Omit<React.ComponentProps<typeof InputGroupInput>, 'type'>

/**
 * Password / PIN field with an eye button that shows or hides what was typed. It always starts
 * hidden, and the typed value stays in component state only (never in a store).
 */
export function PasswordInput({ className, ...props }: PasswordInputProps): React.JSX.Element {
  const t = useT()
  const [visible, setVisible] = useState(false)
  return (
    <InputGroup className={className}>
      <InputGroupInput {...props} type={visible ? 'text' : 'password'} spellCheck={false} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          variant="ghost"
          size="icon-xs"
          aria-label={visible ? t('secret.hide') : t('vault.show')}
          aria-pressed={visible}
          onClick={() => setVisible((state) => !state)}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}
