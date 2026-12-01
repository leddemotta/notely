import { useNavigate } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/i18n'

type VaultSection = 'passwords' | 'api-keys'

const VAULT_SECTION_PATHS: Record<VaultSection, string> = {
  passwords: '/passwords',
  'api-keys': '/passwords/api-keys'
}

/** Switches between the two vault lists that share the Passwords route. */
export function VaultSectionTabs({ value }: { value: VaultSection }): React.JSX.Element {
  const t = useT()
  const navigate = useNavigate()
  return (
    <Tabs
      value={value}
      onValueChange={(next) => navigate(VAULT_SECTION_PATHS[next as VaultSection])}
    >
      <TabsList>
        <TabsTrigger value="passwords">{t('nav.passwords')}</TabsTrigger>
        <TabsTrigger value="api-keys">{t('nav.apiKeys')}</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
