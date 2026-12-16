import { useRef, useState } from 'react'
import type { Menu } from '@base-ui/react/menu'
import { EllipsisIcon, FlagIcon, ListChecksIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskStatus } from '@shared/schemas/tasks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { EmptyState } from '@/components/shared/empty-state'
import { useLocale, useT, type Translate } from '@/i18n'
import { formatShortDate, todayIso } from '@/lib/format'
import { PRIORITY_KEYS, PRIORITY_STYLES } from '@/lib/task-priority'
import { TASK_STATUS_KEYS } from '@/lib/task-status'
import { cn } from '@/lib/utils'
import { TaskActionItems } from '@/modules/daily-tasks/task-actions-menu'
import { MoodMark } from '@/modules/daily-tasks/task-card'
import { pinByMood } from '@shared/utils/task-order'
import { TaskEditDialog } from '@/modules/daily-tasks/task-edit-dialog'
import { TaskViewDialog } from '@/modules/daily-tasks/task-view-dialog'
import { useTasksStore } from '@/stores/tasks-store'
import { useDatePattern } from '@/hooks/use-date-format'

const errorToast = (t: Translate) => (error: unknown) =>
  toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))

/** Sections of the project's Tasks tab; "To do" items never appear on Daily Tasks. */
const SECTIONS: TaskStatus[] = ['pending', 'todo', 'completed']

interface ProjectTasksProps {
  project: Project
  projects: Project[]
  tasks: Task[]
}

