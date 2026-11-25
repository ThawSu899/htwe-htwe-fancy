import { describe, it, expect } from 'vitest'
import {
  computeBlockedRange,
  areRangesOverlapping,
  checkItemAvailability,
  toPostgresDaterange,
  parsePostgresDaterange,
} from '@/lib/logic/booking'

describe('Booking range and buffer conflict logic', () => {
  const bufferBefore = 0
  const bufferAfter = 1 // 1 buffer day after return

  it('computes blocked range including buffer days', () => {
    // Pickup: 2026-12-01, Return: 2026-12-03, bufferBefore: 0, bufferAfter: 1
    // Blocked should be [2026-12-01, 2026-12-04]
    const range = computeBlockedRange('2026-12-01', '2026-12-03', bufferBefore, bufferAfter)
    expect(range.start).toBe('2026-12-01')
    expect(range.end).toBe('2026-12-04')
  })

  it('case 1: rejects same item on directly overlapping dates', () => {
    const existingRange = computeBlockedRange('2026-12-05', '2026-12-08', 0, 1) // [2026-12-05, 2026-12-09]
    const requestedRange = computeBlockedRange('2026-12-07', '2026-12-10', 0, 1)

    const overlaps = areRangesOverlapping(existingRange, requestedRange)
    expect(overlaps).toBe(true)

    const availability = checkItemAvailability(
      'item-1',
      '2026-12-07',
      '2026-12-10',
      [{ itemId: 'item-1', blockedRange: existingRange, isActive: true }],
      0,
      1
    )
    expect(availability.isAvailable).toBe(false)
  })

  it('case 2: rejects booking on the day inside the buffer after return', () => {
    // Existing rental: pickup 2026-12-01, return 2026-12-03.
    // With bufferAfter = 1, blocked_range extends through 2026-12-04.
    const existingRange = computeBlockedRange('2026-12-01', '2026-12-03', 0, 1) // [2026-12-01, 2026-12-04]

    // New booking attempts pickup on buffer day 2026-12-04
    const newRequestedRange = computeBlockedRange('2026-12-04', '2026-12-06', 0, 1)

    const overlaps = areRangesOverlapping(existingRange, newRequestedRange)
    expect(overlaps).toBe(true)

    const availability = checkItemAvailability(
      'item-1',
      '2026-12-04',
      '2026-12-06',
      [{ itemId: 'item-1', blockedRange: existingRange, isActive: true }],
      0,
      1
    )
    expect(availability.isAvailable).toBe(false)
  })

  it('case 3: allows booking on the first day after the buffer period', () => {
    // Existing rental: pickup 2026-12-01, return 2026-12-03. Buffer day is 2026-12-04.
    const existingRange = computeBlockedRange('2026-12-01', '2026-12-03', 0, 1) // [2026-12-01, 2026-12-04]

    // Next booking starts on 2026-12-05 (first day after buffer)
    const nextRequestedRange = computeBlockedRange('2026-12-05', '2026-12-07', 0, 1)

    const overlaps = areRangesOverlapping(existingRange, nextRequestedRange)
    expect(overlaps).toBe(false)

    const availability = checkItemAvailability(
      'item-1',
      '2026-12-05',
      '2026-12-07',
      [{ itemId: 'item-1', blockedRange: existingRange, isActive: true }],
      0,
      1
    )
    expect(availability.isAvailable).toBe(true)
  })

  it('case 4: a cancelled or returned rental frees its dates (isActive = false)', () => {
    const existingRange = computeBlockedRange('2026-12-01', '2026-12-03', 0, 1)

    // When rental is cancelled or returned, isActive is false
    const availability = checkItemAvailability(
      'item-1',
      '2026-12-01',
      '2026-12-03',
      [{ itemId: 'item-1', blockedRange: existingRange, isActive: false }], // Inactive!
      0,
      1
    )
    expect(availability.isAvailable).toBe(true)
  })

  it('formats and parses Postgres DATERANGE strings', () => {
    const daterangeStr = toPostgresDaterange({ start: '2026-11-20', end: '2026-11-23' })
    expect(daterangeStr).toBe('[2026-11-20, 2026-11-23]')

    const parsed = parsePostgresDaterange(daterangeStr)
    expect(parsed.start).toBe('2026-11-20')
    expect(parsed.end).toBe('2026-11-23')
  })
})
