import { dialog, type BrowserWindow } from 'electron'
import { basename, extname } from 'node:path'
import type { ExportFormat } from '@shared/schemas/documents'
import { NOTE_VIDEO_EXTENSIONS } from '@shared/utils/note-video'
import type { AssetService } from '@main/services/assets/asset-service'
import type { MediaService } from '@main/services/media/media-service'
import type { ConversionService } from '@main/services/conversion/conversion-service'
import { NoteError, type NoteService } from '@main/services/notes/note-service'
import type { ProjectService } from '@main/services/projects/project-service'
import { IpcHandlerError } from '@main/ipc/create-handler'
import type { RegisterFn } from '@main/ipc/types'
import { toSafeName } from '@main/utils/fs-names'

const EXPORT_FILTERS: Record<ExportFormat, { name: string; extensions: string[] }> = {
  md: { name: 'Markdown', extensions: ['md'] },
  txt: { name: 'Plain text', extensions: ['txt'] },
  html: { name: 'HTML', extensions: ['html'] },
  docx: { name: 'Word document', extensions: ['docx'] },
  pdf: { name: 'PDF', extensions: ['pdf'] }
}

export function registerDocumentHandlers(
  register: RegisterFn,
  services: {
    projects: ProjectService
    notes: NoteService
    assets: AssetService
    conversion: ConversionService
    /** Linked media folders: the video dialog opens in the first one. */
    media?: Pick<MediaService, 'listSources'>
    getMainWindow: () => BrowserWindow | null
  }
): void {
  const guard = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    try {
      return await fn()
    } catch (error) {
      if (error instanceof NoteError) throw new IpcHandlerError('NOT_FOUND', error.message)
      throw error
    }
  }

  register('documents:status', () => services.conversion.status())

  register('documents:import', async ({ projectId, folderId }) => {
    if (!services.projects.get(projectId))
      throw new IpcHandlerError('NOT_FOUND', 'Project not found')
    const status = await services.conversion.status()
    const extensions = status.importFormats.flatMap((format) =>
      format === 'md' ? ['md', 'markdown'] : format === 'html' ? ['html', 'htm'] : [format]
    )
    const result = await dialog.showOpenDialog(services.getMainWindow() ?? undefined!, {
      title: 'Import documents',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Documents', extensions }]
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { notes: [], warnings: [], cancelled: true }
    }
    const unsupported = result.filePaths.filter(
      (file) => !extensions.includes(extname(file).slice(1).toLowerCase())
    )
    const supported = result.filePaths.filter((file) => !unsupported.includes(file))
    const imported = await services.conversion.importFiles(projectId, folderId, supported)
    for (const file of unsupported) {
      imported.warnings.push({ file: basename(file), message: 'Unsupported file type' })
    }
    return imported
  })

  register('documents:export', ({ noteId, format, content }) =>
    guard(async () => {
      const note = services.notes.getRow(noteId)
      const status = await services.conversion.status()
      if (!status.exportFormats.includes(format)) {
        throw new IpcHandlerError('VALIDATION_ERROR', 'This format requires Pandoc to be installed')
      }
      const filter = EXPORT_FILTERS[format]
      const result = await dialog.showSaveDialog(services.getMainWindow() ?? undefined!, {
        title: 'Export note',
        defaultPath: `${toSafeName(note.title)}.${filter.extensions[0]}`,
        filters: [filter]
      })
      if (result.canceled || !result.filePath)
        return { cancelled: true, outputPath: null, warnings: [] }
      const warnings = await services.conversion.exportNote(
        noteId,
        format,
        result.filePath,
        content
      )
      return { cancelled: false, outputPath: result.filePath, warnings }
    })
  )

  register('assets:save', (input) => guard(() => services.assets.saveImage(input)))
  register('assets:resolve', ({ projectId, noteId, src }) =>
    guard(() => services.assets.resolve(projectId, noteId, src))
  )

  // The file comes from the system dialog (main picks it), so the renderer never names a path.
  register('assets:pick-video', ({ projectId, noteId }) =>
    guard(async () => {
      const sources = (await services.media?.listSources(projectId)) ?? []
      const start = sources.find((source) => source.kind === 'folder' && source.exists)
      const result = await dialog.showOpenDialog(services.getMainWindow() ?? undefined!, {
        title: 'Insert video',
        defaultPath: start?.path,
        properties: ['openFile'],
        filters: [{ name: 'Videos', extensions: [...NOTE_VIDEO_EXTENSIONS] }]
      })
      const file = result.filePaths[0]
      if (result.canceled || !file) return { cancelled: true as const }
      const video = await services.assets.importVideo({ projectId, noteId, sourcePath: file })
      return { cancelled: false as const, ...video }
    })
  )
  // A video file dropped on the editor: its path comes from the drop (`webUtils` in the preload).
  register('assets:import-video', ({ projectId, noteId, path }) =>
    guard(() => services.assets.importVideo({ projectId, noteId, sourcePath: path }))
  )
}
