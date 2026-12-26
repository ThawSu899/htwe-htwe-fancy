import { describe, it, expect, beforeEach, vi } from 'vitest'

// ---------------------------------------------------------------------------
// Realistic Stateful IndexedDB Mock (Supports v1 -> v2 Schema Upgrade & Reload)
// ---------------------------------------------------------------------------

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
    this.indexNames = { contains: (n: string) => self.indexes.has(n) }
  }

  createIndex(name: string, keyPath: string, options: { unique?: boolean } = {}) {
    const idx = new MockIDBIndex(name, keyPath, options)
    this.indexes.set(name, idx)
    return idx
  }

  put(value: any, onRequestTrack?: (done: () => void) => void) {
    const key = value[this.keyPath]
    const done = onRequestTrack ? (() => { let c = false; return () => { if (!c) { c = true; doneRef() } } })() : undefined
    let doneRef = () => {}
    if (onRequestTrack) onRequestTrack(() => doneRef())
    for (const [, idx] of Array.from(this.indexes.entries())) {
      if (idx.unique) {
        const val = value[idx.keyPath]
        if (val !== undefined && val !== null) {
          for (const [k, existing] of Array.from(this.records.entries())) {
            if (k !== key && existing[idx.keyPath] === val) {
              const req: any = {
                error: new Error(`ConstraintError: Unique index '${idx.name}' violation for '${val}'`),
              }
              setTimeout(() => {
                if (req.onerror) req.onerror()
                if (done) done()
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
      if (done) done()
    }, 0)
    return req
  }

  get(key: any, onRequestTrack?: (done: () => void) => void) {
    let finish = () => {}
    if (onRequestTrack) onRequestTrack(() => finish())
    const record = this.records.get(key)
    const req: any = { result: record ? JSON.parse(JSON.stringify(record)) : undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      finish()
    }, 0)
    return req
  }

  getAll(onRequestTrack?: (done: () => void) => void) {
    let finish = () => {}
    if (onRequestTrack) onRequestTrack(() => finish())
    const all = Array.from(this.records.values()).map((v) => JSON.parse(JSON.stringify(v)))
    const req: any = { result: all }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      finish()
    }, 0)
    return req
  }

  delete(key: any, onRequestTrack?: (done: () => void) => void) {
    let finish = () => {}
    if (onRequestTrack) onRequestTrack(() => finish())
    this.records.delete(key)
    const req: any = { result: undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      finish()
    }, 0)
    return req
  }

  clear(onRequestTrack?: (done: () => void) => void) {
    let finish = () => {}
    if (onRequestTrack) onRequestTrack(() => finish())
    this.records.clear()
    const req: any = { result: undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      finish()
    }, 0)
    return req
  }
}

class MockIDBDatabase {
  name: string
  version: number
  stores: Map<string, MockIDBObjectStore> = new Map()
  objectStoreNames: { contains: (name: string) => boolean }
  onversionchange: ((ev?: any) => void) | null = null
  closeCount = 0

  constructor(name: string, version: number) {
    this.name = name
    this.version = version
    const self = this
    this.objectStoreNames = { contains: (n: string) => self.stores.has(n) }
  }

  close() {
    this.closeCount++
  }

  createObjectStore(name: string, options: { keyPath: string }) {
    const store = new MockIDBObjectStore(name, options)
    this.stores.set(name, store)
    return store
  }

  transaction(storeNames: string | string[], _mode: 'readonly' | 'readwrite') {
    const storeName = Array.isArray(storeNames) ? storeNames[0] : storeNames
    const store = this.stores.get(storeName)
    if (!store) throw new Error(`Object store '${storeName}' not found`)

    let pending = 0
    let scheduled = false
    let completed = false

    const maybeComplete = () => {
      if (completed || pending > 0 || scheduled) return
      scheduled = true
      setTimeout(() => {
        scheduled = false
        if (completed || pending > 0) return
        completed = true
        if (tx.oncomplete) tx.oncomplete()
      }, 0)
    }

    const wrapStore = (target: MockIDBObjectStore) => {
      const track = () => {
        pending++
        let decremented = false
        return () => {
          if (decremented) return
          decremented = true
          pending--
          maybeComplete()
        }
      }
      return {
        name: target.name,
        keyPath: target.keyPath,
        indexNames: target.indexNames,
        put: (value: any) => {
          const done = track()
          const req = target.put(value)
          const origOk = req.onsuccess
          const origErr = req.onerror
          req.onsuccess = (ev?: any) => {
            if (origOk) origOk(ev)
          }
          req.onerror = (ev?: any) => {
            if (origErr) origErr(ev)
          }
          setTimeout(done, 0)
          return req
        },
        get: (key: any) => {
          const done = track()
          const req = target.get(key)
          setTimeout(done, 0)
          return req
        },
        getAll: () => {
          const done = track()
          const req = target.getAll()
          setTimeout(done, 0)
          return req
        },
        delete: (key: any) => {
          const done = track()
          const req = target.delete(key)
          setTimeout(done, 0)
          return req
        },
        clear: () => {
          const done = track()
          const req = target.clear()
          setTimeout(done, 0)
          return req
        },
      }
    }

    const tx: any = {
      objectStore: (n: string) => wrapStore(this.stores.get(n) || store),
      oncomplete: null,
      onerror: null,
      onabort: null,
    }

    maybeComplete()
    return tx
  }
}

