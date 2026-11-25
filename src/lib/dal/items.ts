import { Item, ItemStaffView, UserRole } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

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
    late_fee_per_day: 10000,
    status: 'in_shop',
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
    late_fee_per_day: 5000,
    status: 'in_shop',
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
    late_fee_per_day: 4000,
    status: 'in_shop',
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
    late_fee_per_day: 3000,
    status: 'in_shop',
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
    late_fee_per_day: 2500,
    status: 'in_shop',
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
    daily_rent_price: 18000,
    late_fee_per_day: 6000,
    status: 'in_shop',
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
    late_fee_per_day: 3500,
    status: 'in_shop',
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
    late_fee_per_day: 2000,
    status: 'in_shop',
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
    late_fee_per_day: 8000,
    status: 'in_shop',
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
    late_fee_per_day: 9000,
    status: 'in_shop',
    notes: 'လည်ဆွဲ (၁)၊ နားကပ် (၂)၊ လက်ကောက် (၁) စုစုပေါင်း ၄ ခု',
    photo_url: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=600&q=80',
  },
]

let localItemsStore: Item[] = [...INITIAL_SEED_ITEMS]

export const itemsDal = {
  async getItems(userRole: UserRole = 'staff'): Promise<(Item | ItemStaffView)[]> {
    if (isSupabaseConfigured()) {
      if (userRole === 'owner') {
        const { data, error } = await supabase
          .from('items')
          .select('*')
          .is('deleted_at', null)
          .order('code', { ascending: true })
        if (error) throw error
        return data as Item[]
      } else {
        // Staff queries the safe view
        const { data, error } = await supabase
          .from('items_staff_view')
          .select('*')
          .is('deleted_at', null)
          .order('code', { ascending: true })
        if (error) throw error
        return data as ItemStaffView[]
      }
    }

    // Demo Mode Fallback
    const nonDeleted = localItemsStore.filter((i) => !i.deleted_at)
    if (userRole === 'owner') {
      return nonDeleted
    }
    return nonDeleted.map(({ purchase_price, ...rest }) => rest)
  },

  async getItemById(id: string, userRole: UserRole = 'staff'): Promise<Item | ItemStaffView | null> {
    if (isSupabaseConfigured()) {
      const table = userRole === 'owner' ? 'items' : 'items_staff_view'
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .eq('id', id)
        .is('deleted_at', null)
        .maybeSingle()
      if (error) throw error
      return data
    }

    // Demo Mode Fallback
    const item = localItemsStore.find((i) => i.id === id && !i.deleted_at)
    if (!item) return null
    if (userRole === 'owner') return item
    const { purchase_price, ...rest } = item
    return rest
  },

  async createItem(item: Omit<Item, 'id' | 'created_at' | 'deleted_at'>): Promise<Item> {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('items')
        .insert([item])
        .select()
        .single()
      if (error) throw error
      return data as Item
    }

    // Demo Mode Fallback
    const newItem: Item = {
      ...item,
      id: `item-${Date.now()}`,
      created_at: new Date().toISOString(),
      deleted_at: null,
    }
    localItemsStore.push(newItem)
    return newItem
  },

  async updateItem(id: string, updates: Partial<Item>): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('items')
        .update(updates)
        .eq('id', id)
      if (error) throw error
      return
    }

    // Demo Mode Fallback
    const idx = localItemsStore.findIndex((i) => i.id === id)
    if (idx !== -1) {
      localItemsStore[idx] = { ...localItemsStore[idx], ...updates }
    }
  },

  async softDeleteItem(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('items')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
      return
    }

    // Demo Mode Fallback
    const idx = localItemsStore.findIndex((i) => i.id === id)
    if (idx !== -1) {
      localItemsStore[idx].deleted_at = new Date().toISOString()
    }
  },

  async duplicateItem(id: string): Promise<Item> {
    if (isSupabaseConfigured()) {
      const existing = await this.getItemById(id, 'owner')
      if (!existing) throw new Error('Item not found')

      const newCode = `${existing.code}-COPY`
      const payload: Omit<Item, 'id' | 'created_at' | 'deleted_at'> = {
        code: newCode,
        name: `${existing.name} (မိတ္တူ)`,
        set_group: existing.set_group || null,
        pieces_count: existing.pieces_count,
        daily_rent_price: existing.daily_rent_price,
        late_fee_per_day: existing.late_fee_per_day,
        purchase_price: 'purchase_price' in existing ? (existing as Item).purchase_price : 0,
        status: 'in_shop',
        photo_url: existing.photo_url || null,
        notes: existing.notes || null,
      }
      return await this.createItem(payload)
    }

    // Demo Mode Fallback
    const existing = localItemsStore.find((i) => i.id === id)
    if (!existing) throw new Error('Item not found')

    const newCode = `${existing.code}-COPY`
    const duplicated: Item = {
      ...existing,
      id: `item-${Date.now()}`,
      code: newCode,
      name: `${existing.name} (မိတ္တူ)`,
      status: 'in_shop',
      created_at: new Date().toISOString(),
      deleted_at: null,
    }
    localItemsStore.push(duplicated)
    return duplicated
  },

  async importCsv(items: Omit<Item, 'id' | 'created_at' | 'deleted_at'>[]): Promise<number> {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('items').insert(items).select()
      if (error) throw error
      return data?.length || 0
    }

    // Demo Mode Fallback
    for (const item of items) {
      localItemsStore.push({
        ...item,
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        created_at: new Date().toISOString(),
        deleted_at: null,
      })
    }
    return items.length
  },
}
