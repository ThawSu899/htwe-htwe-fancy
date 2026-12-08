import { Item, Customer, Rental, Set, QueuedOperation } from '@/types/database'

const DB_NAME = 'htwe_htwe_offline_db'
const DB_VERSION = 1

export const STORES = {
  INVENTORY: 'inventory',
  CUSTOMERS: 'customers',
  RENTALS: 'rentals',
  SETS: 'sets',
  SYNC_QUEUE: 'sync_queue',
  CONFLICTS: 'conflicts',
} as const

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined'
}

export function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowser()) {
      reject(new Error('IndexedDB is not available in non-browser environment'))
      return
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = (event) => {
      const db = request.result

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
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Generic transaction helpers
async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => Promise<T> | T
): Promise<T> {
  const db = await openOfflineDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    const store = tx.objectStore(storeName)

    let result: any
    try {
      result = callback(store)
    } catch (err) {
      reject(err)
      return
    }

    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(tx.error)
  })
}

// Cache Management Functions
export async function setCachedInventory(items: Item[]): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  const tx = db.transaction(STORES.INVENTORY, 'readwrite')
  const store = tx.objectStore(STORES.INVENTORY)
  store.clear()
  for (const item of items) {
    store.put(item)
  }
}

export async function getCachedInventory(): Promise<Item[]> {
  if (!isBrowser()) return []
  return withStore(STORES.INVENTORY, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.getAll()
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => reject(req.error)
    })
  })
}

export async function setCachedCustomers(customers: Customer[]): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  const tx = db.transaction(STORES.CUSTOMERS, 'readwrite')
  const store = tx.objectStore(STORES.CUSTOMERS)
  store.clear()
  for (const c of customers) {
    store.put(c)
  }
}

export async function getCachedCustomers(): Promise<Customer[]> {
  if (!isBrowser()) return []
  return withStore(STORES.CUSTOMERS, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.getAll()
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => reject(req.error)
    })
  })
}

export async function setCachedRentals(rentals: Rental[]): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  const tx = db.transaction(STORES.RENTALS, 'readwrite')
  const store = tx.objectStore(STORES.RENTALS)
  store.clear()
  for (const r of rentals) {
    store.put(r)
  }
}

export async function getCachedRentals(): Promise<Rental[]> {
  if (!isBrowser()) return []
  return withStore(STORES.RENTALS, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.getAll()
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => reject(req.error)
    })
  })
}

export async function setCachedSets(sets: Set[]): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  const tx = db.transaction(STORES.SETS, 'readwrite')
  const store = tx.objectStore(STORES.SETS)
  store.clear()
  for (const s of sets) {
    store.put(s)
  }
}

export async function getCachedSets(): Promise<Set[]> {
  if (!isBrowser()) return []
  return withStore(STORES.SETS, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
      const req = store.getAll()
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => reject(req.error)
    })
  })
}

// Queue Management Functions
function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function notifyQueueChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('htwe:sync-queue-updated'))
    } catch {
      // Ignore in mock/test environments
    }
  }
}

export async function enqueueOperation(
  op: Omit<QueuedOperation, 'id' | 'created_at' | 'status' | 'retry_count' | 'idempotency_key'> &
    Partial<Pick<QueuedOperation, 'id' | 'created_at' | 'status' | 'retry_count' | 'idempotency_key'>>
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
  }

  const db = await openOfflineDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.SYNC_QUEUE, 'readwrite')
    const store = tx.objectStore(STORES.SYNC_QUEUE)
    const req = store.put(record)
    req.onsuccess = () => {
      notifyQueueChanged()
      resolve(record)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function getQueuedOperations(): Promise<QueuedOperation[]> {
  if (!isBrowser()) return []
  return withStore(STORES.SYNC_QUEUE, 'readonly', (store) => {
    return new Promise((resolve, reject) => {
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
    getReq.onsuccess = () => {
      if (!getReq.result) {
        resolve()
        return
      }
      const updated = { ...getReq.result, ...updates }
      const putReq = store.put(updated)
      putReq.onsuccess = () => {
        notifyQueueChanged()
        resolve()
      }
      putReq.onerror = () => reject(putReq.error)
    }
    getReq.onerror = () => reject(getReq.error)
  })
}

export async function removeQueuedOperation(id: string): Promise<void> {
  if (!isBrowser()) return
  const db = await openOfflineDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.SYNC_QUEUE, 'readwrite')
    const store = tx.objectStore(STORES.SYNC_QUEUE)
    const req = store.delete(id)
    req.onsuccess = () => {
      notifyQueueChanged()
      resolve()
    }
    req.onerror = () => reject(req.error)
  })
}

export async function clearSyncedOperations(): Promise<void> {
  const ops = await getQueuedOperations()
  const syncedIds = ops.filter((op) => op.status === 'synced').map((op) => op.id)
  for (const id of syncedIds) {
    await removeQueuedOperation(id)
  }
}