// ---------------------------------------------------------------------------
// Simulated Supabase Client Stub (Tracks calls & simulates responses/errors)
// ---------------------------------------------------------------------------

interface SupabaseInsertCall {
  table: string
  rows: any[]
}

const supabaseState = {
  configured: true,
  failNextOnTable: null as string | null,
  inserts: [] as SupabaseInsertCall[],
  updates: [] as { table: string; updates: any; eq: Record<string, any> }[],
  existingCustomerByPhone: new Map<string, string>(),
  existingRentals: [] as any[],
  nextServerIdSeq: 1,
}

function resetSupabaseState() {
  supabaseState.configured = true
  supabaseState.failNextOnTable = null
  supabaseState.inserts = []
  supabaseState.updates = []
  supabaseState.existingCustomerByPhone.clear()
  supabaseState.existingRentals = []
  supabaseState.nextServerIdSeq = 1
}

function makeSupabaseMock() {
  return {
    isSupabaseConfigured: () => supabaseState.configured,
    supabase: {
      from: (table: string) => {
        const filters: Record<string, any> = {}
        const queryBuilder: any = {
          select: () => queryBuilder,
          eq: (col: string, val: any) => {
            filters[col] = val
            return queryBuilder
          },
          in: () => queryBuilder,
          neq: () => queryBuilder,
          is: () => queryBuilder,
          order: async () => ({ data: [], error: null }),
          maybeSingle: async () => {
            if (supabaseState.failNextOnTable === table) {
              supabaseState.failNextOnTable = null
              return { data: null, error: new Error(`Simulated network error on ${table}`) }
            }
            if (table === 'customers' && filters.phone) {
              const id = supabaseState.existingCustomerByPhone.get(filters.phone)
              return { data: id ? { id } : null, error: null }
            }
            return { data: null, error: null }
          },
          insert: (rows: any[]) => {
            const insertBuilder: any = {
              select: () => insertBuilder,
              single: async () => {
                if (supabaseState.failNextOnTable === table) {
                  supabaseState.failNextOnTable = null
                  return { data: null, error: new Error(`Simulated insert failure on ${table}`) }
                }
                const serverId = `srv-${table}-${supabaseState.nextServerIdSeq++}`
                supabaseState.inserts.push({ table, rows })
                return { data: { id: serverId }, error: null }
              },
              then: (resolve: any) => {
                if (supabaseState.failNextOnTable === table) {
                  supabaseState.failNextOnTable = null
                  return resolve({ data: null, error: new Error(`Simulated insert failure on ${table}`) })
                }
                if (
                  table === 'payments' &&
                  rows[0]?.rental_id &&
                  !String(rows[0].rental_id).startsWith('srv-') &&
                  !String(rows[0].rental_id).startsWith('rental-')
                ) {
                  return resolve({
                    data: null,
                    error: new Error(`Foreign key violation: unknown rental_id ${rows[0].rental_id}`),
                  })
                }
                supabaseState.inserts.push({ table, rows })
                return resolve({ data: rows, error: null })
              },
            }
            return insertBuilder
          },
          update: (updates: any) => {
            const eqFilters: Record<string, any> = {}
            const updateBuilder: any = {
              eq: (col: string, val: any) => {
                eqFilters[col] = val
                return updateBuilder
              },
              then: (resolve: any) => {
                if (supabaseState.failNextOnTable === table) {
                  supabaseState.failNextOnTable = null
                  return resolve({ error: new Error(`Simulated update failure on ${table}`) })
                }
                supabaseState.updates.push({ table, updates, eq: eqFilters })
                return resolve({ error: null })
              },
            }
            return updateBuilder
          },
        }
        return queryBuilder
      },
    },
  }
}

vi.mock('@/lib/supabase/client', () => makeSupabaseMock())

let sharedPersistedDBs: Map<string, MockIDBDatabase>
let localStorageBacking: Map<string, string>
let broadcastMessages: any[]

