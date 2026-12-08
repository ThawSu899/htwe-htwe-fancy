import { Rental, RentalItem, Payment, RentalStatus, ItemCondition, AllowedPaymentType } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { computeBlockedRange, toPostgresDaterange } from '@/lib/logic/booking'
import { itemsDal } from '@/lib/dal/items'
import { getCachedRentals, setCachedRentals, enqueueOperation } from '@/lib/offline/db'
import { format } from 'date-fns'

let localRentalsStore: Rental[] = [
  {
    id: 'r1111111-1111-1111-1111-111111111111',
    customer_id: 'c1111111-1111-1111-1111-111111111111',
    pickup_date: format(new Date(), 'yyyy-MM-dd'),
    return_date: format(new Date(Date.now() + 2 * 24 * 3600 * 1000), 'yyyy-MM-dd'),
    rental_fee: 70000,
    advance_paid: 30000,
    deposit_amount: 0,
    status: 'booked',
    notes: 'စမ်းသပ် ငှားရမ်းမှု နမူနာ',
    idempotency_key: 'idemp-init-1',
    created_at: new Date().toISOString(),
    rental_items: [
      {
        id: 'ri-1',
        rental_id: 'r1111111-1111-1111-1111-111111111111',
        item_id: 'i1111111-1111-1111-1111-111111111111',
        pieces_out: 5,
        pieces_in: null,
        condition_out: 'good',
        condition_in: null,
        condition_note: 'စုံလင်ကောင်းမွန်',
        photo_out_url: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=600&q=80',
        photo_in_url: null,
        blocked_range: `[${format(new Date(), 'yyyy-MM-dd')}, ${format(new Date(Date.now() + 3 * 24 * 3600 * 1000), 'yyyy-MM-dd')}]`,
        is_active: true,
      },
    ],
    payments: [
      {
        id: 'pay-1',
        rental_id: 'r1111111-1111-1111-1111-111111111111',
        type: 'advance',
        amount: 30000,
        paid_at: new Date().toISOString(),
        payment_method: 'cash',
        idempotency_key: 'idemp-pay-1',
      },
    ],
  },
]

export interface CreateRentalInput {
  customer_id: string
  pickup_date: string
  return_date: string
  rental_fee: number
  advance_paid: number
  deposit_amount?: number // Always 0 in Phase 5.7+
  notes?: string
  set_id?: string
  items?: {
    item_id: string
    pieces_out: number
    condition_out?: ItemCondition
    photo_out_url?: string
  }[]
  item_ids?: string[]
}

export interface ReturnRentalItemInput {
  rental_item_id: string
  item_id?: string
  pieces_in: number
  condition_in: ItemCondition
  condition_note?: string
  photo_in_url?: string
}

export interface ReturnRentalInput {
  rental_id: string
  actual_return_date: string
  items: ReturnRentalItemInput[]
  late_fee: number // Always 0 in Phase 5.7+
  damage_fee: number
  deposit_refund_amount?: number // Always 0 in Phase 5.7+
  balance_paid: number
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export const rentalsDal = {
  async getRentals(): Promise<Rental[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('rentals')
          .select(`
            *,
            customer:customers(*),
            rental_items(
              *,
              item:items_staff_view(*)
            ),
            payments(*)
          `)
          .is('deleted_at', null)
          .order('pickup_date', { ascending: false })
        if (error) throw error
        if (data && data.length > 0) {
          setCachedRentals(data as Rental[]).catch(() => {})
        }
        return data as Rental[]
      } catch (err) {
        console.warn('[rentalsDal] Supabase query failed, falling back to offline cache:', err)
        const cached = await getCachedRentals()
        if (cached && cached.length > 0) {
          return cached.filter((r) => !r.deleted_at)
        }
      }
    }

    const cached = await getCachedRentals()
    if (cached && cached.length > 0) {
      return cached.filter((r) => !r.deleted_at)
    }

