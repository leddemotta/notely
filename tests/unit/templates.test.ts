import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TemplateService, renderTemplate } from '@main/services/templates/template-service'

let directory: string
let service: TemplateService

beforeEach(async () => {
  directory = await fs.mkdtemp(join(tmpdir(), 'notely-templates-'))
  service = new TemplateService(directory)
})

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true })
})

describe('templates', () => {
  it('lists localized built-in templates', async () => {
    const en = await service.list('en')
    const pt = await service.list('pt-BR')
    expect(en.filter((item) => item.builtIn)).toHaveLength(5)
    expect(en.find((item) => item.id === 'builtin:meeting')?.name).toBe('Meeting notes')
    expect(pt.find((item) => item.id === 'builtin:meeting')?.name).toBe('Ata de reunião')
  })

  it('saves, lists and deletes user templates; built-ins are read-only', async () => {
    const saved = await service.save('Weekly: review?', '# {{title}}\n')
    expect(saved.id).toBe(`user:${saved.name}.md`)
    expect(saved.name).not.toMatch(/[:?]/)
    const list = await service.list('en')
    expect(list.find((item) => item.id === saved.id)?.content).toBe('# {{title}}\n')
    await expect(service.delete('builtin:meeting')).rejects.toMatchObject({ code: 'READ_ONLY' })
    await expect(service.delete('user:../evil.md')).rejects.toMatchObject({ code: 'INVALID' })
    await service.delete(saved.id)
    expect((await service.list('en')).some((item) => item.id === saved.id)).toBe(false)
  })

  it('renders the template variables', () => {
    const now = new Date(2026, 10, 29, 14, 5)
    const output = renderTemplate('# {{ title }} — {{project}}\n{{date}} {{time}} {{unknown}}', {
      title: 'Kickoff',
      project: 'Aurora',
      now,
      locale: 'en'
    })
    expect(output).toContain('# Kickoff — Aurora')
    expect(output).toContain('November 29, 2026')
    expect(output).toContain('{{unknown}}')
  })
})
