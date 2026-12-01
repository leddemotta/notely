import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import type { ThemeMode } from '@shared/schemas/settings'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { SidebarMenuButton } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import { useResolvedTheme, useThemeMode } from '@/hooks/use-theme'
import { NAV_ICON_CLASS } from '@/lib/navigation'
import { useT } from '@/i18n'
import type { MessageKey } from '@/i18n/en'

const OPTIONS: Array<{ value: ThemeMode; label: MessageKey; icon: typeof SunIcon }> = [
  { value: 'light', label: 'theme.light', icon: SunIcon },
  { value: 'dark', label: 'theme.dark', icon: MoonIcon },
  { value: 'system', label: 'theme.system', icon: MonitorIcon }
]

interface ThemeSwitcherProps {
  /** `sidebar` renders as a sidebar menu button; `button` as an icon button (title bars, toolbars). */
  variant?: 'sidebar' | 'button'
}

export function ThemeSwitcher({ variant = 'sidebar' }: ThemeSwitcherProps): React.JSX.Element {
  const t = useT()
  const [mode, setMode] = useThemeMode()
  const resolved = useResolvedTheme()
  const Icon = resolved === 'dark' ? MoonIcon : SunIcon
  const current = OPTIONS.find((option) => option.value === mode)!

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          variant === 'sidebar' ? (
            <SidebarMenuButton tooltip={t('nav.theme')} />
          ) : (
            <Button variant="ghost" size="icon" aria-label={t('nav.theme')} />
          )
        }
      >
        <Icon className={variant === 'sidebar' ? NAV_ICON_CLASS : 'size-4'} />
        {variant === 'sidebar' && (
          <>
            <span className="flex-1 font-semibold">{t('nav.theme')}</span>
            <span className="text-sidebar-foreground/90 text-xs group-data-[collapsible=icon]:hidden">
              {t(current.label)}
            </span>
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-40">
        {OPTIONS.map((option) => (
          <DropdownMenuItem key={option.value} onClick={() => void setMode(option.value)}>
            <option.icon className="size-4" />
            <span className="flex-1">{t(option.label)}</span>
            {option.value === mode && <CheckIcon className="size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
