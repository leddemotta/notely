import { NavLink, useParams } from 'react-router'
import {
  BotIcon,
  DatabaseIcon,
  HardDriveIcon,
  InfoIcon,
  KeyboardIcon,
  PaletteIcon,
  PenLineIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  TagIcon
} from 'lucide-react'
import { PageShell } from '@/components/shared/page-shell'
import { useT } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { cn } from '@/lib/utils'
import {
  AboutSection,
  AppearanceSection,
  BackupSection,
  EditorSection,
  GeneralSection,
  SecuritySection,
  ShortcutsSection,
  StorageSection
} from './settings-sections'
import { TagSettings } from './tag-settings'
import { AiAgentsSection } from './mcp-settings'

const SECTIONS: Array<{
  id: string
  label: MessageKey
  icon: typeof InfoIcon
  component: () => React.JSX.Element
}> = [
  {
    id: 'general',
    label: 'settings.general',
    icon: SlidersHorizontalIcon,
    component: GeneralSection
  },
  {
    id: 'appearance',
    label: 'settings.appearance',
    icon: PaletteIcon,
    component: AppearanceSection
  },
  { id: 'editor', label: 'settings.editor', icon: PenLineIcon, component: EditorSection },
  { id: 'tags', label: 'settings.tags', icon: TagIcon, component: TagSettings },
  { id: 'security', label: 'settings.security', icon: ShieldIcon, component: SecuritySection },
  { id: 'storage', label: 'settings.storage', icon: HardDriveIcon, component: StorageSection },
  { id: 'backup', label: 'settings.backup', icon: DatabaseIcon, component: BackupSection },
  { id: 'shortcuts', label: 'settings.shortcuts', icon: KeyboardIcon, component: ShortcutsSection },
  { id: 'ai-agents', label: 'settings.aiAgents', icon: BotIcon, component: AiAgentsSection },
  { id: 'about', label: 'settings.about', icon: InfoIcon, component: AboutSection }
]

export function SettingsPage(): React.JSX.Element {
  const t = useT()
  const { section = 'general' } = useParams()
  const active = SECTIONS.find((item) => item.id === section) ?? SECTIONS[0]
  const Section = active.component

  return (
    <PageShell title={t('settings.title')} description={t('settings.description')} scroll={false}>
      <div className="flex h-full min-h-0">
        <nav
          data-slot="settings-nav"
          className="w-56 shrink-0 overflow-y-auto border-r p-3"
          aria-label={t('settings.sections')}
        >
          <ul className="flex flex-col gap-0.5">
            {SECTIONS.map((item) => (
              <li key={item.id}>
                <NavLink
                  to={`/settings/${item.id}`}
                  className={({ isActive }) =>
                    cn(
                      'hover:bg-accent flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors',
                      (isActive || (item.id === 'general' && section === 'general')) &&
                        'bg-accent font-medium'
                    )
                  }
                >
                  <item.icon className="text-muted-foreground size-4" />
                  {t(item.label)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-2xl px-6 py-5">
            <h2 className="font-heading mb-4 text-base font-semibold">{t(active.label)}</h2>
            <Section />
          </div>
        </div>
      </div>
    </PageShell>
  )
}
