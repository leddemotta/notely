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
  ArrowUpDownIcon,
  CalendarIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FileTextIcon,
  FlagIcon,
  FolderIcon,
  GripVerticalIcon,
  HistoryIcon,
  ListChecksIcon,
  PlusIcon,
  SearchIcon,
  StickyNoteIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskPriority, TaskStatus } from '@shared/schemas/tasks'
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
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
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
import { VoiceRecorder } from '@/components/shared/voice-recorder'
import { PageShell } from '@/components/shared/page-shell'
import { useLocale, useT, type MessageKey, type Translate } from '@/i18n'
import { formatDay, formatLongDay, shiftDay, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useProjectsStore } from '@/stores/projects-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useTasksStore } from '@/stores/tasks-store'
import {
  PRIORITY_KEYS,
  PRIORITY_OPTIONS,
  PRIORITY_STYLES,
  priorityLabel
} from '@/lib/task-priority'
import { readableTextColor } from '@/lib/color'
import { TASK_STATUS_KEYS } from '@/lib/task-status'
import { TaskActionItems } from './task-actions-menu'
import { TaskEditDialog } from './task-edit-dialog'
import { TaskViewDialog } from './task-view-dialog'
import { TASK_SORTS, type TaskSort } from '@shared/schemas/settings'
import { appendTranscript } from '@/lib/audio'
import { QuickNotesPanel } from './quick-notes-panel'

type StatusFilter = 'all' | 'pending' | 'completed'

const PRIORITY_WEIGHT: Record<string, number> = { high: 3, medium: 2, low: 1 }
const TASK_SORT_KEYS: Record<TaskSort, MessageKey> = {
  manual: 'tasks.sortManual',
  priority: 'tasks.sortPriority',
  title: 'tasks.sortTitle',
  newest: 'tasks.sortNewest'
}
/** Derived orders; `Array.prototype.sort` is stable, so ties keep the manual order. */
const TASK_COMPARATORS: Record<Exclude<TaskSort, 'manual'>, (a: Task, b: Task) => number> = {
  priority: (a, b) =>
    (PRIORITY_WEIGHT[b.priority ?? ''] ?? 0) - (PRIORITY_WEIGHT[a.priority ?? ''] ?? 0),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
  newest: (a, b) => b.createdAt - a.createdAt
}

const errorToast = (t: Translate) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))

