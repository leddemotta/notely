import { create } from 'zustand'
import type {
  CreateTaskInput,
  Task,
  TaskStatus,
  TaskSummary,
  UpdateTaskInput
} from '@shared/schemas/tasks'
import { notely } from '@/lib/notely-api'
import { todayIso } from '@/lib/format'

interface TasksState {
  day: string
  tasks: Task[]
  loading: boolean
  error: string | null
  summary: TaskSummary
  days: { past: string[]; upcoming: string[] }
  projectTasks: Record<string, Task[]>
  /** "To do" tasks of every project: the first column of the Daily Tasks board. */
  backlog: Task[]

  setDay: (day: string) => Promise<void>
  load: () => Promise<void>
  loadSummary: () => Promise<void>
  /** Brings unfinished tasks from past days to today; they stay there until completed. */
  carryOver: () => Promise<void>
  loadDays: () => Promise<void>
  loadProject: (projectId: string) => Promise<void>
  loadBacklog: () => Promise<void>
  create: (input: CreateTaskInput) => Promise<Task>
  update: (input: UpdateTaskInput) => Promise<Task>
  toggle: (id: string) => Promise<void>
  remove: (id: string) => Promise<void>
  /** Copies a task, on its day (right after it) or onto another day. */
  duplicate: (id: string, day?: string) => Promise<Task>
  reorder: (orderedIds: string[]) => Promise<void>
  /** Moves a task to another day; a "To do" task scheduled on a day becomes "Doing". */
  moveToDay: (id: string, day: string) => Promise<void>
  /**
   * Changes the status right away (the board moves the card) and saves it. A task leaving "To do"
   * lands on `day` (today by default); "To do" takes it off the day into the backlog.
   */
  setStatus: (id: string, status: TaskStatus, day?: string) => Promise<Task>
  movePending: (to: string) => Promise<number>
  clearCompleted: () => Promise<number>
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const useTasksStore = create<TasksState>((set, get) => {
  /** Brings unfinished tasks from past days to today (they stay there until completed). */
  const carryOver = async () => {
    try {
      await notely.tasks.carryOver({ today: todayIso() })
    } catch {
      // not fatal: the tasks stay on their original day
    }
  }

  /** Finds a task in the loaded day, the backlog or any loaded project list. */
  const findTask = (id: string): Task | undefined =>
    get().tasks.find((task) => task.id === id) ??
    get().backlog.find((task) => task.id === id) ??
    Object.values(get().projectTasks)
      .flat()
      .find((task) => task.id === id)

  /** Refreshes the current day, the summary and any loaded project lists after a mutation. */
  const refreshAll = async (projectIds: Array<string | null | undefined> = []) => {
    await Promise.all([
      get().load(),
      get().loadSummary(),
      get().loadBacklog(),
      ...Object.keys(get().projectTasks)
        .filter((id) => projectIds.length === 0 || projectIds.includes(id))
        .map((id) => get().loadProject(id))
    ])
  }

  return {
    day: todayIso(),
    tasks: [],
    loading: false,
    error: null,
    summary: { pendingToday: 0, completedToday: 0, overdue: 0, openByProject: {} },
    days: { past: [], upcoming: [] },
    projectTasks: {},
    backlog: [],

    setDay: async (day) => {
      set({ day })
      await get().load()
    },

    load: async () => {
      const { day } = get()
      set({ loading: true, error: null })
      try {
        if (day === todayIso()) await carryOver()
        const tasks = await notely.tasks.list({ date: day })
        if (get().day === day) set({ tasks, loading: false })
      } catch (error) {
        set({ loading: false, error: message(error) })
      }
    },

    carryOver,

    loadSummary: async () => {
      try {
        set({ summary: await notely.tasks.summary({ today: todayIso() }) })
      } catch {
        // keep the previous summary
      }
    },

    loadDays: async () => {
      try {
        set({ days: await notely.tasks.days({ today: todayIso() }) })
      } catch {
        // ignore
      }
    },

    loadProject: async (projectId) => {
      try {
        const tasks = await notely.tasks.list({ projectId })
        set((state) => ({ projectTasks: { ...state.projectTasks, [projectId]: tasks } }))
      } catch {
        // ignore
      }
    },

    loadBacklog: async () => {
      try {
        set({ backlog: await notely.tasks.list({ status: 'todo' }) })
      } catch {
        // keep the previous backlog
      }
    },

    create: async (input) => {
      const task = await notely.tasks.create(input)
      await refreshAll([task.projectId])
      return task
    },

    update: async (input) => {
      const before = findTask(input.id)
      const task = await notely.tasks.update(input)
      await refreshAll([before?.projectId, task.projectId])
      return task
    },

    toggle: async (id) => {
      // Optimistic flip, then reconcile with the main process.
      set((state) => ({
        tasks: state.tasks.map((task) =>
          task.id === id
            ? { ...task, status: task.status === 'completed' ? 'pending' : 'completed' }
            : task
        )
      }))
      try {
        const task = await notely.tasks.toggle({ id })
        set((state) => ({ tasks: state.tasks.map((item) => (item.id === id ? task : item)) }))
        await refreshAll([task.projectId])
      } catch (error) {
        await get().load()
        throw error
      }
    },

    remove: async (id) => {
      const before = findTask(id)
      await notely.tasks.delete({ id })
      await refreshAll([before?.projectId])
    },

    duplicate: async (id, day) => {
      const task = await notely.tasks.duplicate({ id, scheduledDate: day })
      await refreshAll([task.projectId])
      if (day) void get().loadDays()
      return task
    },

    reorder: async (orderedIds) => {
      const order = new Map(orderedIds.map((id, index) => [id, index]))
      set((state) => ({
        tasks: [...state.tasks]
          .map((task) => (order.has(task.id) ? { ...task, sortOrder: order.get(task.id)! } : task))
          .sort((a, b) => a.sortOrder - b.sortOrder)
      }))
      await notely.tasks.reorder({ date: get().day, orderedIds })
    },

    moveToDay: async (id, day) => {
      const status = findTask(id)?.status === 'todo' ? 'pending' : undefined
      const task = await notely.tasks.update({ id, patch: { scheduledDate: day, status } })
      await refreshAll([task.projectId])
      void get().loadDays()
    },

    setStatus: async (id, status, day) => {
      const current = findTask(id)
      const scheduledDate =
        current?.status === 'todo' && status !== 'todo' ? (day ?? todayIso()) : undefined
      if (current) {
        // Optimistic: the card changes column at once; the refresh below reconciles the order.
        const moved: Task = {
          ...current,
          status,
          scheduledDate: scheduledDate ?? current.scheduledDate,
          sortOrder: scheduledDate ? Number.MAX_SAFE_INTEGER : current.sortOrder
        }
        set((state) => ({
          tasks: [
            ...state.tasks.filter((task) => task.id !== id),
            ...(status !== 'todo' && moved.scheduledDate === state.day ? [moved] : [])
          ].sort((a, b) => a.sortOrder - b.sortOrder),
          backlog: [
            ...state.backlog.filter((task) => task.id !== id),
            ...(status === 'todo' ? [moved] : [])
          ].sort((a, b) => a.createdAt - b.createdAt)
        }))
      }
      try {
        const task = await notely.tasks.update({ id, patch: { status, scheduledDate } })
        await refreshAll([current?.projectId, task.projectId])
        void get().loadDays()
        return task
      } catch (error) {
        await refreshAll()
        throw error
      }
    },

    movePending: async (to) => {
      const { count } = await notely.tasks.movePending({ from: get().day, to })
      await refreshAll()
      void get().loadDays()
      return count
    },

    clearCompleted: async () => {
      const { count } = await notely.tasks.clearCompleted({ date: get().day })
      await refreshAll()
      return count
    }
  }
})

/**
 * Notely lives in the tray for days, so watch for the calendar day changing: when it does, a view
 * that was showing "today" follows to the new day, and unfinished tasks are carried over.
 * Returns a disconnect function.
 */
export function connectDayRollover(intervalMs = 60_000): () => void {
  let knownToday = todayIso()
  void useTasksStore
    .getState()
    .carryOver()
    .then(() => useTasksStore.getState().loadSummary())
  const check = () => {
    const today = todayIso()
    if (today === knownToday) return
    const previous = knownToday
    knownToday = today
    const state = useTasksStore.getState()
    void state.carryOver().then(() => {
      if (useTasksStore.getState().day === previous) void state.setDay(today)
      void state.loadSummary()
      void state.loadDays()
    })
  }
  const timer = window.setInterval(check, intervalMs)
  window.addEventListener('focus', check)
  return () => {
    window.clearInterval(timer)
    window.removeEventListener('focus', check)
  }
}
