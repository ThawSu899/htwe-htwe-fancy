import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  DEFAULT_SYNC_LEASE_MS,
  cleanupCompletedIdMappings,
  getQueuedOperations,
  recoverStaleSyncingOperations,
  resolveMappedId,
  saveIdMapping,
  setCachedCustomers,
  setCachedInventory,
  setCachedRentals,
  setCachedSets,
  updateQueuedOperation,
} from './db'
import { Item, QueuedOperation, Rental, RentalStatus, Set } from '@/types/database'
import { computeBlockedRange, toPostgresDaterange } from '@/lib/logic/booking'
import {
  enforcePermanentDamagedRule,
  validateRentalStatusTransition,
} from '@/lib/dal/offlineHelpers'

export const SYNC_LOCK_NAME = 'htwe_htwe_offline_sync_lock'
export const FALLBACK_LOCK_STORAGE_KEY = 'htwe_htwe_sync_lock_fallback'

export interface SyncResult {
  totalProcessed: number
  successCount: number
  conflictCount: number
  failedCount: number
  recoveredCount: number
  lockAcquired: boolean
  errors: string[]
}

export interface ProcessSyncOptions {
  leaseMs?: number
  nowMs?: number
  ownerId?: string
}

let sessionOwnerId: string | null = null
let inProcessSyncRunning = false

export function getSyncTabOwnerId(): string {
  if (sessionOwnerId) return sessionOwnerId
  const randomSuffix =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  sessionOwnerId = `tab-${randomSuffix}`
  return sessionOwnerId
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return null
}

/**
 * Coordinates exclusive sync execution across browser tabs.
 * Uses Web Locks API (`navigator.locks`) when available, and falls back to an
 * in-process mutex + expiring `localStorage` lease for unsupported environments.
 */
