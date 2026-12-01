import { create } from 'zustand'
import type {
  MediaFileRef,
  MediaScanResult,
  MediaSource,
  MediaSourceKind,
  UpdateMediaSourceInput
} from '@shared/schemas/media'
import { notely } from '@/lib/notely-api'

type Status = 'idle' | 'loading' | 'ready' | 'error'

interface ProjectMedia {
  status: Status
  error: string | null
  result: MediaScanResult | null
}

interface MediaState {
  byProject: Record<string, ProjectMedia>
  /** Scans every linked source of the project; results are cached until the next scan. */
  scan: (projectId: string) => Promise<void>
  addSource: (projectId: string, kind: MediaSourceKind) => Promise<MediaSource[] | null>
  updateSource: (projectId: string, input: UpdateMediaSourceInput) => Promise<void>
  removeSource: (projectId: string, id: string) => Promise<void>
  openFile: (ref: MediaFileRef) => Promise<void>
  revealFile: (ref: MediaFileRef) => Promise<void>
  openSource: (id: string) => Promise<void>
}

const EMPTY: ProjectMedia = { status: 'idle', error: null, result: null }

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const useMediaStore = create<MediaState>((set, get) => {
  const patch = (projectId: string, value: Partial<ProjectMedia>) =>
    set((state) => ({
      byProject: {
        ...state.byProject,
        [projectId]: { ...(state.byProject[projectId] ?? EMPTY), ...value }
      }
    }))

  return {
    byProject: {},

    scan: async (projectId) => {
      patch(projectId, { status: 'loading', error: null })
      try {
        const result = await notely.media.scan({ projectId })
        patch(projectId, { status: 'ready', result })
      } catch (error) {
        patch(projectId, { status: 'error', error: message(error) })
      }
    },

    addSource: async (projectId, kind) => {
      const created = await notely.media.addSource({ projectId, kind })
      if (created && created.length > 0) await get().scan(projectId)
      return created
    },

    updateSource: async (projectId, input) => {
      await notely.media.updateSource(input)
      await get().scan(projectId)
    },

    removeSource: async (projectId, id) => {
      await notely.media.removeSource({ id })
      const current = get().byProject[projectId]?.result
      if (current) {
        patch(projectId, {
          result: {
            ...current,
            sources: current.sources.filter((source) => source.id !== id),
            files: current.files.filter((file) => file.sourceId !== id)
          }
        })
      }
    },

    openFile: (ref) => notely.media.openFile(ref),
    revealFile: (ref) => notely.media.revealFile(ref),
    openSource: (id) => notely.media.openSource({ id })
  }
})

export function useProjectMedia(projectId: string | undefined): ProjectMedia {
  return useMediaStore((state) => (projectId ? (state.byProject[projectId] ?? EMPTY) : EMPTY))
}
