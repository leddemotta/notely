import type { TaskMood } from '@shared/schemas/tasks'
import type { Translate } from '@/i18n'
import type { MessageKey } from '@/i18n/en'

export const MOOD_EMOJI: Record<TaskMood, string> = {
  excited: '🤩',
  boring: '😒',
  blocked: '🫤'
}

export const MOOD_KEYS: Record<TaskMood, MessageKey> = {
  excited: 'mood.excited',
  boring: 'mood.boring',
  blocked: 'mood.blocked'
}

/** What each mood does to the task's place, shown under the option in menus. */
export const MOOD_HINT_KEYS: Record<TaskMood, MessageKey> = {
  excited: 'mood.excitedHint',
  boring: 'mood.boringHint',
  blocked: 'mood.blockedHint'
}

export const MOOD_OPTIONS: Array<TaskMood | null> = [null, 'excited', 'boring', 'blocked']

export function moodLabel(t: Translate, mood: TaskMood | null): string {
  return mood ? t(MOOD_KEYS[mood]) : t('mood.none')
}
