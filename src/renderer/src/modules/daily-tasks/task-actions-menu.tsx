import {
  CalendarDaysIcon,
  CalendarPlusIcon,
  ClipboardCopyIcon,
  CopyIcon,
  EyeIcon,
  FlagIcon,
  FolderIcon,
  ListTodoIcon,
  PencilIcon,
  SmileIcon,
  TimerIcon,
  TimerOffIcon,
  Trash2Icon
} from 'lucide-react'
import type { Project } from '@shared/schemas/projects'
import {
  QUICK_TASK_MINUTES,
  type QuickMinutes,
  type Task,
  type TaskMood,
  type TaskPriority,
  type TaskStatus
} from '@shared/schemas/tasks'
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { DatePanel } from '@/components/shared/date-picker'
import type { Translate } from '@/i18n'
import { copyText } from '@/lib/copy-text'
import { shiftDay, todayIso } from '@/lib/format'
import { PRIORITY_OPTIONS, PRIORITY_STYLES, priorityLabel } from '@/lib/task-priority'
import { MOOD_EMOJI, MOOD_HINT_KEYS, MOOD_OPTIONS, moodLabel } from '@/lib/task-mood'
import {
  BOARD_STATUS_DOTS,
  BOARD_STATUS_ORDER,
  TASK_STATUS_KEYS,
  TASK_STATUS_OPTIONS
} from '@/lib/task-status'
import { useUiStore } from '@/stores/ui-store'
import { cn } from '@/lib/utils'

/** The menu primitives the actions are rendered with: the right-click menu or the ⋯ dropdown. */
const PARTS = {
  context: {
    Group: ContextMenuGroup,
    Label: ContextMenuLabel,
    Item: ContextMenuItem,
    RadioGroup: ContextMenuRadioGroup,
    RadioItem: ContextMenuRadioItem,
    Separator: ContextMenuSeparator,
    Sub: ContextMenuSub,
    SubContent: ContextMenuSubContent,
    SubTrigger: ContextMenuSubTrigger
  },
  dropdown: {
    Group: DropdownMenuGroup,
    Label: DropdownMenuLabel,
    Item: DropdownMenuItem,
    RadioGroup: DropdownMenuRadioGroup,
    RadioItem: DropdownMenuRadioItem,
    Separator: DropdownMenuSeparator,
    Sub: DropdownMenuSub,
    SubContent: DropdownMenuSubContent,
    SubTrigger: DropdownMenuSubTrigger
  }
} as const

export interface TaskActionsProps {
  t: Translate
  task: Task
  day: string
  projects: Project[]
  /** Read-only view of the whole task (long titles and descriptions). */
  onView: () => void
  onOpenDialog: () => void
  /** Copy the task; `day` puts the copy on that day instead of right after the source. */
  onDuplicate: (day?: string) => void
  onDelete: () => void
  onMove: (day: string) => void
  onSetPriority: (priority: TaskPriority | null) => void
  /** Excited moves the task to the top of its column; boring and blocked move it down. */
  onSetMood: (mood: TaskMood | null) => void
  onSetProject: (projectId: string | null) => void
  onSetStatus: (status: TaskStatus) => void
  /** Quick task timer: start it with some minutes, or `null` to remove it. Hidden when absent. */
  onQuickTimer?: (minutes: QuickMinutes | null) => void
  /**
   * `inline` lists the statuses in board order right in the menu (the Daily Tasks board);
   * `submenu` (default) keeps them under a Status submenu.
   */
  statusLayout?: 'submenu' | 'inline'
}

