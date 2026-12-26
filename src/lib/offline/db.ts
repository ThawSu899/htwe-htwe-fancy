import {
  Item,
  Customer,
  Rental,
  Set,
  QueuedOperation,
  IdMappingRecord,
  IdMappingEntityType,
} from '@/types/database'

export const DB_NAME = 'htwe_htwe_offline_db'
// Keep primary DB at v1 so existing open browser tabs never deadlock IDB upgrades with onblocked.
export const DB_VERSION = 1

export const ID_MAPPINGS_DB_NAME = 'htwe_htwe_id_mappings_db'
export const ID_MAPPINGS_DB_VERSION = 1

export const SYNC_CHANNEL_NAME = 'htwe_sync_channel'
export const DEFAULT_SYNC_LEASE_MS = 30_000

export const STORES = {
  INVENTORY: 'inventory',
  CUSTOMERS: 'customers',
  RENTALS: 'rentals',
  SETS: 'sets',
  SYNC_QUEUE: 'sync_queue',
  CONFLICTS: 'conflicts',
  ID_MAPPINGS: 'id_mappings',
} as const

export class IdMappingConflictError extends Error {
  constructor(tempId: string, existingServerId: string, attemptedServerId: string) {
    super(
      `Refusing to overwrite ID mapping for "${tempId}": already mapped to "${existingServerId}", attempted "${attemptedServerId}"`
    )
    this.name = 'IdMappingConflictError'
  }
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined'
}

export function isBrowserIndexedDBAvailable(): boolean {
  return isBrowser()
}

const cacheLocks = new Map<string, Promise<void>>()

async function withCacheLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = cacheLocks.get(key) || Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((resolve) => {
    release = resolve
  })
  const chained = previous.then(() => current)
  cacheLocks.set(key, chained)
  await previous
  try {
    return await fn()
  } finally {
    release()
    if (cacheLocks.get(key) === chained) {
      cacheLocks.delete(key)
    }
  }
}

function openDatabaseWithLifecycle(
  dbName: string,
  version: number | undefined,
  onUpgrade: (db: IDBDatabase) => void
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowser()) {
      reject(new Error('IndexedDB is not available in non-browser environment'))
      return
    }

    let settled = false
    const request =
      typeof version === 'number'
        ? window.indexedDB.open(dbName, version)
        : window.indexedDB.open(dbName)

    const blockTimeout = setTimeout(() => {
      if (!settled) {
        settled = true
        reject(new Error(`IndexedDB open timed out or blocked on "${dbName}" (v${version ?? 'current'})`))
      }
    }, 5000)

    request.onupgradeneeded = () => {
      onUpgrade(request.result)
    }

    request.onblocked = () => {
      console.warn(`[OfflineDB] IndexedDB open/upgrade for "${dbName}" blocked by another connection.`)
    }

    request.onsuccess = () => {
      if (settled) {
        try {
          request.result.close()
        } catch {
          // Ignore close errors
        }
        return
      }
      settled = true
      clearTimeout(blockTimeout)
      const db = request.result
      db.onversionchange = () => {
        try {
          db.close()
        } catch {
          // Ignore close errors
        }
      }
      resolve(db)
    }

    request.onerror = () => {
      if (settled) return
      settled = true
      clearTimeout(blockTimeout)
      const err = request.error
      // Recover gracefully if another session already upgraded the DB to a higher version
      if (err && err.name === 'VersionError' && typeof version === 'number') {
        openDatabaseWithLifecycle(dbName, undefined, onUpgrade).then(resolve, reject)
        return
      }
      reject(err)
    }
  })
}

