import { describe, expect, it } from 'vitest'
import {
  buildStickerEntries,
  clampStickerCopies,
  MAX_STICKER_COPIES,
  MIN_STICKER_COPIES,
  StickerSourceItem,
} from '@/lib/utils/stickers'

const SAMPLE_ITEMS: StickerSourceItem[] = [
  {
    id: 'i1',
    code: 'ST-001',
    name: 'မင်္ဂလာအစုံ',
    pieces_count: 5,
    set_group: 'Bridal',
    daily_rent_price: 35000,
  },
  {
    id: 'i2',
    code: 'NK-101',
    name: 'လည်ဆွဲ',
    pieces_count: 1,
    set_group: null,
    daily_rent_price: 15000,
  },
]

describe('Item code sticker sheet helpers', () => {
  it('clamps copies per item within valid integer bounds', () => {
    expect(clampStickerCopies(0)).toBe(MIN_STICKER_COPIES)
    expect(clampStickerCopies(-5)).toBe(MIN_STICKER_COPIES)
    expect(clampStickerCopies(Number.NaN)).toBe(MIN_STICKER_COPIES)
    expect(clampStickerCopies(2.9)).toBe(2)
    expect(clampStickerCopies(99)).toBe(MAX_STICKER_COPIES)
  })

  it('returns empty array when no items are selected', () => {
    expect(buildStickerEntries(SAMPLE_ITEMS, [], 2)).toEqual([])
    expect(buildStickerEntries([], ['i1'], 2)).toEqual([])
  })

  it('builds deterministic sticker entries only for selected items with requested copies', () => {
    const entries = buildStickerEntries(SAMPLE_ITEMS, ['i2'], 3)
    expect(entries).toHaveLength(3)
    expect(entries.map((e) => e.key)).toEqual(['i2-1', 'i2-2', 'i2-3'])
    expect(entries[0].item.code).toBe('NK-101')
    expect(entries[2].copyIndex).toBe(3)
  })

  it('preserves source item order across multiple selected items', () => {
    const entries = buildStickerEntries(SAMPLE_ITEMS, ['i2', 'i1'], 2)
    expect(entries.map((e) => `${e.item.code}#${e.copyIndex}`)).toEqual([
      'ST-001#1',
      'ST-001#2',
      'NK-101#1',
      'NK-101#2',
    ])
  })
})
