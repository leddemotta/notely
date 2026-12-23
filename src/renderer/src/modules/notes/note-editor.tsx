/* eslint-disable react-hooks/immutability -- the document text, hash and dirty flag live in refs that are mutated inside callbacks on purpose (never during render). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ClipboardCopyIcon,
  DownloadIcon,
  FileClockIcon,
  FolderOpenIcon,
  LayoutTemplateIcon,
  MaximizeIcon,
  MinimizeIcon,
  MoreHorizontalIcon,
  SaveIcon,
  StarIcon,
  TriangleAlertIcon
} from 'lucide-react'
import { toast } from 'sonner'
import type { $Command } from '@milkdown/kit/utils'
import type { WindowEditAction } from '@shared/ipc/contracts'
import type { EditorMode } from '@shared/schemas/settings'
import type { ExportFormat } from '@shared/schemas/documents'
import type { Note } from '@shared/schemas/notes'
import { editorZoomAction, type EditorZoomAction } from '@shared/utils/editor-zoom'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CrepeEditor, type CrepeEditorHandle } from '@/components/editor/crepe-editor'
import { EditorContextMenu } from '@/components/editor/editor-context-menu'
import { SourceEditor, type SourceEditorHandle } from '@/components/editor/source-editor'
import { EditorToolbar } from '@/components/editor/editor-toolbar'
import { EditorStatusBar } from '@/components/editor/editor-status-bar'
import { InsertVideoDialog } from './insert-video-dialog'
import { VoiceRecorder, type VoiceRecorderHandle } from '@/components/shared/voice-recorder'
import { countWords } from '@/lib/markdown-stats'
import { copyText } from '@/lib/copy-text'
import { changeEditorZoom, useEditorZoom } from '@/hooks/use-editor-zoom'
import { useT } from '@/i18n'
import { notely } from '@/lib/notely-api'
import { matchesCombo } from '@/lib/shortcuts'
import { cn } from '@/lib/utils'
import { useTasksStore } from '@/stores/tasks-store'
import { todayIso } from '@/lib/format'
import { useNotesStore } from '@/stores/notes-store'
import { useSettingsStore } from '@/stores/settings-store'

interface NoteEditorProps {
  note: Note
}

/** Open UI that owns Escape while focus mode is on: dialogs, menus, the slash menu, CodeMirror search. */
const FOCUS_MODE_OVERLAYS = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '.milkdown-slash-menu[data-show="true"]',
  '.notely-source .cm-panels'
].join(', ')

/** Wheel travel (with Ctrl) of one zoom step: a mouse notch, or a short touchpad pinch. */
const WHEEL_ZOOM_DISTANCE = 50

interface LoadedDocument {
  content: string
  hash: string
  /** Increments when the document must be re-mounted in the visual editor. */
  version: number
}

const EXPORT_FORMATS: ExportFormat[] = ['md', 'docx', 'html', 'pdf', 'txt']

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.readAsDataURL(file)
  })
}

