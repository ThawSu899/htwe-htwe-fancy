/**
 * Booking Conflict Integration Test against real Postgres / Supabase instance.
 *
 * Verifies the database-level Postgres exclusion constraint (btree_gist) on:
 * rental_items(item_id, blocked_range) WHERE (is_active = true)
 *
 * Requirements:
 * - Refuses to run unless ALLOW_TEST_DATABASE_ACCESS=true is explicitly set
 * - Refuses to run unless DATABASE_URL is set
 * - Refuses to run unless TEST_DATABASE_ALLOWLIST is explicitly configured (NO default fallback)
 * - Refuses to run unless TEST_DATABASE_HOST_ALLOWLIST is explicitly configured (NO default fallback)
 * - Validates hostname and current_database() against allowed test host and database names
 * - Rejects any production-like host or database name
 * - Parameterized queries for all fixture values
 * - Exact deterministic fixture collision checking
 * - Self-cleaning: executes entirely within a transaction that is rolled back,
 *   using PostgreSQL SAVEPOINTs for expected exclusion constraint errors.
 *
 * Run with PowerShell:
 *   $env:ALLOW_TEST_DATABASE_ACCESS="true"
 *   $env:TEST_DATABASE_ALLOWLIST="htwe_test"
 *   $env:TEST_DATABASE_HOST_ALLOWLIST="localhost,127.0.0.1"
 *   $env:DATABASE_URL="postgresql://postgres:[PASSWORD]@[HOST]:[PORT]/[TEST_DB]"
 *   npm run test:db
 */

import { Client } from 'pg'

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.argv[2]

function isProductionIdentifier(ident: string): boolean {
  if (!ident) return false
  const lower = ident.toLowerCase().trim()

  const forbiddenExact = new Set(['prod', 'production', 'prd', 'live', 'main'])
  if (forbiddenExact.has(lower)) return true

  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean)
  if (tokens.some((t) => forbiddenExact.has(t))) return true

  if (/(\b|[-._])(prod|production|prd|live)(\b|[-._])/i.test(lower)) return true

  if (
    lower.startsWith('prod-') ||
    lower.startsWith('prod_') ||
    lower.startsWith('production-') ||
    lower.startsWith('production_') ||
    lower.endsWith('-prod') ||
    lower.endsWith('_prod') ||
    lower.endsWith('-production') ||
    lower.endsWith('_production')
  ) {
    return true
  }

  return false
}

