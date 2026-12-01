import type {
  CredentialType,
  Environment,
  IdentifierType,
  VaultAttemptError
} from '@shared/schemas/vault'
import type { MessageKey } from '@/i18n/en'
import type { Translate } from '@/i18n'

export const CREDENTIAL_TYPE_KEYS: Record<CredentialType, MessageKey> = {
  api_key: 'credential.apiKey',
  access_token: 'credential.accessToken',
  secret_key: 'credential.secretKey',
  private_key: 'credential.privateKey',
  ssh_key: 'credential.sshKey',
  webhook_secret: 'credential.webhookSecret',
  database_connection_string: 'credential.connectionString',
  certificate: 'credential.certificate',
  other: 'credential.other'
}

export const ENVIRONMENT_KEYS: Record<Environment, MessageKey> = {
  production: 'environment.production',
  staging: 'environment.staging',
  development: 'environment.development',
  testing: 'environment.testing',
  other: 'environment.other'
}

export const IDENTIFIER_TYPE_KEYS: Record<IdentifierType, MessageKey> = {
  email: 'identifier.email',
  username: 'identifier.username',
  cpf: 'identifier.cpf',
  cnpj: 'identifier.cnpj',
  phone: 'identifier.phone',
  other: 'identifier.other'
}

export const ENVIRONMENT_VARIANT: Record<
  Environment,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  production: 'secondary',
  staging: 'default',
  development: 'secondary',
  testing: 'outline',
  other: 'outline'
}

/** Extra badge classes per environment: production is green (text keeps WCAG AA contrast). */
export const ENVIRONMENT_CLASS: Partial<Record<Environment, string>> = {
  production: 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400'
}

export function attemptErrorMessage(
  t: Translate,
  error: VaultAttemptError,
  retryAfterMs: number
): string {
  switch (error) {
    case 'INVALID_PASSWORD':
      return retryAfterMs > 0
        ? t('vault.wrongPasswordWait', { seconds: Math.ceil(retryAfterMs / 1000) })
        : t('vault.wrongPassword')
    case 'INVALID_PIN':
      return t('vault.wrongPin')
    case 'PIN_DISABLED':
      return t('vault.pinDisabled')
    case 'PIN_UNAVAILABLE':
      return t('vault.pinUnavailable')
    case 'THROTTLED':
      return t('vault.throttled', { seconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) })
    case 'INVALID_RECOVERY_KEY':
      return retryAfterMs > 0
        ? t('recovery.wrongKeyWait', { seconds: Math.ceil(retryAfterMs / 1000) })
        : t('recovery.wrongKey')
  }
}