function installBrowserGlobals(options?: {
  withWebLocks?: boolean
  online?: boolean
  lockHeldByOther?: boolean
}) {
  localStorageBacking = new Map<string, string>()
  broadcastMessages = []

  const fakeIndexedDB = {
    open: (name: string, version: number) => {
      let target = sharedPersistedDBs.get(name)
      const prevVersion = target ? target.version : 0
      if (!target) {
        target = new MockIDBDatabase(name, 0)
        sharedPersistedDBs.set(name, target)
      }
      const req: any = {
        result: target,
        error: null,
        onupgradeneeded: null,
        onblocked: null,
        onsuccess: null,
        onerror: null,
      }
      setTimeout(() => {
        if (version > prevVersion) {
          target!.version = version
          if (req.onupgradeneeded) req.onupgradeneeded({ oldVersion: prevVersion, newVersion: version })
        }
        if (req.onsuccess) req.onsuccess()
      }, 0)
      return req
    },
  }

  class MockBroadcastChannel {
    name: string
    onmessage: ((ev: any) => void) | null = null
    constructor(name: string) {
      this.name = name
    }
    postMessage(data: any) {
      broadcastMessages.push({ channel: this.name, data })
    }
    close() {}
  }

  const navObj: any = { onLine: options?.online ?? true }
  if (options?.withWebLocks) {
    let locked = !!options.lockHeldByOther
    navObj.locks = {
      request: async (_name: string, opts: any, cb: (lock: any) => Promise<any>) => {
        if (opts?.ifAvailable && locked) {
          return cb(null)
        }
        locked = true
        try {
          return await cb({ name: _name, mode: opts?.mode || 'exclusive' })
        } finally {
          locked = !!options.lockHeldByOther
        }
      },
    }
  }

  vi.stubGlobal('navigator', navObj)
  vi.stubGlobal('BroadcastChannel', MockBroadcastChannel)
  vi.stubGlobal('window', {
    indexedDB: fakeIndexedDB,
    dispatchEvent: vi.fn(),
    localStorage: {
      getItem: (k: string) => localStorageBacking.get(k) ?? null,
      setItem: (k: string, v: string) => {
        localStorageBacking.set(k, v)
      },
      removeItem: (k: string) => {
        localStorageBacking.delete(k)
      },
    },
  })
}

