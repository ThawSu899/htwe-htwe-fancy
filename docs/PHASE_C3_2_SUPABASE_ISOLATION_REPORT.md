# PHASE C.3.2 — ISOLATED SUPABASE CONFIGURATION HARDENING REPORT
**Project:** Htwe Htwe Jewelry Rental POS (Hinthada)  
**Production Root:** `C:\Users\hp\antigravity\Htwe Htwe Fancy`  
**Isolated Test Root:** `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`  
**Audit Date:** 2026-11-28  
**Execution Mode:** SANDBOX ONLY — DOCKER REMAINED OFFLINE  

---

## 1. EXECUTIVE SUMMARY

In strict compliance with Phase C.3.2 directives, the isolated Supabase configuration in `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test` has been completely decoupled and hardened from the production Supabase stack.

All container names, volume identifiers, bridge networks, and communication ports have been explicitly remapped to unique, non-colliding test namespaces.

### Core Hardening Matrix
| Configuration Dimension | Production Supabase | Isolated Test Supabase | Isolation Guarantee |
| :--- | :--- | :--- | :--- |
| **Project Identity (`project_id`)** | `htwe-htwe-fancy` | `htwe-htwe-jewelry-isolated-test` | Completely distinct project scope |
| **Supabase API (Kong Gateway)** | `55421` | `54399` | Distinct test API gateway port |
| **PostgreSQL Database** | `55422` | `54392` | Separately verified dedicated DB port |
| **Shadow Database** | `55420` | `54390` | Dedicated test shadow DB port |
| **Studio UI** | `55423` (Enabled) | `54393` (**Disabled**) | Disabled; port reserved if enabled |
| **Inbucket / SMTP** | `55424` (Enabled) | `54394` (**Disabled**) | Disabled; port reserved if enabled |
| **Analytics Service** | `false` | `false` | Disabled |
| **Auth Site URL** | `http://127.0.0.1:3001` | `http://127.0.0.1:3099` | Scoped to isolated test frontend |
| **Docker Containers** | `supabase_*_htwe-htwe-fancy` | `supabase_*_htwe-htwe-jewelry-isolated-test` | Zero container name collisions |
| **Docker Storage Volumes** | `supabase_*_htwe-htwe-fancy` | `supabase_*_htwe-htwe-jewelry-isolated-test` | Zero volume reuse |
| **Docker Network** | `supabase_network_htwe-htwe-fancy` | `supabase_network_htwe-htwe-jewelry-isolated-test`| Dedicated test bridge network |

---

## 2. PRODUCTION INTEGRITY & ABSOLUTE PROTECTION

All production assets were verified as completely untouched. File hashes match their established baselines with 100% precision:

| Production File | Baseline Hash | Current Hash | Verification Status |
| :--- | :--- | :--- | :---: |
| `scripts/kiosk-helper.ps1` | `5E8029E9EA6C0271E83EB3F12F2B0CFC22BC01FEDC1D5BAE2D9CA8880F44F523` | `5E8029E9...` | **MATCH (UNTOUCHED)** |
| `start-htwe-htwe-pos.bat` | `A330218F47A68351EA3D3FA74B3FF1B07C2376C12E40A8B4A62B739D5AB9EBD8` | `A330218F...` | **MATCH (UNTOUCHED)** |
| `stop-htwe-htwe-pos.bat` | `6F83346273A6CA33383BF57BF3E072F41888AE452B7379EBA7BECBE65B109679` | `6F833462...` | **MATCH (UNTOUCHED)** |
| `supabase/config.toml` | `5EA558CD96481763EB53BBC0C28C5F181113246A36F2ADB4A0A64543B2EFE7A9` | `5EA558CD...` | **MATCH (UNTOUCHED)** |
| `.env.local` | Production credentials preserved | Untouched | **MATCH (UNTOUCHED)** |

- **Port 3001:** Untouched; currently closed/free.
- **Port 5432 (`spm-postgres`):** Protected; offline; no connection attempted.
- **Port 54333 (`htwe-test-postgres`):** Protected; offline; no connection attempted.
- **Ports 55421 / 55422 (Prod Supabase):** Protected; offline; no connection attempted.
- **Docker Daemon:** Remained completely offline throughout this phase.

---

## 3. FILES MODIFIED (ISOLATED COPY ONLY)

All modifications were applied strictly within `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`:

1. **`supabase/config.toml`:**
   - Updated `project_id = "htwe-htwe-jewelry-isolated-test"`
   - Remapped `[api].port = 54399`
   - Remapped `[db].port = 54392`
   - Remapped `[db].shadow_port = 54390`
   - Disabled unnecessary services (`studio.enabled = false`, `local_smtp.enabled = false`, `db.seed.enabled = false`, `analytics.enabled = false`)
   - Scoped `[auth].site_url` and redirect URLs to `http://127.0.0.1:3099`.
2. **`start-isolated-test.bat`:**
   - Updated parameter `-PostgresPort 54392` to match the newly isolated database port, ensuring `kiosk-helper.ps1` probes the correct PostgreSQL test port rather than the HTTP API port.
3. **`supabase/.temp`:**
   - Safely deleted stale runtime directory `supabase/.temp/start-secrets/supabase_edge_runtime_htwe-htwe-fancy` that had been copied from production during initial folder clone.

---

## 4. DOCKER CONTAINER, VOLUME, AND NETWORK ISOLATION

By specifying `project_id = "htwe-htwe-jewelry-isolated-test"` in `supabase/config.toml`, Supabase CLI derives all Docker naming conventions deterministically:

