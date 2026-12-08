import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  openOfflineDB,
  getQueuedOperations,
  updateQueuedOperation,
  setCachedInventory,
  setCachedRentals,
  setCachedCustomers,
} from './db'
import { QueuedOperation, Rental, Item } from '@/types/database'
import { computeBlockedRange, toPostgresDaterange } from '@/lib/logic/booking'

export interface SyncResult {
  totalProcessed: number
  successCount: number
  conflictCount: number
  failedCount: number
  errors: string[]
}

// In-memory mapping of temporary offline IDs to created server UUIDs
const idMap = new Map<string, string>()

export async function processSyncQueue(): Promise<SyncResult> {
  const result: SyncResult = {
    totalProcessed: 0,
    successCount: 0,
    conflictCount: 0,
    failedCount: 0,
    errors: [],
  }

  if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return result
  }

  const ops = await getQueuedOperations()
  const pendingOps = ops.filter((op) => op.status === 'pending' || op.status === 'failed')

  if (pendingOps.length === 0) {
    return result
  }

  console.log(`[Sync] Processing ${pendingOps.length} queued offline operations...`)

  for (const op of pendingOps) {
    result.totalProcessed++
    await updateQueuedOperation(op.id, { status: 'syncing' })

    try {
      let conflictOccurred = false
      const opType = (op.type || '').toUpperCase()

      switch (opType) {
        case 'CREATE_CUSTOMER': {
          const payload = { ...op.payload }
          delete payload.temp_id

          // Check if customer with same phone already exists
          const { data: existingCust } = await supabase
            .from('customers')
            .select('id')
            .eq('phone', payload.phone)
            .maybeSingle()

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

          if (op.payload.temp_id) {
            idMap.set(op.payload.temp_id, customerId)
          }
          break
        }

        case 'UPDATE_CUSTOMER': {
          const { id, ...updates } = op.payload
          const realId = idMap.get(id) || id
          const { error } = await supabase
            .from('customers')
            .update(updates)
            .eq('id', realId)
          if (error) throw error
          break
        }

        case 'CREATE_RENTAL': {
          const payload = { ...op.payload }
          const customerId = idMap.get(payload.customer_id) || payload.customer_id
          const pickupDate = payload.pickup_date
          const returnDate = payload.return_date
          const resolvedItems: any[] = payload.items || (payload.item_ids ? payload.item_ids.map((id: string) => ({ item_id: id, pieces_out: 1 })) : [])
          const itemIds: string[] = resolvedItems.map((i: any) => i.item_id)

          // 1. Conflict Check: Check for overlapping active rentals for any of these items
          // Exclude cancelled or pending_conflict rentals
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

          // Determine date overlap
          let conflictingRental: any = null
          let conflictingItemId: string | null = null

          const targetBlockedRange = computeBlockedRange(pickupDate, returnDate)
          const targetStart = new Date(targetBlockedRange.start).getTime()
          const targetEnd = new Date(targetBlockedRange.end).getTime()

          if (existingRentals && existingRentals.length > 0) {
            for (const er of existingRentals) {
              const r = er.rental as any
              if (!r) continue

              const existingBlocked = computeBlockedRange(r.pickup_date, r.return_date)
              const exStart = new Date(existingBlocked.start).getTime()
              const exEnd = new Date(existingBlocked.end).getTime()

              // Overlap formula: max(start1, start2) <= min(end1, end2)
              if (Math.max(targetStart, exStart) <= Math.min(targetEnd, exEnd)) {
                conflictingRental = r
                conflictingItemId = er.item_id
                break
              }
            }
          }

          if (conflictingRental) {
            // CONFLICT DETECTED:
            // Never use first-sync-wins! Contending booking is saved with status = 'pending_conflict'
            // and an offline_conflicts entry is created for owner/operator resolution.
            conflictOccurred = true
            result.conflictCount++

            const { data: conflictRental, error: crErr } = await supabase
              .from('rentals')
              .insert([
                {
                  customer_id: customerId,
                  pickup_date: pickupDate,
                  return_date: returnDate,
                  rental_fee: payload.rental_fee,
                  advance_paid: payload.advance_paid || 0,
                  deposit_amount: 0,
                  status: 'pending_conflict',
                  notes: `[Offline Conflict] တိုက်ဆိုင်မှုဖြစ်ပေါ်နေသော အော့ဖ်လိုင်းငှားရမ်းမှု - စစ်ဆေးရန်လိုအပ်`,
                  idempotency_key: op.idempotency_key,
                },
              ])
              .select('id')
              .single()

            if (crErr) throw crErr

            if (payload.temp_id) {
              idMap.set(payload.temp_id, conflictRental.id)
            }

            // Insert contending rental_items with is_active = false so exclusion constraint is not violated
            const conflictItemsToInsert = resolvedItems.map((i: any) => ({
              rental_id: conflictRental.id,
              item_id: i.item_id,
              pieces_out: i.pieces_out || 1,
              condition_out: i.condition_out || 'good',
              photo_out_url: i.photo_out_url || null,
              blocked_range: toPostgresDaterange(computeBlockedRange(pickupDate, returnDate)),
              is_active: false,
            }))

            if (conflictItemsToInsert.length > 0) {
              const { error: ciErr } = await supabase.from('rental_items').insert(conflictItemsToInsert)
              if (ciErr) {
                console.error('[Sync] Error inserting conflict rental_items:', ciErr)
              }
            }

            // Insert into offline_conflicts table
            const { error: ocErr } = await supabase.from('offline_conflicts').insert([
              {
                client_tx_id: op.idempotency_key,
                customer_id: customerId,
                item_id: conflictingItemId,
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
            // NO CONFLICT: Normal insertion
            const { data: newRental, error: rentErr } = await supabase
              .from('rentals')
              .insert([
                {
                  customer_id: customerId,
                  pickup_date: pickupDate,
                  return_date: returnDate,
                  rental_fee: payload.rental_fee,
                  advance_paid: payload.advance_paid || 0,
                  deposit_amount: 0,
                  status: 'booked',
                  notes: payload.notes || null,
                  idempotency_key: op.idempotency_key,
                },
              ])
              .select('id')
              .single()

            if (rentErr) throw rentErr

            if (payload.temp_id) {
              idMap.set(payload.temp_id, newRental.id)
            }

            // Insert rental_items
            const itemsToInsert = resolvedItems.map((i: any) => ({
              rental_id: newRental.id,
              item_id: i.item_id,
              pieces_out: i.pieces_out || 1,
              condition_out: i.condition_out || 'good',
              photo_out_url: i.photo_out_url || null,
              blocked_range: toPostgresDaterange(computeBlockedRange(pickupDate, returnDate)),
              is_active: true,
            }))

            const { error: itemsErr } = await supabase
              .from('rental_items')
              .insert(itemsToInsert)

            if (itemsErr) throw itemsErr

            // Record initial advance payment if paid
            if (payload.advance_paid && payload.advance_paid > 0) {
              await supabase.from('payments').insert([
                {
                  rental_id: newRental.id,
                  type: 'advance',
                  amount: payload.advance_paid,
                  payment_method: 'cash',
                  idempotency_key: `${op.idempotency_key}-adv`,
                },
              ])
            }
          }
          break
        }

        case 'CREATE_PAYMENT': {
          const payload = { ...op.payload }
          const realRentalId = idMap.get(payload.rental_id) || payload.rental_id
          const { error } = await supabase.from('payments').insert([
            {
              rental_id: realRentalId,
              type: payload.type || 'balance',
              amount: payload.amount,
              payment_method: 'cash',
              idempotency_key: op.idempotency_key,
            },
          ])
          if (error) throw error
          break
        }

        case 'RETURN_RENTAL': {
          const { actual_return_date, items, remaining_balance, damage_fee } = op.payload
          const realRentalId = idMap.get(op.payload.rental_id) || op.payload.rental_id

          // Update rental status
          const { error: rErr } = await supabase
            .from('rentals')
            .update({
              status: 'returned',
              actual_return_date: actual_return_date || new Date().toISOString().split('T')[0],
            })
            .eq('id', realRentalId)

          if (rErr) throw rErr

          // Deactivate rental items & record return condition
          for (const itemReturn of items || []) {
            await supabase
              .from('rental_items')
              .update({
                is_active: false,
                pieces_in: itemReturn.pieces_in,
                condition_in: itemReturn.condition_in,
                condition_note: itemReturn.condition_note || null,
                photo_in_url: itemReturn.photo_in_url || null,
              })
              .eq('id', itemReturn.rental_item_id)

            // If marked damaged, permanently update item status to 'damaged'
            if (
              itemReturn.condition_in === 'broken' ||
              itemReturn.condition_in === 'lost' ||
              itemReturn.condition_in === 'damaged'
            ) {
              if (itemReturn.item_id) {
                await supabase
                  .from('items')
                  .update({ status: 'damaged' })
                  .eq('id', itemReturn.item_id)
              }
            }
          }

          // Record balance payment if collected
          if (remaining_balance && remaining_balance > 0) {
            await supabase.from('payments').insert([
              {
                rental_id: realRentalId,
                type: 'balance',
                amount: remaining_balance,
                payment_method: 'cash',
                idempotency_key: `${op.idempotency_key}-bal`,
              },
            ])
          }

          // Record damage fee if collected
          if (damage_fee && damage_fee > 0) {
            await supabase.from('payments').insert([
              {
                rental_id: realRentalId,
                type: 'damage_fee',
                amount: damage_fee,
                payment_method: 'cash',
                idempotency_key: `${op.idempotency_key}-dmg`,
              },
            ])
          }
          break
        }

        case 'UPDATE_ITEM_STATUS': {
          const { item_id, status } = op.payload
          const { error } = await supabase
            .from('items')
            .update({ status })
            .eq('id', item_id)
          if (error) throw error
          break
        }
      }

      await updateQueuedOperation(op.id, {
        status: 'synced',
        error_message: conflictOccurred ? 'Booked with pending conflict resolution' : null,
      })
      result.successCount++
    } catch (err: any) {
      console.error(`[Sync] Operation ${op.id} (${op.type}) failed:`, err)
      result.failedCount++
      const msg = err.message || 'Unknown network or database error'
      result.errors.push(msg)
      await updateQueuedOperation(op.id, {
        status: 'failed',
        retry_count: (op.retry_count || 0) + 1,
        error_message: msg,
      })
    }
  }

  // Refresh local cache after sync
  try {
    const [itemsRes, customersRes, rentalsRes] = await Promise.all([
      supabase.from('items').select('*').is('deleted_at', null).order('code'),
      supabase.from('customers').select('*').is('deleted_at', null).order('name'),
      supabase.from('rentals').select('*, customer:customers(*), rental_items(*, item:items(*)), payments(*)').order('created_at', { ascending: false }),
    ])

    if (itemsRes.data) await setCachedInventory(itemsRes.data as Item[])
    if (customersRes.data) await setCachedCustomers(customersRes.data)
    if (rentalsRes.data) await setCachedRentals(rentalsRes.data as Rental[])
  } catch (refreshErr) {
    console.warn('[Sync] Cache refresh warning:', refreshErr)
  }

  return result
}
