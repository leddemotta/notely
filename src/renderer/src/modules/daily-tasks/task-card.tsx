import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ClipboardCopyIcon,
  EllipsisIcon,
  EyeIcon,
  FileTextIcon,
  FlagIcon,
  ImageIcon,
  PencilIcon
} from 'lucide-react'
import type { Menu } from '@base-ui/react/menu'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskMood } from '@shared/schemas/tasks'
import { Button } from '@/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { TagList } from '@/components/shared/tags'
import type { Translate } from '@/i18n'
import { readableTextColor } from '@/lib/color'
import { copyText } from '@/lib/copy-text'
import { isQuickTask } from '@/lib/quick-timer'
import { PRIORITY_KEYS, PRIORITY_STYLES } from '@/lib/task-priority'
import { MOOD_EMOJI, MOOD_KEYS } from '@/lib/task-mood'
import { cn } from '@/lib/utils'
import { isCardSurfaceEvent } from './board-events'
import { QuickTimer } from './quick-timer'
import { TaskActionItems, type TaskActionsProps } from './task-actions-menu'

/** A single click opens the task; wait this long so a double-click can rename it instead. */
const CLICK_DELAY_MS = 220

/** The project's logo, or a square in its colour with its initial. */
export function ProjectMark({
  project,
  className
}: {
  project?: Project
  className?: string
}): React.JSX.Element {
  if (project?.logoUrl) {
    return (
      <img
        data-slot="project-mark"
        src={project.logoUrl}
        alt=""
        className={cn('size-7 shrink-0 rounded-md border object-cover', className)}
      />
    )
  }
  const color = project?.color ?? null
  return (
    <span
      data-slot="project-mark"
      aria-hidden="true"
      className={cn(
        'font-heading flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-bold',
        !color && 'bg-muted-foreground/60 text-background',
        className
      )}
      style={color ? { backgroundColor: color, color: readableTextColor(color) } : undefined}
    >
      {(project?.name ?? '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

export interface TaskCardProps extends Omit<TaskActionsProps, 'statusLayout'> {
  project?: Project
  editingTitle: boolean
  /** Drag is off while renaming and, for reordering only, under a derived sort. */
  dragDisabled: boolean
  onStartEdit: () => void
  onCommitEdit: (value: string) => void
  onCancelEdit: () => void
  /** Controls of a quick task's timer. */
  onTimer?: (action: 'pause' | 'resume' | 'add-minute') => void
}

/** A task on the Daily Tasks board: drag it between columns, click to view, ⋯ for the rest. */
type MenuActions = Menu.Root.Actions

export function TaskCard({
  project,
  editingTitle,
  dragDisabled,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onTimer,
  ...actions
}: TaskCardProps): React.JSX.Element {
  const { t, task, onView, onOpenDialog } = actions
  const done = task.status === 'completed'
  const quick = isQuickTask(task)
  const [draft, setDraft] = useState(task.title)
  const clickTimer = useRef<number | null>(null)
  const dropdownActions = useRef<MenuActions>(null)
  const contextActions = useRef<MenuActions>(null)
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
    disabled: editingTitle || dragDisabled
  })
  const style: React.CSSProperties = { transform: CSS.Translate.toString(transform), transition }

  useEffect(
    () => () => {
      if (clickTimer.current !== null) window.clearTimeout(clickTimer.current)
    },
    []
  )

  const commit = () => {
    onCommitEdit(draft)
    setDraft(draft.trim().length > 0 ? draft.trim() : task.title)
  }
  const cancel = () => {
    setDraft(task.title)
    onCancelEdit()
  }
  const startEdit = () => {
    if (clickTimer.current !== null) window.clearTimeout(clickTimer.current)
    clickTimer.current = null
    setDraft(task.title)
    onStartEdit()
  }
  const onCardClick = (event: React.MouseEvent) => {
    if (editingTitle || event.detail > 1 || !isCardSurfaceEvent(event)) return
    if (clickTimer.current !== null) window.clearTimeout(clickTimer.current)
    clickTimer.current = window.setTimeout(() => {
      clickTimer.current = null
      onView()
    }, CLICK_DELAY_MS)
  }
  return (
    <ContextMenu actionsRef={contextActions}>
      <ContextMenuTrigger
        data-slot="task-card"
        data-status={task.status}
        // Pointer drag only: the sortable's keyboard attributes would make the card a button
        // around other buttons. Keyboard users change the status from the ⋯ menu.
        render={<li ref={setNodeRef} style={style} />}
        {...listeners}
        onClick={onCardClick}
        className={cn(
          'group bg-card hover:border-ring/70 relative flex items-start gap-2.5 rounded-lg border p-2.5 text-sm shadow-xs transition-colors',
          !dragDisabled && !editingTitle && 'cursor-grab active:cursor-grabbing',
          task.status === 'pending' && 'border-primary/25',
          done && 'opacity-55 hover:opacity-80',
          isDragging && 'opacity-40'
        )}
      >
        <CardMark t={t} project={project} mood={task.mood} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {editingTitle ? (
            <input
              autoFocus
              onFocus={(event) => event.target.select()}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => commit()}
              onKeyDown={(event) => {
                event.stopPropagation()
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
              className="bg-background ring-ring/40 w-full rounded-md px-1.5 py-0.5 text-sm font-semibold ring-1 outline-none select-text"
            />
          ) : (
            <span
              className={cn(
                'line-clamp-3 leading-snug font-semibold break-words',
                done && 'decoration-foreground line-through decoration-[1.5px]'
              )}
              onDoubleClick={startEdit}
              title={task.title}
            >
              {task.title}
            </span>
          )}
          {task.description && !editingTitle && (
            <p className="text-muted-foreground line-clamp-2 text-xs break-words">
              {task.description}
            </p>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            {quick && onTimer && (
              <QuickTimer
                t={t}
                task={task}
                onPause={() => onTimer('pause')}
                onResume={() => onTimer('resume')}
                onAddMinute={() => onTimer('add-minute')}
              />
            )}
            {project && (
              <Link
                to={`/projects/${project.id}`}
                data-slot="task-project-link"
                className="text-muted-foreground hover:text-foreground max-w-36 truncate underline-offset-2 hover:underline"
                title={t('tasks.openProject', { name: project.name })}
              >
                {project.name}
              </Link>
            )}
            {task.priority && (
              <span className={cn('flex items-center gap-1', PRIORITY_STYLES[task.priority])}>
                <FlagIcon className="size-3" />
                {t(PRIORITY_KEYS[task.priority])}
              </span>
            )}
            {task.attachmentCount > 0 && (
              <span
                className="text-muted-foreground flex items-center gap-0.5"
                title={t('attachments.count', { count: task.attachmentCount })}
              >
                <ImageIcon className="size-3" />
                <span className="tabular-nums">{task.attachmentCount}</span>
              </span>
            )}
            <TagList tagIds={task.tagIds} max={3} />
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
          </div>
        </div>
        {task.coverUrl && <TaskThumbnail url={task.coverUrl} />}
        <div className="-mt-0.5 -mr-1 flex shrink-0 items-center">
          {/* Copy, view and edit float left of ⋯ on hover, so the title keeps the card's width. */}
          <div className="bg-card absolute top-2 right-8 flex items-center gap-0.5 rounded-md opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            {/* Dragging over the title moves the card, so its text is copied from here. */}
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('tasks.copyTitle')}
                    onClick={() => copyText(t, task.title)}
                    className="text-muted-foreground hover:text-foreground"
                  />
                }
              >
                <ClipboardCopyIcon className="size-3.5" />
              </TooltipTrigger>
              <TooltipContent>{t('tasks.copyTitle')}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('tasks.view')}
                    onClick={onView}
                    className="text-muted-foreground hover:text-foreground"
                  />
                }
              >
                <EyeIcon className="size-3.5" />
              </TooltipTrigger>
              <TooltipContent>{t('tasks.view')}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('tasks.editTitle')}
                    onClick={onOpenDialog}
                    className="text-muted-foreground hover:text-foreground"
                  />
                }
              >
                <PencilIcon className="size-3.5" />
              </TooltipTrigger>
              <TooltipContent>{t('tasks.editTitle')}</TooltipContent>
            </Tooltip>
          </div>
          <DropdownMenu actionsRef={dropdownActions}>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('tasks.actions')}
                  className="text-muted-foreground hover:text-foreground opacity-60 group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100"
                />
              }
            >
              <EllipsisIcon className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <TaskActionItems
                kind="dropdown"
                statusLayout="inline"
                closeMenu={() => dropdownActions.current?.close()}
                {...actions}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <TaskActionItems
          kind="context"
          statusLayout="inline"
          closeMenu={() => contextActions.current?.close()}
          {...actions}
        />
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** The project's mark with the task's mood, when it has one, on its bottom-right corner. */
function CardMark({
  t,
  project,
  mood
}: {
  t: Translate
  project?: Project
  mood: TaskMood | null
}): React.JSX.Element {
  if (!mood) return <ProjectMark project={project} />
  return (
    <span className="relative shrink-0">
      <ProjectMark project={project} />
      <MoodMark
        t={t}
        mood={mood}
        className="bg-card absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-full text-[11px] shadow-sm"
      />
    </span>
  )
}