export function NoteEditor({ note }: NoteEditorProps) {
  const t = useT()
  const editorSettings = useSettingsStore((state) => state.settings.editor)
  const {
    saveStatus,
    setSaveStatus,
    lastSavedAt,
    externalChanges,
    clearExternalChange,
    toggleNoteFlag
  } = useNotesStore()
  const addTask = useTasksStore((state) => state.create)

  const [doc, setDoc] = useState<LoadedDocument | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mode, setModeState] = useState<EditorMode>(editorSettings.defaultMode)
  const setMode = useCallback((next: EditorMode) => {
    // The visual editor only reads its document at mount, so remount it with the latest text.
    setDoc((current) =>
      current ? { ...current, content: contentRef.current, version: current.version + 1 } : current
    )
    setModeState(next)
  }, [])
  const [focusMode, setFocusMode] = useState(false)
  const [conflict, setConflict] = useState<{ diskContent: string; diskHash: string } | null>(null)
  const [exportFormats, setExportFormats] = useState<ExportFormat[]>(['md', 'txt'])

  const contentRef = useRef('')
  const hashRef = useRef<string | null>(null)
  const dirtyRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savingRef = useRef<Promise<void> | null>(null)
  const crepeRef = useRef<CrepeEditorHandle | null>(null)
  const sourceRef = useRef<SourceEditorHandle | null>(null)
  const voiceRef = useRef<VoiceRecorderHandle | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [sourceValue, setSourceValue] = useState('')
  const [counts, setCounts] = useState({ words: 0, characters: 0 })

  const externalChange = externalChanges[note.id]

  // ---- Loading ----

  const load = useCallback(async () => {
    try {
      const content = await notely.notes.read({ id: note.id })
      setLoadError(null)
      contentRef.current = content.content
      hashRef.current = content.hash
      dirtyRef.current = false
      setSourceValue(content.content)
      setCounts(countWords(content.content))
      setDoc((previous) => ({
        content: content.content,
        hash: content.hash,
        version: (previous?.version ?? 0) + 1
      }))
      setSaveStatus('idle')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t('editor.readFailed'))
    }
  }, [note.id, setSaveStatus, t])

  useEffect(() => {
    // Deferred so the effect itself never sets state synchronously.
    void Promise.resolve().then(load)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [load])

  useEffect(() => {
    void notely.documents
      .status()
      .then((status) => setExportFormats(status.exportFormats))
      .catch(() => undefined)
  }, [])

  // ---- Saving ----

  const save = useCallback(
    async (reason: 'autosave' | 'manual', force = false): Promise<void> => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      // Saving by hand while dictating finishes the recording first so the text is included
      // (the last segments are inserted into the editor before `stop` resolves).
      if (reason === 'manual' && voiceRef.current?.isActive()) {
        await voiceRef.current.stop()
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      if (!dirtyRef.current && reason === 'autosave' && !force) return
      if (savingRef.current) await savingRef.current
      const content = contentRef.current
      const run = (async () => {
        setSaveStatus('saving')
        try {
          const result = await notely.notes.save({
            id: note.id,
            content,
            baseHash: hashRef.current,
            reason,
            force
          })
          if (result.status === 'conflict') {
            setConflict({ diskContent: result.diskContent, diskHash: result.diskHash })
            setSaveStatus('conflict')
            return
          }
          hashRef.current = result.hash
          if (contentRef.current === content) dirtyRef.current = false
          clearExternalChange(note.id)
          setSaveStatus(dirtyRef.current ? 'dirty' : 'saved')
        } catch (error) {
          setSaveStatus('error')
          if (reason === 'manual')
            toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
        }
      })()
      savingRef.current = run
      await run
      savingRef.current = null
    },
    [note.id, setSaveStatus, clearExternalChange, t]
  )

  const scheduleAutosave = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => void save('autosave'), editorSettings.autosaveIntervalMs)
  }, [save, editorSettings.autosaveIntervalMs])

  const onContentChange = useCallback(
    (markdown: string, origin: 'visual' | 'source') => {
      if (markdown === contentRef.current) return
      contentRef.current = markdown
      dirtyRef.current = true
      setCounts(countWords(markdown))
      if (origin === 'visual') setSourceValue(markdown)
      else crepeRef.current?.replace(markdown)
      setSaveStatus('dirty')
      scheduleAutosave()
    },
    [scheduleAutosave, setSaveStatus]
  )

  // Flush pending changes when the note changes or the editor unmounts.
  useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        void notely.notes
          .save({
            id: note.id,
            content: contentRef.current,
            baseHash: hashRef.current,
            reason: 'autosave',
            force: false
          })
          .catch(() => undefined)
      }
    }
  }, [note.id])

  // Keyboard shortcuts scoped to the editor.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (matchesCombo(event, { key: 's', ctrl: true })) {
        event.preventDefault()
        void save('manual', true)
      } else if (
        matchesCombo(event, { key: 'f', ctrl: true }) ||
        matchesCombo(event, { key: 'h', ctrl: true })
      ) {
        if (mode === 'visual') {
          event.preventDefault()
          setMode('split')
          toast.info(t('editor.findInSource'))
          setTimeout(() => sourceRef.current?.openSearch(), 50)
        } else if (mode === 'split' || mode === 'source') {
          if (!document.activeElement?.closest('.notely-source')) {
            event.preventDefault()
            sourceRef.current?.openSearch()
          }
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [mode, save, setMode, t])

  // ---- Zoom ----

  const zoom = useEditorZoom()
  const changeZoom = useCallback(
    (action: EditorZoomAction) =>
      changeEditorZoom(action, () => toast.error(t('settings.saveFailed'))),
    [t]
  )
  // CodeMirror does not notice a font size that changes through CSS variables.
  useEffect(() => sourceRef.current?.remeasure(), [zoom])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const action = editorZoomAction(event)
      if (!action) return
      event.preventDefault()
      changeZoom(action)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [changeZoom])

  /** Ctrl+wheel; React's own wheel listeners are passive and could not stop the scroll. */
  const wheelZoomRef = useCallback(
    (area: HTMLDivElement | null) => {
      if (!area) return
      let travel = 0
      const handler = (event: WheelEvent) => {
        if (!event.ctrlKey) return
        event.preventDefault()
        if (Math.sign(event.deltaY) !== Math.sign(travel)) travel = 0
        travel += event.deltaY
        if (Math.abs(travel) < WHEEL_ZOOM_DISTANCE) return
        changeZoom(travel < 0 ? 'in' : 'out')
        travel = 0
      }
      area.addEventListener('wheel', handler, { passive: false })
      return () => area.removeEventListener('wheel', handler)
    },
    [changeZoom]
  )

  // Focus mode: Escape leaves it. The listener runs in the capture phase because ProseMirror marks
  // Escape as handled and popups stop its propagation; an open overlay keeps Escape for itself.
  useEffect(() => {
    if (!focusMode) return
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector(FOCUS_MODE_OVERLAYS)) return
      event.preventDefault()
      setFocusMode(false)
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [focusMode])

  // ---- Images ----

  const uploadImage = useCallback(
    async (file: File): Promise<string> => {
      try {
        const result = await notely.assets.save({
          projectId: note.projectId,
          noteId: note.id,
          fileName: file.name,
          mimeType: file.type,
          dataBase64: await fileToBase64(file)
        })
        return result.markdownPath
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('editor.imageUploadFailed'))
        throw error
      }
    },
    [note.id, note.projectId, t]
  )

  const resolveImage = useCallback(
    async (src: string): Promise<string> => {
      try {
        return await notely.assets.resolve({ projectId: note.projectId, noteId: note.id, src })
      } catch {
        return src
      }
    },
    [note.id, note.projectId]
  )

  const pickImage = () => fileInputRef.current?.click()

  // ---- Videos ----

  const [videoDialogOpen, setVideoDialogOpen] = useState(false)

  /** Video files dropped or pasted on the editor: copied into assets, or linked in place. */
  const importVideos = useCallback(
    async (files: File[]) =>
      Promise.all(
        files.map(async (file) => {
          const path = notely.assets.pathForFile(file)
          if (!path) {
            toast.error(t('editor.videoFailed'))
            return null
          }
          try {
            const video = await notely.assets.importVideo({
              projectId: note.projectId,
              noteId: note.id,
              path
            })
            if (video.linked) toast.success(t('editor.videoLinked'))
            return { src: video.markdownPath, alt: video.title }
          } catch (error) {
            toast.error(error instanceof Error ? error.message : t('editor.videoFailed'))
            return null
          }
        })
      ),
    [note.id, note.projectId, t]
  )

  const openVideoDialog = useCallback(() => setVideoDialogOpen(true), [])

  // ---- Voice ----

  /** Dictated text goes where the cursor is, in whichever editor is in use. */
  const insertTranscript = useCallback(
    (text: string) => {
      if (mode === 'source') sourceRef.current?.insertText(text)
      else crepeRef.current?.insertText(text)
    },
    [mode]
  )

  const runCommand = useCallback(<T,>(command: $Command<T>, payload?: T) => {
    crepeRef.current?.run(command, payload)
    crepeRef.current?.focus()
  }, [])

  const runEditAction = useCallback((action: WindowEditAction) => {
    crepeRef.current?.focus()
    requestAnimationFrame(() => {
      crepeRef.current?.focus()
      void notely.window.editAction(action)
    })
  }, [])

  const onImagePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const path = await uploadImage(file)
      crepeRef.current?.insertImage(path, file.name.replace(/\.[^.]+$/, ''))
    } catch {
      // toast already shown
    }
  }

  // ---- Tasks ----

  const createTask = useCallback(
    (text: string) => {
      const title = text.trim().split('\n')[0]?.slice(0, 200)
      if (!title) {
        toast.info(t('editor.taskEmpty'))
        return
      }
      void addTask({
        title,
        projectId: note.projectId,
        noteId: note.id,
        scheduledDate: todayIso(),
        status: 'todo'
      })
        .then(() => toast.success(t('editor.taskCreated')))
        .catch((error: unknown) =>
          toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
        )
    },
    [addTask, note.id, note.projectId, t]
  )

  // ---- Export ----

  const exportAs = async (format: ExportFormat) => {
    await save('manual', true)
    try {
      const result = await notely.documents.export({
        noteId: note.id,
        format,
        content: contentRef.current
      })
      if (result.cancelled) return
      if (result.warnings.length > 0)
        toast.warning(t('notes.exportWarnings', { warnings: result.warnings.join('; ') }))
      else toast.success(t('notes.exported', { path: result.outputPath ?? '' }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('editor.saveFailed'))
    }
  }

  const slashLabels = useMemo(
    () => ({
      group: t('editor.slashGroup'),
      createTask: t('editor.createTask'),
      video: t('editor.video'),
      videoBlock: {
        load: (provider: string) => t('editor.videoLoad', { provider }),
        privacy: t('editor.videoPrivacy'),
        openInBrowser: t('editor.videoOpenInBrowser'),
        missing: t('editor.videoMissing')
      },
      content: t('editor.content'),
      codeBlock: t('editor.codeBlock'),
      addRow: t('editor.addRow'),
      addColumn: t('editor.addColumn'),
      bold: t('editor.bold'),
      italic: t('editor.italic'),
      inlineCode: t('editor.inlineCode'),
      link: t('editor.link'),
      clearFormatting: t('editor.clearFormatting'),
      bulletList: t('editor.bulletList'),
      orderedList: t('editor.orderedList'),
      checklist: t('editor.checklist')
    }),
    [t]
  )

  const editorStyle = {
    '--notely-editor-font-size': `${(editorSettings.fontSize * zoom) / 100}px`,
    '--notely-editor-ui-font-size': `${editorSettings.fontSize}px`,
    '--notely-editor-zoom': String(zoom / 100),
    '--notely-editor-line-height': String(editorSettings.lineHeight),
    '--notely-editor-font-family': `'${editorSettings.fontFamily}', var(--font-sans)`
  } as React.CSSProperties

  if (loadError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm">
        <TriangleAlertIcon className="text-destructive size-5" />
        <p className="text-muted-foreground">{loadError}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  }

  if (!doc) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    )
  }

  const visual = (
    <EditorContextMenu
      onCommand={runCommand}
      onEditAction={runEditAction}
      onCreateTask={() => createTask(crepeRef.current?.getSelectionText() ?? '')}
      hasSelection={() => crepeRef.current?.hasSelection() ?? false}
    >
      <CrepeEditor
        key={`${note.id}:${doc.version}`}
        ref={crepeRef}
        defaultValue={doc.content}
        placeholder={t('notes.notePlaceholder')}
        onChange={(markdown) => onContentChange(markdown, 'visual')}
        uploadImage={uploadImage}
        resolveImage={resolveImage}
        onCreateTask={createTask}
        importVideos={importVideos}
        onInsertVideo={openVideoDialog}
        labels={slashLabels}
      />
    </EditorContextMenu>
  )
  const source = (
    <SourceEditor
      ref={sourceRef}
      value={sourceValue}
      onChange={(value) => onContentChange(value, 'source')}
      label={t('editor.source')}
      lineNumbers={editorSettings.showLineNumbers}
      wordWrap={editorSettings.wordWrap}
      spellcheck={editorSettings.spellcheck}
      onSave={() => void save('manual', true)}
    />
  )

  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-1 flex-col',
        // Focus mode covers the whole window (sidebar, title bar and note tree included).
        focusMode && 'notely-focus-mode bg-background fixed inset-0 z-40 h-svh w-svw'
      )}
      style={editorStyle}
      // Inherited by the visual editor's editable area (CodeMirror sets its own attribute).
      spellCheck={editorSettings.spellcheck}
      data-focus-mode={focusMode ? 'true' : undefined}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => void onImagePicked(event)}
      />
      <div
        className={cn(
          'bg-background flex items-center gap-1.5 border-b px-4 py-2',
          // The window title bar is hidden in focus mode, so this header drags the window instead.
          focusMode && 'app-region-drag notely-focus-header select-none'
        )}
      >
        <h2
          className="font-heading min-w-0 flex-1 truncate text-sm font-semibold"
          title={note.filePath}
        >
          {note.title}
        </h2>
        <VoiceRecorder compact recorderRef={voiceRef} onAppendTranscript={insertTranscript} />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={note.isFavorite ? t('notes.unfavorite') : t('notes.favorite')}
                onClick={() => void toggleNoteFlag(note.id, 'isFavorite')}
              />
            }
          >
            <StarIcon
              className={cn('size-4', note.isFavorite && 'fill-amber-400 text-amber-400')}
            />
          </TooltipTrigger>
          <TooltipContent>
            {note.isFavorite ? t('notes.unfavorite') : t('notes.favorite')}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={t('notes.copyMarkdown')}
                onClick={() => copyText(t, contentRef.current, 'notes.markdownCopied')}
              />
            }
          >
            <ClipboardCopyIcon className="size-4" />
          </TooltipTrigger>
          <TooltipContent>{t('notes.copyMarkdown')}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={t('shortcut.save')}
                onClick={() => void save('manual', true)}
              />
            }
          >
            <SaveIcon className="size-4" />
          </TooltipTrigger>
          <TooltipContent>{t('shortcut.save')} · Ctrl+S</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={focusMode ? t('editor.exitFocusMode') : t('editor.focusMode')}
                aria-pressed={focusMode}
                onClick={() => setFocusMode((value) => !value)}
              />
            }
          >
            {focusMode ? <MinimizeIcon className="size-4" /> : <MaximizeIcon className="size-4" />}
          </TooltipTrigger>
          <TooltipContent>
            {focusMode ? `${t('editor.exitFocusMode')} · Esc` : t('editor.focusMode')}
          </TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={t('common.actions')}
              />
            }
          >
            <MoreHorizontalIcon className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem
              onClick={() => copyText(t, contentRef.current, 'notes.markdownCopied')}
            >
              <ClipboardCopyIcon />
              {t('notes.copyMarkdown')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                window.dispatchEvent(new CustomEvent('notely:open-history', { detail: note.id }))
              }
            >
              <FileClockIcon />
              {t('notes.history')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('notely:save-template', {
                    detail: { name: note.title, content: contentRef.current }
                  })
                )
              }
            >
              <LayoutTemplateIcon />
              {t('templates.saveAs')}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void notely.shell.openProjectFolder({ projectId: note.projectId })}
            >
              <FolderOpenIcon />
              {t('notes.openFolder')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('notes.export')}</DropdownMenuLabel>
              {EXPORT_FORMATS.map((format) => (
                <DropdownMenuItem
                  key={format}
                  disabled={!exportFormats.includes(format)}
                  onClick={() => void exportAs(format)}
                >
                  <DownloadIcon />
                  {t('notes.exportAs', { format: format.toUpperCase() })}
                </DropdownMenuItem>
              ))}
              {exportFormats.length <= 2 && (
                <p className="text-muted-foreground px-2 py-1.5 text-xs">
                  {t('notes.pandocMissing')}
                </p>
              )}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {mode !== 'source' && (
        <EditorToolbar
          onCommand={runCommand}
          onInsertImage={pickImage}
          onInsertVideo={openVideoDialog}
        />
      )}
      <InsertVideoDialog
        open={videoDialogOpen}
        projectId={note.projectId}
        noteId={note.id}
        onClose={() => setVideoDialogOpen(false)}
        onInsert={(src, title) => crepeRef.current?.insertVideo(src, title)}
      />

      {externalChange && (
        <div className="text-foreground flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs">
          <TriangleAlertIcon className="size-3.5 shrink-0 text-amber-600" />
          <span className="flex-1">
            {externalChange === 'deleted'
              ? t('editor.externalDeleted')
              : t('editor.externalModified')}
          </span>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              clearExternalChange(note.id)
              void load()
            }}
          >
            {t('editor.reload')}
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              clearExternalChange(note.id)
              dirtyRef.current = true
              void save('manual', true)
            }}
          >
            {t('editor.keepMine')}
          </Button>
        </div>
      )}

      <div ref={wheelZoomRef} className="min-h-0 flex-1">
        {mode === 'visual' && visual}
        {mode === 'source' && source}
        {mode === 'split' && (
          <ResizablePanelGroup orientation="horizontal" className="h-full">
            <ResizablePanel defaultSize="50%" minSize="25%">
              {visual}
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel defaultSize="50%" minSize="25%">
              {source}
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>

      <EditorStatusBar
        mode={mode}
        onModeChange={setMode}
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        words={counts.words}
        characters={counts.characters}
        zoom={zoom}
        onZoom={changeZoom}
      />

      <AlertDialog open={conflict !== null} onOpenChange={(open) => !open && setConflict(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('editor.conflictTitle')}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>{t('editor.conflictDescription')}</AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setConflict(null)
                clearExternalChange(note.id)
                void load()
              }}
            >
              {t('editor.reload')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConflict(null)
                dirtyRef.current = true
                void save('manual', true)
              }}
            >
              {t('editor.keepMine')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
