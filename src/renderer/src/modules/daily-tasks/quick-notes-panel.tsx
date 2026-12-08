import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  CheckIcon,
  CopyIcon,
  FileInputIcon,
  FolderIcon,
  ListChecksIcon,
  PlusIcon,
  StickyNoteIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Folder, Note } from '@shared/schemas/notes'
import type { Project } from '@shared/schemas/projects'
import type { QuickNote } from '@shared/schemas/quick-notes'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { VoiceRecorder } from '@/components/shared/voice-recorder'
import { useT, type Translate } from '@/i18n'
import { appendTranscript } from '@/lib/audio'
import { notely } from '@/lib/notely-api'
import { cn } from '@/lib/utils'
import { useProjectsStore } from '@/stores/projects-store'
import { useQuickNotesStore } from '@/stores/quick-notes-store'
import { useTasksStore } from '@/stores/tasks-store'
import { QuickNoteEditButton, SaveToVaultMenu } from './quick-note-actions'

const NEW_NOTE_VALUE = '__new__'

interface QuickNotesPanelProps {
  day: string
  dayLabel: string
}

const errorToast = (t: Translate) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))

function deriveNoteTitle(text: string, fallback: string): string {
  const firstLine =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''
  return firstLine.slice(0, 80).trim() || fallback
}

function splitForTask(text: string): { title: string; description: string | null } {
  const lines = text.trim().split(/\r?\n/)
  const firstIndex = lines.findIndex((line) => line.trim().length > 0)
  if (firstIndex === -1) return { title: '', description: null }
  const title = lines[firstIndex].trim().slice(0, 300)
  const rest = lines
    .slice(firstIndex + 1)
    .join('\n')
    .trim()
  return { title, description: rest.length > 0 ? rest : null }
}

function formatNoteLabel(note: Note, folders: Folder[]): string {
  if (!note.folderId) return note.title
  const folder = folders.find((item) => item.id === note.folderId)
  return folder ? `${folder.path} / ${note.title}` : note.title
}

export function QuickNotesPanel({ day, dayLabel }: QuickNotesPanelProps): React.JSX.Element {
  const t = useT()
  const projects = useProjectsStore((state) => state.projects)
  const { items, loading, error, load, create, update, remove, transferToNote } =
    useQuickNotesStore()
  const createTask = useTasksStore((state) => state.create)

  const [draft, setDraft] = useState('')
  const [newProjectId, setNewProjectId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const composerRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    void load()
  }, [load])

  const activeProjects = useMemo(
    () => projects.filter((project) => project.status !== 'archived'),
    [projects]
  )
  const generalProject = useMemo(
    () => activeProjects.find((project) => project.isSystem) ?? activeProjects[0] ?? null,
    [activeProjects]
  )
  const selectedNewProject = activeProjects.find((project) => project.id === newProjectId)

  const handleCreate = async () => {
    const content = draft.trim()
    if (content.length === 0 || creating) return
    setCreating(true)
    setDraft('')
    try {
      await create({ content, projectId: newProjectId })
      composerRef.current?.focus()
    } catch (err) {
      setDraft(content)
      errorToast(t)(err)
    } finally {
      setCreating(false)
    }
  }

  return (
    <aside
      aria-label={t('quickNotes.title')}
      className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-heading text-sm font-semibold">{t('quickNotes.title')}</h2>
            {items.length > 0 && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                {items.length}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-0.5 text-xs">{t('quickNotes.description')}</p>
        </div>
      </div>

      {/* Quick capture composer */}
      <div className="bg-card focus-within:ring-ring/30 flex flex-col gap-2 rounded-xl border p-2.5 shadow-2xs transition-shadow focus-within:ring-2">
        <Textarea
          ref={composerRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              void handleCreate()
            }
          }}
          placeholder={t('quickNotes.placeholder')}
          className="min-h-14 rounded-lg border-0 bg-transparent px-1 py-1 shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-2 border-t pt-2">
          <ProjectPickerButton
            t={t}
            projects={activeProjects}
            selected={selectedNewProject ?? null}
            onSelect={setNewProjectId}
          />
          <div className="flex-1" />
          <VoiceRecorder
            compact
            onAppendTranscript={(text) => {
              setDraft((current) => appendTranscript(current, text))
              composerRef.current?.focus()
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={draft.trim().length === 0 || creating}
            onClick={() => void handleCreate()}
          >
            <PlusIcon className="size-3.5" />
            {t('common.add')}
          </Button>
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={TriangleAlertIcon}
          title={t('quickNotes.loadFailed')}
          description={error}
          action={
            <Button variant="outline" size="sm" onClick={() => void load()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : loading && items.length === 0 ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex flex-col gap-2 rounded-xl border p-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={StickyNoteIcon}
          title={t('quickNotes.emptyTitle')}
          description={t('quickNotes.emptyDescription')}
        />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item) => (
            <QuickNoteCard
              key={item.id}
              t={t}
              item={item}
              day={day}
              dayLabel={dayLabel}
              projects={activeProjects}
              defaultProjectId={generalProject?.id ?? null}
              onSaveContent={async (content) => {
                if (content === item.content) return
                await update({ id: item.id, patch: { content } }).catch(errorToast(t))
              }}
              onChangeProject={(projectId) =>
                void update({ id: item.id, patch: { projectId } }).catch(errorToast(t))
              }
              onDelete={() =>
                void remove(item.id)
                  .then(() => toast.success(t('quickNotes.deleted')))
                  .catch(errorToast(t))
              }
              onTransferToNote={async (payload) => transferToNote(payload)}
              onCreateTask={async ({ title, description, projectId, removeAfter }) => {
                await createTask({
                  title,
                  description,
                  projectId,
                  scheduledDate: day,
                  priority: null,
                  status: 'todo'
                })
                if (removeAfter) {
                  await remove(item.id)
                }
              }}
            />
          ))}
        </ul>
      )}
    </aside>
  )
}

