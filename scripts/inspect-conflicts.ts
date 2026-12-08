import { Client } from 'pg';
import { requireDatabaseUrl } from './env-loader';

async function main() {
  const c = new Client({ connectionString: requireDatabaseUrl() });
  await c.connect();
  const res = await c.query(`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'offline_conflicts'
    ORDER BY ordinal_position;
  `);
  for (const r of res.rows) {
    console.log(`${r.column_name}: ${r.data_type} (nullable: ${r.is_nullable})`);
  }
  await c.end();
}

main().catch(console.error);
