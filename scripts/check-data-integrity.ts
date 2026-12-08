import { Client } from 'pg'
import { redactDatabaseUrl, requireDatabaseUrl } from './env-loader'

interface CheckResult {
  category: string
  name: string
  status: 'PASS' | 'WARN' | 'FAIL'
  details: string
}

async function runIntegrityChecks() {
  const dbUrl = requireDatabaseUrl()
  console.log('=================================================================')
  console.log(' Htwe Htwe Jewelry Rental - Data Integrity & Diagnostic Suite')
  console.log('=================================================================')
  console.log(`Target Database: ${redactDatabaseUrl(dbUrl)}`)

  const client = new Client({ connectionString: dbUrl })
  await client.connect()

  const results: CheckResult[] = []

  function report(res: CheckResult) {
    results.push(res)
    const icon = res.status === 'PASS' ? '✔' : res.status === 'WARN' ? '⚠' : '✖'
    console.log(`[${icon} ${res.status}] ${res.category} :: ${res.name}`)
    if (res.details) {
      console.log(`       ${res.details}`)
    }
  }

  try {
    // -------------------------------------------------------------------------
    // 1. PAYMENT INTEGRITY
    // -------------------------------------------------------------------------
    // 1.1 Duplicate idempotency keys
    const dupKeys = await client.query(`
      SELECT idempotency_key, count(*) 
      FROM public.payments 
      WHERE idempotency_key IS NOT NULL 
      GROUP BY idempotency_key 
      HAVING count(*) > 1;
    `)
    report({
      category: 'Payments',
      name: 'Duplicate Idempotency Key Prevention',
      status: dupKeys.rows.length === 0 ? 'PASS' : 'FAIL',
      details: dupKeys.rows.length === 0
        ? 'All payment idempotency keys are unique.'
        : `Found ${dupKeys.rows.length} duplicate idempotency keys!`,
    })

    // 1.2 Non-positive payment amounts
    const invalidAmounts = await client.query(`
      SELECT count(*) as count 
      FROM public.payments 
      WHERE amount <= 0;
    `)
    report({
      category: 'Payments',
      name: 'Positive Payment Amounts (amount > 0)',
      status: Number(invalidAmounts.rows[0].count) === 0 ? 'PASS' : 'FAIL',
      details: Number(invalidAmounts.rows[0].count) === 0
        ? 'All payment amounts are strictly positive.'
        : `Found ${invalidAmounts.rows[0].count} payments with non-positive amounts!`,
    })

    // 1.3 Over-payment calculation check
    const overpaidRentals = await client.query(`
      SELECT r.id, r.rental_fee, COALESCE(sum(p.amount), 0) as total_paid
      FROM public.rentals r
      JOIN public.payments p ON p.rental_id = r.id AND p.deleted_at IS NULL
      WHERE r.deleted_at IS NULL AND p.type IN ('advance', 'balance')
      GROUP BY r.id, r.rental_fee
      HAVING sum(p.amount) > r.rental_fee + 1;
    `)
    report({
      category: 'Payments',
      name: 'Rental Payment Bounds (total_paid <= rental_fee)',
      status: overpaidRentals.rows.length === 0 ? 'PASS' : 'WARN',
      details: overpaidRentals.rows.length === 0
        ? 'No overpaid rentals detected.'
        : `Found ${overpaidRentals.rows.length} rentals with payments exceeding rental fee.`,
    })

    // -------------------------------------------------------------------------
    // 2. RENTAL & RENTAL-ITEM CONSISTENCY
    // -------------------------------------------------------------------------
    // 2.1 Orphaned rental_items (referencing non-existent rentals)
    const orphanedRentalItems = await client.query(`
      SELECT count(*) as count 
      FROM public.rental_items ri
      LEFT JOIN public.rentals r ON ri.rental_id = r.id
      WHERE r.id IS NULL;
    `)
    report({
      category: 'Rentals',
      name: 'Orphaned Rental Items (FK to Rentals)',
      status: Number(orphanedRentalItems.rows[0].count) === 0 ? 'PASS' : 'FAIL',
      details: Number(orphanedRentalItems.rows[0].count) === 0
        ? 'All rental_items belong to a valid parent rental.'
        : `Found ${orphanedRentalItems.rows[0].count} orphaned rental_items!`,
    })

    // 2.2 Orphaned rental_items referencing non-existent physical items
    const orphanedItemRefs = await client.query(`
      SELECT count(*) as count 
      FROM public.rental_items ri
      LEFT JOIN public.items i ON ri.item_id = i.id
      WHERE i.id IS NULL;
    `)
    report({
      category: 'Rentals',
      name: 'Rental Items Physical Item Linkage (FK to Items)',
      status: Number(orphanedItemRefs.rows[0].count) === 0 ? 'PASS' : 'FAIL',
      details: Number(orphanedItemRefs.rows[0].count) === 0
        ? 'All rental_items link to existing inventory items.'
        : `Found ${orphanedItemRefs.rows[0].count} rental_items referencing non-existent items!`,
    })

    // 2.3 Active rentals with zero rental_items
    const emptyRentals = await client.query(`
      SELECT count(*) as count 
      FROM public.rentals r
      LEFT JOIN public.rental_items ri ON ri.rental_id = r.id
      WHERE r.deleted_at IS NULL 
        AND r.status IN ('booked', 'picked_up') 
        AND ri.id IS NULL;
    `)
    report({
      category: 'Rentals',
      name: 'Active Rentals Contain Line Items',
      status: Number(emptyRentals.rows[0].count) === 0 ? 'PASS' : 'WARN',
      details: Number(emptyRentals.rows[0].count) === 0
        ? 'All active bookings have associated jewelry pieces.'
        : `Found ${emptyRentals.rows[0].count} active rentals with no rental_items.`,
    })

    // -------------------------------------------------------------------------
    // 3. INVENTORY STATUS CONSISTENCY
    // -------------------------------------------------------------------------
    // 3.1 Items marked 'rented' but no picked_up rental exists
    const phantomRented = await client.query(`
      SELECT count(*) as count 
      FROM public.items i
      WHERE i.status = 'rented' 
        AND i.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.rental_items ri
          JOIN public.rentals r ON ri.rental_id = r.id
          WHERE ri.item_id = i.id 
            AND r.status = 'picked_up' 
            AND ri.is_active = true
            AND r.deleted_at IS NULL
        );
    `)
    report({
      category: 'Inventory',
      name: 'Rented Status Synchronized With Active Pickups',
      status: Number(phantomRented.rows[0].count) === 0 ? 'PASS' : 'WARN',
      details: Number(phantomRented.rows[0].count) === 0
        ? 'All items with "rented" status match live picked_up bookings.'
        : `Found ${phantomRented.rows[0].count} items marked "rented" without active picked_up rental.`,
    })

    // 3.2 Permanently damaged items integrity
    const damagedItemRentals = await client.query(`
      SELECT count(*) as count 
      FROM public.rental_items ri
      JOIN public.items i ON ri.item_id = i.id
      JOIN public.rentals r ON ri.rental_id = r.id
      WHERE i.status = 'damaged' 
        AND r.status IN ('booked', 'picked_up')
        AND r.deleted_at IS NULL;
    `)
    report({
      category: 'Inventory',
      name: 'Damaged Items Excluded from Active Rentals',
      status: Number(damagedItemRentals.rows[0].count) === 0 ? 'PASS' : 'FAIL',
      details: Number(damagedItemRentals.rows[0].count) === 0
        ? 'Zero damaged items are currently booked or rented.'
        : `Found ${damagedItemRentals.rows[0].count} active rentals containing damaged items!`,
    })

    // -------------------------------------------------------------------------
    // 4. SET & COMPONENT CONSISTENCY
    // -------------------------------------------------------------------------
    // 4.1 Physical item in multiple active sets
    const multiSetItems = await client.query(`
      SELECT item_id, count(*) as set_count 
      FROM public.set_items si
      JOIN public.sets s ON si.set_id = s.id
      WHERE s.deleted_at IS NULL
      GROUP BY item_id 
      HAVING count(*) > 1;
    `)
    report({
      category: 'Sets',
      name: 'Single Set Uniqueness per Item (uq_physical_item_single_set)',
      status: multiSetItems.rows.length === 0 ? 'PASS' : 'FAIL',
      details: multiSetItems.rows.length === 0
        ? 'Zero items belong to multiple active jewelry sets.'
        : `Found ${multiSetItems.rows.length} items assigned to more than one active set!`,
    })

    // 4.2 Orphaned set items
    const orphanedSetItems = await client.query(`
      SELECT count(*) as count 
      FROM public.set_items si
      LEFT JOIN public.sets s ON si.set_id = s.id
      WHERE s.id IS NULL;
    `)
    report({
      category: 'Sets',
      name: 'Set Items Linked to Valid Parent Set',
      status: Number(orphanedSetItems.rows[0].count) === 0 ? 'PASS' : 'FAIL',
      details: Number(orphanedSetItems.rows[0].count) === 0
        ? 'All set_items link to valid parent sets.'
        : `Found ${orphanedSetItems.rows[0].count} orphaned set_items!`,
    })

    // -------------------------------------------------------------------------
    // 5. CUSTOMER & RENTAL INTEGRITY
    // -------------------------------------------------------------------------
    const orphanedCustRentals = await client.query(`
      SELECT count(*) as count 
      FROM public.rentals r
      LEFT JOIN public.customers c ON r.customer_id = c.id
      WHERE c.id IS NULL;
    `)
    report({
      category: 'Customers',
      name: 'Customer FK Integrity on Rentals',
      status: Number(orphanedCustRentals.rows[0].count) === 0 ? 'PASS' : 'FAIL',
      details: Number(orphanedCustRentals.rows[0].count) === 0
        ? 'All rentals reference a valid customer profile.'
        : `Found ${orphanedCustRentals.rows[0].count} rentals with missing customer profiles!`,
    })

    // -------------------------------------------------------------------------
    // 6. OFFLINE CONFLICTS INTEGRITY
    // -------------------------------------------------------------------------
    const activeConflicts = await client.query(`
      SELECT count(*) as count 
      FROM public.offline_conflicts 
      WHERE status = 'pending';
    `)
    report({
      category: 'Offline Sync',
      name: 'Offline Pending Conflicts Inventory',
      status: 'PASS',
      details: `Current pending conflict count: ${activeConflicts.rows[0].count} (Awaiting staff resolution).`,
    })

    // -------------------------------------------------------------------------
    // 7. AUDIT LOG COMPLETENESS
    // -------------------------------------------------------------------------
    const auditCount = await client.query(`
      SELECT count(*) as count, 
             count(DISTINCT table_name) as distinct_tables 
      FROM public.audit_log;
    `)
    const aRow = auditCount.rows[0]
    report({
      category: 'Audit Log',
      name: 'Audit Trail Telemetry Presence',
      status: Number(aRow.count) > 0 ? 'PASS' : 'WARN',
      details: `Recorded ${aRow.count} audit operations across ${aRow.distinct_tables} database tables.`,
    })

    console.log('\n=================================================================')
    const passCount = results.filter((r) => r.status === 'PASS').length
    const warnCount = results.filter((r) => r.status === 'WARN').length
    const failCount = results.filter((r) => r.status === 'FAIL').length
    console.log(`INTEGRITY AUDIT SUMMARY: TOTAL ${results.length} | PASSED: ${passCount} | WARN: ${warnCount} | FAILED: ${failCount}`)
    console.log('=================================================================\n')
  } finally {
    await client.end()
  }
}

runIntegrityChecks().catch((err) => {
  console.error('Fatal Data Integrity Suite Error:', err)
  process.exit(1)
})