interface ProjectPickerButtonProps {
  t: Translate
  projects: Project[]
  selected: Project | null
  onSelect: (projectId: string | null) => void
}

function ProjectPickerButton({
  t,
  projects,
  selected,
  onSelect
}: ProjectPickerButtonProps): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground h-7 max-w-44 gap-1.5 px-2 text-xs font-normal"
            title={t('quickNotes.assignProject')}
          />
        }
      >
        {selected ? (
          selected.logoUrl ? (
            <img
              src={selected.logoUrl}
              alt=""
              className="size-3.5 shrink-0 rounded-sm border object-cover"
            />
          ) : (
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: selected.color ?? 'var(--primary)' }}
            />
          )
        ) : (
          <FolderIcon className="size-3.5 shrink-0" />
        )}
        <span className="truncate">{selected ? selected.name : t('quickNotes.noProject')}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuItem onClick={() => onSelect(null)}>
          <FolderIcon className="size-3.5" />
          <span className="flex-1 truncate">{t('quickNotes.noProject')}</span>
          {selected === null && <CheckIcon className="size-3.5" />}
        </DropdownMenuItem>
        {projects.length > 0 && <DropdownMenuSeparator />}
        {projects.map((project) => (
          <DropdownMenuItem key={project.id} onClick={() => onSelect(project.id)}>
            {project.logoUrl ? (
              <img
                src={project.logoUrl}
                alt=""
                className="size-3.5 shrink-0 rounded-sm border object-cover"
              />
            ) : (
              <span className="flex size-3.5 shrink-0 items-center justify-center">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: project.color ?? 'var(--primary)' }}
                />
              </span>
            )}
            <span className="flex-1 truncate">{project.name}</span>
            {selected?.id === project.id && <CheckIcon className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface QuickNoteCardProps {
  t: Translate
  item: QuickNote
  day: string
  dayLabel: string
  projects: Project[]
  defaultProjectId: string | null
  onSaveContent: (content: string) => Promise<void>
  onChangeProject: (projectId: string | null) => void
  onDelete: () => void
  onTransferToNote: (input: {
    id: string
    projectId: string
    noteId: string | null
    newNoteTitle?: string
    removeAfterTransfer: boolean
  }) => Promise<{ note: Note; removed: boolean }>
  onCreateTask: (input: {
    title: string
    description: string | null
    projectId: string | null
    removeAfter: boolean
  }) => Promise<void>
}

function QuickNoteCard({
  t,
  item,
  dayLabel,
  projects,
  defaultProjectId,
  onSaveContent,
  onChangeProject,
  onDelete,
  onTransferToNote,
  onCreateTask
}: QuickNoteCardProps): React.JSX.Element {
  const [content, setContent] = useState(item.content)
  const latestContentRef = useRef(content)
  const lastSavedRef = useRef(item.content)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onSaveRef = useRef(onSaveContent)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    onSaveRef.current = onSaveContent
  }, [onSaveContent])

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      if (latestContentRef.current !== lastSavedRef.current) {
        void onSaveRef.current(latestContentRef.current)
      }
    }
  }, [])

  const flushSave = async (): Promise<void> => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    const next = latestContentRef.current
    if (next === lastSavedRef.current) return
    lastSavedRef.current = next
    await onSaveRef.current(next)
  }

  const handleChange = (value: string) => {
    setContent(value)
    latestContentRef.current = value
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      void flushSave()
    }, 450)
  }

  /** Replaces the whole text (edit dialog, vault redaction) and saves it right away. */
  const replaceContent = async (value: string): Promise<void> => {
    setContent(value)
    latestContentRef.current = value
    await flushSave()
  }

  const selectedText = (): string => {
    const element = textareaRef.current
    if (!element || element.selectionStart === element.selectionEnd) return ''
    return element.value.slice(element.selectionStart, element.selectionEnd)
  }

  const project = projects.find((entry) => entry.id === item.projectId) ?? null
  const isEmpty = content.trim().length === 0

  const copyContent = () => {
    if (isEmpty) return
    void navigator.clipboard
      .writeText(content)
      .then(() => toast.success(t('quickNotes.copied')))
      .catch(errorToast(t))
  }

  return (
    <li
      data-slot="quick-note-card"
      className="group bg-card hover:border-border/80 flex flex-col gap-2 rounded-xl border p-3 transition-colors"
    >
      <textarea
        ref={textareaRef}
        value={content}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={() => void flushSave()}
        placeholder={t('quickNotes.itemPlaceholder')}
        aria-label={t('quickNotes.itemLabel')}
        title={t('quickNotes.itemHint')}
        rows={1}
        className="placeholder:text-muted-foreground hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring/30 -mx-1.5 -my-1 field-sizing-content max-h-[50vh] min-h-6 w-[calc(100%+0.75rem)] cursor-text resize-none rounded-lg bg-transparent px-1.5 py-1 text-sm leading-relaxed transition-colors outline-none select-text focus-visible:ring-2"
      />
      <div className="flex items-center gap-1 border-t pt-1.5">
        <ProjectPickerButton
          t={t}
          projects={projects}
          selected={project}
          onSelect={onChangeProject}
        />
        <div className="flex-1" />
        <QuickNoteEditButton t={t} content={content} onSave={replaceContent} />
        <TransferToNotePopover
          t={t}
          quickNoteId={item.id}
          content={content}
          disabled={isEmpty || projects.length === 0}
          projects={projects}
          initialProjectId={item.projectId ?? defaultProjectId}
          onBeforeTransfer={flushSave}
          onTransfer={onTransferToNote}
        />
        <ConvertToTaskPopover
          t={t}
          content={content}
          dayLabel={dayLabel}
          disabled={isEmpty}
          projects={projects}
          initialProjectId={item.projectId ?? defaultProjectId}
          onBeforeConvert={flushSave}
          onConvert={onCreateTask}
        />
        <SaveToVaultMenu
          t={t}
          content={content}
          disabled={isEmpty}
          projects={projects}
          projectId={item.projectId}
          getSelection={selectedText}
          onReplaceContent={replaceContent}
        />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground size-7"
                disabled={isEmpty}
                aria-label={t('common.copy')}
                onClick={copyContent}
              />
            }
          >
            <CopyIcon className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent>{t('common.copy')}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive size-7"
                aria-label={t('common.delete')}
                onClick={onDelete}
              />
            }
          >
            <Trash2Icon className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent>{t('common.delete')}</TooltipContent>
        </Tooltip>
      </div>
    </li>
  )
}