describe('Phase C.5.1 - Critical Offline Sync Reliability Remediation', () => {
  beforeEach(() => {
    vi.resetModules()
    resetSupabaseState()
    sharedPersistedDBs = new Map()
    installBrowserGlobals({ withWebLocks: true, online: true })
  })

  // -------------------------------------------------------------------------
  // Phase 2: P0 Interrupted Sync Recovery
  // -------------------------------------------------------------------------
  describe('Phase 2 - Interrupted Sync Recovery', () => {
    it('recovers stranded syncing operation after browser reload without deleting or changing idempotency_key', async () => {
      const dbMod = await import('@/lib/offline/db')
      const op = await dbMod.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Reload Interrupted', phone: '0911111111' },
      })

      // Simulate legacy stranded or browser-reloaded operation stuck in syncing with no active lease
      await dbMod.updateQueuedOperation(op.id, {
        status: 'syncing',
        syncing_started_at: new Date(Date.now() - 60_000).toISOString(),
        lease_owner: 'tab-dead-1',
        lease_expires_at: new Date(Date.now() - 30_000).toISOString(),
      })

      // Simulate browser reload (reset in-memory modules while keeping IndexedDB persisted)
      vi.resetModules()
      const syncModReloaded = await import('@/lib/offline/sync')
      const dbModReloaded = await import('@/lib/offline/db')

      const syncRes = await syncModReloaded.processSyncQueue()
      expect(syncRes.recoveredCount).toBe(1)
      expect(syncRes.successCount).toBe(1)

      const ops = await dbModReloaded.getQueuedOperations()
      expect(ops.length).toBe(1)
      expect(ops[0].status).toBe('synced')
      expect(ops[0].idempotency_key).toBe(op.idempotency_key)
      expect(ops[0].retry_count).toBe(1)
    })

    it('recovers expired lease, preserves active lease owned by live tab', async () => {
      const dbMod = await import('@/lib/offline/db')
      const nowMs = Date.now()

      const expiredOp = await dbMod.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Expired Lease' },
        status: 'syncing',
        syncing_started_at: new Date(nowMs - 40_000).toISOString(),
        lease_owner: 'tab-crashed',
        lease_expires_at: new Date(nowMs - 5_000).toISOString(),
      })

      const activeOp = await dbMod.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Active Lease' },
        status: 'syncing',
        syncing_started_at: new Date(nowMs - 2_000).toISOString(),
        lease_owner: 'tab-live-other',
        lease_expires_at: new Date(nowMs + 25_000).toISOString(),
      })

      const recovery = await dbMod.recoverStaleSyncingOperations({ nowMs })
      expect(recovery.recoveredCount).toBe(1)
      expect(recovery.activeLeaseCount).toBe(1)
      expect(recovery.recoveredIds).toEqual([expiredOp.id])

      const ops = await dbMod.getQueuedOperations()
      const afterExpired = ops.find((o) => o.id === expiredOp.id)!
      const afterActive = ops.find((o) => o.id === activeOp.id)!

      expect(afterExpired.status).toBe('pending')
      expect(afterExpired.idempotency_key).toBe(expiredOp.idempotency_key)
      expect(afterExpired.error_message).toContain('Sync interrupted')
      expect(afterExpired.retry_count).toBe(1)

      expect(afterActive.status).toBe('syncing')
      expect(afterActive.lease_owner).toBe('tab-live-other')
    })

    it('handles repeated recovery attempts safely and transitions to synced when server recovers', async () => {
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')

      const op = await dbMod.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Repeated Interruption', phone: '0922222222' },
      })
      const originalKey = op.idempotency_key

      // First interruption
      await dbMod.updateQueuedOperation(op.id, {
        status: 'syncing',
        lease_expires_at: new Date(Date.now() - 10_000).toISOString(),
      })
      const rec1 = await dbMod.recoverStaleSyncingOperations()
      expect(rec1.recoveredCount).toBe(1)

      // Second interruption
      await dbMod.updateQueuedOperation(op.id, {
        status: 'syncing',
        lease_expires_at: new Date(Date.now() - 10_000).toISOString(),
      })
      const rec2 = await dbMod.recoverStaleSyncingOperations()
      expect(rec2.recoveredCount).toBe(1)

      // Now simulate failed sync followed by successful retry
      supabaseState.failNextOnTable = 'customers'
      const failRes = await syncMod.processSyncQueue()
      expect(failRes.failedCount).toBe(1)

      const retryRes = await syncMod.processSyncQueue()
      expect(retryRes.successCount).toBe(1)

      const [finalOp] = await dbMod.getQueuedOperations()
      expect(finalOp.status).toBe('synced')
      expect(finalOp.idempotency_key).toBe(originalKey)
      expect(finalOp.retry_count).toBe(3) // 2 recoveries + 1 network failure
    })
  })

  // -------------------------------------------------------------------------
  // Phase 3: P0 Persistent ID Mapping
  // -------------------------------------------------------------------------
  describe('Phase 3 - Persistent ID Mapping & v1->v2 Compatibility', () => {
    it('persists Customer -> Rental -> Payment mappings across browser reload and cleans up only after dependents complete', async () => {
      vi.stubGlobal('navigator', { ...navigator, onLine: false })
      const customersDal = (await import('@/lib/dal/customers')).customersDal
      const rentalsDal = (await import('@/lib/dal/rentals')).rentalsDal

      // Create offline customer + rental + standalone payment
      const tempCust = await customersDal.createCustomer({
        name: 'ဒေါ်စမ်းသပ် (Map)',
        phone: '09333444555',
        flagged: false,
      })

      const tempRental = await rentalsDal.createRental({
        customer_id: tempCust.id,
        pickup_date: '2026-12-01',
        return_date: '2026-12-03',
        rental_fee: 50000,
        advance_paid: 20000,
        items: [{ item_id: 'item-1', pieces_out: 1 }],
      })

      await rentalsDal.recordPayment(tempRental.id, 'balance', 30000)

      // Come online and fail CREATE_RENTAL on purpose so ONLY CREATE_CUSTOMER succeeds first
      vi.stubGlobal('navigator', { ...navigator, onLine: true, locks: (navigator as any).locks })
      supabaseState.failNextOnTable = 'rentals'

      const syncMod1 = await import('@/lib/offline/sync')
      const res1 = await syncMod1.processSyncQueue()
      expect(res1.successCount).toBe(1) // CREATE_CUSTOMER synced
      expect(res1.failedCount).toBe(2) // CREATE_RENTAL failed, CREATE_PAYMENT failed (FK / simulated)

      // Customer mapping MUST still exist in IndexedDB because dependent CREATE_RENTAL is still failed/pending!
      const dbMod1 = await import('@/lib/offline/db')
      const custMappingBeforeReload = await dbMod1.getIdMapping(tempCust.id)
      expect(custMappingBeforeReload).not.toBeNull()
      expect(custMappingBeforeReload!.server_id).toBe('srv-customers-1')

      // Simulate full page reload (clear all module state, keep sharedPersistedDB)
      vi.resetModules()
      const syncMod2 = await import('@/lib/offline/sync')
      const dbMod2 = await import('@/lib/offline/db')

      // Retry sync after reload
      const res2 = await syncMod2.processSyncQueue()
      expect(res2.successCount).toBe(2)
      expect(res2.failedCount).toBe(0)

      // Verify CREATE_RENTAL used the persisted server customer ID ('srv-customers-1'), NOT tempCust.id
      const rentalInsert = supabaseState.inserts.find((i) => i.table === 'rentals')!
      expect(rentalInsert.rows[0].customer_id).toBe('srv-customers-1')

      // Verify CREATE_PAYMENT used the server rental ID ('srv-rentals-2'), NOT tempRental.id
      const balanceInsert = supabaseState.inserts.find(
        (i) => i.table === 'payments' && i.rows[0].type === 'balance'
      )!
      expect(balanceInsert.rows[0].rental_id).toBe('srv-rentals-2')

      // Since all dependents are now 'synced', cleanupCompletedIdMappings should have pruned both mappings
      const remainingMappings = await dbMod2.getAllIdMappings()
      expect(remainingMappings.length).toBe(0)
    })

    it('supports multiple dependent operations referencing same parent and prevents conflicting overwrites', async () => {
      const dbMod = await import('@/lib/offline/db')

      await dbMod.saveIdMapping({
        temp_id: 'temp-cust-1',
        server_id: 'srv-cust-100',
        entity_type: 'customer',
      })

      // Identical duplicate mapping is idempotent
      const dupSame = await dbMod.saveIdMapping({
        temp_id: 'temp-cust-1',
        server_id: 'srv-cust-100',
        entity_type: 'customer',
      })
      expect(dupSame.saved).toBe(false)
      expect(dupSame.record.server_id).toBe('srv-cust-100')

      // Conflicting overwrite attempt MUST throw IdMappingConflictError and preserve original mapping
      await expect(
        dbMod.saveIdMapping({
          temp_id: 'temp-cust-1',
          server_id: 'srv-cust-OTHER',
          entity_type: 'customer',
        })
      ).rejects.toThrow(/Refusing to overwrite ID mapping/)

      expect(await dbMod.resolveMappedId('temp-cust-1')).toBe('srv-cust-100')

      // Multiple dependent operations referencing temp-cust-1
      const op1 = await dbMod.enqueueOperation({
        type: 'CREATE_RENTAL',
        payload: { customer_id: 'temp-cust-1', pickup_date: '2026-12-01', return_date: '2026-12-02', rental_fee: 10000, advance_paid: 0, items: [] },
      })
      const op2 = await dbMod.enqueueOperation({
        type: 'UPDATE_CUSTOMER',
        payload: { id: 'temp-cust-1', notes: 'Updated note' },
      })

      await dbMod.updateQueuedOperation(op1.id, { status: 'synced' })
      // op2 is still pending -> mapping MUST NOT be deleted
      expect(await dbMod.cleanupCompletedIdMappings()).toBe(0)
      expect(await dbMod.resolveMappedId('temp-cust-1')).toBe('srv-cust-100')

      await dbMod.updateQueuedOperation(op2.id, { status: 'synced' })
      expect(await dbMod.cleanupCompletedIdMappings()).toBe(1)
      expect(await dbMod.getAllIdMappings()).toEqual([])
    })

    it('preserves existing v1 IndexedDB records without version-upgrade blocking across open tabs', async () => {
      // Pre-seed an existing v1 htwe_htwe_offline_db database
      const v1Db = new MockIDBDatabase('htwe_htwe_offline_db', 1)
      v1Db.createObjectStore('inventory', { keyPath: 'id' })
      v1Db.createObjectStore('customers', { keyPath: 'id' }).put({ id: 'old-cust-1', name: 'Legacy Customer', phone: '09000', flagged: false })
      v1Db.createObjectStore('rentals', { keyPath: 'id' })
      v1Db.createObjectStore('sets', { keyPath: 'id' })
      const queueStore = v1Db.createObjectStore('sync_queue', { keyPath: 'id' })
      queueStore.createIndex('status', 'status', { unique: false })
      queueStore.createIndex('created_at', 'created_at', { unique: false })
      queueStore.createIndex('idempotency_key', 'idempotency_key', { unique: true })
      queueStore.put({
        id: 'legacy-op-1',
        idempotency_key: 'legacy-key-1',
        type: 'RETURN_RENTAL',
        payload: { rental_id: 'r1', actual_return_date: '2026-11-30', items: [], remaining_balance: 15000 },
        created_at: '2026-11-30T10:00:00.000Z',
        status: 'pending',
        retry_count: 0,
      })
      v1Db.createObjectStore('conflicts', { keyPath: 'id' })
      sharedPersistedDBs.set('htwe_htwe_offline_db', v1Db)

      const dbMod = await import('@/lib/offline/db')
      const opened = await dbMod.openOfflineDB()
      expect(opened.version).toBe(1)

      const mapDb = await dbMod.openIdMappingsDB()
      expect(mapDb.objectStoreNames.contains('id_mappings')).toBe(true)

      const customers = await dbMod.getCachedCustomers()
      expect(customers.map((c) => c.id)).toEqual(['old-cust-1'])

      const ops = await dbMod.getQueuedOperations()
      expect(ops.map((o) => o.id)).toEqual(['legacy-op-1'])
      expect(ops[0].payload.remaining_balance).toBe(15000)
    })
  })

  // -------------------------------------------------------------------------
  // Phase C.5.1.1: IndexedDB Connection Lifecycle (onversionchange, onblocked, VersionError)
  // -------------------------------------------------------------------------
  describe('Phase C.5.1.1 - IndexedDB Lifecycle & Recovery', () => {
    it('closes stale database handles when onversionchange fires on both offline and mapping DBs', async () => {
      const dbMod = await import('@/lib/offline/db')

      const offlineDb = (await dbMod.openOfflineDB()) as unknown as MockIDBDatabase
      const mappingDb = (await dbMod.openIdMappingsDB()) as unknown as MockIDBDatabase

      expect(typeof offlineDb.onversionchange).toBe('function')
      expect(typeof mappingDb.onversionchange).toBe('function')

      const beforeOfflineClose = offlineDb.closeCount
      const beforeMapClose = mappingDb.closeCount

      offlineDb.onversionchange!({ oldVersion: 1, newVersion: 2 })
      mappingDb.onversionchange!({ oldVersion: 1, newVersion: 2 })

      expect(offlineDb.closeCount).toBe(beforeOfflineClose + 1)
      expect(mappingDb.closeCount).toBe(beforeMapClose + 1)
    })

    it('rejects cleanly on onblocked timeout instead of hanging indefinitely and closes late handles', async () => {
      vi.useFakeTimers()
      try {
        const stalledDb = new MockIDBDatabase('htwe_htwe_offline_db', 1)
        const pendingRequests: any[] = []

        vi.stubGlobal('window', {
          indexedDB: {
            open: () => {
              const req: any = {
                result: stalledDb,
                error: null,
                onupgradeneeded: null,
                onblocked: null,
                onsuccess: null,
                onerror: null,
              }
              pendingRequests.push(req)
              setTimeout(() => {
                if (req.onblocked) req.onblocked()
              }, 10)
              return req
            },
          },
          dispatchEvent: vi.fn(),
        })

        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const dbMod = await import('@/lib/offline/db')

        const openPromise = dbMod.openOfflineDB()
        const rejectionCheck = expect(openPromise).rejects.toThrow(
          /IndexedDB open timed out or blocked on "htwe_htwe_offline_db"/
        )

        await vi.advanceTimersByTimeAsync(5000)
        await rejectionCheck
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining('blocked by another connection')
        )

        // If the unblocked request resolves late after timeout, handle must close immediately
        pendingRequests[0].onsuccess()
        expect(stalledDb.closeCount).toBe(1)
        warnSpy.mockRestore()
      } finally {
        vi.useRealTimers()
      }
    })

    it('recovers from VersionError by opening existing higher-version database without version parameter', async () => {
      const existingV2Db = new MockIDBDatabase('htwe_htwe_offline_db', 2)
      const openCalls: Array<number | undefined> = []

      vi.stubGlobal('window', {
        indexedDB: {
          open: (_name: string, version?: number) => {
            openCalls.push(version)
            const req: any = {
              result: existingV2Db,
              error: null,
              onupgradeneeded: null,
              onblocked: null,
              onsuccess: null,
              onerror: null,
            }
            setTimeout(() => {
              if (typeof version === 'number') {
                const versionErr = new Error('The requested version (1) is less than the existing version (2).')
                versionErr.name = 'VersionError'
                req.error = versionErr
                if (req.onerror) req.onerror()
              } else {
                if (req.onsuccess) req.onsuccess()
              }
            }, 0)
            return req
          },
        },
        dispatchEvent: vi.fn(),
      })

      const dbMod = await import('@/lib/offline/db')
      const recoveredDb = await dbMod.openOfflineDB()

      expect(openCalls).toEqual([1, undefined])
      expect(recoveredDb.version).toBe(2)
    })
  })

  // -------------------------------------------------------------------------
  // Phase 4: P0 Return Balance Payment Payload
  // -------------------------------------------------------------------------
  describe('Phase 4 - Return Balance Payment Payload Normalization & Validation', () => {
    it('syncs full remaining balance paid on return as cash payment', async () => {
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')

      await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: {
          rental_id: 'rental-full',
          actual_return_date: '2026-12-03',
          items: [{ rental_item_id: 'ri-1', item_id: 'item-1', pieces_in: 1, condition_in: 'good' }],
          balance_paid: 40000,
          damage_fee: 0,
        },
      })

      const res = await syncMod.processSyncQueue()
      expect(res.successCount).toBe(1)

      const payInserts = supabaseState.inserts.filter((i) => i.table === 'payments')
      expect(payInserts.length).toBe(1)
      expect(payInserts[0].rows[0]).toMatchObject({
        rental_id: 'rental-full',
        type: 'balance',
        amount: 40000,
        payment_method: 'cash',
      })
    })

    it('syncs partial balance and damage fee on return with unique deterministic keys', async () => {
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')

      const op = await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: {
          rental_id: 'rental-partial',
          actual_return_date: '2026-12-03',
          items: [{ rental_item_id: 'ri-2', item_id: 'item-2', pieces_in: 1, condition_in: 'damaged' }],
          balance_paid: 15000,
          damage_fee: 5000,
        },
      })

      const res = await syncMod.processSyncQueue()
      expect(res.successCount).toBe(1)

      const payInserts = supabaseState.inserts.filter((i) => i.table === 'payments')
      expect(payInserts.length).toBe(2)
      expect(payInserts[0].rows[0]).toMatchObject({
        type: 'balance',
        amount: 15000,
        payment_method: 'cash',
        idempotency_key: `${op.idempotency_key}-bal`,
      })
      expect(payInserts[1].rows[0]).toMatchObject({
        type: 'damage_fee',
        amount: 5000,
        payment_method: 'cash',
        idempotency_key: `${op.idempotency_key}-dmg`,
      })
    })

    it('handles explicit zero balance payment without creating empty payment row', async () => {
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')

      await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: {
          rental_id: 'rental-zero',
          actual_return_date: '2026-12-03',
          items: [],
          balance_paid: 0,
          damage_fee: 0,
        },
      })

      const res = await syncMod.processSyncQueue()
      expect(res.successCount).toBe(1)
      expect(supabaseState.inserts.filter((i) => i.table === 'payments').length).toBe(0)
    })

    it('processes legacy queued payload using remaining_balance cleanly', async () => {
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')

      await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: {
          rental_id: 'rental-legacy',
          actual_return_date: '2026-11-28',
          items: [],
          remaining_balance: 25000,
        },
      })

      const res = await syncMod.processSyncQueue()
      expect(res.successCount).toBe(1)

      const payInserts = supabaseState.inserts.filter((i) => i.table === 'payments')
      expect(payInserts.length).toBe(1)
      expect(payInserts[0].rows[0]).toMatchObject({
        rental_id: 'rental-legacy',
        type: 'balance',
        amount: 25000,
        payment_method: 'cash',
      })
    })

    it('rejects invalid or missing payment amounts instead of silently converting to zero', async () => {
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')
      const rentalsDal = (await import('@/lib/dal/rentals')).rentalsDal

      // Missing balance_paid / remaining_balance
      await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: { rental_id: 'r-missing', actual_return_date: '2026-12-03', items: [], damage_fee: 0 },
      })
      // Negative amount
      await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: { rental_id: 'r-neg', actual_return_date: '2026-12-03', items: [], balance_paid: -500, damage_fee: 0 },
      })
      // NaN / non-numeric
      await dbMod.enqueueOperation({
        type: 'RETURN_RENTAL',
        payload: { rental_id: 'r-nan', actual_return_date: '2026-12-03', items: [], balance_paid: 'abc', damage_fee: 0 },
      })

      const res = await syncMod.processSyncQueue()
      expect(res.failedCount).toBe(3)
      expect(res.successCount).toBe(0)

      // DAL validation rejects invalid return amounts upfront
      await expect(
        rentalsDal.completeReturn({
          rental_id: 'r1',
          actual_return_date: '2026-12-03',
          items: [],
          late_fee: 0,
          damage_fee: -10,
          balance_paid: 0,
        })
      ).rejects.toThrow(/Invalid return damage_fee/)
    })
  })

  // -------------------------------------------------------------------------
  // Phase 5: P1 Idempotency Consistency
  // -------------------------------------------------------------------------
  describe('Phase 5 - Canonical Idempotency Key Consistency', () => {
    it('generates one canonical envelope idempotency_key without splitting keys inside payload and preserves across retries', async () => {
      vi.stubGlobal('navigator', { ...navigator, onLine: false })
      const rentalsDal = (await import('@/lib/dal/rentals')).rentalsDal
      const dbMod = await import('@/lib/offline/db')

      const rental = await rentalsDal.createRental({
        customer_id: 'cust-1',
        pickup_date: '2026-12-01',
        return_date: '2026-12-03',
        rental_fee: 30000,
        advance_paid: 10000,
        items: [{ item_id: 'item-1', pieces_out: 1 }],
      })

      const pay = await rentalsDal.recordPayment(rental.id, 'balance', 20000)

      const ops = await dbMod.getQueuedOperations()
      const rentOp = ops.find((o) => o.type === 'CREATE_RENTAL')!
      const payOp = ops.find((o) => o.type === 'CREATE_PAYMENT')!

      // Canonical single key on envelope; no competing payload.idempotency_key
      expect(rentOp.idempotency_key).toBe(rental.idempotency_key)
      expect(rentOp.payload.idempotency_key).toBeUndefined()
      expect(rental.payments![0].idempotency_key).toBe(`${rental.idempotency_key}-adv`)

      expect(payOp.idempotency_key).toBe(pay.idempotency_key)
      expect(payOp.payload.idempotency_key).toBeUndefined()
      expect(rentOp.idempotency_key).not.toBe(payOp.idempotency_key)

      // Preserve across failure + retryFailedOperations
      vi.stubGlobal('navigator', { ...navigator, onLine: true, locks: (navigator as any).locks })
      supabaseState.failNextOnTable = 'rentals'
      const syncMod = await import('@/lib/offline/sync')
      await syncMod.processSyncQueue()
      await dbMod.retryFailedOperations()

      const opsAfterRetry = await dbMod.getQueuedOperations()
      expect(opsAfterRetry.find((o) => o.id === rentOp.id)!.idempotency_key).toBe(
        rental.idempotency_key
      )
    })
  })

  // -------------------------------------------------------------------------
  // Phase 6: P1 Cross-Tab Synchronization Lock & Coordination
  // -------------------------------------------------------------------------
  describe('Phase 6 - Cross-Tab Synchronization Lock & Coordination', () => {
    it('prevents concurrent processing under Web Locks contention and releases lock after failure', async () => {
      const dbMod = await import('@/lib/offline/db')
      await dbMod.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Concurrent Tab Test', phone: '09777' },
      })

      // Case A: Another tab holds the Web Lock -> lockAcquired: false, zero processed
      installBrowserGlobals({ withWebLocks: true, online: true, lockHeldByOther: true })
      vi.resetModules()
      const dbMod2 = await import('@/lib/offline/db')
      // Re-seed op into shared DB via helper
      await dbMod2.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Concurrent Tab Test 2', phone: '09778' },
      })
      const syncModContended = await import('@/lib/offline/sync')
      const contendedRes = await syncModContended.processSyncQueue()
      expect(contendedRes.lockAcquired).toBe(false)
      expect(contendedRes.totalProcessed).toBe(0)

      // Case B: Lock available, fails once, releases lock cleanly, next call acquires lock and succeeds
      installBrowserGlobals({ withWebLocks: true, online: true, lockHeldByOther: false })
      vi.resetModules()
      const syncModFree = await import('@/lib/offline/sync')
      supabaseState.failNextOnTable = 'customers'
      const failRes = await syncModFree.processSyncQueue({ ownerId: 'tab-self' })
      expect(failRes.lockAcquired).toBe(true)
      expect(failRes.failedCount).toBe(1)
      expect(failRes.successCount).toBe(1)

      const nextRes = await syncModFree.processSyncQueue({ ownerId: 'tab-self' })
      expect(nextRes.lockAcquired).toBe(true)
      expect(nextRes.successCount).toBe(1)
    })

    it('coordinates safely in environments without Web Locks using fallback lease and cleans up after failure', async () => {
      installBrowserGlobals({ withWebLocks: false, online: true })
      const dbMod = await import('@/lib/offline/db')
      const syncMod = await import('@/lib/offline/sync')

      await dbMod.enqueueOperation({
        type: 'CREATE_CUSTOMER',
        payload: { name: 'Fallback Lock Customer', phone: '09666' },
      })

      // Simulate active fallback lock held by another tab
      localStorageBacking.set(
        syncMod.FALLBACK_LOCK_STORAGE_KEY,
        JSON.stringify({ owner: 'tab-other-active', expiresAt: Date.now() + 20_000 })
      )

      const blockedRes = await syncMod.processSyncQueue({ ownerId: 'tab-self' })
      expect(blockedRes.lockAcquired).toBe(false)
      expect(blockedRes.totalProcessed).toBe(0)

      // Simulate expired fallback lock (crashed tab) -> current tab acquires lock cleanly
      localStorageBacking.set(
        syncMod.FALLBACK_LOCK_STORAGE_KEY,
        JSON.stringify({ owner: 'tab-other-crashed', expiresAt: Date.now() - 5_000 })
      )

      supabaseState.failNextOnTable = 'customers'
      const failRes = await syncMod.processSyncQueue({ ownerId: 'tab-self' })
      expect(failRes.lockAcquired).toBe(true)
      expect(failRes.failedCount).toBe(1)
      // Fallback lock MUST be released in finally even on failure
      expect(localStorageBacking.has(syncMod.FALLBACK_LOCK_STORAGE_KEY)).toBe(false)

      const okRes = await syncMod.processSyncQueue({ ownerId: 'tab-self' })
      expect(okRes.lockAcquired).toBe(true)
      expect(okRes.successCount).toBe(1)
      expect(broadcastMessages.some((m) => m.channel === dbMod.SYNC_CHANNEL_NAME)).toBe(true)
    })
  })
})
