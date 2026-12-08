import { describe, it, expect, beforeEach, vi } from 'vitest'

// Create a realistic in-memory mock of IDB for Node.js Vitest environment
class MockIDBIndex {
  name: string
  keyPath: string
  unique: boolean

  constructor(name: string, keyPath: string, options: { unique?: boolean } = {}) {
    this.name = name
    this.keyPath = keyPath
    this.unique = !!options.unique
  }
}

class MockIDBObjectStore {
  name: string
  keyPath: string
  records: Map<any, any> = new Map()
  indexes: Map<string, MockIDBIndex> = new Map()
  indexNames: { contains: (name: string) => boolean }

  constructor(name: string, options: { keyPath: string }) {
    this.name = name
    this.keyPath = options.keyPath
    const self = this
    this.indexNames = {
      contains: (n: string) => self.indexes.has(n),
    }
  }

  createIndex(name: string, keyPath: string, options: { unique?: boolean } = {}) {
    const idx = new MockIDBIndex(name, keyPath, options)
    this.indexes.set(name, idx)
    return idx
  }

  put(value: any) {
    const key = value[this.keyPath]
    // If there is a unique index, check for duplicates
    for (const [, idx] of Array.from(this.indexes.entries())) {
      if (idx.unique) {
        const val = value[idx.keyPath]
        if (val !== undefined && val !== null) {
          for (const [k, existing] of Array.from(this.records.entries())) {
            if (k !== key && existing[idx.keyPath] === val) {
              const req: any = { error: new Error(`ConstraintError: Unique index '${idx.name}' violation for value '${val}'`) }
              setTimeout(() => {
                if (req.onerror) req.onerror()
              }, 0)
              return req
            }
          }
        }
      }
    }

    this.records.set(key, JSON.parse(JSON.stringify(value)))
    const req: any = { result: key }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
    }, 0)
    return req
  }

  get(key: any) {
    const record = this.records.get(key)
    const req: any = { result: record ? JSON.parse(JSON.stringify(record)) : undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
    }, 0)
    return req
  }

  getAll() {
    const all = Array.from(this.records.values()).map((v) => JSON.parse(JSON.stringify(v)))
    const req: any = { result: all }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
    }, 0)
    return req
  }

  delete(key: any) {
    this.records.delete(key)
    const req: any = { result: undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
    }, 0)
    return req
  }

  clear() {
    this.records.clear()
    const req: any = { result: undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
    }, 0)
    return req
  }
}

class MockIDBDatabase {
  name: string
  version: number
  stores: Map<string, MockIDBObjectStore> = new Map()
  objectStoreNames: { contains: (name: string) => boolean }

  constructor(name: string, version: number) {
    this.name = name
    this.version = version
    const self = this
    this.objectStoreNames = {
      contains: (n: string) => self.stores.has(n),
    }
  }

  createObjectStore(name: string, options: { keyPath: string }) {
    const store = new MockIDBObjectStore(name, options)
    this.stores.set(name, store)
    return store
  }

  transaction(storeNames: string | string[], mode: 'readonly' | 'readwrite') {
    const storeName = Array.isArray(storeNames) ? storeNames[0] : storeNames
    const store = this.stores.get(storeName)
    if (!store) throw new Error(`Object store '${storeName}' not found`)

    const tx: any = {
      objectStore: (n: string) => this.stores.get(n) || store,
      oncomplete: null,
      onerror: null,
    }

    setTimeout(() => {
      if (tx.oncomplete) tx.oncomplete()
    }, 5)

    return tx
  }
}

let mockDBInstance: MockIDBDatabase | null = null
let mockDBInstances: Map<string, MockIDBDatabase> = new Map()

