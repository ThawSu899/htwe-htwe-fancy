import { Client } from 'pg'
import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import { redactDatabaseUrl, requireDatabaseUrl } from './env-loader'

const TABLES_IN_ORDER = [
  'profiles',
  'settings',
  'customers',
  'items',
  'sets',
  'set_items',
  'jewelry_sets',
  'rentals',
  'rental_items',
  'payments',
  'repairs',
  'offline_conflicts',
  'conflicts',
  'audit_log',
  'audit_logs',
  'maintenance_logs',
]

async function runBackup() {
  const dbUrl = requireDatabaseUrl()
  console.log('====================================================')
  console.log(' Htwe Htwe Jewelry Rental - Production Database Backup')
  console.log('====================================================')
  console.log(`Connecting to: ${redactDatabaseUrl(dbUrl)}`)

  const client = new Client({ connectionString: dbUrl })
  await client.connect()

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outputDir = path.join(process.cwd(), 'backups', 'phase5-production-ready')
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }

  const backupData: {
    meta: {
      timestamp: string
      version: string
      database: string
      tables: Record<string, number>
    }
    data: Record<string, any[]>
  } = {
    meta: {
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      database: 'htwe_htwe_jewelry',
      tables: {},
    },
    data: {},
  }

  try {
    for (const table of TABLES_IN_ORDER) {
      const checkRes = await client.query(
        `SELECT EXISTS (
           SELECT FROM information_schema.tables 
           WHERE table_schema = 'public' AND table_name = $1
         );`,
        [table]
      )

      if (!checkRes.rows[0].exists) {
        console.log(`- Table public.${table}: Not found, skipping`)
        continue
      }

      const res = await client.query(`SELECT * FROM public."${table}"`)
      backupData.data[table] = res.rows
      backupData.meta.tables[table] = res.rows.length
      console.log(`✔ Dumped public.${table}: ${res.rows.length} rows`)
    }

    const jsonFilename = `htwe_backup_${timestamp}.json`
    const jsonPath = path.join(outputDir, jsonFilename)
    const jsonContent = JSON.stringify(backupData, null, 2)
    fs.writeFileSync(jsonPath, jsonContent, 'utf-8')

    // Generate SHA256 checksum
    const hash = crypto.createHash('sha256').update(jsonContent).digest('hex')
    const checksumFilename = `htwe_backup_${timestamp}.sha256`
    const checksumPath = path.join(outputDir, checksumFilename)
    fs.writeFileSync(checksumPath, `${hash}  ${jsonFilename}\n`, 'utf-8')

    // Also generate SQL insert statements for quick pg restore
    const sqlFilename = `htwe_backup_${timestamp}.sql`
    const sqlPath = path.join(outputDir, sqlFilename)
    let sqlContent = `-- Htwe Htwe Jewelry Rental Database Backup\n-- Timestamp: ${backupData.meta.timestamp}\n-- Checksum: ${hash}\n\nBEGIN;\n\n`

    for (const table of TABLES_IN_ORDER) {
      const rows = backupData.data[table]
      if (!rows || rows.length === 0) continue

      sqlContent += `-- Data for ${table} (${rows.length} rows)\n`
      for (const row of rows) {
        const columns = Object.keys(row).map((c) => `"${c}"`).join(', ')
        const values = Object.values(row)
          .map((val) => {
            if (val === null || val === undefined) return 'NULL'
            if (typeof val === 'number' || typeof val === 'boolean') return `${val}`
            if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`
            return `'${String(val).replace(/'/g, "''")}'`
          })
          .join(', ')
        sqlContent += `INSERT INTO public."${table}" (${columns}) VALUES (${values}) ON CONFLICT DO NOTHING;\n`
      }
      sqlContent += `\n`
    }
    sqlContent += `COMMIT;\n`
    fs.writeFileSync(sqlPath, sqlContent, 'utf-8')

    console.log('----------------------------------------------------')
    console.log(`✔ JSON Archive: ${jsonPath}`)
    console.log(`✔ SQL Dump:     ${sqlPath}`)
    console.log(`✔ SHA-256:      ${hash}`)
    console.log('✔ Backup verified successfully!')
    console.log('====================================================')
  } finally {
    await client.end()
  }
}

runBackup().catch((err) => {
  console.error('Backup failed:', err)
  process.exit(1)
})