export function openOfflineDB(): Promise<IDBDatabase> {
  return openDatabaseWithLifecycle(DB_NAME, DB_VERSION, (db) => {
    // 1. Inventory store
    if (!db.objectStoreNames.contains(STORES.INVENTORY)) {
      db.createObjectStore(STORES.INVENTORY, { keyPath: 'id' })
    }

    // 2. Customers store
    if (!db.objectStoreNames.contains(STORES.CUSTOMERS)) {
      db.createObjectStore(STORES.CUSTOMERS, { keyPath: 'id' })
    }

    // 3. Rentals store
    if (!db.objectStoreNames.contains(STORES.RENTALS)) {
      db.createObjectStore(STORES.RENTALS, { keyPath: 'id' })
    }

    // 4. Sets store
    if (!db.objectStoreNames.contains(STORES.SETS)) {
      db.createObjectStore(STORES.SETS, { keyPath: 'id' })
    }

    // 5. Persistent sync queue
    if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
      const queueStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' })
      queueStore.createIndex('status', 'status', { unique: false })
      queueStore.createIndex('created_at', 'created_at', { unique: false })
      queueStore.createIndex('idempotency_key', 'idempotency_key', { unique: true })
    }

    // 6. Conflicts store
    if (!db.objectStoreNames.contains(STORES.CONFLICTS)) {
      db.createObjectStore(STORES.CONFLICTS, { keyPath: 'id' })
    }
  })
}

export function openIdMappingsDB(): Promise<IDBDatabase> {
  return openDatabaseWithLifecycle(ID_MAPPINGS_DB_NAME, ID_MAPPINGS_DB_VERSION, (db) => {
    if (!db.objectStoreNames.contains(STORES.ID_MAPPINGS)) {
      const mappingStore = db.createObjectStore(STORES.ID_MAPPINGS, { keyPath: 'temp_id' })
      mappingStore.createIndex('entity_type', 'entity_type', { unique: false })
      mappingStore.createIndex('server_id', 'server_id', { unique: false })
    }
  })
}

function safeCloseDB(db: IDBDatabase): void {
  try {
    if (typeof db.close === 'function') {
      db.close()
    }
  } catch {
    // Ignore mock/close errors
  }
}

async function withStoreFromOpener<T>(
  openDb: () => Promise<IDBDatabase>,
  storeName: string,
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => Promise<T> | T
): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    let tx: IDBTransaction
    try {
      tx = db.transaction(storeName, mode)
    } catch (err) {
      safeCloseDB(db)
      reject(err)
      return
    }

    const store = tx.objectStore(storeName)
    let result: Promise<T> | T
    try {
      result = callback(store)
    } catch (err) {
      safeCloseDB(db)
      reject(err)
      return
    }

    tx.oncomplete = () => {
      safeCloseDB(db)
      resolve(result)
    }
    tx.onerror = () => {
      safeCloseDB(db)
      reject(tx.error)
    }
    tx.onabort = () => {
      safeCloseDB(db)
      reject(tx.error || new Error(`IndexedDB transaction aborted on ${storeName}`))
    }
  })
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => Promise<T> | T
): Promise<T> {
  return withStoreFromOpener(openOfflineDB, storeName, mode, callback)
}

async function replaceCachedStore<T>(storeName: string, records: T[]): Promise<void> {
  if (!isBrowser()) return
  await withStore(storeName, 'readwrite', (store) => {
    store.clear()
    for (const record of records) {
      store.put(record)
    }
  })
}

async function readAllFromStore<T>(
  storeName: string,
  openDb: () => Promise<IDBDatabase> = openOfflineDB
): Promise<T[]> {
  if (!isBrowser()) return []
  return withStoreFromOpener(openDb, storeName, 'readonly', (store) => {
    return new Promise<T[]>((resolve, reject) => {
      const req = store.getAll()
      req.onsuccess = () => resolve((req.result || []) as T[])
      req.onerror = () => reject(req.error)
    })
  })
}

// Cache Management Functions
export async function setCachedInventory(items: Item[]): Promise<void> {
  return withCacheLock(STORES.INVENTORY, () => replaceCachedStore(STORES.INVENTORY, items))
}

export async function getCachedInventory(): Promise<Item[]> {
  return readAllFromStore<Item>(STORES.INVENTORY)
}

export async function updateCachedInventory(updater: (current: Item[]) => Item[]): Promise<Item[]> {
  return withCacheLock(STORES.INVENTORY, async () => {
    const current = await readAllFromStore<Item>(STORES.INVENTORY)
    const next = updater(current)
    await replaceCachedStore(STORES.INVENTORY, next)
    return next
  })
}