async function runRealDbBookingTests() {
  console.log('================================================================')
  console.log('Real PostgreSQL Booking Conflict & Buffer Constraint Test Suite')
  console.log('================================================================\n')

  // 1. Explicit opt-in safety guard
  if (process.env.ALLOW_TEST_DATABASE_ACCESS !== 'true') {
    console.error('❌ SAFETY ERROR: Explicit test database access opt-in is required.')
    console.error('To run this test suite against a dedicated test database, you must explicitly set:')
    console.error('  $env:ALLOW_TEST_DATABASE_ACCESS="true"\n')
    process.exitCode = 1
    return
  }

  // 2. Validate connection string presence
  if (!connectionString) {
    console.error('❌ ERROR: DATABASE_URL environment variable is NOT set.')
    console.error('This test suite requires a real PostgreSQL / Supabase connection.\n')
    console.error('Example PowerShell command:')
    console.error('  $env:DATABASE_URL="postgresql://postgres.xxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"')
    console.error('  npm run test:db\n')
    process.exitCode = 1
    return
  }

  // 3. Explicit test database allowlist (NO default fallback permitted)
  const rawDbAllowlist = process.env.TEST_DATABASE_ALLOWLIST?.trim()
  if (!rawDbAllowlist) {
    console.error('❌ SAFETY ERROR: Explicit TEST_DATABASE_ALLOWLIST environment variable is required.')
    console.error('No default database allowlist is permitted. You must explicitly configure the approved test database name(s), e.g.:')
    console.error('  $env:TEST_DATABASE_ALLOWLIST="htwe_test,htwe_htwe_test"\n')
    process.exitCode = 1
    return
  }
  const allowedTestDbs = rawDbAllowlist
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  if (allowedTestDbs.length === 0) {
    console.error('❌ SAFETY ERROR: TEST_DATABASE_ALLOWLIST cannot be empty.\n')
    process.exitCode = 1
    return
  }
  for (const dbName of allowedTestDbs) {
    if (isProductionIdentifier(dbName)) {
      console.error(`❌ CRITICAL SAFETY ERROR: TEST_DATABASE_ALLOWLIST contains a forbidden production-like database name: "${dbName}"`)
      process.exitCode = 1
      return
    }
  }

  // 4. Explicit test database host allowlist (NO default fallback permitted)
  const rawHostAllowlist = process.env.TEST_DATABASE_HOST_ALLOWLIST?.trim()
  if (!rawHostAllowlist) {
    console.error('❌ SAFETY ERROR: Explicit TEST_DATABASE_HOST_ALLOWLIST environment variable is required.')
    console.error('No default host allowlist is permitted. You must explicitly configure the approved test database host(s), e.g.:')
    console.error('  $env:TEST_DATABASE_HOST_ALLOWLIST="localhost,127.0.0.1,ep-test-123.ap-southeast-1.pooler.supabase.com"\n')
    process.exitCode = 1
    return
  }
  const allowedTestHosts = rawHostAllowlist
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  if (allowedTestHosts.length === 0) {
    console.error('❌ SAFETY ERROR: TEST_DATABASE_HOST_ALLOWLIST cannot be empty.\n')
    process.exitCode = 1
    return
  }
  for (const host of allowedTestHosts) {
    if (isProductionIdentifier(host)) {
      console.error(`❌ CRITICAL SAFETY ERROR: TEST_DATABASE_HOST_ALLOWLIST contains a forbidden production-like host: "${host}"`)
      process.exitCode = 1
      return
    }
  }

  // 5. Host parsing and pre-connection validation
  let hostName = 'unknown'
  try {
    const parsed = new URL(connectionString)
    hostName = parsed.hostname
  } catch (e) {
    const match = connectionString.match(/host=([^ ;]+)/) || connectionString.match(/@([^:/]+)/)
    if (match) hostName = match[1]
  }

  const hostNormalized = hostName.toLowerCase().trim()

  if (isProductionIdentifier(hostNormalized)) {
    console.error(`❌ CRITICAL SAFETY ERROR: Target host "${hostName}" appears to be a PRODUCTION host!`)
    console.error('Integration tests are strictly forbidden from targeting production infrastructure.\n')
    process.exitCode = 1
    return
  }

  if (!allowedTestHosts.includes(hostNormalized)) {
    console.error(`❌ SAFETY ERROR: Target host "${hostName}" is not in the explicit TEST_DATABASE_HOST_ALLOWLIST: [${allowedTestHosts.join(', ')}].`)
    console.error('If this is an approved dedicated test host, add it via $env:TEST_DATABASE_HOST_ALLOWLIST.\n')
    process.exitCode = 1
    return
  }

  console.log(`🌐 Target Database Host: ${hostName} (Approved in TEST_DATABASE_HOST_ALLOWLIST)`)

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  })

  const testCustId = 'c9999999-9999-9999-9999-999999999999'
  const testCustPhone = '09000000099'
  const testCustName = 'စမ်းသပ်ဖောက်သည်'

  const testItemId = '88888888-8888-8888-8888-888888888888'
  const testItemCode = 'TEST-ITEM-99'
  const testItemName = 'စမ်းသပ်ပစ္စည်း'

  const rental1Id = '99999999-0001-9999-9999-999999999999'
  const rental2Id = '99999999-0002-9999-9999-999999999999'
  const rental3Id = '99999999-0003-9999-9999-999999999999'
  const rental4Id = '99999999-0004-9999-9999-999999999999'
  const rebookedRentalId = '99999999-0005-9999-9999-999999999999'

  try {
    await client.connect()

    // 6. Dedicated database & server context validation using current_database() and inet_server_addr()
    const serverDiagRes = await client.query(`
      SELECT 
        current_database() AS db_name,
        inet_server_addr()::text AS server_ip,
        inet_server_port() AS server_port;
    `)
    const currentDb = (serverDiagRes.rows[0]?.db_name || '').toLowerCase().trim()
    const serverIp = (serverDiagRes.rows[0]?.server_ip || '').toLowerCase().trim()
    const serverPort = serverDiagRes.rows[0]?.server_port

    console.log(`🌐 Connected to Database: "${currentDb}" on Host: "${hostName}" (Server IP: ${serverIp || 'local/socket'}, Port: ${serverPort || 'default'})\n`)

    if (isProductionIdentifier(currentDb)) {
      console.error(`❌ CRITICAL SAFETY ERROR: Connected database "${currentDb}" appears to be a PRODUCTION database!`)
      console.error('Integration tests are strictly forbidden from running against production databases.\n')
      process.exitCode = 1
      return
    }

    if (!allowedTestDbs.includes(currentDb)) {
      console.error(`❌ ERROR: Connected database "${currentDb}" is not in the explicit TEST_DATABASE_ALLOWLIST: [${allowedTestDbs.join(', ')}].`)
      console.error('If this is an approved dedicated test database, specify it via $env:TEST_DATABASE_ALLOWLIST.\n')
      process.exitCode = 1
      return
    }

    if (['postgres', 'test', 'postgres_test'].includes(currentDb)) {
      console.log(`ℹ️ NOTE: Database name "${currentDb}" is a generic name. It is permitted solely because it is explicitly listed in TEST_DATABASE_ALLOWLIST AND running on approved test host "${hostName}".`)
    }

    if (serverIp && isProductionIdentifier(serverIp)) {
      console.error(`❌ CRITICAL SAFETY ERROR: Connected server IP "${serverIp}" is flagged as production!`)
      process.exitCode = 1
      return
    }

    // 7. Fixture collision safety check before any writes
    const existingCust = await client.query(
      'SELECT id, name, phone FROM customers WHERE id = $1 OR phone = $2;',
      [testCustId, testCustPhone]
    )
    if (existingCust.rows.length > 0) {
      for (const row of existingCust.rows) {
        if (row.id !== testCustId || row.name !== testCustName || row.phone !== testCustPhone) {
          console.error(
            `❌ SAFETY ABORT: Customer record collision detected! Target database contains a non-test customer (id: '${row.id}', name: '${row.name}', phone: '${row.phone}') with phone ${testCustPhone}.`
          )
          process.exitCode = 1
          return
        }
      }
    }

    const existingItem = await client.query(
      'SELECT id, code, name FROM items WHERE id = $1 OR code = $2;',
      [testItemId, testItemCode]
    )
    if (existingItem.rows.length > 0) {
      for (const row of existingItem.rows) {
        if (row.id !== testItemId || row.code !== testItemCode || row.name !== testItemName) {
          console.error(
            `❌ SAFETY ABORT: Item record collision detected! Target database contains a non-test item (id: '${row.id}', code: '${row.code}', name: '${row.name}') with code ${testItemCode}.`
          )
          process.exitCode = 1
          return
        }
      }
    }

    const existingRentals = await client.query(
      'SELECT id FROM rentals WHERE id IN ($1, $2, $3, $4, $5);',
      [rental1Id, rental2Id, rental3Id, rental4Id, rebookedRentalId]
    )
    if (existingRentals.rows.length > 0) {
      console.error('❌ SAFETY ABORT: Pre-existing rental fixture(s) detected in database! Collision with existing data.')
      process.exitCode = 1
      return
    }

    // Start master test transaction: guaranteed to be rolled back at the end
    await client.query('BEGIN;')

    // Insert test customer and test item within transaction using parameterized queries
    await client.query(
      `INSERT INTO customers (id, name, phone)
       VALUES ($1, $2, $3)
       ON CONFLICT (phone) DO UPDATE SET id = EXCLUDED.id;`,
      [testCustId, testCustName, testCustPhone]
    )

    await client.query(
      `INSERT INTO items (id, code, name, pieces_count, daily_rent_price, late_fee_per_day)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (code) DO UPDATE SET id = EXCLUDED.id;`,
      [testItemId, testItemCode, testItemName, 1, 10000, 0]
    )

    console.log('✓ Test fixtures created within transaction.\n')

    // Baseline: Create Rental 1 (2026-12-01 to 2026-12-03)
    // With settings buffer_days_after = 1, blocked_range is [2026-12-01, 2026-12-04]
    await client.query(
      `INSERT INTO rentals (id, customer_id, pickup_date, return_date, rental_fee, status)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [rental1Id, testCustId, '2026-12-01', '2026-12-03', 30000, 'booked']
    )

    await client.query(
      `INSERT INTO rental_items (rental_id, item_id, pieces_out)
       VALUES ($1, $2, $3);`,
      [rental1Id, testItemId, 1]
    )
    console.log('✓ Baseline Rental 1 created (2026-12-01 to 2026-12-03, buffer extends to 2026-12-04)')

    // -------------------------------------------------------------
    // Case 1: Same item on directly overlapping dates is rejected
    // -------------------------------------------------------------
    await client.query('SAVEPOINT sp_case1;')
    let case1Rejected = false
    try {
      await client.query(
        `INSERT INTO rentals (id, customer_id, pickup_date, return_date, rental_fee, status)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [rental2Id, testCustId, '2026-12-02', '2026-12-05', 30000, 'booked']
      )

      await client.query(
        `INSERT INTO rental_items (rental_id, item_id, pieces_out)
         VALUES ($1, $2, $3);`,
        [rental2Id, testItemId, 1]
      )
    } catch (err: any) {
      if (err.code === '23P01') {
        case1Rejected = true
      } else {
        throw err
      }
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT sp_case1;')
    }
    if (case1Rejected) {
      console.log('✓ Case 1 PASSED: Overlapping reservation was correctly rejected with Postgres exclusion_violation (23P01)')
    } else {
      throw new Error('Case 1 FAILED: Overlapping booking was NOT rejected by database constraint!')
    }

    // -------------------------------------------------------------
    // Case 2: The day inside the buffer is rejected
    // Buffer day is 2026-12-04. A new rental requesting pickup on 2026-12-04 must be rejected!
    // -------------------------------------------------------------
    await client.query('SAVEPOINT sp_case2;')
    let case2Rejected = false
    try {
      await client.query(
        `INSERT INTO rentals (id, customer_id, pickup_date, return_date, rental_fee, status)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [rental3Id, testCustId, '2026-12-04', '2026-12-06', 20000, 'booked']
      )

      await client.query(
        `INSERT INTO rental_items (rental_id, item_id, pieces_out)
         VALUES ($1, $2, $3);`,
        [rental3Id, testItemId, 1]
      )
    } catch (err: any) {
      if (err.code === '23P01') {
        case2Rejected = true
      } else {
        throw err
      }
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT sp_case2;')
    }
    if (case2Rejected) {
      console.log('✓ Case 2 PASSED: Booking on the buffer day (2026-12-04) was correctly rejected with 23P01')
    } else {
      throw new Error('Case 2 FAILED: Booking on buffer day was allowed!')
    }

    // -------------------------------------------------------------
    // Case 3: The first day after the buffer is allowed
    // First day after buffer is 2026-12-05. This should succeed!
    // Wrapped in a SAVEPOINT so Case 3's row does not collide with Case 4's rebooking range.
    // -------------------------------------------------------------
    await client.query('SAVEPOINT sp_case3;')
    try {
      await client.query(
        `INSERT INTO rentals (id, customer_id, pickup_date, return_date, rental_fee, status)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [rental4Id, testCustId, '2026-12-05', '2026-12-07', 20000, 'booked']
      )

      await client.query(
        `INSERT INTO rental_items (rental_id, item_id, pieces_out)
         VALUES ($1, $2, $3);`,
        [rental4Id, testItemId, 1]
      )
      console.log('✓ Case 3 PASSED: Booking on the first day after buffer (2026-12-05) succeeded smoothly')
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT sp_case3;')
    }

    // -------------------------------------------------------------
    // Case 4: A cancelled or returned rental frees its dates
    // Cancel Rental 1. Its dates (2026-12-01 to 2026-12-04) should now be freed!
    // -------------------------------------------------------------
    await client.query(
      `UPDATE rentals
       SET status = 'cancelled'
       WHERE id = $1;`,
      [rental1Id]
    )

    // Now re-attempt the booking on 2026-12-02 to 2026-12-04. It must succeed now!
    await client.query(
      `INSERT INTO rentals (id, customer_id, pickup_date, return_date, rental_fee, status)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [rebookedRentalId, testCustId, '2026-12-02', '2026-12-04', 20000, 'booked']
    )

    await client.query(
      `INSERT INTO rental_items (rental_id, item_id, pieces_out)
       VALUES ($1, $2, $3);`,
      [rebookedRentalId, testItemId, 1]
    )
    console.log('✓ Case 4 PASSED: Cancelled rental successfully freed its dates and rebooking succeeded')

    console.log('\n================================================================')
    console.log('🎉 ALL 4 DATABASE-LEVEL BOOKING CONSTRAINT TESTS PASSED!')
    console.log('================================================================')
  } catch (error) {
    console.error('\n❌ Database test error:', error)
    process.exitCode = 1
  } finally {
    console.log('\n🧹 Rolling back transaction...')
    try {
      await client.query('ROLLBACK;')
      console.log('✓ Transaction rolled back. Zero test rows persisted in database.')
    } catch (e) {
      // ignore rollback errors on disconnected client
    }
    await client.end()
  }
}

runRealDbBookingTests()
