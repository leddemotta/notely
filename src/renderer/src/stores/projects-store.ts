import { create } from 'zustand'
import type { CreateProjectInput, Project, UpdateProjectInput } from '@shared/schemas/projects'
import { notely } from '@/lib/notely-api'

type Status = 'idle' | 'loading' | 'ready' | 'error'

interface ProjectsState {
  projects: Project[]
  status: Status
  error: string | null
  load: () => Promise<void>
  create: (input: CreateProjectInput) => Promise<Project>
  update: (input: UpdateProjectInput) => Promise<Project>
  /** Replaces the project's tags. */
  setTags: (id: string, tagIds: string[]) => Promise<void>
  remove: (id: string) => Promise<void>
  pickLogo: (id: string) => Promise<Project | null>
  removeLogo: (id: string) => Promise<Project>
  toggleFavorite: (id: string) => Promise<void>
  /** Refreshes one project (counts change when notes are created/deleted). */
  refresh: (id: string) => Promise<void>
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

function replaceProject(list: Project[], project: Project): Project[] {
  const exists = list.some((item) => item.id === project.id)
  const next = exists
    ? list.map((item) => (item.id === project.id ? project : item))
    : [...list, project]
  return sortProjects(next)
}

function sortProjects(list: Project[]): Project[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      a.sortOrder - b.sortOrder ||
      a.name.localeCompare(b.name)
  )
}

export const useProjectsStore = create<ProjectsState>((set, get) => ({
  projects: [],
  status: 'idle',
  error: null,

  load: async () => {
    if (get().status === 'loading') return
    set({ status: 'loading', error: null })
    try {
      const projects = await notely.projects.list({ includeArchived: true })
      set({ projects: sortProjects(projects), status: 'ready' })
    } catch (error) {
      set({ status: 'error', error: message(error) })
    }
  },

  create: async (input) => {
    const project = await notely.projects.create(input)
    set((state) => ({ projects: replaceProject(state.projects, project) }))
    return project
  },

  update: async (input) => {
    const project = await notely.projects.update(input)
    set((state) => ({ projects: replaceProject(state.projects, project) }))
    return project
  },

  setTags: async (id, tagIds) => {
    await notely.tags.set({ target: 'project', id, tagIds })
    const project = await notely.projects.get({ id })
    if (project) set((state) => ({ projects: replaceProject(state.projects, project) }))
  },

  remove: async (id) => {
    await notely.projects.delete({ id })
    set((state) => ({ projects: state.projects.filter((project) => project.id !== id) }))
  },

  pickLogo: async (id) => {
    const project = await notely.projects.pickLogo({ id })
    if (project) set((state) => ({ projects: replaceProject(state.projects, project) }))
    return project
  },

  removeLogo: async (id) => {
    const project = await notely.projects.removeLogo({ id })
    set((state) => ({ projects: replaceProject(state.projects, project) }))
    return project
  },

  toggleFavorite: async (id) => {
    const current = get().projects.find((project) => project.id === id)
    if (!current) return
    await get().update({ id, patch: { isFavorite: !current.isFavorite } })
  },

  refresh: async (id) => {
    const project = await notely.projects.get({ id })
    if (project) set((state) => ({ projects: replaceProject(state.projects, project) }))
    else set((state) => ({ projects: state.projects.filter((item) => item.id !== id) }))
  }
}))

export const useProject = (id: string | undefined) =>
  useProjectsStore((state) =>
    id ? state.projects.find((project) => project.id === id) : undefined
  )
