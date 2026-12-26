import { Repair } from '@/types/database'
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  isConstraintOrValidationError,
  markBackendOffline,
  shouldSkipRemoteFetch,
} from '@/lib/dal/offlineHelpers'
import { loadLocalArray, saveLocalArray } from '@/lib/offline/localStore'

const REPAIRS_STORAGE_KEY = 'hh_offline_repairs_v1'

// In-memory cache mirrored to SSR-safe localStorage so offline entries survive refresh
let localRepairsStore: Repair[] | null = null

function getRepairsStore(): Repair[] {
  if (localRepairsStore === null) {
    localRepairsStore = loadLocalArray<Repair>(REPAIRS_STORAGE_KEY, [])
  }
  return localRepairsStore
}

function persistRepairsStore(next: Repair[]): void {
  localRepairsStore = next
  saveLocalArray(REPAIRS_STORAGE_KEY, next)
}

export const repairsDal = {
  async getRepairs(): Promise<Repair[]> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('repairs')
          .select('*, item:items_staff_view(*)')
          .order('date', { ascending: false })
        if (error) throw error
        const rows = (data || []) as Repair[]
        persistRepairsStore(rows)
        return rows
      } catch (err) {
        if (!isConstraintOrValidationError(err)) markBackendOffline()
        console.warn('[repairsDal] Remote getRepairs failed, falling back to local store:', err)
      }
    }
    return [...getRepairsStore()]
  },

  async addRepair(repair: Omit<Repair, 'id' | 'created_at'>): Promise<Repair> {
    if (isSupabaseConfigured() && !shouldSkipRemoteFetch()) {
      try {
        const { data, error } = await supabase
          .from('repairs')
          .insert([repair])
          .select()
          .single()
        if (error) throw error
        const created = data as Repair
        persistRepairsStore([created, ...getRepairsStore().filter((r) => r.id !== created.id)])
        return created
      } catch (err) {
        if (isConstraintOrValidationError(err)) throw err
        markBackendOffline()
        console.warn('[repairsDal] Remote addRepair failed, storing locally:', err)
      }
    }

    const newRepair: Repair = {
      ...repair,
      id: `rep-${Date.now()}`,
      created_at: new Date().toISOString(),
    }
    persistRepairsStore([newRepair, ...getRepairsStore()])
    return newRepair
  },
}
