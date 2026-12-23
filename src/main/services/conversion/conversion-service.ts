import { promises as fs } from 'node:fs'
import { basename, dirname, extname, join, relative } from 'node:path'
import { randomUUID } from 'node:crypto'
import { LIMITS, REFERENCE_DOCX_FILE_NAME } from '@shared/constants/storage'
import type {
  ConversionStatus,
  ExportFormat,
  ImportDocumentResult,
  ImportFormat
} from '@shared/schemas/documents'
import type { Note } from '@shared/schemas/notes'
import type { DataPaths } from '@main/services/storage/data-paths'
import { NotePaths } from '@main/services/notes/note-paths'
import { NoteService } from '@main/services/notes/note-service'
import { Pandoc } from '@main/services/conversion/pandoc'
import { sanitizeImportedHtml } from '@main/services/conversion/html-sanitizer'
import { htmlToPdf } from '@main/services/conversion/pdf-export'
import { toPosix, toSafeName, uniqueFileName } from '@main/utils/fs-names'
import { logger } from '@main/utils/logger'
import { noteVideoOf } from '@shared/utils/note-video'

const IMPORT_EXTENSIONS: Record<string, ImportFormat> = {
  '.md': 'md',
  '.markdown': 'md',
  '.txt': 'txt',
  '.html': 'html',
  '.htm': 'html',
  '.docx': 'docx'
}

/** Pandoc Markdown flavour: GFM plus the extensions the editor understands. */
export const GFM_WRITER = 'gfm+footnotes+tex_math_dollars'
export const GFM_READER = 'gfm+footnotes+tex_math_dollars'
const COMMON_WRITER_ARGS = ['--wrap=none', '--markdown-headings=atx']

type ImportWarning = ImportDocumentResult['warnings'][number]

/** Splits Pandoc's stderr into user-facing warning lines. */
export function pandocWarnings(stderr: string): string[] {
  return stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^\[INFO\]/i.test(line))
    .slice(0, 10)
}

export class ConversionService {
  constructor(
    private readonly pandoc: Pandoc,
    private readonly notes: NoteService,
    private readonly notePaths: NotePaths,
    private readonly dataPaths: DataPaths
  ) {}

  async status(): Promise<ConversionStatus> {
    const info = await this.pandoc.detect()
    return {
      pandocAvailable: info !== null,
      pandocVersion: info?.version ?? null,
      pandocPath: info?.path ?? null,
      importFormats: info ? ['md', 'txt', 'html', 'docx'] : ['md', 'txt'],
      exportFormats: info ? ['md', 'txt', 'html', 'docx', 'pdf'] : ['md', 'txt']
    }
  }

  // ---- Import ----

  async importFiles(
    projectId: string,
    folderId: string | null,
    files: string[]
  ): Promise<ImportDocumentResult> {
    const result: ImportDocumentResult = { notes: [], warnings: [], cancelled: false }
    for (const file of files) {
      try {
        const note = await this.importFile(projectId, folderId, file, result.warnings)
        result.notes.push(note)
      } catch (error) {
        logger.error('Import failed', error, { file: basename(file) })
        result.warnings.push({
          file: basename(file),
          message: error instanceof Error ? error.message : 'Import failed'
        })
      }
    }
    return result
  }

