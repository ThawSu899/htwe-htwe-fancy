# PHASE C.2 — ISOLATED OFFLINE TEST PLAN & ENVIRONMENT SPECIFICATION
**Project:** Htwe Htwe Jewelry Rental POS (ထွေးထွေး ရတနာ အငှားဆိုင်)  
**Document Reference:** `docs/PHASE_C2_ISOLATED_TEST_PLAN.md`  
**Target Environment:** Isolated Test Sandbox (Port 3099)  
**Production Runtime Status:** Port 3001 / PID 9276 (Untouched, Protected)  
**Date:** November 2026  

---

## 1. Objective & Scope

This document specifies the end-to-end design and execution plan for an **isolated offline test environment**. It establishes rigorous boundaries to ensure zero interference with the live production kiosk, while providing a realistic environment to validate all offline-first remediation fixes (IndexedDB persistence, sync engine, conflict quarantine, health endpoint cache bypass, and UI data freshness indicators).

---

## 2. Strict Production Protection Rules

To guarantee that the production kiosk remains completely unaffected:
1. **Production Process Integrity:** Never kill, restart, or signal Node PID `9276` or port `3001`.
2. **Environment File Freeze:** Never edit `C:\Users\hp\antigravity\Htwe Htwe Fancy\.env.local`.
3. **Protected Database Exclusion:** Under no circumstances connect, probe, or run commands against:
   - `spm-postgres` on port `5432`
   - `htwe-test-postgres` on port `54333`
   - Production Supabase target port `55421` / `55422`
4. **No Destructive Database Commands:** Never run `supabase db reset`, `db push`, `db drop`, or migration rollbacks against existing databases.
5. **No Shared Browser State:** Never run test sessions in the production browser profile.
6. **Synthetic Data Only:** Real customer records, rental histories, phone numbers, and payment details must never be entered into the test environment.

---

## 3. Isolated Test Environment Architecture

```
+-------------------------------------------------------------------------+
|                         HOST WORKSTATION (WINDOWS)                      |
|                                                                         |
|  [ PRODUCTION ENVIRONMENT - UNTOUCHED ]                                 |
|  - Working Dir: C:\Users\hp\antigravity\Htwe Htwe Fancy                 |
|  - App Port: 3001 (PID 9276)                                            |
|  - Env: .env.local (Target: 127.0.0.1:55421)                            |
|  - Browser: Chrome Default Profile (Origin: http://127.0.0.1:3001)     |
|  - Storage: IDB "htwe_htwe_offline_db"                                  |
|                                                                         |
|  ------------------------- ISOLATION BOUNDARY ------------------------  |
|                                                                         |
|  [ ISOLATED TEST ENVIRONMENT - PHASE C.2 ]                              |
|  - Working Dir: C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test   |
|  - App Port: 3099 (Dedicated Test Port)                                 |
|  - Env: .env.test.local (Target: 127.0.0.1:54399)                       |
|  - Browser: Chrome Isolated Profile (--user-data-dir=...)                |
|  - Storage: IDB "htwe_htwe_offline_test_db" (Origin: 127.0.0.1:3099)   |
|  - DB Gateway: Port 54399 (Isolated Mock/Synthetic DB only)            |
+-------------------------------------------------------------------------+
```

### 3.1 Directory & File Layout Proposal
- **Location:** `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`
- **Creation Strategy:** File copy of application source and node modules excluding `.env.local`, `logs/`, and production PID files.
- **Dedicated Environment File (`.env.test.local`):**
  ```env
  PORT=3099
  NEXT_PUBLIC_APP_ENV=isolated_test
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399
  NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.synthetic-test-anon-key
  SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.synthetic-test-service-key
  NEXT_PUBLIC_DEMO_MODE=false
  NEXT_PUBLIC_OFFLINE_DB_NAME=htwe_htwe_offline_test_db
  ```

### 3.2 Multi-Layer Storage & Origin Isolation
1. **Web Origin Boundary:** Operating on `http://127.0.0.1:3099` guarantees that Chromium's Same-Origin Policy (SOP) strictly partitions:
   - Cache Storage (PWA assets)
   - Service Worker registrations
   - Cookies and LocalStorage
   - IndexedDB instances
2. **IndexedDB Name Differentiation:** The test configuration sets the IndexedDB database name to `htwe_htwe_offline_test_db`, eliminating any possibility of collision even if accessed within the same process context.
3. **Dedicated Chrome User Profile:**
   Test executions launch Chrome with an isolated user profile:
   ```cmd
   chrome.exe --user-data-dir="C:\Users\hp\AppData\Local\Google\Chrome\User Data Test Htwe" --app=http://127.0.0.1:3099
   ```

---

## 4. Database Isolation Verification Matrix

| Port | Service Identity | Role / Classification | Test Access Permission |
| :---: | :--- | :--- | :---: |
| **3001** | Production Next.js (PID 9276) | Production Kiosk Runtime | **STRICTLY BLOCKED** |
| **3099** | Isolated Test Next.js | Test Application Runner | **AUTHORIZED** |
| **5432** | `spm-postgres` | Protected Foreign Container | **STRICTLY BLOCKED** |
| **54333**| `htwe-test-postgres` | Protected Test Container | **STRICTLY BLOCKED** |
| **55421**| Local Supabase Gateway (Kong) | Production Stack Target | **STRICTLY BLOCKED** |
| **55422**| Local Supabase Postgres Engine | Production Engine Target | **STRICTLY BLOCKED** |
| **54399**| Synthetic Test Mock Endpoint | Isolated Test Sandbox | **AUTHORIZED** |