/** Task actions shared by the row's right-click menu and its ⋯ button (one list, two menus). */
export function TaskActionItems({
  kind,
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
  onSetMood,
  onSetProject,
  onSetStatus,
  onQuickTimer,
  statusLayout = 'submenu',
  closeMenu
}: TaskActionsProps & {
  kind: keyof typeof PARTS
  /** Closes the menu these items are in (after picking a date in the calendar). */
  closeMenu?: () => void
}): React.JSX.Element {
  const M = PARTS[kind]
  const statusItem = (option: TaskStatus, dot?: string) => (
    <M.RadioItem
      key={option}
      value={option}
      closeOnClick
      // "To do" only shows inside a project, so a task without one cannot go there.
      disabled={option === 'todo' && !task.projectId}
      title={option === 'todo' && !task.projectId ? t('tasks.todoNeedsProject') : undefined}
    >
      {dot && <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', dot)} />}
      {t(TASK_STATUS_KEYS[option])}
    </M.RadioItem>
  )
  const changeStatus = (value: unknown) => {
    if (value !== task.status) onSetStatus(value as TaskStatus)
  }
  return (
    <>
      <M.Item onClick={onView}>
        <EyeIcon />
        {t('tasks.view')}
      </M.Item>
      <M.Item onClick={onOpenDialog}>
        <PencilIcon />
        {t('common.edit')}
      </M.Item>
      <M.Item onClick={() => copyText(t, task.title)}>
        <ClipboardCopyIcon />
        {t('tasks.copyTitle')}
      </M.Item>
      {statusLayout === 'inline' ? (
        <>
          <M.Separator />
          <M.Group>
            <M.Label>{t('tasks.status')}</M.Label>
            <M.RadioGroup value={task.status} onValueChange={changeStatus}>
              {BOARD_STATUS_ORDER.map((option) => statusItem(option, BOARD_STATUS_DOTS[option]))}
            </M.RadioGroup>
          </M.Group>
          <M.Separator />
        </>
      ) : (
        <M.Sub>
          <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
            <ListTodoIcon />
            {t('tasks.status')}
          </M.SubTrigger>
          <M.SubContent className="w-48">
            <M.RadioGroup value={task.status} onValueChange={changeStatus}>
              {TASK_STATUS_OPTIONS.map((option) => statusItem(option))}
            </M.RadioGroup>
          </M.SubContent>
        </M.Sub>
      )}
      <M.Sub>
        <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
          <FlagIcon />
          {t('tasks.priority')}
        </M.SubTrigger>
        <M.SubContent className="w-40">
          <M.RadioGroup
            value={task.priority ?? 'none'}
            onValueChange={(value) =>
              onSetPriority(value === 'none' ? null : (value as TaskPriority))
            }
          >
            {PRIORITY_OPTIONS.map((option) => (
              <M.RadioItem key={option ?? 'none'} value={option ?? 'none'} closeOnClick>
                <span className={cn(option && PRIORITY_STYLES[option])}>
                  {priorityLabel(t, option)}
                </span>
              </M.RadioItem>
            ))}
          </M.RadioGroup>
        </M.SubContent>
      </M.Sub>
      <M.Sub>
        <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
          <SmileIcon />
          {t('mood.label')}
        </M.SubTrigger>
        <M.SubContent className="w-64">
          <M.RadioGroup
            value={task.mood ?? 'none'}
            onValueChange={(value) => onSetMood(value === 'none' ? null : (value as TaskMood))}
          >
            {MOOD_OPTIONS.map((option) => (
              <M.RadioItem key={option ?? 'none'} value={option ?? 'none'} closeOnClick>
                <MoodOption t={t} mood={option} />
              </M.RadioItem>
            ))}
          </M.RadioGroup>
        </M.SubContent>
      </M.Sub>
      {onQuickTimer && task.status !== 'completed' && (
        <M.Sub>
          <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
            <TimerIcon />
            {t('tasks.quickTask')}
          </M.SubTrigger>
          <M.SubContent className="w-48">
            {QUICK_TASK_MINUTES.map((minutes) => (
              <M.Item key={minutes} onClick={() => onQuickTimer(minutes)}>
                <TimerIcon className="text-red-600 dark:text-red-400" />
                {t('tasks.quickStart', { minutes })}
              </M.Item>
            ))}
            {task.quickMinutes !== null && (
              <>
                <M.Separator />
                <M.Item onClick={() => onQuickTimer(null)}>
                  <TimerOffIcon />
                  {t('tasks.quickRemove')}
                </M.Item>
              </>
            )}
          </M.SubContent>
        </M.Sub>
      )}
      <M.Sub>
        <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
          <FolderIcon />
          {t('tasks.project')}
        </M.SubTrigger>
        <M.SubContent className="w-48">
          <M.RadioGroup
            value={task.projectId ?? ''}
            onValueChange={(value) => onSetProject(String(value))}
          >
            {projects.map((project) => (
              <M.RadioItem key={project.id} value={project.id} closeOnClick>
                <span className="truncate">{project.name}</span>
              </M.RadioItem>
            ))}
          </M.RadioGroup>
        </M.SubContent>
      </M.Sub>
      <M.Sub>
        <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
          <CalendarDaysIcon />
          {t('tasks.moveTo')}
        </M.SubTrigger>
        <M.SubContent className="w-56">
          <M.Item onClick={() => onMove(todayIso())} disabled={task.scheduledDate === todayIso()}>
            {t('tasks.today')}
          </M.Item>
          <M.Item onClick={() => onMove(shiftDay(day, -1))}>{t('tasks.yesterday')}</M.Item>
          <M.Item onClick={() => onMove(shiftDay(day, 1))}>{t('tasks.tomorrow')}</M.Item>
          <M.Item onClick={() => onMove(shiftDay(day, 7))}>{t('tasks.nextWeek')}</M.Item>
          <M.Separator />
          <M.Sub>
            <M.SubTrigger>{t('tasks.pickDate')}</M.SubTrigger>
            <M.SubContent className="w-auto overflow-hidden p-0">
              <DatePanel
                value={task.scheduledDate}
                label={t('tasks.pickDate')}
                onPick={(iso) => {
                  closeMenu?.()
                  if (iso && iso !== task.scheduledDate) onMove(iso)
                }}
              />
            </M.SubContent>
          </M.Sub>
        </M.SubContent>
      </M.Sub>
      <M.Sub>
        <M.SubTrigger className="[&_svg]:text-muted-foreground gap-2 [&_svg]:size-4">
          <CopyIcon />
          {t('common.duplicate')}
        </M.SubTrigger>
        <M.SubContent className="w-48">
          <M.Item onClick={() => onDuplicate()}>{t('tasks.duplicateSameDay')}</M.Item>
          <M.Separator />
          <M.Item
            onClick={() => onDuplicate(todayIso())}
            disabled={task.scheduledDate === todayIso()}
          >
            {t('tasks.today')}
          </M.Item>
          <M.Item onClick={() => onDuplicate(shiftDay(day, -1))}>{t('tasks.yesterday')}</M.Item>
          <M.Item onClick={() => onDuplicate(shiftDay(day, 1))}>{t('tasks.tomorrow')}</M.Item>
          <M.Item onClick={() => onDuplicate(shiftDay(day, 7))}>{t('tasks.nextWeek')}</M.Item>
        </M.SubContent>
      </M.Sub>
      <M.Item onClick={() => useUiStore.getState().setCalendarTask(task)}>
        <CalendarPlusIcon />
        {t('tasks.addToGoogleCalendar')}
      </M.Item>
      <M.Separator />
      <M.Item variant="destructive" onClick={onDelete}>
        <Trash2Icon />
        {t('common.delete')}
      </M.Item>
    </>
  )
}

/** A mood in a menu: its emoji, its name and what it does to the task's place. */
export function MoodOption({
  t,
  mood
}: {
  t: Translate
  mood: TaskMood | null
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 flex-1 items-start gap-2">
      <span aria-hidden className="w-4 shrink-0 text-center text-sm leading-5">
        {mood ? MOOD_EMOJI[mood] : '–'}
      </span>
      <span className="flex min-w-0 flex-col">
        <span>{moodLabel(t, mood)}</span>
        {mood && <span className="text-muted-foreground text-xs">{t(MOOD_HINT_KEYS[mood])}</span>}
      </span>
    </span>
  )
}