### A. Container Naming Isolation
- Supabase CLI standard pattern: `supabase_<service>_<project_id>`
- Sandbox containers will be named:
  - `supabase_db_htwe-htwe-jewelry-isolated-test`
  - `supabase_kong_htwe-htwe-jewelry-isolated-test`
  - `supabase_auth_htwe-htwe-jewelry-isolated-test`
  - `supabase_storage_htwe-htwe-jewelry-isolated-test`
  - `supabase_rest_htwe-htwe-jewelry-isolated-test`
  - `supabase_realtime_htwe-htwe-jewelry-isolated-test`
- No possibility of collision with `supabase_*_htwe-htwe-fancy`, `spm-postgres`, or `htwe-test-postgres`.

### B. Docker Volume Isolation
- Volume naming pattern: `supabase_<type>_<project_id>`
- Sandbox volumes:
  - `supabase_db_htwe-htwe-jewelry-isolated-test`
  - `supabase_storage_htwe-htwe-jewelry-isolated-test`
  - `supabase_config_htwe-htwe-jewelry-isolated-test`
- No reuse of production volumes (`supabase_db_htwe-htwe-fancy`). Zero data leakage.

### C. Network Isolation
- Bridge network naming: `supabase_network_htwe-htwe-jewelry-isolated-test`.
- Completely distinct virtual bridge network from `supabase_network_htwe-htwe-fancy`.

### D. Bind Mount Isolation
- Migrations and seeds are mounted strictly from:
  `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\supabase\migrations`
- Zero bind mounts connect to the production directory `C:\Users\hp\antigravity\Htwe Htwe Fancy`.

---

## 5. ENVIRONMENT CONFIGURATION AUDIT

Inspection of `.env.local` inside `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test` confirmed:
- `PORT=3099`
- `NEXT_PUBLIC_APP_ENV=isolated_test`
- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY=...synthetic_test_anon_key_only` (Synthetic JWT only)
- `SUPABASE_SERVICE_ROLE_KEY=...synthetic_test_service_key_only` (Synthetic JWT only)
- `NEXT_PUBLIC_DEMO_MODE=false`
- `NEXT_PUBLIC_OFFLINE_DB_NAME=htwe_htwe_offline_test_db`

**Precedence Confirmation:**
- Next.js in production server mode (`next start -p 3099`) loads `.env.local` and `.env.production`.
- Next.js does not load `.env.test.local` during `next start`.
- All credentials in `.env.local` are 100% synthetic; zero production secrets or database URLs exist in the test copy.

---

## 6. INDEXEDDB ISOLATION FINDING

- The application file `src/lib/offline/db.ts` hardcodes `const DB_NAME = 'htwe_htwe_offline_db'`. It was **not changed** in this phase.
- **Sufficiency of Isolation:**
  1. **Origin Partitioning:** Per W3C Same-Origin Policy specifications, IndexedDB databases are physically partitioned on disk by origin tuple `(scheme, host, port)`. The origin `http://127.0.0.1:3099` cannot access, read, or overwrite IndexedDB stores of `http://127.0.0.1:3001`.
  2. **Dedicated Chrome User Data Directory:** The isolated launcher launches Chrome with `--user-data-dir="%LOCALAPPDATA%\Google\Chrome\User Data Test Htwe"`, creating a physically isolated browser profile directory on disk.
  3. **Verdict:** Origin partitioning combined with a separate browser profile provides 100% storage isolation between production and test environments.

---

## 7. PORT SAFETY & OWNERSHIP AUDIT

All ports were rechecked via `Get-NetTCPConnection` and verified currently **CLOSED / NOT LISTENING**:

| Port | Designated Service | Allocation State | Safety Rule |
| :---: | :--- | :---: | :--- |
| **3001** | Production Kiosk Web | Closed / Protected | Production only. Never used by test runner. |
| **3099** | Isolated Test Web | Closed / Free | Dedicated to test Next.js server. |
| **5432** | `spm-postgres` | Closed / Protected | External protected DB. Never targeted. |
| **54333**| `htwe-test-postgres`| Closed / Protected | External protected DB. Never targeted. |
| **55421**| Production Supabase API | Closed / Protected | Production API gateway. Never targeted. |
| **55422**| Production Supabase DB | Closed / Protected | Production PostgreSQL. Never targeted. |
| **54399**| Isolated Supabase API | Closed / Reserved | Remapped test API gateway. |
| **54392**| Isolated Supabase DB | Closed / Reserved | Remapped test PostgreSQL. |
| **54390**| Isolated DB Shadow | Closed / Reserved | Remapped test shadow database. |
| **54393**| Isolated Studio | Closed / Disabled | Reserved test Studio port (disabled). |
| **54394**| Isolated Inbucket | Closed / Disabled | Reserved test Inbucket port (disabled). |

---

## 8. REMAINING BLOCKERS & NEXT STEPS

1. **Docker Desktop Daemon State:**
   - Docker Desktop is not running.
   - Per Phase C.3.2 instructions: **Do not start Docker. Do not start the database.**
2. **Container Auto-Restart Risk:**
   - When Docker Desktop is started, any existing containers configured with auto-restart policies could potentially attempt to start.
   - Therefore, database container provisioning remains **INTENTIONALLY BLOCKED**.
3. **Operational Readiness:**
   - The isolated Supabase configuration in `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\supabase\config.toml` is now 100% hardened, decoupled, and safe.
   - Whenever database provisioning is formally authorized, starting the isolated stack cannot conflict with production resources.
