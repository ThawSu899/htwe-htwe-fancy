import { createClient } from '@supabase/supabase-js';
import { requireSupabaseApiConfig } from './env-loader';

const { supabaseUrl: SUPABASE_URL, anonKey } = requireSupabaseApiConfig();

async function runVerification() {
  console.log('=== VERIFYING ANONYMOUS OPERATIONS & DB CONSTRAINTS ===\n');

  const supabase = createClient(SUPABASE_URL, anonKey, {
    auth: { persistSession: false },
  });

  let passCount = 0;
  let totalCount = 0;

  function assert(condition: boolean, msg: string) {
    totalCount++;
    if (condition) {
      console.log(`[PASS] ${msg}`);
      passCount++;
    } else {
      console.error(`[FAIL] ${msg}`);
      throw new Error(`Assertion failed: ${msg}`);
    }
  }

  // 1. SELECT items
  const { data: items, error: selectErr } = await supabase.from('items').select('*').limit(5);
  assert(!selectErr && Array.isArray(items), 'Anonymous user can SELECT from items');

  // 2. INSERT item
  const testCode = `TEST-${Date.now().toString().slice(-6)}`;
  const { data: newItem, error: insertErr } = await supabase.from('items').insert({
    code: testCode,
    name: 'Anon Test Jewelry',
    daily_rent_price: 25000,
    purchase_price: 300000,
    late_fee_per_day: 0,
    status: 'available',
    pieces_count: 1,
  }).select().single();
  assert(!insertErr && newItem?.id, `Anonymous user can INSERT item with prices (code: ${testCode})`);

  // 3. CHECK CONSTRAINT chk_items_late_fee_zero
  const { error: lateFeeErr } = await supabase.from('items').insert({
    code: `FAIL-${Date.now().toString().slice(-6)}`,
    name: 'Late Fee Test',
    daily_rent_price: 25000,
    purchase_price: 300000,
    late_fee_per_day: 5000, // Violates constraint
    status: 'available',
    pieces_count: 1,
  });
  assert(Boolean(lateFeeErr), 'CHECK constraint chk_items_late_fee_zero blocks late_fee_per_day > 0');

  // 4. UPDATE item price
  const { error: updatePriceErr } = await supabase.from('items').update({
    daily_rent_price: 28000,
  }).eq('id', newItem.id);
  assert(!updatePriceErr, 'Anonymous user can UPDATE daily_rent_price');

  // 5. Hard delete prevention trigger
  const { error: hardDeleteErr } = await supabase.from('items').delete().eq('id', newItem.id);
  assert(Boolean(hardDeleteErr), 'Trigger trg_prevent_hard_delete blocks hard DELETE on items');

  // 6. Soft delete item
  const { error: softDeleteErr } = await supabase.from('items').update({
    deleted_at: new Date().toISOString(),
  }).eq('id', newItem.id);
  assert(!softDeleteErr, 'Anonymous user can soft-delete item');

  // 7. Permanent Damaged Trigger
  const damagedCode = `DMG-${Date.now().toString().slice(-6)}`;
  const { data: damagedItem } = await supabase.from('items').insert({
    code: damagedCode,
    name: 'Damaged Test Item',
    daily_rent_price: 15000,
    purchase_price: 150000,
    late_fee_per_day: 0,
    status: 'damaged',
    pieces_count: 1,
  }).select().single();

  const { error: restoreDamagedErr } = await supabase.from('items').update({
    status: 'available',
  }).eq('id', damagedItem.id);
  assert(Boolean(restoreDamagedErr), 'Trigger trg_enforce_permanent_damaged blocks restoring damaged item to available');

  // Clean up damaged test item via soft delete
  await supabase.from('items').update({ deleted_at: new Date().toISOString() }).eq('id', damagedItem.id);

  // 8. Create Customer
  const custPhone = `0999${Date.now().toString().slice(-7)}`;
  const { data: newCust, error: custErr } = await supabase.from('customers').insert({
    name: 'Test Customer',
    phone: custPhone,
  }).select().single();
  assert(!custErr && newCust?.id, 'Anonymous user can INSERT customer');

  // 9. Create Rental with deposit_amount = 0
  const today = new Date().toISOString().split('T')[0];
  const { data: newRental, error: rentalErr } = await supabase.from('rentals').insert({
    customer_id: newCust.id,
    rental_fee: 50000,
    deposit_amount: 0,
    pickup_date: today,
    return_date: today,
    status: 'booked',
    idempotency_key: `idem-${Date.now()}`,
  }).select().single();
  assert(!rentalErr && newRental?.id, 'Anonymous user can INSERT rental with deposit_amount = 0');

  // 10. CHECK CONSTRAINT chk_rental_deposit_zero
  const { error: rentalDepositErr } = await supabase.from('rentals').insert({
    customer_id: newCust.id,
    rental_fee: 50000,
    deposit_amount: 10000, // Violates constraint
    pickup_date: today,
    return_date: today,
    status: 'booked',
  });
  assert(Boolean(rentalDepositErr), 'CHECK constraint chk_rental_deposit_zero blocks deposit_amount > 0');

  // 11. Create Payment with cash
  const { data: newPayment, error: paymentErr } = await supabase.from('payments').insert({
    rental_id: newRental.id,
    amount: 50000,
    payment_method: 'cash',
    type: 'advance',
    idempotency_key: `pay-${Date.now()}`,
  }).select().single();
  assert(!paymentErr && newPayment?.id, 'Anonymous user can INSERT cash payment');

  // 12. CHECK CONSTRAINT chk_cash_only
  const { error: nonCashErr } = await supabase.from('payments').insert({
    rental_id: newRental.id,
    amount: 10000,
    payment_method: 'kpay', // Violates constraint
    type: 'advance',
  });
  assert(Boolean(nonCashErr), 'CHECK constraint chk_cash_only blocks non-cash payments');

  // 13. CHECK CONSTRAINT chk_payments_no_deposits
  const { error: depositPaymentErr } = await supabase.from('payments').insert({
    rental_id: newRental.id,
    amount: 10000,
    payment_method: 'cash',
    type: 'deposit_in', // Violates constraint
  });
  assert(Boolean(depositPaymentErr), 'CHECK constraint chk_payments_no_deposits blocks deposit payments');

  // 14. RPC get_owner_financial_dashboard
  const { data: dash, error: dashErr } = await supabase.rpc('get_owner_financial_dashboard', {
    p_start_date: '2020-01-01',
    p_end_date: '2030-01-01',
  });
  assert(!dashErr && dash?.financials, 'Anonymous user can execute get_owner_financial_dashboard RPC');

  console.log(`\n=== ALL ${passCount}/${totalCount} OPERATIONS AND DB CONSTRAINTS VERIFIED SUCCESSFULLY ===\n`);
}

runVerification().catch((err) => {
  console.error('\nVerification failed:', err);
  process.exit(1);
});
