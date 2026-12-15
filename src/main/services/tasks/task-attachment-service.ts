import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { extname, join } from 'node:path'
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm'
import type { NotelyDatabase } from '@main/database/client'
import {
  taskAttachments,
  tasks,
  type TaskAttachment as AttachmentRow
} from '@main/database/schemas'
import { isInsideDirectory } from '@main/services/storage/data-paths'
import { ASSET_PROTOCOL, LIMITS } from '@shared/constants/storage'
import {
  addTaskAttachmentInputSchema,
  MAX_TASK_ATTACHMENTS,
  TASK_ATTACHMENT_MIME_TYPES,
  type AddTaskAttachmentInput,
  type TaskAttachment,
  type TaskAttachmentMimeType
} from '@shared/schemas/tasks'
import { logger } from '@main/utils/logger'

export class TaskAttachmentError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'INVALID' | 'TOO_LARGE' | 'LIMIT',
    message: string
  ) {
    super(message)
    this.name = 'TaskAttachmentError'
  }
}

/** Magic bytes, so a renamed file of another kind is never stored as an image. */
function sniffImage(bytes: Buffer): TaskAttachmentMimeType | null {
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value)
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (bytes.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif'
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  )
    return 'image/webp'
  if (starts(0x42, 0x4d)) return 'image/bmp'
  if (bytes.subarray(4, 12).toString('latin1') === 'ftypavif') return 'image/avif'
  return null
}

/**
 * Images attached to tasks. Files are copied into `attachments/tasks/<taskId>/` under the data
 * folder (so backups carry them) with generated names; the renderer shows them through
 * `notely-asset://attachments/<taskId>/<file>`.
 */
export class TaskAttachmentService {
  constructor(
    private readonly db: NotelyDatabase,
    /** `<data root>/attachments`. */
    private readonly root: string
  ) {}

  private taskDir(taskId: string): string {
    return join(this.root, 'tasks', taskId)
  }

  list(taskId: string): TaskAttachment[] {
    return this.db
      .select()
      .from(taskAttachments)
      .where(eq(taskAttachments.taskId, taskId))
      .orderBy(asc(taskAttachments.sortOrder), asc(taskAttachments.createdAt))
      .all()
      .map(toDto)
  }

  counts(taskIds: string[]): Map<string, number> {
    const result = new Map<string, number>()
    for (let start = 0; start < taskIds.length; start += 500) {
      const chunk = taskIds.slice(start, start + 500)
      const rows = this.db
        .select({ taskId: taskAttachments.taskId, total: count() })
        .from(taskAttachments)
        .where(inArray(taskAttachments.taskId, chunk))
        .groupBy(taskAttachments.taskId)
        .all()
      for (const row of rows) result.set(row.taskId, row.total)
    }
    return result
  }

  /** URL of the first image of each task (in the order shown in the task), for card thumbnails. */
  coverUrls(taskIds: string[]): Map<string, string> {
    const result = new Map<string, string>()
    for (let start = 0; start < taskIds.length; start += 500) {
      const chunk = taskIds.slice(start, start + 500)
      const rows = this.db
        .select()
        .from(taskAttachments)
        .where(inArray(taskAttachments.taskId, chunk))
        .orderBy(asc(taskAttachments.sortOrder), asc(taskAttachments.createdAt))
        .all()
      for (const row of rows) {
        if (!result.has(row.taskId)) result.set(row.taskId, toDto(row).url)
      }
    }
    return result
  }

  /** Stores pasted or dropped image bytes. */
  async add(input: AddTaskAttachmentInput): Promise<TaskAttachment> {
    const data = addTaskAttachmentInputSchema.parse(input)
    const bytes = Buffer.from(data.dataBase64, 'base64')
    return this.store(data.taskId, data.name, bytes)
  }

  /** Copies image files picked in the main-process dialog. Skips what is not a supported image. */
  async addFiles(taskId: string, files: string[]): Promise<TaskAttachment[]> {
    const added: TaskAttachment[] = []
    for (const file of files) {
      const stat = await fs.stat(file).catch(() => null)
      if (!stat?.isFile()) continue
      if (stat.size > LIMITS.assetBytes)
        throw new TaskAttachmentError('TOO_LARGE', 'Image is too large')
      const bytes = await fs.readFile(file)
      const name = file.split(/[\\/]/).pop() ?? 'image'
      try {
        added.push(await this.store(taskId, name, bytes))
      } catch (error) {
        if (error instanceof TaskAttachmentError && error.code === 'INVALID') continue
        throw error
      }
    }
    return added
  }

