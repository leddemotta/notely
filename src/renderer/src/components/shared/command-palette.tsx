import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  ArchiveIcon,
  Link2Icon,
  LinkIcon,
  DownloadIcon,
  FilePlusIcon,
  FileTextIcon,
  FolderKanbanIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  GlobeIcon,
  KeyboardIcon,
  KeyRoundIcon,
  LayoutTemplateIcon,
  ListChecksIcon,
  ListPlusIcon,
  LockIcon,
  MoonIcon,
  SettingsIcon,
  ShieldIcon,
  ShieldPlusIcon,
  SquareCheckIcon,
  SunIcon,
  UploadIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { GlobalSearchResult } from '@shared/schemas/search'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut
} from '@/components/ui/command'
import { Spinner } from '@/components/ui/spinner'
import { useResolvedTheme, useThemeMode } from '@/hooks/use-theme'
import { useT } from '@/i18n'
import { createNoteInOpenProject } from '@/lib/notes-navigation'
import { notely } from '@/lib/notely-api'
import { resolveShortcut } from '@/lib/shortcuts'
import { useSettingsStore } from '@/stores/settings-store'
import { useTasksStore } from '@/stores/tasks-store'
import { useUiStore } from '@/stores/ui-store'
import { useVaultStore } from '@/stores/vault-store'

interface CommandEntry {
  id: string
  label: string
  icon: typeof FileTextIcon
  shortcut?: string
  run: () => void
  keywords?: string[]
}

const EMPTY: GlobalSearchResult = { notes: [], projects: [], tasks: [], bookmarks: [] }

