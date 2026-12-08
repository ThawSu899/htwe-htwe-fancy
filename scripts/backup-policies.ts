import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import { redactDatabaseUrl, requireDatabaseUrl } from './env-loader';

async function main() {
  const dbUrl = requireDatabaseUrl();
  const client = new Client({
    connectionString: dbUrl,
  });

  await client.connect();
  console.log(`Connected to PostgreSQL: ${redactDatabaseUrl(dbUrl)}`);

  // 1. Fetch all policies in public schema
  const polRes = await client.query(`
    SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
    ORDER BY tablename, policyname;
  `);

  // 2. Fetch definition of get_owner_financial_dashboard
  const funcRes = await client.query(`
    SELECT routine_name, routine_definition
    FROM information_schema.routines
    WHERE routine_schema = 'public' AND routine_name = 'get_owner_financial_dashboard';
  `);

  // 3. Fetch triggers on items and other tables
  const trigRes = await client.query(`
    SELECT event_object_table, trigger_name, action_statement
    FROM information_schema.triggers
    WHERE trigger_schema = 'public';
  `);

  const backupData = {
    timestamp: new Date().toISOString(),
    policies: polRes.rows,
    functions: funcRes.rows,
    triggers: trigRes.rows,
  };

  const backupDir = path.resolve('backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const backupFile = path.join(backupDir, 'policies_pre_anon.json');
  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2));
  console.log(`Successfully backed up ${polRes.rows.length} policies to ${backupFile}`);

  console.log('\n--- Current Policies ---');
  for (const row of polRes.rows) {
    console.log(`Table: ${row.tablename} | Policy: ${row.policyname} | Roles: ${row.roles} | Cmd: ${row.cmd}`);
  }

  if (funcRes.rows.length > 0) {
    console.log('\n--- get_owner_financial_dashboard definition ---');
    console.log(funcRes.rows[0].routine_definition);
  }

  await client.end();
}

main().catch((err) => {
  console.error('Error backing up policies:', err);
  process.exit(1);
});
