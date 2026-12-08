# Htwe Htwe Jewelry Rental — Operations & Maintenance Manual

**Document Version:** 1.0.0  
**Target Audience:** Store Managers, System Operators, & Maintenance Engineers  
**Location:** Hinthada, Ayeyarwady Region, Myanmar  
**Timezone:** Myanmar Standard Time (`UTC+06:30`)

---

## 1. Starting & Stopping the Application

### 1.1 Local / Kiosk Production Server
To run the optimized production server on the counter computer:

```bash
# 1. Navigate to the project root
cd "C:\Users\hp\antigravity\Htwe Htwe Fancy"

# 2. Build the production bundle (if new code was deployed)
npm run build

# 3. Start the production server on port 3001
npm run start -- -p 3001
```

To stop the server:
Press `Ctrl + C` in the running terminal, or terminate the node process in Windows PowerShell:
```powershell
Get-Process node | Stop-Process -Force
```

### 1.2 Local Supabase Stack Management
If running local Supabase (`http://127.0.0.1:55421`):

```bash
# Check status of local Supabase containers
supabase status

# Start local stack
supabase start

# Stop local stack (NEVER run 'supabase stop --no-backup' or 'supabase db reset')
supabase stop
```

---

## 2. Environment Configuration

The application reads runtime configuration from environment variables.

| Variable Name | Exposure | Purpose | Production Example |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Client | Supabase Project Gateway Endpoint | `https://your-project.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Client | Anonymous API key for client-side queries | `eyJhbGciOi...` |
| `DATABASE_URL` | Server Only | Direct PostgreSQL connection string | `postgresql://postgres:pass@host:6543/postgres` |

> [!IMPORTANT]
> - Never commit `.env` or `.env.local` to git.
> - Client code never receives `SUPABASE_SERVICE_ROLE_KEY`.
> - Always refer to `.env.example` as the canonical template.

---

## 3. Database Backup & Scheduled Procedures

### 3.1 Recommended Backup Schedule
- **Daily Operational Backup (Every evening at 08:00 PM Myanmar Time):** Run full JSON & SQL export using the automated backup tool.
- **Weekly Archive Backup (Every Sunday after store close):** Copy the latest backup files to an encrypted external USB drive or offline cloud storage.

### 3.2 Running an On-Demand Backup
Execute the tested backup tool:
```bash
npx tsx scripts/backup-database.ts
```
**Output Location:** `backups/phase5-production-ready/htwe_backup_<timestamp>.json` and `.sql` with a matching `.sha256` verification hash.

### 3.3 Verifying & Restoring a Backup
To verify backup file integrity without modifying the database:
```bash
npx tsx scripts/restore-database.ts --verify
```

To perform a dry-run test:
```bash
npx tsx scripts/restore-database.ts --dry-run
```

To execute a live restore (with explicit safety confirmation flag):
```bash
npx tsx scripts/restore-database.ts --confirm-restore
```

---

## 4. Routine Telemetry & Data Integrity Monitoring

Run the included automated diagnostics every morning or before major rental seasons (wedding/festival seasons):

### 4.1 System Health Probe
Hit the live HTTP health check endpoint:
```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3001/api/health"
```
Returns system uptime, node memory footprint, database latency, and status (`healthy` / `degraded`).

### 4.2 Database Performance & Storage Telemetry
```bash
npx tsx scripts/monitor-database.ts
```
Monitors:
- Database disk size and individual table footprints.
- Connection pool utilization (active vs idle).
- Buffer cache hit ratio (should remain above 99%).
- Index scan ratio.
- Dead tuples and bloat.

### 4.3 Data Integrity Diagnostic Suite
```bash
npx tsx scripts/check-data-integrity.ts
```
Checks for:
1. Duplicate payment prevention and positive amounts.
2. Rental and rental-item consistency (no orphaned records).
3. Inventory status alignment (items marked `rented` match active `picked_up` bookings).
4. Permanent damage protection integrity (no damaged items in rentals).
5. Single-set uniqueness (`uq_physical_item_single_set`).
6. Customer foreign key integrity.
7. Unhandled offline conflicts and audit trail completeness.

---

## 5. Offline Synchronization & Failure Recovery

### 5.1 How Offline Sync Works
1. When offline, all transactions (rentals, payments, returns, customer creations) are queued locally in browser IndexedDB (`htwe_htwe_offline_db`).
2. When internet connectivity returns, the background synchronizer auto-processes the queue sequentially.

### 5.2 Handling Failed Offline Sync Operations
If a network disconnect occurs mid-sync or an operation encounters a temporary error:
1. The operation is marked as `failed` in the queue and its `retry_count` is incremented.
2. The operation is **NEVER silently deleted or discarded**.
3. To inspect and re-trigger pending/failed operations, open the store browser console and call:
   ```javascript
   // In browser devtools console:
   import('@/lib/offline/db').then(m => m.retryFailedOperations()).then(count => console.log(`Re-queued ${count} operations`));
   ```
4. Check the in-app activity at `/conflicts` to inspect and resolve any conflicting offline bookings.

### 5.3 Offline Double-Booking Conflict Resolution
- Conflicting offline bookings are placed into `pending_conflict` status.
- The confirmed online booking is **never demoted or overwritten** (anti-first-sync-wins rule).
- Store staff navigate to `/conflicts` to view both contending bookings and choose to substitute an equivalent jewelry piece, reschedule the dates, or issue a cash refund.

---

## 6. Common Troubleshooting Procedures

| Symptom | Probable Cause | Corrective Procedure |
| :--- | :--- | :--- |
| **"Network Connection Lost" banner shown in app** | Local Wi-Fi or router disconnected. | The app automatically switches to Offline Mode. Continue recording rentals and cash payments; they will auto-sync upon reconnection. |
| **"Booking dates overlap with an existing confirmed rental"** | Another customer already reserved the item for overlapping dates. | Check the Calendar (`/calendar`) to select an available future window or offer an alternative jewelry set. |
| **"Rental Rejected: Item is permanently damaged"** | Attempted to rent an item previously marked damaged. | The item is locked by database trigger `prevent_damaged_item_rental`. Select an available item in `good` condition. |
| **Health endpoint returns 503 / degraded** | PostgreSQL container paused or pool maxed out. | Check PostgreSQL container: `supabase status` or restart service. Verify connection pool via `npx tsx scripts/monitor-database.ts`. |
| **PWA fails to install or update** | Service worker cached older version. | Open Chrome / Edge devtools ➔ Application ➔ Service Workers ➔ Click "Update" or "Unregister", then refresh the page. |

---

## 7. Dependency Updates & Deployment Routine

### 7.1 Updating Dependencies Safely
```bash
# 1. Check for security advisories
npm audit

# 2. Update minor/patch versions only
npm update

# 3. Always run the verification suite before committing
npx tsc --noEmit
npm run test
npm run lint
npm run build
```

### 7.2 Deploying a New Production Release
1. Run data integrity checks: `npx tsx scripts/check-data-integrity.ts`.
2. Take pre-deployment backup: `npx tsx scripts/backup-database.ts`.
3. Apply any new SQL migrations: `supabase db push`.
4. Build and restart production server: `npm run build && npm run start -- -p 3001`.
5. Verify health probe: `http://127.0.0.1:3001/api/health`.