/** The task's mood as its emoji, named for screen readers and on hover. */
export function MoodMark({
  t,
  mood,
  className
}: {
  t: Translate
  mood: TaskMood
  className?: string
}): React.JSX.Element {
  const label = t('mood.withValue', { mood: t(MOOD_KEYS[mood]) })
  return (
    <span
      role="img"
      data-slot="task-mood"
      data-mood={mood}
      aria-label={label}
      title={label}
      className={cn('shrink-0 text-sm leading-none', className)}
    >
      {MOOD_EMOJI[mood]}
    </span>
  )
}

/** Small preview of the task's first image; clicks and drags go to the card. */
function TaskThumbnail({ url }: { url: string }): React.JSX.Element {
  return (
    <img
      data-slot="task-thumbnail"
      src={url}
      alt=""
      loading="lazy"
      draggable={false}
      className="bg-muted size-10 shrink-0 rounded-md border object-cover"
    />
  )
}

/** What follows the pointer while a card is dragged. */
export function TaskCardPreview({
  t,
  task,
  project
}: {
  t: Translate
  task: Task
  project?: Project
}): React.JSX.Element {
  return (
    <div className="bg-card ring-ring/40 flex w-full cursor-grabbing items-start gap-2.5 rounded-lg border p-2.5 text-sm shadow-lg ring-1">
      <CardMark t={t} project={project} mood={task.mood} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-3 leading-snug font-semibold break-words">{task.title}</span>
        <div className="flex items-center gap-2.5 text-xs">
          {project && <span className="text-muted-foreground truncate">{project.name}</span>}
          {task.priority && (
            <span className={cn('flex items-center gap-1', PRIORITY_STYLES[task.priority])}>
              <FlagIcon className="size-3" />
              {t(PRIORITY_KEYS[task.priority])}
            </span>
          )}
        </div>
      </div>
      {task.coverUrl && <TaskThumbnail url={task.coverUrl} />}
    </div>
  )
}