export async function setCachedCustomers(customers: Customer[]): Promise<void> {
  return withCacheLock(STORES.CUSTOMERS, () => replaceCachedStore(STORES.CUSTOMERS, customers))
}

export async function getCachedCustomers(): Promise<Customer[]> {
  return readAllFromStore<Customer>(STORES.CUSTOMERS)
}

export async function setCachedRentals(rentals: Rental[]): Promise<void> {
  return withCacheLock(STORES.RENTALS, () => replaceCachedStore(STORES.RENTALS, rentals))
}

export async function getCachedRentals(): Promise<Rental[]> {
  return readAllFromStore<Rental>(STORES.RENTALS)
}

export async function updateCachedRentals(updater: (current: Rental[]) => Rental[]): Promise<Rental[]> {
  return withCacheLock(STORES.RENTALS, async () => {
    const current = await readAllFromStore<Rental>(STORES.RENTALS)
    const next = updater(current)
    await replaceCachedStore(STORES.RENTALS, next)
    return next
  })
}

export async function setCachedSets(sets: Set[]): Promise<void> {
  return withCacheLock(STORES.SETS, () => replaceCachedStore(STORES.SETS, sets))
}

export async function getCachedSets(): Promise<Set[]> {
  return readAllFromStore<Set>(STORES.SETS)
}

export async function updateCachedSets(updater: (current: Set[]) => Set[]): Promise<Set[]> {
  return withCacheLock(STORES.SETS, async () => {
    const current = await readAllFromStore<Set>(STORES.SETS)
    const next = updater(current)
    await replaceCachedStore(STORES.SETS, next)
    return next
  })
}

// Queue Management Functions
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

let sharedBroadcastChannel: BroadcastChannel | null = null

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  try {
    if (!sharedBroadcastChannel) {
      sharedBroadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME)
    }
    return sharedBroadcastChannel
  } catch {
    return null
  }
}

export function notifyQueueChanged(reason: string = 'queue-updated'): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('htwe:sync-queue-updated', { detail: { reason } }))
    } catch {
      // Ignore in mock/test environments
    }
  }
  const ch = getBroadcastChannel()
  if (ch) {
    try {
      ch.postMessage({ type: 'queue-updated', reason, timestamp: Date.now() })
    } catch {
      // Ignore if channel closed in test environment
    }
  }
}

export async function enqueueOperation(
  op: Omit<QueuedOperation, 'id' | 'created_at' | 'status' | 'retry_count' | 'idempotency_key'> &
    Partial<
      Pick<
        QueuedOperation,
        | 'id'
        | 'created_at'
        | 'status'
        | 'retry_count'
        | 'idempotency_key'
        | 'syncing_started_at'
        | 'lease_owner'
        | 'lease_expires_at'
      >
    >
): Promise<QueuedOperation> {
  if (!isBrowser()) {
    throw new Error('Cannot enqueue operation outside browser')
  }

  const record: QueuedOperation = {
    id: op.id || generateUUID(),
    idempotency_key: op.idempotency_key || generateUUID(),
    type: op.type,
    payload: op.payload,
    created_at: op.created_at || new Date().toISOString(),
    status: op.status || 'pending',
    retry_count: op.retry_count || 0,
    error_message: op.error_message || null,
    dependencies: op.dependencies || [],
    syncing_started_at: op.syncing_started_at ?? null,
    lease_owner: op.lease_owner ?? null,
    lease_expires_at: op.lease_expires_at ?? null,
  }

  const db = await openOfflineDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.SYNC_QUEUE, 'readwrite')
    const store = tx.objectStore(STORES.SYNC_QUEUE)
    const req = store.put(record)
    let reqError: DOMException | Error | null = null
    let settled = false

    const fail = (err: DOMException | Error | null) => {
      if (settled) return
      settled = true
      safeCloseDB(db)
      reject(err)
    }

    req.onerror = () => {
      reqError = req.error
      fail(reqError)
    }
    tx.oncomplete = () => {
      if (settled) return
      if (reqError) {
        fail(reqError)
        return
      }
      settled = true
      safeCloseDB(db)
      notifyQueueChanged('enqueued')
      resolve(record)
    }
    tx.onerror = () => fail(tx.error || reqError)
    tx.onabort = () => fail(tx.error || reqError || new Error('Enqueue transaction aborted'))
  })
}