interface TransferToNotePopoverProps {
  t: Translate
  quickNoteId: string
  content: string
  disabled: boolean
  projects: Project[]
  initialProjectId: string | null
  onBeforeTransfer: () => Promise<void>
  onTransfer: (input: {
    id: string
    projectId: string
    noteId: string | null
    newNoteTitle?: string
    removeAfterTransfer: boolean
  }) => Promise<{ note: Note; removed: boolean }>
}

function TransferToNotePopover({
  t,
  quickNoteId,
  content,
  disabled,
  projects,
  initialProjectId,
  onBeforeTransfer,
  onTransfer
}: TransferToNotePopoverProps): React.JSX.Element {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [projectId, setProjectId] = useState<string>(initialProjectId ?? projects[0]?.id ?? '')
  const [noteChoice, setNoteChoice] = useState<string>(NEW_NOTE_VALUE)
  const [newTitle, setNewTitle] = useState('')
  const [removeAfter, setRemoveAfter] = useState(true)
  const [notes, setNotes] = useState<Note[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [loadingNotes, setLoadingNotes] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const requestIdRef = useRef(0)

  const loadNotesForProject = (targetProjectId: string) => {
    const requestId = ++requestIdRef.current
    if (!targetProjectId) {
      setNotes([])
      setFolders([])
      setNoteChoice(NEW_NOTE_VALUE)
      setLoadingNotes(false)
      return
    }
    setLoadingNotes(true)
    void notely.notes
      .tree({ projectId: targetProjectId })
      .then((tree) => {
        if (requestIdRef.current !== requestId) return
        const sorted = [...tree.notes].sort((a, b) => b.updatedAt - a.updatedAt)
        setNotes(sorted)
        setFolders(tree.folders)
        setNoteChoice(sorted[0]?.id ?? NEW_NOTE_VALUE)
      })
      .catch(() => {
        if (requestIdRef.current !== requestId) return
        setNotes([])
        setFolders([])
        setNoteChoice(NEW_NOTE_VALUE)
      })
      .finally(() => {
        if (requestIdRef.current === requestId) setLoadingNotes(false)
      })
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      const resolvedProject = initialProjectId ?? projects[0]?.id ?? ''
      setProjectId(resolvedProject)
      setNewTitle(deriveNoteTitle(content, t('quickNotes.newNotePlaceholder')))
      setRemoveAfter(true)
      loadNotesForProject(resolvedProject)
    } else {
      requestIdRef.current += 1
    }
  }

  const projectItems = useMemo(
    () => projects.map((project) => ({ value: project.id, label: project.name })),
    [projects]
  )

  const noteItems = useMemo(
    () => [
      { value: NEW_NOTE_VALUE, label: t('quickNotes.newNoteOption') },
      ...notes.map((note) => ({ value: note.id, label: formatNoteLabel(note, folders) }))
    ],
    [notes, folders, t]
  )

  const submit = async () => {
    if (!projectId || submitting) return
    if (content.trim().length === 0) {
      toast.error(t('quickNotes.emptyTransfer'))
      return
    }
    setSubmitting(true)
    try {
      await onBeforeTransfer()
      const isNew = noteChoice === NEW_NOTE_VALUE
      const result = await onTransfer({
        id: quickNoteId,
        projectId,
        noteId: isNew ? null : noteChoice,
        newNoteTitle: isNew
          ? newTitle.trim() || deriveNoteTitle(content, t('quickNotes.newNotePlaceholder'))
          : undefined,
        removeAfterTransfer: removeAfter
      })
      setOpen(false)
      toast.success(t('quickNotes.sentToNote', { title: result.note.title }), {
        action: {
          label: t('quickNotes.openNote'),
          onClick: () => navigate(`/projects/${projectId}/notes?note=${result.note.id}`)
        }
      })
    } catch (err) {
      errorToast(t)(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  className="text-muted-foreground hover:text-foreground h-7 gap-1 px-2 text-xs"
                  aria-label={t('quickNotes.sendToNote')}
                />
              }
            >
              <FileInputIcon className="size-3.5" />
              <span className="hidden sm:inline">{t('quickNotes.sendToNote')}</span>
            </PopoverTrigger>
          }
        />
        <TooltipContent>{t('quickNotes.sendToNote')}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-80 gap-3 rounded-2xl p-4">
        <PopoverHeader>
          <PopoverTitle className="text-sm font-semibold">
            {t('quickNotes.sendToNoteTitle')}
          </PopoverTitle>
        </PopoverHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t('quickNotes.targetProject')}</Label>
            <Select
              items={projectItems}
              value={projectId}
              onValueChange={(value) => {
                const nextProject = String(value)
                setProjectId(nextProject)
                loadNotesForProject(nextProject)
              }}
            >
              <SelectTrigger size="sm" className="w-full">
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
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t('quickNotes.targetNote')}</Label>
            <Select
              items={noteItems}
              value={noteChoice}
              disabled={loadingNotes}
              onValueChange={(value) => setNoteChoice(String(value))}
            >
              <SelectTrigger size="sm" className="w-full">
                <SelectValue placeholder={t('quickNotes.loadingNotes')} />
              </SelectTrigger>
              <SelectContent>
                {noteItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {noteChoice === NEW_NOTE_VALUE && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t('quickNotes.newNoteTitle')}</Label>
              <Input
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder={t('quickNotes.newNotePlaceholder')}
                className="h-8 text-sm"
              />
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs select-none">
            <Checkbox
              checked={removeAfter}
              onCheckedChange={(checked) => setRemoveAfter(Boolean(checked))}
            />
            <span>{t('quickNotes.removeAfterTransfer')}</span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!projectId || loadingNotes || submitting}
              onClick={() => void submit()}
            >
              <FileInputIcon className="size-3.5" />
              {t('quickNotes.send')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface ConvertToTaskPopoverProps {
  t: Translate
  content: string
  dayLabel: string
  disabled: boolean
  projects: Project[]
  initialProjectId: string | null
  onBeforeConvert: () => Promise<void>
  onConvert: (input: {
    title: string
    description: string | null
    projectId: string | null
    removeAfter: boolean
  }) => Promise<void>
}

function ConvertToTaskPopover({
  t,
  content,
  dayLabel,
  disabled,
  projects,
  initialProjectId,
  onBeforeConvert,
  onConvert
}: ConvertToTaskPopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [projectId, setProjectId] = useState<string>(initialProjectId ?? projects[0]?.id ?? '')
  const [removeAfter, setRemoveAfter] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      setProjectId(initialProjectId ?? projects[0]?.id ?? '')
      setRemoveAfter(true)
    }
  }

  const projectItems = useMemo(
    () => projects.map((project) => ({ value: project.id, label: project.name })),
    [projects]
  )

  const submit = async () => {
    if (submitting) return
    const { title, description } = splitForTask(content)
    if (!title) {
      toast.error(t('quickNotes.emptyTransfer'))
      return
    }
    setSubmitting(true)
    try {
      await onBeforeConvert()
      await onConvert({
        title,
        description,
        projectId: projectId || null,
        removeAfter
      })
      setOpen(false)
      toast.success(t('quickNotes.convertedToTask', { day: dayLabel.toLowerCase() }))
    } catch (err) {
      errorToast(t)(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  className={cn('text-muted-foreground hover:text-foreground size-7')}
                  aria-label={t('quickNotes.convertToTask')}
                />
              }
            >
              <ListChecksIcon className="size-3.5" />
            </PopoverTrigger>
          }
        />
        <TooltipContent>{t('quickNotes.convertToTask')}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-72 gap-3 rounded-2xl p-4">
        <PopoverHeader>
          <PopoverTitle className="text-sm font-semibold">
            {t('quickNotes.convertToTaskTitle')}
          </PopoverTitle>
        </PopoverHeader>
        <div className="flex flex-col gap-3">
          {projectItems.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t('quickNotes.targetProject')}</Label>
              <Select
                items={projectItems}
                value={projectId}
                onValueChange={(value) => setProjectId(String(value))}
              >
                <SelectTrigger size="sm" className="w-full">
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
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs select-none">
            <Checkbox
              checked={removeAfter}
              onCheckedChange={(checked) => setRemoveAfter(Boolean(checked))}
            />
            <span>{t('quickNotes.removeAfterTask')}</span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" size="sm" disabled={submitting} onClick={() => void submit()}>
              <ListChecksIcon className="size-3.5" />
              {t('quickNotes.createTask')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
