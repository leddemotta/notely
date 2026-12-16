import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import type { Task, TaskMood, TaskPriority } from '@shared/schemas/tasks'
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
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/shared/date-picker'
import { TagPicker } from '@/components/shared/tags'
import { VoiceRecorder, type VoiceRecorderHandle } from '@/components/shared/voice-recorder'
import { useT } from '@/i18n'
import { appendTranscript } from '@/lib/audio'
import { PRIORITY_KEYS } from '@/lib/task-priority'
import { MOOD_EMOJI, MOOD_OPTIONS, moodLabel } from '@/lib/task-mood'
import { useTasksStore } from '@/stores/tasks-store'
import { TaskAttachments } from './task-attachments'

interface TaskEditDialogProps {
  task: Task | null
  projects: Project[]
  onClose: () => void
}

export function TaskEditDialog({ task, projects, onClose }: TaskEditDialogProps) {
  return (
    <Dialog open={task !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {task && <TaskEditForm key={task.id} task={task} projects={projects} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function TaskEditForm({
  task,
  projects,
  onClose
}: {
  task: Task
  projects: Project[]
  onClose: () => void
}) {
  const t = useT()
  const update = useTasksStore((state) => state.update)
  const setTags = useTasksStore((state) => state.setTags)
  const refreshTask = useTasksStore((state) => state.refreshTask)
  const [tagIds, setTagIds] = useState<string[]>(task.tagIds)
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description ?? '')
  const [projectId, setProjectId] = useState(
    task.projectId ?? projects.find((project) => project.isSystem)?.id ?? 'none'
  )
  const [priority, setPriority] = useState(task.priority ?? 'none')
  const [mood, setMood] = useState<string>(task.mood ?? 'none')
  const [date, setDate] = useState(task.scheduledDate)
  const [saving, setSaving] = useState(false)
  const voiceRef = useRef<VoiceRecorderHandle | null>(null)
  // Mirror of `description` that dictation updates synchronously, so saving right after a
  // recording stops reads the final text without waiting for a render.
  const descriptionRef = useRef(description)
  const changeDescription = (next: string) => {
    descriptionRef.current = next
    setDescription(next)
  }

  const projectItems = useMemo(
    () =>
      projects
        .filter((project) => project.status !== 'archived' || project.id === task.projectId)
        .map((project) => ({ value: project.id, label: project.name })),
    [projects, task.projectId]
  )
  const priorityItems = [
    { value: 'none', label: t('priority.none') },
    ...(Object.keys(PRIORITY_KEYS) as TaskPriority[]).map((value) => ({
      value,
      label: t(PRIORITY_KEYS[value])
    }))
  ]

  const moodItems = MOOD_OPTIONS.map((value) => ({
    value: value ?? 'none',
    label: value ? `${MOOD_EMOJI[value]} ${moodLabel(t, value)}` : moodLabel(t, null)
  }))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (title.trim().length === 0) return
    setSaving(true)
    try {
      // A recording still running is finished first; its text is appended live by the recorder.
      if (voiceRef.current?.isActive()) await voiceRef.current.stop()
      const finalDescription = descriptionRef.current
      const tagsChanged =
        tagIds.length !== task.tagIds.length || tagIds.some((id) => !task.tagIds.includes(id))
      if (tagsChanged) await setTags(task.id, tagIds)
      await update({
        id: task.id,
        patch: {
          title,
          description: finalDescription || null,
          projectId: projectId === 'none' ? null : projectId,
          priority: priority === 'none' ? null : (priority as TaskPriority),
          mood: mood === 'none' ? null : (mood as TaskMood),
          scheduledDate: date
        }
      })
      toast.success(t('tasks.updated'))
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('settings.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t('tasks.editTitle')}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription>{t('tasks.editDescription')}</DialogDescription>
        <FieldGroup className="py-4">
          <Field>
            <FieldLabel htmlFor="task-title">{t('tasks.titleLabel')}</FieldLabel>
            <Input
              id="task-title"
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="task-description">{t('tasks.descriptionLabel')}</FieldLabel>
              <VoiceRecorder
                compact
                recorderRef={voiceRef}
                onAppendTranscript={(text) =>
                  changeDescription(appendTranscript(descriptionRef.current, text))
                }
              />
            </div>
            <Textarea
              id="task-description"
              rows={3}
              className="max-h-[40vh] overflow-y-auto"
              value={description}
              onChange={(event) => changeDescription(event.target.value)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel>{t('tasks.project')}</FieldLabel>
              <Select
                items={projectItems}
                value={projectId}
                onValueChange={(value) => setProjectId(String(value))}
              >
                <SelectTrigger className="w-full" aria-label={t('tasks.project')}>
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
            </Field>
            <Field>
              <FieldLabel>{t('tasks.priority')}</FieldLabel>
              <Select
                items={priorityItems}
                value={priority}
                onValueChange={(value) => setPriority(String(value))}
              >
                <SelectTrigger className="w-full" aria-label={t('tasks.priority')}>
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
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="task-date">{t('tasks.dateLabel')}</FieldLabel>
              <DatePicker
                id="task-date"
                value={date}
                onChange={(next) => next && setDate(next)}
                className="w-full"
              />
            </Field>
            <Field>
              <FieldLabel>{t('mood.label')}</FieldLabel>
              <Select
                items={moodItems}
                value={mood}
                onValueChange={(value) => setMood(String(value))}
              >
                <SelectTrigger className="w-full" aria-label={t('mood.label')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {moodItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <FieldLabel>{t('tags.title')}</FieldLabel>
            <TagPicker value={tagIds} onChange={setTagIds} />
          </Field>
          <Field>
            <FieldLabel>{t('attachments.title')}</FieldLabel>
            <TaskAttachments
              taskId={task.id}
              editable
              onChanged={() => void refreshTask(task.id)}
            />
          </Field>
        </FieldGroup>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={saving || title.trim().length === 0}>
          {t('tasks.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
