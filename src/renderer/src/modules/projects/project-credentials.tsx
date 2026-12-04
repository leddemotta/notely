import { useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRightIcon,
  CopyIcon,
  KeyRoundIcon,
  LockOpenIcon,
  PlusIcon,
  ShieldIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { LockedValue, SecretField } from '@/components/shared/secret-field'
import { VaultLockedState } from '@/components/shared/vault-locked-state'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import {
  CREDENTIAL_TYPE_KEYS,
  ENVIRONMENT_KEYS,
  ENVIRONMENT_CLASS,
  ENVIRONMENT_VARIANT
} from '@/lib/vault-labels'
import { ApiKeyDialog, PasswordDialog } from '@/modules/vault/credential-dialog'
import type { useVaultEntries } from '@/modules/vault/use-vault-entries'
import { useVaultStore } from '@/stores/vault-store'

interface ProjectCredentialsProps {
  projectId: string
  projects: Project[]
  /** Loaded by the project page, which also shows the count on the tab. */
  apiKeys: ReturnType<typeof useVaultEntries<'api_key'>>
  passwords: ReturnType<typeof useVaultEntries<'password'>>
}

/**
 * Vault entries assigned to one project. Only summaries are listed; secrets are fetched on demand
 * by SecretField (reveal) or copied in the main process.
 */
export function ProjectCredentials({
  projectId,
  projects,
  apiKeys,
  passwords
}: ProjectCredentialsProps): React.JSX.Element {
  const t = useT()
  const locked = useVaultStore((state) => state.locked)
  const initialized = useVaultStore((state) => state.status.initialized)
  const requestUnlock = useVaultStore((state) => state.requestUnlock)
  const [adding, setAdding] = useState<'api_key' | 'password' | null>(null)
  const moduleName = t('detail.vaultModule')

  // Locked but listable (device-bound index): names show, access data waits for the unlock.
  if (locked && (!initialized || apiKeys.indexAvailable === false)) {
    return <VaultLockedState moduleName={moduleName} />
  }
  const whenUnlocked = (action: () => void) => () => (locked ? requestUnlock(moduleName) : action())

  const projectKeys = apiKeys.entries.filter((entry) => entry.projectId === projectId)
  const projectPasswords = passwords.entries.filter((entry) => entry.projectId === projectId)

  const copyLogin = async (value: string) => {
    try {
      const { clearsInSeconds } = await notely.vault.copyText({ text: value })
      toast.success(t('passwords.loginCopied', { seconds: clearsInSeconds }))
    } catch {
      toast.error(t('common.clipboardUnavailable'))
    }
  }

  return (
    <div className="flex flex-col gap-5 px-6 py-5">
      <div className="flex items-center justify-end gap-2">
        {locked && (
          <>
            <span className="text-muted-foreground mr-auto text-xs">{t('vault.lockedHint')}</span>
            <Button size="sm" variant="outline" onClick={() => requestUnlock(moduleName)}>
              <LockOpenIcon />
              {t('vault.unlockVault')}
            </Button>
          </>
        )}
        <Button size="sm" variant="outline" onClick={whenUnlocked(() => setAdding('api_key'))}>
          <PlusIcon />
          {t('apiKeys.add')}
        </Button>
        <Button size="sm" variant="outline" onClick={whenUnlocked(() => setAdding('password'))}>
          <PlusIcon />
          {t('passwords.add')}
        </Button>
      </div>

      {projectKeys.length === 0 && projectPasswords.length === 0 ? (
        <EmptyState
          icon={ShieldIcon}
          title={t('detail.noCredentials')}
          description={t('detail.noCredentialsDescription')}
        />
      ) : (
        <>
          {projectKeys.length > 0 && (
            <CredentialSection
              icon={KeyRoundIcon}
              title={t('detail.apiKeys')}
              count={projectKeys.length}
              to="/passwords/api-keys"
              moduleName={t('apiKeys.title')}
            >
              {projectKeys.map((entry) => (
                <CredentialRow
                  key={entry.id}
                  name={entry.name}
                  meta={
                    <>
                      <span>{t(CREDENTIAL_TYPE_KEYS[entry.credentialType])}</span>
                      <Badge
                        variant={ENVIRONMENT_VARIANT[entry.environment]}
                        className={ENVIRONMENT_CLASS[entry.environment]}
                      >
                        {t(ENVIRONMENT_KEYS[entry.environment])}
                      </Badge>
                    </>
                  }
                >
                  <SecretField entryId={entry.id} labelKey="secret.apiKey" className="w-64" />
                </CredentialRow>
              ))}
            </CredentialSection>
          )}
          {projectPasswords.length > 0 && (
            <CredentialSection
              icon={ShieldIcon}
              title={t('detail.passwords')}
              count={projectPasswords.length}
              to="/passwords"
              moduleName={t('passwords.title')}
            >
              {projectPasswords.map((entry) => (
                <CredentialRow
                  key={entry.id}
                  name={entry.name}
                  meta={
                    locked ? (
                      <LockedValue className="-ml-1.5 h-5" />
                    ) : entry.loginIdentifier ? (
                      <span className="flex min-w-0 items-center gap-1">
                        <span className="truncate">{entry.loginIdentifier}</span>
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-6"
                                aria-label={t('passwords.copyLogin')}
                                onClick={() => void copyLogin(entry.loginIdentifier)}
                              />
                            }
                          >
                            <CopyIcon className="size-3" />
                          </TooltipTrigger>
                          <TooltipContent>{t('passwords.copyLogin')}</TooltipContent>
                        </Tooltip>
                      </span>
                    ) : null
                  }
                >
                  <SecretField entryId={entry.id} labelKey="secret.password" className="w-64" />
                </CredentialRow>
              ))}
            </CredentialSection>
          )}
        </>
      )}

      <ApiKeyDialog
        open={adding === 'api_key'}
        entry={null}
        projects={projects}
        defaultProjectId={projectId}
        onClose={() => setAdding(null)}
        onSaved={() => void apiKeys.reload()}
      />
      <PasswordDialog
        open={adding === 'password'}
        entry={null}
        projects={projects}
        defaultProjectId={projectId}
        onClose={() => setAdding(null)}
        onSaved={() => void passwords.reload()}
      />
    </div>
  )
}

function CredentialSection({
  icon: Icon,
  title,
  count,
  to,
  moduleName,
  children
}: {
  icon: typeof KeyRoundIcon
  title: string
  count: number
  to: string
  moduleName: string
  children: React.ReactNode
}) {
  const t = useT()
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Icon className="text-muted-foreground size-4" />
        <h2 className="font-heading text-sm font-semibold">{title}</h2>
        <span className="text-muted-foreground text-sm">{count}</span>
        <Button
          variant="link"
          size="sm"
          className="ml-auto"
          render={<Link to={to} />}
          nativeButton={false}
        >
          {t('detail.manageInVault', { module: moduleName })}
          <ArrowRightIcon />
        </Button>
      </div>
      <Card size="sm" className="py-0">
        <CardContent className="divide-y px-0">{children}</CardContent>
      </Card>
    </section>
  )
}

function CredentialRow({
  name,
  meta,
  children
}: {
  name: string
  meta: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-4 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{name}</div>
        {meta && (
          <div className="text-muted-foreground mt-0.5 flex items-center gap-2 text-xs">{meta}</div>
        )}
      </div>
      {children}
    </div>
  )
}
