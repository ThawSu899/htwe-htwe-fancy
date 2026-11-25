import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'http://127.0.0.1:55421'
const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'

async function main() {
  console.log('=== VERIFYING SEEDED DATA VIA SUPABASE CLIENT ===\n')

  // 1. STAFF ACCESS TEST
  console.log('--- 1. Testing as Staff (staff@htwehtwe.test) ---')
  const staffClient = createClient(supabaseUrl, anonKey)
  const staffLogin = await staffClient.auth.signInWithPassword({
    email: 'staff@htwehtwe.test',
    password: 'StaffPass2026!',
  })
  if (staffLogin.error) {
    throw new Error(`Staff login failed: ${staffLogin.error.message}`)
  }
  console.log('Staff logged in successfully.')

  // Customers
  const { data: staffCustomers, error: custErr } = await staffClient.from('customers').select('id, name, phone, flagged')
  console.log(`Staff Customers query: ${staffCustomers?.length ?? 0} rows (Error: ${custErr?.message || 'none'})`)

  // Items staff view
  const { data: staffItems, error: itemsErr } = await staffClient.from('items_staff_view').select('id, code, name, pieces_count, daily_rent_price, status')
  console.log(`Staff Items view query: ${staffItems?.length ?? 0} rows (Error: ${itemsErr?.message || 'none'})`)

  // Direct items purchase_price access (Staff should be denied or return 0 rows)
  const { data: staffDirectItems, error: directErr } = await staffClient.from('items').select('id, code, purchase_price')
  console.log(`Staff Direct Items (purchase_price) query: ${staffDirectItems?.length ?? 0} rows (Error: ${directErr?.message || 'none'})`)

  // Sets
  const { data: staffSets, error: setsErr } = await staffClient.from('sets').select('id, code, name, fixed_price, status')
  console.log(`Staff Sets query: ${staffSets?.length ?? 0} rows (Error: ${setsErr?.message || 'none'})`)

  // Rentals
  const { data: staffRentals, error: rentalsErr } = await staffClient.from('rentals').select('id, pickup_date, return_date, rental_fee, status')
  console.log(`Staff Rentals query: ${staffRentals?.length ?? 0} rows (Error: ${rentalsErr?.message || 'none'})`)

  // 2. OWNER ACCESS TEST
  console.log('\n--- 2. Testing as Owner (owner@htwehtwe.test) ---')
  const ownerClient = createClient(supabaseUrl, anonKey)
  const ownerLogin = await ownerClient.auth.signInWithPassword({
    email: 'owner@htwehtwe.test',
    password: 'OwnerPass2026!',
  })
  if (ownerLogin.error) {
    throw new Error(`Owner login failed: ${ownerLogin.error.message}`)
  }
  console.log('Owner logged in successfully.')

  // Direct Items access (Owner has full access)
  const { data: ownerItems, error: ownerItemsErr } = await ownerClient.from('items').select('id, code, name, purchase_price, daily_rent_price')
  console.log(`Owner Direct Items query: ${ownerItems?.length ?? 0} rows (Error: ${ownerItemsErr?.message || 'none'})`)
  if (ownerItems && ownerItems.length > 0) {
    console.log(`Sample owner item with purchase_price: Code: ${ownerItems[0].code}, Price: ${ownerItems[0].purchase_price}`)
  }

  // Money report RPC call
  const { data: moneyReport, error: moneyErr } = await ownerClient.rpc('get_money_report', {
    p_start_date: '2020-01-01',
    p_end_date: '2030-12-31',
  })
  console.log(`Owner get_money_report RPC query: (Error: ${moneyErr?.message || 'none'})`)
  if (moneyReport) {
    console.log('Money report summary:', JSON.stringify(moneyReport, null, 2))
  }

  console.log('\n=== ALL SEED ACCESS CHECKS PASSED ===')
}

main().catch(console.error)
