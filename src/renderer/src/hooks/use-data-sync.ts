import { useEffect } from 'react'
import type { DataScope } from '@shared/schemas/mcp'
import { notely } from '@/lib/notely-api'
import { useBookmarksStore } from '@/stores/bookmarks-store'
import { useMediaStore } from '@/stores/media-store'
import { useNotesStore } from '@/stores/notes-store'
import { useProjectsStore } from '@/stores/projects-store'
import { useTagsStore } from '@/stores/tags-store'
import { useTasksStore } from '@/stores/tasks-store'

/** Agents often change several things in a row: reload each list once per burst. */
const SETTLE_MS = 200

const reloaders: Record<DataScope, (projectIds: Set<string>) => void> = {
  tasks: () => {
    const state = useTasksStore.getState()
    void state.load()
    void state.loadSummary()
    for (const projectId of Object.keys(state.projectTasks)) void state.loadProject(projectId)
  },
  projects: () => void useProjectsStore.getState().load(),
  notes: (projectIds) => {
    const notes = useNotesStore.getState()
    if (notes.projectId && (projectIds.size === 0 || projectIds.has(notes.projectId))) {
      void notes.refresh()
    }
    for (const projectId of projectIds) void useProjectsStore.getState().refresh(projectId)
  },
  bookmarks: () => {
    const bookmarks = useBookmarksStore.getState()
    if (bookmarks.status !== 'idle') void bookmarks.load()
  },
  // The quick notes list listens to `quick-notes:changed`, which the main process also sends.
  'quick-notes': () => undefined,
  tags: () => void useTagsStore.getState().load(),
  // Only the projects whose Media tab was opened have a list to refresh.
  media: (projectIds) => {
    const media = useMediaStore.getState()
    for (const projectId of projectIds) {
      if (media.byProject[projectId]?.result) void media.scan(projectId)
    }
  }
}

/** Reloads what an AI agent (MCP) changed while the app is open. */
export function useDataSync(): void {
  useEffect(() => {
    const pending = new Map<DataScope, Set<string>>()
    let timer: number | null = null
    const flush = () => {
      timer = null
      for (const [scope, projectIds] of pending) reloaders[scope](projectIds)
      pending.clear()
    }
    const unsubscribe = notely.data.onChanged(({ scope, projectId }) => {
      const projectIds = pending.get(scope) ?? new Set<string>()
      if (projectId) projectIds.add(projectId)
      pending.set(scope, projectIds)
      if (timer === null) timer = window.setTimeout(flush, SETTLE_MS)
    })
    return () => {
      unsubscribe()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [])
}
