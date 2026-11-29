import { dialog, type BrowserWindow } from 'electron'
import { basename, extname } from 'node:path'
import type { ExportFormat } from '@shared/schemas/documents'
import type { AssetService } from '@main/services/assets/asset-service'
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
}
