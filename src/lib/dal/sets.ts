import { Set, SetItem, Item } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

export interface CreateSetInput {
  code: string
  name: string
  photo_url?: string | null
  pricing_method?: 'fixed' | 'sum_of_items'
  fixed_price?: number
  item_ids?: string[]
}

export const setsDal = {
  async getSets(includeDeleted = false): Promise<Set[]> {
    if (isSupabaseConfigured()) {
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

      return (data || []).map((row: any) => ({
        ...row,
        items: (row.set_items || [])
          .map((si: any) => si.item)
          .filter(Boolean) as Item[],
      })) as Set[]
    }

    return []
  },

  async getSetById(id: string): Promise<Set | null> {
    if (isSupabaseConfigured()) {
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
      if (!data) return null

      return {
        ...data,
        items: (data.set_items || [])
          .map((si: any) => si.item)
          .filter(Boolean) as Item[],
      } as Set
    }

    return null
  },

  async createSet(input: CreateSetInput): Promise<Set> {
    if (isSupabaseConfigured()) {
      const { data: newSet, error: setErr } = await supabase
        .from('sets')
        .insert({
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          photo_url: input.photo_url?.trim() || null,
          pricing_method: input.pricing_method || 'fixed',
          fixed_price: Number(input.fixed_price) || 0,
          status: 'available',
        })
        .select()
        .single()

      if (setErr) throw setErr

      if (input.item_ids && input.item_ids.length > 0) {
        const setItemsRows = input.item_ids.map((itemId) => ({
          set_id: newSet.id,
          item_id: itemId,
        }))

        const { error: itemsErr } = await supabase
          .from('set_items')
          .insert(setItemsRows)

        if (itemsErr) throw itemsErr
      }

      const created = await this.getSetById(newSet.id)
      return created!
    }

    throw new Error('Supabase is not configured')
  },

  async updateSet(id: string, updates: Partial<Set>): Promise<void> {
    if (isSupabaseConfigured()) {
      const payload: any = { ...updates }
      delete payload.items
      delete payload.set_items

      const { error } = await supabase
        .from('sets')
        .update(payload)
        .eq('id', id)

      if (error) throw error
    }
  },

  async softDeleteSet(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('sets')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)

      if (error) throw error
    }
  },

  async restoreSet(id: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('sets')
        .update({ deleted_at: null })
        .eq('id', id)

      if (error) throw error
    }
  },

  async addItemToSet(setId: string, itemId: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('set_items')
        .insert({ set_id: setId, item_id: itemId })

      if (error) throw error
    }
  },

  async removeItemFromSet(setId: string, itemId: string): Promise<void> {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('set_items')
        .delete()
        .eq('set_id', setId)
        .eq('item_id', itemId)

      if (error) throw error
    }
  },
}