/** Renders an FTS snippet, highlighting the `[[match]]` markers without using HTML. */
function Snippet({ text }: { text: string }) {
  // Strip Markdown syntax so the excerpt reads as plain text.
  const plain = text
    .replace(/[#*_`>|~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const parts = plain.split(/(\[\[.*?\]\])/g)
  return (
    <span className="text-muted-foreground truncate text-xs">
      {parts.map((part, index) =>
        part.startsWith('[[') && part.endsWith(']]') ? (
          <mark key={index} className="bg-primary/15 text-foreground rounded-sm px-0.5">
            {part.slice(2, -2)}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        )
      )}
    </span>
  )
}

export function CommandPalette(): React.JSX.Element {
  const t = useT()
  const open = useUiStore((state) => state.commandPaletteOpen)
  const setOpen = useUiStore((state) => state.setCommandPaletteOpen)
  const setNewProjectOpen = useUiStore((state) => state.setNewProjectOpen)
  const bindings = useSettingsStore((state) => state.settings.shortcuts.bindings)
  const setTaskDay = useTasksStore((state) => state.setDay)
  const navigate = useNavigate()
  const [, setMode] = useThemeMode()
  const resolved = useResolvedTheme()
  const vaultLocked = useVaultStore((state) => state.locked)
  const lockVault = useVaultStore((state) => state.lock)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GlobalSearchResult>(EMPTY)
  const [searching, setSearching] = useState(false)
  const keys = (id: string) => resolveShortcut(id, bindings)
  const trimmed = query.trim()

  useEffect(() => {
    if (trimmed.length < 2) return
    let cancelled = false
    const timer = setTimeout(() => {
      setSearching(true)
      notely.search
        .global({ query: trimmed, limit: 5 })
        .then((next) => !cancelled && setResults(next))
        .catch(() => !cancelled && setResults(EMPTY))
        .finally(() => !cancelled && setSearching(false))
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmed])

  const visibleResults = trimmed.length >= 2 ? results : EMPTY

  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setQuery('')
      setResults(EMPTY)
    }
  }

  const go = (path: string) => () => navigate(path)

  const create: CommandEntry[] = [
    {
      id: 'create-project',
      label: t('palette.createProject'),
      icon: FolderPlusIcon,
      shortcut: keys('new-project'),
      run: () => setNewProjectOpen(true)
    },
    {
      id: 'create-note',
      label: t('palette.createNote'),
      icon: FilePlusIcon,
      shortcut: keys('new-note'),
      run: () => createNoteInOpenProject(navigate, () => toast.info(t('notes.openProjectFirst')))
    },
    {
      id: 'create-note-template',
      label: t('palette.createFromTemplate'),
      icon: LayoutTemplateIcon,
      keywords: ['template', 'modelo'],
      run: () =>
        createNoteInOpenProject(
          navigate,
          () => toast.info(t('notes.openProjectFirst')),
          'notely:template'
        )
    },
    {
      id: 'create-task',
      label: t('palette.createTask'),
      icon: ListPlusIcon,
      shortcut: keys('new-task'),
      run: go('/tasks?focus=new')
    },
    {
      id: 'add-bookmark',
      label: t('palette.addBookmark'),
      icon: Link2Icon,
      run: go('/bookmarks?new=1')
    },
    {
      id: 'add-api-key',
      label: t('palette.addApiKey'),
      icon: KeyRoundIcon,
      run: go('/passwords/api-keys?new=1')
    },
    {
      id: 'add-password',
      label: t('palette.addPassword'),
      icon: ShieldPlusIcon,
      run: go('/passwords?new=1')
    }
  ]

  const navigation: CommandEntry[] = [
    {
      id: 'nav-tasks',
      label: t('palette.goTasks'),
      icon: ListChecksIcon,
      run: go('/tasks')
    },
    {
      id: 'nav-projects',
      label: t('palette.goProjects'),
      icon: FolderKanbanIcon,
      run: go('/projects')
    },
    {
      id: 'nav-bookmarks',
      label: t('palette.goBookmarks'),
      icon: LinkIcon,
      run: go('/bookmarks')
    },
    {
      id: 'nav-api-keys',
      label: t('palette.goApiKeys'),
      icon: KeyRoundIcon,
      run: go('/passwords/api-keys')
    },
    {
      id: 'nav-passwords',
      label: t('palette.goPasswords'),
      icon: ShieldIcon,
      run: go('/passwords')
    },
    {
      id: 'nav-settings',
      label: t('palette.openSettings'),
      icon: SettingsIcon,
      shortcut: keys('settings'),
      run: go('/settings')
    },
    {
      id: 'nav-shortcuts',
      label: t('palette.openShortcuts'),
      icon: KeyboardIcon,
      run: go('/settings/shortcuts')
    }
  ]

  const actions: CommandEntry[] = [
    {
      id: 'toggle-theme',
      label: t('palette.toggleTheme'),
      icon: resolved === 'dark' ? SunIcon : MoonIcon,
      keywords: ['dark', 'light', 'escuro', 'claro', 'tema', 'theme'],
      run: () => void setMode(resolved === 'dark' ? 'light' : 'dark')
    },
    {
      id: 'lock-vault',
      label: t('palette.lockVault'),
      icon: LockIcon,
      shortcut: keys('lock-vault'),
      run: () => {
        if (vaultLocked) toast.info(t('vault.alreadyLocked'))
        else {
          void lockVault()
          toast.success(t('vault.locked'))
        }
      }
    },
    {
      id: 'backup-now',
      label: t('palette.backupNow'),
      icon: ArchiveIcon,
      keywords: ['backup', 'cópia'],
      run: () => {
        const pending = toast.loading(t('backup.creating'))
        void notely.backup
          .create()
          .then((backup) =>
            toast.success(t('backup.created', { name: backup.name }), { id: pending })
          )
          .catch((error: unknown) =>
            toast.error(error instanceof Error ? error.message : t('backup.failed'), {
              id: pending
            })
          )
      }
    },
    {
      id: 'open-data-folder',
      label: t('palette.openDataFolder'),
      icon: FolderOpenIcon,
      run: () =>
        void notely.shell.openLocation('dataRoot').catch(() => toast.error(t('common.linkFailed')))
    },
    {
      id: 'import-document',
      label: t('palette.import'),
      icon: UploadIcon,
      run: () =>
        createNoteInOpenProject(
          navigate,
          () => toast.info(t('notes.openProjectFirst')),
          'notely:import'
        )
    },
    {
      id: 'export-document',
      label: t('palette.export'),
      icon: DownloadIcon,
      run: () => toast.info(t('notes.exportHint'))
    }
  ]

  const select = (run: () => void) => () => {
    changeOpen(false)
    run()
  }

  const renderGroup = (heading: string, entries: CommandEntry[]) => (
    <CommandGroup heading={heading}>
      {entries.map((entry) => (
        <CommandItem
          key={entry.id}
          value={entry.label}
          keywords={entry.keywords}
          onSelect={select(entry.run)}
        >
          <entry.icon className="size-4" />
          <span>{entry.label}</span>
          {entry.shortcut && <CommandShortcut>{entry.shortcut}</CommandShortcut>}
        </CommandItem>
      ))}
    </CommandGroup>
  )

  const hasResults =
    visibleResults.notes.length +
      visibleResults.projects.length +
      visibleResults.tasks.length +
      visibleResults.bookmarks.length >
    0

  return (
    <CommandDialog open={open} onOpenChange={changeOpen}>
      <Command>
        <CommandInput
          placeholder={t('palette.placeholder')}
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>
            {searching ? <Spinner className="mx-auto" /> : t('palette.empty')}
          </CommandEmpty>
          {hasResults && (
            <>
              {visibleResults.notes.length > 0 && (
                <CommandGroup heading={t('palette.resultsNotes')} forceMount>
                  {visibleResults.notes.map((note) => (
                    <CommandItem
                      key={`note-${note.id}`}
                      value={`note-${note.id}`}
                      forceMount
                      onSelect={select(go(`/projects/${note.projectId}/notes?note=${note.id}`))}
                    >
                      <FileTextIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">{note.title}</span>
                        <Snippet text={note.snippet} />
                      </div>
                      <CommandShortcut className="max-w-32 truncate">
                        {note.projectName}
                      </CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {visibleResults.projects.length > 0 && (
                <CommandGroup heading={t('palette.resultsProjects')} forceMount>
                  {visibleResults.projects.map((project) => (
                    <CommandItem
                      key={`project-${project.id}`}
                      value={`project-${project.id}`}
                      forceMount
                      onSelect={select(go(`/projects/${project.id}`))}
                    >
                      <FolderKanbanIcon className="size-4" />
                      <span className="truncate">{project.name}</span>
                      {project.description && (
                        <span className="text-muted-foreground truncate text-xs">
                          {project.description}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {visibleResults.tasks.length > 0 && (
                <CommandGroup heading={t('palette.resultsTasks')} forceMount>
                  {visibleResults.tasks.map((task) => (
                    <CommandItem
                      key={`task-${task.id}`}
                      value={`task-${task.id}`}
                      forceMount
                      onSelect={select(() => {
                        // "To do" tasks only show inside their project's Tasks tab.
                        if (task.status === 'todo' && task.projectId) {
                          navigate(`/projects/${task.projectId}/tasks`)
                          return
                        }
                        void setTaskDay(task.scheduledDate)
                        navigate('/tasks')
                      })}
                    >
                      <SquareCheckIcon className="size-4" />
                      <span
                        className={
                          task.status === 'completed'
                            ? 'text-muted-foreground truncate line-through'
                            : 'truncate'
                        }
                      >
                        {task.title}
                      </span>
                      <CommandShortcut>{task.scheduledDate}</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {visibleResults.bookmarks.length > 0 && (
                <CommandGroup heading={t('palette.resultsBookmarks')} forceMount>
                  {visibleResults.bookmarks.map((bookmark) => (
                    <CommandItem
                      key={`bookmark-${bookmark.id}`}
                      value={`bookmark-${bookmark.id}`}
                      forceMount
                      onSelect={select(
                        () =>
                          void notely.shell
                            .openExternal(bookmark.url)
                            .catch(() => toast.error(t('common.linkFailed')))
                      )}
                    >
                      <GlobeIcon className="size-4" />
                      <span className="truncate">{bookmark.title}</span>
                      <span className="text-muted-foreground truncate text-xs">{bookmark.url}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </>
          )}
          {renderGroup(t('palette.groupCreate'), create)}
          {renderGroup(t('palette.groupNavigate'), navigation)}
          {renderGroup(t('palette.groupActions'), actions)}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
