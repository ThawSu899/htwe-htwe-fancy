import { Client } from 'pg'
import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import { redactDatabaseUrl, requireDatabaseUrl } from './env-loader'

async function runRestore() {
  const args = process.argv.slice(2)
  const isVerifyOnly = args.includes('--verify')
  const isDryRun = args.includes('--dry-run')
  const targetFileArg = args.find((a) => a.endsWith('.json'))

  console.log('====================================================')
  console.log(' Htwe Htwe Jewelry Rental - Database Restore Tool')
  console.log('====================================================')

  const backupDir = path.join(process.cwd(), 'backups', 'phase5-production-ready')
  if (!fs.existsSync(backupDir)) {
    console.error(`Error: Backup directory not found: ${backupDir}`)
    process.exit(1)
  }

  let backupFilePath = ''
  if (targetFileArg) {
    backupFilePath = path.isAbsolute(targetFileArg)
      ? targetFileArg
      : path.join(process.cwd(), targetFileArg)
  } else {
    // Pick latest JSON backup
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse()

    if (files.length === 0) {
      console.error('Error: No JSON backup files found in backup directory.')
      process.exit(1)
    }
    backupFilePath = path.join(backupDir, files[0])
  }

  console.log(`Inspecting backup file: ${backupFilePath}`)
  const content = fs.readFileSync(backupFilePath, 'utf-8')
  const calculatedHash = crypto.createHash('sha256').update(content).digest('hex')

  // Check for .sha256 file
  const checksumFilePath = backupFilePath.replace(/\.json$/, '.sha256')
  if (fs.existsSync(checksumFilePath)) {
    const recordedChecksumLine = fs.readFileSync(checksumFilePath, 'utf-8').trim()
    const recordedHash = recordedChecksumLine.split(/\s+/)[0]
    if (calculatedHash === recordedHash) {
      console.log(`✔ SHA-256 Checksum Verified: ${calculatedHash}`)
    } else {
      console.error(
        `✖ Checksum MISMATCH! Calculated: ${calculatedHash}, Expected: ${recordedHash}`
      )
      process.exit(1)
    }
  } else {
    console.log(`ℹ Checksum file not found. Calculated hash: ${calculatedHash}`)
  }

  const parsed = JSON.parse(content)
  console.log(`✔ Meta Timestamp: ${parsed.meta.timestamp}`)
  console.log(`✔ Target DB Name: ${parsed.meta.database}`)
  console.log('✔ Table Row Inventory:')
  for (const [table, count] of Object.entries(parsed.meta.tables)) {
    console.log(`  - ${table.padEnd(20)}: ${count} rows`)
  }

  if (isVerifyOnly) {
    console.log('✔ Backup file verification complete. Integrity is intact.')
    return
  }

  if (isDryRun) {
    console.log('✔ [DRY RUN] Schema and data parse succeeded. No database modifications made.')
    return
  }

  // Safety confirmation check
  if (!args.includes('--confirm-restore')) {
    console.log('\n====================================================')
    console.log('SAFETY NOTICE:')
    console.log('To execute a live restore, re-run with: --confirm-restore')
    console.log('Example: npx tsx scripts/restore-database.ts --confirm-restore')
    console.log('====================================================')
    return
  }

  const dbUrl = requireDatabaseUrl()
  console.log(`Connecting to: ${redactDatabaseUrl(dbUrl)}`)
  const client = new Client({ connectionString: dbUrl })
  await client.connect()

  try {
    console.log('Beginning transactional restore...')
    await client.query('BEGIN')

    for (const [table, rows] of Object.entries(parsed.data as Record<string, any[]>)) {
      if (!rows || rows.length === 0) continue
      console.log(`Restoring ${table} (${rows.length} rows)...`)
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
        await client.query(
          `INSERT INTO public."${table}" (${columns}) VALUES (${values}) ON CONFLICT DO NOTHING;`
        )
      }
    }

    await client.query('COMMIT')
    console.log('✔ Database restore completed successfully.')
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('✖ Restore failed, transaction rolled back:', err)
    process.exit(1)
  } finally {
    await client.end()
  }
}

runRestore().catch((err) => {
  console.error('Fatal restore error:', err)
  process.exit(1)
})
