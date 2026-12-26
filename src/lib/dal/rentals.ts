import {
  Customer,
  Item,
  Rental,
  RentalItem,
  Payment,
  RentalStatus,
  ItemCondition,
  AllowedPaymentType,
} from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  checkSetAvailability as checkSetRangeAvailability,
  computeBlockedRange,
  parsePostgresDaterange,
  toPostgresDaterange,
} from '@/lib/logic/booking'
import { INITIAL_SEED_ITEMS, itemsDal } from '@/lib/dal/items'
import { INITIAL_SEED_CUSTOMERS } from '@/lib/dal/customers'
import { setsDal } from '@/lib/dal/sets'
import {
  enqueueOperation,
  findQueuedCreateOperationIds,
  generateUUID,
  getCachedCustomers,
  getCachedInventory,
  getCachedRentals,
  hasActiveQueuedOperation,
  isBrowserIndexedDBAvailable,
  setCachedRentals,
  updateCachedRentals,
} from '@/lib/offline/db'
import {
  isConstraintOrValidationError,
  isNavigatorOffline,
  markBackendOffline,
  shouldSkipRemoteFetch,
  validateRentalStatusTransition,
} from '@/lib/dal/offlineHelpers'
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

interface ActiveBookingJoinRow {
  item_id: string
  set_id?: string | null
  blocked_range: string
  rental_id: string
  rentals?:
    | { status?: RentalStatus | null; deleted_at?: string | null; set_id?: string | null }
    | { status?: RentalStatus | null; deleted_at?: string | null; set_id?: string | null }[]
    | null
}

function unwrapRentalJoin(
  rentals: ActiveBookingJoinRow['rentals']
): { status?: RentalStatus | null; deleted_at?: string | null; set_id?: string | null } | null {
  if (!rentals) return null
  return Array.isArray(rentals) ? rentals[0] ?? null : rentals
}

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

/**
 * Hydrates `customer` and `rental_items[].item` joins on offline/cached rentals
 * from IndexedDB caches (plus seed defaults) so UI cards and return screens
 * show real customer names, phones, and item codes offline.
 */
async function hydrateRentalsWithRelations(rentals: Rental[]): Promise<Rental[]> {
  if (rentals.length === 0) return rentals

  const [cachedCustomers, cachedItems] = isBrowserIndexedDBAvailable()
    ? await Promise.all([getCachedCustomers(), getCachedInventory()])
    : [[], []]

  const customerById = new Map<string, Customer>()
  for (const c of INITIAL_SEED_CUSTOMERS) {
    customerById.set(c.id, c)
  }
  for (const c of cachedCustomers) {
    customerById.set(c.id, c)
  }

  const itemById = new Map<string, Item>()
  for (const it of INITIAL_SEED_ITEMS) {
    itemById.set(it.id, it)
  }
  for (const it of cachedItems) {
    itemById.set(it.id, it)
  }

  return rentals.map((rental) => {
    const resolvedCustomer = customerById.get(rental.customer_id) || rental.customer
    const resolvedItems = rental.rental_items
      ? rental.rental_items.map((ri) => ({
          ...ri,
          item: itemById.get(ri.item_id) || ri.item,
        }))
      : undefined

    return {
      ...rental,
      ...(resolvedCustomer ? { customer: resolvedCustomer } : {}),
      ...(resolvedItems ? { rental_items: resolvedItems } : {}),
    }
  })
}