export function ProjectTasks({ project, projects, tasks }: ProjectTasksProps): React.JSX.Element {
  const t = useT()
  const createTask = useTasksStore((state) => state.create)
  const [quickTitle, setQuickTitle] = useState('')
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [viewingTask, setViewingTask] = useState<Task | null>(null)
  const activeProjects = projects.filter((item) => item.status !== 'archived')

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-5">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const value = quickTitle.trim()
            if (!value) return
            setQuickTitle('')
            void createTask({
              title: value,
              projectId: project.id,
              scheduledDate: todayIso(),
              status: 'todo'
            }).catch(errorToast(t))
          }}
        >
          <InputGroup>
            <InputGroupAddon>
              <PlusIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder={t('tasks.projectQuickAdd')}
              value={quickTitle}
              onChange={(event) => setQuickTitle(event.target.value)}
            />
          </InputGroup>
        </form>
        {tasks.length === 0 ? (
          <EmptyState
            icon={ListChecksIcon}
            title={t('tasks.noProjectTasks')}
            description={t('tasks.noProjectTasksDescription')}
          />
        ) : (
          SECTIONS.map((status) => {
            // Excited tasks first, boring then blocked ones last, like on the board.
            const items = pinByMood(tasks.filter((task) => task.status === status))
            if (items.length === 0 && status !== 'todo') return null
            const headingId = `project-tasks-${status}`
            return (
              <section key={status} aria-labelledby={headingId} className="flex flex-col gap-1.5">
                <h2
                  id={headingId}
                  className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs font-medium tracking-wide uppercase"
                >
                  {t(TASK_STATUS_KEYS[status])}
                  <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                    {items.length}
                  </Badge>
                </h2>
                {items.length === 0 ? (
                  <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-2 text-sm">
                    {t('tasks.todoEmpty')}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {items.map((task) => (
                      <ProjectTaskRow
                        key={task.id}
                        task={task}
                        projects={activeProjects}
                        onView={() => setViewingTask(task)}
                        onOpenDialog={() => setEditingTask(task)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            )
          })
        )}
      </div>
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
    </div>
  )
}

function ProjectTaskRow({
  task,
  projects,
  onView,
  onOpenDialog
}: {
  task: Task
  projects: Project[]
  onView: () => void
  onOpenDialog: () => void
}) {
  const t = useT()
  const locale = useLocale()
  const datePattern = useDatePattern()
  const { toggle, remove, duplicate, update, moveToDay, setStatus } = useTasksStore()
  const dropdownActions = useRef<Menu.Root.Actions>(null)
  const contextActions = useRef<Menu.Root.Actions>(null)
  const done = task.status === 'completed'
  const todo = task.status === 'todo'

  const actions = {
    t,
    task,
    // "To do" has no meaningful day; quick moves count from today.
    day: todo ? todayIso() : task.scheduledDate,
    projects,
    onView,
    onOpenDialog,
    onDuplicate: (target?: string) =>
      void duplicate(task.id, target)
        .then(() => {
          if (target)
            toast.success(
              t('tasks.duplicatedTo', { day: formatShortDate(target, locale, datePattern) })
            )
        })
        .catch(errorToast(t)),
    onDelete: () =>
      void remove(task.id)
        .then(() => toast.success(t('tasks.deleted')))
        .catch(errorToast(t)),
    onMove: (day: string) =>
      void moveToDay(task.id, day)
        .then(() =>
          toast.success(t('tasks.movedTo', { day: formatShortDate(day, locale, datePattern) }))
        )
        .catch(errorToast(t)),
    onSetPriority: (priority: Task['priority']) =>
      void update({ id: task.id, patch: { priority } }).catch(errorToast(t)),
    onSetMood: (mood: Task['mood']) =>
      void update({ id: task.id, patch: { mood } }).catch(errorToast(t)),
    onSetProject: (projectId: string | null) =>
      void update({ id: task.id, patch: { projectId } }).catch(errorToast(t)),
    onSetStatus: (status: TaskStatus) =>
      void setStatus(task.id, status)
        .then(() =>
          toast.success(
            status === 'todo'
              ? t('tasks.movedToTodo')
              : todo && status === 'pending'
                ? t('tasks.movedToDoing')
                : t('tasks.statusChanged', { status: t(TASK_STATUS_KEYS[status]) })
          )
        )
        .catch(errorToast(t))
  }

  return (
    <ContextMenu actionsRef={contextActions}>
      <ContextMenuTrigger
        render={<li />}
        className={cn(
          'group bg-card hover:bg-accent/40 relative flex items-center gap-3 rounded-lg border px-3 py-2 transition-colors',
          // Completed: muted text and one line struck through the whole row, from after the
          // checkbox to before the actions button.
          done &&
            'bg-muted/40 text-muted-foreground after:bg-muted-foreground/60 after:pointer-events-none after:absolute after:top-1/2 after:right-10 after:left-10 after:h-px'
        )}
      >
        <Checkbox
          checked={done}
          onCheckedChange={() => void toggle(task.id).catch(errorToast(t))}
          aria-label={done ? t('tasks.markPending') : t('tasks.markCompleted')}
        />
        <button
          type="button"
          onDoubleClick={onOpenDialog}
          title={task.title}
          className={cn(
            'min-w-0 flex-1 cursor-default truncate text-left text-sm',
            done && 'text-muted-foreground'
          )}
        >
          {task.title}
        </button>
        {task.mood && <MoodMark t={t} mood={task.mood} />}
        {task.priority && (
          <span className={cn('flex items-center gap-1 text-xs', PRIORITY_STYLES[task.priority])}>
            <FlagIcon className="size-3" />
            {t(PRIORITY_KEYS[task.priority])}
          </span>
        )}
        {!todo && (
          <span className="text-muted-foreground text-xs">
            {formatShortDate(task.scheduledDate, locale, datePattern)}
          </span>
        )}
        <DropdownMenu actionsRef={dropdownActions}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('tasks.actions')}
                className="text-muted-foreground hover:text-foreground -mr-1"
              />
            }
          >
            <EllipsisIcon className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <TaskActionItems
              kind="dropdown"
              closeMenu={() => dropdownActions.current?.close()}
              {...actions}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <TaskActionItems
          kind="context"
          closeMenu={() => contextActions.current?.close()}
          {...actions}
        />
      </ContextMenuContent>
    </ContextMenu>
  )
}
