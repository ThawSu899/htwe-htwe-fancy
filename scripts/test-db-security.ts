/**
 * Real PostgreSQL Database Security & Role Verification Test Suite.
 *
 * Verifies server-side RLS, views, triggers, and strict soft-delete protections:
 * - Session Identity & Context Diagnostics (session_user vs current_user vs auth.uid())
 * - Case 0a: Staff cannot self-promote to owner when 0 owners exist (API RLS + Trigger).
 * - Case 0b: Legitimate SQL Editor admin bootstrap successfully creates first owner.
 * - Case 0c: Independent Trigger verification: rejects staff escalation even when RLS is bypassed by admin connection.
 * - Case 0d: Bootstrap path permanently closes once >= 1 owner exists.
 * - Case 1: Staff cannot SELECT directly from items (RLS returns 0 rows).
 * - Case 2: Staff cannot see purchase_price through items_staff_view (column does not exist).
 * - Case 3: Staff cannot call get_money_report() (raises access denied exception).
 * - Case 4: Non-owner cannot change role (trigger & RLS reject update); Owner can update roles.
 * - Case 5: Strict Soft-Delete: Hard DELETE is denied for BOTH staff and owner; Soft delete owner-only.
 * - Case 6: Staff cannot edit rent prices (trigger rejects price changes by staff); Owner can.
 *
 * Each test runs inside a transaction that is rolled back, leaving zero test data.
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
 *
 * Run with PowerShell:
 *   $env:ALLOW_TEST_DATABASE_ACCESS="true"
 *   $env:TEST_DATABASE_ALLOWLIST="htwe_test"
 *   $env:TEST_DATABASE_HOST_ALLOWLIST="localhost,127.0.0.1"
 *   $env:DATABASE_URL="postgresql://postgres:[PASSWORD]@[HOST]:[PORT]/[TEST_DB]"
 *   npm run test:security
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

async function runSecurityTests() {
  console.log('================================================================')
  console.log('PostgreSQL Server-Side RLS, Triggers & Security Test Suite')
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
    console.error('  npm run test:security\n')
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

  const testOwnerId = 'a0000000-0000-0000-0000-000000000001'
  const testStaffId = 'a0000000-0000-0000-0000-000000000002'
  const testItemId  = 'b0000000-0000-0000-0000-000000000001'
  const testOwnerEmail = 'test-owner@example.com'
  const testStaffEmail = 'test-staff@example.com'
  const testItemCode = 'SEC-001'
  const testItemName = 'လုံခြုံရေး စမ်းသပ်ပစ္စည်း'

  type TestStatus = 'PASS' | 'FAIL' | 'SKIPPED'

  let passedCases = 0
  let failedCases = 0
  let skippedCases = 0
  let totalCases = 0

  function report(name: string, status: boolean | TestStatus, detail = '') {
    totalCases++
    const outcome: TestStatus =
      typeof status === 'boolean' ? (status ? 'PASS' : 'FAIL') : status

    if (outcome === 'PASS') {
      passedCases++
      console.log(`  ✓ PASS: ${name}${detail ? ` (${detail})` : ''}`)
    } else if (outcome === 'SKIPPED') {
      skippedCases++
      console.warn(`  ⚠️ SKIPPED / NOT VERIFIED: ${name}${detail ? ` (${detail})` : ''}`)
    } else {
      failedCases++
      console.error(`  ✗ FAIL: ${name}${detail ? ` (${detail})` : ''}`)
    }
  }

  // =========================================================================
  // AUDITED FIXTURE CLEANUP & TRIGGER INTEGRITY HELPER
  // =========================================================================
  async function executeSafeCleanup(phase: 'pre-test' | 'final'): Promise<boolean> {
    try {
      // 1. Transactional cleanup for test item fixture (if present)
      const itemCheck = await client.query(
        'SELECT id, code, name FROM items WHERE id = $1 OR code = $2;',
        [testItemId, testItemCode]
      )

      if (itemCheck.rows.length > 0) {
        for (const row of itemCheck.rows) {
          // Fixture collision guard: abort if the existing item does not match our exact test fixture signature
          if (row.id !== testItemId || row.code !== testItemCode || row.name !== testItemName) {
            throw new Error(
              `SAFETY ABORT: Existing item (id: '${row.id}', code: '${row.code}', name: '${row.name}') does not match exact test fixture signature (id: '${testItemId}', code: '${testItemCode}', name: '${testItemName}')! Real data detected.`
            )
          }
        }

        // Execute trigger disable, deletion, and re-enable strictly within an atomic transaction
        await client.query('BEGIN;')
        try {
          // Disable ONLY the specific soft-delete trigger on items
          await client.query(`ALTER TABLE items DISABLE TRIGGER no_hard_delete_items;`)
          // Delete ONLY the specific verified test item fixture using parameterized query
          const delRes = await client.query(
            'DELETE FROM items WHERE id = $1 AND code = $2;',
            [testItemId, testItemCode]
          )
          if (delRes.rowCount !== 1) {
            throw new Error(`Expected to delete 1 test item fixture, but deleted ${delRes.rowCount}`)
          }
          // Re-enable trigger before committing
          await client.query(`ALTER TABLE items ENABLE TRIGGER no_hard_delete_items;`)
          await client.query('COMMIT;')
        } catch (innerErr: any) {
          // Rollback immediately: PostgreSQL transactional DDL restores the trigger to ENABLED
          await client.query('ROLLBACK;')
          try {
            await client.query(`ALTER TABLE items ENABLE TRIGGER no_hard_delete_items;`)
          } catch (reErr) {
            // ignore
          }
          throw innerErr
        }
      }

      // 2. Fixture collision guard for auth users before deletion:
      // Exact deterministic emails test-owner@example.com and test-staff@example.com matching testOwnerId and testStaffId
      const userCheck = await client.query(
        'SELECT id, email FROM auth.users WHERE id IN ($1, $2) OR email IN ($3, $4);',
        [testOwnerId, testStaffId, testOwnerEmail, testStaffEmail]
      )
      for (const u of userCheck.rows) {
        const isExpectedOwner = u.id === testOwnerId && u.email === testOwnerEmail
        const isExpectedStaff = u.id === testStaffId && u.email === testStaffEmail
        if (!isExpectedOwner && !isExpectedStaff) {
          throw new Error(
            `SAFETY ABORT: Existing auth user (id: '${u.id}', email: '${u.email}') does not match exact test fixture signatures (owner: ${testOwnerId}/${testOwnerEmail}, staff: ${testStaffId}/${testStaffEmail})! Real user data detected.`
          )
        }
      }

      // Check profiles matching test IDs
      const profileCheck = await client.query(
        'SELECT id, role FROM profiles WHERE id IN ($1, $2);',
        [testOwnerId, testStaffId]
      )
      for (const p of profileCheck.rows) {
        if (p.id !== testOwnerId && p.id !== testStaffId) {
          throw new Error(
            `SAFETY ABORT: Existing profile id '${p.id}' does not match test fixture IDs!`
          )
        }
      }

      // Clean test-generated profiles and auth.users fixtures inside atomic transaction
      await client.query('BEGIN;')
      try {
        await client.query(
          'DELETE FROM profiles WHERE id IN ($1, $2);',
          [testOwnerId, testStaffId]
        )
        await client.query(
          'DELETE FROM auth.users WHERE id IN ($1, $2) AND email IN ($3, $4);',
          [testOwnerId, testStaffId, testOwnerEmail, testStaffEmail]
        )
        await client.query('COMMIT;')
      } catch (authErr: any) {
        await client.query('ROLLBACK;')
        throw authErr
      }

      // 3. Verify that the production trigger is in its normal, active ('O') state
      const triggerStateRes = await client.query(`
        SELECT tgname, tgenabled
        FROM pg_trigger
        WHERE tgname = 'no_hard_delete_items' AND tgrelid = 'public.items'::regclass;
      `)
      const isTriggerActive =
        triggerStateRes.rows.length === 1 && triggerStateRes.rows[0].tgenabled === 'O'

      if (!isTriggerActive) {
        throw new Error(
          `Trigger no_hard_delete_items is not in active state 'O'! Found: ${triggerStateRes.rows[0]?.tgenabled}`
        )
      }

      return true
    } catch (err: any) {
      console.error(`❌ Cleanup failure during ${phase} phase:`, err.message || err)
      return false
    }
  }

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

    // =========================================================================
    // SESSION IDENTITY & AUTHENTICATION CONTEXT DIAGNOSTICS
    // =========================================================================
    console.log('--- Database Session Identity & Context Diagnostics ---')
    // 1. Inspect direct administrative session
    const adminSessionInfo = await client.query(`
      SELECT 
        session_user,
        current_user,
        current_setting('role', true) AS active_role,
        auth.uid() AS auth_uid,
        current_setting('request.jwt.claims', true) AS jwt_claims,
        current_setting('request.jwt.claim.sub', true) AS jwt_sub;
    `)
    const adminRow = adminSessionInfo.rows[0]
    console.log(`  [Direct Admin Session]`)
    console.log(`    session_user:   ${adminRow.session_user}`)
    console.log(`    current_user:   ${adminRow.current_user}`)
    console.log(`    active_role:    ${adminRow.active_role || '(default/none)'}`)
    console.log(`    auth.uid():     ${adminRow.auth_uid || 'NULL'}`)
    console.log(`    request.claims: ${adminRow.jwt_claims || 'NULL'}`)

    // 2. Inspect simulated authenticated staff session
    await client.query('BEGIN')
    await client.query('SET LOCAL ROLE authenticated;')
    await client.query(
      `SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true);`,
      [testStaffId, JSON.stringify({ sub: testStaffId, role: 'authenticated' })]
    )
    const staffSessionInfo = await client.query(`
      SELECT 
        session_user,
        current_user,
        current_setting('role', true) AS active_role,
        auth.uid() AS auth_uid,
        current_setting('request.jwt.claims', true) AS jwt_claims,
        current_setting('request.jwt.claim.sub', true) AS jwt_sub;
    `)
    const staffRow = staffSessionInfo.rows[0]
    console.log(`  [Simulated Staff Session]`)
    console.log(`    session_user:   ${staffRow.session_user} (connection user unchanged)`)
    console.log(`    current_user:   ${staffRow.current_user} (switched by SET LOCAL ROLE)`)
    console.log(`    active_role:    ${staffRow.active_role}`)
    console.log(`    auth.uid():     ${staffRow.auth_uid}`)
    console.log(`    request.claims: ${staffRow.jwt_claims}`)
    await client.query('ROLLBACK')

    report(
      'Administrative session has no JWT claims and NULL auth.uid()',
      adminRow.auth_uid === null && !adminRow.jwt_claims
    )
    report(
      'Staff session preserves session_user while setting current_user to authenticated',
      staffRow.session_user === adminRow.session_user &&
        staffRow.current_user === 'authenticated' &&
        staffRow.auth_uid === testStaffId
    )
    console.log('')

    // Execute pre-test cleanup
    const preCleanupSuccess = await executeSafeCleanup('pre-test')
    if (!preCleanupSuccess) {
      report('Pre-test fixture cleanup and trigger validation', false, 'Failed to prepare clean environment')
      process.exitCode = 1
      return
    }

    // Create fixture auth users and profiles (profiles schema has no redundant email column)
    await client.query(
      `INSERT INTO auth.users (id, aud, role, email)
       VALUES
         ($1, 'authenticated', 'authenticated', $3),
         ($2, 'authenticated', 'authenticated', $4)
       ON CONFLICT (id) DO NOTHING;`,
      [testOwnerId, testStaffId, testOwnerEmail, testStaffEmail]
    )

    await client.query(
      `INSERT INTO profiles (id, role)
       VALUES
         ($1, 'owner'),
         ($2, 'staff')
       ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;`,
      [testOwnerId, testStaffId]
    )

    await client.query(
      `INSERT INTO items (id, code, name, pieces_count, purchase_price, daily_rent_price, late_fee_per_day, status)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (code) DO UPDATE SET id = EXCLUDED.id, purchase_price = EXCLUDED.purchase_price, deleted_at = NULL;`,
      [testItemId, testItemCode, testItemName, 1, 100000, 15000, 0, 'in_shop']
    )

    // Context helpers for switching simulated session states securely via parameterized set_config
    const setStaffContext = async () => {
      await client.query('SET LOCAL ROLE authenticated;')
      await client.query(
        `SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true);`,
        [testStaffId, JSON.stringify({ sub: testStaffId, role: 'authenticated' })]
      )
    }

    const setOwnerContext = async () => {
      await client.query('SET LOCAL ROLE authenticated;')
      await client.query(
        `SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true);`,
        [testOwnerId, JSON.stringify({ sub: testOwnerId, role: 'authenticated' })]
      )
    }

    const clearAuthContext = async () => {
      await client.query(`RESET ROLE;`)
      await client.query(
        `SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);`
      )
    }

    console.log('--- Case 0: Regression Tests: First Owner Bootstrap & Trigger Independence ---')
    // Test 0a: Verify zero owners state & Staff self-promotion rejection via Authenticated API (RLS + Trigger)
    await client.query('BEGIN')
    await client.query(`UPDATE profiles SET role = $1;`, ['staff'])
    const initialOwnersRes = await client.query(`SELECT COUNT(*) FROM profiles WHERE role = $1;`, ['owner'])
    const initialOwnersCount = parseInt(initialOwnersRes.rows[0].count, 10)

    // Simulate authenticated staff request attempting to self-promote during zero-owner bootstrap phase
    await setStaffContext()

    await client.query('SAVEPOINT before_staff_api_attempt;')
    let staffSelfPromoteFailed = false
    try {
      const updateRes = await client.query(`UPDATE profiles SET role = $1 WHERE id = $2;`, ['owner', testStaffId])
      if (updateRes.rowCount === 0) {
        staffSelfPromoteFailed = true
      }
    } catch (err: any) {
      if (
        err.message.includes('cannot self-promote') ||
        err.message.includes('Access denied') ||
        err.code === '42501' ||
        err.code === 'P0001'
      ) {
        staffSelfPromoteFailed = true
      }
    }
    // Restore transaction from potential error before querying state
    await client.query('ROLLBACK TO SAVEPOINT before_staff_api_attempt;')

    // Reset role to check database state
    await client.query(`RESET ROLE;`)
    const verifyOwnersRes = await client.query(`SELECT COUNT(*) FROM profiles WHERE role = $1;`, ['owner'])
    const finalOwnersCount = parseInt(verifyOwnersRes.rows[0].count, 10)

    const test0aPassed = initialOwnersCount === 0 && staffSelfPromoteFailed && finalOwnersCount === 0
    report(
      'Staff cannot self-promote to owner when zero owners exist (API RLS + Trigger)',
      test0aPassed,
      `Owners count remains: ${finalOwnersCount}`
    )
    await client.query('ROLLBACK')

    // Test 0b: Verify legitimate Supabase SQL Editor bootstrap path succeeds
    await client.query('BEGIN')
    await client.query(`UPDATE profiles SET role = $1;`, ['staff'])
    // Administrative context (simulating Supabase SQL Editor: postgres connection, no JWT claims)
    await clearAuthContext()

    // Explicitly inspect and verify administrative identity in Test 0b
    const bDiagRes = await client.query(`
      SELECT 
        session_user,
        current_user,
        current_setting('role', true) AS active_role,
        auth.uid() AS auth_uid,
        current_setting('request.jwt.claims', true) AS jwt_claims;
    `)
    const bDiag = bDiagRes.rows[0]
    console.log(`    [Test 0b Context] session_user: ${bDiag.session_user}, current_user: ${bDiag.current_user}, role: ${bDiag.active_role || 'none'}, auth.uid(): ${bDiag.auth_uid || 'NULL'}, claims: ${bDiag.jwt_claims || 'NULL'}`)

    const isAcceptedAdminUser = ['postgres', 'supabase_admin'].includes(bDiag.session_user)
    const isNoAuthContext = bDiag.auth_uid === null && (!bDiag.jwt_claims || bDiag.jwt_claims === '')

    if (!isAcceptedAdminUser || !isNoAuthContext) {
      report(
        'Legitimate SQL Editor admin bootstrap successfully creates first owner',
        'SKIPPED',
        `Connection session_user '${bDiag.session_user}' is not in ('postgres', 'supabase_admin') or JWT context is non-empty; cannot prove SQL Editor bootstrap path.`
      )
      await client.query('ROLLBACK')
    } else {
      let adminBootstrapSucceeded = false
      let adminBootstrapError = ''
      try {
        const adminUpdateRes = await client.query(`UPDATE profiles SET role = $1 WHERE id = $2;`, ['owner', testOwnerId])
        adminBootstrapSucceeded = adminUpdateRes.rowCount === 1
      } catch (e: any) {
        adminBootstrapSucceeded = false
        adminBootstrapError = e.message || ''
      }

      const verifyAdminBootstrap = await client.query(`SELECT role FROM profiles WHERE id = $1;`, [testOwnerId])
      const isOwnerNow = verifyAdminBootstrap.rows[0]?.role === 'owner'
      report(
        'Legitimate SQL Editor admin bootstrap successfully creates first owner',
        adminBootstrapSucceeded && isOwnerNow,
        adminBootstrapSucceeded ? `Role: ${verifyAdminBootstrap.rows[0]?.role}` : `Failed: ${adminBootstrapError}`
      )
      await client.query('ROLLBACK')
    }

    // Test 0c: INDEPENDENT TRIGGER TEST (Bypassing RLS via admin connection, asserting trigger rejection)
    await client.query('BEGIN')
    await client.query(`UPDATE profiles SET role = $1;`, ['staff'])

    await client.query(`
      RESET ROLE;
    `)

    // Inspect and prove connection genuinely has RLS bypass capability (rolsuper or rolbypassrls)
    const cPrivRes = await client.query(`
      SELECT
        session_user,
        current_user,
        r.rolsuper,
        r.rolbypassrls,
        current_setting('role', true) AS active_role
      FROM pg_roles r
      WHERE r.rolname = session_user;
    `)
    const cPriv = cPrivRes.rows[0]
    console.log(`    [Test 0c Context] session_user: ${cPriv?.session_user}, current_user: ${cPriv?.current_user}, rolsuper: ${cPriv?.rolsuper}, rolbypassrls: ${cPriv?.rolbypassrls}`)

    const hasRlsBypassPrivilege = cPriv && (cPriv.rolsuper === true || cPriv.rolbypassrls === true)

    if (!hasRlsBypassPrivilege) {
      report(
        'Trigger independently rejects staff escalation even when RLS is bypassed by admin connection',
        'SKIPPED',
        `Connection session_user '${cPriv?.session_user}' lacks rolsuper / rolbypassrls privilege; cannot prove independent RLS bypass.`
      )
      await client.query('ROLLBACK')
    } else {
      // Keep administrative superuser role (bypasses table RLS) but inject simulated staff JWT claims
      await client.query(
        `SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true);`,
        [testStaffId, JSON.stringify({ sub: testStaffId, role: 'authenticated' })]
      )

      // 1. Add a SAVEPOINT immediately before the expected-to-fail UPDATE
      await client.query('SAVEPOINT before_staff_promotion;')

      // 2. Execute the staff promotion attempt
      let triggerDirectlyRejected = false
      let triggerErrorCode = ''
      let triggerErrorMessage = ''
      try {
        // In proven superuser/bypassrls context, RLS does NOT block UPDATE.
        // Therefore, rejection is SOLELY and EXCLUSIVELY attributable to trg_prevent_unauthorized_role_change().
        await client.query(`UPDATE profiles SET role = $1 WHERE id = $2;`, ['owner', testStaffId])
      } catch (err: any) {
        triggerErrorCode = err.code || ''
        triggerErrorMessage = err.message || ''
        // 3. Catch the PostgreSQL exception and verify:
        //    - SQLSTATE is 'P0001' (PL/pgSQL exception) or '42501' (permission denied)
        //    - Error message identifies bootstrap self-promotion rejection
        //    - Rejection originated from trg_prevent_unauthorized_role_change()
        if (
          triggerErrorMessage.includes('Staff cannot self-promote') &&
          (triggerErrorCode === 'P0001' || triggerErrorCode === '42501')
        ) {
          triggerDirectlyRejected = true
        }
      }

      // 4. Execute ROLLBACK TO SAVEPOINT after the expected failure to recover transaction
      await client.query('ROLLBACK TO SAVEPOINT before_staff_promotion;')

      // Reset JWT settings to inspect state
      await client.query(
        `SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);`
      )

      // 5. Verify the owner count remains zero
      const verifyTriggerOwnersRes = await client.query(`SELECT COUNT(*) FROM profiles WHERE role = $1;`, ['owner'])
      const triggerOwnersCount = parseInt(verifyTriggerOwnersRes.rows[0].count, 10)

      const test0cPassed = triggerDirectlyRejected && triggerOwnersCount === 0
      report(
        'Trigger independently rejects staff escalation even when RLS is bypassed by admin connection',
        test0cPassed,
        `Proved rolsuper=${cPriv.rolsuper}/rolbypassrls=${cPriv.rolbypassrls}, SQLSTATE: ${triggerErrorCode}, Msg: "${triggerErrorMessage.trim()}"`
      )

      // 6. Complete the outer transaction with ROLLBACK
      await client.query('ROLLBACK')
    }

    // Test 0d: Verify bootstrap path is closed once at least one owner exists
    await client.query('BEGIN')
    // Ensure 1 owner exists
    await client.query(`UPDATE profiles SET role = $1 WHERE id = $2;`, ['owner', testOwnerId])
    // Now simulate staff user attempting to update role via authenticated session
    await setStaffContext()
    let postBootstrapStaffBlocked = false
    try {
      const blockedRes = await client.query(`UPDATE profiles SET role = $1 WHERE id = $2;`, ['owner', testStaffId])
      if (blockedRes.rowCount === 0) postBootstrapStaffBlocked = true
    } catch (err: any) {
      if (err.message.includes('Only an owner can change a user role') || err.code === '42501') {
        postBootstrapStaffBlocked = true
      }
    }
    report(
      'Bootstrap path permanently closes once >= 1 owner exists (Post-bootstrap staff locked out)',
      postBootstrapStaffBlocked
    )
    await client.query('ROLLBACK')

    // Detect whether Phase 2 anonymous access (scripts/enable-anon-access.ts) is active on public.items
    const anonPolicyCheck = await client.query(
      `SELECT EXISTS (
         SELECT 1 FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'items' AND policyname = 'anon_items_select'
       ) AS has_anon_items_select;`
    )
    const isAnonAccessMode = anonPolicyCheck.rows[0]?.has_anon_items_select === true
    if (isAnonAccessMode) {
      console.log('    [Mode] Phase 2 anonymous access detected on public.items (see docs/SECURITY_ASSESSMENT.md).')
    }

    console.log('--- Case 1: Staff vs Owner direct SELECT on items table ---')
    // Test 1a: Staff direct SELECT on items (0 rows under RBAC, 1 row under Phase 2 anon access)
    await client.query('BEGIN')
    await setStaffContext()
    const staffSelect = await client.query(`SELECT * FROM items WHERE id = $1;`, [testItemId])
    if (isAnonAccessMode) {
      report(
        'Phase 2 anon access: direct SELECT on items allowed as documented',
        staffSelect.rows.length === 1,
        `anon_items_select active: returned ${staffSelect.rows.length} row(s) (see docs/SECURITY_ASSESSMENT.md)`
      )
    } else {
      report('Staff cannot SELECT directly from items table', staffSelect.rows.length === 0, `Returned ${staffSelect.rows.length} rows`)
    }
    await client.query('ROLLBACK')

    // Test 1b: Owner direct SELECT on items (must return 1 row with purchase_price)
    await client.query('BEGIN')
    await setOwnerContext()
    const ownerSelect = await client.query(`SELECT * FROM items WHERE id = $1;`, [testItemId])
    const ownerCanSeePurchase = ownerSelect.rows.length === 1 && Number(ownerSelect.rows[0].purchase_price) === 100000
    report('Owner can SELECT directly from items and see purchase_price', ownerCanSeePurchase, `purchase_price=${ownerSelect.rows[0]?.purchase_price}`)
    await client.query('ROLLBACK')


    console.log('\n--- Case 2: Staff view hides purchase_price column ---')
    // Test 2: Staff reading items_staff_view
    await client.query('BEGIN')
    await setStaffContext()
    let staffSawPurchasePrice = false
    try {
      const viewQuery = await client.query(`SELECT * FROM items_staff_view WHERE id = $1;`, [testItemId])
      staffSawPurchasePrice = 'purchase_price' in viewQuery.rows[0]
    } catch (e: any) {
      staffSawPurchasePrice = false
    }

    let purchaseColQueryFailed = false
    try {
      await client.query(`SELECT purchase_price FROM items_staff_view WHERE id = $1;`, [testItemId])
    } catch (err: any) {
      // Postgres error 42703 = column does not exist
      if (err.code === '42703') purchaseColQueryFailed = true
    }
    report('items_staff_view does NOT expose purchase_price', !staffSawPurchasePrice && purchaseColQueryFailed, 'Column does not exist on view')
    await client.query('ROLLBACK')


    console.log('\n--- Case 3: Staff vs Owner calling get_money_report() RPC ---')
    // Test 3a: Staff calling get_money_report()
    await client.query('BEGIN')
    await setStaffContext()
    let staffRpcBlocked = false
    try {
      await client.query(`SELECT get_money_report();`)
    } catch (err: any) {
      if (err.message.includes('Only owners can access the Money report')) {
        staffRpcBlocked = true
      }
    }
    report('Staff is blocked from calling get_money_report()', staffRpcBlocked, 'Raised access denied exception')
    await client.query('ROLLBACK')

    // Test 3b: Owner calling get_money_report()
    await client.query('BEGIN')
    await setOwnerContext()
    let ownerRpcAllowed = false
    try {
      const rpcResult = await client.query(`SELECT get_money_report();`)
      ownerRpcAllowed = rpcResult.rows.length === 1 && rpcResult.rows[0].get_money_report !== null
    } catch (e) {
      ownerRpcAllowed = false
    }
    report('Owner can successfully call get_money_report()', ownerRpcAllowed, 'JSON report returned')
    await client.query('ROLLBACK')


    console.log('\n--- Case 4: Role change protection (No user may self-promote to owner) ---')
    // Test 4a: Staff attempting to update profiles.role to owner
    await client.query('BEGIN')
    await setStaffContext()
    let staffRoleChangeBlocked = false
    try {
      const updateRes = await client.query(
        `UPDATE profiles SET role = $1 WHERE id = $2;`,
        ['owner', testStaffId]
      )
      if (updateRes.rowCount === 0) {
        staffRoleChangeBlocked = true
      }
    } catch (err: any) {
      if (err.message.includes('Only an owner can change a user role') || err.code === '42501') {
        staffRoleChangeBlocked = true
      }
    }
    report('Staff cannot change their own role to owner', staffRoleChangeBlocked, 'Blocked by RLS / trigger')
    await client.query('ROLLBACK')

    // Test 4b: Owner can update profiles role
    await client.query('BEGIN')
    await setOwnerContext()
    let ownerCanUpdateRole = false
    try {
      const updateRes = await client.query(
        `UPDATE profiles SET role = $1 WHERE id = $2;`,
        ['staff', testStaffId]
      )
      ownerCanUpdateRole = updateRes.rowCount === 1
    } catch (e) {
      ownerCanUpdateRole = false
    }
    report('Owner can update user roles in profiles', ownerCanUpdateRole, 'Updated 1 row')
    await client.query('ROLLBACK')


    console.log('\n--- Case 5: STRICT SOFT DELETE (Hard DELETE denied for BOTH Staff & Owner) ---')
    // Test 5a: Staff attempting hard DELETE on items
    await client.query('BEGIN')
    await setStaffContext()
    let staffHardDeleteBlocked = false
    try {
      const delRes = await client.query(`DELETE FROM items WHERE id = $1;`, [testItemId])
      staffHardDeleteBlocked = delRes.rowCount === 0
    } catch (e: any) {
      staffHardDeleteBlocked = true
    }
    report('Staff hard DELETE is denied', staffHardDeleteBlocked, 'Blocked by RLS / trigger')
    await client.query('ROLLBACK')

    // Test 5b: Owner attempting hard DELETE on items (must be rejected by trigger)
    await client.query('BEGIN')
    await setOwnerContext()
    let ownerHardDeleteBlocked = false
    try {
      await client.query(`DELETE FROM items WHERE id = $1;`, [testItemId])
    } catch (err: any) {
      if (err.message.includes('Hard DELETE is strictly prohibited')) {
        ownerHardDeleteBlocked = true
      }
    }
    report('Owner hard DELETE is denied (Strict Soft Delete)', ownerHardDeleteBlocked, 'Trigger trg_prevent_hard_delete raised exception')
    await client.query('ROLLBACK')

    // Test 5c: Owner soft delete (UPDATE deleted_at) is allowed
    await client.query('BEGIN')
    await setOwnerContext()
    let ownerSoftDeleteAllowed = false
    try {
      const softDelRes = await client.query(
        `UPDATE items SET deleted_at = NOW() WHERE id = $1;`,
        [testItemId]
      )
      ownerSoftDeleteAllowed = softDelRes.rowCount === 1
    } catch (e) {
      ownerSoftDeleteAllowed = false
    }
    report('Owner soft delete via deleted_at is allowed', ownerSoftDeleteAllowed, 'Updated deleted_at')
    await client.query('ROLLBACK')

    // Test 5d: Staff soft delete is blocked under RBAC (RLS 42501 or trigger), allowed under Phase 2 anon access
    await client.query('BEGIN')
    await setStaffContext()
    let staffSoftDeleteBlocked = false
    let staffSoftDeleteRowCount = 0
    try {
      const softDelRes = await client.query(
        `UPDATE items SET deleted_at = NOW() WHERE id = $1;`,
        [testItemId]
      )
      staffSoftDeleteRowCount = softDelRes.rowCount ?? 0
    } catch (err: any) {
      if (err.message.includes('Staff cannot delete items') || err.code === '42501') {
        staffSoftDeleteBlocked = true
      }
    }
    if (isAnonAccessMode) {
      report(
        'Phase 2 anon access: soft delete on items allowed as documented',
        staffSoftDeleteRowCount === 1,
        'anon_items_update + no-op trigger active (see docs/SECURITY_ASSESSMENT.md)'
      )
    } else {
      report('Staff soft delete is blocked', staffSoftDeleteBlocked, 'Blocked by RLS (42501) or trigger')
    }
    await client.query('ROLLBACK')


    console.log('\n--- Case 6: Price modification protection ---')
    // Test 6a: Staff attempting to edit rent prices
    await client.query('BEGIN')
    await setStaffContext()
    let staffPriceChangeBlocked = false
    let staffPriceChangeRowCount = 0
    try {
      const priceRes = await client.query(
        `UPDATE items SET daily_rent_price = $1 WHERE id = $2;`,
        [99999, testItemId]
      )
      staffPriceChangeRowCount = priceRes.rowCount ?? 0
    } catch (err: any) {
      if (err.message.includes('Staff cannot edit item prices')) {
        staffPriceChangeBlocked = true
      }
    }
    if (isAnonAccessMode) {
      report(
        'Phase 2 anon access: price edit on items allowed as documented',
        staffPriceChangeRowCount === 1,
        'no-op trg_prevent_staff_price_or_delete active (see docs/SECURITY_ASSESSMENT.md)'
      )
    } else {
      report('Staff cannot edit daily_rent_price or late fees', staffPriceChangeBlocked, 'Trigger rejected price modification')
    }
    await client.query('ROLLBACK')

    // Test 6b: Owner can edit rent prices
    await client.query('BEGIN')
    await setOwnerContext()
    let ownerCanEditPrice = false
    try {
      const updatePriceRes = await client.query(
        `UPDATE items SET daily_rent_price = $1 WHERE id = $2;`,
        [25000, testItemId]
      )
      ownerCanEditPrice = updatePriceRes.rowCount === 1
    } catch (e) {
      ownerCanEditPrice = false
    }
    report('Owner can successfully edit item prices', ownerCanEditPrice, 'Price updated to 25,000')
    await client.query('ROLLBACK')

    console.log('\n================================================================')
    console.log(`SECURITY SUITE SUMMARY: ${passedCases} Passed, ${failedCases} Failed, ${skippedCases} Skipped / Not Verified (${totalCases} Total)`)
    console.log('================================================================\n')

    if (failedCases > 0 || skippedCases > 0) {
      if (skippedCases > 0) {
        console.error('❌ SUITE NOT READY: Required security test(s) were SKIPPED / NOT VERIFIED.')
      }
      if (failedCases > 0) {
        console.error('❌ SUITE FAILED: Security test failure(s) detected.')
      }
      process.exitCode = 1
    }
  } catch (error) {
    console.error('\n❌ Security test runner failure:', error)
    process.exitCode = 1
  } finally {
    // Guaranteed final cleanup with audited trigger protection
    try {
      const finalCleanupSuccess = await executeSafeCleanup('final')
      if (!finalCleanupSuccess) {
        console.error('❌ Critical: Final test fixture cleanup failed. Database state may require administrative review.')
        process.exitCode = 1
      }
    } catch (e: any) {
      console.error('❌ Unexpected error in final cleanup handler:', e.message || e)
      process.exitCode = 1
    } finally {
      await client.end()
    }
  }
}

runSecurityTests()
