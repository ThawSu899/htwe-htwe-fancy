import { format, parseISO, addDays, isBefore, isAfter, isEqual } from 'date-fns'

export interface DateRange {
  start: string // YYYY-MM-DD
  end: string   // YYYY-MM-DD
}

/**
 * Adds integer days to a YYYY-MM-DD string and returns a YYYY-MM-DD string.
 */
export function shiftDate(dateStr: string, days: number): string {
  const d = parseISO(dateStr)
  return format(addDays(d, days), 'yyyy-MM-dd')
}

/**
 * Computes the inclusive blocked date range for a rental item considering buffer days.
 * E.g., pickup = 2026-12-05, return = 2026-12-07, bufferBefore = 0, bufferAfter = 1:
 * blocked_range = start: 2026-12-05, end: 2026-12-08 (inclusive '[]')
 */
export function computeBlockedRange(
  pickupDate: string,
  returnDate: string,
  bufferBefore = 0,
  bufferAfter = 1
): DateRange {
  const start = shiftDate(pickupDate, -Math.abs(bufferBefore))
  const end = shiftDate(returnDate, Math.abs(bufferAfter))
  return { start, end }
}

/**
 * Checks whether two inclusive date ranges [startA, endA] and [startB, endB] overlap.
 * In Postgres DATERANGE with '[]' bounds, [A, B] && [C, D] is true if:
 * not (B < C or A > D)  => (A <= D and B >= C).
 */
export function areRangesOverlapping(rangeA: DateRange, rangeB: DateRange): boolean {
  const startA = parseISO(rangeA.start)
  const endA = parseISO(rangeA.end)
  const startB = parseISO(rangeB.start)
  const endB = parseISO(rangeB.end)

  // Disjoint if endA < startB or startA > endB
  if (isBefore(endA, startB) || isAfter(startA, endB)) {
    return false
  }
  return true
}

/**
 * Formats a DateRange into Postgres DATERANGE string representation: '[YYYY-MM-DD, YYYY-MM-DD]'
 */
export function toPostgresDaterange(range: DateRange): string {
  return `[${range.start}, ${range.end}]`
}

/**
 * Parses Postgres DATERANGE string representation like '[2026-11-25, 2026-11-28]' or '[2026-11-25, 2026-11-29)'
 */
export function parsePostgresDaterange(pgRangeStr: string): DateRange {
  // Strip brackets / parentheses
  const isLowerInclusive = pgRangeStr.startsWith('[')
  const isUpperInclusive = pgRangeStr.endsWith(']')

  const cleaned = pgRangeStr.replace(/[\[\]\(\)]/g, '').trim()
  const parts = cleaned.split(',').map((s) => s.trim())
  let start = parts[0]
  let end = parts[1]

  if (!isLowerInclusive) {
    start = shiftDate(start, 1)
  }
  if (!isUpperInclusive) {
    end = shiftDate(end, -1)
  }

  return { start, end }
}

/**
 * Verifies if an item is free during the requested dates including buffers.
 */
export function checkItemAvailability(
  itemId: string,
  requestedPickup: string,
  requestedReturn: string,
  existingActiveBookings: {
    itemId: string
    blockedRange: DateRange
    isActive: boolean
  }[],
  bufferBefore = 0,
  bufferAfter = 1
): { isAvailable: boolean; conflict?: DateRange } {
  const requestedBlockedRange = computeBlockedRange(
    requestedPickup,
    requestedReturn,
    bufferBefore,
    bufferAfter
  )

  for (const booking of existingActiveBookings) {
    if (booking.itemId === itemId && booking.isActive) {
      if (areRangesOverlapping(requestedBlockedRange, booking.blockedRange)) {
        return { isAvailable: false, conflict: booking.blockedRange }
      }
    }
  }

  return { isAvailable: true }
}

/**
 * Checks whether all component items of a jewelry set are free during the requested dates.
 * Enforces whole-set vs individual-item exclusivity on client/offline availability checks.
 */
export function checkSetAvailability(
  componentItemIds: string[],
  requestedPickup: string,
  requestedReturn: string,
  existingActiveBookings: {
    itemId: string
    blockedRange: DateRange
    isActive: boolean
  }[],
  bufferBefore = 0,
  bufferAfter = 1
): { isAvailable: boolean; conflictingItemIds: string[]; conflict?: DateRange } {
  if (componentItemIds.length === 0) {
    return { isAvailable: false, conflictingItemIds: [] }
  }

  const conflictingItemIds: string[] = []
  let firstConflict: DateRange | undefined

  for (const itemId of componentItemIds) {
    const res = checkItemAvailability(
      itemId,
      requestedPickup,
      requestedReturn,
      existingActiveBookings,
      bufferBefore,
      bufferAfter
    )
    if (!res.isAvailable) {
      conflictingItemIds.push(itemId)
      if (!firstConflict) {
        firstConflict = res.conflict
      }
    }
  }

  return {
    isAvailable: conflictingItemIds.length === 0,
    conflictingItemIds,
    conflict: firstConflict,
  }
}
