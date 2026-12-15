import { useEffect, useMemo, useState } from 'react'
import { matchesTags } from '@/lib/tag-filter'
import { TagList, TagPicker } from '@/components/shared/tags'
import { useSearchParams } from 'react-router'
import {
  ExternalLinkIcon,
  KeyRoundIcon,
  LockIcon,
  LockOpenIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import { ENVIRONMENTS, type ApiKeySummary } from '@shared/schemas/vault'
import { displayHost } from '@shared/utils/url'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { EmptyState } from '@/components/shared/empty-state'
import { PageShell } from '@/components/shared/page-shell'
import { LockedValue, SecretField } from '@/components/shared/secret-field'
import { VaultLockedState } from '@/components/shared/vault-locked-state'
import { useLocale, useT } from '@/i18n'
import { formatShortDate, todayIso } from '@/lib/format'
import { notely } from '@/lib/notely-api'
import {
  CREDENTIAL_TYPE_KEYS,
  ENVIRONMENT_KEYS,
  ENVIRONMENT_CLASS,
  ENVIRONMENT_VARIANT
} from '@/lib/vault-labels'
import { useProjectsStore } from '@/stores/projects-store'
import { useVaultStore } from '@/stores/vault-store'
import { ApiKeyDialog } from '@/modules/vault/credential-dialog'
import { DeleteEntryDialog } from '@/modules/vault/delete-entry-dialog'
import { useVaultEntries } from '@/modules/vault/use-vault-entries'
import { VaultSectionTabs } from '@/modules/vault/vault-section-tabs'
import { useDatePattern } from '@/hooks/use-date-format'

export function ApiKeysPage(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const datePattern = useDatePattern()
  const locked = useVaultStore((state) => state.locked)
  const initialized = useVaultStore((state) => state.status.initialized)
  const lock = useVaultStore((state) => state.lock)
  const requestUnlock = useVaultStore((state) => state.requestUnlock)
  const projects = useProjectsStore((state) => state.projects)
  const { entries, loading, error, reload, indexAvailable } = useVaultEntries('api_key')
  const moduleName = t('apiKeys.moduleName')
  // Locked but listable: names stay visible, secrets and descriptions wait for the unlock dialog.
  const lockedPage = locked && (!initialized || indexAvailable === false)
  const whenUnlocked = (action: () => void) => () => (locked ? requestUnlock(moduleName) : action())
  const [query, setQuery] = useState('')
  const [environment, setEnvironment] = useState('all')
  const [projectFilter, setProjectFilter] = useState('all')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [dialog, setDialog] = useState<{ open: boolean; entry: ApiKeySummary | null }>({
    open: false,
    entry: null
  })
  const [pendingDelete, setPendingDelete] = useState<ApiKeySummary | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()

  useEffect(() => {
    if (searchParams.get('new') !== '1' || locked) return
    setSearchParams({}, { replace: true })
    void Promise.resolve().then(() => setDialog({ open: true, entry: null }))
  }, [searchParams, setSearchParams, locked])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries
      .filter((key) => environment === 'all' || key.environment === environment)
      .filter((key) => projectFilter === 'all' || key.projectId === projectFilter)
      .filter((key) => matchesTags(key.tagIds, tagFilter))
      .filter(
        (key) =>
          needle.length === 0 ||
          `${key.name} ${key.category} ${key.description ?? ''} ${key.websiteUrl ?? ''}`
            .toLowerCase()
            .includes(needle)
      )
  }, [entries, environment, projectFilter, query, tagFilter])

  const environmentItems = [
    { value: 'all', label: t('apiKeys.allEnvironments') },
    ...ENVIRONMENTS.map((value) => ({ value, label: t(ENVIRONMENT_KEYS[value]) }))
  ]
  const projectItems = [
    { value: 'all', label: t('bookmarks.allProjects') },
    ...projects.map((project) => ({ value: project.id, label: project.name }))
  ]
  const openUrl = (url: string) =>
    void notely.shell.openExternal(url).catch(() => toast.error(t('common.linkFailed')))

  return (
    <PageShell
      title={t('apiKeys.title')}
      description={t('apiKeys.description')}
      actions={
        <>
          {!locked && (
            <Button
              variant="outline"
              onClick={() => void lock().then(() => toast.success(t('vault.locked')))}
            >
              <LockIcon />
              {t('vault.lockButton')}
            </Button>
          )}
          {locked && !lockedPage && (
            <Button variant="outline" onClick={() => requestUnlock(moduleName)}>
              <LockOpenIcon />
              {t('vault.unlockVault')}
            </Button>
          )}
          <Button
            disabled={lockedPage}
            onClick={whenUnlocked(() => setDialog({ open: true, entry: null }))}
          >
            <PlusIcon />
            {t('apiKeys.add')}
          </Button>
        </>
      }
      toolbar={
        <>
          <VaultSectionTabs value="api-keys" />
          {!lockedPage && (
            <>
              <InputGroup className="h-8 w-64">
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder={t('apiKeys.searchPlaceholder')}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </InputGroup>
              <Select
                items={environmentItems}
                value={environment}
                onValueChange={(value) => setEnvironment(String(value))}
              >
                <SelectTrigger size="sm" className="w-48" aria-label={t('apiKeys.colEnvironment')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {environmentItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                items={projectItems}
                value={projectFilter}
                onValueChange={(value) => setProjectFilter(String(value))}
              >
                <SelectTrigger size="sm" className="w-44" aria-label={t('apiKeys.colProject')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {projectItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <TagPicker variant="filter" value={tagFilter} onChange={setTagFilter} />
            </>
          )}
        </>
      }
    >
      {lockedPage ? (
        <VaultLockedState moduleName={moduleName} />
      ) : error ? (
        <div className="p-6">
          <EmptyState
            icon={TriangleAlertIcon}
            title={t('vault.loadFailed')}
            description={error}
            action={
              <Button variant="outline" onClick={() => void reload()}>
                {t('common.retry')}
              </Button>
            }
          />
        </div>
      ) : loading && entries.length === 0 ? (
        <div className="flex flex-col gap-2 px-6 py-5">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-12 rounded-lg" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={KeyRoundIcon}
            title={entries.length === 0 ? t('apiKeys.emptyTitle') : t('apiKeys.noMatch')}
            description={
              entries.length === 0 ? t('apiKeys.emptyDescription') : t('apiKeys.noMatchDescription')
            }
            action={
              entries.length === 0 ? (
                <Button onClick={whenUnlocked(() => setDialog({ open: true, entry: null }))}>
                  <PlusIcon />
                  {t('apiKeys.add')}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="px-6 py-5">
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('apiKeys.colName')}</TableHead>
                  <TableHead>{t('apiKeys.colDescription')}</TableHead>
                  <TableHead>{t('apiKeys.colType')}</TableHead>
                  <TableHead>{t('apiKeys.colEnvironment')}</TableHead>
                  <TableHead>{t('apiKeys.colProject')}</TableHead>
                  <TableHead className="w-[280px]">{t('apiKeys.colSecret')}</TableHead>
                  <TableHead>{t('apiKeys.colExpires')}</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((key) => {
                  const expired = key.expirationDate !== null && key.expirationDate < todayIso()
                  const projectName = projects.find((project) => project.id === key.projectId)?.name
                  return (
                    <TableRow key={key.id}>
                      <TableCell className="max-w-64">
                        <div className="truncate font-medium">{key.name}</div>
                        <div className="text-muted-foreground truncate text-xs">
                          {[key.category, key.websiteUrl ? displayHost(key.websiteUrl) : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        <TagList tagIds={key.tagIds} max={3} className="mt-1" />
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-72">
                        {locked ? (
                          <LockedValue />
                        ) : key.description ? (
                          <div
                            className="line-clamp-2 text-xs whitespace-normal"
                            title={key.description}
                          >
                            {key.description}
                          </div>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {t(CREDENTIAL_TYPE_KEYS[key.credentialType])}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={ENVIRONMENT_VARIANT[key.environment]}
                          className={ENVIRONMENT_CLASS[key.environment]}
                        >
                          {t(ENVIRONMENT_KEYS[key.environment])}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{projectName ?? '—'}</TableCell>
                      <TableCell>
                        <SecretField entryId={key.id} labelKey="secret.apiKey" />
                      </TableCell>
                      <TableCell>
                        {key.expirationDate ? (
                          <span className={expired ? 'text-destructive' : 'text-muted-foreground'}>
                            {expired ? `${t('apiKeys.expired')} · ` : ''}
                            {formatShortDate(key.expirationDate, locale, datePattern)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                aria-label={t('common.actions')}
                              />
                            }
                          >
                            <MoreHorizontalIcon className="size-3.5" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem
                              onClick={whenUnlocked(() => setDialog({ open: true, entry: key }))}
                            >
                              <PencilIcon />
                              {t('common.edit')}
                            </DropdownMenuItem>
                            {key.websiteUrl && (
                              <DropdownMenuItem onClick={() => openUrl(key.websiteUrl!)}>
                                <ExternalLinkIcon />
                                {t('apiKeys.openWebsite')}
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={whenUnlocked(() => setPendingDelete(key))}
                            >
                              <Trash2Icon />
                              {t('common.delete')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <p className="text-muted-foreground mt-3 text-xs">
            {locked ? t('vault.lockedHint') : t('vault.encryptedNote')}
          </p>
        </div>
      )}
      <ApiKeyDialog
        open={dialog.open}
        entry={dialog.entry}
        projects={projects}
        onClose={() => setDialog({ open: false, entry: null })}
        onSaved={() => void reload()}
      />
      <DeleteEntryDialog
        entry={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => void reload()}
      />
    </PageShell>
  )
}
