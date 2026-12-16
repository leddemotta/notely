import { describe, expect, it } from 'vitest'
import { moodTier, pinByMood, taskRank } from '@shared/utils/task-order'
import type { TaskMood, TaskPriority, TaskStatus } from '@shared/schemas/tasks'

const task = (
  id: string,
  options: {
    mood?: TaskMood | null
    priority?: TaskPriority | null
    quickMinutes?: number | null
    status?: TaskStatus
  } = {}
) => ({
  id,
  mood: options.mood ?? null,
  priority: options.priority ?? null,
  quickMinutes: options.quickMinutes ?? null,
  status: options.status ?? ('pending' as TaskStatus)
})

describe('task order', () => {
  it('ranks excited > quick > priority > boring > blocked', () => {
    const ranks = [
      taskRank(task('e', { mood: 'excited' })),
      taskRank(task('q', { quickMinutes: 15 })),
      taskRank(task('h', { priority: 'high' })),
      taskRank(task('n')),
      taskRank(task('b', { mood: 'boring', priority: 'high' })),
      taskRank(task('x', { mood: 'blocked', priority: 'high', quickMinutes: 30 }))
    ]
    expect([...ranks].sort((a, b) => b - a)).toEqual(ranks)
    expect(new Set(ranks).size).toBe(ranks.length)
  })

  it('keeps the priority order inside a mood group', () => {
    expect(taskRank(task('a', { mood: 'boring', priority: 'high' }))).toBeGreaterThan(
      taskRank(task('b', { mood: 'boring', priority: 'low' }))
    )
  })

  it('ignores the mood of done tasks', () => {
    expect(moodTier(task('d', { mood: 'excited', status: 'completed' }))).toBe(moodTier(task('n')))
  })

  it('pins mood groups and quick tasks, keeping the given order inside each group', () => {
    const list = [
      task('n1'),
      task('blocked', { mood: 'blocked' }),
      task('boring', { mood: 'boring' }),
      task('q', { quickMinutes: 15 }),
      task('e1', { mood: 'excited' }),
      task('n2'),
      task('eq', { mood: 'excited', quickMinutes: 30 }),
      task('e2', { mood: 'excited' })
    ]
    expect(pinByMood(list).map((item) => item.id)).toEqual([
      'eq',
      'e1',
      'e2',
      'q',
      'n1',
      'n2',
      'boring',
      'blocked'
    ])
  })
})
