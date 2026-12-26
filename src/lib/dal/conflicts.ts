import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { OfflineConflict } from '@/types/database'
import { computeBlockedRange, toPostgresDaterange } from '@/lib/logic/booking'
import {
  isConstraintOrValidationError,
  markBackendOffline,
  shouldSkipRemoteFetch,
} from '@/lib/dal/offlineHelpers'

export const conflictsDal = {
  async getConflicts(status: 'pending' | 'approved' | 'resolved' | 'rejected' | 'all' = 'pending'): Promise<OfflineConflict[]> {
    if (!isSupabaseConfigured() || shouldSkipRemoteFetch()) return []

    try {
      let query = supabase
        .from('offline_conflicts')
        .select(`
          *,
          customer:customers (*),
          item:items (*),
          existing_rental:rentals!existing_rental_id (
            id,
            pickup_date,
            return_date,
            rental_fee,
            status,
            customer:customers (name, phone)
          ),
          contending_rental:rentals!contending_rental_id (
            id,
            pickup_date,
            return_date,
            rental_fee,
            status,
            customer:customers (name, phone)
          )
        `)
        .order('created_at', { ascending: false })

      if (status !== 'all') {
        query = query.eq('status', status)
      }

      const { data, error } = await query
      if (error) throw error
      return (data || []) as OfflineConflict[]
    } catch (err) {
      if (!isConstraintOrValidationError(err)) markBackendOffline()
      console.warn('[conflictsDal] Remote getConflicts failed, returning empty list:', err)
      return []
    }
  },

  async resolveConflictReassignItem(
    conflictId: string,
    contendingRentalId: string,
    oldItemId: string,
    newItemId: string
  ): Promise<void> {
    if (!isSupabaseConfigured()) return

    // 1. Update contending rental's rental_items
    const { error: riErr } = await supabase
      .from('rental_items')
      .update({
        item_id: newItemId,
        is_active: true,
      })
      .eq('rental_id', contendingRentalId)
      .eq('item_id', oldItemId)

    if (riErr) throw riErr

    // 2. Activate contending rental to 'booked'
    const { error: rErr } = await supabase
      .from('rentals')
      .update({
        status: 'booked',
        notes: '[Conflict Resolved] အခြားပစ္စည်းဖြင့် အစားထိုး အတည်ပြုပြီး',
      })
      .eq('id', contendingRentalId)

    if (rErr) throw rErr

    // 3. Mark conflict as resolved (approved)
    const { error: cErr } = await supabase
      .from('offline_conflicts')
      .update({
        status: 'approved',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', conflictId)

    if (cErr) throw cErr
  },

  async resolveConflictAdjustDates(
    conflictId: string,
    contendingRentalId: string,
    newPickupDate: string,
    newReturnDate: string
  ): Promise<void> {
    if (!isSupabaseConfigured()) return

    const blocked = computeBlockedRange(newPickupDate, newReturnDate)

    // 1. Update rental dates and status
    const { error: rErr } = await supabase
      .from('rentals')
      .update({
        pickup_date: newPickupDate,
        return_date: newReturnDate,
        status: 'booked',
        notes: `[Conflict Resolved] ရက်စွဲ (${newPickupDate} မှ ${newReturnDate}) သို့ ပြောင်းလဲ အတည်ပြုပြီး`,
      })
      .eq('id', contendingRentalId)

    if (rErr) throw rErr

    // 2. Update blocked range on rental_items
    const { error: riErr } = await supabase
      .from('rental_items')
      .update({
        blocked_range: toPostgresDaterange(blocked),
        is_active: true,
      })
      .eq('rental_id', contendingRentalId)

    if (riErr) throw riErr

    // 3. Mark conflict as resolved (approved)
    const { error: cErr } = await supabase
      .from('offline_conflicts')
      .update({
        status: 'approved',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', conflictId)

    if (cErr) throw cErr
  },

  async rejectConflict(conflictId: string, contendingRentalId: string, reason: string): Promise<void> {
    if (!isSupabaseConfigured()) return

    // 1. Cancel the contending rental
    const { error: rErr } = await supabase
      .from('rentals')
      .update({
        status: 'cancelled',
        notes: `[Conflict Rejected] ပယ်ဖျက်ရခြင်းအကြောင်းရင်း: ${reason}`,
      })
      .eq('id', contendingRentalId)

    if (rErr) throw rErr

    // 2. Deactivate rental_items
    await supabase
      .from('rental_items')
      .update({ is_active: false })
      .eq('rental_id', contendingRentalId)

    // 3. Mark conflict as rejected
    const { error: cErr } = await supabase
      .from('offline_conflicts')
      .update({
        status: 'rejected',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', conflictId)

    if (cErr) throw cErr
  },
}
