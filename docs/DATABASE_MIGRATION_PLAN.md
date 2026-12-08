# Htwe Htwe Jewelry Rental — Database Migration & Release Plan

**Document Version:** 1.0.0  
**Target Database:** Supabase PostgreSQL 15+  
**Target Environments:** Staging & Production

---

## 1. Safety Rules & Pre-Flight Checklist

> [!CAUTION]
> **STRICT SAFETY DIRECTIVES:**
> 1. NEVER execute `supabase db reset`, `DROP DATABASE`, or `DROP SCHEMA public CASCADE` on any live or staging environment.
> 2. NEVER run migrations without creating a full verified database backup beforehand.
> 3. Production migrations require explicit authorization before execution.
> 4. If any migration step fails, immediately HALT execution and evaluate the rollback plan.

### Pre-Migration Checklist
- [ ] Ensure full database backup is taken and SHA-256 checksum is verified.
- [ ] Confirm direct database connection string (`DATABASE_URL`) to target environment.
- [ ] Confirm network access (port 5432 or Supabase pooler port 6543) is reachable.
- [ ] Verify that no uncommitted or untracked migration files exist in `supabase/migrations/`.

---

## 2. Chronological Migration Order

The production schema is established by executing the following 4 migration files in exact numerical/alphabetical sequence:

| Step | Migration File | Description | Verification Query |
| :---: | :--- | :--- | :--- |
| **01** | `supabase/migrations/01_schema.sql` | Base schema: creates all core tables (`items`, `customers`, `rentals`, `rental_items`, `payments`, `audit_log`, `settings`), triggers, and core RLS policies. | `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';` |
| **02** | `supabase/migrations/20261125012500_phase4_add_enums.sql` | Adds `pending_conflict` to `rental_status` enum type for offline conflict handling. | `SELECT enumlabel FROM pg_enum WHERE enumlabel = 'pending_conflict';` |
| **03** | `supabase/migrations/20261125013000_phase4_consolidated_final.sql` | Sets up `sets`, `set_items`, `offline_conflicts` tables, `uq_physical_item_single_set` constraint, `no_double_booking` GiST exclusion constraint, and public anonymous access policies. | `SELECT conname FROM pg_constraint WHERE conname IN ('uq_physical_item_single_set', 'no_double_booking');` |
| **04** | `supabase/migrations/20261125235000_fix_fn_audit_logger.sql` | Hardens `fn_audit_logger` function using `to_jsonb(OLD)->>'deleted_at'` so update triggers on child tables without `deleted_at` (e.g. `rental_items`) run safely. | `SELECT prosrc FROM pg_proc WHERE proname = 'fn_audit_logger';` |

---

## 3. Migration Execution Procedure

### Method A: Automated Migration via Supabase CLI (Recommended)

When using the Supabase CLI linked to the staging or production project:

```bash
# 1. Verify link to target remote project
supabase link --project-ref <target-project-ref>

# 2. Check pending migration status
supabase migration list

# 3. Apply migrations transactionally
supabase db push
```

### Method B: Manual Transactional Execution via psql / pg Client

If applying directly over `DATABASE_URL`:

```bash
# Set connection string for target database
$env:DATABASE_URL="postgresql://postgres.<project-ref>:<db-password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"

# Apply each migration in order
psql $env:DATABASE_URL -f supabase/migrations/01_schema.sql
psql $env:DATABASE_URL -f supabase/migrations/20261125012500_phase4_add_enums.sql
psql $env:DATABASE_URL -f supabase/migrations/20261125013000_phase4_consolidated_final.sql
psql $env:DATABASE_URL -f supabase/migrations/20261125235000_fix_fn_audit_logger.sql
```

---

## 4. Post-Migration Verification Suite

Run the following SQL queries to ensure the migrated schema is 100% compliant:

```sql
-- 1. Check all required tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('items', 'sets', 'set_items', 'customers', 'rentals', 'rental_items', 'payments', 'offline_conflicts', 'audit_log', 'settings');

-- 2. Check constraints
SELECT conname, contype 
FROM pg_constraint 
WHERE conname IN (
  'uq_physical_item_single_set', 
  'no_double_booking', 
  'check_cash_only', 
  'check_zero_deposit', 
  'check_zero_late_fee'
);

-- 3. Check triggers
SELECT tgname 
FROM pg_trigger 
WHERE tgname IN (
  'enforce_permanent_damaged', 
  'prevent_damaged_item_rental', 
  'set_rental_item_blocked_range', 
  'sync_rental_status_to_items', 
  'audit_rentals', 
  'audit_rental_items'
);

-- 4. Check anonymous public access policy
SELECT tablename, policyname, roles, cmd 
FROM pg_policies 
WHERE policyname LIKE '%public_anon%';
```

---

## 5. Rollback & Disaster Recovery Plan

If any migration step fails:

1. **Transaction Isolation:** Each migration script executes within an explicit `BEGIN ... COMMIT` block. If any statement fails, PostgreSQL will automatically roll back the active transaction.
2. **Restoring from Pre-Migration Backup:**
   If schema was partially corrupted prior to transaction abort:
   ```bash
   # Run verification of the pre-migration backup
   npx tsx scripts/restore-database.ts --verify

   # Run transactional restore
   npx tsx scripts/restore-database.ts --confirm-restore
   ```
3. **Emergency Point-in-Time Recovery (PITR):**
   Supabase Pro projects feature automatic daily backups and continuous WAL archiving. If manual restoration is required, restore via the Supabase Dashboard (`Database` ➔ `Backups` ➔ `Point in Time`).
