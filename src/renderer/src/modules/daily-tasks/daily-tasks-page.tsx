import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ArrowRightIcon,
  CalendarIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  FileTextIcon,
  FlagIcon,
  FolderIcon,
  GripVerticalIcon,
  HistoryIcon,
  ListChecksIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskPriority } from '@shared/schemas/tasks'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput
} from '@/components/ui/input-group'
import { Progress, ProgressLabel, ProgressValue } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { PageShell } from '@/components/shared/page-shell'
import { useLocale, useT, type Translate } from '@/i18n'
import { formatDay, formatLongDay, shiftDay, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useProjectsStore } from '@/stores/projects-store'
import { useTasksStore } from '@/stores/tasks-store'
import { PRIORITY_KEYS } from '@/lib/task-priority'
import { TaskEditDialog } from './task-edit-dialog'

type StatusFilter = 'all' | 'pending' | 'completed'

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: 'text-destructive',
  medium: 'text-amber-600 dark:text-amber-400',
  low: 'text-muted-foreground'
}

const PRIORITY_OPTIONS: Array<TaskPriority | null> = [null, 'low', 'medium', 'high']

function priorityLabel(t: Translate, priority: TaskPriority | null): string {
  return priority ? t(PRIORITY_KEYS[priority]) : t('priority.none')
}

const errorToast = (t: Translate) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))

