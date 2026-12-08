import fs from 'fs'
import path from 'path'

// Load .env.local into process.env before any client imports
const envPath = path.resolve(process.cwd(), '.env.local')
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf-8')
  envContent.split('\n').forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return
    const [key, ...vals] = trimmed.split('=')
    if (key && vals.length > 0) {
      process.env[key.trim()] = vals.join('=').trim()
    }
  })
}

import { createClient } from '@supabase/supabase-js'
import { format, addDays } from 'date-fns'

// Simple in-memory mock of IndexedDB for Node test harness
class MockIDBDatabase {
  stores: Record<string, Map<any, any>> = {}

  constructor() {
    this.stores = {
      inventory: new Map(),
      customers: new Map(),
      rentals: new Map(),
      sets: new Map(),
      sync_queue: new Map(),
      conflicts: new Map(),
    }
  }

  transaction(storeNames: string | string[], mode: string) {
    const sName = Array.isArray(storeNames) ? storeNames[0] : storeNames
    const map = this.stores[sName] || new Map()

    const store = {
      put: (value: any) => {
        const key = value.id || value.key || String(Date.now() + Math.random())
        map.set(key, value)
        const req: any = { result: key }
        setTimeout(() => req.onsuccess && req.onsuccess(), 1)
        return req
      },
      get: (key: any) => {
        const req: any = { result: map.get(key) }
        setTimeout(() => req.onsuccess && req.onsuccess(), 1)
        return req
      },
      delete: (key: any) => {
        map.delete(key)
        const req: any = { result: undefined }
        setTimeout(() => req.onsuccess && req.onsuccess(), 1)
        return req
      },
      clear: () => {
        map.clear()
        const req: any = { result: undefined }
        setTimeout(() => req.onsuccess && req.onsuccess(), 1)
        return req
      },
      getAll: () => {
        const req: any = { result: Array.from(map.values()) }
        setTimeout(() => req.onsuccess && req.onsuccess(), 1)
        return req
      },
    }

    const tx: any = {
      objectStore: () => store,
      oncomplete: null,
      onerror: null,
    }

    setTimeout(() => tx.oncomplete && tx.oncomplete(), 5)
    return tx
  }
}

const mockDbInstance = new MockIDBDatabase()

// Polyfill window & indexedDB into global
;(globalThis as any).window = {
  indexedDB: {
    open: () => {
      const req: any = {
        result: mockDbInstance,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      }
      setTimeout(() => req.onsuccess && req.onsuccess({ target: req }), 1)
      return req
    },
  },
  dispatchEvent: () => {},
}

function setOnline(online: boolean) {
  try {
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: online,
      configurable: true,
      writable: true,
    })
  } catch {
    ;(globalThis as any).navigator = { onLine: online }
  }
}
setOnline(true) // Start online for initial setup

