import { useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { PlusIcon } from 'lucide-react'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskStatus } from '@shared/schemas/tasks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { MessageKey, Translate } from '@/i18n'
import { BOARD_STATUS_DOTS, BOARD_STATUS_ORDER } from '@/lib/task-status'
import { cn } from '@/lib/utils'
import { isCardSurfaceEvent } from './board-events'
import { TaskCardPreview } from './task-card'

/** Pointer drag that starts only from the card itself, never from its buttons or open menus. */
class BoardPointerSensor extends PointerSensor {
  static activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent, currentTarget, target }: React.PointerEvent): boolean =>
        nativeEvent.isPrimary &&
        nativeEvent.button === 0 &&
        isCardSurfaceEvent({ currentTarget, target })
    }
  ]
}

/** Prefer the column under the pointer; fall back to overlap when the pointer is in a gap. */
const boardCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  return hits.length > 0 ? hits : rectIntersection(args)
}

const COLUMN_ID = (status: TaskStatus) => `column:${status}`

const COLUMN_TITLES: Record<TaskStatus, MessageKey> = {
  todo: 'taskStatus.todo',
  pending: 'taskStatus.doing',
  completed: 'tasks.columnDone'
}

const COLUMN_EMPTY: Record<TaskStatus, MessageKey> = {
  todo: 'tasks.columnTodoEmpty',
  pending: 'tasks.columnDoingEmpty',
  completed: 'tasks.columnDoneEmpty'
}

export interface KanbanBoardProps {
  t: Translate
  columns: Record<TaskStatus, Task[]>
  loading: boolean
  projectOf: (task: Task) => Project | undefined
  renderCard: (task: Task) => React.ReactNode
  /** A card was dropped on another column (`overTaskId` is null over the column itself). */
  onMove: (task: Task, status: TaskStatus) => void
  /** A card was dropped on another card of its own column. */
  onReorder: (task: Task, overTaskId: string) => void
  /** Creates a task straight in "To do"; resolves once it exists. */
  onAddTodo: (title: string) => Promise<void>
  /** Extra controls at the right of a column header (nothing when it returns null). */
  renderColumnActions?: (status: TaskStatus, tasks: Task[]) => React.ReactNode
}

export function KanbanBoard({
  t,
  columns,
  loading,
  projectOf,
  renderCard,
  onMove,
  onReorder,
  onAddTodo,
  renderColumnActions
}: KanbanBoardProps): React.JSX.Element {
  const sensors = useSensors(
    useSensor(BoardPointerSensor, { activationConstraint: { distance: 5 } })
  )
  const [activeId, setActiveId] = useState<string | null>(null)
  const all = BOARD_STATUS_ORDER.flatMap((status) => columns[status])
  const active = activeId ? all.find((task) => task.id === activeId) : undefined

  const onDragStart = ({ active: dragged }: DragStartEvent) => setActiveId(String(dragged.id))
  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    setActiveId(null)
    if (!over) return
    const task = all.find((item) => item.id === dragged.id)
    if (!task) return
    const target = (over.data.current as { status?: TaskStatus } | undefined)?.status
    if (!target) return
    if (target !== task.status) onMove(task, target)
    else if (over.id !== dragged.id && !String(over.id).startsWith('column:')) {
      onReorder(task, String(over.id))
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={boardCollision}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div
        data-tour="board"
        className="scrollbar-primary grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto @3xl:grid-cols-3 @3xl:overflow-hidden"
      >
        {BOARD_STATUS_ORDER.map((status) => (
          <KanbanColumn
            key={status}
            t={t}
            status={status}
            tasks={columns[status]}
            loading={loading}
            renderCard={renderCard}
            onAddTodo={status === 'todo' ? onAddTodo : undefined}
            actions={renderColumnActions?.(status, columns[status])}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? <TaskCardPreview t={t} task={active} project={projectOf(active)} /> : null}
      </DragOverlay>
    </DndContext>
  )
}

function KanbanColumn({
  t,
  status,
  tasks,
  loading,
  renderCard,
  onAddTodo,
  actions
}: {
  t: Translate
  status: TaskStatus
  tasks: Task[]
  loading: boolean
  renderCard: (task: Task) => React.ReactNode
  onAddTodo?: (title: string) => Promise<void>
  actions?: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: COLUMN_ID(status), data: { status } })
  const headingId = `board-column-${status}`
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      data-slot="board-column"
      data-status={status}
      className={cn(
        'flex flex-col gap-2 rounded-xl border p-2.5 transition-shadow @3xl:min-h-0',
        status === 'pending' ? 'bg-primary/5 border-primary/20' : 'bg-muted/40',
        isOver && 'ring-ring/50 ring-2'
      )}
    >
      <div className="flex items-center gap-2 pr-0.5">
        <h2
          id={headingId}
          className={cn(
            'flex flex-1 items-center gap-2 px-1 pt-0.5 text-xs font-semibold tracking-wide uppercase',
            status === 'pending'
              ? 'text-primary dark:text-sky-300'
              : status === 'completed'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-muted-foreground'
          )}
        >
          <span
            aria-hidden="true"
            className={cn('size-2 rounded-full', BOARD_STATUS_DOTS[status])}
          />
          {t(COLUMN_TITLES[status])}
          <Badge data-slot="board-column-count" className="h-4.5 px-1.5 text-[10px] tabular-nums">
            {tasks.length}
          </Badge>
        </h2>
        {actions}
      </div>
      {loading && tasks.length === 0 ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: status === 'pending' ? 3 : 2 }).map((_, index) => (
            <div key={index} className="bg-card flex items-start gap-2.5 rounded-lg border p-2.5">
              <Skeleton className="size-7 rounded-md" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <SortableContext
          items={tasks.map((task) => task.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="scrollbar-primary -mx-1 flex flex-col gap-2 px-1 pb-1 @3xl:min-h-0 @3xl:flex-1 @3xl:overflow-y-auto">
            {tasks.map(renderCard)}
            {tasks.length === 0 && (
              <li className="text-muted-foreground rounded-lg border border-dashed px-3 py-6 text-center text-xs">
                {t(COLUMN_EMPTY[status])}
              </li>
            )}
          </ul>
        </SortableContext>
      )}
      {onAddTodo && <AddTodo t={t} onAdd={onAddTodo} />}
    </section>
  )
}

/** "+ Add" at the foot of the To do column: a one-line field that stays open for several tasks. */
function AddTodo({ t, onAdd }: { t: Translate; onAdd: (title: string) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  if (!open) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:text-foreground justify-start"
        onClick={() => setOpen(true)}
      >
        <PlusIcon />
        {t('tasks.addToTodo')}
      </Button>
    )
  }
  const submit = async () => {
    const title = value.trim()
    if (title.length === 0 || busy) return
    setBusy(true)
    try {
      await onAdd(title)
      setValue('')
    } finally {
      setBusy(false)
      inputRef.current?.focus()
    }
  }
  return (
    <input
      ref={inputRef}
      autoFocus
      value={value}
      disabled={busy}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => value.trim().length === 0 && setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          void submit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          setValue('')
          setOpen(false)
        }
      }}
      placeholder={t('tasks.addToTodoPlaceholder')}
      aria-label={t('tasks.addToTodo')}
      className="bg-card ring-ring/40 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-2"
    />
  )
}
