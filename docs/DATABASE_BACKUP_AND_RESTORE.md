# Database Backup and Restoration Guide

**Project:** Htwe Htwe Jewelry Rental Manager (`Htwe Htwe Fancy`)  
**Database Engines:** Supabase PostgreSQL 15+ / Self-Hosted PostgreSQL 15+  
**Target Environments:** Local (`127.0.0.1:55422`), Staging, and Production

---

## 1. Automated Application Backup Scripts

The repository includes standalone TypeScript backup and restoration verification scripts powered by `pg`:

### 1.1 Running a Backup
```bash
# Using direct connection string or default local connection:
npx tsx scripts/backup-database.ts

# Or specify a custom target database URL:
DATABASE_URL="postgresql://postgres:password@host:port/postgres" npx tsx scripts/backup-database.ts
```

**Artifacts Produced:**
- `backups/phase5-production-ready/htwe_backup_<timestamp>.json`: Structured JSON database dump.
- `backups/phase5-production-ready/htwe_backup_<timestamp>.sql`: Transactional SQL INSERT dump for instant `psql` restore.
- `backups/phase5-production-ready/htwe_backup_<timestamp>.sha256`: Cryptographic SHA-256 integrity checksum.

### 1.2 Verifying Backup Integrity
```bash
# Verify checksum and inspect table inventory without modifying the database:
npx tsx scripts/restore-database.ts --verify

# Run a dry-run test:
npx tsx scripts/restore-database.ts --dry-run
```

### 1.3 Executing Database Restoration
```bash
# Safety locked: Requires explicit confirmation flag:
DATABASE_URL="postgresql://postgres:password@host:port/postgres" npx tsx scripts/restore-database.ts --confirm-restore
```

---

## 2. Supabase Cloud Native Backup Procedures

When hosted on Supabase Cloud:

### 2.1 Daily Automated Backups (Pro / Team Tiers)
- Supabase automatically captures daily physical backups (stored encrypted on Amazon S3).
- Retention: 7 days (Pro) or 30 days (Team).
- Point-In-Time Recovery (PITR): Allows restoring database state to any specific second in the past.

### 2.2 CLI Logical Backups (`pg_dump`)
Run logical dumps from any terminal with `pg_dump`:

```bash
# Backup Schema only
pg_dump "postgresql://postgres.[project-ref]:[db-password]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" \
  --schema=public \
  --schema-only \
  --no-owner \
  --no-privileges \
  -f htwe_schema_backup.sql

# Backup Data only
pg_dump "postgresql://postgres.[project-ref]:[db-password]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" \
  --schema=public \
  --data-only \
  --no-owner \
  --no-privileges \
  -f htwe_data_backup.sql

# Full Binary Compressed Backup (.dump)
pg_dump "postgresql://postgres.[project-ref]:[db-password]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" \
  -F c -b -v \
  -f htwe_production_full.dump
```

---

## 3. Scheduled Automated Backups (Cron / GitHub Actions)

For automated offsite backups, schedule a nightly workflow:

```yaml
# .github/workflows/db-backup.yml (Example)
name: Nightly Database Backup
on:
  schedule:
    - cron: '0 19 * * *' # 01:30 AM Myanmar Time (UTC+06:30)
  workflow_dispatch:

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - name: Run Backup
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
        run: npx tsx scripts/backup-database.ts
      - name: Upload Backup Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: database-backup-${{ github.run_id }}
          path: backups/phase5-production-ready/
          retention-days: 30
```

---

## 4. Disaster Recovery & Restoration Steps

In the event of database corruption or hardware disaster:

1. **Verify Target Database:**
   Ensure the target database instance is initialized with `01_schema.sql` and migrations up to `20261125013000_phase4_consolidated_final.sql`.
2. **Verify Checksum:**
   ```bash
   sha256sum -c htwe_backup_<timestamp>.sha256
   ```
3. **Execute Restore:**
   ```bash
   psql "$TARGET_DATABASE_URL" -f htwe_backup_<timestamp>.sql
   ```
4. **Post-Restore Verification:**
   Run the verification test suite to ensure referential integrity:
   ```bash
   npm run test
   ```
