import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, type DatabaseHandle } from '@main/database/client'
import { ProjectRepository } from '@main/repositories/project-repository'
import { NoteRepository } from '@main/repositories/note-repository'
import { TaskRepository } from '@main/repositories/task-repository'
import { ProjectService } from '@main/services/projects/project-service'
import { NotePaths } from '@main/services/notes/note-paths'
import {
  TaskService,
  localToday,
  placeByPriority,
  timerOnStatusChange
} from '@main/services/tasks/task-service'
import { buildDataPaths, ensureDataDirectories } from '@main/services/storage/data-paths'

let root: string
let db: DatabaseHandle
let tasks: TaskService
let projects: ProjectService

const TODAY = '2026-11-29'
const TOMORROW = '2026-11-30'

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'notely-tasks-'))
  const dataPaths = buildDataPaths(root)
  await ensureDataDirectories(dataPaths)
  db = openDatabase({ path: ':memory:' })
  const projectRepo = new ProjectRepository(db.db)
  const noteRepo = new NoteRepository(db.db)
  projects = new ProjectService(projectRepo, noteRepo, new NotePaths(dataPaths))
  tasks = new TaskService(new TaskRepository(db.db), projectRepo, noteRepo)
})

afterEach(async () => {
  db.close()
  await fs.rm(root, { recursive: true, force: true })
})

