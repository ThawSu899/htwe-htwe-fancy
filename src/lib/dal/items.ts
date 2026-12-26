import { Item, ItemStaffView, ItemStatus, UserRole } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  enqueueOperation,
  findQueuedCreateOperationIds,
  generateUUID,
  getCachedInventory,
  hasActiveQueuedOperation,
  isBrowserIndexedDBAvailable,
  setCachedInventory,
  updateCachedInventory,
  updateCachedSets,
} from '@/lib/offline/db'
import {
  enforcePermanentDamagedRule,
  isConstraintOrValidationError,
  isNavigatorOffline,
  markBackendOffline,
  shouldSkipRemoteFetch,
} from '@/lib/dal/offlineHelpers'

// In-memory mock stock ONLY used when in demo mode (no Supabase credentials)
export const INITIAL_SEED_ITEMS: Item[] = [
  {
    id: 'i1111111-1111-1111-1111-111111111111',
    code: 'ST-001',
    name: 'ရတနာ မင်္ဂလာမဟာအစုံလိုက် (ပုလဲ + စိန်ကုံးစုံ)',
    set_group: 'မင်္ဂလာဆောင် ဝတ်စုံပြည့်',
    pieces_count: 5,
    purchase_price: 450000,
    daily_rent_price: 35000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'လည်ဆွဲ (၁)၊ နားကပ် (၂)၊ လက်ကောက် (၂) စုစုပေါင်း ၅ ခု',
    photo_url: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i2222222-2222-2222-2222-222222222222',
    code: 'NK-101',
    name: 'နန်းဆန်သော ရတနာချိတ် လည်ဆွဲကြီး',
    set_group: 'လည်ဆွဲသီးသန့်',
    pieces_count: 1,
    purchase_price: 180000,
    daily_rent_price: 15000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'ကျောက်ဖြူစီ လည်ဆွဲကြီး ၁ ကုံး',
    photo_url: 'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i3333333-3333-3333-3333-333333333333',
    code: 'NK-102',
    name: 'ရိုးရာ ပတ္တမြားရောင်ဆင် ပန်းခက်လည်ဆွဲ',
    set_group: 'လည်ဆွဲသီးသန့်',
    pieces_count: 1,
    purchase_price: 150000,
    daily_rent_price: 12000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'ဧည့်ခံပွဲသုံး အနီရောင်ကျောက်စီ',
    photo_url: 'https://images.unsplash.com/photo-1611591475879-da0066ec79b0?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i4444444-4444-4444-4444-444444444444',
    code: 'ER-201',
    name: 'နန်းတွင်းစတိုင် တွဲလဲ နားကပ်တစ်စုံ',
    set_group: 'နားကပ်သီးသန့်',
    pieces_count: 2,
    purchase_price: 85000,
    daily_rent_price: 8000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'လက်ရာမြောက် တွဲလဲနားကပ် ၂ ဖက်',
    photo_url: 'https://images.unsplash.com/photo-1630019852942-f89202989a59?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i5555555-5555-5555-5555-555555555555',
    code: 'ER-202',
    name: 'မင်္ဂလာ ပုလဲသီးတွဲ နားဆွဲတစ်စုံ',
    set_group: 'နားကပ်သီးသန့်',
    pieces_count: 2,
    purchase_price: 70000,
    daily_rent_price: 6000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'သဘာဝပုံစံ ပုလဲတု နားဆွဲ ၂ ခု',
    photo_url: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i6666666-6666-6666-6666-666666666666',
    code: 'BR-301',
    name: 'နဂါးပတ် စိန်စီ လက်ကောက်တစ်စုံ',
    set_group: 'လက်ကောက်သီးသန့်',
    pieces_count: 2,
    purchase_price: 220000,
    daily_rent_price: 20000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'အဖွင့်အပိတ် ကလစ်ပါသော လက်ကောက် ၂ ကွင်း',
    photo_url: 'https://images.unsplash.com/photo-1611591475879-da0066ec79b0?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i7777777-7777-7777-7777-777777777777',
    code: 'BR-302',
    name: 'ရိုးရာ ပန်းထိုး လက်ကြပ်ကွင်းကျယ်',
    set_group: 'လက်ကောက်သီးသန့်',
    pieces_count: 1,
    purchase_price: 120000,
    daily_rent_price: 10000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'ကွင်းကျယ် လက်ကြပ် ၁ ခု',
    photo_url: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i8888888-8888-8888-8888-888888888888',
    code: 'RN-401',
    name: 'ဧကရီ စိန်ဖူး လက်စွပ်',
    set_group: 'လက်စွပ်သီးသန့်',
    pieces_count: 1,
    purchase_price: 60000,
    daily_rent_price: 5000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'လက်စွပ်ဆိုဒ် ၆.၅',
    photo_url: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'i9999999-9999-9999-9999-999999999999',
    code: 'CR-501',
    name: 'မဟာဒေဝီ သရဖူ ခေါင်းဆောင်း',
    set_group: 'ခေါင်းဆောင်းသီးသန့်',
    pieces_count: 1,
    purchase_price: 280000,
    daily_rent_price: 25000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'မင်္ဂလာသတို့သမီးသုံး သရဖူ ၁ ခု',
    photo_url: 'https://images.unsplash.com/photo-1588880331179-bc9b93a8cb5e?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'iaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    code: 'ST-002',
    name: 'မြကျောက်စီ ရိုးရာဝတ်စုံအစုံလိုက်',
    set_group: 'မင်္ဂလာဆောင် ဝတ်စုံပြည့်',
    pieces_count: 4,
    purchase_price: 380000,
    daily_rent_price: 30000,
    late_fee_per_day: 0,
    status: 'available',
    notes: 'လည်ဆွဲ (၁)၊ နားကပ် (၂)၊ လက်ကောက် (၁) စုစုပေါင်း ၄ ခု',
    photo_url: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=600&q=80',
  },
]

