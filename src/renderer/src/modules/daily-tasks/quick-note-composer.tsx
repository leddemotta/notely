import { useRef, useState } from 'react'
import { CheckIcon, FolderIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Project } from '@shared/schemas/projects'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { VoiceRecorder } from '@/components/shared/voice-recorder'
import { useT, type Translate } from '@/i18n'
import { appendTranscript } from '@/lib/audio'
import { cn } from '@/lib/utils'
import { useQuickNotesStore } from '@/stores/quick-notes-store'

interface QuickNoteComposerProps {
  projects: Project[]
  /** Fill the available height (floating window) instead of a compact card (drawer). */
  fill?: boolean
  autoFocus?: boolean
  /** Called after a note was saved. */
  onCreated?: () => void
  className?: string
}

/** Text box, project picker, microphone and Add button for capturing a quick note. */
export function QuickNoteComposer({
  projects,
  fill = false,
  autoFocus = false,
  onCreated,
  className
}: QuickNoteComposerProps): React.JSX.Element {
  const t = useT()
  const create = useQuickNotesStore((state) => state.create)
  const [draft, setDraft] = useState('')
  const [projectId, setProjectId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const selectedProject = projects.find((project) => project.id === projectId) ?? null

  const handleCreate = async () => {
    const content = draft.trim()
    if (content.length === 0 || creating) return
    setCreating(true)
    setDraft('')
    try {
      await create({ content, projectId })
      composerRef.current?.focus()
      onCreated?.()
    } catch (err) {
      setDraft(content)
      toast.error(err instanceof Error ? err.message : t('settings.saveFailed'))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div
      data-slot="quick-note-composer"
      className={cn(
        'bg-card focus-within:ring-ring/30 flex flex-col gap-2 rounded-xl border p-2.5 shadow-2xs transition-shadow focus-within:ring-2',
        fill && 'min-h-0 flex-1',
        className
      )}
    >
      <Textarea
        ref={composerRef}
        value={draft}
        autoFocus={autoFocus}
        aria-label={t('quickNotes.placeholder')}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            void handleCreate()
          }
        }}
        placeholder={t('quickNotes.placeholder')}
        className={cn(
          'min-h-14 rounded-lg border-0 bg-transparent px-1 py-1 shadow-none focus-visible:ring-0',
          fill && 'scrollbar-primary field-sizing-fixed min-h-0 flex-1 resize-none'
        )}
      />
      <div className="flex items-center justify-between gap-2 border-t pt-2">
        <ProjectPickerButton
          t={t}
          projects={projects}
          selected={selectedProject}
          onSelect={setProjectId}
        />
        <div className="flex-1" />
        <VoiceRecorder
          compact
          onAppendTranscript={(text) => {
            setDraft((current) => appendTranscript(current, text))
            composerRef.current?.focus()
          }}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={draft.trim().length === 0 || creating}
          onClick={() => void handleCreate()}
        >
          <PlusIcon className="size-3.5" />
          {t('common.add')}
        </Button>
      </div>
    </div>
  )
}

interface ProjectPickerButtonProps {
  t: Translate
  projects: Project[]
  selected: Project | null
  onSelect: (projectId: string | null) => void
}

export function ProjectPickerButton({
  t,
  projects,
  selected,
  onSelect
}: ProjectPickerButtonProps): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground h-7 max-w-44 gap-1.5 px-2 text-xs font-normal"
            title={t('quickNotes.assignProject')}
          />
        }
      >
        {selected ? (
          selected.logoUrl ? (
            <img
              src={selected.logoUrl}
              alt=""
              className="size-3.5 shrink-0 rounded-sm border object-cover"
            />
          ) : (
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: selected.color ?? 'var(--primary)' }}
            />
          )
        ) : (
          <FolderIcon className="size-3.5 shrink-0" />
        )}
        <span className="truncate">{selected ? selected.name : t('quickNotes.noProject')}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuItem onClick={() => onSelect(null)}>
          <FolderIcon className="size-3.5" />
          <span className="flex-1 truncate">{t('quickNotes.noProject')}</span>
          {selected === null && <CheckIcon className="size-3.5" />}
        </DropdownMenuItem>
        {projects.length > 0 && <DropdownMenuSeparator />}
        {projects.map((project) => (
          <DropdownMenuItem key={project.id} onClick={() => onSelect(project.id)}>
            {project.logoUrl ? (
              <img
                src={project.logoUrl}
                alt=""
                className="size-3.5 shrink-0 rounded-sm border object-cover"
              />
            ) : (
              <span className="flex size-3.5 shrink-0 items-center justify-center">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: project.color ?? 'var(--primary)' }}
                />
              </span>
            )}
            <span className="flex-1 truncate">{project.name}</span>
            {selected?.id === project.id && <CheckIcon className="size-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