export function DailyTasksPage(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const [searchParams, setSearchParams] = useSearchParams()
  const projects = useProjectsStore((state) => state.projects)
  const showQuickNotes = useSettingsStore((state) => state.settings.appearance.showQuickNotes)
  const updateSettings = useSettingsStore((state) => state.update)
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
    update,
    setStatus: setTaskStatus
  } = useTasksStore()

  const [status, setStatus] = useState<StatusFilter>('all')
  const [projectFilter, setProjectFilter] = useState<string>('all')
  const sort = useSettingsStore((state) => state.settings.general.taskSort)
  const setSort = (next: TaskSort) =>
    void updateSettings({ general: { taskSort: next } }).catch(errorToast(t))
  const manualOrder = sort === 'manual'
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [newPriority, setNewPriority] = useState<TaskPriority | null>(null)
  const [newProject, setNewProject] = useState<string | null>(null)
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [viewingTask, setViewingTask] = useState<Task | null>(null)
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

  const visible = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (status !== 'all' && task.status !== status) return false
      if (projectFilter !== 'all' && task.projectId !== projectFilter) return false
      if (query && !task.title.toLowerCase().includes(query.toLowerCase())) return false
      return true
    })
    // Derived sorts are stable: ties keep the saved manual order.
    return sort === 'manual' ? filtered : [...filtered].sort(TASK_COMPARATORS[sort])
  }, [tasks, status, projectFilter, query, sort])
  // Checked tasks drop into the "Completed" section below the pending ones.
  const pendingVisible = visible.filter((task) => task.status !== 'completed')
  const doneVisible = visible.filter((task) => task.status === 'completed')
  const [showCompleted, setShowCompleted] = useState(true)

  const activeProjects = projects.filter((project) => project.status !== 'archived')
  const projectName = (id: string | null) => projects.find((project) => project.id === id)?.name
  // New tasks go to the built-in General project unless another one is picked.
  const generalProject = projects.find((project) => project.isSystem)
  const effectiveNewProject = newProject ?? generalProject?.id ?? null
  const selectedNewProject = projects.find((project) => project.id === effectiveNewProject)

  const renderRow = (task: Task) => (
    <TaskRow
      key={task.id}
      t={t}
      task={task}
      day={day}
      projects={activeProjects}
      project={projects.find((project) => project.id === task.projectId)}
      editingTitle={editingTitleId === task.id}
      dragDisabled={!manualOrder}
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
      onView={() => setViewingTask(task)}
      onOpenDialog={() => setEditingTask(task)}
      onToggle={() => void toggle(task.id).catch(errorToast(t))}
      onDelete={() =>
        void remove(task.id)
          .then(() => toast.success(t('tasks.deleted')))
          .catch(errorToast(t))
      }
      onDuplicate={(target) =>
        void duplicate(task.id, target)
          .then(() => {
            if (target) toast.success(t('tasks.duplicatedTo', { day: dayLabel(target) }))
          })
          .catch(errorToast(t))
      }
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
      onSetStatus={(next) =>
        void setTaskStatus(task.id, next)
          .then(() =>
            toast.success(
              next === 'todo'
                ? t('tasks.movedToTodo')
                : t('tasks.statusChanged', { status: t(TASK_STATUS_KEYS[next]) })
            )
          )
          .catch(errorToast(t))
      }
    />
  )

  /** Writes the priority order (high first, ties by current order) into the manual order. */
  const applyPriorityOrder = async () => {
    const ids = [...tasks].sort(TASK_COMPARATORS.priority).map((task) => task.id)
    await reorder(ids)
      .then(() => toast.success(t('tasks.priorityOrderApplied')))
      .catch(errorToast(t))
  }

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || !manualOrder || active.id === over.id) return
    const source = tasks.find((task) => task.id === active.id)
    const target = tasks.find((task) => task.id === over.id)
    // Pending and completed tasks live in separate sections; dragging only reorders within one.
    if (!source || !target || source.status !== target.status) return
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
        projectId: effectiveNewProject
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

  const tasksColumn = (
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
            <VoiceRecorder
              compact
              onAppendTranscript={(text) => {
                setTitle((current) => appendTranscript(current, text))
                inputRef.current?.focus()
              }}
            />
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
                {selectedNewProject?.logoUrl ? (
                  <img
                    src={selectedNewProject.logoUrl}
                    alt=""
                    className="size-4 shrink-0 rounded-sm border object-cover"
                  />
                ) : (
                  <FolderIcon />
                )}
                <span className="max-w-28 truncate">
                  {projectName(effectiveNewProject) ?? t('tasks.noProject')}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {activeProjects.map((project) => (
                  <DropdownMenuItem key={project.id} onClick={() => setNewProject(project.id)}>
                    {project.logoUrl ? (
                      <img
                        src={project.logoUrl}
                        alt=""
                        className="size-4 shrink-0 rounded-sm border object-cover"
                      />
                    ) : (
                      <span className="flex size-4 shrink-0 items-center justify-center">
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: project.color ?? undefined }}
                        />
                      </span>
                    )}
                    <span className="flex-1 truncate">{project.name}</span>
                    {effectiveNewProject === project.id && <CheckIcon />}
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
          {pendingVisible.length > 0 ? (
            <SortableContext
              items={pendingVisible.map((task) => task.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="flex flex-col gap-1.5">{pendingVisible.map(renderRow)}</ul>
            </SortableContext>
          ) : (
            status === 'all' && (
              <p className="text-muted-foreground flex items-center gap-2 px-1 py-2 text-sm">
                <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
                {t('tasks.allDone')}
              </p>
            )
          )}
          {doneVisible.length > 0 && (
            <section aria-labelledby="completed-tasks-heading" className="flex flex-col gap-1.5">
              {status === 'all' && (
                <h2 id="completed-tasks-heading" className="mt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground -ml-2 gap-1.5 px-2 text-xs font-medium tracking-wide uppercase"
                    aria-expanded={showCompleted}
                    aria-controls="completed-tasks-list"
                    onClick={() => setShowCompleted((value) => !value)}
                  >
                    <ChevronRightIcon
                      className={cn('size-3.5 transition-transform', showCompleted && 'rotate-90')}
                    />
                    {t('tasks.completedSection')}
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                      {doneVisible.length}
                    </Badge>
                  </Button>
                </h2>
              )}
              {(showCompleted || status !== 'all') && (
                <SortableContext
                  items={doneVisible.map((task) => task.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul id="completed-tasks-list" className="flex flex-col gap-1.5">
                    {doneVisible.map(renderRow)}
                  </ul>
                </SortableContext>
              )}
            </section>
          )}
        </DndContext>
      )}
      {!loading && visible.length > 0 && (
        <p className="text-muted-foreground text-xs">
          {manualOrder ? t('tasks.editHint') : t('tasks.sortLocked')}
        </p>
      )}
    </div>
  )

  return (
    <PageShell
      title={dayLabel(day)}
      description={formatLongDay(day, locale)}
      scroll={false}
      actions={
        <>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant={showQuickNotes ? 'secondary' : 'outline'}
                  size="sm"
                  aria-pressed={showQuickNotes}
                  onClick={() =>
                    void updateSettings({ appearance: { showQuickNotes: !showQuickNotes } }).catch(
                      errorToast(t)
                    )
                  }
                />
              }
            >
              <StickyNoteIcon />
              {t('quickNotes.toggle')}
            </TooltipTrigger>
            <TooltipContent>
              {showQuickNotes ? t('quickNotes.hide') : t('quickNotes.show')}
            </TooltipContent>
          </Tooltip>
          {/* Refresh on open: tasks added to other days since the page loaded must be listed. */}
          <DropdownMenu onOpenChange={(open) => open && void loadDays()}>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <HistoryIcon />
              {t('tasks.history')}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t('tasks.upcoming')}</DropdownMenuLabel>
                {days.upcoming.length === 0 && (
                  <p className="text-muted-foreground px-2 py-1 text-xs">{t('tasks.noHistory')}</p>
                )}
                {dayItems(days.upcoming)}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t('tasks.pastDays')}</DropdownMenuLabel>
                {days.past.length === 0 && (
                  <p className="text-muted-foreground px-2 py-1 text-xs">{t('tasks.noHistory')}</p>
                )}
                {dayItems(days.past)}
              </DropdownMenuGroup>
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
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant={manualOrder ? 'ghost' : 'secondary'}
                  size="sm"
                  title={t('tasks.sort')}
                />
              }
            >
              <ArrowUpDownIcon />
              {t(TASK_SORT_KEYS[sort])}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuRadioGroup
                value={sort}
                onValueChange={(value) => setSort(value as TaskSort)}
              >
                {TASK_SORTS.map((option) => (
                  <DropdownMenuRadioItem key={option} value={option}>
                    {t(TASK_SORT_KEYS[option])}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={pendingCount < 2}
                onClick={() => void applyPriorityOrder()}
                title={t('tasks.applyPriorityOrderHint')}
              >
                <FlagIcon />
                {t('tasks.applyPriorityOrder')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
      {showQuickNotes ? (
        <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0">
          <ResizablePanel defaultSize="50%" minSize="32%" className="min-h-0 overflow-y-auto">
            {tasksColumn}
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel
            defaultSize="50%"
            minSize="28%"
            className="bg-muted/20 min-h-0 overflow-y-auto"
          >
            <QuickNotesPanel day={day} dayLabel={dayLabel(day)} />
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="h-full overflow-y-auto">{tasksColumn}</div>
      )}

      <TaskEditDialog task={editingTask} projects={projects} onClose={() => setEditingTask(null)} />
      <TaskViewDialog
        task={viewingTask}
        projects={projects}
        onClose={() => setViewingTask(null)}
        onEdit={(task) => {
          setViewingTask(null)
          setEditingTask(task)
        }}
      />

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
  project?: Project
  editingTitle: boolean
  /** True under a derived sort, when dragging would be meaningless. */
  dragDisabled: boolean
  onStartEdit: () => void
  onCommitEdit: (value: string) => void
  onCancelEdit: () => void
  onView: () => void
  onOpenDialog: () => void
  onToggle: () => void
  onDelete: () => void
  onDuplicate: (day?: string) => void
  onMove: (day: string) => void
  onSetPriority: (priority: TaskPriority | null) => void
  onSetProject: (projectId: string | null) => void
  onSetStatus: (status: TaskStatus) => void
}

function TaskRow({
  t,
  task,
  day,
  projects,
  project,
  editingTitle,
  dragDisabled,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onView,
  onOpenDialog,
  onToggle,
  onDelete,
  onDuplicate,
  onMove,
  onSetPriority,
  onSetProject,
  onSetStatus
}: TaskRowProps) {
  const done = task.status === 'completed'
  const [draft, setDraft] = useState(task.title)
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: task.id, disabled: editingTitle || dragDisabled })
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
  const actions = {
    t,
    task,
    day,
    projects,
    onView,
    onOpenDialog,
    onDuplicate,
    onDelete,
    onMove,
    onSetPriority,
    onSetProject,
    onSetStatus
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        data-slot="task-row"
        render={<li ref={setNodeRef} style={style} />}
        className={cn(
          'group bg-card hover:bg-accent/40 relative flex items-center gap-2 rounded-lg border py-2 pr-3 pl-1.5 transition-colors',
          // Completed: muted text and one line struck through the whole row, from after the
          // checkbox to before the row's action buttons.
          done &&
            'bg-muted/40 text-muted-foreground after:bg-muted-foreground/60 after:pointer-events-none after:absolute after:top-1/2 after:right-16 after:left-[3.75rem] after:h-px',
          isDragging && 'ring-ring/40 z-10 shadow-md ring-1'
        )}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          disabled={dragDisabled}
          aria-label={dragDisabled ? t('tasks.sortLocked') : t('tasks.dragHandle')}
          title={dragDisabled ? t('tasks.sortLocked') : t('tasks.dragHandle')}
          className={cn(
            'text-muted-foreground hover:text-foreground flex size-6 cursor-grab touch-none items-center justify-center rounded-md opacity-50 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing',
            dragDisabled && 'cursor-default opacity-20 group-hover:opacity-20'
          )}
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
              className={cn('cursor-text truncate text-sm', done && 'text-muted-foreground')}
              onDoubleClick={startEdit}
              title={task.title}
            >
              {task.title}
            </div>
          )}
          {task.description && !editingTitle && (
            <button
              type="button"
              onClick={onView}
              title={t('tasks.view')}
              className="text-muted-foreground hover:text-foreground block w-full cursor-pointer truncate text-left text-xs"
            >
              {task.description}
            </button>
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
        {project && <TaskProjectTag project={project} />}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('common.delete')}
                onClick={onDelete}
                className="text-muted-foreground hover:text-destructive focus-visible:text-destructive -mr-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              />
            }
          >
            <Trash2Icon className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent>{t('common.delete')}</TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('tasks.actions')}
                className="text-muted-foreground hover:text-foreground -mr-1 data-popup-open:opacity-100"
              />
            }
          >
            <EllipsisIcon className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <TaskActionItems kind="dropdown" {...actions} />
          </DropdownMenuContent>
        </DropdownMenu>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <TaskActionItems kind="context" {...actions} />
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** The task's project: its logo when it has one, otherwise a tag in the project's colour. */
function TaskProjectTag({ project }: { project: Project }) {
  if (project.logoUrl) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <img
              src={project.logoUrl}
              alt={project.name}
              className="size-5 shrink-0 rounded-md border object-cover"
            />
          }
        />
        <TooltipContent>{project.name}</TooltipContent>
      </Tooltip>
    )
  }
  if (!project.color) {
    return (
      <Badge variant="secondary" className="max-w-32 truncate">
        {project.name}
      </Badge>
    )
  }
  return (
    <Badge
      className="max-w-32 truncate border-transparent"
      style={{ backgroundColor: project.color, color: readableTextColor(project.color) }}
    >
      {project.name}
    </Badge>
  )
}
