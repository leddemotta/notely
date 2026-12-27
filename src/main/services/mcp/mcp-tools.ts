import { z } from 'zod'
import { idSchema } from '@shared/schemas/projects'
import { noteNameSchema } from '@shared/schemas/notes'
import {
  isoDaySchema,
  taskMoodSchema,
  taskPrioritySchema,
  taskStatusSchema
} from '@shared/schemas/tasks'
import { MAX_TAGS_PER_ITEM, tagColorSchema } from '@shared/schemas/tags'
import type { Tag } from '@shared/schemas/tags'
import type { DataScope } from '@shared/schemas/mcp'
import { mediaGroupSchema } from '@shared/schemas/media'
import { fileExtension } from '@shared/utils/media'
import type { Project } from '@shared/schemas/projects'
import type { Task } from '@shared/schemas/tasks'
import type { ProjectService } from '@main/services/projects/project-service'
import type { TaskService } from '@main/services/tasks/task-service'
import type { NoteService } from '@main/services/notes/note-service'
import type { FolderService } from '@main/services/notes/folder-service'
import type { QuickNoteService } from '@main/services/quick-notes/quick-note-service'
import type { BookmarkService } from '@main/services/bookmarks/bookmark-service'
import type { SearchService } from '@main/services/search/search-service'
import type { TagService } from '@main/services/tags/tag-service'
import type { MediaService } from '@main/services/media/media-service'

/**
 * The tools Notely offers to AI agents over MCP. Every tool goes through the same services as the
 * app's own IPC handlers (validation, Markdown files on disk, search index). The vault, settings,
 * backups, the data folder and the shell are deliberately not reachable from here. The only files
 * outside Notely an agent can touch are those of the folders the user linked in a project's Media
 * tab: it can list them and rename them in place, never read, move, delete or overwrite them.
 */

export interface McpToolDeps {
  projects: Pick<ProjectService, 'list' | 'get'>
  tasks: TaskService
  notes: NoteService
  /** Read-only lookups; folder changes go through NoteService so note paths stay right. */
  folders: Pick<FolderService, 'getDto'>
  quickNotes: QuickNoteService
  bookmarks: BookmarkService
  search: SearchService
  tags: Pick<TagService, 'list' | 'create' | 'setTags'>
  /** Linked media folders: listing and in-place renames only. */
  media: Pick<MediaService, 'scan' | 'getSource' | 'renameFiles'>
  /** Tells the open windows to reload what changed. */
  onChange: (change: { scope: DataScope; projectId?: string | null; noteId?: string }) => void
  /** Local calendar day, `YYYY-MM-DD`. */
  today: () => string
}

export interface McpTool {
  name: string
  title: string
  description: string
  input: z.ZodObject
  /** True when the tool only reads. */
  readOnly: boolean
  run: (input: unknown, deps: McpToolDeps) => Promise<unknown>
}

/** A user-facing failure (bad id, missing note…), reported to the agent as a tool error. */
export class McpToolError extends Error {}

function tool<S extends z.ZodObject>(definition: {
  name: string
  title: string
  description: string
  input: S
  readOnly?: boolean
  run: (input: z.output<S>, deps: McpToolDeps) => unknown
}): McpTool {
  return {
    name: definition.name,
    title: definition.title,
    description: definition.description,
    input: definition.input,
    readOnly: definition.readOnly ?? false,
    run: async (input, deps) => definition.run(definition.input.parse(input ?? {}), deps)
  }
}

const STATUS_HELP =
  'Task statuses: "todo" = To do column, "pending" = Doing column, "completed" = Done column.'
const MOOD_HELP =
  'How the user feels about the task: "excited" puts it at the top of its column, "boring" moves it down, "blocked" (waiting on someone or something else) puts it last.'

function projectView(project: Project) {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    isFavorite: project.isFavorite,
    isGeneral: project.isSystem,
    websiteUrl: project.websiteUrl,
    repositoryUrl: project.repositoryUrl,
    notes: project.counts.notes
  }
}

