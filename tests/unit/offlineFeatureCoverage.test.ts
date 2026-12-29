import { describe, it, expect, beforeEach, vi } from 'vitest'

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

  put(value: any, onDone?: () => void) {
    const key = value[this.keyPath]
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
                if (onDone) onDone()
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
      if (onDone) onDone()
    }, 0)
    return req
  }

  get(key: any, onDone?: () => void) {
    const record = this.records.get(key)
    const req: any = { result: record ? JSON.parse(JSON.stringify(record)) : undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      if (onDone) onDone()
    }, 0)
    return req
  }

  getAll(onDone?: () => void) {
    const all = Array.from(this.records.values()).map((v) => JSON.parse(JSON.stringify(v)))
    const req: any = { result: all }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      if (onDone) onDone()
    }, 0)
    return req
  }

  delete(key: any, onDone?: () => void) {
    this.records.delete(key)
    const req: any = { result: undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      if (onDone) onDone()
    }, 0)
    return req
  }

  clear(onDone?: () => void) {
    this.records.clear()
    const req: any = { result: undefined }
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess()
      if (onDone) onDone()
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
        put: (value: any) => target.put(value, track()),
        get: (key: any) => target.get(key, track()),
        getAll: () => target.getAll(track()),
        delete: (key: any) => target.delete(key, track()),
        clear: () => target.clear(track()),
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

const supabaseState = {
  configured: true,
  failNextOnTable: null as string | null,
  inserts: [] as { table: string; rows: any[] }[],
  updates: [] as { table: string; updates: any; eq: Record<string, any> }[],
  deletes: [] as { table: string; eq: Record<string, any> }[],
  rowsById: new Map<string, Record<string, any>>(),
  setMembershipByItemId: new Map<string, string>(),
  nextServerIdSeq: 1,
}

function resetSupabaseState() {
  supabaseState.configured = true
  supabaseState.failNextOnTable = null
  supabaseState.inserts = []
  supabaseState.updates = []
  supabaseState.deletes = []
  supabaseState.rowsById = new Map()
  supabaseState.setMembershipByItemId = new Map()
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
              return { data: null, error: new Error(`Simulated error on ${table}`) }
            }
            if (table === 'set_items' && filters.item_id) {
              const setId = supabaseState.setMembershipByItemId.get(filters.item_id)
              return { data: setId ? { set_id: setId } : null, error: null }
            }
            if (filters.id) {
              const key = `${table}:${filters.id}`
              return { data: supabaseState.rowsById.get(key) || null, error: null }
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
                if (rows[0]) {
                  supabaseState.rowsById.set(`${table}:${serverId}`, { id: serverId, ...rows[0] })
                }
                return { data: { id: serverId }, error: null }
              },
              then: (resolve: any) => {
                if (supabaseState.failNextOnTable === table) {
                  supabaseState.failNextOnTable = null
                  return resolve({ data: null, error: new Error(`Simulated insert failure on ${table}`) })
                }
                supabaseState.inserts.push({ table, rows })
                if (table === 'set_items') {
                  for (const row of rows) {
                    supabaseState.setMembershipByItemId.set(row.item_id, row.set_id)
                  }
                }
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
                if (eqFilters.id) {
                  const key = `${table}:${eqFilters.id}`
                  const prev = supabaseState.rowsById.get(key) || { id: eqFilters.id }
                  supabaseState.rowsById.set(key, { ...prev, ...updates })
                }
                return resolve({ error: null })
              },
            }
            return updateBuilder
          },
          delete: () => {
            const eqFilters: Record<string, any> = {}
            const deleteBuilder: any = {
              eq: (col: string, val: any) => {
                eqFilters[col] = val
                return deleteBuilder
              },
              then: (resolve: any) => {
                if (supabaseState.failNextOnTable === table) {
                  supabaseState.failNextOnTable = null
                  return resolve({ error: new Error(`Simulated delete failure on ${table}`) })
                }
                supabaseState.deletes.push({ table, eq: eqFilters })
                if (table === 'set_items' && eqFilters.item_id) {
                  supabaseState.setMembershipByItemId.delete(eqFilters.item_id)
                }
                return resolve({ error: null })
              },
            }
            return deleteBuilder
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

function installBrowserGlobals(options?: { online?: boolean }) {
  localStorageBacking = new Map()
  const fakeIndexedDB = {
    open: (name: string, version?: number) => {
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
        if (typeof version === 'number' && version > prevVersion) {
          target!.version = version
          if (req.onupgradeneeded) req.onupgradeneeded({ oldVersion: prevVersion, newVersion: version })
        }
        if (req.onsuccess) req.onsuccess()
      }, 0)
      return req
    },
  }

  class MockBroadcastChannel {
    postMessage() {}
    close() {}
  }

  vi.stubGlobal('navigator', { onLine: options?.online ?? false })
  vi.stubGlobal('BroadcastChannel', MockBroadcastChannel)
  vi.stubGlobal('window', {
    indexedDB: fakeIndexedDB,
    dispatchEvent: vi.fn(),
    localStorage: {
      getItem: (k: string) => localStorageBacking.get(k) ?? null,
      setItem: (k: string, v: string) => localStorageBacking.set(k, v),
      removeItem: (k: string) => localStorageBacking.delete(k),
    },
  })
}

