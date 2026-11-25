import { Rental, RentalItem, Payment, RentalStatus, ItemCondition } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { computeBlockedRange, toPostgresDaterange } from '@/lib/logic/booking'
import { format } from 'date-fns'

let localRentalsStore: Rental[] = [
  {
    id: 'r1111111-1111-1111-1111-111111111111',
    customer_id: 'c1111111-1111-1111-1111-111111111111',
    pickup_date: format(new Date(), 'yyyy-MM-dd'),
    return_date: format(new Date(Date.now() + 2 * 24 * 3600 * 1000), 'yyyy-MM-dd'),
    rental_fee: 70000,
    advance_paid: 30000,
    deposit_amount: 50000,
    status: 'booked',
    notes: 'စမ်းသပ် ငှားရမ်းမှု နမူနာ',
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
      },
      {
        id: 'pay-2',
        rental_id: 'r1111111-1111-1111-1111-111111111111',
        type: 'deposit_in',
        amount: 50000,
        paid_at: new Date().toISOString(),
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
  deposit_amount: number
  notes?: string
  items: {
    item_id: string
    pieces_out: number
    condition_out?: ItemCondition
    photo_out_url?: string
  }[]
}

export interface ReturnRentalItemInput {
  rental_item_id: string
  pieces_in: number
  condition_in: ItemCondition
  condition_note?: string
  photo_in_url?: string
}

export interface ReturnRentalInput {
  rental_id: string
  actual_return_date: string
  items: ReturnRentalItemInput[]
  late_fee: number
  damage_fee: number
  deposit_refund_amount: number
  balance_paid: number
}

export const rentalsDal = {
  async getRentals(): Promise<Rental[]> {
    if (isSupabaseConfigured()) {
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
      return data as Rental[]
    }
    // Demo Mode Fallback
    return localRentalsStore.filter((r) => !r.deleted_at)
  },

  async getRentalById(id: string): Promise<Rental | null> {
    if (isSupabaseConfigured()) {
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
      return data as Rental
    }
    // Demo Mode Fallback
    return localRentalsStore.find((r) => r.id === id && !r.deleted_at) || null
  },

  async getActiveBookings(): Promise<{ itemId: string; blockedRange: string; rentalId: string; status: RentalStatus }[]> {
    if (isSupabaseConfigured()) {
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
    }

    // Demo Mode Fallback
    const results: { itemId: string; blockedRange: string; rentalId: string; status: RentalStatus }[] = []
    for (const r of localRentalsStore) {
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
    const blockedRange = toPostgresDaterange(
      computeBlockedRange(input.pickup_date, input.return_date, 0, 1)
    )

    if (isSupabaseConfigured()) {
      // 1. Insert parent rental
      const { data: rentalData, error: rentalError } = await supabase
        .from('rentals')
        .insert([
          {
            customer_id: input.customer_id,
            pickup_date: input.pickup_date,
            return_date: input.return_date,
            rental_fee: input.rental_fee,
            advance_paid: input.advance_paid,
            deposit_amount: input.deposit_amount,
            status: 'booked',
            notes: input.notes,
          },
        ])
        .select()
        .single()
      if (rentalError) throw rentalError

      // 2. Insert rental_items (database trigger will enforce no_double_booking constraint)
      const rentalItemsToInsert = input.items.map((item) => ({
        rental_id: rentalData.id,
        item_id: item.item_id,
        pieces_out: item.pieces_out,
        condition_out: item.condition_out || 'good',
        photo_out_url: item.photo_out_url,
        blocked_range: blockedRange,
      }))

      const { error: itemsError } = await supabase
        .from('rental_items')
        .insert(rentalItemsToInsert)
      if (itemsError) throw itemsError

      // 3. Insert advance & deposit payments
      const initialPayments = []
      if (input.advance_paid > 0) {
        initialPayments.push({
          rental_id: rentalData.id,
          type: 'advance',
          amount: input.advance_paid,
        })
      }
      if (input.deposit_amount > 0) {
        initialPayments.push({
          rental_id: rentalData.id,
          type: 'deposit_in',
          amount: input.deposit_amount,
        })
      }
      if (initialPayments.length > 0) {
        const { error: payError } = await supabase.from('payments').insert(initialPayments)
        if (payError) throw payError
      }

      return rentalData as Rental
    }

    // Demo Mode Fallback
    const newRentalId = `rental-${Date.now()}`
    const newRentalItems: RentalItem[] = input.items.map((it, idx) => ({
      id: `ri-${Date.now()}-${idx}`,
      rental_id: newRentalId,
      item_id: it.item_id,
      pieces_out: it.pieces_out,
      pieces_in: null,
      condition_out: it.condition_out || 'good',
      condition_in: null,
      photo_out_url: it.photo_out_url,
      blocked_range: blockedRange,
      is_active: true,
      created_at: new Date().toISOString(),
    }))

    const newPayments: Payment[] = []
    if (input.advance_paid > 0) {
      newPayments.push({
        id: `pay-${Date.now()}-1`,
        rental_id: newRentalId,
        type: 'advance',
        amount: input.advance_paid,
        paid_at: new Date().toISOString(),
      })
    }
    if (input.deposit_amount > 0) {
      newPayments.push({
        id: `pay-${Date.now()}-2`,
        rental_id: newRentalId,
        type: 'deposit_in',
        amount: input.deposit_amount,
        paid_at: new Date().toISOString(),
      })
    }

    const created: Rental = {
      id: newRentalId,
      customer_id: input.customer_id,
      pickup_date: input.pickup_date,
      return_date: input.return_date,
      rental_fee: input.rental_fee,
      advance_paid: input.advance_paid,
      deposit_amount: input.deposit_amount,
      status: 'booked',
      notes: input.notes,
      rental_items: newRentalItems,
      payments: newPayments,
      created_at: new Date().toISOString(),
      deleted_at: null,
    }

    localRentalsStore.unshift(created)
    return created
  },

  async updateRentalStatus(id: string, status: RentalStatus): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('rentals')
        .update({ status })
        .eq('id', id)
      if (error) throw error
      return
    }

    // Demo Mode Fallback
    const rental = localRentalsStore.find((r) => r.id === id)
    if (rental) {
      rental.status = status
      if (status === 'cancelled' || status === 'returned') {
        rental.rental_items?.forEach((ri) => (ri.is_active = false))
      } else {
        rental.rental_items?.forEach((ri) => (ri.is_active = true))
      }
    }
  },

  async completeReturn(input: ReturnRentalInput): Promise<void> {
    if (isSupabaseConfigured()) {
      // 1. Update rental status & actual return date
      const { error: rentErr } = await supabase
        .from('rentals')
        .update({
          status: 'returned',
          actual_return_date: input.actual_return_date,
        })
        .eq('id', input.rental_id)
      if (rentErr) throw rentErr

      // 2. Update rental items inspection results
      for (const item of input.items) {
        const { error: itemErr } = await supabase
          .from('rental_items')
          .update({
            pieces_in: item.pieces_in,
            condition_in: item.condition_in,
            condition_note: item.condition_note,
            photo_in_url: item.photo_in_url,
          })
          .eq('id', item.rental_item_id)
        if (itemErr) throw itemErr
      }

      // 3. Record closing payments
      const newPayments: any[] = []
      if (input.balance_paid > 0) {
        newPayments.push({
          rental_id: input.rental_id,
          type: 'balance',
          amount: input.balance_paid,
        })
      }
      if (input.late_fee > 0) {
        newPayments.push({
          rental_id: input.rental_id,
          type: 'late_fee',
          amount: input.late_fee,
        })
      }
      if (input.damage_fee > 0) {
        newPayments.push({
          rental_id: input.rental_id,
          type: 'damage_fee',
          amount: input.damage_fee,
        })
      }
      if (input.deposit_refund_amount > 0) {
        newPayments.push({
          rental_id: input.rental_id,
          type: 'deposit_refund',
          amount: input.deposit_refund_amount,
        })
      }
      if (newPayments.length > 0) {
        const { error: payErr } = await supabase.from('payments').insert(newPayments)
        if (payErr) throw payErr
      }
      return
    }

    // Demo Mode Fallback
    const rental = localRentalsStore.find((r) => r.id === input.rental_id)
    if (!rental) throw new Error('Rental not found')

    rental.status = 'returned'
    rental.actual_return_date = input.actual_return_date
    rental.rental_items?.forEach((ri) => {
      ri.is_active = false
      const match = input.items.find((it) => it.rental_item_id === ri.id)
      if (match) {
        ri.pieces_in = match.pieces_in
        ri.condition_in = match.condition_in
        ri.condition_note = match.condition_note
        ri.photo_in_url = match.photo_in_url
      }
    })

    if (!rental.payments) rental.payments = []
    if (input.balance_paid > 0) {
      rental.payments.push({
        id: `pay-${Date.now()}-bal`,
        rental_id: rental.id,
        type: 'balance',
        amount: input.balance_paid,
        paid_at: new Date().toISOString(),
      })
    }
    if (input.late_fee > 0) {
      rental.payments.push({
        id: `pay-${Date.now()}-late`,
        rental_id: rental.id,
        type: 'late_fee',
        amount: input.late_fee,
        paid_at: new Date().toISOString(),
      })
    }
    if (input.damage_fee > 0) {
      rental.payments.push({
        id: `pay-${Date.now()}-dmg`,
        rental_id: rental.id,
        type: 'damage_fee',
        amount: input.damage_fee,
        paid_at: new Date().toISOString(),
      })
    }
    if (input.deposit_refund_amount > 0) {
      rental.payments.push({
        id: `pay-${Date.now()}-ref`,
        rental_id: rental.id,
        type: 'deposit_refund',
        amount: input.deposit_refund_amount,
        paid_at: new Date().toISOString(),
      })
    }
  },
}
