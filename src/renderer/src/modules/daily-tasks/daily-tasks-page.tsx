import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  ArrowUpDownIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlagIcon,
  FolderIcon,
  HistoryIcon,
  PlusIcon,
  SearchIcon,
  StickyNoteIcon,
  Trash2Icon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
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
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { EmptyState } from '@/components/shared/empty-state'
import { VoiceRecorder } from '@/components/shared/voice-recorder'
import { PageShell } from '@/components/shared/page-shell'
import { useLocale, useT, type MessageKey, type Translate } from '@/i18n'
import { appendTranscript } from '@/lib/audio'
import { formatDay, formatLongDay, shiftDay, todayIso } from '@/lib/format'
import { PRIORITY_OPTIONS, PRIORITY_STYLES, priorityLabel } from '@/lib/task-priority'
import { TASK_STATUS_KEYS } from '@/lib/task-status'
import { cn } from '@/lib/utils'
import { useProjectsStore } from '@/stores/projects-store'
import { useQuickNotesStore } from '@/stores/quick-notes-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useTasksStore } from '@/stores/tasks-store'
import { TASK_SORTS, type TaskSort } from '@shared/schemas/settings'
import { ColumnMenu, ColumnMoveMenu } from './column-move-menu'
import { KanbanBoard } from './kanban-board'
import { ProjectMark, TaskCard } from './task-card'
import { TaskEditDialog } from './task-edit-dialog'
import { TaskViewDialog } from './task-view-dialog'
import { QuickNotesPanel } from './quick-notes-panel'

type PriorityFilter = 'all' | TaskPriority | 'none'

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

