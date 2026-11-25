import { Client } from 'pg'
import * as fs from 'fs'
import * as path from 'path'

async function main() {
  console.log('--- APPLYING SEED DATA TO LOCAL POSTGRESQL ---')
  const seedPath = path.resolve(__dirname, '../supabase/seed/seed.sql')
  const seedSql = fs.readFileSync(seedPath, 'utf8')

  const client = new Client('postgresql://postgres:postgres@127.0.0.1:55422/postgres')
  await client.connect()

  try {
    await client.query('BEGIN')
    await client.query(seedSql)
    await client.query('COMMIT')
    console.log('Seed SQL executed successfully and transaction committed.')
  } catch (err: any) {
    await client.query('ROLLBACK')
    console.error('Seed application failed (transaction rolled back):', err.message)
    process.exit(1)
  }

  // Verify counts
  const tables = ['customers', 'items', 'sets', 'set_items', 'rentals', 'rental_items', 'payments', 'repairs']
  console.log('\n--- VERIFYING SEEDED ROW COUNTS ---')
  for (const t of tables) {
    const res = await client.query(`SELECT count(*) FROM public.${t}`)
    console.log(`- ${t}: ${res.rows[0].count} rows`)
  }

  await client.end()
}

main().catch(console.error)
