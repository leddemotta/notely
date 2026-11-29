import { describe, expect, it } from 'vitest'
import { en } from '@/i18n/en'
import { ptBR } from '@/i18n/pt-BR'
import { translate } from '@/i18n/translate'

describe('i18n dictionaries', () => {
  it('pt-BR covers every English key with a non-empty string', () => {
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(typeof ptBR[key], key).toBe('string')
      expect(ptBR[key].trim().length, key).toBeGreaterThan(0)
    }
  })

  it('pt-BR has no keys that English lacks', () => {
    for (const key of Object.keys(ptBR)) expect(key in en, key).toBe(true)
  })

  it('keeps the same placeholders in both languages', () => {
    const placeholders = (value: string) => (value.match(/\{\w+\}/g) ?? []).sort()
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(placeholders(ptBR[key]), key).toEqual(placeholders(en[key]))
    }
  })

  it('interpolates variables and falls back to English', () => {
    expect(translate('en', 'tasks.progressValue', { done: 2, total: 6 })).toBe('2 of 6 done')
    expect(translate('pt-BR', 'tasks.progressValue', { done: 2, total: 6 })).toBe(
      '2 de 6 concluídas'
    )
    expect(translate('pt-BR', 'nav.tasks')).toBe('Tarefas do Dia')
    expect(translate('en', 'common.phase', { n: 3 })).toBe('Phase 3')
  })
})
