import { Set, Item } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  enqueueOperation,
  findQueuedCreateOperationIds,
  generateUUID,
  getCachedInventory,
  getCachedSets,
  hasActiveQueuedOperation,
  isBrowserIndexedDBAvailable,
  setCachedSets,
  updateCachedSets,
} from '@/lib/offline/db'
import { itemsDal } from '@/lib/dal/items'
import {
  isConstraintOrValidationError,
  isNavigatorOffline,
  markBackendOffline,
  shouldSkipRemoteFetch,
} from '@/lib/dal/offlineHelpers'

export interface CreateSetInput {
  code: string
  name: string
  photo_url?: string | null
  pricing_method?: 'fixed' | 'sum_of_items'
  fixed_price?: number
  item_ids?: string[]
}

let localSetsStore: Set[] = []

/**
 * Computes the effective daily rental price of a set using either fixed pricing
 * or sum-of-items pricing from non-deleted component items.
 */
export function calculateSetDailyPrice(
  set: Pick<Set, 'pricing_method' | 'fixed_price' | 'items'>
): number {
  if (set.pricing_method === 'sum_of_items') {
    return (set.items || [])
      .filter((item) => !item.deleted_at)
      .reduce((sum, item) => sum + Number(item.daily_rent_price || 0), 0)
  }
  return Number(set.fixed_price || 0)
}

function validatePricingInput(
  pricingMethod: 'fixed' | 'sum_of_items',
  fixedPrice: number
): void {
  if (pricingMethod !== 'fixed' && pricingMethod !== 'sum_of_items') {
    throw new Error(`Invalid set pricing_method: ${String(pricingMethod)}`)
  }
  if (typeof fixedPrice !== 'number' || !Number.isFinite(fixedPrice) || fixedPrice < 0) {
    throw new Error(`Invalid set fixed_price: ${String(fixedPrice)} (must be >= 0)`)
  }
}

type SetRowWithItems = Set & { set_items?: { item?: Item | Item[] | null }[] }

function mapServerSetRow(row: SetRowWithItems): Set {
  const { set_items, ...rest } = row
  return {
    ...rest,
    items: (set_items || [])
      .map((si) => (Array.isArray(si.item) ? si.item[0] : si.item))
      .filter((item): item is Item => Boolean(item)),
  }
}

function hydrateSetsWithItems(sets: Set[], itemsPool: Item[]): Set[] {
  if (itemsPool.length === 0) return sets
  const byId = new Map(itemsPool.map((item) => [item.id, item]))
  return sets.map((set) => ({
    ...set,
    items: (set.items || []).map((embedded) => byId.get(embedded.id) || embedded),
  }))
}

async function loadKnownSets(): Promise<Set[]> {
  if (isBrowserIndexedDBAvailable()) {
    const cached = await getCachedSets()
    if (cached.length > 0) return cached
  }
  return localSetsStore
}

async function resolveKnownItems(itemIds: string[]): Promise<Item[]> {
  const uniqueIds = Array.from(new globalThis.Set(itemIds))
  const resolved: Item[] = []
  for (const itemId of uniqueIds) {
    const item = await itemsDal.getItemById(itemId)
    if (item) {
      resolved.push(item)
    }
  }
  return resolved
}

async function assertItemsEligibleForSet(
  targetSetId: string | null,
  itemIds: string[],
  knownSets: Set[]
): Promise<Item[]> {
  const uniqueIds = Array.from(new globalThis.Set(itemIds))
  const activeSets = knownSets.filter((s) => !s.deleted_at && s.id !== targetSetId)

  for (const itemId of uniqueIds) {
    const conflictingSet = activeSets.find((s) =>
      (s.items || []).some((it) => it.id === itemId)
    )
    if (conflictingSet) {
      throw new Error(
        `One-Set-Per-Item Rule: Item ${itemId} already belongs to set ${conflictingSet.code}`
      )
    }
  }

  const resolvedItems = await resolveKnownItems(uniqueIds)
  for (const item of resolvedItems) {
    if (item.status === 'damaged') {
      throw new Error(
        `Set Builder Rejected: Item ${item.code} is damaged and cannot be included in a set.`
      )
    }
    if (item.deleted_at) {
      throw new Error(
        `Set Builder Rejected: Item ${item.code} is deleted and cannot be included in a set.`
      )
    }
  }

  return resolvedItems
}

function upsertLocalSet(setRecord: Set): void {
  const idx = localSetsStore.findIndex((s) => s.id === setRecord.id)
  if (idx === -1) {
    localSetsStore.push(setRecord)
  } else {
    localSetsStore[idx] = setRecord
  }
}

