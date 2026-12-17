/** Plan 933 — an item with no `_masterId` is the client's own; a starter copy keeps its mark. */
export const isOwnItem = (item: { _masterId?: string | null }): boolean => !item._masterId

/** Own items first; the original order is kept inside each group; the input is never changed. */
export function ownFirst<T extends { _masterId?: string | null }>(items: readonly T[] | null | undefined): T[] {
  const list = items ?? []
  return [...list.filter(isOwnItem), ...list.filter((i) => !isOwnItem(i))]
}