  private async importFile(
    projectId: string,
    folderId: string | null,
    file: string,
    warnings: ImportWarning[]
  ): Promise<Note> {
    const extension = extname(file).toLowerCase()
    const format = IMPORT_EXTENSIONS[extension]
    if (!format) throw new Error(`Unsupported file type: ${extension}`)
    const stat = await fs.stat(file)
    if (stat.size > LIMITS.importBytes) throw new Error('File is too large to import')
    const title = basename(file, extname(file))
    const fileLabel = basename(file)
    const mediaKey = randomUUID()

    // Keep a copy of the original document.
    const originalsDir = this.notePaths.projectSubdir(projectId, 'originals')
    await fs.mkdir(originalsDir, { recursive: true })
    const originalName = await uniqueFileName(originalsDir, `${toSafeName(title)}${extension}`)
    await fs.copyFile(file, join(originalsDir, originalName))

    let markdown: string
    let mediaDir: string | null = null
    switch (format) {
      case 'md':
      case 'txt':
        markdown = await fs.readFile(file, 'utf8')
        break
      case 'html': {
        const sanitized = sanitizeImportedHtml(await fs.readFile(file, 'utf8'))
        const { stdout, stderr } = await this.pandoc.run(
          ['-f', 'html', '-t', GFM_WRITER, ...COMMON_WRITER_ARGS],
          { input: sanitized }
        )
        markdown = stdout
        for (const line of pandocWarnings(stderr)) warnings.push({ file: fileLabel, message: line })
        break
      }
      case 'docx': {
        mediaDir = join(this.notePaths.projectSubdir(projectId, 'assets'), mediaKey)
        await fs.mkdir(mediaDir, { recursive: true })
        const { stdout, stderr } = await this.pandoc.run([
          file,
          '-f',
          'docx',
          '-t',
          GFM_WRITER,
          ...COMMON_WRITER_ARGS,
          `--extract-media=${mediaDir}`
        ])
        markdown = stdout
        for (const line of pandocWarnings(stderr)) warnings.push({ file: fileLabel, message: line })
        break
      }
    }

    markdown = markdown.replace(/\r\n/g, '\n')

    const note = await this.notes.create({
      projectId,
      folderId,
      title,
      content: '',
      reason: 'import'
    })
    if (mediaDir) {
      const noteDir = dirname(this.notes.absolutePath(note))
      markdown = rewriteMediaPaths(markdown, mediaDir, noteDir)
      const extracted = await fs.readdir(mediaDir).catch(() => [])
      if (extracted.length === 0) await fs.rm(mediaDir, { recursive: true, force: true })
    }
    if (format !== 'md' && /<[a-z][^>]*>/i.test(markdown)) {
      warnings.push({
        file: fileLabel,
        message: 'Some formatting was kept as raw HTML because Markdown cannot represent it.'
      })
    }
    await this.notes.save({
      id: note.id,
      content: markdown,
      baseHash: null,
      reason: 'manual',
      force: true
    })
    return this.notes.get(note.id)!
  }

  // ---- Export ----