/** The day's progress as a ring with "done/total" in the middle. */
function DayProgressRing({ done, total, label }: { done: number; total: number; label: string }) {
  const radius = 18
  const circumference = 2 * Math.PI * radius
  const share = total === 0 ? 0 : done / total
  return (
    <svg viewBox="0 0 44 44" className="size-11 shrink-0" role="img" aria-label={label}>
      <circle cx="22" cy="22" r={radius} fill="none" strokeWidth="5" className="stroke-muted" />
      <circle
        cx="22"
        cy="22"
        r={radius}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${share * circumference} ${circumference}`}
        transform="rotate(-90 22 22)"
        className={cn('stroke-primary transition-[stroke-dasharray]', share === 0 && 'opacity-0')}
      />
      <text
        x="22"
        y="26"
        textAnchor="middle"
        className="fill-foreground text-[11px] font-semibold tabular-nums"
      >
        {done}/{total}
      </text>
    </svg>
  )
}

export function DailyTasksPage(): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const [searchParams, setSearchParams] = useSearchParams()
  const projects = useProjectsStore((state) => state.projects)
  const showQuickNotes = useSettingsStore((state) => state.settings.appearance.showQuickNotes)
  const updateSettings = useSettingsStore((state) => state.update)
  const quickNoteCount = useQuickNotesStore((state) => state.items.length)
  const loadQuickNotes = useQuickNotesStore((state) => state.load)
  const {
    day,
    tasks,
    backlog,
    loading,
    error,
    summary,
    days,
    setDay,
    load,
    loadSummary,
    loadDays,
    create,
    remove,
    duplicate,
    reorder,
    moveToDay,
    reschedule,
    clearCompleted,
    update,
    setStatus: setTaskStatus
  } = useTasksStore()

  const [projectFilter, setProjectFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all')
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

  useEffect(() => {
    void load()
    void loadSummary()
    void loadDays()
    // The quick notes button shows how many there are even while the panel is hidden.
    void loadQuickNotes()
  }, [load, loadSummary, loadDays, loadQuickNotes])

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
  const pendingCount = tasks.length - completed
  const boardTodoCount = useMemo(() => {
    const archived = new Set(
      projects.filter((project) => project.status === 'archived').map((project) => project.id)
    )
    return backlog.filter((task) => !archived.has(task.projectId ?? '')).length
  }, [backlog, projects])

  const activeProjects = projects.filter((project) => project.status !== 'archived')
  const projectById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects]
  )
  const projectOf = (task: Task) => (task.projectId ? projectById.get(task.projectId) : undefined)
  // New tasks go to the built-in General project unless another one is picked.
  const generalProject = projects.find((project) => project.isSystem)
  const effectiveNewProject = newProject ?? generalProject?.id ?? null
  const selectedNewProject = projects.find((project) => project.id === effectiveNewProject)

  const columns = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const matches = (task: Task) => {
      if (projectFilter !== 'all' && task.projectId !== projectFilter) return false
      if (priorityFilter === 'none' && task.priority !== null) return false
      if (
        priorityFilter !== 'all' &&
        priorityFilter !== 'none' &&
        task.priority !== priorityFilter
      ) {
        return false
      }
      if (needle && !task.title.toLowerCase().includes(needle)) return false
      return true
    }
    const order = (list: Task[]) =>
      sort === 'manual' ? list : [...list].sort(TASK_COMPARATORS[sort])
    const archived = new Set(
      projects.filter((project) => project.status === 'archived').map((project) => project.id)
    )
    const dayTasks = tasks.filter(matches)
    return {
      // The backlog of archived projects stays inside those projects.
      todo: order(backlog.filter((task) => !archived.has(task.projectId ?? '') && matches(task))),
      pending: order(dayTasks.filter((task) => task.status === 'pending')),
      completed: order(dayTasks.filter((task) => task.status === 'completed'))
    } satisfies Record<TaskStatus, Task[]>
  }, [tasks, backlog, projects, projectFilter, priorityFilter, query, sort])

  const filtersActive = projectFilter !== 'all' || priorityFilter !== 'all' || query.trim() !== ''

  /** Moves every card a column shows (so with filters on, only those) to another day. */
  const moveColumn = (list: Task[], target: string) => {
    if (list.length === 0) return
    void reschedule(
      list.map((task) => task.id),
      target
    )
      .then((count) => toast.success(t('tasks.movedMany', { count, day: dayLabel(target) })))
      .catch(errorToast(t))
  }

  const changeStatus = (task: Task, next: TaskStatus, announce: boolean) => {
    if (next === 'todo' && !task.projectId) {
      toast.error(t('tasks.todoNeedsProject'))
      return
    }
    void setTaskStatus(task.id, next, day)
      .then(() => {
        if (!announce) return
        toast.success(
          next === 'todo'
            ? t('tasks.movedToTodo')
            : t('tasks.statusChanged', { status: t(TASK_STATUS_KEYS[next]) })
        )
      })
      .catch(errorToast(t))
  }

  const renderCard = (task: Task) => (
    <TaskCard
      key={task.id}
      t={t}
      task={task}
      day={day}
      projects={activeProjects}
      project={projectOf(task)}
      editingTitle={editingTitleId === task.id}
      dragDisabled={editingTitleId === task.id}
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
      onSetStatus={(next) => changeStatus(task, next, true)}
    />
  )

  /** Writes the priority order (high first, ties by current order) into the manual order. */
  const applyPriorityOrder = async () => {
    const ids = [...tasks].sort(TASK_COMPARATORS.priority).map((task) => task.id)
    await reorder(ids)
      .then(() => toast.success(t('tasks.priorityOrderApplied')))
      .catch(errorToast(t))
  }

  /** Dropping a card on another card of its column reorders the day (manual order only). */
  const reorderWithin = (task: Task, overId: string) => {
    if (task.status === 'todo') return
    if (!manualOrder) {
      toast.message(t('tasks.sortLocked'))
      return
    }
    const ids = tasks.map((item) => item.id)
    const from = ids.indexOf(task.id)
    const to = ids.indexOf(overId)
    if (from === -1 || to === -1) return
    const reordered = [...ids]
    const [moved] = reordered.splice(from, 1)
    reordered.splice(to, 0, moved)
    void reorder(reordered).catch(errorToast(t))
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
        projectId: effectiveNewProject,
        // A new task starts in "To do"; dragging it to "Doing" starts it.
        status: 'todo'
      })
      setNewPriority(null)
      inputRef.current?.focus()
    } catch (error) {
      setTitle(value)
      errorToast(t)(error)
    }
  }

  /** "+ Add" in To do: the filtered project when one is picked, else the new-task project. */
  const addTodo = async (value: string) => {
    await create({
      title: value,
      scheduledDate: day,
      priority: null,
      projectId: projectFilter !== 'all' ? projectFilter : effectiveNewProject,
      status: 'todo'
    }).catch(errorToast(t))
  }

  const projectItems = [
    { value: 'all', label: t('tasks.allProjects') },
    ...activeProjects.map((project) => ({ value: project.id, label: project.name }))
  ]
  const priorityItems: Array<{ value: PriorityFilter; label: string }> = [
    { value: 'all', label: t('tasks.allPriorities') },
    { value: 'high', label: t('priority.high') },
    { value: 'medium', label: t('priority.medium') },
    { value: 'low', label: t('priority.low') },
    { value: 'none', label: t('priority.none') }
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

  // The day's work is its "To do", "Doing" and "Done" tasks (archived projects left out).
  const dayTotal = tasks.length + boardTodoCount
  const progressText = t('tasks.progressValue', { done: completed, total: dayTotal })

  const boardColumn = (
    <div className="@container flex h-full min-h-0 flex-col gap-3 px-5 pt-4 pb-3">
      <form onSubmit={(event) => void submit(event)} className="shrink-0">
        <InputGroup className="bg-card">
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
                    size="icon-xs"
                    className={cn(
                      newPriority ? PRIORITY_STYLES[newPriority] : 'text-muted-foreground'
                    )}
                    aria-label={t('tasks.priorityWithValue', {
                      priority: priorityLabel(t, newPriority)
                    })}
                    title={t('tasks.priorityWithValue', {
                      priority: priorityLabel(t, newPriority)
                    })}
                  />
                }
              >
                <FlagIcon className={cn(newPriority && 'fill-current')} />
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
                {selectedNewProject ? (
                  <ProjectMark
                    project={selectedNewProject}
                    className="size-4 rounded-sm text-[9px]"
                  />
                ) : (
                  <FolderIcon />
                )}
                <span className="max-w-28 truncate">
                  {selectedNewProject?.name ?? t('tasks.noProject')}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {activeProjects.map((project) => (
                  <DropdownMenuItem key={project.id} onClick={() => setNewProject(project.id)}>
                    <ProjectMark project={project} className="size-4 rounded-sm text-[9px]" />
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

      <div className="flex shrink-0 flex-wrap items-center gap-2">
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
        <Select
          items={priorityItems}
          value={priorityFilter}
          onValueChange={(value) => setPriorityFilter(value as PriorityFilter)}
        >
          <SelectTrigger size="sm" className="w-40" aria-label={t('tasks.priorityFilter')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {priorityItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
          <DropdownMenuContent align="start" className="w-56">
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
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex-1" />
        {summary.overdue > 0 && day === todayIso() && (
          <Badge variant="outline" className="text-amber-600 dark:text-amber-400">
            <TriangleAlertIcon className="size-3" />
            {t('tasks.overdue', { count: summary.overdue })}
          </Badge>
        )}
      </div>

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
      ) : (
        <KanbanBoard
          t={t}
          columns={columns}
          loading={loading}
          projectOf={projectOf}
          renderCard={renderCard}
          onMove={(task, status) => changeStatus(task, status, false)}
          onReorder={reorderWithin}
          onAddTodo={addTodo}
          renderColumnActions={(status, list) =>
            status === 'completed' ? (
              <ColumnMenu t={t} column={t('tasks.columnDone')}>
                <DropdownMenuItem
                  variant="destructive"
                  disabled={completed === 0}
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2Icon />
                  <span className="flex-1">{t('tasks.clearCompleted')}</span>
                  <span className="text-xs tabular-nums opacity-80">{completed}</span>
                </DropdownMenuItem>
              </ColumnMenu>
            ) : (
              <ColumnMoveMenu
                t={t}
                column={t(status === 'todo' ? 'taskStatus.todo' : 'taskStatus.doing')}
                day={day}
                count={list.length}
                filtered={filtersActive}
                dayLabel={dayLabel}
                onMove={(target) => moveColumn(list, target)}
                extra={
                  status === 'pending' ? (
                    <DropdownMenuItem
                      disabled={pendingCount < 2}
                      onClick={() => void applyPriorityOrder()}
                      title={t('tasks.applyPriorityOrderHint')}
                    >
                      <FlagIcon />
                      {t('tasks.applyPriorityOrder')}
                    </DropdownMenuItem>
                  ) : undefined
                }
              />
            )
          }
        />
      )}
      <p className="text-muted-foreground shrink-0 text-xs">
        {t('tasks.boardHint')}
        {!manualOrder && ` ${t('tasks.sortLocked')}`}
      </p>
    </div>
  )

  return (
    <PageShell
      title={dayLabel(day)}
      titleAddon={`· ${formatLongDay(day, locale)}`}
      description={t('tasks.daySummary', {
        done: completed,
        total: dayTotal,
        doing: pendingCount
      })}
      leading={<DayProgressRing done={completed} total={dayTotal} label={progressText} />}
      scroll={false}
      actions={
        <>
          {/* Refresh on open: tasks added to other days since the page loaded must be listed. */}
          <DropdownMenu onOpenChange={(open) => open && void loadDays()}>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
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
              {!showQuickNotes && quickNoteCount > 0 && (
                <Badge variant="secondary" className="h-4.5 px-1.5 text-[10px]">
                  {quickNoteCount}
                </Badge>
              )}
            </TooltipTrigger>
            <TooltipContent>
              {showQuickNotes ? t('quickNotes.hide') : t('quickNotes.show')}
            </TooltipContent>
          </Tooltip>
          <span aria-hidden="true" className="bg-border mx-0.5 h-5 w-px" />
          <div className="flex items-center gap-1">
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
          </div>
        </>
      }
    >
      {showQuickNotes ? (
        <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0">
          <ResizablePanel defaultSize="72%" minSize="45%" className="min-h-0">
            {boardColumn}
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel
            defaultSize="28%"
            minSize="20%"
            className="bg-muted/20 min-h-0 overflow-y-auto"
          >
            <QuickNotesPanel day={day} dayLabel={dayLabel(day)} />
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="h-full min-h-0">{boardColumn}</div>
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