export const rentalsDal = {
  async getRentals(): Promise<Rental[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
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
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[rentalsDal] Supabase query failed, falling back to offline cache:', err)
        const cached = await getCachedRentals()
        if (cached && cached.length > 0) {
          return hydrateRentalsWithRelations(cached.filter((r) => !r.deleted_at))
        }
      }
    }

    const cached = await getCachedRentals()
    if (cached && cached.length > 0) {
      return hydrateRentalsWithRelations(cached.filter((r) => !r.deleted_at))
    }

    // Demo Mode Fallback
    return hydrateRentalsWithRelations(localRentalsStore.filter((r) => !r.deleted_at))
  },

  async getRentalById(id: string): Promise<Rental | null> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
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
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[rentalsDal] getRentalById failed on server, checking cache:', err)
      }
    }

    const cached = await getCachedRentals()
    const foundCached = cached.find((r) => r.id === id && !r.deleted_at)
    if (foundCached) {
      const [hydrated] = await hydrateRentalsWithRelations([foundCached])
      return hydrated
    }

    // Demo Mode Fallback
    const localFound = localRentalsStore.find((r) => r.id === id && !r.deleted_at)
    if (!localFound) return null
    const [hydrated] = await hydrateRentalsWithRelations([localFound])
    return hydrated
  },

  async getActiveBookings(): Promise<{ itemId: string; blockedRange: string; rentalId: string; status: RentalStatus; setId?: string | null }[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('rental_items')
          .select('item_id, set_id, blocked_range, rental_id, rentals(status, deleted_at, set_id)')
          .eq('is_active', true)
        if (error) throw error
        return ((data || []) as ActiveBookingJoinRow[])
          .filter((row) => {
            const rel = unwrapRentalJoin(row.rentals)
            return (
              !rel?.deleted_at &&
              rel?.status !== 'cancelled' &&
              rel?.status !== 'returned' &&
              rel?.status !== 'pending_conflict'
            )
          })
          .map((row) => {
            const rel = unwrapRentalJoin(row.rentals)
            return {
              itemId: row.item_id,
              blockedRange: row.blocked_range,
              rentalId: row.rental_id,
              status: (rel?.status || 'booked') as RentalStatus,
              setId: row.set_id ?? rel?.set_id ?? null,
            }
          })
      } catch (err) {
        console.warn('[rentalsDal] getActiveBookings failed on server, checking cache:', err)
      }
    }

    // Demo / Offline Mode Fallback
    const cachedRentals = await getCachedRentals()
    const allRentals = cachedRentals.length > 0 ? cachedRentals : localRentalsStore
    const results: { itemId: string; blockedRange: string; rentalId: string; status: RentalStatus; setId?: string | null }[] = []
    for (const r of allRentals) {
      if (
        r.deleted_at ||
        r.status === 'cancelled' ||
        r.status === 'returned' ||
        r.status === 'pending_conflict'
      ) {
        continue
      }
      for (const ri of r.rental_items || []) {
        if (ri.is_active && ri.blocked_range) {
          results.push({
            itemId: ri.item_id,
            blockedRange: ri.blocked_range,
            rentalId: r.id,
            status: r.status,
            setId: r.set_id ?? null,
          })
        }
      }
    }
    return results
  },

  /**
   * Checks whether a jewelry set can be booked for the requested dates, enforcing
   * component-item damage protection and whole-set vs individual-item exclusivity.
   */
  async checkSetAvailability(
    setId: string,
    pickupDate: string,
    returnDate: string,
    bufferBefore = 0,
    bufferAfter = 1
  ): Promise<{ isAvailable: boolean; conflictingItemIds: string[]; reason?: string }> {
    const targetSet = await setsDal.getSetById(setId)
    if (!targetSet || targetSet.deleted_at) {
      return {
        isAvailable: false,
        conflictingItemIds: [],
        reason: 'Set does not exist or has been deleted',
      }
    }

    const componentItems = targetSet.items || []
    if (componentItems.length === 0) {
      return {
        isAvailable: false,
        conflictingItemIds: [],
        reason: 'Set has no component items',
      }
    }

    const damagedItem = componentItems.find((i) => i.status === 'damaged')
    if (damagedItem) {
      return {
        isAvailable: false,
        conflictingItemIds: [damagedItem.id],
        reason: `Component item ${damagedItem.code} is damaged`,
      }
    }

    const activeBookings = await this.getActiveBookings()
    const parsedBookings = activeBookings.map((b) => ({
      itemId: b.itemId,
      blockedRange: parsePostgresDaterange(b.blockedRange),
      isActive: true,
    }))

    const availability = checkSetRangeAvailability(
      componentItems.map((i) => i.id),
      pickupDate,
      returnDate,
      parsedBookings,
      bufferBefore,
      bufferAfter
    )

    return {
      isAvailable: availability.isAvailable,
      conflictingItemIds: availability.conflictingItemIds,
      reason: availability.isAvailable ? undefined : 'Component item booking conflict',
    }
  },

  async createRental(input: CreateRentalInput): Promise<Rental> {
    const isOffline = isNavigatorOffline()
    const blockedRange = toPostgresDaterange(
      computeBlockedRange(input.pickup_date, input.return_date, 0, 1)
    )
    const rentalIdempotencyKey = generateUuid()

    let resolvedItems: NonNullable<CreateRentalInput['items']> =
      input.items && Array.isArray(input.items) && input.items.length > 0
        ? input.items
        : (input.item_ids || []).map((id: string) => ({
            item_id: id,
            pieces_out: 1,
            condition_out: 'good' as const,
          }))

    if (input.set_id) {
      const targetSet = await setsDal.getSetById(input.set_id)
      if (!targetSet || targetSet.deleted_at) {
        throw new Error(`Set ${input.set_id} does not exist or has been deleted.`)
      }
      const setItems = targetSet.items || []
      const damagedSetItem = setItems.find((i) => i.status === 'damaged')
      if (damagedSetItem) {
        throw new Error(
          `Set rental rejected: Component item ${damagedSetItem.code} in set ${targetSet.code} is damaged.`
        )
      }
      if (resolvedItems.length === 0) {
        resolvedItems = setItems.map((it) => ({
          item_id: it.id,
          pieces_out: it.pieces_count || 1,
          condition_out: 'good' as const,
          photo_out_url: it.photo_url || undefined,
        }))
      }
      if (resolvedItems.length === 0) {
        throw new Error(`Set ${targetSet.code} has no component items.`)
      }
    }

    for (const ri of resolvedItems) {
      const itemRecord = await itemsDal.getItemById(ri.item_id)
      if (itemRecord?.status === 'damaged') {
        throw new Error(
          `Rental Rejected: Item ${itemRecord.code} is permanently damaged and cannot be rented.`
        )
      }
    }

    if (isSupabaseConfigured() && !isOffline) {
      try {
        // 1. Insert parent rental with deposit_amount = 0 and unique idempotency_key
        const { data: rentalData, error: rentalError } = await supabase
          .from('rentals')
          .insert([
            {
              customer_id: input.customer_id,
              ...(input.set_id ? { set_id: input.set_id } : {}),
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
        const rentalItemsPayload = resolvedItems.map((item) => ({
          rental_id: rentalId,
          item_id: item.item_id,
          ...(input.set_id ? { set_id: input.set_id } : {}),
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
          const paymentIdempotencyKey = `${rentalIdempotencyKey}-adv`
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
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[rentalsDal] Server createRental failed, queuing offline operation:', err)
      }
    }

    // Offline Queue Fallback
    const tempRentalId = generateUuid()
    const dependencies = await findQueuedCreateOperationIds([
      { type: 'CREATE_CUSTOMER', tempId: input.customer_id },
      ...(input.set_id ? [{ type: 'CREATE_SET' as const, tempId: input.set_id }] : []),
      ...resolvedItems.map((it) => ({ type: 'CREATE_ITEM' as const, tempId: it.item_id })),
    ])

    await enqueueOperation({
      type: 'CREATE_RENTAL',
      idempotency_key: rentalIdempotencyKey,
      dependencies,
      payload: {
        temp_id: tempRentalId,
        customer_id: input.customer_id,
        ...(input.set_id ? { set_id: input.set_id } : {}),
        pickup_date: input.pickup_date,
        return_date: input.return_date,
        rental_fee: input.rental_fee,
        advance_paid: input.advance_paid,
        deposit_amount: 0,
        notes: input.notes,
        items: resolvedItems,
      },
    })

    const optimisticRental: Rental = {
      id: tempRentalId,
      customer_id: input.customer_id,
      set_id: input.set_id || null,
      pickup_date: input.pickup_date,
      return_date: input.return_date,
      rental_fee: input.rental_fee,
      advance_paid: input.advance_paid,
      deposit_amount: 0,
      status: 'booked',
      notes: input.notes || null,
      idempotency_key: rentalIdempotencyKey,
      created_at: new Date().toISOString(),
      rental_items: resolvedItems.map((it, idx: number) => ({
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
                idempotency_key: `${rentalIdempotencyKey}-adv`,
              },
            ]
          : [],
    }

    const [hydratedRental] = await hydrateRentalsWithRelations([optimisticRental])
    await updateCachedRentals((curr) => [
      hydratedRental,
      ...curr.filter((r) => r.id !== tempRentalId),
    ])
    localRentalsStore.unshift(hydratedRental)
    return hydratedRental
  },

  async completeReturn(input: ReturnRentalInput): Promise<void> {
    if (
      typeof input.balance_paid !== 'number' ||
      !Number.isFinite(input.balance_paid) ||
      input.balance_paid < 0
    ) {
      throw new Error('Invalid return balance_paid amount')
    }
    if (
      typeof input.damage_fee !== 'number' ||
      !Number.isFinite(input.damage_fee) ||
      input.damage_fee < 0
    ) {
      throw new Error('Invalid return damage_fee amount')
    }

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine
    const returnIdempotencyKey = generateUuid()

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
          await this.recordPayment(
            input.rental_id,
            'balance',
            input.balance_paid,
            undefined,
            `${returnIdempotencyKey}-bal`
          )
        }

        // 4. Record damage fee payment
        if (input.damage_fee > 0) {
          await this.recordPayment(
            input.rental_id,
            'damage_fee',
            input.damage_fee,
            undefined,
            `${returnIdempotencyKey}-dmg`
          )
        }

        const updated = await this.getRentalById(input.rental_id)
        if (updated) {
          const cached = await getCachedRentals()
          await setCachedRentals(cached.map((r) => (r.id === input.rental_id ? updated : r)))
        }
        return
      } catch (err: unknown) {
        console.warn('[rentalsDal] Server completeReturn failed, queuing offline operation:', err)
      }
    }

    // Offline Queue Fallback
    const returnDependencies = await findQueuedCreateOperationIds([
      { type: 'CREATE_RENTAL', tempId: input.rental_id },
      ...input.items.map((it) => ({ type: 'CREATE_ITEM' as const, tempId: it.item_id })),
    ])
    await enqueueOperation({
      type: 'RETURN_RENTAL',
      idempotency_key: returnIdempotencyKey,
      dependencies: returnDependencies,
      payload: {
        rental_id: input.rental_id,
        actual_return_date: input.actual_return_date,
        items: input.items,
        damage_fee: input.damage_fee,
        balance_paid: input.balance_paid,
      },
    })

    await updateCachedRentals((curr) =>
      curr.map((r) =>
        r.id === input.rental_id
          ? { ...r, status: 'returned', actual_return_date: input.actual_return_date }
          : r
      )
    )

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
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      throw new Error('Payment amount must be a positive finite number')
    }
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
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[rentalsDal] Server recordPayment failed, queuing offline:', err)
      }
    }

    // Offline Queue Fallback
    const paymentDependencies = await findQueuedCreateOperationIds([
      { type: 'CREATE_RENTAL', tempId: rentalId },
    ])
    await enqueueOperation({
      type: 'CREATE_PAYMENT',
      idempotency_key: idempotencyKey,
      dependencies: paymentDependencies,
      payload: {
        rental_id: rentalId,
        type,
        amount,
        payment_method: 'cash',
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
    const existing = await this.getRentalById(id)
    if (existing) {
      validateRentalStatusTransition(existing.status, status)
      if (existing.status === status) {
        return
      }
    }

    if (
      await hasActiveQueuedOperation(
        (op) =>
          op.type === 'UPDATE_RENTAL_STATUS' &&
          op.payload?.rental_id === id &&
          op.payload?.status === status
      )
    ) {
      return
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('rentals')
          .update({ status })
          .eq('id', id)
        if (error) throw error
        await updateCachedRentals((curr) =>
          curr.map((r) => (r.id === id ? { ...r, status } : r))
        )
        const target = localRentalsStore.find((r) => r.id === id)
        if (target) {
          target.status = status
        }
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[rentalsDal] Server updateRentalStatus failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([
        { type: 'CREATE_RENTAL', tempId: id },
      ])
      await enqueueOperation({
        type: 'UPDATE_RENTAL_STATUS',
        idempotency_key: generateUUID(),
        dependencies,
        payload: {
          rental_id: id,
          status,
          updated_at: new Date().toISOString(),
        },
      })
      await updateCachedRentals((curr) =>
        curr.map((r) => (r.id === id ? { ...r, status } : r))
      )
    }

    const target = localRentalsStore.find((r) => r.id === id)
    if (target) {
      target.status = status
    }
  },
}
