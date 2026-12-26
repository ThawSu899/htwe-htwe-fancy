import { Item, ItemStatus, RentalStatus } from '@/types/database'
import { isBackendKnownOffline, markBackendOffline } from '@/lib/offline/backendState'

export { markBackendOffline }

const VALID_RENTAL_TRANSITIONS: Record<RentalStatus, readonly RentalStatus[]> = {
  booked: ['picked_up', 'cancelled', 'pending_conflict'],
  picked_up: ['returned'],
  returned: [],
  cancelled: [],
  pending_conflict: ['booked', 'cancelled'],
}

/** Returns true when running in a browser context with `navigator.onLine === false`. */
export function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/**
 * Returns true when remote Supabase calls should be skipped immediately and fall back
 * to local cache/offline queue (either OS is offline or the backend health probe recently
 * confirmed the server is unreachable).
 */
export function shouldSkipRemoteFetch(): boolean {
  return isNavigatorOffline() || isBackendKnownOffline()
}

/**
 * Distinguishes PostgreSQL / business validation errors (which must reject immediately
 * instead of silently falling back to the offline queue) from network/outage failures.
 */
export function isConstraintOrValidationError(err: unknown): boolean {
  const errObj = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : null
  const code = String(errObj?.code || '')
  const message = String(errObj?.message || (err instanceof Error ? err.message : ''))
  return (
    code === '23P01' ||
    code === '23505' ||
    code.startsWith('23') ||
    code === 'P0001' ||
    message.includes('exclusion') ||
    message.includes('violates') ||
    message.includes('duplicate key') ||
    message.includes('Permanent Damaged') ||
    message.includes('Set Builder Rejected') ||
    message.includes('Invalid rental status transition') ||
    message.includes('Invalid ')
  )
}

/**
 * Enforces the Phase 5.7+ Permanent Damaged rule locally and during sync:
 * once an item is `'damaged'`, it cannot revert to `'available'` or any non-damaged status.
 */
export function enforcePermanentDamagedRule(
  existingItem: Pick<Item, 'code' | 'status'> | null | undefined,
  nextStatus?: ItemStatus | null
): void {
  if (
    existingItem?.status === 'damaged' &&
    nextStatus !== undefined &&
    nextStatus !== null &&
    nextStatus !== 'damaged'
  ) {
    throw new Error(
      `Permanent Damaged Rule: Item ${existingItem.code} is permanently marked damaged and cannot be set back to ${nextStatus}.`
    )
  }
}

/** Checks whether transitioning a rental from `currentStatus` to `nextStatus` is allowed. */
export function isValidRentalStatusTransition(
  currentStatus: RentalStatus,
  nextStatus: RentalStatus
): boolean {
  if (currentStatus === nextStatus) return true
  return (VALID_RENTAL_TRANSITIONS[currentStatus] || []).includes(nextStatus)
}

/** Throws if transitioning a rental from `currentStatus` to `nextStatus` violates workflow rules. */
export function validateRentalStatusTransition(
  currentStatus: RentalStatus,
  nextStatus: RentalStatus
): void {
  if (!isValidRentalStatusTransition(currentStatus, nextStatus)) {
    throw new Error(
      `Invalid rental status transition: cannot change status from "${currentStatus}" to "${nextStatus}"`
    )
  }
}