---

## 5. Comprehensive Synthetic Test Matrix (15 Scenarios)

| # | Test Scenario | Preconditions | Synthetic Test Action | Expected Result | Verification Check |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **T01** | **Empty IDB + Offline** | Port 54399 offline, IDB empty | Open dashboard at `http://127.0.0.1:3099` | Displays explicit empty offline notice. Zero mock seed data leaks into view. | UI shows "အော့ဖ်လိုင်းဖြစ်နေပါသည် - စာရင်းမရှိပါ"; items count = 0. |
| **T02** | **Offline Item Creation & Update** | Port 54399 offline | Create item `TEST-001`, then update price to 15,000 MMK | Operation queued in `sync_queue`. Item immediately visible in local list with pending badge. | `sync_queue` has 2 records (`CREATE_ITEM`, `UPDATE_ITEM`). |
| **T03** | **Offline Customer Creation** | Port 54399 offline | Add customer "ဒေါ်နီလာ (စမ်းသပ်)", phone `09999990001` | Generates temp UUID; saved to `sync_queue`; searchable in lookup immediately. | Customer lookup returns temp record; `sync_queue` records `CREATE_CUSTOMER`. |
| **T04** | **Offline Rental Creation** | Port 54399 offline, customer & items cached | Book item `TEST-001` for Nov 28–30 with 20,000 MMK advance | Rental queued with temp rental ID; item shows blocked on calendar locally. | Rental appears on dashboard; `sync_queue` records `CREATE_RENTAL`. |
| **T05** | **Offline Partial Payment** | Port 54399 offline, rental exists | Record partial payment of 10,000 MMK cash | Payment queued as `CREATE_PAYMENT`; balance due reduces immediately. | UI reflects 10,000 MMK reduction; `sync_queue` updated. |
| **T06** | **Offline Return Flow** | Port 54399 offline, active rental | Complete return with 1 missing piece and 5,000 MMK damage fee | Status mutates to `returned`; `RETURN_RENTAL` queued; item condition stored. | Rental moves to returned list; damage fee logged in local reports. |
| **T07** | **Offline Set Reads** | Port 54399 offline | Navigate to `/sets` | Cached sets render without unhandled error. Offline indicator visible. | HTTP 200/cached view; no console crash or blank screen. |
| **T08** | **Offline Financial Dashboard** | Port 54399 offline | Navigate to `/money` | Calculates financials from local records; displays "Offline Estimate" badge. | Warning pill shown: "စက်တွင်း ခန့်မှန်းချက် (Estimated Offline)". |
| **T09** | **Browser Restart with Pending Queue** | 3 pending mutations in `sync_queue` | Close Chrome process completely, reopen `http://127.0.0.1:3099` | All 3 mutations remain in `sync_queue` with status `pending`. | IDB inspection confirms 3 records persisted on disk. |
| **T10** | **Interrupted Sync & ID Recovery** | Pending customer + rental, simulate reload mid-sync | Sync customer, simulate reload before rental syncs | `sync_id_mappings` resolves server customer UUID for the pending rental. | Rental successfully binds server UUID on subsequent sync attempt. |
| **T11** | **Duplicate Sync Prevention** | Simulated server network timeout on ACK | Re-send queued operation with same `idempotency_key` | Server ignores duplicate or returns existing ID; no duplicate rows created. | Exact 1 record exists in target table; op marked `synced`. |
| **T12** | **Concurrent Browser Tabs** | 2 tabs open on `http://127.0.0.1:3099` | Click "Sync Now" in both tabs simultaneously | Web Lock (`navigator.locks`) grants exclusive queue access to Tab 1; Tab 2 waits. | Zero race condition or interleaved duplicate API calls. |
| **T13** | **Conflicting Booking Quarantine** | Server has confirmed booking for `TEST-001` | Sync offline rental contending for same dates | Contending rental created with `status = 'pending_conflict'`; `offline_conflicts` logged. | Existing server booking remains `booked`; contending has `is_active = false`. |
| **T14** | **Database Unavailable Health Check** | Port 54399 offline | Probe `GET http://127.0.0.1:3099/api/health` | Returns HTTP 503 within 1500ms with `database.connected: false`. | `connected: false`, latency < 1500ms, status 503. |
| **T15** | **Database Recovery & FIFO Flush** | 5 queued offline operations, port 54399 online | Trigger `syncNow()` | Operations process in strict chronological order; cache refreshes cleanly. | `sync_queue` status transitions to `synced`; counts decrement to 0. |

---

## 6. Execution Plan & Gateways

1. **Gate 1 — Preparation (Phase C.2):**
   - Finalize plans, test matrices, and risk assessments.
   - Verify all safety rules and isolation mechanisms.
   - Do NOT modify production code or start databases.
2. **Gate 2 — Isolated Sandbox Setup (Phase C.3):**
   - Stand up isolated directory copy and verify port 3099 binding.
   - Configure synthetic mock database endpoint on port 54399.
3. **Gate 3 — Remediation & Synthetic Verification (Phase C.4):**
   - Apply fixes exclusively within the isolated directory.
   - Execute test scenarios T01 through T15.
4. **Gate 4 — Production Review & Controlled Port (Phase C.5):**
   - Review verified patches before controlled deployment to production.