export async function getQueuedOperations(): Promise<QueuedOperation[]> {
  if (!isBrowser()) return []
  return withStore(STORES.SYNC_QUEUE, 'readonly', (store) => {
    return new Promise<QueuedOperation[]>((resolve, reject) => {
      const req = store.getAll()
      req.onsuccess = () => {
        const list = (req.result || []) as QueuedOperation[]
        list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        resolve(list)
      }
      req.onerror = () => reject(req.error)
    })
  })
}

export async function getPendingOperations(): Promise<QueuedOperation[]> {
  const all = await getQueuedOperations()
  return all.filter((op) => op.status === 'pending' || op.status === 'failed')
}

/**
 * Finds the active ('pending' | 'syncing' | 'failed') creation operation ID
 * whose payload.temp_id matches the supplied temp ID so dependent mutations
 * record explicit dependency ordering.
 */
export async function findQueuedCreateOperationIds(
  pairs: Array<{ type: QueuedOperation['type']; tempId?: string | null }>
): Promise<string[]> {
  if (!isBrowser()) return []
  const validPairs = pairs.filter((p) => Boolean(p.tempId))
  if (validPairs.length === 0) return []

  const all = await getQueuedOperations()
  const matched = new globalThis.Set<string>()
  for (const op of all) {
    if (op.status === 'synced') continue
    for (const pair of validPairs) {
      if (op.type === pair.type && op.payload?.temp_id === pair.tempId) {
        matched.add(op.id)
      }
    }
  }
  return Array.from(matched)
}

export async function hasActiveQueuedOperation(
  predicate: (op: QueuedOperation) => boolean
): Promise<boolean> {
  if (!isBrowser()) return false
  const all = await getQueuedOperations()
  return all.some((op) => op.status !== 'synced' && predicate(op))
}

export async function retryFailedOperations(): Promise<number> {
  const all = await getQueuedOperations()
  const failed = all.filter((op) => op.status === 'failed')
  for (const op of failed) {
    await updateQueuedOperation(op.id, { status: 'pending', error_message: null })
  }
  return failed.length
}

export async function updateQueuedOperation(
  id: string,
  updates: Partial<QueuedOperation>
): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.SYNC_QUEUE, 'readwrite')
    const store = tx.objectStore(STORES.SYNC_QUEUE)
    const getReq = store.get(id)
    let didUpdate = false
    getReq.onsuccess = () => {
      if (!getReq.result) {
        return
      }
      didUpdate = true
      const updated = { ...getReq.result, ...updates }
      const putReq = store.put(updated)
      putReq.onerror = () => reject(putReq.error)
    }
    getReq.onerror = () => reject(getReq.error)
    tx.oncomplete = () => {
      safeCloseDB(db)
      if (didUpdate) {
        notifyQueueChanged('updated')
      }
      resolve()
    }
    tx.onerror = () => {
      safeCloseDB(db)
      reject(tx.error)
    }
    tx.onabort = () => {
      safeCloseDB(db)
      reject(tx.error || new Error('Update queued operation aborted'))
    }
  })
}

export async function removeQueuedOperation(id: string): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.SYNC_QUEUE, 'readwrite')
    const store = tx.objectStore(STORES.SYNC_QUEUE)
    const req = store.delete(id)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => {
      safeCloseDB(db)
      notifyQueueChanged('removed')
      resolve()
    }
    tx.onerror = () => {
      safeCloseDB(db)
      reject(tx.error)
    }
  })
}

export async function clearSyncedOperations(): Promise<void> {
  const ops = await getQueuedOperations()
  const syncedIds = ops.filter((op) => op.status === 'synced').map((op) => op.id)
  for (const id of syncedIds) {
    await removeQueuedOperation(id)
  }
}