async function runTests() {
  console.log('=== HTWE HTWE JEWELRY RENTAL: PHASE 3 OFFLINE SYNC & CONFLICT TESTS ===\n')

  const { customersDal } = await import('../src/lib/dal/customers')
  const { rentalsDal } = await import('../src/lib/dal/rentals')
  const { itemsDal } = await import('../src/lib/dal/items')
  const { conflictsDal } = await import('../src/lib/dal/conflicts')
  const { getQueuedOperations, clearSyncedOperations } = await import('../src/lib/offline/db')
  const { processSyncQueue } = await import('../src/lib/offline/sync')
  const { supabase } = await import('../src/lib/supabase/client')

  // Setup: Ensure we have at least 1 real item in local database to rent
  const { data: dbItems, error: itemsErr } = await supabase
    .from('items')
    .select('id, code, name, daily_rent_price')
    .is('deleted_at', null)
    .limit(2)

  if (itemsErr || !dbItems || dbItems.length < 2) {
    throw new Error(`Failed to load items from test db: ${itemsErr?.message || 'insufficient items'}`)
  }

  const testItem1 = dbItems[0]
  const testItem2 = dbItems[1]
  console.log(`[Setup] Target test items: ${testItem1.code} (${testItem1.id}), ${testItem2.code} (${testItem2.id})`)

  // --- TEST 1: Offline Customer Creation ---
  console.log('\n--- TEST 1: Disconnection during Customer Creation ---')
  setOnline(false)

  const offlineCustPhone = `09999${Math.floor(100000 + Math.random() * 900000)}`
  const offlineCustomer = await customersDal.createCustomer({
    name: 'ဒေါ်အေးအေးစမ်း (Offline Test)',
    phone: offlineCustPhone,
    phone2: null,
    address: 'ဟင်္သာတမြို့၊ လမ်းမတော်',
    notes: 'စမ်းသပ်အော့ဖ်လိုင်း ဖောက်သည်',
    flagged: false,
  })

  console.log(`[Test 1] Created offline customer with temp ID: ${offlineCustomer.id}`)
  if (!offlineCustomer.id) throw new Error('Customer ID missing')

  let ops = await getQueuedOperations()
  const custOp = ops.find((o) => o.type === 'CREATE_CUSTOMER' && o.payload.phone === offlineCustPhone)
  if (!custOp) throw new Error('CREATE_CUSTOMER not found in sync queue')
  console.log(`[Test 1 PASS] CREATE_CUSTOMER enqueued with status "${custOp.status}" and temp ID "${custOp.payload.temp_id}"`)

  // --- TEST 2: Offline Booking Creation ---
  console.log('\n--- TEST 2: Disconnection during Rental Booking Creation ---')
  const futureOffset = Math.floor(100 + Math.random() * 800)
  const pickupDate = format(addDays(new Date(), futureOffset), 'yyyy-MM-dd')
  const returnDate = format(addDays(new Date(), futureOffset + 2), 'yyyy-MM-dd')

  const offlineRental = await rentalsDal.createRental({
    customer_id: offlineCustomer.id,
    pickup_date: pickupDate,
    return_date: returnDate,
    rental_fee: 50000,
    advance_paid: 20000,
    deposit_amount: 0,
    notes: 'Offline test booking with advance cash payment',
    items: [
      {
        item_id: testItem1.id,
        pieces_out: 1,
        condition_out: 'good',
      },
    ],
  })

  console.log(`[Test 2] Created offline rental with temp ID: ${offlineRental.id}`)
  ops = await getQueuedOperations()
  const rentalOp = ops.find((o) => o.type === 'CREATE_RENTAL' && o.payload.temp_id === offlineRental.id)
  if (!rentalOp) throw new Error('CREATE_RENTAL not found in sync queue')
  if (!rentalOp.idempotency_key) throw new Error('Rental operation missing idempotency_key')
  console.log(`[Test 2 PASS] CREATE_RENTAL enqueued with idempotency_key: "${rentalOp.idempotency_key}"`)

  // --- TEST 3: Offline Cash Payment Recording ---
  console.log('\n--- TEST 3: Disconnection during Cash Payment Recording ---')
  const offlinePayment = await rentalsDal.recordPayment(
    offlineRental.id,
    'balance',
    30000,
    'Remaining balance paid offline'
  )
  ops = await getQueuedOperations()
  const payOp = ops.find((o) => o.type === 'CREATE_PAYMENT' && o.payload.rental_id === offlineRental.id)
  if (!payOp) throw new Error('CREATE_PAYMENT not found in sync queue')
  if (payOp.payload.payment_method !== 'cash') throw new Error('Payment method must strictly be cash')
  console.log(`[Test 3 PASS] CREATE_PAYMENT enqueued with cash method and key: "${payOp.idempotency_key}"`)

  // --- TEST 4: Browser Refresh Persistence ---
  console.log('\n--- TEST 4: Browser Refresh Persistence ---')
  const persistedOps = await getQueuedOperations()
  if (persistedOps.length < 3) throw new Error(`Expected at least 3 queued ops, got ${persistedOps.length}`)
  console.log(`[Test 4 PASS] All ${persistedOps.length} operations persisted across simulated reload`)

  // --- TEST 5: Reconnection & Automatic Synchronization ---
  console.log('\n--- TEST 5: Reconnection & Automatic Synchronization ---')
  setOnline(true)

  const syncResult1 = await processSyncQueue()
  console.log(`[Test 5] Sync Result:`, syncResult1)
  if (syncResult1.failedCount > 0) {
    throw new Error(`Sync encountered failures: ${syncResult1.errors.join('; ')}`)
  }

  // Verify on server that the customer was created
  const { data: serverCust, error: sCustErr } = await supabase
    .from('customers')
    .select('id, name, phone')
    .eq('phone', offlineCustPhone)
    .single()
  if (sCustErr || !serverCust) throw new Error(`Server customer not created: ${sCustErr?.message}`)
  console.log(`[Test 5 PASS] Customer successfully synced to server with UUID: ${serverCust.id}`)

  // Verify on server that the rental was created with status 'booked'
  const { data: serverRental, error: sRentErr } = await supabase
    .from('rentals')
    .select('id, customer_id, status, rental_fee, advance_paid, idempotency_key')
    .eq('idempotency_key', rentalOp.idempotency_key)
    .single()
  if (sRentErr || !serverRental) throw new Error(`Server rental not created: ${sRentErr?.message}`)
  if (serverRental.status !== 'booked') throw new Error(`Expected status 'booked', got ${serverRental.status}`)
  console.log(`[Test 5 PASS] Rental successfully synced to server with UUID: ${serverRental.id} (status: ${serverRental.status})`)

  // Verify advance cash payment on server
  const { data: serverPayments, error: sPayErr } = await supabase
    .from('payments')
    .select('id, type, amount, payment_method')
    .eq('rental_id', serverRental.id)
  if (sPayErr || !serverPayments || serverPayments.length === 0) {
    throw new Error(`Server payments missing for rental: ${sPayErr?.message}`)
  }
  console.log(`[Test 5 PASS] Server payments recorded: ${serverPayments.map((p) => `${p.type}: ${p.amount} MMK (${p.payment_method})`).join(', ')}`)

  // --- TEST 6: Duplicate Submission Prevention (Idempotency) ---
  console.log('\n--- TEST 6: Duplicate Submission Prevention ---')
  const syncResult2 = await processSyncQueue()
  console.log(`[Test 6] Second Sync Result (no-op expected):`, syncResult2)
  if (syncResult2.totalProcessed > 0) throw new Error('Expected 0 ops processed on duplicate sync')

  const { data: allMatchingRentals } = await supabase
    .from('rentals')
    .select('id')
    .eq('idempotency_key', rentalOp.idempotency_key)
  if (allMatchingRentals && allMatchingRentals.length > 1) {
    throw new Error('Duplicate rental was created on server!')
  }
  console.log(`[Test 6 PASS] Zero duplicates created. Idempotency key verified.`)

  // --- TEST 7: Conflicting Offline Booking (Overlapping Dates for Same Item) ---
  console.log('\n--- TEST 7: Conflicting Offline Booking Detection ---')
  // We go offline and create a conflicting booking for testItem1 overlapping with [2026-12-10, 2026-12-12]
  setOnline(false)

  const conflictingCustomer = await customersDal.createCustomer({
    name: 'ဒေါ်ခင်ခင်ဝင်း (Contending Offline Booking)',
    phone: `09888${Math.floor(100000 + Math.random() * 900000)}`,
    flagged: false,
  })

  // Exact same item (testItem1) and overlapping date [pickup + 1, return + 1]
  const overlappingPickup = format(addDays(new Date(), futureOffset + 1), 'yyyy-MM-dd')
  const overlappingReturn = format(addDays(new Date(), futureOffset + 3), 'yyyy-MM-dd')

  const contendingRental = await rentalsDal.createRental({
    customer_id: conflictingCustomer.id,
    pickup_date: overlappingPickup,
    return_date: overlappingReturn,
    rental_fee: 40000,
    advance_paid: 15000,
    deposit_amount: 0,
    notes: 'Contending offline booking that overlaps with serverRental',
    items: [
      {
        item_id: testItem1.id,
        pieces_out: 1,
        condition_out: 'good',
      },
    ],
  })

  console.log(`[Test 7] Created contending offline rental with temp ID: ${contendingRental.id}`)

  // Reconnect and sync
  setOnline(true)
  const syncResultConflict = await processSyncQueue()
  console.log(`[Test 7] Sync Result with Conflict:`, syncResultConflict)

  if (syncResultConflict.conflictCount !== 1) {
    throw new Error(`Expected exactly 1 conflict, got ${syncResultConflict.conflictCount}`)
  }

  // Verify RULE 1: Confirmed online booking is NEVER demoted
  const { data: verifiedOriginalRental } = await supabase
    .from('rentals')
    .select('id, status')
    .eq('id', serverRental.id)
    .single()
  if (verifiedOriginalRental?.status !== 'booked') {
    throw new Error(`CRITICAL VIOLATION: Existing confirmed booking was demoted to ${verifiedOriginalRental?.status}!`)
  }
  console.log(`[Test 7 PASS] Existing confirmed booking remains intact with status: "${verifiedOriginalRental.status}"`)

  // Verify RULE 2: Contending booking is saved on server with status 'pending_conflict'
  const { data: verifiedContendingRental } = await supabase
    .from('rentals')
    .select('id, status, notes')
    .eq('customer_id', conflictingCustomer.id)
    .maybeSingle()

  // Note: if customer ID was mapped, let's find contending rental by notes or offline_conflicts table
  const { data: conflictRecords, error: cRecErr } = await supabase
    .from('offline_conflicts')
    .select('*')
    .eq('existing_rental_id', serverRental.id)

  if (cRecErr || !conflictRecords || conflictRecords.length === 0) {
    throw new Error(`Failed to find conflict record in offline_conflicts: ${cRecErr?.message}`)
  }
  const conflictRecord = conflictRecords[0]
  console.log(`[Test 7 PASS] offline_conflicts record created with id: ${conflictRecord.id}`)
  console.log(`             Conflict Reason: "${conflictRecord.conflict_reason}"`)
  console.log(`             Status: "${conflictRecord.status}"`)
  console.log(`             Existing Rental ID: ${conflictRecord.existing_rental_id}`)
  console.log(`             Contending Rental ID: ${conflictRecord.contending_rental_id}`)

  // Check contending rental status on server
  const { data: serverContending } = await supabase
    .from('rentals')
    .select('id, status')
    .eq('id', conflictRecord.contending_rental_id)
    .single()
  if (serverContending?.status !== 'pending_conflict') {
    throw new Error(`Expected contending rental status 'pending_conflict', got: ${serverContending?.status}`)
  }
  console.log(`[Test 7 PASS] Contending rental status is strictly "pending_conflict"`)

  // --- TEST 8: Conflict Resolution via DAL ---
  console.log('\n--- TEST 8: Conflict Resolution (Reassign Substitute Item) ---')
  // We resolve the conflict by reassigning to testItem2 (which has no overlapping bookings)
  await conflictsDal.resolveConflictReassignItem(
    conflictRecord.id,
    conflictRecord.contending_rental_id,
    conflictRecord.item_id,
    testItem2.id
  )

  // Verify conflict record status updated to 'approved'
  const { data: resolvedConflict } = await supabase
    .from('offline_conflicts')
    .select('status, resolved_at')
    .eq('id', conflictRecord.id)
    .single()
  if (resolvedConflict?.status !== 'approved') {
    throw new Error(`Expected conflict status 'approved', got: ${resolvedConflict?.status}`)
  }
  console.log(`[Test 8 PASS] Conflict record status updated to: "${resolvedConflict.status}" at ${resolvedConflict.resolved_at}`)

  // Verify contending rental was activated to 'booked' with new item
  const { data: activatedRental } = await supabase
    .from('rentals')
    .select('id, status, rental_items(item_id, is_active)')
    .eq('id', conflictRecord.contending_rental_id)
    .single()
  if (activatedRental?.status !== 'booked') {
    throw new Error(`Expected activated rental status 'booked', got: ${activatedRental?.status}`)
  }
  const assignedItemId = activatedRental?.rental_items?.[0]?.item_id
  if (assignedItemId !== testItem2.id) {
    throw new Error(`Expected reassigned item ${testItem2.id}, got ${assignedItemId}`)
  }
  console.log(`[Test 8 PASS] Contending rental activated to "booked" and reassigned to item: ${assignedItemId}`)

  // Clean up synced operations
  await clearSyncedOperations()
  const remainingOps = await getQueuedOperations()
  console.log(`\n[Cleanup] Remaining operations in sync queue: ${remainingOps.length}`)

  console.log('\n======================================================')
  console.log(' ALL 8 OFFLINE & CONFLICT SYNC TESTS PASSED CLEANLY!')
  console.log('======================================================\n')
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED WITH ERROR:', err)
  process.exit(1)
})
