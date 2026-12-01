import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { FileTextIcon } from 'lucide-react'
import { toast } from 'sonner'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Spinner } from '@/components/ui/spinner'
import { EmptyState } from '@/components/shared/empty-state'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { useNotesStore, useSelectedNote } from '@/stores/notes-store'
import { useProjectsStore } from '@/stores/projects-store'
import { DeletedNotesDialog } from './deleted-notes-dialog'
import { NoteEditor } from './note-editor'
import { NoteHistoryDialog } from './note-history-dialog'
import { NoteTree } from './note-tree'
import { NewFromTemplateDialog, SaveTemplateDialog } from './template-dialogs'

interface NotesWorkspaceProps {
  projectId: string
}

export function NotesWorkspace({ projectId }: NotesWorkspaceProps) {
  const t = useT()
  const { loading, error, loadProject, refresh, markExternalChange, createNote, select } =
    useNotesStore()
  const loadedProjectId = useNotesStore((state) => state.projectId)
  const selectedNote = useSelectedNote()
  const [historyNoteId, setHistoryNoteId] = useState<string | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templateSource, setTemplateSource] = useState<{ name: string; content: string } | null>(
    null
  )
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedNote = searchParams.get('note')

  useEffect(() => {
    if (!requestedNote || loadedProjectId !== projectId) return
    select(requestedNote)
    setSearchParams({}, { replace: true })
  }, [requestedNote, loadedProjectId, projectId, select, setSearchParams])

  useEffect(() => {
    void loadProject(projectId)
  }, [projectId, loadProject])

  useEffect(() => {
    const unsubscribe = notely.notes.onExternalChange((event) => {
      if (event.projectId === projectId) markExternalChange(event.noteId, event.kind)
    })
    return unsubscribe
  }, [projectId, markExternalChange])

  const importDocuments = async () => {
    try {
      const result = await notely.documents.import({ projectId, folderId: null })
      if (result.cancelled) return
      await refresh()
      void useProjectsStore.getState().refresh(projectId)
      if (result.notes[0]) select(result.notes[0].id)
      if (result.notes.length > 0)
        toast.success(t('notes.imported', { count: result.notes.length }))
      if (result.warnings.length > 0) {
        toast.warning(t('notes.importWarnings', { count: result.warnings.length }), {
          description: result.warnings
            .slice(0, 3)
            .map((warning) => `${warning.file}: ${warning.message}`)
            .join('\n')
        })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    }
  }

  useEffect(() => {
    const open = (event: Event) => setHistoryNoteId((event as CustomEvent<string>).detail)
    const create = () => void createNote(null, t('notes.untitled'))
    const importNow = () => void importDocuments()
    const fromTemplate = () => setTemplateOpen(true)
    const saveTemplate = (event: Event) =>
      setTemplateSource((event as CustomEvent<{ name: string; content: string }>).detail)
    window.addEventListener('notely:open-history', open)
    window.addEventListener('notely:new-note', create)
    window.addEventListener('notely:import', importNow)
    window.addEventListener('notely:template', fromTemplate)
    window.addEventListener('notely:save-template', saveTemplate)
    return () => {
      window.removeEventListener('notely:open-history', open)
      window.removeEventListener('notely:new-note', create)
      window.removeEventListener('notely:import', importNow)
      window.removeEventListener('notely:template', fromTemplate)
      window.removeEventListener('notely:save-template', saveTemplate)
    }
  })

  if (loadedProjectId !== projectId || (loading && useNotesStore.getState().notes.length === 0)) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" size="sm" onClick={() => void refresh()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  }

  return (
    <>
      <div className="bg-background flex min-h-0 flex-1 overflow-hidden rounded-xl border shadow-2xs">
        <ResizablePanelGroup orientation="horizontal" className="h-full">
          <ResizablePanel
            defaultSize="26%"
            minSize="18%"
            maxSize="42%"
            className="bg-muted/30 flex flex-col border-r"
          >
            <NoteTree
              onImport={() => void importDocuments()}
              onOpenTrash={() => setTrashOpen(true)}
              onNewFromTemplate={() => setTemplateOpen(true)}
            />
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel defaultSize="74%" className="bg-background flex min-h-0 flex-col">
            {selectedNote ? (
              <NoteEditor key={selectedNote.id} note={selectedNote} />
            ) : (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  className="w-full max-w-md"
                  icon={FileTextIcon}
                  title={t('notes.emptyTitle')}
                  description={t('notes.selectNote')}
                  action={
                    <Button size="sm" onClick={() => void createNote(null, t('notes.untitled'))}>
                      {t('notes.newNote')}
                    </Button>
                  }
                />
              </div>
            )}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      <NoteHistoryDialog
        noteId={historyNoteId}
        onClose={() => setHistoryNoteId(null)}
        onRestored={() => {
          const id = historyNoteId
          if (id) {
            select(null)
            setTimeout(() => select(id), 0)
          }
        }}
      />
      <DeletedNotesDialog open={trashOpen} onClose={() => setTrashOpen(false)} />
      <NewFromTemplateDialog
        open={templateOpen}
        projectId={projectId}
        folderId={null}
        onClose={() => setTemplateOpen(false)}
        onCreated={(note) => {
          void refresh().then(() => select(note.id))
          void useProjectsStore.getState().refresh(projectId)
        }}
      />
      <SaveTemplateDialog source={templateSource} onClose={() => setTemplateSource(null)} />
    </>
  )
}