function taskView(task: Task, tagNames: Map<string, string>) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    mood: task.mood,
    projectId: task.projectId,
    scheduledDate: task.scheduledDate,
    completedAt: task.completedAt ? new Date(task.completedAt).toISOString() : null,
    quickMinutes: task.quickMinutes,
    tags: task.tagIds.flatMap((id) => tagNames.get(id) ?? [])
  }
}

function tagView(tag: Tag) {
  return { id: tag.id, name: tag.name, color: tag.color, usage: tag.usage }
}

function tagNameMap(deps: McpToolDeps): Map<string, string> {
  return new Map(deps.tags.list().map((tag) => [tag.id, tag.name]))
}

/** The task as agents see it, with tag names instead of ids. */
function viewOf(task: Task, deps: McpToolDeps) {
  return taskView(task, tagNameMap(deps))
}

const tagNamesSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(40)
      .refine((value) => !/[\n\r\t]/.test(value), 'No line breaks')
  )
  .max(MAX_TAGS_PER_ITEM)
  .describe(
    "Tag names. Tags that do not exist yet are created (names match case-insensitively). Replaces the task's tags; [] removes them all."
  )

/** Puts tags on a task by name, creating the missing ones; returns the task as it is now. */
function applyTaskTags(deps: McpToolDeps, taskId: string, names: string[]): Task {
  const ids = names.map((name) => deps.tags.create({ name }).id)
  deps.tags.setTags('task', taskId, ids)
  deps.onChange({ scope: 'tags' })
  return deps.tasks.get(taskId)
}

function requireProject(deps: McpToolDeps, id: string): Project {
  const project = deps.projects.get(id)
  if (!project) throw new McpToolError(`Project ${id} not found`)
  return project
}

const optionalText = (max: number) => z.string().trim().max(max).optional()

const MEDIA_RENAME_REASONS = {
  INVALID_NAME: 'The new name is not a valid Windows file name',
  TARGET_EXISTS: 'A file with the new name already exists in that folder',
  NOT_FOUND: 'File not found (list_media gives the current names)',
  FAILED: 'Windows refused the rename (the file may be open in another program)',
  EXTENSION_CHANGED: 'The new name must keep the file extension'
} as const

/** The file name a media reference points at ('' is the file of a single-file source). */
function mediaFileName(sourcePath: string, relativePath: string): string {
  const path = relativePath === '' ? sourcePath : relativePath
  return path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)
}

