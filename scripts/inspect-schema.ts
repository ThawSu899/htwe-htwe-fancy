import { Client } from 'pg'
import { requireDatabaseUrl } from './env-loader'

async function inspect() {
  const c = new Client(requireDatabaseUrl())
  await c.connect()
  const tables = ['items', 'sets', 'set_items', 'rentals', 'rental_items', 'payments', 'customers']
  for (const t of tables) {
    const r = await c.query(
      `SELECT column_name, data_type, is_nullable, column_default 
       FROM information_schema.columns 
       WHERE table_schema = 'public' AND table_name = $1 
       ORDER BY ordinal_position`,
      [t]
    )
    console.log(`\n--- TABLE: ${t} ---`)
    r.rows.forEach((col) => {
      console.log(`  ${col.column_name}: ${col.data_type} (null: ${col.is_nullable}, def: ${col.column_default})`)
    })
  }

  // Also inspect constraints
  const constr = await c.query(
    `SELECT conname, conrelid::regclass as table_name, pg_get_constraintdef(oid) as definition
     FROM pg_constraint
     WHERE connamespace = 'public'::regnamespace
     ORDER BY conrelid::regclass::text, conname`
  )
  console.log('\n--- CONSTRAINTS ---')
  constr.rows.forEach((cs) => {
    console.log(`  ${cs.table_name}.${cs.conname}: ${cs.definition}`)
  })

  await c.end()
}

inspect().catch(console.error)