    // Demo Mode Fallback
    return localRentalsStore.filter((r) => !r.deleted_at)
  },

  async getRentalById(id: string): Promise<Rental | null> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('rentals')
          .select(`
            *,
            customer:customers(*),
            rental_items(
              *,
              item:items_staff_view(*)
            ),
            payments(*)
          `)
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle()
        if (error) throw error
        if (data) return data as Rental
      } catch (err) {
        console.warn('[rentalsDal] getRentalById failed on server, checking cache:', err)
      }
    }

    const cached = await getCachedRentals()
    const foundCached = cached.find((r) => r.id === id && !r.deleted_at)
    if (foundCached) return foundCached

    // Demo Mode Fallback
    return localRentalsStore.find((r) => r.id === id && !r.deleted_at) || null
  },

  async getActiveBookings(): Promise<{ itemId: string; blockedRange: string; rentalId: string; status: RentalStatus }[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('rental_items')
          .select('item_id, blocked_range, rental_id, rentals(status, deleted_at)')
          .eq('is_active', true)
        if (error) throw error
        return (data || []).map((row: any) => ({
          itemId: row.item_id,
          blockedRange: row.blocked_range,
          rentalId: row.rental_id,
          status: row.rentals?.status,
        }))
      } catch (err) {
        console.warn('[rentalsDal] getActiveBookings failed on server, checking cache:', err)
      }
    }

    // Demo / Offline Mode Fallback
    const cachedRentals = await getCachedRentals()
    const allRentals = cachedRentals.length > 0 ? cachedRentals : localRentalsStore
    const results: { itemId: string; blockedRange: string; rentalId: string; status: RentalStatus }[] = []
    for (const r of allRentals) {
      if (r.deleted_at || r.status === 'cancelled' || r.status === 'returned') continue
      for (const ri of r.rental_items || []) {
        if (ri.is_active && ri.blocked_range) {
          results.push({
            itemId: ri.item_id,
            blockedRange: ri.blocked_range,
            rentalId: r.id,
            status: r.status,
          })
        }
      }
    }
    return results
  },

  async createRental(input: CreateRentalInput): Promise<Rental> {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine
    const blockedRange = toPostgresDaterange(
      computeBlockedRange(input.pickup_date, input.return_date, 0, 1)
    )
    const rentalIdempotencyKey = generateUuid()

    const resolvedItems =
      input.items && Array.isArray(input.items) && input.items.length > 0
        ? input.items
        : ((input as any).item_ids || []).map((id: string) => ({
            item_id: id,
            pieces_out: 1,
            condition_out: 'good' as const,
          }))

    if (isSupabaseConfigured() && !isOffline) {
      try {
        // 1. Insert parent rental with deposit_amount = 0 and unique idempotency_key
        const { data: rentalData, error: rentalError } = await supabase
          .from('rentals')
          .insert([
            {
              customer_id: input.customer_id,
              pickup_date: input.pickup_date,
              return_date: input.return_date,
              rental_fee: input.rental_fee,
              advance_paid: input.advance_paid,
              deposit_amount: 0, // Phase 5.7+ chk_rental_deposit_zero
              status: 'booked',
              notes: input.notes,
              idempotency_key: rentalIdempotencyKey,
            },
          ])
          .select()
          .single()
        if (rentalError) throw rentalError

        const rentalId = rentalData.id

        // 2. Insert rental_items
        const rentalItemsPayload = resolvedItems.map((item: any) => ({
          rental_id: rentalId,
          item_id: item.item_id,
          pieces_out: item.pieces_out,
          condition_out: item.condition_out || 'good',
          photo_out_url: item.photo_out_url || null,
          blocked_range: blockedRange,
          is_active: true,
        }))

        const { error: itemsError } = await supabase
          .from('rental_items')
          .insert(rentalItemsPayload)
        if (itemsError) throw itemsError

        // 3. Insert advance payment record if advance_paid > 0
        if (input.advance_paid > 0) {
          const paymentIdempotencyKey = generateUuid()
          const { error: payError } = await supabase
            .from('payments')
            .insert([
              {
                rental_id: rentalId,
                type: 'advance',
                amount: input.advance_paid,
                payment_method: 'cash',
                idempotency_key: paymentIdempotencyKey,
              },
            ])
          if (payError) throw payError
        }

        const completeRental = await this.getRentalById(rentalId)
        return completeRental || (rentalData as Rental)
      } catch (err: any) {
        // Re-throw exclusion constraint violations immediately so the UI can notify user of booking overlap
        if (
          err?.code === '23P01' || 
          err?.code === '23505' || 
          err?.code?.startsWith('23') || 
          err?.message?.includes('exclusion') || 
          err?.message?.includes('violates')
        ) {
          throw err
        }
        console.warn('[rentalsDal] Server createRental failed, queuing offline operation:', err)
      }
    }

    // Offline Queue Fallback
    const tempRentalId = generateUuid()
    await enqueueOperation({
      type: 'CREATE_RENTAL',
      payload: {
        temp_id: tempRentalId,
        idempotency_key: rentalIdempotencyKey,
        customer_id: input.customer_id,
        pickup_date: input.pickup_date,
        return_date: input.return_date,
        rental_fee: input.rental_fee,
        advance_paid: input.advance_paid,
        deposit_amount: 0,
        notes: input.notes,
        items: input.items,
      },
    })

    const optimisticRental: Rental = {
      id: tempRentalId,
      customer_id: input.customer_id,
      pickup_date: input.pickup_date,
      return_date: input.return_date,
      rental_fee: input.rental_fee,
      advance_paid: input.advance_paid,
      deposit_amount: 0,
      status: 'booked',
      notes: input.notes || null,
      idempotency_key: rentalIdempotencyKey,
      created_at: new Date().toISOString(),
      rental_items: resolvedItems.map((it: any, idx: number) => ({
        id: `ri-${tempRentalId}-${idx}`,
        rental_id: tempRentalId,
        item_id: it.item_id,
        pieces_out: it.pieces_out,
        pieces_in: null,
        condition_out: it.condition_out || 'good',
        condition_in: null,
        condition_note: null,
        photo_out_url: it.photo_out_url || null,
        photo_in_url: null,
        blocked_range: blockedRange,
        is_active: true,
      })),
      payments:
        input.advance_paid > 0
          ? [
              {
                id: `pay-${tempRentalId}`,
                rental_id: tempRentalId,
                type: 'advance',
                amount: input.advance_paid,
                paid_at: new Date().toISOString(),
                payment_method: 'cash',
                idempotency_key: generateUuid(),
              },
            ]
          : [],
    }

    const cached = await getCachedRentals()
    await setCachedRentals([optimisticRental, ...cached])
    localRentalsStore.unshift(optimisticRental)
    return optimisticRental
  },

  async completeReturn(input: ReturnRentalInput): Promise<void> {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine

    if (isSupabaseConfigured() && !isOffline) {
      try {
        // 1. Update rental status to returned
        const { error: rentalError } = await supabase
          .from('rentals')
          .update({
            status: 'returned',
            actual_return_date: input.actual_return_date,
          })
          .eq('id', input.rental_id)
        if (rentalError) throw rentalError

        // 2. Update rental_items and items table
        for (const item of input.items) {
          const { error: itemUpdateError } = await supabase
            .from('rental_items')
            .update({
              pieces_in: item.pieces_in,
              condition_in: item.condition_in,
              condition_note: item.condition_note,
              photo_in_url: item.photo_in_url,
              is_active: false,
            })
            .eq('id', item.rental_item_id)
          if (itemUpdateError) throw itemUpdateError

          if (item.condition_in === 'damaged') {
            if (item.item_id) {
              await supabase.from('items').update({ status: 'damaged' }).eq('id', item.item_id)
            } else {
              const { data: riData } = await supabase
                .from('rental_items')
                .select('item_id')
                .eq('id', item.rental_item_id)
                .single()
              if (riData?.item_id) {
                await supabase.from('items').update({ status: 'damaged' }).eq('id', riData.item_id)
              }
            }
          } else if (item.condition_in === 'good') {
            if (item.item_id) {
              await supabase.from('items').update({ status: 'available' }).eq('id', item.item_id)
            } else {
              const { data: riData } = await supabase
                .from('rental_items')
                .select('item_id')
                .eq('id', item.rental_item_id)
                .single()
              if (riData?.item_id) {
                await supabase.from('items').update({ status: 'available' }).eq('id', riData.item_id)
              }
            }
          }
        }

        // 3. Record balance payment
        if (input.balance_paid > 0) {
          await this.recordPayment(input.rental_id, 'balance', input.balance_paid)
        }

        // 4. Record damage fee payment
        if (input.damage_fee > 0) {
          await this.recordPayment(input.rental_id, 'damage_fee', input.damage_fee)
        }

        const updated = await this.getRentalById(input.rental_id)
        if (updated) {
          const cached = await getCachedRentals()
          await setCachedRentals(cached.map((r) => (r.id === input.rental_id ? updated : r)))
        }
        return
      } catch (err: any) {
        console.warn('[rentalsDal] Server completeReturn failed, queuing offline operation:', err)
      }
    }

    // Offline Queue Fallback
    await enqueueOperation({
      type: 'RETURN_RENTAL',
      payload: {
        rental_id: input.rental_id,
        actual_return_date: input.actual_return_date,
        items: input.items,
        damage_fee: input.damage_fee,
        balance_paid: input.balance_paid,
      },
    })

    const cached = await getCachedRentals()
    const target = cached.find((r) => r.id === input.rental_id)
    if (target) {
      target.status = 'returned'
      target.actual_return_date = input.actual_return_date
      await setCachedRentals(cached)
    }

    const localTarget = localRentalsStore.find((r) => r.id === input.rental_id)
    if (localTarget) {
      localTarget.status = 'returned'
      localTarget.actual_return_date = input.actual_return_date
    }
  },

  async addPayment(input: {
    rental_id: string
    type: AllowedPaymentType
    amount: number
    payment_method?: 'cash'
    notes?: string
    idempotency_key?: string
  }): Promise<Payment> {
    return this.recordPayment(
      input.rental_id,
      input.type,
      input.amount,
      input.notes,
      input.idempotency_key
    )
  },

  async recordPayment(
    rentalId: string,
    type: AllowedPaymentType,
    amount: number,
    notes?: string,
    customIdempotencyKey?: string
  ): Promise<Payment> {
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine
    const idempotencyKey = customIdempotencyKey || generateUuid()

    if (isSupabaseConfigured() && !isOffline) {
      try {
        const { data, error } = await supabase
          .from('payments')
          .insert([
            {
              rental_id: rentalId,
              type,
              amount,
              payment_method: 'cash',
              idempotency_key: idempotencyKey,
            },
          ])
          .select()
          .single()
        if (error) throw error
        return data as Payment
      } catch (err: any) {
        if (
          err?.code === '23505' || 
          err?.code?.startsWith('23') || 
          err?.message?.includes('duplicate key') ||
          err?.message?.includes('violates')
        ) {
          throw err
        }
        console.warn('[rentalsDal] Server recordPayment failed, queuing offline:', err)
      }
    }

    // Offline Queue Fallback
    await enqueueOperation({
      type: 'CREATE_PAYMENT',
      payload: {
        rental_id: rentalId,
        type,
        amount,
        payment_method: 'cash',
        idempotency_key: idempotencyKey,
        notes,
      },
    })

    const newPayment: Payment = {
      id: `pay-${Date.now()}`,
      rental_id: rentalId,
      type,
      amount,
      paid_at: new Date().toISOString(),
      payment_method: 'cash',
      idempotency_key: idempotencyKey,
    }

    const r = localRentalsStore.find((item) => item.id === rentalId)
    if (r) {
      if (!r.payments) r.payments = []
      r.payments.push(newPayment)
    }

    return newPayment
  },

  async updateRentalStatus(id: string, status: RentalStatus): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('rentals')
        .update({ status })
        .eq('id', id)
      if (error) throw error
      const cached = await getCachedRentals()
      await setCachedRentals(cached.map((r) => (r.id === id ? { ...r, status } : r)))
      return
    }

    const target = localRentalsStore.find((r) => r.id === id)
    if (target) {
      target.status = status
    }
  },
}
