import { Item, ItemStaffView, UserRole } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { getCachedInventory, setCachedInventory } from '@/lib/offline/db'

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

export const itemsDal = {
  async getItems(userRole: UserRole = 'owner', includeDeleted = false): Promise<Item[]> {
    if (isSupabaseConfigured()) {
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
    const list = includeDeleted ? localItemsStore : localItemsStore.filter((i) => !i.deleted_at)
    return list
  },

  async getItemById(id: string, userRole: UserRole = 'owner'): Promise<Item | null> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('items')
          .select('*')
          .eq('id', id)
          .maybeSingle()
        if (error) throw error
        if (data) return data
      } catch (err) {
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
    const payload = {
      ...item,
      late_fee_per_day: 0, // Phase 5.7+ constraint chk_items_late_fee_zero
      status: item.status || 'available',
    }

    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('items')
        .insert([payload])
        .select()
        .single()
      if (error) throw error
      const created = data as Item
      const cached = await getCachedInventory()
      await setCachedInventory([...cached, created])
      return created
    }

    // Demo Mode Fallback
    const newItem: Item = {
      ...payload,
      id: `item-${Date.now()}`,
      created_at: new Date().toISOString(),
      deleted_at: null,
    }
    localItemsStore.push(newItem)
    return newItem
  },

  async updateItem(id: string, updates: Partial<Item>, role?: UserRole): Promise<void> {
    // Strictly prevent modifying late_fee_per_day to non-zero
    const safeUpdates = { ...updates }
    if ('late_fee_per_day' in safeUpdates) {
      safeUpdates.late_fee_per_day = 0
    }

    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('items')
        .update(safeUpdates)
        .eq('id', id)
      if (error) throw error
      const cached = await getCachedInventory()
      await setCachedInventory(cached.map((i) => (i.id === id ? { ...i, ...safeUpdates } : i)))
      return
    }

    // Demo Mode Fallback
    const idx = localItemsStore.findIndex((i) => i.id === id)
    if (idx !== -1) {
      localItemsStore[idx] = { ...localItemsStore[idx], ...safeUpdates }
    }
  },

  async deleteItem(id: string): Promise<void> {
    return this.softDeleteItem(id)
  },

  async softDeleteItem(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('items')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
      const cached = await getCachedInventory()
      await setCachedInventory(cached.filter((i) => i.id !== id))
      return
    }

    // Demo Mode Fallback
    const idx = localItemsStore.findIndex((i) => i.id === id)
    if (idx !== -1) {
      localItemsStore[idx].deleted_at = new Date().toISOString()
    }
  },

  async restoreItem(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('items')
        .update({ deleted_at: null })
        .eq('id', id)
      if (error) throw error
      return
    }

    const idx = localItemsStore.findIndex((i) => i.id === id)
    if (idx !== -1) {
      localItemsStore[idx].deleted_at = null
    }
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

  async importCsv(itemsToImport: any[]): Promise<void> {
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