function setupMockIndexedDB() {
  mockDBInstances = new Map()
  mockDBInstance = new MockIDBDatabase('htwe_htwe_offline_db', 1)
  mockDBInstances.set('htwe_htwe_offline_db', mockDBInstance)

  const fakeIndexedDB = {
    open: (name: string, version: number) => {
      let target = mockDBInstances.get(name)
      if (!target) {
        target = new MockIDBDatabase(name, version)
        mockDBInstances.set(name, target)
      }
      const req: any = {
        result: target,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      }

      setTimeout(() => {
        if (req.onupgradeneeded) {
          req.onupgradeneeded({} as any)
        }
        if (req.onsuccess) {
          req.onsuccess()
        }
      }, 0)

      return req
    },
  }

  // Assign to globalThis
  ;(globalThis as any).window = {
    indexedDB: fakeIndexedDB,
    dispatchEvent: vi.fn(),
  }
}

describe('Phase C.5 - IndexedDB Persistence & Offline Queue Audit', () => {
  beforeEach(() => {
    setupMockIndexedDB()
  })

  it('verifies IndexedDB initialization, store creation, and sync_queue indexes', async () => {
    const { openOfflineDB, openIdMappingsDB, STORES } = await import('@/lib/offline/db')
    const db = await openOfflineDB()
    const mapDb = await openIdMappingsDB()

    expect(db).toBeDefined()
    expect(mapDb).toBeDefined()
    expect(mockDBInstance?.stores.has(STORES.INVENTORY)).toBe(true)
    expect(mockDBInstance?.stores.has(STORES.CUSTOMERS)).toBe(true)
    expect(mockDBInstance?.stores.has(STORES.RENTALS)).toBe(true)
    expect(mockDBInstance?.stores.has(STORES.SETS)).toBe(true)
    expect(mockDBInstance?.stores.has(STORES.SYNC_QUEUE)).toBe(true)
    expect(mockDBInstance?.stores.has(STORES.CONFLICTS)).toBe(true)
    expect(mockDBInstances.get('htwe_htwe_id_mappings_db')?.stores.has(STORES.ID_MAPPINGS)).toBe(true)

    // Inspect sync_queue indexes
    const queueStore = mockDBInstance?.stores.get(STORES.SYNC_QUEUE)
    expect(queueStore?.indexes.has('status')).toBe(true)
    expect(queueStore?.indexes.get('status')?.unique).toBe(false)

    expect(queueStore?.indexes.has('created_at')).toBe(true)
    expect(queueStore?.indexes.get('created_at')?.unique).toBe(false)

    expect(queueStore?.indexes.has('idempotency_key')).toBe(true)
    expect(queueStore?.indexes.get('idempotency_key')?.unique).toBe(true)
  })

  it('verifies enqueueOperation auto-generates UUIDs, idempotency keys, and initial status', async () => {
    const { enqueueOperation, getQueuedOperations } = await import('@/lib/offline/db')

    const op = await enqueueOperation({
      type: 'CREATE_CUSTOMER',
      payload: { name: 'ဒေါ်စမ်းသပ် (Vitest)', phone: '0911223344' },
    })

    expect(op.id).toBeDefined()
    expect(op.id.length).toBeGreaterThan(10)
    expect(op.idempotency_key).toBeDefined()
    expect(op.status).toBe('pending')
    expect(op.retry_count).toBe(0)
    expect(op.error_message).toBeNull()

    const list = await getQueuedOperations()
    expect(list.length).toBe(1)
    expect(list[0].id).toBe(op.id)
    expect(list[0].payload.name).toBe('ဒေါ်စမ်းသပ် (Vitest)')
  })

  it('enforces idempotency_key uniqueness on sync_queue store', async () => {
    const { enqueueOperation } = await import('@/lib/offline/db')

    const fixedIdempotencyKey = 'fixed-idemp-key-12345'
    await enqueueOperation({
      type: 'CREATE_PAYMENT',
      payload: { amount: 50000 },
      idempotency_key: fixedIdempotencyKey,
    })

    // Attempting to enqueue with duplicate idempotency_key on a different operation
    await expect(
      enqueueOperation({
        type: 'CREATE_PAYMENT',
        payload: { amount: 50000 },
        idempotency_key: fixedIdempotencyKey,
      })
    ).rejects.toThrow(/Unique index 'idempotency_key' violation/)
  })

  it('verifies queued operations ordering by created_at ascending', async () => {
    const { enqueueOperation, getQueuedOperations } = await import('@/lib/offline/db')

    const t1 = new Date(Date.now() - 20000).toISOString()
    const t2 = new Date(Date.now() - 10000).toISOString()
    const t3 = new Date().toISOString()

    // Enqueue out of order
    await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { step: 2 }, created_at: t2 })
    await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { step: 1 }, created_at: t1 })
    await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { step: 3 }, created_at: t3 })

    const list = await getQueuedOperations()
    expect(list.length).toBe(3)
    expect(list[0].payload.step).toBe(1)
    expect(list[1].payload.step).toBe(2)
    expect(list[2].payload.step).toBe(3)
  })

  it('verifies updateQueuedOperation and retry state handling', async () => {
    const { enqueueOperation, updateQueuedOperation, getQueuedOperations } = await import('@/lib/offline/db')

    const op = await enqueueOperation({
      type: 'CREATE_RENTAL',
      payload: { rental_fee: 100000 },
    })

    // Simulate transition to syncing
    await updateQueuedOperation(op.id, { status: 'syncing' })
    let ops = await getQueuedOperations()
    expect(ops[0].status).toBe('syncing')

    // Simulate network failure
    await updateQueuedOperation(op.id, {
      status: 'failed',
      retry_count: 1,
      error_message: 'Connection refused to Supabase port 55421',
    })

    ops = await getQueuedOperations()
    expect(ops[0].status).toBe('failed')
    expect(ops[0].retry_count).toBe(1)
    expect(ops[0].error_message).toContain('Connection refused')
  })

  it('verifies clearSyncedOperations removes only synced operations and preserves pending/failed ones', async () => {
    const { enqueueOperation, updateQueuedOperation, clearSyncedOperations, getQueuedOperations } = await import('@/lib/offline/db')

    const op1 = await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { id: 1 } })
    const op2 = await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { id: 2 } })
    const op3 = await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { id: 3 } })

    await updateQueuedOperation(op1.id, { status: 'synced' })
    await updateQueuedOperation(op2.id, { status: 'failed', error_message: 'Timeout' })
    // op3 remains 'pending'

    await clearSyncedOperations()

    const remaining = await getQueuedOperations()
    expect(remaining.length).toBe(2)
    expect(remaining.map((r) => r.status)).toEqual(['failed', 'pending'])
  })

  it('verifies sync skips execution when offline (navigator.onLine = false)', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    try {
      const { processSyncQueue } = await import('@/lib/offline/sync')
      const { enqueueOperation } = await import('@/lib/offline/db')

      await enqueueOperation({ type: 'CREATE_CUSTOMER', payload: { name: 'စမ်းသပ်' } })

      const res = await processSyncQueue()
      expect(res.totalProcessed).toBe(0)
      expect(res.successCount).toBe(0)
      expect(res.failedCount).toBe(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('audits DAL offline mutation coverage: Customer, Rental, Return, Payment vs Item, Set', async () => {
    // Audit customer creation DAL fallback
    const { customersDal } = await import('@/lib/dal/customers')
    const { rentalsDal } = await import('@/lib/dal/rentals')
    const { getQueuedOperations } = await import('@/lib/offline/db')

    // Force offline
    vi.stubGlobal('navigator', { onLine: false })
    try {
      const cust = await customersDal.createCustomer({
        name: 'ဒေါ်အေးအေး (စမ်းသပ်)',
        phone: '09555444333',
        notes: 'Offline test',
        flagged: false,
      })

      expect(cust.id).toBeDefined()

      const rental = await rentalsDal.createRental({
        customer_id: cust.id,
        pickup_date: '2026-12-01',
        return_date: '2026-12-03',
        rental_fee: 30000,
        advance_paid: 10000,
        items: [{ item_id: 'i1111111-1111-1111-1111-111111111111', pieces_out: 1 }],
      })
      expect(rental.id).toBeDefined()
      expect(rental.idempotency_key).toBeDefined()

      const payment = await rentalsDal.recordPayment(rental.id, 'balance', 20000)
      expect(payment.idempotency_key).toBeDefined()

      await rentalsDal.completeReturn({
        rental_id: rental.id,
        actual_return_date: '2026-12-03',
        items: [{ rental_item_id: 'ri-1', item_id: 'i1111111-1111-1111-1111-111111111111', pieces_in: 1, condition_in: 'good' }],
        late_fee: 0,
        damage_fee: 0,
        balance_paid: 20000,
      })

      const ops = await getQueuedOperations()
      expect(ops.map((o) => o.type)).toEqual([
        'CREATE_CUSTOMER',
        'CREATE_RENTAL',
        'CREATE_PAYMENT',
        'RETURN_RENTAL',
      ])

      // Verify RETURN_RENTAL payload mismatch bug vs sync.ts
      const retOp = ops.find((o) => o.type === 'RETURN_RENTAL')
      expect(retOp?.payload.balance_paid).toBe(20000)
      expect(retOp?.payload.remaining_balance).toBeUndefined()

      // Audit Item DAL: item creation has NO offline queueing fallback
      const { itemsDal } = await import('@/lib/dal/items')
      expect(typeof itemsDal.createItem).toBe('function')
      expect(typeof itemsDal.updateItem).toBe('function')
      expect(typeof itemsDal.softDeleteItem).toBe('function')

      // Audit Set DAL: set creation has NO offline queueing fallback
      const { setsDal } = await import('@/lib/dal/sets')
      expect(typeof setsDal.createSet).toBe('function')
      expect(typeof setsDal.updateSet).toBe('function')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('recovers stranded syncing operations back to pending via recoverStaleSyncingOperations', async () => {
    const {
      enqueueOperation,
      updateQueuedOperation,
      getPendingOperations,
      recoverStaleSyncingOperations,
    } = await import('@/lib/offline/db')

    const op = await enqueueOperation({
      type: 'CREATE_CUSTOMER',
      payload: { name: 'Interrupted Test' },
    })

    // Simulate browser closing mid-sync after status transitioned to syncing (no active lease)
    await updateQueuedOperation(op.id, { status: 'syncing' })

    const recovery = await recoverStaleSyncingOperations()
    expect(recovery.recoveredCount).toBe(1)

    const pending = await getPendingOperations()
    expect(pending.length).toBe(1)
    expect(pending[0].status).toBe('pending')
    expect(pending[0].idempotency_key).toBe(op.idempotency_key)
  })

  it('verifies cross-tab concurrency protections: Web Locks API and BroadcastChannel present', async () => {
    const fs = await import('fs')
    const path = await import('path')

    const syncPath = path.resolve(process.cwd(), 'src/lib/offline/sync.ts')
    const useSyncPath = path.resolve(process.cwd(), 'src/lib/offline/useSync.ts')
    const dbPath = path.resolve(process.cwd(), 'src/lib/offline/db.ts')

    const syncCode = fs.readFileSync(syncPath, 'utf8')
    const useSyncCode = fs.readFileSync(useSyncPath, 'utf8')
    const dbCode = fs.readFileSync(dbPath, 'utf8')

    // Web Locks API implemented in sync engine
    expect(syncCode.includes('navigator')).toBe(true)
    expect(syncCode.includes('locks')).toBe(true)

    // BroadcastChannel implemented in db notifications and useSync listener
    expect(dbCode.includes('window.dispatchEvent')).toBe(true)
    expect(dbCode.includes('BroadcastChannel')).toBe(true)
    expect(useSyncCode.includes('BroadcastChannel')).toBe(true)
  })
})
