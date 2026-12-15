import { useEffect, useMemo } from 'react'
import type { Tag } from '@shared/schemas/tags'
import { ensureTagsLoaded, useTagsStore } from '@/stores/tags-store'

/** The loaded tag list as a map; loads it on first use. */
export function useTagMap(): Map<string, Tag> {
  const tags = useTagsStore((state) => state.tags)
  useEffect(() => ensureTagsLoaded(), [])
  return useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
}
