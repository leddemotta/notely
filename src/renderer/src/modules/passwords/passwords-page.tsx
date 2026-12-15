import { useEffect, useMemo, useState } from 'react'
import { matchesTags } from '@/lib/tag-filter'
import { TagList, TagPicker } from '@/components/shared/tags'
import { useSearchParams } from 'react-router'
import {
  CopyIcon,
  ExternalLinkIcon,
  LockIcon,
  LockOpenIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  Trash2Icon,
  TriangleAlertIcon,
  WandSparklesIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { PasswordSummary } from '@shared/schemas/vault'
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { PageShell } from '@/components/shared/page-shell'
import { LockedValue, SecretField } from '@/components/shared/secret-field'
import { VaultLockedState } from '@/components/shared/vault-locked-state'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { IDENTIFIER_TYPE_KEYS } from '@/lib/vault-labels'
import { useProjectsStore } from '@/stores/projects-store'
import { useVaultStore } from '@/stores/vault-store'
import { PasswordDialog } from '@/modules/vault/credential-dialog'
import { DeleteEntryDialog } from '@/modules/vault/delete-entry-dialog'
import { PasswordGeneratorDialog } from '@/modules/vault/password-generator-dialog'
import { useVaultEntries } from '@/modules/vault/use-vault-entries'
import { VaultSectionTabs } from '@/modules/vault/vault-section-tabs'

export function PasswordsPage(): React.JSX.Element {
  const t = useT()
  const locked = useVaultStore((state) => state.locked)
  const initialized = useVaultStore((state) => state.status.initialized)
  const lock = useVaultStore((state) => state.lock)
  const requestUnlock = useVaultStore((state) => state.requestUnlock)
  const projects = useProjectsStore((state) => state.projects)
  const { entries, loading, error, reload, indexAvailable } = useVaultEntries('password')
  const moduleName = t('passwords.moduleName')
  // Locked but listable: names stay visible, access data waits for the unlock dialog.
  const lockedPage = locked && (!initialized || indexAvailable === false)
  const whenUnlocked = (action: () => void) => () => (locked ? requestUnlock(moduleName) : action())
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [tagFilter, setTagFilter] = useState<string[]>([])
  const [generatorOpen, setGeneratorOpen] = useState(false)
  const [dialog, setDialog] = useState<{ open: boolean; entry: PasswordSummary | null }>({
    open: false,
    entry: null
  })
  const [pendingDelete, setPendingDelete] = useState<PasswordSummary | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()

  useEffect(() => {
    if (searchParams.get('new') !== '1' || locked) return
    setSearchParams({}, { replace: true })
    void Promise.resolve().then(() => setDialog({ open: true, entry: null }))
  }, [searchParams, setSearchParams, locked])

  const categories = Array.from(
    new Set(entries.map((entry) => entry.category).filter((value) => value.length > 0))
  ).sort()
  const categoryItems = [
    { value: 'all', label: t('passwords.allCategories') },
    ...categories.map((value) => ({ value, label: value }))
  ]

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries
      .filter((entry) => category === 'all' || entry.category === category)
      .filter((entry) => matchesTags(entry.tagIds, tagFilter))
      .filter(
        (entry) =>
          needle.length === 0 ||
          `${entry.name} ${entry.loginIdentifier} ${entry.websiteUrl ?? ''}`
            .toLowerCase()
            .includes(needle)
      )
  }, [entries, category, query, tagFilter])

  const openUrl = (url: string) =>
    void notely.shell.openExternal(url).catch(() => toast.error(t('common.linkFailed')))
  const copyIdentifier = async (value: string) => {
    try {
      const { clearsInSeconds } = await notely.vault.copyText({ text: value })
      toast.success(t('passwords.loginCopied', { seconds: clearsInSeconds }))
    } catch {
      toast.error(t('common.clipboardUnavailable'))
    }
  }

  return (
    <PageShell
      title={t('passwords.title')}
      description={t('passwords.description')}
      actions={
        <>
          <Button variant="outline" onClick={() => setGeneratorOpen(true)}>
            <WandSparklesIcon />
            {t('passwords.generate')}
          </Button>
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
            {t('passwords.add')}
          </Button>
        </>
      }
      toolbar={
        <>
          <VaultSectionTabs value="passwords" />
          {!lockedPage && (
            <>
              <InputGroup className="h-8 w-64">
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder={t('passwords.searchPlaceholder')}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </InputGroup>
              <Select
                items={categoryItems}
                value={category}
                onValueChange={(value) => setCategory(String(value))}
              >
                <SelectTrigger size="sm" className="w-48" aria-label={t('passwords.colCategory')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categoryItems.map((item) => (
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
            icon={ShieldIcon}
            title={entries.length === 0 ? t('passwords.emptyTitle') : t('passwords.noMatch')}
            description={entries.length === 0 ? t('passwords.emptyDescription') : undefined}
            action={
              entries.length === 0 ? (
                <Button onClick={whenUnlocked(() => setDialog({ open: true, entry: null }))}>
                  <PlusIcon />
                  {t('passwords.add')}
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
                  <TableHead>{t('passwords.colName')}</TableHead>
                  <TableHead>{t('passwords.colDescription')}</TableHead>
                  <TableHead>{t('passwords.colLogin')}</TableHead>
                  <TableHead className="w-[260px]">{t('passwords.colPassword')}</TableHead>
                  <TableHead>{t('passwords.colCategory')}</TableHead>
                  <TableHead>{t('passwords.colProject')}</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="max-w-56">
                      <div className="truncate font-medium">{entry.name}</div>
                      {entry.websiteUrl && (
                        <div className="text-muted-foreground truncate text-xs">
                          {displayHost(entry.websiteUrl)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-72">
                      {locked ? (
                        <LockedValue />
                      ) : entry.notes ? (
                        <div className="line-clamp-2 text-xs whitespace-normal" title={entry.notes}>
                          {entry.notes}
                        </div>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="max-w-64">
                      {locked ? (
                        <LockedValue />
                      ) : entry.loginIdentifier ? (
                        <div className="flex items-center gap-1">
                          <span className="truncate select-text">{entry.loginIdentifier}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {t(IDENTIFIER_TYPE_KEYS[entry.identifierType])}
                          </Badge>
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-7"
                                  aria-label={t('passwords.copyLogin')}
                                  onClick={() => void copyIdentifier(entry.loginIdentifier)}
                                />
                              }
                            >
                              <CopyIcon className="size-3.5" />
                            </TooltipTrigger>
                            <TooltipContent>{t('passwords.copyLogin')}</TooltipContent>
                          </Tooltip>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <SecretField entryId={entry.id} labelKey="secret.password" />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        {entry.category ? (
                          <Badge variant="secondary">{entry.category}</Badge>
                        ) : (
                          entry.tagIds.length === 0 && (
                            <span className="text-muted-foreground">—</span>
                          )
                        )}
                        <TagList tagIds={entry.tagIds} max={3} />
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {projects.find((project) => project.id === entry.projectId)?.name ?? '—'}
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
                            onClick={whenUnlocked(() => setDialog({ open: true, entry }))}
                          >
                            <PencilIcon />
                            {t('common.edit')}
                          </DropdownMenuItem>
                          {entry.websiteUrl && (
                            <DropdownMenuItem onClick={() => openUrl(entry.websiteUrl!)}>
                              <ExternalLinkIcon />
                              {t('apiKeys.openWebsite')}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={whenUnlocked(() => setPendingDelete(entry))}
                          >
                            <Trash2Icon />
                            {t('common.delete')}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-muted-foreground mt-3 text-xs">
            {locked ? t('vault.lockedHint') : t('vault.encryptedNote')}
          </p>
        </div>
      )}
      <PasswordGeneratorDialog open={generatorOpen} onOpenChange={setGeneratorOpen} />
      <PasswordDialog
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
