import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { NOTE_FILE_EXTENSION } from '@shared/constants/storage'
import type { Locale } from '@shared/schemas/settings'
import type { NoteTemplate } from '@shared/schemas/templates'
import { isInsideDirectory } from '@main/services/storage/data-paths'
import { toSafeName } from '@main/utils/fs-names'
import { writeFileAtomic } from '@main/utils/atomic-file'
import { BUILTIN_TEMPLATES } from './builtin-templates'

export class TemplateError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'READ_ONLY' | 'INVALID',
    message: string
  ) {
    super(message)
    this.name = 'TemplateError'
  }
}

export interface TemplateVariables {
  title: string
  project: string
  now: Date
  locale: Locale
}

/** Replaces `{{title}}`, `{{project}}`, `{{date}}`, `{{time}}` and `{{datetime}}`. */
export function renderTemplate(content: string, variables: TemplateVariables): string {
  const date = new Intl.DateTimeFormat(variables.locale, { dateStyle: 'long' }).format(
    variables.now
  )
  const time = new Intl.DateTimeFormat(variables.locale, { timeStyle: 'short' }).format(
    variables.now
  )
  const values: Record<string, string> = {
    title: variables.title,
    project: variables.project,
    date,
    time,
    datetime: `${date} ${time}`
  }
  return content.replace(
    /\{\{\s*(title|project|date|time|datetime)\s*\}\}/g,
    (_match, key: string) => values[key] ?? ''
  )
}

/**
 * Note templates: built-in ones (in code, localized) and the user's own Markdown files in
 * `<data root>/templates`.
 */
export class TemplateService {
  constructor(private readonly directory: string) {}

  async list(locale: Locale): Promise<NoteTemplate[]> {
    const builtIn = BUILTIN_TEMPLATES.map((template) => ({
      id: `builtin:${template.key}`,
      name: template.name[locale],
      description: template.description[locale],
      builtIn: true,
      content: template.content[locale]
    }))
    const names = await fs.readdir(this.directory).catch(() => [] as string[])
    const user: NoteTemplate[] = []
    for (const name of names.sort((a, b) => a.localeCompare(b))) {
      if (!name.toLowerCase().endsWith(NOTE_FILE_EXTENSION)) continue
      const file = join(this.directory, name)
      const stat = await fs.stat(file).catch(() => null)
      if (!stat?.isFile() || stat.size > 1024 * 1024) continue
      user.push({
        id: `user:${name}`,
        name: name.slice(0, -NOTE_FILE_EXTENSION.length),
        description: '',
        builtIn: false,
        content: await fs.readFile(file, 'utf8')
      })
    }
    return [...builtIn, ...user]
  }

  async get(id: string, locale: Locale): Promise<NoteTemplate> {
    const template = (await this.list(locale)).find((item) => item.id === id)
    if (!template) throw new TemplateError('NOT_FOUND', 'Template not found')
    return template
  }

  /** Saves a user template; an existing template with the same name is replaced. */
  async save(name: string, content: string): Promise<NoteTemplate> {
    const safe = toSafeName(name, 'template')
    const file = this.userFile(`${safe}${NOTE_FILE_EXTENSION}`)
    await fs.mkdir(this.directory, { recursive: true })
    await writeFileAtomic(file, content)
    return {
      id: `user:${safe}${NOTE_FILE_EXTENSION}`,
      name: safe,
      description: '',
      builtIn: false,
      content
    }
  }

  async delete(id: string): Promise<void> {
    if (id.startsWith('builtin:'))
      throw new TemplateError('READ_ONLY', 'Built-in templates cannot be deleted')
    if (!id.startsWith('user:')) throw new TemplateError('NOT_FOUND', 'Template not found')
    const file = this.userFile(id.slice('user:'.length))
    await fs.rm(file, { force: true })
  }

  private userFile(name: string): string {
    if (
      name.includes('/') ||
      name.includes('\\') ||
      !name.toLowerCase().endsWith(NOTE_FILE_EXTENSION)
    ) {
      throw new TemplateError('INVALID', 'Invalid template name')
    }
    const file = join(this.directory, name)
    if (!isInsideDirectory(this.directory, file) || file === this.directory) {
      throw new TemplateError('INVALID', 'Invalid template name')
    }
    return file
  }
}
