import { CalendarDaysIcon, FlagIcon, FolderIcon, ListTodoIcon, PencilIcon } from 'lucide-react'
import { Link } from 'react-router'
import type { Project } from '@shared/schemas/projects'
import type { Task } from '@shared/schemas/tasks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { TagList } from '@/components/shared/tags'
import { useLocale, useT } from '@/i18n'
import { formatLongDay, formatRelativeDate } from '@/lib/format'
import { PRIORITY_KEYS, PRIORITY_STYLES } from '@/lib/task-priority'
import { TASK_STATUS_KEYS } from '@/lib/task-status'
import { TaskAttachments } from './task-attachments'
import { cn } from '@/lib/utils'

interface TaskViewDialogProps {
  task: Task | null
  projects: Project[]
  onClose: () => void
  /** Switches to the edit dialog for the same task. */
  onEdit: (task: Task) => void
}

/** Read-only view of a task, for long titles and descriptions that do not fit in a row. */
export function TaskViewDialog({
  task,
  projects,
  onClose,
  onEdit
}: TaskViewDialogProps): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const project = task ? projects.find((item) => item.id === task.projectId) : undefined
  return (
    <Dialog open={task !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {task && (
          <>
            <DialogHeader>
              <DialogTitle className="wrap-break-word whitespace-pre-wrap">
                {task.title}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {t('tasks.viewDescription')}
              </DialogDescription>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Badge variant="secondary" className="gap-1">
                  <ListTodoIcon className="size-3" />
                  {t(TASK_STATUS_KEYS[task.status])}
                </Badge>
                {task.priority && (
                  <Badge variant="outline" className={cn('gap-1', PRIORITY_STYLES[task.priority])}>
                    <FlagIcon className="size-3" />
                    {t(PRIORITY_KEYS[task.priority])}
                  </Badge>
                )}
                {project && (
                  <Badge
                    variant="outline"
                    className="hover:bg-muted max-w-48 gap-1"
                    render={
                      <Link
                        to={`/projects/${project.id}`}
                        onClick={onClose}
                        title={t('tasks.openProject', { name: project.name })}
                      />
                    }
                  >
                    <FolderIcon className="size-3 shrink-0" />
                    <span className="truncate">{project.name}</span>
                  </Badge>
                )}
                {task.status !== 'todo' && (
                  <Badge variant="outline" className="gap-1">
                    <CalendarDaysIcon className="size-3" />
                    {formatLongDay(task.scheduledDate, locale)}
                  </Badge>
                )}
                <TagList tagIds={task.tagIds} />
              </div>
            </DialogHeader>
            <DialogBody>
              <div>
                {task.description ? (
                  <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap select-text">
                    {task.description}
                  </p>
                ) : (
                  <p className="text-muted-foreground text-sm">{t('tasks.noDescription')}</p>
                )}
              </div>
              {task.attachmentCount > 0 && (
                <TaskAttachments key={task.id} taskId={task.id} className="mt-4" />
              )}
            </DialogBody>
            <DialogFooter className="items-center sm:justify-between">
              <span className="text-muted-foreground text-xs">
                {task.completedAt
                  ? t('tasks.completedOn', {
                      date: formatRelativeDate(new Date(task.completedAt).toISOString(), locale)
                    })
                  : t('tasks.createdOn', {
                      date: formatRelativeDate(new Date(task.createdAt).toISOString(), locale)
                    })}
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  {t('common.close')}
                </Button>
                <Button type="button" onClick={() => onEdit(task)}>
                  <PencilIcon />
                  {t('common.edit')}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