export const setsDal = {
  async getSets(includeDeleted = false): Promise<Set[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        let query = supabase
          .from('sets')
          .select(`
            id,
            code,
            name,
            photo_url,
            pricing_method,
            fixed_price,
            status,
            created_at,
            deleted_at,
            set_items (
              id,
              set_id,
              item_id,
              item:items (*)
            )
          `)

        if (!includeDeleted) {
          query = query.is('deleted_at', null)
        }

        const { data, error } = await query.order('code', { ascending: true })
        if (error) throw error

        const mapped = (data || []).map(mapServerSetRow)
        if (mapped.length > 0 && isBrowserIndexedDBAvailable()) {
          setCachedSets(mapped).catch(() => {})
        }
        if (mapped.length > 0) {
          for (const s of mapped) upsertLocalSet(s)
        }
        return mapped
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[setsDal] Supabase query failed, falling back to offline cache:', err)
      }
    }

    const cached = await getCachedSets()
    const baseSets = cached.length > 0 ? cached : localSetsStore
    const cachedItems = isBrowserIndexedDBAvailable() ? await getCachedInventory() : []
    const hydrated = hydrateSetsWithItems(baseSets, cachedItems)
    return includeDeleted ? hydrated : hydrated.filter((s) => !s.deleted_at)
  },

  async getSetById(id: string): Promise<Set | null> {
    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { data, error } = await supabase
          .from('sets')
          .select(`
            id,
            code,
            name,
            photo_url,
            pricing_method,
            fixed_price,
            status,
            created_at,
            deleted_at,
            set_items (
              id,
              set_id,
              item_id,
              item:items (*)
            )
          `)
          .eq('id', id)
          .maybeSingle()

        if (error) throw error
        if (data) return mapServerSetRow(data)
      } catch (err) {
        console.warn('[setsDal] getSetById failed on server, checking cache:', err)
      }
    }

    const cached = await getCachedSets()
    const baseSets = cached.length > 0 ? cached : localSetsStore
    const cachedItems = isBrowserIndexedDBAvailable() ? await getCachedInventory() : []
    const found = hydrateSetsWithItems(baseSets, cachedItems).find((s) => s.id === id)
    return found || null
  },

  async createSet(input: CreateSetInput): Promise<Set> {
    const normalizedCode = String(input.code || '').trim().toUpperCase()
    const normalizedName = String(input.name || '').trim()
    if (!normalizedCode || !normalizedName) {
      throw new Error('Invalid set payload: code and name are required')
    }

    const pricingMethod = input.pricing_method || 'fixed'
    const fixedPrice = Number(input.fixed_price ?? 0)
    validatePricingInput(pricingMethod, fixedPrice)

    const itemIds = Array.from(new globalThis.Set(input.item_ids || []))
    const knownSets = await loadKnownSets()
    if (knownSets.some((s) => !s.deleted_at && s.code.trim().toUpperCase() === normalizedCode)) {
      throw new Error(`Duplicate set code "${normalizedCode}" violates unique set code constraint`)
    }
    const resolvedItems = await assertItemsEligibleForSet(null, itemIds, knownSets)

    const setPayload = {
      code: normalizedCode,
      name: normalizedName,
      photo_url: input.photo_url?.trim() || null,
      pricing_method: pricingMethod,
      fixed_price: fixedPrice,
      status: 'available' as const,
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { data: newSet, error: setErr } = await supabase
          .from('sets')
          .insert(setPayload)
          .select()
          .single()

        if (setErr) throw setErr

        if (itemIds.length > 0) {
          const setItemsRows = itemIds.map((itemId) => ({
            set_id: newSet.id,
            item_id: itemId,
          }))

          const { error: itemsErr } = await supabase
            .from('set_items')
            .insert(setItemsRows)

          if (itemsErr) throw itemsErr
        }

        const created = (await this.getSetById(newSet.id)) || ({
          ...newSet,
          items: resolvedItems,
        } as Set)
        if (isBrowserIndexedDBAvailable()) {
          await updateCachedSets((curr) => [...curr.filter((s) => s.id !== created.id), created])
        }
        upsertLocalSet(created)
        return created
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[setsDal] Server createSet failed, queuing offline:', err)
      }
    }

    // Offline Queue Fallback
    const tempSetId = generateUUID()
    const idempotencyKey = generateUUID()
    const createdSet: Set = {
      ...setPayload,
      id: tempSetId,
      created_at: new Date().toISOString(),
      deleted_at: null,
      items: resolvedItems,
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds(
        itemIds.map((itemId) => ({ type: 'CREATE_ITEM' as const, tempId: itemId }))
      )
      await enqueueOperation({
        type: 'CREATE_SET',
        idempotency_key: idempotencyKey,
        dependencies,
        payload: {
          temp_id: tempSetId,
          ...setPayload,
          item_ids: itemIds,
        },
      })
      await updateCachedSets((curr) => [...curr.filter((s) => s.id !== tempSetId), createdSet])
    }

    upsertLocalSet(createdSet)
    return createdSet
  },

  async updateSet(id: string, updates: Partial<Set>): Promise<void> {
    const safeUpdates: Partial<Set> & { set_items?: unknown } = { ...updates }
    delete safeUpdates.items
    delete safeUpdates.set_items
    delete safeUpdates.id
    delete safeUpdates.created_at

    if ('code' in safeUpdates && typeof safeUpdates.code === 'string') {
      safeUpdates.code = safeUpdates.code.trim().toUpperCase()
    }
    if ('name' in safeUpdates && typeof safeUpdates.name === 'string') {
      safeUpdates.name = safeUpdates.name.trim()
    }

    const existing = await this.getSetById(id)
    const nextPricingMethod = safeUpdates.pricing_method ?? existing?.pricing_method ?? 'fixed'
    const nextFixedPrice =
      safeUpdates.fixed_price !== undefined
        ? Number(safeUpdates.fixed_price)
        : Number(existing?.fixed_price ?? 0)
    validatePricingInput(nextPricingMethod, nextFixedPrice)
    if (safeUpdates.fixed_price !== undefined) {
      safeUpdates.fixed_price = nextFixedPrice
    }

    if (safeUpdates.code) {
      const knownSets = await loadKnownSets()
      if (
        knownSets.some(
          (s) => s.id !== id && !s.deleted_at && s.code.trim().toUpperCase() === safeUpdates.code
        )
      ) {
        throw new Error(
          `Duplicate set code "${safeUpdates.code}" violates unique set code constraint`
        )
      }
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('sets')
          .update(safeUpdates)
          .eq('id', id)

        if (error) throw error
        if (isBrowserIndexedDBAvailable()) {
          await updateCachedSets((curr) =>
            curr.map((s) => (s.id === id ? { ...s, ...safeUpdates } : s))
          )
        }
        localSetsStore = localSetsStore.map((s) => (s.id === id ? { ...s, ...safeUpdates } : s))
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[setsDal] Server updateSet failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([{ type: 'CREATE_SET', tempId: id }])
      await enqueueOperation({
        type: 'UPDATE_SET',
        idempotency_key: generateUUID(),
        dependencies,
        payload: {
          id,
          ...safeUpdates,
        },
      })
      await updateCachedSets((curr) =>
        curr.map((s) => (s.id === id ? { ...s, ...safeUpdates } : s))
      )
    }

    localSetsStore = localSetsStore.map((s) => (s.id === id ? { ...s, ...safeUpdates } : s))
  },

  async softDeleteSet(id: string): Promise<void> {
    const existing = await this.getSetById(id)
    if (existing?.deleted_at) {
      return
    }
    if (
      await hasActiveQueuedOperation(
        (op) => op.type === 'SOFT_DELETE_SET' && op.payload?.id === id
      )
    ) {
      return
    }

    const deletedAt = new Date().toISOString()

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('sets')
          .update({ deleted_at: deletedAt })
          .eq('id', id)

        if (error) throw error
        if (isBrowserIndexedDBAvailable()) {
          await updateCachedSets((curr) =>
            curr.map((s) => (s.id === id ? { ...s, deleted_at: deletedAt } : s))
          )
        }
        localSetsStore = localSetsStore.map((s) =>
          s.id === id ? { ...s, deleted_at: deletedAt } : s
        )
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[setsDal] Server softDeleteSet failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([{ type: 'CREATE_SET', tempId: id }])
      await enqueueOperation({
        type: 'SOFT_DELETE_SET',
        idempotency_key: generateUUID(),
        dependencies,
        payload: { id, deleted_at: deletedAt },
      })
      // Soft-deleting a set ONLY marks the set deleted; component items remain intact in inventory
      await updateCachedSets((curr) =>
        curr.map((s) => (s.id === id ? { ...s, deleted_at: deletedAt } : s))
      )
    }

    localSetsStore = localSetsStore.map((s) =>
      s.id === id ? { ...s, deleted_at: deletedAt } : s
    )
  },

  async restoreSet(id: string): Promise<void> {
    const knownSets = await loadKnownSets()
    const target = knownSets.find((s) => s.id === id)
    if (target?.items && target.items.length > 0) {
      await assertItemsEligibleForSet(
        id,
        target.items.map((i) => i.id),
        knownSets
      )
    }

    if (
      await hasActiveQueuedOperation(
        (op) => op.type === 'UPDATE_SET' && op.payload?.id === id && op.payload?.deleted_at === null
      )
    ) {
      return
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('sets')
          .update({ deleted_at: null })
          .eq('id', id)

        if (error) throw error
        if (isBrowserIndexedDBAvailable()) {
          await updateCachedSets((curr) =>
            curr.map((s) => (s.id === id ? { ...s, deleted_at: null } : s))
          )
        }
        localSetsStore = localSetsStore.map((s) => (s.id === id ? { ...s, deleted_at: null } : s))
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[setsDal] Server restoreSet failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([{ type: 'CREATE_SET', tempId: id }])
      await enqueueOperation({
        type: 'UPDATE_SET',
        idempotency_key: generateUUID(),
        dependencies,
        payload: { id, deleted_at: null },
      })
      await updateCachedSets((curr) =>
        curr.map((s) => (s.id === id ? { ...s, deleted_at: null } : s))
      )
    }

    localSetsStore = localSetsStore.map((s) => (s.id === id ? { ...s, deleted_at: null } : s))
  },

  async addItemToSet(setId: string, itemId: string): Promise<void> {
    const knownSets = await loadKnownSets()
    const targetSet = knownSets.find((s) => s.id === setId)
    if (targetSet && (targetSet.items || []).some((it) => it.id === itemId)) {
      return
    }

    const resolvedItems = await assertItemsEligibleForSet(setId, [itemId], knownSets)
    const itemRecord = resolvedItems[0]

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('set_items')
          .insert({ set_id: setId, item_id: itemId })

        if (error) throw error
        if (itemRecord && isBrowserIndexedDBAvailable()) {
          await updateCachedSets((curr) =>
            curr.map((s) =>
              s.id === setId && !(s.items || []).some((it) => it.id === itemId)
                ? { ...s, items: [...(s.items || []), itemRecord] }
                : s
            )
          )
        }
        if (itemRecord) {
          localSetsStore = localSetsStore.map((s) =>
            s.id === setId && !(s.items || []).some((it) => it.id === itemId)
              ? { ...s, items: [...(s.items || []), itemRecord] }
              : s
          )
        }
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[setsDal] Server addItemToSet failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([
        { type: 'CREATE_SET', tempId: setId },
        { type: 'CREATE_ITEM', tempId: itemId },
      ])
      await enqueueOperation({
        type: 'ADD_ITEM_TO_SET',
        idempotency_key: generateUUID(),
        dependencies,
        payload: { set_id: setId, item_id: itemId },
      })
      if (itemRecord) {
        await updateCachedSets((curr) =>
          curr.map((s) =>
            s.id === setId && !(s.items || []).some((it) => it.id === itemId)
              ? { ...s, items: [...(s.items || []), itemRecord] }
              : s
          )
        )
      }
    }

    if (itemRecord) {
      localSetsStore = localSetsStore.map((s) =>
        s.id === setId && !(s.items || []).some((it) => it.id === itemId)
          ? { ...s, items: [...(s.items || []), itemRecord] }
          : s
      )
    }
  },

  async removeItemFromSet(setId: string, itemId: string): Promise<void> {
    const knownSets = await loadKnownSets()
    const targetSet = knownSets.find((s) => s.id === setId)
    if (targetSet && !(targetSet.items || []).some((it) => it.id === itemId)) {
      return
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('set_items')
          .delete()
          .eq('set_id', setId)
          .eq('item_id', itemId)

        if (error) throw error
        if (isBrowserIndexedDBAvailable()) {
          await updateCachedSets((curr) =>
            curr.map((s) =>
              s.id === setId
                ? { ...s, items: (s.items || []).filter((it) => it.id !== itemId) }
                : s
            )
          )
        }
        localSetsStore = localSetsStore.map((s) =>
          s.id === setId
            ? { ...s, items: (s.items || []).filter((it) => it.id !== itemId) }
            : s
        )
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[setsDal] Server removeItemFromSet failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([
        { type: 'CREATE_SET', tempId: setId },
        { type: 'CREATE_ITEM', tempId: itemId },
      ])
      await enqueueOperation({
        type: 'REMOVE_ITEM_FROM_SET',
        idempotency_key: generateUUID(),
        dependencies,
        payload: { set_id: setId, item_id: itemId },
      })
      await updateCachedSets((curr) =>
        curr.map((s) =>
          s.id === setId
            ? { ...s, items: (s.items || []).filter((it) => it.id !== itemId) }
            : s
        )
      )
    }

    localSetsStore = localSetsStore.map((s) =>
      s.id === setId
        ? { ...s, items: (s.items || []).filter((it) => it.id !== itemId) }
        : s
    )
  },
}
