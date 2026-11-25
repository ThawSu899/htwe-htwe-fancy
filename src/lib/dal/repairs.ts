import { Repair } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

// In-memory mock repairs ONLY used in demo mode (no Supabase credentials)
let localRepairsStore: Repair[] = []

export const repairsDal = {
  async getRepairs(): Promise<Repair[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('repairs')
        .select('*, item:items_staff_view(*)')
        .order('date', { ascending: false })
      if (error) throw error
      return data as Repair[]
    }
    // Demo Mode Fallback
    return localRepairsStore
  },

  async addRepair(repair: Omit<Repair, 'id' | 'created_at'>): Promise<Repair> {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('repairs')
        .insert([repair])
        .select()
        .single()
      if (error) throw error
      return data as Repair
    }

    // Demo Mode Fallback
    const newRepair: Repair = {
      ...repair,
      id: `rep-${Date.now()}`,
      created_at: new Date().toISOString(),
    }
    localRepairsStore.unshift(newRepair)
    return newRepair
  },
}
