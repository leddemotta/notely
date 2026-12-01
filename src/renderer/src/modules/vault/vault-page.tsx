import { useParams } from 'react-router'
import { ApiKeysPage } from '@/modules/api-keys/api-keys-page'
import { PasswordsPage } from '@/modules/passwords/passwords-page'

/** Passwords and API keys share one route: `/passwords` and `/passwords/api-keys`. */
export function VaultPage(): React.JSX.Element {
  const { section } = useParams()
  return section === 'api-keys' ? <ApiKeysPage /> : <PasswordsPage />
}