export const MCP_TOOLS: McpTool[] = [
  tool({
    name: 'list_projects',
    title: 'List projects',
    description:
      'Lists the Notely projects (id, name, status, number of notes). "General" is the built-in project for tasks without one.',
    input: z.object({
      includeArchived: z.boolean().default(false).describe('Also list archived projects')
    }),
    readOnly: true,
    run: ({ includeArchived }, deps) => deps.projects.list(includeArchived).map(projectView)
  }),
  tool({
    name: 'get_project',
    title: 'Get a project',
    description: 'Returns one project by id.',
    input: z.object({ id: idSchema }),
    readOnly: true,
    run: ({ id }, deps) => projectView(requireProject(deps, id))
  }),
  tool({
    name: 'list_tasks',
    title: 'List tasks',
    description: `Lists tasks. Give "date" for a day of the Daily Tasks board (Doing and Done), "date" with status "todo" for that day's To do column, "projectId" for every task of a project, or nothing for today's board. ${STATUS_HELP}`,
    input: z.object({
      date: isoDaySchema.optional().describe('Day, YYYY-MM-DD'),
      projectId: idSchema.optional(),
      status: z.literal('todo').optional().describe('"todo" lists the To do column'),
      limit: z.number().int().min(1).max(500).default(200)
    }),
    readOnly: true,
    run: ({ date, projectId, status, limit }, deps) => {
      if (projectId) requireProject(deps, projectId)
      const day = date ?? (projectId ? undefined : deps.today())
      const names = tagNameMap(deps)
      return deps.tasks
        .list({ date: day, projectId, status, limit })
        .map((task) => taskView(task, names))
    }
  }),
  tool({
    name: 'create_task',
    title: 'Create a task',
    description: `Creates a task. New tasks go to the To do column of the day (today by default) unless status is "pending" (Doing). Without a project the task goes to General. ${STATUS_HELP}`,
    input: z.object({
      title: z.string().trim().min(1).max(500),
      description: optionalText(5000),
      projectId: idSchema.optional(),
      priority: taskPrioritySchema.optional(),
      mood: taskMoodSchema.optional().describe(MOOD_HELP),
      scheduledDate: isoDaySchema.optional().describe('Day, YYYY-MM-DD (default today)'),
      status: z.enum(['todo', 'pending']).default('todo'),
      tags: tagNamesSchema.optional()
    }),
    run: (input, deps) => {
      if (input.projectId) requireProject(deps, input.projectId)
      const created = deps.tasks.create({
        title: input.title,
        description: input.description ?? null,
        projectId: input.projectId ?? null,
        priority: input.priority ?? null,
        mood: input.mood ?? null,
        scheduledDate: input.scheduledDate ?? deps.today(),
        status: input.status
      })
      const task = input.tags?.length ? applyTaskTags(deps, created.id, input.tags) : created
      deps.onChange({ scope: 'tasks', projectId: task.projectId })
      return viewOf(task, deps)
    }
  }),
  tool({
    name: 'update_task',
    title: 'Update a task',
    description: `Changes a task's title, description, priority, mood, status, day, project or tags. Only the fields given change; priority or mood null removes it. ${STATUS_HELP}`,
    input: z.object({
      id: idSchema,
      title: z.string().trim().min(1).max(500).optional(),
      description: z.string().trim().max(5000).nullable().optional(),
      priority: taskPrioritySchema.nullable().optional(),
      mood: taskMoodSchema.nullable().optional().describe(MOOD_HELP),
      status: taskStatusSchema.optional(),
      scheduledDate: isoDaySchema.optional(),
      projectId: idSchema.optional(),
      tags: tagNamesSchema.optional()
    }),
    run: ({ id, tags, ...patch }, deps) => {
      if (patch.projectId) requireProject(deps, patch.projectId)
      const before = deps.tasks.get(id)
      const updated = Object.keys(patch).length > 0 ? deps.tasks.update({ id, patch }) : before
      const task = tags ? applyTaskTags(deps, id, tags) : updated
      deps.onChange({ scope: 'tasks', projectId: task.projectId })
      if (before.projectId !== task.projectId) {
        deps.onChange({ scope: 'tasks', projectId: before.projectId })
      }
      return viewOf(task, deps)
    }
  }),
  tool({
    name: 'complete_task',
    title: 'Complete a task',
    description: 'Marks a task as done (moves it to the Done column).',
    input: z.object({ id: idSchema }),
    run: ({ id }, deps) => {
      const task = deps.tasks.update({ id, patch: { status: 'completed' } })
      deps.onChange({ scope: 'tasks', projectId: task.projectId })
      return viewOf(task, deps)
    }
  }),
  tool({
    name: 'delete_task',
    title: 'Delete a task',
    description: 'Deletes a task permanently.',
    input: z.object({ id: idSchema }),
    run: ({ id }, deps) => {
      const task = deps.tasks.get(id)
      deps.tasks.delete(id)
      deps.onChange({ scope: 'tasks', projectId: task.projectId })
      return { deleted: id }
    }
  }),
  tool({
    name: 'list_tags',
    title: 'List tags',
    description:
      'Lists the shared tags (id, name, colour, how many tasks, projects and bookmarks use each).',
    input: z.object({}),
    readOnly: true,
    run: (_input, deps) => deps.tags.list().map(tagView)
  }),
  tool({
    name: 'create_tag',
    title: 'Create a tag',
    description:
      'Creates a shared tag, or returns the existing one with the same name (case ignored). Put tags on tasks with the "tags" field of create_task and update_task.',
    input: z.object({
      name: z.string().trim().min(1).max(40),
      color: tagColorSchema.optional().describe('Colour; leave out for a neutral tag')
    }),
    run: ({ name, color }, deps) => {
      const tag = deps.tags.create({ name, color: color ?? null })
      deps.onChange({ scope: 'tags' })
      return tagView(tag)
    }
  }),
  tool({
    name: 'list_notes',
    title: 'List notes',
    description: 'Lists the folders and notes (titles, ids) of a project. Notes are Markdown.',
    input: z.object({ projectId: idSchema }),
    readOnly: true,
    run: ({ projectId }, deps) => {
      requireProject(deps, projectId)
      const tree = deps.notes.tree(projectId)
      return {
        folders: tree.folders.map((folder) => ({
          id: folder.id,
          name: folder.name,
          parentId: folder.parentId
        })),
        notes: tree.notes.map((note) => ({
          id: note.id,
          title: note.title,
          folderId: note.folderId,
          isFavorite: note.isFavorite,
          updatedAt: new Date(note.updatedAt).toISOString()
        }))
      }
    }
  }),
  tool({
    name: 'read_note',
    title: 'Read a note',
    description: 'Returns the Markdown content of a note.',
    input: z.object({ id: idSchema }),
    readOnly: true,
    run: async ({ id }, deps) => {
      const note = deps.notes.get(id)
      if (!note || note.deletedAt) throw new McpToolError(`Note ${id} not found`)
      const { content } = await deps.notes.read(id)
      return { id, title: note.title, projectId: note.projectId, folderId: note.folderId, content }
    }
  }),
  tool({
    name: 'create_note',
    title: 'Create a note',
    description: 'Creates a Markdown note in a project (optionally inside a folder).',
    input: z.object({
      projectId: idSchema,
      title: z.string().trim().min(1).max(200),
      content: z.string().max(5_000_000).default(''),
      folderId: idSchema.optional()
    }),
    run: async (input, deps) => {
      requireProject(deps, input.projectId)
      const note = await deps.notes.create({
        projectId: input.projectId,
        folderId: input.folderId ?? null,
        title: input.title,
        content: input.content,
        reason: 'manual'
      })
      deps.onChange({ scope: 'notes', projectId: note.projectId })
      deps.onChange({ scope: 'projects' })
      return { id: note.id, title: note.title, projectId: note.projectId }
    }
  }),
  tool({
    name: 'update_note',
    title: 'Update a note',
    description:
      'Replaces the Markdown content of a note, or appends to it (mode "append" adds the text on a new paragraph). A version is kept in the note history, so the change can be undone in Notely.',
    input: z.object({
      id: idSchema,
      content: z.string().max(5_000_000),
      mode: z.enum(['replace', 'append']).default('replace'),
      title: z.string().trim().min(1).max(200).optional().describe('New title (renames the file)')
    }),
    run: async ({ id, content, mode, title }, deps) => {
      const note = deps.notes.get(id)
      if (!note || note.deletedAt) throw new McpToolError(`Note ${id} not found`)
      const current = await deps.notes.read(id)
      const next =
        mode === 'append'
          ? current.content.trimEnd().length > 0
            ? `${current.content.trimEnd()}\n\n${content}`
            : content
          : content
      const result = await deps.notes.save({
        id,
        content: next,
        baseHash: current.hash,
        reason: 'manual',
        force: false
      })
      if (result.status === 'conflict') {
        throw new McpToolError('The note changed while it was being updated; read it and try again')
      }
      const renamed = title && title !== note.title ? await deps.notes.update(id, { title }) : note
      deps.onChange({ scope: 'notes', projectId: note.projectId, noteId: id })
      return { id, title: renamed.title, projectId: note.projectId, length: next.length }
    }
  }),
  tool({
    name: 'rename_folder',
    title: 'Rename a folder',
    description:
      'Renames a notes folder (its directory on disk too); the notes inside keep working. Names must be unique among sibling folders (case ignored). Get folder ids from list_notes.',
    input: z.object({
      id: idSchema.describe('Folder id, from list_notes'),
      name: noteNameSchema.describe('New folder name')
    }),
    run: async ({ id, name }, deps) => {
      if (!deps.folders.getDto(id)) throw new McpToolError(`Folder ${id} not found`)
      await deps.notes.renameFolder(id, name)
      const folder = deps.folders.getDto(id)!
      deps.onChange({ scope: 'notes', projectId: folder.projectId })
      return {
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        projectId: folder.projectId
      }
    }
  }),
  tool({
    name: 'list_media',
    title: 'List media files',
    description:
      'Lists the files of the folders linked in the Media tab of a project (images, videos, audio, PDFs, documents, design files), newest first. Each file is identified by "sourceId" (the linked folder) and "relativePath" (its path inside that folder, with "/"); pass both to rename_media. File contents are not readable.',
    input: z.object({
      projectId: idSchema,
      type: mediaGroupSchema.optional().describe('Only files of this type'),
      query: z.string().trim().max(200).optional().describe('Only names containing this text'),
      limit: z.number().int().min(1).max(5000).default(500)
    }),
    readOnly: true,
    run: async ({ projectId, type, query, limit }, deps) => {
      requireProject(deps, projectId)
      const scan = await deps.media.scan(projectId)
      const needle = query?.toLowerCase() ?? ''
      const matching = scan.files.filter(
        (file) =>
          (!type || file.group === type) &&
          (needle === '' || file.name.toLowerCase().includes(needle))
      )
      return {
        folders: scan.sources.map((source) => ({
          sourceId: source.id,
          name: source.name,
          kind: source.kind,
          available: source.exists
        })),
        files: matching.slice(0, limit).map((file) => ({
          sourceId: file.sourceId,
          relativePath: file.relativePath,
          name: file.name,
          type: file.group,
          sizeBytes: file.sizeBytes,
          modifiedAt: new Date(file.modifiedAt).toISOString()
        })),
        total: matching.length,
        truncated: matching.length > limit || scan.truncated
      }
    }
  }),
  tool({
    name: 'rename_media',
    title: 'Rename media files',
    description:
      'Renames files of a linked media folder on disk, in place (same folder, new file name). The extension must stay the same, an existing file is never overwritten and nothing is moved or deleted. Each file is reported as renamed or failed with the reason. Get "sourceId" and "relativePath" from list_media; after a rename the relative path ends with the new name.',
    input: z.object({
      files: z
        .array(
          z.object({
            sourceId: idSchema,
            relativePath: z
              .string()
              .max(4096)
              .describe('Path inside the linked folder, from list_media'),
            newName: z
              .string()
              .trim()
              .min(1)
              .max(255)
              .describe('New file name with the same extension, no folders')
          })
        )
        .min(1)
        .max(200)
    }),
    run: async ({ files }, deps) => {
      const failed: Array<{
        sourceId: string
        relativePath: string
        newName: string
        reason: string
      }> = []
      const accepted: typeof files = []
      const projectIds = new Set<string>()
      for (const file of files) {
        const source = await deps.media.getSource(file.sourceId).catch(() => null)
        const current = source ? mediaFileName(source.path, file.relativePath) : ''
        if (!source) failed.push({ ...file, reason: MEDIA_RENAME_REASONS.NOT_FOUND })
        else if (fileExtension(current) !== fileExtension(file.newName)) {
          failed.push({ ...file, reason: MEDIA_RENAME_REASONS.EXTENSION_CHANGED })
        } else {
          accepted.push(file)
          projectIds.add(source.projectId)
        }
      }
      let renamed = 0
      if (accepted.length > 0) {
        const result = await deps.media.renameFiles(
          accepted.map((file) => ({
            ref: { sourceId: file.sourceId, relativePath: file.relativePath },
            newName: file.newName
          }))
        )
        renamed = result.renamed
        for (const item of result.failed) {
          failed.push({
            sourceId: item.ref.sourceId,
            relativePath: item.ref.relativePath,
            newName: item.newName,
            reason: MEDIA_RENAME_REASONS[item.reason]
          })
        }
      }
      if (renamed > 0)
        for (const projectId of projectIds) deps.onChange({ scope: 'media', projectId })
      return { renamed, failed }
    }
  }),
  tool({
    name: 'list_quick_notes',
    title: 'List quick notes',
    description:
      'Lists the quick notes (the scratch pad beside the Daily Tasks board), newest first.',
    input: z.object({}),
    readOnly: true,
    run: (_input, deps) =>
      deps.quickNotes.list().map((note) => ({
        id: note.id,
        content: note.content,
        projectId: note.projectId,
        updatedAt: new Date(note.updatedAt).toISOString()
      }))
  }),
  tool({
    name: 'create_quick_note',
    title: 'Create a quick note',
    description: 'Adds a quick note (short text), optionally linked to a project.',
    input: z.object({
      content: z.string().trim().min(1).max(20_000),
      projectId: idSchema.optional()
    }),
    run: ({ content, projectId }, deps) => {
      if (projectId) requireProject(deps, projectId)
      const note = deps.quickNotes.create({ content, projectId: projectId ?? null })
      deps.onChange({ scope: 'quick-notes' })
      return { id: note.id, content: note.content, projectId: note.projectId }
    }
  }),
  tool({
    name: 'list_bookmarks',
    title: 'List bookmarks',
    description: 'Lists saved links, optionally only those of a project or only favourites.',
    input: z.object({
      projectId: idSchema.optional(),
      favoritesOnly: z.boolean().default(false)
    }),
    readOnly: true,
    run: ({ projectId, favoritesOnly }, deps) =>
      deps.bookmarks.list({ projectId, favoritesOnly }).map((bookmark) => ({
        id: bookmark.id,
        title: bookmark.title,
        url: bookmark.url,
        description: bookmark.description,
        projectId: bookmark.projectId,
        isFavorite: bookmark.isFavorite
      }))
  }),
  tool({
    name: 'create_bookmark',
    title: 'Create a bookmark',
    description:
      'Saves a link. With fetchMetadata the page title, description and icon are read from the website (public addresses only).',
    input: z.object({
      url: z.string().trim().min(1).max(2048),
      title: optionalText(300),
      description: optionalText(2000),
      projectId: idSchema.optional(),
      isFavorite: z.boolean().default(false),
      fetchMetadata: z.boolean().default(false)
    }),
    run: async (input, deps) => {
      if (input.projectId) requireProject(deps, input.projectId)
      const duplicate = deps.bookmarks.findDuplicate(input.url)
      if (duplicate) {
        throw new McpToolError(`A bookmark with this URL already exists (${duplicate.id})`)
      }
      const { bookmark } = await deps.bookmarks.create({
        url: input.url,
        title: input.title ?? null,
        description: input.description ?? null,
        projectId: input.projectId ?? null,
        isFavorite: input.isFavorite,
        fetchMetadata: input.fetchMetadata
      })
      deps.onChange({ scope: 'bookmarks' })
      return { id: bookmark.id, title: bookmark.title, url: bookmark.url }
    }
  }),
  tool({
    name: 'search',
    title: 'Search Notely',
    description:
      'Full-text search across notes, projects, tasks and bookmarks (never the password vault).',
    input: z.object({
      query: z.string().trim().min(1).max(200),
      limit: z.number().int().min(1).max(50).default(20)
    }),
    readOnly: true,
    run: ({ query, limit }, deps) => deps.search.search({ query, limit })
  })
]
