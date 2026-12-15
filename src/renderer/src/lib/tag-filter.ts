/** Tag filters keep the items that have every selected tag (no filter keeps everything). */
export function matchesTags(itemTagIds: readonly string[], filter: readonly string[]): boolean {
  return filter.every((id) => itemTagIds.includes(id))
}