describe('task service', () => {
  it('sends tasks without a project to General once it exists', async () => {
    // Without the General project a task can still have no project.
    expect(tasks.create({ title: 'Loose', scheduledDate: TODAY }).projectId).toBeNull()

    const general = await projects.ensureGeneral('General')
    const created = tasks.create({ title: 'Default home', scheduledDate: TODAY })
    expect(created.projectId).toBe(general.id)

    const other = await projects.create({ name: 'P' })
    const moved = tasks.create({ title: 'Elsewhere', projectId: other.id, scheduledDate: TODAY })
    expect(tasks.update({ id: moved.id, patch: { projectId: null } }).projectId).toBe(general.id)
    expect(tasks.duplicate(created.id).projectId).toBe(general.id)

    // Older tasks without a project are adopted (at startup and with the daily carry-over).
    expect(tasks.adoptOrphans()).toBe(1)
    expect(tasks.list({ projectId: general.id, limit: 100 })).toHaveLength(4)
    expect(tasks.adoptOrphans()).toBe(0)
  })

  it('creates tasks with sequential order per day and lists them', () => {
    const a = tasks.create({ title: 'First', scheduledDate: TODAY })
    const b = tasks.create({ title: 'Second', scheduledDate: TODAY })
    tasks.create({ title: 'Elsewhere', scheduledDate: TOMORROW })
    const list = tasks.list({ date: TODAY, limit: 100 })
    expect(list.map((task) => task.id)).toEqual([a.id, b.id])
    expect(list[0].status).toBe('pending')
  })

  it('places new tasks by priority, high first, keeping the manual order inside a level', () => {
    const low = tasks.create({ title: 'Low', scheduledDate: TODAY, priority: 'low' })
    const plain = tasks.create({ title: 'Plain', scheduledDate: TODAY })
    const high = tasks.create({ title: 'High', scheduledDate: TODAY, priority: 'high' })
    const medium = tasks.create({ title: 'Medium', scheduledDate: TODAY, priority: 'medium' })
    const high2 = tasks.create({ title: 'High 2', scheduledDate: TODAY, priority: 'high' })
    const titles = () => tasks.list({ date: TODAY, limit: 100 }).map((task) => task.title)
    expect(titles()).toEqual(['High', 'High 2', 'Medium', 'Low', 'Plain'])
    expect([low.id, plain.id, high.id, medium.id, high2.id]).toHaveLength(5)

    // Changing a priority re-places the task among the open ones; completed tasks do not move.
    tasks.toggle(high.id)
    tasks.update({ id: plain.id, patch: { priority: 'high' } })
    expect(titles()).toEqual(['High', 'High 2', 'Plain', 'Medium', 'Low'])
    tasks.update({ id: plain.id, patch: { priority: null } })
    expect(titles()).toEqual(['High', 'High 2', 'Medium', 'Low', 'Plain'])
  })

  it('computes the priority placement without touching completed tasks', () => {
    const row = (id: string, priority: 'high' | 'medium' | 'low' | null, done = false) => ({
      id,
      priority,
      status: done ? ('completed' as const) : ('pending' as const)
    })
    const day = [row('a', 'high'), row('b', null), row('done', 'high', true)]
    expect(placeByPriority(day, row('new', 'medium'))).toEqual(['a', 'new', 'b', 'done'])
    expect(placeByPriority(day, row('new', 'high'))).toEqual(['a', 'new', 'b', 'done'])
    expect(placeByPriority(day, row('new', null))).toEqual(['a', 'b', 'new', 'done'])
    expect(placeByPriority([row('done', null, true)], row('new', 'low'))).toEqual(['done', 'new'])
    expect(placeByPriority([], row('new', 'low'))).toEqual(['new'])
  })

  it('toggles completion and tracks completedAt', () => {
    const task = tasks.create({ title: 'Do it', scheduledDate: TODAY })
    const done = tasks.toggle(task.id)
    expect(done.status).toBe('completed')
    expect(done.completedAt).not.toBeNull()
    const undone = tasks.toggle(task.id)
    expect(undone.status).toBe('pending')
    expect(undone.completedAt).toBeNull()
  })

  it('updates fields, validates relations and reschedules', async () => {
    const project = await projects.create({ name: 'P' })
    const task = tasks.create({ title: 'Plan', scheduledDate: TODAY })
    const updated = tasks.update({
      id: task.id,
      patch: {
        title: 'Plan sprint',
        description: 'details',
        projectId: project.id,
        scheduledDate: TOMORROW
      }
    })
    expect(updated).toMatchObject({
      title: 'Plan sprint',
      description: 'details',
      projectId: project.id,
      scheduledDate: TOMORROW
    })
    expect(tasks.list({ projectId: project.id, limit: 10 })).toHaveLength(1)
    expect(() => tasks.update({ id: task.id, patch: { projectId: 'missing' } })).toThrow(
      /Project not found/
    )
    expect(() => tasks.create({ title: 'x', scheduledDate: TODAY, noteId: 'missing' })).toThrow(
      /Note not found/
    )
  })

  it('reorders, duplicates right after the source and deletes', () => {
    const a = tasks.create({ title: 'A', scheduledDate: TODAY })
    const b = tasks.create({ title: 'B', scheduledDate: TODAY })
    const c = tasks.create({ title: 'C', scheduledDate: TODAY })
    tasks.reorder(TODAY, [c.id, a.id, b.id])
    expect(tasks.list({ date: TODAY, limit: 10 }).map((task) => task.title)).toEqual([
      'C',
      'A',
      'B'
    ])
    const copy = tasks.duplicate(a.id)
    expect(tasks.list({ date: TODAY, limit: 10 }).map((task) => task.title)).toEqual([
      'C',
      'A',
      'A',
      'B'
    ])
    expect(copy.status).toBe('pending')
    tasks.delete(copy.id)
    expect(tasks.list({ date: TODAY, limit: 10 })).toHaveLength(3)
    expect(() => tasks.delete(copy.id)).toThrow(/not found/)
  })

  it('duplicates onto another day as a Doing task placed by priority', async () => {
    const project = await projects.create({ name: 'Backlog' })
    const todo = tasks.create({
      title: 'Later',
      projectId: project.id,
      scheduledDate: TODAY,
      priority: 'high'
    })
    tasks.update({ id: todo.id, patch: { status: 'todo' } })
    tasks.create({ title: 'Tomorrow low', scheduledDate: TOMORROW, priority: 'low' })
    const copy = tasks.duplicate(todo.id, TOMORROW)
    expect(copy).toMatchObject({ scheduledDate: TOMORROW, status: 'pending', priority: 'high' })
    expect(tasks.list({ date: TOMORROW, limit: 10 }).map((task) => task.title)).toEqual([
      'Later',
      'Tomorrow low'
    ])
    // The source is untouched and a same-day target behaves like the plain duplicate.
    expect(tasks.get(todo.id)?.status).toBe('todo')
    expect(tasks.duplicate(todo.id, TODAY).status).toBe('todo')
  })

  it('moves the cards of a column to another day and clears completed ones', async () => {
    const project = await projects.create({ name: 'Column' })
    const waiting = tasks.create({ title: 'Waiting', scheduledDate: TOMORROW })
    const a = tasks.create({ title: 'Pending', scheduledDate: TODAY })
    const c = tasks.create({ title: 'Pending 2', scheduledDate: TODAY })
    const b = tasks.create({ title: 'Done', scheduledDate: TODAY })
    tasks.toggle(b.id)
    const todo = tasks.create({
      title: 'To do',
      projectId: project.id,
      scheduledDate: TODAY,
      status: 'todo'
    })
    // Completed tasks never move; the others keep their status and order, after the target's.
    expect(tasks.reschedule([c.id, a.id, b.id], TOMORROW)).toBe(2)
    expect(tasks.list({ date: TOMORROW, limit: 10 }).map((task) => task.id)).toEqual([
      waiting.id,
      a.id,
      c.id
    ])
    expect(tasks.get(b.id).scheduledDate).toBe(TODAY)
    expect(tasks.reschedule([todo.id], TOMORROW)).toBe(1)
    expect(tasks.get(todo.id)).toMatchObject({ status: 'todo', scheduledDate: TOMORROW })
    expect(tasks.list({ status: 'todo', date: TODAY, limit: 10 })).toHaveLength(0)
    expect(tasks.list({ status: 'todo', date: TOMORROW, limit: 10 })).toHaveLength(1)
    expect(tasks.clearCompleted(TODAY)).toBe(1)
    expect(tasks.list({ date: TODAY, limit: 10 })).toHaveLength(0)
  })

  it('carries unfinished tasks from past days over to today, oldest first', () => {
    const today = tasks.create({ title: 'Today', scheduledDate: TODAY })
    const older = tasks.create({ title: 'Older', scheduledDate: '2026-11-20' })
    const yesterday = tasks.create({ title: 'Yesterday', scheduledDate: '2026-11-28' })
    const done = tasks.create({ title: 'Done yesterday', scheduledDate: '2026-11-28' })
    tasks.toggle(done.id)
    const future = tasks.create({ title: 'Tomorrow', scheduledDate: TOMORROW })

    expect(tasks.carryOver(TODAY)).toBe(2)
    expect(tasks.list({ date: TODAY, limit: 10 }).map((task) => task.title)).toEqual([
      'Today',
      'Older',
      'Yesterday'
    ])
    expect(tasks.get(today.id).scheduledDate).toBe(TODAY)
    expect(tasks.get(older.id).status).toBe('pending')
    expect(tasks.get(yesterday.id).scheduledDate).toBe(TODAY)
    // Completed tasks stay on their day (history) and future tasks are untouched.
    expect(tasks.get(done.id).scheduledDate).toBe('2026-11-28')
    expect(tasks.get(future.id).scheduledDate).toBe(TOMORROW)
    expect(tasks.summary(TODAY).overdue).toBe(0)
    expect(tasks.carryOver(TODAY)).toBe(0)
  })

  it('summarises today and overdue tasks and lists days with tasks', () => {
    tasks.create({ title: 'Old', scheduledDate: '2026-11-20' })
    tasks.create({ title: 'Now', scheduledDate: TODAY })
    const done = tasks.create({ title: 'Done', scheduledDate: TODAY })
    tasks.toggle(done.id)
    tasks.create({ title: 'Later', scheduledDate: TOMORROW })
    expect(tasks.summary(TODAY)).toEqual({
      pendingToday: 1,
      completedToday: 1,
      overdue: 1,
      openByProject: {}
    })
    expect(tasks.history(TODAY)).toEqual(['2026-11-20'])
    expect(tasks.upcoming(TODAY)).toEqual([TODAY, TOMORROW])
  })

  it('keeps "to do" tasks out of the day views and inside their project', async () => {
    const project = await projects.create({ name: 'Backlog' })
    const doing = tasks.create({ title: 'Doing', projectId: project.id, scheduledDate: TODAY })
    const later = tasks.create({ title: 'Later', projectId: project.id, scheduledDate: TODAY })
    const todo = tasks.update({ id: later.id, patch: { status: 'todo' } })
    expect(todo.status).toBe('todo')
    expect(todo.completedAt).toBeNull()
    expect(tasks.list({ date: TODAY, limit: 100 }).map((task) => task.id)).toEqual([doing.id])
    expect(tasks.list({ projectId: project.id, limit: 100 })).toHaveLength(2)
    // Open today counts "To do" too (the sidebar badge).
    expect(tasks.summary(TODAY)).toEqual({
      pendingToday: 2,
      completedToday: 0,
      overdue: 0,
      openByProject: { [project.id]: 2 }
    })
    // To-do tasks from past days follow to today, still "To do", and do not count as history.
    const old = tasks.create({ title: 'Old', projectId: project.id, scheduledDate: '2026-11-20' })
    tasks.update({ id: old.id, patch: { status: 'todo' } })
    expect(tasks.carryOver(TODAY)).toBe(1)
    expect(tasks.get(old.id)).toMatchObject({ status: 'todo', scheduledDate: TODAY })
    expect(tasks.history(TODAY)).toEqual([])
    // Duplicating keeps it in "To do"; checking it completes it.
    expect(tasks.duplicate(todo.id).status).toBe('todo')
    expect(tasks.toggle(todo.id).status).toBe('completed')
    // Back to "Doing" lands at the end of the chosen day.
    const back = tasks.update({ id: old.id, patch: { status: 'pending', scheduledDate: TODAY } })
    expect(tasks.list({ date: TODAY, limit: 100 }).at(-1)?.id).toBe(back.id)
  })

  it('lists the "to do" backlog of every project for the Daily Tasks board', async () => {
    const alpha = await projects.create({ name: 'Alpha' })
    const beta = await projects.create({ name: 'Beta' })
    const first = tasks.create({
      title: 'First idea',
      projectId: alpha.id,
      scheduledDate: '2026-11-20',
      status: 'todo'
    })
    expect(first.status).toBe('todo')
    const moved = tasks.create({ title: 'Second idea', projectId: beta.id, scheduledDate: TODAY })
    tasks.update({ id: moved.id, patch: { status: 'todo' } })
    tasks.create({ title: 'Doing today', projectId: alpha.id, scheduledDate: TODAY })

    // Oldest first, whatever the project or the day; the day list still leaves them out.
    expect(tasks.list({ status: 'todo', limit: 100 }).map((task) => task.title)).toEqual([
      'First idea',
      'Second idea'
    ])
    expect(tasks.list({ date: TODAY, limit: 100 }).map((task) => task.title)).toEqual([
      'Doing today'
    ])
    // The board lists the "To do" of one day.
    expect(tasks.list({ status: 'todo', date: TODAY, limit: 100 }).map((t) => t.title)).toEqual([
      'Second idea'
    ])
    // Pulling one onto a day makes it "Doing" there.
    tasks.update({ id: first.id, patch: { status: 'pending', scheduledDate: TODAY } })
    expect(tasks.list({ status: 'todo', limit: 100 })).toHaveLength(1)
    expect(tasks.list({ date: TODAY, limit: 100 }).at(-1)?.id).toBe(first.id)
  })

  it('creates a "to do" task only when it can have a project', async () => {
    // Without the General project there is nowhere to keep a backlog task.
    expect(() => tasks.create({ title: 'Nowhere', scheduledDate: TODAY, status: 'todo' })).toThrow(
      /project/
    )
    const general = await projects.ensureGeneral('General')
    const todo = tasks.create({ title: 'Someday', scheduledDate: TODAY, status: 'todo' })
    expect(todo.projectId).toBe(general.id)
    expect(todo.status).toBe('todo')
  })

  it('never leaves a "to do" task without a project', async () => {
    const loose = tasks.create({ title: 'Loose', scheduledDate: TODAY })
    expect(() => tasks.update({ id: loose.id, patch: { status: 'todo' } })).toThrow(/project/)
    const project = await projects.create({ name: 'P' })
    const todo = tasks.create({ title: 'Todo', projectId: project.id, scheduledDate: TODAY })
    tasks.update({ id: todo.id, patch: { status: 'todo' } })
    expect(tasks.update({ id: todo.id, patch: { projectId: null } }).status).toBe('pending')
  })

  it('formats the local day', () => {
    expect(localToday(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('quick tasks', () => {
  const MINUTE = 60_000

  it('starts a quick task in "Doing" with its timer running, above every priority', async () => {
    await projects.ensureGeneral('General')
    tasks.create({ title: 'High', scheduledDate: TODAY, priority: 'high' })
    const before = Date.now()
    const quick = tasks.create({
      title: 'Quick',
      scheduledDate: TODAY,
      status: 'todo',
      quickMinutes: 15
    })
    expect(quick.status).toBe('pending')
    expect(quick.quickMinutes).toBe(15)
    expect(quick.timerEndsAt).toBeGreaterThanOrEqual(before + 15 * MINUTE)
    expect(quick.timerRemainingMs).toBeNull()
    expect(tasks.list({ date: TODAY, limit: 100 }).map((task) => task.title)).toEqual([
      'Quick',
      'High'
    ])
  })

  it('pauses, resumes, gives minutes back and stops the timer', async () => {
    await projects.ensureGeneral('General')
    const now = 1_000_000
    const task = tasks.create({ title: 'Focus', scheduledDate: TODAY })
    const started = tasks.timer({ id: task.id, action: 'start', minutes: 30 }, now)
    expect(started.timerEndsAt).toBe(now + 30 * MINUTE)

    const paused = tasks.timer({ id: task.id, action: 'pause' }, now + 10 * MINUTE)
    expect(paused.timerEndsAt).toBeNull()
    expect(paused.timerRemainingMs).toBe(20 * MINUTE)

    // +1 minute while paused adds to the time left; resuming counts from the new moment.
    tasks.timer({ id: task.id, action: 'add-minute' }, now + 12 * MINUTE)
    const resumed = tasks.timer({ id: task.id, action: 'resume' }, now + 15 * MINUTE)
    expect(resumed.timerEndsAt).toBe(now + 15 * MINUTE + 21 * MINUTE)
    const extended = tasks.timer({ id: task.id, action: 'add-minute' }, now + 16 * MINUTE)
    expect(extended.timerEndsAt).toBe(now + 37 * MINUTE)

    const stopped = tasks.timer({ id: task.id, action: 'stop' })
    expect(stopped.quickMinutes).toBeNull()
    expect(stopped.timerEndsAt).toBeNull()
  })

  it('sends a quick task whose time ran out back to "To do" with low priority', async () => {
    await projects.ensureGeneral('General')
    const quick = tasks.create({
      title: 'Late',
      scheduledDate: TODAY,
      priority: 'high',
      quickMinutes: 15
    })
    expect(tasks.nextTimerEnd()).toBe(quick.timerEndsAt)
    expect(tasks.expireTimers(quick.timerEndsAt! - 1)).toHaveLength(0)
    const [expired] = tasks.expireTimers(quick.timerEndsAt!)
    expect(expired.id).toBe(quick.id)
    expect(expired.status).toBe('todo')
    expect(expired.priority).toBe('low')
    expect(expired.quickMinutes).toBeNull()
    expect(tasks.nextTimerEnd()).toBeNull()
  })

  it('ends the timer on completion and pauses it when moved to "To do"', async () => {
    await projects.ensureGeneral('General')
    const a = tasks.create({ title: 'A', scheduledDate: TODAY, quickMinutes: 45 })
    const b = tasks.create({ title: 'B', scheduledDate: TODAY, quickMinutes: 60 })
    const done = tasks.update({ id: a.id, patch: { status: 'completed' } })
    expect(done.quickMinutes).toBeNull()
    expect(done.timerEndsAt).toBeNull()
    const moved = tasks.update({ id: b.id, patch: { status: 'todo' } })
    expect(moved.quickMinutes).toBe(60)
    expect(moved.timerEndsAt).toBeNull()
    expect(moved.timerRemainingMs).toBeGreaterThan(59 * MINUTE)
    // A paused task never expires.
    expect(tasks.expireTimers(Date.now() + 2 * 60 * MINUTE)).toHaveLength(0)
    expect(
      timerOnStatusChange(
        { quickMinutes: null, timerEndsAt: null, timerRemainingMs: null },
        'completed',
        0
      )
    ).toEqual({})
  })

  it('ranks quick tasks above high priority when placing', () => {
    const day = [
      { id: 'q', priority: null, status: 'pending' as const, quickMinutes: 15 },
      { id: 'h', priority: 'high' as const, status: 'pending' as const, quickMinutes: null }
    ]
    // A new quick task goes after the other quick tasks, before every priority.
    expect(
      placeByPriority(day, { id: 'q2', priority: null, status: 'pending', quickMinutes: 30 })
    ).toEqual(['q', 'q2', 'h'])
    // A high task goes after the quick ones and the other high tasks.
    expect(
      placeByPriority(day, { id: 'h2', priority: 'high', status: 'pending', quickMinutes: null })
    ).toEqual(['q', 'h', 'h2'])
  })

  it('puts excited tasks above quick ones and boring, then blocked ones last', async () => {
    await projects.ensureGeneral('General')
    const high = tasks.create({ title: 'High', scheduledDate: TODAY, priority: 'high' })
    const quick = tasks.create({ title: 'Quick', scheduledDate: TODAY, quickMinutes: 15 })
    const blocked = tasks.create({
      title: 'Blocked',
      scheduledDate: TODAY,
      priority: 'high',
      mood: 'blocked'
    })
    const boring = tasks.create({ title: 'Boring', scheduledDate: TODAY, mood: 'boring' })
    const plain = tasks.create({ title: 'Plain', scheduledDate: TODAY })
    expect(blocked.mood).toBe('blocked')
    const order = () =>
      tasks
        .list({ date: TODAY, limit: 100 })
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((task) => task.title)
    expect(order()).toEqual(['Quick', 'High', 'Plain', 'Boring', 'Blocked'])
    // Marking a low task as exciting sends it above the quick one.
    const excited = tasks.update({ id: plain.id, patch: { mood: 'excited' } })
    expect(excited.mood).toBe('excited')
    expect(order()).toEqual(['Plain', 'Quick', 'High', 'Boring', 'Blocked'])
    // Clearing the mood brings it back among the regular tasks.
    tasks.update({ id: plain.id, patch: { mood: null } })
    expect(order()).toEqual(['Quick', 'High', 'Plain', 'Boring', 'Blocked'])
    // A copy keeps the mood.
    expect(tasks.duplicate(boring.id, TOMORROW).mood).toBe('boring')
    expect([high.mood, quick.mood]).toEqual([null, null])
  })

  it('counts open and completed tasks per day for the calendar', async () => {
    await projects.ensureGeneral('General')
    tasks.create({ title: 'Todo', scheduledDate: TODAY, status: 'todo' })
    const doing = tasks.create({ title: 'Doing', scheduledDate: TODAY })
    tasks.toggle(doing.id)
    tasks.create({ title: 'Next', scheduledDate: TOMORROW })
    tasks.create({ title: 'Outside', scheduledDate: '2026-12-31' })
    expect(tasks.calendar(TODAY, TOMORROW)).toEqual([
      { date: TODAY, open: 1, completed: 1 },
      { date: TOMORROW, open: 1, completed: 0 }
    ])
  })
})
