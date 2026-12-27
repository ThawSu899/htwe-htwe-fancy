import { Customer, Item, QueuedOperation, Rental, Set } from '@/types/database'
import {
  getCachedCustomers,
  getCachedInventory,
  getCachedRentals,
  getCachedSets,
  getQueuedOperations,
  setCachedCustomers,
  setCachedInventory,
  setCachedRentals,
  setCachedSets,
} from '@/lib/offline/db'
import { loadLocalArray, saveLocalArray } from '@/lib/offline/localStore'

export const BACKUP_APP_ID = 'htwe-htwe-jewelry-rental'

export const LOCAL_BACKUP_STORAGE_MAP = {
  repairs: 'hh_offline_repairs_v1',
  marketing_campaigns: 'hh_offline_campaigns_v1',
  marketing_promotions: 'hh_offline_promotions_v1',
  marketing_promotion_usages: 'hh_offline_promo_usages_v1',
  marketing_contents: 'hh_offline_marketing_contents_v1',
  operations_registers: 'hh_offline_ops_registers_v1',
  operations_adjustments: 'hh_offline_ops_adjustments_v1',
  operations_movements: 'hh_offline_ops_movements_v1',
  operations_tasks: 'hh_offline_ops_tasks_v1',
  operations_checklists: 'hh_offline_ops_checklists_v1',
} as const

export type LocalBackupStorageKey = keyof typeof LOCAL_BACKUP_STORAGE_MAP

export interface LocalBackupPayload {
  app: typeof BACKUP_APP_ID
  exported_at: string
  indexed_db: {
    items: Item[]
    customers: Customer[]
    rentals: Rental[]
    sets: Set[]
    sync_queue: QueuedOperation[]
  }
  local_storage: Record<LocalBackupStorageKey, unknown[]>
}

export interface RestoreBackupSummary {
  items: number
  customers: number
  rentals: number
  sets: number
  repairs: number
  operationsRecords: number
  marketingRecords: number
}

function readLocalBackupSlices(): Record<LocalBackupStorageKey, unknown[]> {
  const result = {} as Record<LocalBackupStorageKey, unknown[]>
  for (const [field, storageKey] of Object.entries(LOCAL_BACKUP_STORAGE_MAP) as [
    LocalBackupStorageKey,
    string,
  ][]) {
    result[field] = loadLocalArray<unknown>(storageKey, [])
  }
  return result
}

export async function buildLocalBackupPayload(now = new Date()): Promise<LocalBackupPayload> {
  const [items, customers, rentals, sets, syncQueue] = await Promise.all([
    getCachedInventory().catch(() => []),
    getCachedCustomers().catch(() => []),
    getCachedRentals().catch(() => []),
    getCachedSets().catch(() => []),
    getQueuedOperations().catch(() => []),
  ])

  return {
    app: BACKUP_APP_ID,
    exported_at: now.toISOString(),
    indexed_db: {
      items,
      customers,
      rentals,
      sets,
      sync_queue: syncQueue,
    },
    local_storage: readLocalBackupSlices(),
  }
}

export function parseAndValidateBackup(rawJson: string): LocalBackupPayload {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('JSON ဖိုင်ဖွဲ့စည်းပုံ မှားယွင်းနေပါသည် (Invalid JSON)')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup ဖိုင် အချက်အလက် မမှန်ကန်ပါ')
  }

  const obj = parsed as Record<string, unknown>
  if (obj.app !== BACKUP_APP_ID) {
    throw new Error('ဤ Backup ဖိုင်သည် Htwe Htwe Jewelry Rental App အတွက် မဟုတ်ပါ')
  }

  const idb = obj.indexed_db
  if (!idb || typeof idb !== 'object') {
    throw new Error('Backup ဖိုင်တွင် indexed_db အချက်အလက် မပါဝင်ပါ')
  }
  const idbObj = idb as Record<string, unknown>

  const requiredIdbArrays = ['items', 'customers', 'rentals', 'sets'] as const
  for (const key of requiredIdbArrays) {
    if (!Array.isArray(idbObj[key])) {
      throw new Error(`Backup ဖိုင်တွင် indexed_db.${key} စာရင်း မမှန်ကန်ပါ`)
    }
  }
  const syncQueue = idbObj.sync_queue === undefined ? [] : idbObj.sync_queue
  if (!Array.isArray(syncQueue)) {
    throw new Error('Backup ဖိုင်တွင် indexed_db.sync_queue စာရင်း မမှန်ကန်ပါ')
  }

  const rawLocal = obj.local_storage
  const normalizedLocal = {} as Record<LocalBackupStorageKey, unknown[]>
  if (rawLocal !== undefined) {
    if (!rawLocal || typeof rawLocal !== 'object') {
      throw new Error('Backup ဖိုင်တွင် local_storage အချက်အလက် မမှန်ကန်ပါ')
    }
    const localObj = rawLocal as Record<string, unknown>
    for (const field of Object.keys(LOCAL_BACKUP_STORAGE_MAP) as LocalBackupStorageKey[]) {
      const value = localObj[field]
      if (value === undefined) {
        normalizedLocal[field] = []
      } else if (Array.isArray(value)) {
        normalizedLocal[field] = value
      } else {
        throw new Error(`Backup ဖိုင်တွင် local_storage.${field} စာရင်း မမှန်ကန်ပါ`)
      }
    }
  } else {
    for (const field of Object.keys(LOCAL_BACKUP_STORAGE_MAP) as LocalBackupStorageKey[]) {
      normalizedLocal[field] = []
    }
  }

  return {
    app: BACKUP_APP_ID,
    exported_at: typeof obj.exported_at === 'string' ? obj.exported_at : new Date().toISOString(),
    indexed_db: {
      items: idbObj.items as Item[],
      customers: idbObj.customers as Customer[],
      rentals: idbObj.rentals as Rental[],
      sets: idbObj.sets as Set[],
      sync_queue: syncQueue as QueuedOperation[],
    },
    local_storage: normalizedLocal,
  }
}

/**
 * Restores cached IndexedDB stores (leaving active sync_queue untouched so pending
 * offline mutations are never duplicated or discarded) and localStorage slices.
 */
export async function restoreLocalBackup(
  payload: LocalBackupPayload
): Promise<RestoreBackupSummary> {
  await Promise.all([
    setCachedInventory(payload.indexed_db.items),
    setCachedCustomers(payload.indexed_db.customers),
    setCachedRentals(payload.indexed_db.rentals),
    setCachedSets(payload.indexed_db.sets),
  ])

  for (const [field, storageKey] of Object.entries(LOCAL_BACKUP_STORAGE_MAP) as [
    LocalBackupStorageKey,
    string,
  ][]) {
    saveLocalArray(storageKey, payload.local_storage[field] || [])
  }

  const operationsRecords =
    payload.local_storage.operations_registers.length +
    payload.local_storage.operations_adjustments.length +
    payload.local_storage.operations_movements.length +
    payload.local_storage.operations_tasks.length +
    payload.local_storage.operations_checklists.length

  const marketingRecords =
    payload.local_storage.marketing_campaigns.length +
    payload.local_storage.marketing_promotions.length +
    payload.local_storage.marketing_promotion_usages.length +
    payload.local_storage.marketing_contents.length

  return {
    items: payload.indexed_db.items.length,
    customers: payload.indexed_db.customers.length,
    rentals: payload.indexed_db.rentals.length,
    sets: payload.indexed_db.sets.length,
    repairs: payload.local_storage.repairs.length,
    operationsRecords,
    marketingRecords,
  }
}
