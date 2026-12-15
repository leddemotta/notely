import { promises as fs } from 'node:fs'
import { extname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { GENERAL_PROJECT_ID, isGeneralProject } from '@shared/constants/projects'
import { PROJECT_SUBDIRECTORIES } from '@shared/constants/storage'
import type { CreateProjectInput, Project, UpdateProjectInput } from '@shared/schemas/projects'
import { createProjectInputSchema, updateProjectInputSchema } from '@shared/schemas/projects'
import { ProjectRepository, type ProjectRecord } from '@main/repositories/project-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { NotePaths } from '@main/services/notes/note-paths'
import { exists, timestampSlug } from '@main/utils/fs-names'
import { movePath } from '@main/utils/move-path'
import { logger } from '@main/utils/logger'

export class ProjectNotFoundError extends Error {
  constructor(id: string) {
    super(`Project ${id} not found`)
    this.name = 'ProjectNotFoundError'
  }
}

/** Thrown when a change is not allowed on the built-in General project. */
export class ProtectedProjectError extends Error {
  constructor(action: 'delete' | 'rename' | 'archive') {
    super(`The General project cannot be ${action}d`)
    this.name = 'ProtectedProjectError'
  }
}

const LOGO_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.bmp'])

export class ProjectService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly notes: NoteRepository,
    private readonly paths: NotePaths,
    /** Tag ids per project (the tag service); without it projects have no tags. */
    private readonly tagIds?: (ids: string[]) => Map<string, string[]>
  ) {}

  list(includeArchived = true): Project[] {
    return this.projects.list(includeArchived).map((row) => this.toDto(row))
  }

  get(id: string): Project | null {
    const row = this.projects.get(id)
    return row ? this.toDto(row) : null
  }

  require(id: string): Project {
    const project = this.get(id)
    if (!project) throw new ProjectNotFoundError(id)
    return project
  }

  async create(input: CreateProjectInput): Promise<Project> {
    const data = createProjectInputSchema.parse(input)
    const id = randomUUID()
    await this.ensureDirectories(id)
    const row = this.projects.insert({
      id,
      name: data.name,
      description: data.description,
      websiteUrl: data.websiteUrl,
      repositoryUrl: data.repositoryUrl,
      color: data.color,
      status: data.status,
      isFavorite: data.isFavorite,
      sortOrder: this.projects.nextSortOrder()
    })
    logger.info('Project created', { id })
    return this.toDto(row)
  }

  /**
   * Makes sure the built-in General project exists (created on first start with the given name,
   * listed before the other projects). Its directories are re-created when missing.
   */
  async ensureGeneral(name: string): Promise<Project> {
    await this.ensureDirectories(GENERAL_PROJECT_ID)
    const existing = this.projects.get(GENERAL_PROJECT_ID)
    if (existing) return this.toDto(existing)
    const row = this.projects.insert({
      id: GENERAL_PROJECT_ID,
      name,
      description: null,
      websiteUrl: null,
      repositoryUrl: null,
      color: null,
      status: 'active',
      isFavorite: false,
      sortOrder: -1
    })
    logger.info('General project created')
    return this.toDto(row)
  }

  update(input: UpdateProjectInput): Project {
    const { id, patch } = updateProjectInputSchema.parse(input)
    const current = this.projects.get(id)
    if (!current) throw new ProjectNotFoundError(id)
    if (isGeneralProject(id)) {
      if (patch.name !== undefined && patch.name !== current.name) {
        throw new ProtectedProjectError('rename')
      }
      if (patch.status === 'archived') throw new ProtectedProjectError('archive')
    }
    const row = this.projects.update(id, patch)!
    return this.toDto(row)
  }

  /** Moves the whole project directory to the trash and removes database rows (cascade). */
  async delete(id: string): Promise<void> {
    if (isGeneralProject(id)) throw new ProtectedProjectError('delete')
    const project = this.projects.get(id)
    if (!project) throw new ProjectNotFoundError(id)
    const noteIds = [
      ...this.notes.listByProject(id, false),
      ...this.notes.listByProject(id, true)
    ].map((note) => note.id)
    const source = this.paths.projectDir(id)
    const trashDir = this.paths.trashDir('projects')
    await fs.mkdir(trashDir, { recursive: true })
    if (await exists(source)) {
      await movePath(source, join(trashDir, `${id}-${timestampSlug()}`), this.paths.handleReleaser)
    }
    for (const noteId of noteIds) {
      this.notes.removeSearchIndex(noteId)
      await fs.rm(this.paths.historyDir(noteId), { recursive: true, force: true })
    }
    this.projects.delete(id)
    logger.info('Project deleted (moved to trash)', { id })
  }

  async setLogo(id: string, sourcePath: string): Promise<Project> {
    const project = this.projects.get(id)
    if (!project) throw new ProjectNotFoundError(id)
    const extension = extname(sourcePath).toLowerCase()
    if (!LOGO_EXTENSIONS.has(extension)) throw new Error('Unsupported image format')
    const logoDir = this.paths.projectSubdir(id, 'logo')
    await fs.mkdir(logoDir, { recursive: true })
    for (const entry of await fs.readdir(logoDir)) {
      await fs.rm(join(logoDir, entry), { force: true })
    }
    const fileName = `logo${extension}`
    await fs.copyFile(sourcePath, join(logoDir, fileName))
    const row = this.projects.update(id, { logoPath: `logo/${fileName}` })!
    return this.toDto(row)
  }

  async removeLogo(id: string): Promise<Project> {
    const project = this.projects.get(id)
    if (!project) throw new ProjectNotFoundError(id)
    if (project.logoPath) {
      await fs.rm(join(this.paths.projectDir(id), ...project.logoPath.split('/')), { force: true })
    }
    const row = this.projects.update(id, { logoPath: null })!
    return this.toDto(row)
  }

  async ensureDirectories(id: string): Promise<void> {
    await Promise.all(
      PROJECT_SUBDIRECTORIES.map((sub) =>
        fs.mkdir(this.paths.projectSubdir(id, sub), { recursive: true })
      )
    )
  }

  private toDto(row: ProjectRecord): Project {
    const logoUrl = row.logoPath
      ? this.paths.assetUrl(
          row.id,
          join(this.paths.projectDir(row.id), ...row.logoPath.split('/')),
          row.updatedAt.getTime()
        )
      : null
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      logoUrl,
      websiteUrl: row.websiteUrl,
      repositoryUrl: row.repositoryUrl,
      color: row.color,
      status: row.status,
      isFavorite: row.isFavorite,
      isSystem: isGeneralProject(row.id),
      tagIds: this.tagIds?.([row.id]).get(row.id) ?? [],
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.getTime(),
      updatedAt: row.updatedAt.getTime(),
      counts: { notes: row.noteCount, folders: row.folderCount }
    }
  }
}