let localItemsStore: Item[] = [...INITIAL_SEED_ITEMS]

function syncLocalItemUpdate(id: string, updates: Partial<Item>, list: Item[]): void {
  const idx = list.findIndex((i) => i.id === id)
  if (idx !== -1) {
    list[idx] = { ...list[idx], ...updates }
  }
}

export const itemsDal = {
  async getItems(userRole: UserRole = 'owner', includeDeleted = false): Promise<Item[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        let query = supabase.from('items').select('*')
        if (!includeDeleted) {
          query = query.is('deleted_at', null)
        }
        const { data, error } = await query.order('code', { ascending: true })
        if (error) throw error
        if (data && data.length > 0) {
          setCachedInventory(data as Item[]).catch(() => {})
        }
        return data as Item[]
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[itemsDal] Supabase query failed, falling back to offline cache:', err)
        const cached = await getCachedInventory()
        if (cached && cached.length > 0) {
          return includeDeleted ? cached : cached.filter((i) => !i.deleted_at)
        }
      }
    }

    const cached = await getCachedInventory()
    if (cached && cached.length > 0) {
      return includeDeleted ? cached : cached.filter((i) => !i.deleted_at)
    }

    // Demo Mode Fallback
    return includeDeleted ? localItemsStore : localItemsStore.filter((i) => !i.deleted_at)
  },

  async getItemById(id: string, userRole: UserRole = 'owner'): Promise<Item | null> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('items')
          .select('*')
          .eq('id', id)
          .maybeSingle()
        if (error) throw error
        if (data) return data
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[itemsDal] getItemById failed on server, checking cache:', err)
      }
    }

    const cached = await getCachedInventory()
    const item = cached.find((i) => i.id === id)
    if (item) return item

    // Demo Mode Fallback
    return localItemsStore.find((i) => i.id === id) || null
  },

  async createItem(item: Omit<Item, 'id' | 'created_at' | 'deleted_at'>): Promise<Item> {
    const normalizedCode = String(item.code || '').trim().toUpperCase()
    const normalizedName = String(item.name || '').trim()
    if (!normalizedCode || !normalizedName) {
      throw new Error('Invalid item payload: code and name are required')
    }

    const payload = {
      ...item,
      code: normalizedCode,
      name: normalizedName,
      pieces_count: Math.max(1, Number(item.pieces_count) || 1),
      late_fee_per_day: 0, // Phase 5.7+ constraint chk_items_late_fee_zero
      status: item.status || 'available',
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { data, error } = await supabase
          .from('items')
          .insert([payload])
          .select()
          .single()
        if (error) throw error
        const created = data as Item
        await updateCachedInventory((curr) => [...curr.filter((i) => i.id !== created.id), created])
        localItemsStore.push(created)
        return created
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[itemsDal] Server createItem failed, queuing offline:', err)
      }
    }

    // Prevent duplicate active item codes in offline cache
    if (isBrowserIndexedDBAvailable()) {
      const cached = await getCachedInventory()
      if (cached.some((i) => !i.deleted_at && i.code.trim().toUpperCase() === normalizedCode)) {
        throw new Error(`Duplicate item code "${normalizedCode}" violates unique item code constraint`)
      }
    }

    // Offline Queue Fallback
    const tempId = generateUUID()
    const idempotencyKey = generateUUID()
    const newItem: Item = {
      ...payload,
      id: tempId,
      created_at: new Date().toISOString(),
      deleted_at: null,
    }

    if (isBrowserIndexedDBAvailable()) {
      await enqueueOperation({
        type: 'CREATE_ITEM',
        idempotency_key: idempotencyKey,
        payload: {
          temp_id: tempId,
          ...payload,
        },
      })
      await updateCachedInventory((curr) => [...curr.filter((i) => i.id !== tempId), newItem])
    }

    localItemsStore.push(newItem)
    return newItem
  },

  async updateItem(id: string, updates: Partial<Item>, role?: UserRole): Promise<void> {
    const existing = await this.getItemById(id, role)
    enforcePermanentDamagedRule(existing, updates.status)

    // Strictly prevent modifying late_fee_per_day to non-zero and preserve pieces_count >= 1
    const safeUpdates: Partial<Item> = { ...updates }
    delete safeUpdates.id
    delete safeUpdates.created_at
    if ('late_fee_per_day' in safeUpdates) {
      safeUpdates.late_fee_per_day = 0
    }
    if ('pieces_count' in safeUpdates && safeUpdates.pieces_count !== undefined) {
      safeUpdates.pieces_count = Math.max(1, Number(safeUpdates.pieces_count) || 1)
    }
    if ('code' in safeUpdates && typeof safeUpdates.code === 'string') {
      safeUpdates.code = safeUpdates.code.trim().toUpperCase()
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('items')
          .update(safeUpdates)
          .eq('id', id)
        if (error) throw error
        await updateCachedInventory((curr) =>
          curr.map((i) => (i.id === id ? { ...i, ...safeUpdates } : i))
        )
        await updateCachedSets((sets) =>
          sets.map((s) =>
            s.items
              ? { ...s, items: s.items.map((it) => (it.id === id ? { ...it, ...safeUpdates } : it)) }
              : s
          )
        )
        syncLocalItemUpdate(id, safeUpdates, localItemsStore)
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[itemsDal] Server updateItem failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([{ type: 'CREATE_ITEM', tempId: id }])
      await enqueueOperation({
        type: 'UPDATE_ITEM',
        idempotency_key: generateUUID(),
        dependencies,
        payload: {
          id,
          ...safeUpdates,
        },
      })
      await updateCachedInventory((curr) =>
        curr.map((i) => (i.id === id ? { ...i, ...safeUpdates } : i))
      )
      await updateCachedSets((sets) =>
        sets.map((s) =>
          s.items
            ? { ...s, items: s.items.map((it) => (it.id === id ? { ...it, ...safeUpdates } : it)) }
            : s
        )
      )
    }

    syncLocalItemUpdate(id, safeUpdates, localItemsStore)
  },

  async deleteItem(id: string): Promise<void> {
    return this.softDeleteItem(id)
  },

  async softDeleteItem(id: string): Promise<void> {
    const existing = await this.getItemById(id)
    if (existing?.deleted_at) {
      return
    }
    if (
      await hasActiveQueuedOperation(
        (op) => op.type === 'SOFT_DELETE_ITEM' && op.payload?.id === id
      )
    ) {
      return
    }

    const deletedAt = new Date().toISOString()

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('items')
          .update({ deleted_at: deletedAt })
          .eq('id', id)
        if (error) throw error
        await updateCachedInventory((curr) =>
          curr.map((i) => (i.id === id ? { ...i, deleted_at: deletedAt } : i))
        )
        syncLocalItemUpdate(id, { deleted_at: deletedAt }, localItemsStore)
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[itemsDal] Server softDeleteItem failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([{ type: 'CREATE_ITEM', tempId: id }])
      await enqueueOperation({
        type: 'SOFT_DELETE_ITEM',
        idempotency_key: generateUUID(),
        dependencies,
        payload: { id, deleted_at: deletedAt },
      })
      await updateCachedInventory((curr) =>
        curr.map((i) => (i.id === id ? { ...i, deleted_at: deletedAt } : i))
      )
    }

    syncLocalItemUpdate(id, { deleted_at: deletedAt }, localItemsStore)
  },

  async restoreItem(id: string): Promise<void> {
    if (
      await hasActiveQueuedOperation(
        (op) => op.type === 'UPDATE_ITEM' && op.payload?.id === id && op.payload?.deleted_at === null
      )
    ) {
      return
    }

    if (isSupabaseConfigured() && !isNavigatorOffline()) {
      try {
        const { error } = await supabase
          .from('items')
          .update({ deleted_at: null })
          .eq('id', id)
        if (error) throw error
        await updateCachedInventory((curr) =>
          curr.map((i) => (i.id === id ? { ...i, deleted_at: null } : i))
        )
        syncLocalItemUpdate(id, { deleted_at: null }, localItemsStore)
        return
      } catch (err: unknown) {
        if (isConstraintOrValidationError(err)) {
          throw err
        }
        console.warn('[itemsDal] Server restoreItem failed, queuing offline:', err)
      }
    }

    if (isBrowserIndexedDBAvailable()) {
      const dependencies = await findQueuedCreateOperationIds([{ type: 'CREATE_ITEM', tempId: id }])
      await enqueueOperation({
        type: 'UPDATE_ITEM',
        idempotency_key: generateUUID(),
        dependencies,
        payload: { id, deleted_at: null },
      })
      await updateCachedInventory((curr) =>
        curr.map((i) => (i.id === id ? { ...i, deleted_at: null } : i))
      )
    }

    syncLocalItemUpdate(id, { deleted_at: null }, localItemsStore)
  },

  async duplicateItem(id: string): Promise<Item> {
    const item = await this.getItemById(id)
    if (!item) throw new Error('Item not found')

    return this.createItem({
      code: `${item.code}-COPY`,
      name: `${item.name} (မိတ္တူ)`,
      set_group: item.set_group,
      pieces_count: item.pieces_count,
      purchase_price: item.purchase_price,
      daily_rent_price: item.daily_rent_price,
      late_fee_per_day: 0,
      status: 'available',
      notes: item.notes,
      photo_url: item.photo_url,
    })
  },

  async importCsv(
    itemsToImport: (Omit<Item, 'id' | 'created_at' | 'deleted_at' | 'deleted_by' | 'late_fee_per_day' | 'status'> & {
      status?: ItemStatus
    })[]
  ): Promise<void> {
    for (const item of itemsToImport) {
      await this.createItem({
        ...item,
        late_fee_per_day: 0,
        status: item.status || 'available',
      })
    }
  },

  async markItemDamaged(id: string, notes?: string): Promise<void> {
    const item = await this.getItemById(id)
    if (!item) throw new Error('Item not found')

    const newNotes = notes
      ? `${item.notes ? item.notes + ' | ' : ''}ပျက်စီးမှတ်ချက်: ${notes}`
      : item.notes

    await this.updateItem(id, {
      status: 'damaged',
      notes: newNotes,
    })
  },
}
