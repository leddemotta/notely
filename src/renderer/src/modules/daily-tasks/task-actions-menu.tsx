import { useState } from 'react'
import {
  CalendarDaysIcon,
  CopyIcon,
  FlagIcon,
  FolderIcon,
  PencilIcon,
  Trash2Icon
} from 'lucide-react'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskPriority } from '@shared/schemas/tasks'
import { Button } from '@/components/ui/button'
import {
  ContextMenuItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from '@/components/ui/context-menu'
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import type { Translate } from '@/i18n'
import { shiftDay, todayIso } from '@/lib/format'
import { PRIORITY_OPTIONS, PRIORITY_STYLES, priorityLabel } from '@/lib/task-priority'
import { cn } from '@/lib/utils'

/** The menu primitives the actions are rendered with: the right-click menu or the ⋯ dropdown. */
const PARTS = {
  context: {
    Item: ContextMenuItem,
    RadioGroup: ContextMenuRadioGroup,
    RadioItem: ContextMenuRadioItem,
    Separator: ContextMenuSeparator,
    Sub: ContextMenuSub,
    SubContent: ContextMenuSubContent,
    SubTrigger: ContextMenuSubTrigger
  },
  dropdown: {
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
  onOpenDialog: () => void
  onDuplicate: () => void
  onDelete: () => void
  onMove: (day: string) => void
  onSetPriority: (priority: TaskPriority | null) => void
  onSetProject: (projectId: string | null) => void
}

/** Task actions shared by the row's right-click menu and its ⋯ button (one list, two menus). */
export function TaskActionItems({
  kind,
  t,
  task,
  day,
  projects,
  onOpenDialog,
  onDuplicate,
  onDelete,
  onMove,
  onSetPriority,
  onSetProject
}: TaskActionsProps & { kind: keyof typeof PARTS }): React.JSX.Element {
  const M = PARTS[kind]
  const [customDate, setCustomDate] = useState(day)
  return (
    <>
      <M.Item onClick={onOpenDialog}>
        <PencilIcon />
        {t('common.edit')}
      </M.Item>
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
          <FolderIcon />
          {t('tasks.project')}
        </M.SubTrigger>
        <M.SubContent className="w-48">
          <M.RadioGroup
            value={task.projectId ?? 'none'}
            onValueChange={(value) => onSetProject(value === 'none' ? null : String(value))}
          >
            <M.RadioItem value="none" closeOnClick>
              {t('tasks.noProject')}
            </M.RadioItem>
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
          <M.Item onClick={() => onMove(shiftDay(day, 1))}>{t('tasks.tomorrow')}</M.Item>
          <M.Item onClick={() => onMove(shiftDay(day, 7))}>{t('tasks.nextWeek')}</M.Item>
          <M.Separator />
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
        </M.SubContent>
      </M.Sub>
      <M.Item onClick={onDuplicate}>
        <CopyIcon />
        {t('common.duplicate')}
      </M.Item>
      <M.Separator />
      <M.Item variant="destructive" onClick={onDelete}>
        <Trash2Icon />
        {t('common.delete')}
      </M.Item>
    </>
  )
}