export interface StaleRecoveryResult {
  recoveredCount: number
  activeLeaseCount: number
  recoveredIds: string[]
}

/**
 * Checks whether a 'syncing' operation holds an active (unexpired) processing lease.
 * Operations missing lease timestamps (legacy stranded rows) or with expired leases
 * are treated as abandoned.
 */
export function isOperationLeaseActive(
  op: QueuedOperation,
  nowMs: number = Date.now(),
  leaseMs: number = DEFAULT_SYNC_LEASE_MS
): boolean {
  if (op.status !== 'syncing') return false

  if (op.lease_expires_at) {
    const expiresAtMs = Date.parse(op.lease_expires_at)
    if (!Number.isNaN(expiresAtMs)) {
      return expiresAtMs > nowMs
    }
  }

  if (op.syncing_started_at) {
    const startedAtMs = Date.parse(op.syncing_started_at)
    if (!Number.isNaN(startedAtMs)) {
      return startedAtMs + leaseMs > nowMs
    }
  }

  return false
}

/**
 * Recovers abandoned 'syncing' operations back to 'pending' without altering their
 * idempotency_key or deleting them, while respecting active leases held by live tabs.
 */
export async function recoverStaleSyncingOperations(options?: {
  nowMs?: number
  leaseMs?: number
}): Promise<StaleRecoveryResult> {
  if (!isBrowser()) {
    return { recoveredCount: 0, activeLeaseCount: 0, recoveredIds: [] }
  }

  const nowMs = options?.nowMs ?? Date.now()
  const leaseMs = options?.leaseMs ?? DEFAULT_SYNC_LEASE_MS
  const ops = await getQueuedOperations()
  const syncingOps = ops.filter((op) => op.status === 'syncing')

  let activeLeaseCount = 0
  const recoveredIds: string[] = []

  for (const op of syncingOps) {
    if (isOperationLeaseActive(op, nowMs, leaseMs)) {
      activeLeaseCount++
      continue
    }

    const recoveryNote = 'Sync interrupted before completion; recovered for retry'
    const nextErrorMessage =
      op.error_message && !op.error_message.includes('Sync interrupted')
        ? `${op.error_message} | ${recoveryNote}`
        : recoveryNote

    await updateQueuedOperation(op.id, {
      status: 'pending',
      retry_count: (op.retry_count || 0) + 1,
      error_message: nextErrorMessage,
      syncing_started_at: null,
      lease_owner: null,
      lease_expires_at: null,
    })
    recoveredIds.push(op.id)
  }

  return {
    recoveredCount: recoveredIds.length,
    activeLeaseCount,
    recoveredIds,
  }
}

// Persistent ID Mapping Functions (temp_id -> server_id in companion IDB)
export async function saveIdMapping(mapping: {
  temp_id: string
  server_id: string
  entity_type: IdMappingEntityType
  source_operation_id?: string | null
}): Promise<{ saved: boolean; record: IdMappingRecord }> {
  if (!isBrowser()) {
    throw new Error('Cannot save ID mapping outside browser')
  }
  if (!mapping.temp_id || !mapping.server_id) {
    throw new Error('Both temp_id and server_id are required for ID mapping')
  }

  const db = await openIdMappingsDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.ID_MAPPINGS, 'readwrite')
    const store = tx.objectStore(STORES.ID_MAPPINGS)
    const getReq = store.get(mapping.temp_id)

    let outcome: { saved: boolean; record: IdMappingRecord } | null = null
    let conflictErr: Error | null = null
    let settled = false

    const fail = (err: DOMException | Error | null) => {
      if (settled) return
      settled = true
      safeCloseDB(db)
      reject(err || new Error('ID mapping transaction aborted'))
    }

    getReq.onsuccess = () => {
      const existing = getReq.result as IdMappingRecord | undefined
      if (existing) {
        if (
          existing.server_id === mapping.server_id &&
          existing.entity_type === mapping.entity_type
        ) {
          outcome = { saved: false, record: existing }
          return
        }
        conflictErr = new IdMappingConflictError(
          mapping.temp_id,
          existing.server_id,
          mapping.server_id
        )
        return
      }

      const nowIso = new Date().toISOString()
      const record: IdMappingRecord = {
        temp_id: mapping.temp_id,
        server_id: mapping.server_id,
        entity_type: mapping.entity_type,
        source_operation_id: mapping.source_operation_id ?? null,
        created_at: nowIso,
        updated_at: nowIso,
      }
      const putReq = store.put(record)
      putReq.onerror = () => fail(putReq.error)
      outcome = { saved: true, record }
    }
    getReq.onerror = () => fail(getReq.error)

    tx.oncomplete = () => {
      if (settled) return
      settled = true
      safeCloseDB(db)
      if (conflictErr) {
        reject(conflictErr)
        return
      }
      if (!outcome) {
        reject(new Error('Failed to persist ID mapping'))
        return
      }
      resolve(outcome)
    }
    tx.onerror = () => fail(tx.error)
    tx.onabort = () => fail(tx.error)
  })
}