describe('Phase C.5.2 - Offline Feature Coverage Expansion (Items, Sets, Rental Pickup)', () => {
  beforeEach(() => {
    vi.resetModules()
    resetSupabaseState()
    sharedPersistedDBs = new Map()
    installBrowserGlobals({ online: false })
  })

  // -------------------------------------------------------------------------
  // 1-4. Items Offline Support + Permanent Damaged Protection
  // -------------------------------------------------------------------------
  describe('Items Offline Support', () => {
    it('supports item creation, update, soft deletion, duplicate guard, reload persistence, and ID mapping sync', async () => {
      const { itemsDal } = await import('@/lib/dal/items')
      const dbMod = await import('@/lib/offline/db')

      // Create item offline -> temp ID + single stable idempotency key + NOT server-confirmed
      const created = await itemsDal.createItem({
        code: 'ts-nk-501',
        name: 'Test Synthetic Necklace 501',
        set_group: 'Synthetic Group',
        pieces_count: 0, // Must coerce to >= 1
        purchase_price: 100000,
        daily_rent_price: 12000,
        late_fee_per_day: 999, // Must force 0
        status: 'available',
        notes: 'Created offline',
      })

      expect(created.id).toBeTruthy()
      expect(created.code).toBe('TS-NK-501')
      expect(created.pieces_count).toBe(1)
      expect(created.late_fee_per_day).toBe(0)

      // Update item offline
      await itemsDal.updateItem(created.id, {
        daily_rent_price: 15000,
        late_fee_per_day: 500,
        notes: 'Updated offline note',
      })

      // Soft delete item offline
      await itemsDal.softDeleteItem(created.id)
      // Duplicate softDeleteItem must NOT create a duplicate queue entry
      await itemsDal.softDeleteItem(created.id)

      const activeItems = await itemsDal.getItems('owner', false)
      expect(activeItems.some((i) => i.id === created.id)).toBe(false)

      const allIncludingDeleted = await itemsDal.getItems('owner', true)
      const deletedCopy = allIncludingDeleted.find((i) => i.id === created.id)
      expect(deletedCopy?.deleted_at).toBeTruthy()
      expect(deletedCopy?.daily_rent_price).toBe(15000)

      // Simulate full page reload -> queue persists in IndexedDB as 'pending'
      vi.resetModules()
      installBrowserGlobals({ online: false })
      const dbAfterReload = await import('@/lib/offline/db')
      const itemsAfterReload = await dbAfterReload.getCachedInventory()
      expect(itemsAfterReload.find((i) => i.id === created.id)?.notes).toBe('Updated offline note')

      const ops = await dbAfterReload.getQueuedOperations()
      expect(ops.map((o) => o.type)).toEqual(['CREATE_ITEM', 'UPDATE_ITEM', 'SOFT_DELETE_ITEM'])
      expect(ops.every((o) => o.status === 'pending')).toBe(true)
      const createOp = ops[0]
      expect(ops[1].dependencies).toContain(createOp.id)
      expect(ops[2].dependencies).toContain(createOp.id)

      // Go online -> sync resolves temp item ID to server ID cleanly
      installBrowserGlobals({ online: true })
      vi.resetModules()
      const syncMod = await import('@/lib/offline/sync')
      const dbSync = await import('@/lib/offline/db')
      const syncRes = await syncMod.processSyncQueue()
      expect(syncRes.successCount).toBe(3)
      expect(syncRes.failedCount).toBe(0)

      const itemInsert = supabaseState.inserts.find((i) => i.table === 'items')
      expect(itemInsert?.rows[0].code).toBe('TS-NK-501')
      expect(itemInsert?.rows[0].late_fee_per_day).toBe(0)

      const itemUpdates = supabaseState.updates.filter((u) => u.table === 'items')
      expect(itemUpdates.length).toBe(2)
      expect(itemUpdates[0].eq.id).toBe('srv-items-1')
      expect(itemUpdates[1].eq.id).toBe('srv-items-1')
      expect(itemUpdates[1].updates.deleted_at).toBeTruthy()
      expect(await dbSync.getAllIdMappings()).toEqual([]) // Cleaned after all deps synced
    })

    it('prevents permanently damaged items from reverting to available offline and during sync', async () => {
      const { itemsDal } = await import('@/lib/dal/items')
      const dbMod = await import('@/lib/offline/db')

      const item = await itemsDal.createItem({
        code: 'TS-DMG-1',
        name: 'Damaged Item Rule Test',
        pieces_count: 1,
        purchase_price: 50000,
        daily_rent_price: 5000,
        late_fee_per_day: 0,
        status: 'damaged',
      })

      await expect(
        itemsDal.updateItem(item.id, { status: 'available' })
      ).rejects.toThrow(/Permanent Damaged Rule/)

      // Verify server-side/sync check also refuses reverting a damaged item back to available
      supabaseState.rowsById.set('items:srv-dmg-99', {
        id: 'srv-dmg-99',
        code: 'TS-DMG-99',
        status: 'damaged',
      })
      await dbMod.enqueueOperation({
        type: 'UPDATE_ITEM',
        payload: { id: 'srv-dmg-99', status: 'available' },
      })

      installBrowserGlobals({ online: true })
      const syncMod = await import('@/lib/offline/sync')
      const syncRes = await syncMod.processSyncQueue()
      expect(syncRes.failedCount).toBe(1)
      expect(syncRes.errors[0]).toMatch(/Permanent Damaged Rule/)
    })
  })

  // -------------------------------------------------------------------------
  // 5-6. Sets Offline Support & Constraints
  // -------------------------------------------------------------------------
  describe('Sets Offline Support & Exclusivity Constraints', () => {
    it('supports offline set creation, updates, pricing calculation, cached reads, and non-destructive set deletion', async () => {
      const { itemsDal } = await import('@/lib/dal/items')
      const { setsDal, calculateSetDailyPrice } = await import('@/lib/dal/sets')
      const dbMod = await import('@/lib/offline/db')

      const itemA = await itemsDal.createItem({
        code: 'TS-SET-A',
        name: 'Set Component A',
        pieces_count: 1,
        purchase_price: 100000,
        daily_rent_price: 10000,
        late_fee_per_day: 0,
        status: 'available',
      })
      const itemB = await itemsDal.createItem({
        code: 'TS-SET-B',
        name: 'Set Component B',
        pieces_count: 2,
        purchase_price: 80000,
        daily_rent_price: 8000,
        late_fee_per_day: 0,
        status: 'available',
      })

      const createdSet = await setsDal.createSet({
        code: 'ts-set-01',
        name: 'Test Bridal Set 01',
        pricing_method: 'fixed',
        fixed_price: 15000,
        item_ids: [itemA.id, itemB.id],
      })

      expect(createdSet.code).toBe('TS-SET-01')
      expect(calculateSetDailyPrice(createdSet)).toBe(15000)

      // Update pricing method offline to sum_of_items
      await setsDal.updateSet(createdSet.id, {
        pricing_method: 'sum_of_items',
      })
      const updatedSet = await setsDal.getSetById(createdSet.id)
      expect(updatedSet?.pricing_method).toBe('sum_of_items')
      expect(calculateSetDailyPrice(updatedSet!)).toBe(18000)

      // Negative fixed_price must be rejected
      await expect(
        setsDal.updateSet(createdSet.id, { fixed_price: -100 })
      ).rejects.toThrow(/Invalid set fixed_price/)

      // Simulate reload -> cached sets remain readable offline
      vi.resetModules()
      installBrowserGlobals({ online: false })
      const { setsDal: setsReloaded } = await import('@/lib/dal/sets')
      const { itemsDal: itemsReloaded } = await import('@/lib/dal/items')
      const readSets = await setsReloaded.getSets()
      expect(readSets.length).toBe(1)
      expect(readSets[0].items?.length).toBe(2)

      // Soft-delete set -> must NOT delete component items!
      await setsReloaded.softDeleteSet(createdSet.id)
      await setsReloaded.softDeleteSet(createdSet.id) // Duplicate guard
      expect((await setsReloaded.getSets(false)).length).toBe(0)
      const activeItemsAfterSetDelete = await itemsReloaded.getItems()
      expect(activeItemsAfterSetDelete.map((i) => i.id)).toEqual(
        expect.arrayContaining([itemA.id, itemB.id])
      )

      const ops = await dbMod.getQueuedOperations()
      expect(ops.map((o) => o.type)).toEqual([
        'CREATE_ITEM',
        'CREATE_ITEM',
        'CREATE_SET',
        'UPDATE_SET',
        'SOFT_DELETE_SET',
      ])
    })

    it('enforces one-set-per-item, rejects damaged items in sets, and blocks duplicate membership ops', async () => {
      const { itemsDal } = await import('@/lib/dal/items')
      const { setsDal } = await import('@/lib/dal/sets')
      const dbMod = await import('@/lib/offline/db')

      const item1 = await itemsDal.createItem({
        code: 'TS-ONE-1',
        name: 'Exclusive Item 1',
        pieces_count: 1,
        purchase_price: 90000,
        daily_rent_price: 9000,
        late_fee_per_day: 0,
        status: 'available',
      })
      const damagedItem = await itemsDal.createItem({
        code: 'TS-ONE-DMG',
        name: 'Damaged Component',
        pieces_count: 1,
        purchase_price: 50000,
        daily_rent_price: 5000,
        late_fee_per_day: 0,
        status: 'damaged',
      })

      const set1 = await setsDal.createSet({
        code: 'TS-EX-1',
        name: 'Exclusive Set 1',
        pricing_method: 'fixed',
        fixed_price: 12000,
        item_ids: [item1.id],
      })
      const set2 = await setsDal.createSet({
        code: 'TS-EX-2',
        name: 'Exclusive Set 2',
        pricing_method: 'fixed',
        fixed_price: 12000,
        item_ids: [],
      })

      // One set per item: adding item1 to set2 must reject
      await expect(setsDal.addItemToSet(set2.id, item1.id)).rejects.toThrow(
        /One-Set-Per-Item Rule/
      )
      // Creating a new set with item1 must reject
      await expect(
        setsDal.createSet({
          code: 'TS-EX-3',
          name: 'Exclusive Set 3',
          item_ids: [item1.id],
        })
      ).rejects.toThrow(/One-Set-Per-Item Rule/)

      // Damaged item cannot be added to a set
      await expect(setsDal.addItemToSet(set2.id, damagedItem.id)).rejects.toThrow(
        /Set Builder Rejected/
      )

      // Duplicate add/remove on same set must not enqueue duplicate operations
      const countBefore = (await dbMod.getQueuedOperations()).length
      await setsDal.addItemToSet(set1.id, item1.id)
      await setsDal.removeItemFromSet(set2.id, item1.id)
      const countAfter = (await dbMod.getQueuedOperations()).length
      expect(countAfter).toBe(countBefore)

      // Removing item1 from set1 allows moving it to set2
      await setsDal.removeItemFromSet(set1.id, item1.id)
      await setsDal.addItemToSet(set2.id, item1.id)
      expect((await setsDal.getSetById(set2.id))?.items?.map((i) => i.id)).toEqual([item1.id])
      expect((await itemsDal.getItems()).some((i) => i.id === item1.id)).toBe(true)
    })

    it('enforces whole-set and individual-item booking exclusivity offline', async () => {
      const { itemsDal } = await import('@/lib/dal/items')
      const { setsDal } = await import('@/lib/dal/sets')
      const { rentalsDal } = await import('@/lib/dal/rentals')
      const { checkItemAvailability, parsePostgresDaterange } = await import('@/lib/logic/booking')

      const itemA = await itemsDal.createItem({
        code: 'TS-BK-A',
        name: 'Set Piece A',
        pieces_count: 1,
        purchase_price: 100000,
        daily_rent_price: 10000,
        late_fee_per_day: 0,
        status: 'available',
      })
      const itemB = await itemsDal.createItem({
        code: 'TS-BK-B',
        name: 'Set Piece B',
        pieces_count: 1,
        purchase_price: 100000,
        daily_rent_price: 10000,
        late_fee_per_day: 0,
        status: 'available',
      })
      const setBooked = await setsDal.createSet({
        code: 'TS-SET-BK',
        name: 'Whole Set Exclusive',
        pricing_method: 'fixed',
        fixed_price: 16000,
        item_ids: [itemA.id, itemB.id],
      })

      // Book whole set offline
      const setRental = await rentalsDal.createRental({
        customer_id: 'c1111111-1111-1111-1111-111111111111',
        set_id: setBooked.id,
        pickup_date: '2026-12-10',
        return_date: '2026-12-12',
        rental_fee: 32000,
        advance_paid: 10000,
      })

      expect(setRental.set_id).toBe(setBooked.id)
      expect(setRental.rental_items?.map((ri) => ri.item_id)).toEqual([itemA.id, itemB.id])

      // Component item A must be blocked for overlapping dates (individual-item vs whole-set)
      const bookings = (await rentalsDal.getActiveBookings()).map((b) => ({
        itemId: b.itemId,
        blockedRange: parsePostgresDaterange(b.blockedRange),
        isActive: true,
      }))
      const itemCheck = checkItemAvailability(itemA.id, '2026-12-11', '2026-12-14', bookings, 0, 1)
      expect(itemCheck.isAvailable).toBe(false)

      // Whole set must also be blocked if another component item is booked individually
      const itemSolo = await itemsDal.createItem({
        code: 'TS-SOLO-C',
        name: 'Solo Piece C',
        pieces_count: 1,
        purchase_price: 50000,
        daily_rent_price: 5000,
        late_fee_per_day: 0,
        status: 'available',
      })
      const setOther = await setsDal.createSet({
        code: 'TS-SET-SOLO',
        name: 'Set With Solo C',
        pricing_method: 'sum_of_items',
        fixed_price: 0,
        item_ids: [itemSolo.id],
      })
      await rentalsDal.createRental({
        customer_id: 'c1111111-1111-1111-1111-111111111111',
        pickup_date: '2026-12-20',
        return_date: '2026-12-21',
        rental_fee: 5000,
        advance_paid: 0,
        items: [{ item_id: itemSolo.id, pieces_out: 1 }],
      })

      const setAvailConflict = await rentalsDal.checkSetAvailability(setOther.id, '2026-12-21', '2026-12-23')
      expect(setAvailConflict.isAvailable).toBe(false)
      expect(setAvailConflict.conflictingItemIds).toEqual([itemSolo.id])

      const setAvailFree = await rentalsDal.checkSetAvailability(setOther.id, '2026-12-25', '2026-12-26')
      expect(setAvailFree.isAvailable).toBe(true)
    })
  })

  // -------------------------------------------------------------------------
  // 7-10. Rental Pickup Offline Support & Regression
  // -------------------------------------------------------------------------
  describe('Rental Pickup Offline Support & Regression', () => {
    it('queues rental pickup offline, prevents duplicates, validates transitions, persists after reload, and syncs in order', async () => {
      const { customersDal } = await import('@/lib/dal/customers')
      const { rentalsDal } = await import('@/lib/dal/rentals')
      const dbMod = await import('@/lib/offline/db')

      const cust = await customersDal.createCustomer({
        name: 'Pickup Offline Test Customer',
        phone: '09888777666',
        flagged: false,
      })

      const rental = await rentalsDal.createRental({
        customer_id: cust.id,
        pickup_date: '2026-12-02',
        return_date: '2026-12-04',
        rental_fee: 40000,
        advance_paid: 15000,
        items: [{ item_id: 'i1111111-1111-1111-1111-111111111111', pieces_out: 1 }],
      })

      // Valid transition: booked -> picked_up
      await rentalsDal.updateRentalStatus(rental.id, 'picked_up')
      // Duplicate call must NOT add a duplicate local queue entry
      await rentalsDal.updateRentalStatus(rental.id, 'picked_up')

      // Invalid transition from picked_up -> cancelled must fail
      await expect(
        rentalsDal.updateRentalStatus(rental.id, 'cancelled')
      ).rejects.toThrow(/Invalid rental status transition/)

      // Returned / pending_conflict rentals cannot transition to picked_up
      const cachedRentals = await dbMod.getCachedRentals()
      await dbMod.setCachedRentals([
        ...cachedRentals,
        {
          id: 'rental-returned-fixed',
          customer_id: cust.id,
          pickup_date: '2026-11-20',
          return_date: '2026-11-22',
          rental_fee: 20000,
          advance_paid: 20000,
          deposit_amount: 0,
          status: 'returned',
        },
        {
          id: 'rental-conflict-fixed',
          customer_id: cust.id,
          pickup_date: '2026-11-25',
          return_date: '2026-11-27',
          rental_fee: 20000,
          advance_paid: 0,
          deposit_amount: 0,
          status: 'pending_conflict',
        },
      ])
      await expect(
        rentalsDal.updateRentalStatus('rental-returned-fixed', 'picked_up')
      ).rejects.toThrow(/Invalid rental status transition/)
      await expect(
        rentalsDal.updateRentalStatus('rental-conflict-fixed', 'picked_up')
      ).rejects.toThrow(/Invalid rental status transition/)

      // Simulate reload -> pending pickup op and optimistic rental status persist, NOT marked server-confirmed
      vi.resetModules()
      installBrowserGlobals({ online: false })
      const dbReloaded = await import('@/lib/offline/db')
      const rentalsReloaded = await import('@/lib/dal/rentals')

      const storedRental = await rentalsReloaded.rentalsDal.getRentalById(rental.id)
      expect(storedRental?.status).toBe('picked_up')

      const opsBeforeSync = await dbReloaded.getQueuedOperations()
      expect(opsBeforeSync.map((o) => o.type)).toEqual([
        'CREATE_CUSTOMER',
        'CREATE_RENTAL',
        'UPDATE_RENTAL_STATUS',
      ])
      expect(opsBeforeSync.every((o) => o.status === 'pending')).toBe(true)
      const pickupOp = opsBeforeSync[2]
      expect(pickupOp.dependencies).toEqual([opsBeforeSync[1].id])

      // Regression: follow up with balance payment + return offline using temp rental ID
      await rentalsReloaded.rentalsDal.recordPayment(rental.id, 'balance', 25000)
      await rentalsReloaded.rentalsDal.completeReturn({
        rental_id: rental.id,
        actual_return_date: '2026-12-04',
        items: [{ rental_item_id: 'ri-x', item_id: 'i1111111-1111-1111-1111-111111111111', pieces_in: 1, condition_in: 'good' }],
        late_fee: 0,
        damage_fee: 0,
        balance_paid: 0,
      })

      // Reconnect and sync entire chain in order with temp ID resolution
      installBrowserGlobals({ online: true })
      vi.resetModules()
      const syncMod = await import('@/lib/offline/sync')
      const syncRes = await syncMod.processSyncQueue()
      expect(syncRes.successCount).toBe(5)
      expect(syncRes.failedCount).toBe(0)

      const pickupUpdate = supabaseState.updates.find(
        (u) => u.table === 'rentals' && u.updates.status === 'picked_up'
      )
      expect(pickupUpdate?.eq.id).toBe('srv-rentals-2')
    })

    it('hydrates customer and rental_items.item joins on offline create, getRentals, and getRentalById', async () => {
      const { customersDal } = await import('@/lib/dal/customers')
      const { itemsDal } = await import('@/lib/dal/items')
      const { rentalsDal } = await import('@/lib/dal/rentals')
      const dbMod = await import('@/lib/offline/db')

      const cust = await customersDal.createCustomer({
        name: 'Hydration Customer C52',
        phone: '09999000123',
        flagged: false,
      })
      const item = await itemsDal.createItem({
        code: 'TS-HYD-01',
        name: 'Hydrated Gold Necklace',
        pieces_count: 2,
        purchase_price: 250000,
        daily_rent_price: 18000,
        late_fee_per_day: 0,
        status: 'available',
      })

      const created = await rentalsDal.createRental({
        customer_id: cust.id,
        pickup_date: '2026-12-07',
        return_date: '2026-12-09',
        rental_fee: 36000,
        advance_paid: 10000,
        items: [{ item_id: item.id, pieces_out: 2 }],
      })

      expect(created.customer?.name).toBe('Hydration Customer C52')
      expect(created.customer?.phone).toBe('09999000123')
      expect(created.rental_items?.[0]?.item?.code).toBe('TS-HYD-01')
      expect(created.rental_items?.[0]?.item?.name).toBe('Hydrated Gold Necklace')

      // Simulate legacy unhydrated cached rental missing relational joins + subsequent offline customer edit
      await dbMod.setCachedRentals([
        {
          id: 'legacy-unhydrated-rental',
          customer_id: cust.id,
          pickup_date: '2026-12-07',
          return_date: '2026-12-09',
          rental_fee: 36000,
          advance_paid: 10000,
          deposit_amount: 0,
          status: 'booked',
          rental_items: [
            {
              id: 'ri-leg-1',
              rental_id: 'legacy-unhydrated-rental',
              item_id: item.id,
              pieces_out: 2,
              condition_out: 'good',
              is_active: true,
            },
          ],
        },
      ])
      await customersDal.updateCustomer(cust.id, { name: 'Hydration Customer Edited' })

      const list = await rentalsDal.getRentals()
      expect(list[0].customer?.name).toBe('Hydration Customer Edited')
      expect(list[0].rental_items?.[0]?.item?.code).toBe('TS-HYD-01')

      const byId = await rentalsDal.getRentalById('legacy-unhydrated-rental')
      expect(byId?.customer?.phone).toBe('09999000123')
      expect(byId?.rental_items?.[0]?.item?.name).toBe('Hydrated Gold Necklace')
    })
  })
})
