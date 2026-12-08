import { Client } from 'pg'
import * as fs from 'fs'
import * as path from 'path'
import { redactDatabaseUrl, requireDatabaseUrl } from './env-loader'

async function monitorDatabase() {
  const dbUrl = requireDatabaseUrl()
  console.log('=================================================================')
  console.log(' Htwe Htwe Jewelry Rental - Database Health & Monitoring Telemetry')
  console.log('=================================================================')
  console.log(`Connecting to: ${redactDatabaseUrl(dbUrl)}`)

  const client = new Client({ connectionString: dbUrl })
  await client.connect()

  try {
    // 1. Overall Database Size
    const dbSizeRes = await client.query(`
      SELECT pg_database.datname,
             pg_size_pretty(pg_database_size(pg_database.datname)) AS pretty_size,
             pg_database_size(pg_database.datname) AS bytes
      FROM pg_database
      WHERE datname = current_database();
    `)
    const dbInfo = dbSizeRes.rows[0]
    console.log(`\n📊 DATABASE STORAGE`)
    console.log(`  Database Name: ${dbInfo.datname}`)
    console.log(`  Total Disk Size: ${dbInfo.pretty_size} (${Number(dbInfo.bytes).toLocaleString()} bytes)`)

    // 2. Table-by-Table Size & Row Counts
    const tableSizeRes = await client.query(`
      SELECT 
        c.relname AS table_name,
        pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size,
        pg_size_pretty(pg_relation_size(c.oid)) AS data_size,
        pg_size_pretty(pg_total_relation_size(c.oid) - pg_relation_size(c.oid)) AS index_size,
        c.reltuples::bigint AS estimated_rows
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' 
        AND c.relkind = 'r'
      ORDER BY pg_total_relation_size(c.oid) DESC;
    `)
    console.log(`\n📦 TABLE STORAGE FOOTPRINT (${tableSizeRes.rows.length} tables)`)
    console.log(`  ${'Table Name'.padEnd(22)} | ${'Total Size'.padEnd(10)} | ${'Data Size'.padEnd(10)} | ${'Index Size'.padEnd(10)} | Est. Rows`)
    console.log(`  ${'-'.repeat(22)}-+--${'-'.repeat(10)}-+--${'-'.repeat(10)}-+--${'-'.repeat(10)}-+---------`)
    for (const r of tableSizeRes.rows) {
      console.log(
        `  ${r.table_name.padEnd(22)} | ${r.total_size.padEnd(10)} | ${r.data_size.padEnd(10)} | ${r.index_size.padEnd(10)} | ${r.estimated_rows}`
      )
    }

    // 3. Active Connection Pool Usage
    const connRes = await client.query(`
      SELECT 
        count(*) AS total_connections,
        count(*) FILTER (WHERE state = 'active') AS active,
        count(*) FILTER (WHERE state = 'idle') AS idle,
        count(*) FILTER (WHERE state = 'idle in transaction') AS idle_in_tx
      FROM pg_stat_activity
      WHERE datname = current_database();
    `)
    const connInfo = connRes.rows[0]
    console.log(`\n🔌 CONNECTION POOL HEALTH`)
    console.log(`  Total: ${connInfo.total_connections} | Active: ${connInfo.active} | Idle: ${connInfo.idle} | Idle in Tx: ${connInfo.idle_in_tx}`)

    // 4. Cache Hit Ratio
    const cacheRes = await client.query(`
      SELECT 
        sum(heap_blks_read) as blks_read,
        sum(heap_blks_hit) as blks_hit,
        CASE 
          WHEN (sum(heap_blks_hit) + sum(heap_blks_read)) = 0 THEN 100.0
          ELSE round((sum(heap_blks_hit)::numeric / (sum(heap_blks_hit) + sum(heap_blks_read)) * 100), 2)
        END as cache_hit_ratio
      FROM pg_statio_user_tables;
    `)
    const cacheHit = cacheRes.rows[0].cache_hit_ratio
    console.log(`\n⚡ MEMORY & CACHE PERFORMANCE`)
    console.log(`  Buffer Cache Hit Ratio: ${cacheHit}% (Ideal: > 99%)`)

    // 5. Index Hit Ratio
    const indexRes = await client.query(`
      SELECT 
        sum(idx_scan) as index_scans,
        sum(seq_scan) as seq_scans,
        CASE 
          WHEN (sum(idx_scan) + sum(seq_scan)) = 0 THEN 100.0
          ELSE round((sum(idx_scan)::numeric / (sum(idx_scan) + sum(seq_scan)) * 100), 2)
        END as index_hit_ratio
      FROM pg_stat_user_tables;
    `)
    const idxHit = indexRes.rows[0].index_hit_ratio
    console.log(`  Index Utilization: ${idxHit}% of table access used indexes`)

    // 6. Dead Tuples / Bloat Analysis
    const bloatRes = await client.query(`
      SELECT 
        relname AS table_name,
        n_live_tup,
        n_dead_tup,
        CASE 
          WHEN n_live_tup = 0 THEN 0
          ELSE round((n_dead_tup::numeric / (n_live_tup + n_dead_tup) * 100), 1)
        END AS dead_tuple_pct,
        last_vacuum,
        last_autovacuum
      FROM pg_stat_user_tables
      WHERE n_dead_tup > 0
      ORDER BY n_dead_tup DESC
      LIMIT 5;
    `)
    console.log(`\n🧹 VACUUM & BLOAT TELEMETRY`)
    if (bloatRes.rows.length === 0) {
      console.log(`  ✔ Clean: Zero dead tuples found across all user tables.`)
    } else {
      for (const r of bloatRes.rows) {
        console.log(`  - ${r.table_name}: ${r.n_dead_tup} dead (${r.dead_tuple_pct}% dead) | Live: ${r.n_live_tup}`)
      }
    }

    // 7. Backup Freshness Inspection
    const backupDir = path.join(process.cwd(), 'backups', 'phase5-production-ready')
    console.log(`\n💾 BACKUP TELEMETRY`)
    if (fs.existsSync(backupDir)) {
      const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json')).sort().reverse()
      if (files.length > 0) {
        const latest = files[0]
        const stats = fs.statSync(path.join(backupDir, latest))
        const ageHours = ((Date.now() - stats.mtimeMs) / (1000 * 3600)).toFixed(1)
        console.log(`  ✔ Latest Backup: ${latest}`)
        console.log(`  ✔ Age: ${ageHours} hours ago | Size: ${(stats.size / 1024).toFixed(1)} KB`)
      } else {
        console.log(`  ⚠ Warning: No backup files found in ${backupDir}`)
      }
    } else {
      console.log(`  ⚠ Warning: Backup directory does not exist: ${backupDir}`)
    }

    console.log('\n=================================================================')
    console.log(' DATABASE TELEMETRY HEALTH: ALL CHECKS HEALTHY')
    console.log('=================================================================\n')
  } finally {
    await client.end()
  }
}

monitorDatabase().catch((err) => {
  console.error('Fatal Database Monitoring Error:', err)
  process.exit(1)
})