export async function getIdMapping(tempId: string): Promise<IdMappingRecord | null> {
  if (!isBrowser() || !tempId) return null
  return withStoreFromOpener(openIdMappingsDB, STORES.ID_MAPPINGS, 'readonly', (store) => {
    return new Promise<IdMappingRecord | null>((resolve, reject) => {
      const req = store.get(tempId)
      req.onsuccess = () => resolve((req.result as IdMappingRecord) || null)
      req.onerror = () => reject(req.error)
    })
  })
}

export async function resolveMappedId(id: string): Promise<string> {
  if (!id || !isBrowser()) return id
  const mapping = await getIdMapping(id)
  return mapping ? mapping.server_id : id
}

export async function getAllIdMappings(): Promise<IdMappingRecord[]> {
  return readAllFromStore<IdMappingRecord>(STORES.ID_MAPPINGS, openIdMappingsDB)
}

function collectReferencedStrings(value: unknown, target: globalThis.Set<string>): void {
  if (typeof value === 'string') {
    target.add(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectReferencedStrings(item, target)
    }
    return
  }
  if (value && typeof value === 'object') {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      collectReferencedStrings(entry, target)
    }
  }
}

/**
 * Deletes persistent ID mappings ONLY when:
 * 1) No non-synced ('pending' | 'syncing' | 'failed') operation in sync_queue references temp_id, AND
 * 2) If source_operation_id is recorded in sync_queue, that operation is already 'synced'.
 */
export async function cleanupCompletedIdMappings(): Promise<number> {
  if (!isBrowser()) return 0

  const [ops, mappings] = await Promise.all([getQueuedOperations(), getAllIdMappings()])
  if (mappings.length === 0) return 0

  const activeOps = ops.filter((op) => op.status !== 'synced')
  const referencedIds = new globalThis.Set<string>()
  for (const op of activeOps) {
    collectReferencedStrings(op.payload, referencedIds)
    collectReferencedStrings(op.dependencies, referencedIds)
  }

  const opsById = new Map(ops.map((op) => [op.id, op]))
  const removableTempIds: string[] = []

  for (const mapping of mappings) {
    if (referencedIds.has(mapping.temp_id)) continue
    if (mapping.source_operation_id) {
      const sourceOp = opsById.get(mapping.source_operation_id)
      if (sourceOp && sourceOp.status !== 'synced') continue
    }
    removableTempIds.push(mapping.temp_id)
  }

  if (removableTempIds.length === 0) return 0

  const db = await openIdMappingsDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.ID_MAPPINGS, 'readwrite')
    const store = tx.objectStore(STORES.ID_MAPPINGS)
    for (const tempId of removableTempIds) {
      store.delete(tempId)
    }
    tx.oncomplete = () => {
      safeCloseDB(db)
      resolve(removableTempIds.length)
    }
    tx.onerror = () => {
      safeCloseDB(db)
      reject(tx.error)
    }
    tx.onabort = () => {
      safeCloseDB(db)
      reject(tx.error || new Error('Cleanup ID mappings transaction aborted'))
    }
  })
}
