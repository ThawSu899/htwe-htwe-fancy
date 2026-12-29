import { Item, ItemStaffView } from '@/types/database'

export type StickerLayout = 'a4-grid' | 'thermal-58mm'

export type StickerSourceItem = Pick<
  Item | ItemStaffView,
  'id' | 'code' | 'name' | 'pieces_count' | 'set_group' | 'daily_rent_price'
>

export interface StickerEntry {
  key: string
  item: StickerSourceItem
  copyIndex: number
}

export const MIN_STICKER_COPIES = 1
export const MAX_STICKER_COPIES = 20

export function clampStickerCopies(value: number): number {
  if (!Number.isFinite(value)) return MIN_STICKER_COPIES
  return Math.min(MAX_STICKER_COPIES, Math.max(MIN_STICKER_COPIES, Math.floor(value)))
}

export function buildStickerEntries(
  items: StickerSourceItem[],
  selectedIds: readonly string[],
  copiesPerItem: number
): StickerEntry[] {
  if (items.length === 0 || selectedIds.length === 0) return []
  const selectedSet = new globalThis.Set(selectedIds)
  const safeCopies = clampStickerCopies(copiesPerItem)
  const entries: StickerEntry[] = []

  for (const item of items) {
    if (!selectedSet.has(item.id)) continue
    for (let copy = 1; copy <= safeCopies; copy++) {
      entries.push({
        key: `${item.id}-${copy}`,
        item,
        copyIndex: copy,
      })
    }
  }

  return entries
}