  async exportNote(
    noteId: string,
    format: ExportFormat,
    outputPath: string,
    content?: string
  ): Promise<string[]> {
    const note = this.notes.getRow(noteId)
    // Only images inside the project may be embedded; anything else could leak local or network
    // files into the exported document (see docs/SECURITY.md).
    const markdown = sanitizeExportMarkdown(
      content ?? (await this.notes.read(noteId)).content,
      (target) => this.notePaths.resolveFromNote(note.projectId, note.filePath, target) !== null
    )
    const noteDir = dirname(this.notes.absolutePath(note))
    const warnings: string[] = []
    const htmlArgs = [
      '-f',
      GFM_READER,
      '-t',
      'html5',
      '--standalone',
      '--embed-resources',
      `--metadata=title:${note.title}`,
      `--resource-path=${noteDir}`
    ]

    switch (format) {
      case 'md':
        await fs.writeFile(outputPath, markdown, 'utf8')
        break
      case 'txt': {
        if (this.pandoc.available) {
          const { stdout, stderr } = await this.pandoc.run(
            ['-f', GFM_READER, '-t', 'plain', '--wrap=none'],
            { input: markdown }
          )
          await fs.writeFile(outputPath, stdout, 'utf8')
          warnings.push(...pandocWarnings(stderr))
        } else {
          await fs.writeFile(outputPath, stripMarkdown(markdown), 'utf8')
        }
        break
      }
      case 'html': {
        const { stdout, stderr } = await this.pandoc.run(htmlArgs, {
          input: markdown,
          cwd: noteDir
        })
        await fs.writeFile(outputPath, stdout, 'utf8')
        warnings.push(...pandocWarnings(stderr))
        break
      }
      case 'docx': {
        const reference = join(this.dataPaths.directories.templates, REFERENCE_DOCX_FILE_NAME)
        const hasReference = await this.pandoc.ensureReferenceDocx(reference)
        const args = [
          '-f',
          GFM_READER,
          '-t',
          'docx',
          '-o',
          outputPath,
          `--resource-path=${noteDir}`
        ]
        if (hasReference) args.push(`--reference-doc=${reference}`)
        const { stderr } = await this.pandoc.run(args, { input: markdown, cwd: noteDir })
        warnings.push(...pandocWarnings(stderr))
        if (/==|<u>|<mark>|<span style/.test(markdown)) {
          warnings.push('Highlight, underline and colored text are not preserved in DOCX.')
        }
        break
      }
      case 'pdf': {
        const { stdout, stderr } = await this.pandoc.run(htmlArgs, {
          input: markdown,
          cwd: noteDir
        })
        warnings.push(...pandocWarnings(stderr))
        await htmlToPdf(stdout, outputPath)
        break
      }
    }
    logger.info('Note exported', { noteId, format })
    return warnings
  }
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/**
 * True when an image target may be embedded on export: data URIs, or relative paths that stay
 * inside the project. Absolute paths, drive letters, UNC paths and URLs are refused.
 */
export function isEmbeddableTarget(
  target: string,
  insideProject: (target: string) => boolean
): boolean {
  const value = target.trim()
  if (/^data:image\//i.test(value)) return true
  if (value.length === 0 || SCHEME.test(value) || /^[\\/]/.test(value)) return false
  let decoded: string
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return false
  }
  if (SCHEME.test(decoded) || /^[\\/]/.test(decoded) || decoded.includes('\\')) return false
  return insideProject(decoded.split(/[?#]/)[0])
}

/**
 * Neutralises resources Pandoc would embed or fetch: unsafe images become links (remote) or plain
 * text, unsafe reference definitions point nowhere, and active raw HTML is removed.
 */
export function sanitizeExportMarkdown(
  markdown: string,
  insideProject: (target: string) => boolean
): string {
  const remote = (target: string) => /^https?:\/\//i.test(target.trim())
  return markdown
    .replace(/<(script|iframe|object|embed|link|meta|base)\b[^>]*>(?:[\s\S]*?<\/\1>)?/gi, '')
    .replace(
      /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?((?:\s+"[^"]*")?)\s*\)/g,
      (match, alt: string, target: string) => {
        // Videos (note-video.ts) cannot be embedded in a document: web ones become a link, files
        // their title (or file name).
        const video = noteVideoOf(target)
        if (video?.kind === 'web') return `[${alt || video.watchUrl}](${video.watchUrl})`
        if (video) return alt || videoFileName(target)
        if (isEmbeddableTarget(target, insideProject)) return match
        return remote(target) ? `[${alt || target}](${target})` : alt
      }
    )
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const src = /\bsrc\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? ''
      if (isEmbeddableTarget(src, insideProject)) return tag
      return /\balt\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? ''
    })
    .replace(
      /^(\s{0,3}\[[^\]]+\]:\s*)(<?\S+>?)(.*)$/gm,
      (line, head: string, target: string, rest: string) => {
        const clean = target.replace(/^<|>$/g, '')
        if (remote(clean) || isEmbeddableTarget(clean, insideProject)) return line
        return `${head}#${rest}`
      }
    )
}

function videoFileName(target: string): string {
  const name = target.split(/[?#]/)[0].split(/[\\/]/).pop() ?? ''
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

/** Turns the absolute media paths produced by `--extract-media` into note-relative links. */
export function rewriteMediaPaths(markdown: string, mediaDir: string, noteDir: string): string {
  const relativeMedia = toPosix(relative(noteDir, mediaDir))
  const variants = [toPosix(mediaDir), mediaDir.replace(/\//g, '\\')]
  let output = markdown
  for (const variant of variants) {
    output = output.split(variant).join(relativeMedia)
  }
  return output
}

export function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```\w*\n?/g, ''))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`]+/g, '')
    .replace(/^>\s?/gm, '')
}