export function DailyTasksPage(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const [searchParams, setSearchParams] = useSearchParams()
  const projects = useProjectsStore((state) => state.projects)
  const {
    day,
    tasks,
    loading,
    error,
    summary,
    days,
    setDay,
    load,
    loadSummary,
    loadDays,
    create,
    toggle,
    remove,
    duplicate,
    reorder,
    moveToDay,
    movePending,
    clearCompleted,
    update
  } = useTasksStore()

  const [status, setStatus] = useState<StatusFilter>('all')
  const [projectFilter, setProjectFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [newPriority, setNewPriority] = useState<TaskPriority | null>(null)
  const [newProject, setNewProject] = useState<string | null>(null)
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  useEffect(() => {
    void load()
    void loadSummary()
    void loadDays()
  }, [load, loadSummary, loadDays])

  useEffect(() => {
    if (searchParams.get('focus') === 'new') {
      inputRef.current?.focus()
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const dayLabel = (iso: string) =>
    iso === todayIso()
      ? t('tasks.today')
      : iso === todayIso(1)
        ? t('tasks.tomorrow')
        : iso === todayIso(-1)
          ? t('tasks.yesterday')
          : formatDay(iso, locale)

  const completed = tasks.filter((task) => task.status === 'completed').length
  const progress = tasks.length === 0 ? 0 : Math.round((completed / tasks.length) * 100)
  const pendingCount = tasks.length - completed

  const visible = useMemo(
    () =>
      tasks.filter((task) => {
        if (status !== 'all' && task.status !== status) return false
        if (projectFilter === 'none' && task.projectId !== null) return false
        if (projectFilter !== 'all' && projectFilter !== 'none' && task.projectId !== projectFilter)
          return false
        if (query && !task.title.toLowerCase().includes(query.toLowerCase())) return false
        return true
      }),
    [tasks, status, projectFilter, query]
  )

  const activeProjects = projects.filter((project) => project.status !== 'archived')
  const projectName = (id: string | null) => projects.find((project) => project.id === id)?.name

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = tasks.map((task) => task.id)
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from === -1 || to === -1) return
    const reordered = [...ids]
    const [moved] = reordered.splice(from, 1)
    reordered.splice(to, 0, moved)
    await reorder(reordered).catch(errorToast(t))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (title.trim().length === 0) return
    const value = title
    setTitle('')
    try {
      await create({
        title: value,
        scheduledDate: day,
        priority: newPriority,
        projectId: newProject
      })
      setNewPriority(null)
      inputRef.current?.focus()
    } catch (error) {
      setTitle(value)
      errorToast(t)(error)
    }
  }

  const projectItems = [
    { value: 'all', label: t('tasks.allProjects') },
    { value: 'none', label: t('tasks.noProject') },
    ...activeProjects.map((project) => ({ value: project.id, label: project.name }))
  ]

  const dateFormat = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
  const dayItems = (items: string[]) =>
    items.map((item) => (
      <DropdownMenuItem key={item} onClick={() => void setDay(item)}>
        <CalendarDaysIcon />
        <span className="flex-1">{dateFormat.format(new Date(`${item}T00:00:00`))}</span>
        {item === day && <CheckIcon />}
      </DropdownMenuItem>
    ))

  return (
    <PageShell
      title={dayLabel(day)}
      description={formatLongDay(day, locale)}
      actions={
        <>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <HistoryIcon />
              {t('tasks.history')}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
              <DropdownMenuLabel>{t('tasks.upcoming')}</DropdownMenuLabel>
              {days.upcoming.length === 0 && (
                <p className="text-muted-foreground px-2 py-1 text-xs">{t('tasks.noHistory')}</p>
              )}
              {dayItems(days.upcoming)}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t('tasks.pastDays')}</DropdownMenuLabel>
              {days.past.length === 0 && (
                <p className="text-muted-foreground px-2 py-1 text-xs">{t('tasks.noHistory')}</p>
              )}
              {dayItems(days.past)}
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => void setDay(shiftDay(day, -1))}
                  aria-label={t('tasks.previousDay')}
                />
              }
            >
              <ChevronLeftIcon />
            </TooltipTrigger>
            <TooltipContent>{t('tasks.previousDay')}</TooltipContent>
          </Tooltip>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void setDay(todayIso())}
            disabled={day === todayIso()}
          >
            <CalendarIcon />
            {t('tasks.today')}
          </Button>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => void setDay(shiftDay(day, 1))}
                  aria-label={t('tasks.nextDay')}
                />
              }
            >
              <ChevronRightIcon />
            </TooltipTrigger>
            <TooltipContent>{t('tasks.nextDay')}</TooltipContent>
          </Tooltip>
        </>
      }
      toolbar={
        <>
          <Tabs value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
            <TabsList>
              <TabsTrigger value="all">{t('tasks.filterAll')}</TabsTrigger>
              <TabsTrigger value="pending">{t('tasks.filterPending')}</TabsTrigger>
              <TabsTrigger value="completed">{t('tasks.filterCompleted')}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Select
            items={projectItems}
            value={projectFilter}
            onValueChange={(value) => setProjectFilter(String(value))}
          >
            <SelectTrigger size="sm" className="w-44" aria-label={t('tasks.project')}>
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
          <InputGroup className="h-8 w-56">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder={t('tasks.searchPlaceholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </InputGroup>
          <div className="flex-1" />
          {summary.overdue > 0 && day === todayIso() && (
            <Badge variant="outline" className="text-amber-600 dark:text-amber-400">
              <TriangleAlertIcon className="size-3" />
              {t('tasks.overdue', { count: summary.overdue })}
            </Badge>
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={pendingCount === 0}
            onClick={() => {
              const target = shiftDay(day, 1)
              void movePending(target)
                .then((count) =>
                  toast.success(t('tasks.movedPending', { count, day: dayLabel(target) }))
                )
                .catch(errorToast(t))
            }}
          >
            <ArrowRightIcon />
            {t('tasks.movePendingAll')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={completed === 0}
            onClick={() => setConfirmClear(true)}
          >
            {t('tasks.clearCompleted')}
          </Button>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-5">
        <Progress value={progress} className="gap-2">
          <ProgressLabel>{t('tasks.progress')}</ProgressLabel>
          <ProgressValue>
            {() => t('tasks.progressValue', { done: completed, total: tasks.length })}
          </ProgressValue>
        </Progress>

        <form onSubmit={(event) => void submit(event)}>
          <InputGroup>
            <InputGroupAddon>
              <PlusIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={inputRef}
              placeholder={t('tasks.addPlaceholder', { day: dayLabel(day).toLowerCase() })}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            <InputGroupAddon align="inline-end" className="gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <InputGroupButton
                      variant="ghost"
                      className={cn(newPriority && PRIORITY_STYLES[newPriority])}
                      title={t('tasks.priority')}
                    />
                  }
                >
                  <FlagIcon />
                  {priorityLabel(t, newPriority)}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  {PRIORITY_OPTIONS.map((option) => (
                    <DropdownMenuItem key={option ?? 'none'} onClick={() => setNewPriority(option)}>
                      <FlagIcon className={cn(option && PRIORITY_STYLES[option])} />
                      <span className="flex-1">{priorityLabel(t, option)}</span>
                      {option === newPriority && <CheckIcon />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<InputGroupButton variant="ghost" title={t('tasks.project')} />}
                >
                  <FolderIcon />
                  <span className="max-w-28 truncate">
                    {projectName(newProject) ?? t('tasks.noProject')}
                  </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => setNewProject(null)}>
                    <span className="flex-1">{t('tasks.noProject')}</span>
                    {newProject === null && <CheckIcon />}
                  </DropdownMenuItem>
                  {activeProjects.map((project) => (
                    <DropdownMenuItem key={project.id} onClick={() => setNewProject(project.id)}>
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: project.color ?? undefined }}
                      />
                      <span className="flex-1 truncate">{project.name}</span>
                      {newProject === project.id && <CheckIcon />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <InputGroupButton
                type="submit"
                variant="secondary"
                disabled={title.trim().length === 0}
              >
                {t('common.add')}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>

        {error ? (
          <EmptyState
            icon={TriangleAlertIcon}
            title={t('tasks.loadFailed')}
            description={error}
            action={
              <Button variant="outline" onClick={() => void load()}>
                {t('common.retry')}
              </Button>
            }
          />
        ) : loading && tasks.length === 0 ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
                <Skeleton className="size-4 rounded-sm" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={tasks.length === 0 ? ListChecksIcon : CheckCircle2Icon}
            title={tasks.length === 0 ? t('tasks.emptyTitle') : t('tasks.noMatchTitle')}
            description={
              tasks.length === 0 ? t('tasks.emptyDescription') : t('tasks.noMatchDescription')
            }
          />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => void onDragEnd(event)}
          >
            <SortableContext
              items={visible.map((task) => task.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="flex flex-col gap-1.5">
                {visible.map((task) => (
                  <TaskRow
                    key={task.id}
                    t={t}
                    task={task}
                    day={day}
                    projects={activeProjects}
                    projectName={projectName(task.projectId)}
                    editingTitle={editingTitleId === task.id}
                    onStartEdit={() => setEditingTitleId(task.id)}
                    onCommitEdit={(value) => {
                      setEditingTitleId(null)
                      if (value.trim().length > 0 && value.trim() !== task.title) {
                        void update({ id: task.id, patch: { title: value } })
                          .then(() => toast.success(t('tasks.updated')))
                          .catch(errorToast(t))
                      }
                    }}
                    onCancelEdit={() => setEditingTitleId(null)}
                    onOpenDialog={() => setEditingTask(task)}
                    onToggle={() => void toggle(task.id).catch(errorToast(t))}
                    onDelete={() =>
                      void remove(task.id)
                        .then(() => toast.success(t('tasks.deleted')))
                        .catch(errorToast(t))
                    }
                    onDuplicate={() => void duplicate(task.id).catch(errorToast(t))}
                    onMove={(target) =>
                      void moveToDay(task.id, target)
                        .then(() => toast.success(t('tasks.movedTo', { day: dayLabel(target) })))
                        .catch(errorToast(t))
                    }
                    onSetPriority={(priority) =>
                      void update({ id: task.id, patch: { priority } }).catch(errorToast(t))
                    }
                    onSetProject={(projectId) =>
                      void update({ id: task.id, patch: { projectId } }).catch(errorToast(t))
                    }
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
        {!loading && visible.length > 0 && (
          <p className="text-muted-foreground text-xs">{t('tasks.editHint')}</p>
        )}
      </div>

      <TaskEditDialog task={editingTask} projects={projects} onClose={() => setEditingTask(null)} />

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('tasks.clearTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('tasks.clearDescription', { count: completed, day: dayLabel(day).toLowerCase() })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                void clearCompleted()
                  .then((count) => toast.success(t('tasks.cleared', { count })))
                  .catch(errorToast(t))
              }}
            >
              {t('tasks.clear')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}

interface TaskRowProps {
  t: Translate
  task: Task
  day: string
  projects: Project[]
  projectName?: string
  editingTitle: boolean
  onStartEdit: () => void
  onCommitEdit: (value: string) => void
  onCancelEdit: () => void
  onOpenDialog: () => void
  onToggle: () => void
  onDelete: () => void
  onDuplicate: () => void
  onMove: (day: string) => void
  onSetPriority: (priority: TaskPriority | null) => void
  onSetProject: (projectId: string | null) => void
}

function TaskRow({
  t,
  task,
  day,
  projects,
  projectName,
  editingTitle,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onOpenDialog,
  onToggle,
  onDelete,
  onDuplicate,
  onMove,
  onSetPriority,
  onSetProject
}: TaskRowProps) {
  const done = task.status === 'completed'
  const [draft, setDraft] = useState(task.title)
  const [customDate, setCustomDate] = useState(day)
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: task.id, disabled: editingTitle })
  const style: React.CSSProperties = { transform: CSS.Translate.toString(transform), transition }

  const commit = () => {
    onCommitEdit(draft)
    setDraft(draft.trim().length > 0 ? draft.trim() : task.title)
  }
  const cancel = () => {
    setDraft(task.title)
    onCancelEdit()
  }
  const startEdit = () => {
    setDraft(task.title)
    onStartEdit()
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={<li ref={setNodeRef} style={style} />}
        className={cn(
          'group bg-card hover:bg-accent/40 relative flex items-center gap-2 rounded-lg border py-2 pr-3 pl-1.5 transition-colors',
          done && 'bg-muted/40',
          isDragging && 'ring-ring/40 z-10 shadow-md ring-1'
        )}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t('tasks.dragHandle')}
          title={t('tasks.dragHandle')}
          className="text-muted-foreground hover:text-foreground flex size-6 cursor-grab touch-none items-center justify-center rounded-md opacity-50 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
        >
          <GripVerticalIcon className="size-4" />
        </button>
        <Checkbox
          checked={done}
          onCheckedChange={onToggle}
          aria-label={done ? t('tasks.markPending') : t('tasks.markCompleted')}
        />
        <div className="min-w-0 flex-1">
          {editingTitle ? (
            <input
              autoFocus
              onFocus={(event) => event.target.select()}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => commit()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  commit()
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  cancel()
                }
              }}
              placeholder={t('tasks.editPlaceholder')}
              aria-label={t('common.edit')}
              className="bg-background ring-ring/40 w-full rounded-md px-1.5 py-0.5 text-sm ring-1 outline-none select-text"
            />
          ) : (
            <div
              className={cn(
                'cursor-text truncate text-sm',
                done && 'text-muted-foreground line-through'
              )}
              onDoubleClick={startEdit}
              title={task.title}
            >
              {task.title}
            </div>
          )}
          {task.description && !editingTitle && (
            <div className="text-muted-foreground truncate text-xs">{task.description}</div>
          )}
        </div>
        {task.noteId && task.projectId && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  to={`/projects/${task.projectId}/notes?note=${task.noteId}`}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={t('tasks.openNote')}
                />
              }
            >
              <FileTextIcon className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>{t('tasks.openNote')}</TooltipContent>
          </Tooltip>
        )}
        {task.priority && (
          <span className={cn('flex items-center gap-1 text-xs', PRIORITY_STYLES[task.priority])}>
            <FlagIcon className="size-3" />
            {t(PRIORITY_KEYS[task.priority])}
          </span>
        )}
        {projectName && (
          <Badge variant="secondary" className="max-w-32 truncate">
            {projectName}
          </Badge>
        )}
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuItem onClick={onOpenDialog}>
          <PencilIcon />
          {t('common.edit')}
        </ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
            <FlagIcon />
            {t('tasks.priority')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-40">
            <ContextMenuRadioGroup
              value={task.priority ?? 'none'}
              onValueChange={(value) =>
                onSetPriority(value === 'none' ? null : (value as TaskPriority))
              }
            >
              {PRIORITY_OPTIONS.map((option) => (
                <ContextMenuRadioItem key={option ?? 'none'} value={option ?? 'none'}>
                  <span className={cn(option && PRIORITY_STYLES[option])}>
                    {priorityLabel(t, option)}
                  </span>
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSub>
          <ContextMenuSubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
            <FolderIcon />
            {t('tasks.project')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48">
            <ContextMenuRadioGroup
              value={task.projectId ?? 'none'}
              onValueChange={(value) => onSetProject(value === 'none' ? null : String(value))}
            >
              <ContextMenuRadioItem value="none">{t('tasks.noProject')}</ContextMenuRadioItem>
              {projects.map((project) => (
                <ContextMenuRadioItem key={project.id} value={project.id}>
                  <span className="truncate">{project.name}</span>
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSub>
          <ContextMenuSubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
            <CalendarDaysIcon />
            {t('tasks.moveTo')}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-56">
            <ContextMenuItem
              onClick={() => onMove(todayIso())}
              disabled={task.scheduledDate === todayIso()}
            >
              {t('tasks.today')}
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onMove(shiftDay(day, 1))}>
              {t('tasks.tomorrow')}
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onMove(shiftDay(day, 7))}>
              {t('tasks.nextWeek')}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <div className="flex items-center gap-2 px-2 py-1.5">
              <input
                type="date"
                value={customDate}
                onChange={(event) => event.target.value && setCustomDate(event.target.value)}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => event.stopPropagation()}
                className="bg-background h-7 min-w-0 flex-1 rounded-md border px-2 text-xs"
                aria-label={t('tasks.pickDate')}
              />
              <Button
                size="xs"
                variant="secondary"
                onClick={(event) => {
                  event.stopPropagation()
                  if (customDate !== task.scheduledDate) onMove(customDate)
                }}
              >
                {t('tasks.move')}
              </Button>
            </div>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuItem onClick={onDuplicate}>
          <CopyIcon />
          {t('common.duplicate')}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onClick={onDelete}>
          <Trash2Icon />
          {t('common.delete')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
