import type { Locale } from '@shared/schemas/settings'
import type { Task } from '@shared/schemas/tasks'

/* Texts of the quick task notifications (kept free of Electron imports for the unit tests). */

type LabelKey = 'title' | 'body' | 'manyTitle' | 'manyBody'

const LABELS: Record<Locale, Record<LabelKey, string>> = {
  en: {
    title: 'Time is up: "{title}"',
    body: 'The {minutes}-minute quick task went back to To do with low priority.',
    manyTitle: 'Time is up for {count} quick tasks',
    manyBody: 'They went back to To do with low priority.'
  },
  'pt-BR': {
    title: 'O tempo acabou: "{title}"',
    body: 'A tarefa rápida de {minutes} minutos voltou para A fazer com prioridade baixa.',
    manyTitle: 'O tempo acabou para {count} tarefas rápidas',
    manyBody: 'Elas voltaram para A fazer com prioridade baixa.'
  }
}

/** One notification per task up to this many; more expired at once become a single summary. */
const MAX_SEPARATE = 3

const format = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match
  )

export interface TimerNotice {
  title: string
  body: string
}

/** Texts of the Windows notifications for quick tasks whose time ran out. */
export function timerNotices(tasks: Pick<Task, 'title' | 'quickMinutes'>[], locale: Locale) {
  const labels = LABELS[locale]
  if (tasks.length > MAX_SEPARATE) {
    return [
      {
        title: format(labels.manyTitle, { count: tasks.length }),
        body: labels.manyBody
      }
    ]
  }
  return tasks.map((task): TimerNotice => ({
    title: format(labels.title, { title: task.title }),
    body: format(labels.body, { minutes: task.quickMinutes ?? '' })
  }))
}
