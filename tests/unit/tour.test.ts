import { describe, expect, it } from 'vitest'
import { timerNotices } from '@main/window/timer-notices'
import { placeCard } from '@/lib/tour-placement'
import { TOUR_STEPS } from '@/modules/onboarding/tour-steps'
import { en } from '@/i18n/en'
import { ptBR } from '@/i18n/pt-BR'

const viewport = { width: 1280, height: 800 }
const card = { width: 340, height: 200 }

describe('placeCard', () => {
  it('centres the card when there is no target', () => {
    expect(placeCard(null, card, viewport)).toEqual({ top: 300, left: 470 })
  })

  it('uses the preferred side when the card fits there', () => {
    const navigation = { top: 80, left: 10, width: 220, height: 160 }
    expect(placeCard(navigation, card, viewport, 'right')).toEqual({ top: 80, left: 244 })
  })

  it('falls back to another side and stays inside the window', () => {
    const nearBottomRight = { top: 700, left: 1100, width: 120, height: 32 }
    const position = placeCard(nearBottomRight, card, viewport, 'bottom')
    // No room below: it goes above the target, pulled back inside the right edge.
    expect(position.top).toBe(700 - 14 - 200)
    expect(position.left + card.width).toBeLessThanOrEqual(viewport.width - 12)
  })

  it('floats over a target that fills the window', () => {
    const board = { top: 0, left: 0, width: 1280, height: 800 }
    expect(placeCard(board, card, viewport, 'top')).toEqual({ top: 588, left: 928 })
  })
})

describe('tour steps', () => {
  it('have unique ids and texts in both languages', () => {
    expect(new Set(TOUR_STEPS.map((step) => step.id)).size).toBe(TOUR_STEPS.length)
    for (const step of TOUR_STEPS) {
      for (const key of [step.title, step.body]) {
        expect(en[key]).toBeTruthy()
        expect(ptBR[key]).toBeTruthy()
      }
    }
  })
})

describe('timer notifications', () => {
  it('say which quick task ended, or summarise many at once', () => {
    expect(timerNotices([{ title: 'Write report', quickMinutes: 15 }], 'en')).toEqual([
      {
        title: 'Time is up: "Write report"',
        body: 'The 15-minute quick task went back to To do with low priority.'
      }
    ])
    const many = Array.from({ length: 4 }, (_, index) => ({
      title: `Task ${index}`,
      quickMinutes: 30
    }))
    expect(timerNotices(many, 'pt-BR')).toEqual([
      {
        title: 'O tempo acabou para 4 tarefas rápidas',
        body: 'Elas voltaram para A fazer com prioridade baixa.'
      }
    ])
  })
})