export async function withCrossTabSyncLock<T>(
  fn: () => Promise<T>,
  options?: { ownerId?: string; leaseMs?: number; nowMs?: number }
): Promise<{ acquired: boolean; result?: T; mode: 'web-locks' | 'fallback' }> {
  const navWithLocks = typeof navigator !== 'undefined' ? (navigator as NavigatorWithLocks) : null
  const hasWebLocks =
    Boolean(navWithLocks?.locks) && typeof navWithLocks?.locks?.request === 'function'

  if (hasWebLocks && navWithLocks?.locks) {
    return navWithLocks.locks.request(
      SYNC_LOCK_NAME,
      { mode: 'exclusive', ifAvailable: true },
      async (lock: unknown) => {
        if (!lock) {
          return { acquired: false, mode: 'web-locks' as const }
        }
        const result = await fn()
        return { acquired: true, result, mode: 'web-locks' as const }
      }
    )
  }

  // Fallback for environments without navigator.locks
  if (inProcessSyncRunning) {
    return { acquired: false, mode: 'fallback' }
  }

  const ownerId = options?.ownerId || getSyncTabOwnerId()
  const leaseMs = options?.leaseMs ?? DEFAULT_SYNC_LEASE_MS
  const nowMs = options?.nowMs ?? Date.now()
  const storage = getSafeLocalStorage()

  if (storage) {
    try {
      const raw = storage.getItem(FALLBACK_LOCK_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { owner?: string; expiresAt?: number }
        if (
          parsed &&
          typeof parsed.expiresAt === 'number' &&
          parsed.expiresAt > nowMs &&
          parsed.owner !== ownerId
        ) {
          return { acquired: false, mode: 'fallback' }
        }
      }
      storage.setItem(
        FALLBACK_LOCK_STORAGE_KEY,
        JSON.stringify({ owner: ownerId, expiresAt: nowMs + leaseMs })
      )
      // Re-read immediately to detect synchronous write race
      const confirmRaw = storage.getItem(FALLBACK_LOCK_STORAGE_KEY)
      const confirmed = confirmRaw ? (JSON.parse(confirmRaw) as { owner?: string }) : null
      if (confirmed && confirmed.owner !== ownerId) {
        return { acquired: false, mode: 'fallback' }
      }
    } catch {
      // Proceed with in-process mutex if localStorage is blocked
    }
  }

  inProcessSyncRunning = true
  try {
    const result = await fn()
    return { acquired: true, result, mode: 'fallback' }
  } finally {
    inProcessSyncRunning = false
    if (storage) {
      try {
        const raw = storage.getItem(FALLBACK_LOCK_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as { owner?: string }
          if (parsed?.owner === ownerId) {
            storage.removeItem(FALLBACK_LOCK_STORAGE_KEY)
          }
        }
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}

type NavigatorWithLocks = Navigator & {
  locks?: {
    request: <R>(
      name: string,
      options: { mode: 'exclusive'; ifAvailable: boolean },
      callback: (lock: unknown) => Promise<R>
    ) => Promise<R>
  }
}

interface ReturnPaymentPayload {
  balance_paid?: unknown
  remaining_balance?: unknown
  damage_fee?: unknown
}

interface QueuedRentalItemInput {
  item_id: string
  pieces_out?: number
  condition_out?: string
  photo_out_url?: string | null
}

interface ConflictingRentalSummary {
  id: string
  status: string
  pickup_date: string
  return_date: string
  customer?: { name?: string | null; phone?: string | null } | null
}

type SetRowWithItems = Set & { set_items?: { item?: Item | Item[] | null }[] }

export interface NormalizedReturnPayments {
  balancePaid: number
  damageFee: number
}

/**
 * Validates and normalizes return payment amounts.
 * Canonical field: `balance_paid`. Backward-compatible fallback: legacy `remaining_balance`.
 * Rejects missing, non-numeric, NaN, Infinity, or negative payment values so missing data
 * is never silently treated as a zero payment.
 */
export function resolveReturnPaymentAmounts(
  payload: ReturnPaymentPayload | null | undefined
): NormalizedReturnPayments {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid RETURN_RENTAL payload: missing payload object')
  }

  const usesLegacyField =
    payload.balance_paid === undefined || payload.balance_paid === null
  const rawBalance = usesLegacyField ? payload.remaining_balance : payload.balance_paid

  if (rawBalance === undefined || rawBalance === null) {
    throw new Error(
      'Invalid RETURN_RENTAL payload: missing balance_paid amount (payment amount cannot be silently defaulted to 0)'
    )
  }

  if (typeof rawBalance !== 'number' || !Number.isFinite(rawBalance) || rawBalance < 0) {
    throw new Error(
      `Invalid RETURN_RENTAL payload: balance_paid must be a non-negative finite number (received ${String(rawBalance)})`
    )
  }

  let rawDamage = payload.damage_fee
  if (rawDamage === undefined) {
    // Allow legacy queued records that only recorded remaining_balance without explicit damage_fee key
    if (usesLegacyField && payload.remaining_balance !== undefined) {
      rawDamage = 0
    } else {
      throw new Error('Invalid RETURN_RENTAL payload: missing damage_fee amount')
    }
  }

  if (
    rawDamage === null ||
    typeof rawDamage !== 'number' ||
    !Number.isFinite(rawDamage) ||
    rawDamage < 0
  ) {
    throw new Error(
      `Invalid RETURN_RENTAL payload: damage_fee must be a non-negative finite number (received ${String(rawDamage)})`
    )
  }

  return {
    balancePaid: rawBalance,
    damageFee: rawDamage,
  }
}

export async function processSyncQueue(options?: ProcessSyncOptions): Promise<SyncResult> {
  const result: SyncResult = {
    totalProcessed: 0,
    successCount: 0,
    conflictCount: 0,
    failedCount: 0,
    recoveredCount: 0,
    lockAcquired: false,
    errors: [],
  }

  if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return result
  }

  const ownerId = options?.ownerId || getSyncTabOwnerId()
  const leaseMs = options?.leaseMs ?? DEFAULT_SYNC_LEASE_MS

  const lockOutcome = await withCrossTabSyncLock(
    async () => {
      result.lockAcquired = true
      const nowMs = options?.nowMs ?? Date.now()

      // 1. Recover any stale/abandoned 'syncing' operations before draining queue
      const recovery = await recoverStaleSyncingOperations({ nowMs, leaseMs })
      result.recoveredCount = recovery.recoveredCount

      const ops = await getQueuedOperations()
      const pendingOps = ops.filter((op) => op.status === 'pending' || op.status === 'failed')

      if (pendingOps.length === 0) {
        await cleanupCompletedIdMappings()
        return
      }

      console.log(`[Sync] Processing ${pendingOps.length} queued offline operations...`)

      const opStatusById = new Map<string, QueuedOperation['status']>(
        ops.map((o) => [o.id, o.status])
      )

      for (const op of pendingOps) {
        result.totalProcessed++
        const stepStartMs = options?.nowMs ?? Date.now()
        await updateQueuedOperation(op.id, {
          status: 'syncing',
          syncing_started_at: new Date(stepStartMs).toISOString(),
          lease_owner: ownerId,
          lease_expires_at: new Date(stepStartMs + leaseMs).toISOString(),
        })
        opStatusById.set(op.id, 'syncing')

        try {
          if (op.dependencies && op.dependencies.length > 0) {
            for (const depId of op.dependencies) {
              const depStatus = opStatusById.get(depId)
              if (depStatus && depStatus !== 'synced') {
                throw new Error(
                  `Dependent operation ${depId} is "${depStatus}" and must sync before ${op.type}`
                )
              }
            }
          }

          let conflictOccurred = false
          const opType = (op.type || '').toUpperCase()
          const opIdempotencyKey = op.idempotency_key

          switch (opType) {
            case 'CREATE_CUSTOMER': {
              const payload = { ...op.payload }
              const tempId = payload.temp_id
              delete payload.temp_id

              // Check if customer with same phone already exists
              const { data: existingCust, error: lookupErr } = await supabase
                .from('customers')
                .select('id')
                .eq('phone', payload.phone)
                .maybeSingle()

              if (lookupErr) throw lookupErr

              let customerId: string
              if (existingCust?.id) {
                customerId = existingCust.id
              } else {
                const { data: newCust, error: custErr } = await supabase
                  .from('customers')
                  .insert([payload])
                  .select('id')
                  .single()

                if (custErr) throw custErr
                customerId = newCust.id
              }

              if (tempId) {
                await saveIdMapping({
                  temp_id: tempId,
                  server_id: customerId,
                  entity_type: 'customer',
                  source_operation_id: op.id,
                })
              }
              break
            }

            case 'UPDATE_CUSTOMER': {
              const { id, ...updates } = op.payload
              const realId = await resolveMappedId(id)
              const { error } = await supabase
                .from('customers')
                .update(updates)
                .eq('id', realId)
              if (error) throw error
              break
            }

            case 'CREATE_ITEM': {
              const payload = { ...op.payload }
              const tempId = payload.temp_id
              delete payload.temp_id
              payload.late_fee_per_day = 0
              payload.pieces_count = Math.max(1, Number(payload.pieces_count) || 1)
              if (typeof payload.code === 'string') {
                payload.code = payload.code.trim().toUpperCase()
              }

              const { data: existingItem, error: itemLookupErr } = await supabase
                .from('items')
                .select('id')
                .eq('code', payload.code)
                .maybeSingle()

              if (itemLookupErr) throw itemLookupErr

              let serverItemId: string
              if (existingItem?.id) {
                serverItemId = existingItem.id
              } else {
                const { data: newItem, error: itemErr } = await supabase
                  .from('items')
                  .insert([payload])
                  .select('id')
                  .single()
                if (itemErr) throw itemErr
                serverItemId = newItem.id
              }

              if (tempId) {
                await saveIdMapping({
                  temp_id: tempId,
                  server_id: serverItemId,
                  entity_type: 'item',
                  source_operation_id: op.id,
                })
              }
              break
            }

            case 'UPDATE_ITEM': {
              const { id, ...rawUpdates } = op.payload
              const realItemId = await resolveMappedId(id)
              const updates = { ...rawUpdates }
              if ('late_fee_per_day' in updates) {
                updates.late_fee_per_day = 0
              }
              if ('pieces_count' in updates && updates.pieces_count !== undefined) {
                updates.pieces_count = Math.max(1, Number(updates.pieces_count) || 1)
              }

              if ('status' in updates && updates.status !== undefined) {
                const { data: existingItem, error: lookupErr } = await supabase
                  .from('items')
                  .select('id, code, status')
                  .eq('id', realItemId)
                  .maybeSingle()
                if (lookupErr) throw lookupErr
                enforcePermanentDamagedRule(existingItem as Item | null, updates.status)
              }

              const { error } = await supabase
                .from('items')
                .update(updates)
                .eq('id', realItemId)
              if (error) throw error
              break
            }

            case 'SOFT_DELETE_ITEM': {
              const realItemId = await resolveMappedId(op.payload.id)
              const { error } = await supabase
                .from('items')
                .update({ deleted_at: op.payload.deleted_at || new Date().toISOString() })
                .eq('id', realItemId)
              if (error) throw error
              break
            }

            case 'CREATE_SET': {
              const payload = { ...op.payload }
              const tempId = payload.temp_id
              const rawItemIds: string[] = Array.isArray(payload.item_ids) ? payload.item_ids : []
              delete payload.temp_id
              delete payload.item_ids

              const fixedPrice = Number(payload.fixed_price ?? 0)
              if (!Number.isFinite(fixedPrice) || fixedPrice < 0) {
                throw new Error(`Invalid CREATE_SET fixed_price: ${String(payload.fixed_price)}`)
              }
              payload.fixed_price = fixedPrice

              const { data: existingSet, error: setLookupErr } = await supabase
                .from('sets')
                .select('id')
                .eq('code', payload.code)
                .maybeSingle()
              if (setLookupErr) throw setLookupErr

              let serverSetId: string
              if (existingSet?.id) {
                serverSetId = existingSet.id
              } else {
                const { data: newSet, error: setErr } = await supabase
                  .from('sets')
                  .insert([payload])
                  .select('id')
                  .single()
                if (setErr) throw setErr
                serverSetId = newSet.id
              }

              if (tempId) {
                await saveIdMapping({
                  temp_id: tempId,
                  server_id: serverSetId,
                  entity_type: 'set',
                  source_operation_id: op.id,
                })
              }

              if (rawItemIds.length > 0) {
                const resolvedItemIds = await Promise.all(rawItemIds.map((id) => resolveMappedId(id)))
                const rows = resolvedItemIds.map((item_id) => ({
                  set_id: serverSetId,
                  item_id,
                }))
                const { error: setItemsErr } = await supabase.from('set_items').insert(rows)
                if (setItemsErr) throw setItemsErr
              }
              break
            }

            case 'UPDATE_SET': {
              const { id, ...rawUpdates } = op.payload
              const realSetId = await resolveMappedId(id)
              const updates = { ...rawUpdates }
              delete updates.items
              delete updates.set_items
              if ('fixed_price' in updates && updates.fixed_price !== undefined) {
                const fp = Number(updates.fixed_price)
                if (!Number.isFinite(fp) || fp < 0) {
                  throw new Error(`Invalid UPDATE_SET fixed_price: ${String(updates.fixed_price)}`)
                }
                updates.fixed_price = fp
              }
              const { error } = await supabase.from('sets').update(updates).eq('id', realSetId)
              if (error) throw error
              break
            }

            case 'SOFT_DELETE_SET': {
              const realSetId = await resolveMappedId(op.payload.id)
              const { error } = await supabase
                .from('sets')
                .update({ deleted_at: op.payload.deleted_at || new Date().toISOString() })
                .eq('id', realSetId)
              if (error) throw error
              break
            }

            case 'ADD_ITEM_TO_SET': {
              const realSetId = await resolveMappedId(op.payload.set_id)
              const realItemId = await resolveMappedId(op.payload.item_id)

              const { data: itemRow, error: itemCheckErr } = await supabase
                .from('items')
                .select('id, code, status')
                .eq('id', realItemId)
                .maybeSingle()
              if (itemCheckErr) throw itemCheckErr
              if (itemRow?.status === 'damaged') {
                throw new Error(
                  `Set Builder Rejected: Item ${itemRow.code || realItemId} is damaged and cannot be included in a set.`
                )
              }

              const { data: existingMembership, error: memberCheckErr } = await supabase
                .from('set_items')
                .select('set_id')
                .eq('item_id', realItemId)
                .maybeSingle()
              if (memberCheckErr) throw memberCheckErr
              if (existingMembership?.set_id) {
                if (existingMembership.set_id !== realSetId) {
                  throw new Error(
                    `One-Set-Per-Item Rule: Item ${realItemId} already belongs to set ${existingMembership.set_id}`
                  )
                }
                break
              }

              const { error: insertMemberErr } = await supabase
                .from('set_items')
                .insert([{ set_id: realSetId, item_id: realItemId }])
              if (insertMemberErr) throw insertMemberErr
              break
            }

            case 'REMOVE_ITEM_FROM_SET': {
              const realSetId = await resolveMappedId(op.payload.set_id)
              const realItemId = await resolveMappedId(op.payload.item_id)
              const { error } = await supabase
                .from('set_items')
                .delete()
                .eq('set_id', realSetId)
                .eq('item_id', realItemId)
              if (error) throw error
              break
            }

            case 'CREATE_RENTAL': {
              const payload = { ...op.payload }
              const customerId = await resolveMappedId(payload.customer_id)
              const setId = payload.set_id ? await resolveMappedId(payload.set_id) : undefined
              const pickupDate = payload.pickup_date
              const returnDate = payload.return_date
              const rawResolvedItems: QueuedRentalItemInput[] =
                payload.items ||
                (payload.item_ids
                  ? payload.item_ids.map((id: string) => ({ item_id: id, pieces_out: 1 }))
                  : [])
              const resolvedItems = await Promise.all(
                rawResolvedItems.map(async (item) => ({
                  ...item,
                  item_id: await resolveMappedId(item.item_id),
                }))
              )
              const itemIds: string[] = resolvedItems.map((i) => i.item_id)

              // Conflict Check: Check for overlapping active rentals for any of these items
              const { data: existingRentals, error: checkErr } = await supabase
                .from('rental_items')
                .select(`
                  id,
                  rental_id,
                  item_id,
                  blocked_range,
                  rental:rentals!inner (
                    id,
                    status,
                    pickup_date,
                    return_date,
                    customer:customers (name, phone)
                  )
                `)
                .in('item_id', itemIds)
                .neq('rental.status', 'cancelled')
                .neq('rental.status', 'pending_conflict')

              if (checkErr) throw checkErr

              let conflictingRental: ConflictingRentalSummary | null = null
              let conflictingItemId: string | null = null

              const targetBlockedRange = computeBlockedRange(pickupDate, returnDate)
              const targetStart = new Date(targetBlockedRange.start).getTime()
              const targetEnd = new Date(targetBlockedRange.end).getTime()

              if (existingRentals && existingRentals.length > 0) {
                for (const er of existingRentals) {
                  const rawRental = er.rental as unknown
                  const r = (Array.isArray(rawRental) ? rawRental[0] : rawRental) as ConflictingRentalSummary | null | undefined
                  if (!r) continue

                  const existingBlocked = computeBlockedRange(r.pickup_date, r.return_date)
                  const exStart = new Date(existingBlocked.start).getTime()
                  const exEnd = new Date(existingBlocked.end).getTime()

                  if (Math.max(targetStart, exStart) <= Math.min(targetEnd, exEnd)) {
                    conflictingRental = r
                    conflictingItemId = er.item_id
                    break
                  }
                }
              }

              if (conflictingRental) {
                conflictOccurred = true
                result.conflictCount++

                const { data: conflictRental, error: crErr } = await supabase
                  .from('rentals')
                  .insert([
                    {
                      customer_id: customerId,
                      ...(setId ? { set_id: setId } : {}),
                      pickup_date: pickupDate,
                      return_date: returnDate,
                      rental_fee: payload.rental_fee,
                      advance_paid: payload.advance_paid || 0,
                      deposit_amount: 0,
                      status: 'pending_conflict',
                      notes: `[Offline Conflict] တိုက်ဆိုင်မှုဖြစ်ပေါ်နေသော အော့ဖ်လိုင်းငှားရမ်းမှု - စစ်ဆေးရန်လိုအပ်`,
                      idempotency_key: opIdempotencyKey,
                    },
                  ])
                  .select('id')
                  .single()

                if (crErr) throw crErr

                if (payload.temp_id) {
                  await saveIdMapping({
                    temp_id: payload.temp_id,
                    server_id: conflictRental.id,
                    entity_type: 'rental',
                    source_operation_id: op.id,
                  })
                }

                const conflictItemsToInsert = resolvedItems.map((i) => ({
                  rental_id: conflictRental.id,
                  item_id: i.item_id,
                  ...(setId ? { set_id: setId } : {}),
                  pieces_out: i.pieces_out || 1,
                  condition_out: i.condition_out || 'good',
                  photo_out_url: i.photo_out_url || null,
                  blocked_range: toPostgresDaterange(computeBlockedRange(pickupDate, returnDate)),
                  is_active: false,
                }))

                if (conflictItemsToInsert.length > 0) {
                  const { error: ciErr } = await supabase
                    .from('rental_items')
                    .insert(conflictItemsToInsert)
                  if (ciErr) throw ciErr
                }

                const { error: ocErr } = await supabase.from('offline_conflicts').insert([
                  {
                    client_tx_id: opIdempotencyKey,
                    customer_id: customerId,
                    item_id: conflictingItemId,
                    ...(setId ? { set_id: setId } : {}),
                    pickup_date: pickupDate,
                    return_date: returnDate,
                    rental_fee: payload.rental_fee,
                    advance_paid: payload.advance_paid || 0,
                    existing_rental_id: conflictingRental.id,
                    contending_rental_id: conflictRental.id,
                    conflict_reason: `ပစ္စည်းအား အခြားဖောက်သည် (${conflictingRental.customer?.name || 'အခြား'}) မှ ${conflictingRental.pickup_date} မှ ${conflictingRental.return_date} အထိ ကြိုတင်ငှားရမ်းထားပြီးဖြစ်ပါသည်`,
                    status: 'pending',
                  },
                ])

                if (ocErr) throw ocErr
              } else {
                const { data: newRental, error: rentErr } = await supabase
                  .from('rentals')
                  .insert([
                    {
                      customer_id: customerId,
                      ...(setId ? { set_id: setId } : {}),
                      pickup_date: pickupDate,
                      return_date: returnDate,
                      rental_fee: payload.rental_fee,
                      advance_paid: payload.advance_paid || 0,
                      deposit_amount: 0,
                      status: 'booked',
                      notes: payload.notes || null,
                      idempotency_key: opIdempotencyKey,
                    },
                  ])
                  .select('id')
                  .single()

                if (rentErr) throw rentErr

                if (payload.temp_id) {
                  await saveIdMapping({
                    temp_id: payload.temp_id,
                    server_id: newRental.id,
                    entity_type: 'rental',
                    source_operation_id: op.id,
                  })
                }

                const itemsToInsert = resolvedItems.map((i) => ({
                  rental_id: newRental.id,
                  item_id: i.item_id,
                  ...(setId ? { set_id: setId } : {}),
                  pieces_out: i.pieces_out || 1,
                  condition_out: i.condition_out || 'good',
                  photo_out_url: i.photo_out_url || null,
                  blocked_range: toPostgresDaterange(computeBlockedRange(pickupDate, returnDate)),
                  is_active: true,
                }))

                if (itemsToInsert.length > 0) {
                  const { error: itemsErr } = await supabase
                    .from('rental_items')
                    .insert(itemsToInsert)
                  if (itemsErr) throw itemsErr
                }

                if (payload.advance_paid && payload.advance_paid > 0) {
                  const { error: advErr } = await supabase.from('payments').insert([
                    {
                      rental_id: newRental.id,
                      type: 'advance',
                      amount: payload.advance_paid,
                      payment_method: 'cash',
                      idempotency_key: `${opIdempotencyKey}-adv`,
                    },
                  ])
                  if (advErr) throw advErr
                }
              }
              break
            }

            case 'CREATE_PAYMENT': {
              const payload = { ...op.payload }
              const realRentalId = await resolveMappedId(payload.rental_id)
              if (
                typeof payload.amount !== 'number' ||
                !Number.isFinite(payload.amount) ||
                payload.amount <= 0
              ) {
                throw new Error(
                  `Invalid CREATE_PAYMENT payload: amount must be a positive number (received ${String(payload.amount)})`
                )
              }
              const { error } = await supabase.from('payments').insert([
                {
                  rental_id: realRentalId,
                  type: payload.type || 'balance',
                  amount: payload.amount,
                  payment_method: 'cash',
                  idempotency_key: opIdempotencyKey,
                },
              ])
              if (error) throw error
              break
            }

            case 'RETURN_RENTAL': {
              const { actual_return_date, items } = op.payload
              const { balancePaid, damageFee } = resolveReturnPaymentAmounts(op.payload)
              const realRentalId = await resolveMappedId(op.payload.rental_id)

              const { error: rErr } = await supabase
                .from('rentals')
                .update({
                  status: 'returned',
                  actual_return_date: actual_return_date || new Date().toISOString().split('T')[0],
                })
                .eq('id', realRentalId)

              if (rErr) throw rErr

              for (const itemReturn of items || []) {
                const { error: riErr } = await supabase
                  .from('rental_items')
                  .update({
                    is_active: false,
                    pieces_in: itemReturn.pieces_in,
                    condition_in: itemReturn.condition_in,
                    condition_note: itemReturn.condition_note || null,
                    photo_in_url: itemReturn.photo_in_url || null,
                  })
                  .eq('id', itemReturn.rental_item_id)

                if (riErr) throw riErr

                if (
                  itemReturn.condition_in === 'broken' ||
                  itemReturn.condition_in === 'lost' ||
                  itemReturn.condition_in === 'damaged' ||
                  itemReturn.condition_in === 'missing'
                ) {
                  if (itemReturn.item_id) {
                    const realItemId = await resolveMappedId(itemReturn.item_id)
                    const { error: itemErr } = await supabase
                      .from('items')
                      .update({ status: 'damaged' })
                      .eq('id', realItemId)
                    if (itemErr) throw itemErr
                  }
                }
              }

              if (balancePaid > 0) {
                const { error: balErr } = await supabase.from('payments').insert([
                  {
                    rental_id: realRentalId,
                    type: 'balance',
                    amount: balancePaid,
                    payment_method: 'cash',
                    idempotency_key: `${opIdempotencyKey}-bal`,
                  },
                ])
                if (balErr) throw balErr
              }

              if (damageFee > 0) {
                const { error: dmgErr } = await supabase.from('payments').insert([
                  {
                    rental_id: realRentalId,
                    type: 'damage_fee',
                    amount: damageFee,
                    payment_method: 'cash',
                    idempotency_key: `${opIdempotencyKey}-dmg`,
                  },
                ])
                if (dmgErr) throw dmgErr
              }
              break
            }

            case 'UPDATE_RENTAL_STATUS': {
              const targetStatus = op.payload.status as RentalStatus
              const realRentalId = await resolveMappedId(op.payload.rental_id)

              const { data: existingRental, error: lookupErr } = await supabase
                .from('rentals')
                .select('id, status')
                .eq('id', realRentalId)
                .maybeSingle()
              if (lookupErr) throw lookupErr

              if (existingRental?.status) {
                if (existingRental.status === targetStatus) {
                  break
                }
                validateRentalStatusTransition(existingRental.status, targetStatus)
              }

              const { error } = await supabase
                .from('rentals')
                .update({ status: targetStatus })
                .eq('id', realRentalId)
              if (error) throw error
              break
            }

            case 'UPDATE_ITEM_STATUS': {
              const { item_id, status } = op.payload
              const realItemId = await resolveMappedId(item_id)
              const { data: existingItem, error: lookupErr } = await supabase
                .from('items')
                .select('id, code, status')
                .eq('id', realItemId)
                .maybeSingle()
              if (lookupErr) throw lookupErr
              enforcePermanentDamagedRule(existingItem as Item | null, status)

              const { error } = await supabase
                .from('items')
                .update({ status })
                .eq('id', realItemId)
              if (error) throw error
              break
            }

            default:
              throw new Error(`Unsupported offline operation type: ${String(op.type)}`)
          }

          await updateQueuedOperation(op.id, {
            status: 'synced',
            error_message: conflictOccurred ? 'Booked with pending conflict resolution' : null,
            syncing_started_at: null,
            lease_owner: null,
            lease_expires_at: null,
          })
          opStatusById.set(op.id, 'synced')
          result.successCount++
        } catch (err: unknown) {
          console.error(`[Sync] Operation ${op.id} (${op.type}) failed:`, err)
          result.failedCount++
          const msg =
            err instanceof Error && err.message
              ? err.message
              : typeof err === 'object' && err !== null && 'message' in err
              ? String((err as { message?: unknown }).message || 'Unknown network or database error')
              : 'Unknown network or database error'
          result.errors.push(msg)
          // Preserve original op.idempotency_key across retries
          await updateQueuedOperation(op.id, {
            status: 'failed',
            retry_count: (op.retry_count || 0) + 1,
            error_message: msg,
            syncing_started_at: null,
            lease_owner: null,
            lease_expires_at: null,
          })
          opStatusById.set(op.id, 'failed')
        }
      }

      // Safely clean up ID mappings only for mappings with zero remaining dependent queue items
      await cleanupCompletedIdMappings()

      // Refresh local cache after sync
      try {
        const [itemsRes, customersRes, rentalsRes, setsRes] = await Promise.all([
          supabase.from('items').select('*').is('deleted_at', null).order('code'),
          supabase.from('customers').select('*').is('deleted_at', null).order('name'),
          supabase
            .from('rentals')
            .select('*, customer:customers(*), rental_items(*, item:items(*)), payments(*)')
            .order('created_at', { ascending: false }),
          supabase
            .from('sets')
            .select('id, code, name, photo_url, pricing_method, fixed_price, status, created_at, deleted_at, set_items(id, set_id, item_id, item:items(*))')
            .is('deleted_at', null)
            .order('code'),
        ])

        if (!itemsRes.error && itemsRes.data) await setCachedInventory(itemsRes.data as Item[])
        if (!customersRes.error && customersRes.data) await setCachedCustomers(customersRes.data)
        if (!rentalsRes.error && rentalsRes.data) await setCachedRentals(rentalsRes.data as Rental[])
        if (!setsRes.error && setsRes.data) {
          const mappedSets: Set[] = (setsRes.data as SetRowWithItems[]).map((row) => {
            const { set_items, ...rest } = row
            return {
              ...rest,
              items: (set_items || [])
                .map((si) => (Array.isArray(si.item) ? si.item[0] : si.item))
                .filter((item): item is Item => Boolean(item)),
            }
          })
          await setCachedSets(mappedSets)
        }
      } catch (refreshErr) {
        console.warn('[Sync] Cache refresh warning:', refreshErr)
      }
    },
    { ownerId, leaseMs, nowMs: options?.nowMs }
  )

  if (!lockOutcome.acquired) {
    console.log('[Sync] Another tab is currently processing the offline queue; skipping concurrent run.')
    return result
  }

  return result
}