  private async store(taskId: string, name: string, bytes: Buffer): Promise<TaskAttachment> {
    if (!this.db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, taskId)).get()) {
      throw new TaskAttachmentError('NOT_FOUND', 'Task not found')
    }
    if (bytes.byteLength === 0) throw new TaskAttachmentError('INVALID', 'Empty file')
    if (bytes.byteLength > LIMITS.assetBytes)
      throw new TaskAttachmentError('TOO_LARGE', 'Image is too large')
    const mimeType = sniffImage(bytes)
    if (!mimeType) throw new TaskAttachmentError('INVALID', 'Unsupported image type')
    const existing = this.counts([taskId]).get(taskId) ?? 0
    if (existing >= MAX_TASK_ATTACHMENTS) throw new TaskAttachmentError('LIMIT', 'Too many images')

    const id = randomUUID()
    const fileName = `${id}${TASK_ATTACHMENT_MIME_TYPES[mimeType]}`
    const dir = this.taskDir(taskId)
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(join(dir, fileName), bytes)
    const sortOrder =
      this.db
        .select({ value: sql<number>`coalesce(max(${taskAttachments.sortOrder}), -1) + 1` })
        .from(taskAttachments)
        .where(eq(taskAttachments.taskId, taskId))
        .get()?.value ?? 0
    const row = this.db
      .insert(taskAttachments)
      .values({
        id,
        taskId,
        fileName,
        originalName: name.slice(0, 255),
        mimeType,
        sizeBytes: bytes.byteLength,
        sortOrder
      })
      .returning()
      .get()
    return toDto(row)
  }

  async remove(id: string): Promise<void> {
    const row = this.get(id)
    this.db.delete(taskAttachments).where(eq(taskAttachments.id, id)).run()
    await fs.rm(join(this.taskDir(row.taskId), row.fileName), { force: true })
  }

  /** Absolute path of an attachment (open with the default app). */
  resolvePath(id: string): string {
    const row = this.get(id)
    return join(this.taskDir(row.taskId), row.fileName)
  }

  /** For the asset protocol: a stored attachment file, or null. */
  resolveAssetPath(taskId: string, fileName: string): string | null {
    if (!/^[0-9a-f-]{36}$/i.test(taskId) || !/^[0-9a-f-]{36}\.[a-z]{3,4}$/i.test(fileName))
      return null
    const row = this.db
      .select({ id: taskAttachments.id })
      .from(taskAttachments)
      .where(and(eq(taskAttachments.taskId, taskId), eq(taskAttachments.fileName, fileName)))
      .get()
    if (!row) return null
    const file = join(this.taskDir(taskId), fileName)
    return isInsideDirectory(this.root, file) ? file : null
  }

  /** Copies the attachments of `sourceId` to `targetId` (duplicated task). */
  async copy(sourceId: string, targetId: string): Promise<void> {
    const rows = this.db
      .select()
      .from(taskAttachments)
      .where(eq(taskAttachments.taskId, sourceId))
      .orderBy(asc(taskAttachments.sortOrder))
      .all()
    if (rows.length === 0) return
    await fs.mkdir(this.taskDir(targetId), { recursive: true })
    for (const row of rows) {
      const id = randomUUID()
      const fileName = `${id}${extname(row.fileName)}`
      try {
        await fs.copyFile(
          join(this.taskDir(sourceId), row.fileName),
          join(this.taskDir(targetId), fileName)
        )
      } catch {
        continue
      }
      this.db
        .insert(taskAttachments)
        .values({ ...row, id, taskId: targetId, fileName, createdAt: new Date() })
        .run()
    }
  }

  /** Removes the folders of tasks that were deleted (rows go with the task through the FK). */
  async removeTaskFolders(taskIds: string[]): Promise<void> {
    await Promise.all(
      taskIds.map((taskId) => fs.rm(this.taskDir(taskId), { recursive: true, force: true }))
    )
  }

  /** Startup clean-up: folders of tasks that no longer exist, and files without a row. */
  async sweep(): Promise<number> {
    const base = join(this.root, 'tasks')
    const entries = await fs.readdir(base, { withFileTypes: true }).catch(() => [])
    if (entries.length === 0) return 0
    const known = new Set(
      this.db
        .select({ id: tasks.id })
        .from(tasks)
        .all()
        .map((row) => row.id)
    )
    let removed = 0
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (!known.has(entry.name)) {
        await fs.rm(join(base, entry.name), { recursive: true, force: true })
        removed += 1
        continue
      }
      const stored = new Set(
        this.db
          .select({ fileName: taskAttachments.fileName })
          .from(taskAttachments)
          .where(eq(taskAttachments.taskId, entry.name))
          .all()
          .map((row) => row.fileName)
      )
      for (const file of await fs.readdir(join(base, entry.name)).catch(() => [])) {
        if (!stored.has(file)) {
          await fs.rm(join(base, entry.name, file), { force: true })
          removed += 1
        }
      }
    }
    if (removed > 0) logger.info('Task attachments swept', { removed })
    return removed
  }

  private get(id: string): AttachmentRow {
    const row = this.db.select().from(taskAttachments).where(eq(taskAttachments.id, id)).get()
    if (!row) throw new TaskAttachmentError('NOT_FOUND', 'Attachment not found')
    return row
  }
}

function toDto(row: AttachmentRow): TaskAttachment {
  return {
    id: row.id,
    taskId: row.taskId,
    name: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    url: `${ASSET_PROTOCOL}://attachments/${row.taskId}/${row.fileName}`,
    createdAt: row.createdAt.getTime()
  }
}
