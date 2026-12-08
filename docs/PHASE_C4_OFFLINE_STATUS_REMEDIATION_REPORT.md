# PHASE C.4 — OFFLINE STATUS & HEALTH CHECK REMEDIATION REPORT
**Project:** Htwe Htwe Jewelry Rental POS (Hinthada)  
**Production Root:** `C:\Users\hp\antigravity\Htwe Htwe Fancy`  
**Isolated Test Root:** `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`  
**Execution Date:** 2026-12-01  
**Execution Mode:** ISOLATED REMEDIATION & VERIFICATION (NO DOCKER / NO DATABASE)  

---

## 1. EXECUTIVE SUMMARY

In Phase C.4, the two runtime defects identified in Phase C.3.3—excessive health probe latency and inaccurate offline status indication—along with the React hydration warnings (#425, #418, #423), were investigated, remediated, and verified in runtime testing on port `3099`.

### Remediation Scorecard
| Defect / Objective | Before Remediation | After Remediation | Verification Status |
| :--- | :--- | :--- | :---: |
| **Health API Probe Latency** | Took ~7043ms when Supabase was offline (causing launcher timeouts) | Enforces 2000ms timeout via `Promise.race`; resolves in **2090ms** | **VERIFIED (PASS)** |
| **Health Response Cache Headers** | Generic or default Next.js caching | Explicit `no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache` | **VERIFIED (PASS)** |
| **Header Status Indicator** | Misleading green `● အွန်လိုင်း` based solely on `navigator.onLine` | Four distinct states: `အွန်လိုင်း`, `Offline`, `စစ်ဆေးနေသည်`, `ကွန်ရက်မရှိပါ` | **VERIFIED (PASS)** |
| **Overlapping Polling Guard** | None (could race concurrent polls) | `isCheckingRef` guard + request sequence tracking (`requestIdRef`) | **VERIFIED (PASS)** |
| **React Hydration Warnings** | Console logged errors #425, #418, #423 | Initial SSR date mismatch eliminated via client mount state; **0 console errors** | **VERIFIED (PASS)** |
| **Production Files Integrity** | SHA-256 baselines preserved | All production files 100% untouched | **VERIFIED (PASS)** |
| **Unit Test Suite** | 67 tests passing (9 files) | **77 tests passing (10 files)** | **VERIFIED (PASS)** |
| **Production Build** | Previous build | Clean `next build` (18/18 static/dynamic routes, exit code 0) | **VERIFIED (PASS)** |

---

## 2. ROOT CAUSE ANALYSIS

### Root Cause 1: Health Probe Latency
- **Mechanism:** In `src/app/api/health/route.ts`, the Supabase client queried `settings` table without an explicit query timeout. On Windows, Node.js `undici/fetch` attempts TCP connection to closed port `54399` and waits for socket connection timeouts before raising `ECONNREFUSED`. This took **7043ms** per request.
- **Consequence:** The kiosk launcher's health polling (`kiosk-helper.ps1`) timed out after 30 seconds because each health probe took ~7.1s.

### Root Cause 2: Misleading "Online" Status
- **Mechanism:** In `src/components/Header.tsx` and `src/lib/offline/useSync.ts`, `isOnline` was derived exclusively from `navigator.onLine`.
- **Consequence:** `navigator.onLine` only indicates that the device has an OS-level network interface connected to a local router or internet. It has no awareness of whether the local Supabase PostgreSQL service on port `54399` is running. Thus, the header displayed `● အွန်လိုင်း` ("Online") even while all backend REST queries failed with `net::ERR_CONNECTION_REFUSED`.

### Root Cause 3: React Hydration Warnings (#425, #418, #423)
- **Mechanism:** In `src/app/page.tsx`, line 107 rendered `{formatDate(new Date())}` inline in the hero banner text `မြန်မာစံတော်ချိန် (UTC+06:30) • {formatDate(new Date())}`.
- **Consequence:** During static site generation (`next build`), `new Date()` evaluated to the build date (e.g. `27/11/2026`). When hydrated on the client browser on a subsequent date (e.g. `01/12/2026`), React encountered a text content mismatch between the server-rendered HTML and client DOM, triggering React error #425, cascading into #418 and #423.

---

## 3. FILES CHANGED (ISOLATED SANDBOX ONLY)

All changes were strictly limited to `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`:

1. **`src/app/api/health/route.ts`**:
   - Added a `Promise.race` wrapper with a 2000ms timer around the Supabase query.
   - Added cache-control directives: `export const revalidate = 0`, `export const fetchCache = 'force-no-store'`.
   - Explicitly returns HTTP 503 with headers `'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'`, `'Pragma': 'no-cache'`, `'Expires': '0'` when database is disconnected or times out.
2. **`src/lib/offline/useSync.ts`**:
   - Added `ConnectivityState = 'checking' | 'online' | 'offline' | 'network_unavailable'`.
   - Separated OS network status (`isNetworkConnected`) from backend status (`connectivityState`).
   - Implemented `checkHealthNow()` with `isCheckingRef` concurrency guard and `requestIdRef` sequence tracking to discard stale out-of-order responses.
   - Configured 20-second background polling interval with clean teardown on unmount.
3. **`src/components/Header.tsx`**:
   - Replaced static online/offline toggle with a 4-state status button:
     - `online`: Emerald dot + `အွန်လိုင်း` ("Online")
     - `offline`: Amber AlertTriangle icon + `Offline` (Backend Unavailable)
     - `checking`: Amber spinning RefreshCw icon + `စစ်ဆေးနေသည်` ("Checking...")
     - `network_unavailable`: Rose WifiOff icon + `ကွန်ရက်မရှိပါ` ("No Network")
   - Clicking the badge manually invokes `checkHealthNow()`.
4. **`src/app/page.tsx`**:
   - Eliminated SSR date hydration mismatch by moving live client date rendering to a client-mounted state (`todayDisplay`) populated after mount.
5. **`tests/unit/healthAndConnectivity.test.ts`**:
   - Added 10 automated unit tests covering all health check requirements, timeouts, cache headers, connectivity states, concurrency guards, and stale response rejection.

---

## 4. AUTOMATED TEST & BUILD RESULTS

### A. Vitest Suite Execution
```
 RUN  v2.1.9 C:/Users/hp/antigravity/Htwe Htwe Fancy Isolated Test

 ✓ tests/unit/operations.test.ts (14 tests) 20ms
 ✓ tests/unit/money.test.ts (3 tests) 10ms
 ✓ tests/unit/pieces.test.ts (4 tests) 12ms
 ✓ tests/unit/booking.test.ts (6 tests) 41ms
 ✓ tests/unit/inventoryIntelligence.test.ts (5 tests) 76ms
 ✓ tests/unit/marketing.test.ts (13 tests) 93ms
 ✓ tests/unit/crm.test.ts (13 tests) 83ms
 ✓ tests/unit/lateFee.test.ts (5 tests) 20ms
 ✓ tests/unit/format.test.ts (4 tests) 47ms
 ✓ tests/unit/healthAndConnectivity.test.ts (10 tests) 2059ms

 Test Files  10 passed (10)
      Tests  77 passed (77)
   Duration  6.41s
```
*Result:* **100% Pass** (77/77 tests passed). Probe timeout verified at 2015ms.

### B. TypeScript Compilation
`npx tsc --noEmit` executed with **Exit Code 0** (zero type errors).

### C. Isolated Production Build
`npx next build` compiled successfully:
- 18 static/dynamic routes generated.
- `ƒ /api/health` identified as server-rendered dynamic endpoint.
- Zero fatal build warnings or errors.

---

## 5. RUNTIME VERIFICATION (PORT 3099)

The isolated application was started with `start-isolated-test.bat` (PID `22512`):

1. **Health Probe Verification:**
   - Command: HTTP GET to `http://127.0.0.1:3099/api/health`
   - **HTTP Status:** `503 Server Unavailable`
   - **Latency:** **2090 ms** (previously 7043 ms)
   - **Cache Headers:**
     - `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`
     - `Pragma: no-cache`
     - `Expires: 0`
   - **Payload:** `{"status":"degraded","uptimeSeconds":41,"database":{"configured":true,"connected":false,"latencyMs":2008},...}`
2. **Browser Subagent Visual & Console Verification:**
   - **Host-observed origin:** `http://127.0.0.1:3099` (Host facts verified)
   - **Header Connectivity Badge:** Initially displays `စစ်ဆေးနေသည်` ("Checking..."), then transitions to `Offline` (dark amber pill with alert triangle icon, tooltip `"ဆာဗာ ချိတ်ဆက်မရပါ (Offline Mode)"`).
   - **Console Errors:** **0 errors reported.** React hydration warnings (#425, #418, #423) were completely eliminated.
   - **Route Navigation:** Dashboard, Items, Customers, Rentals, Money, Sets all load cleanly with HTTP 200.
   - **Screenshot:** Captured at `browser_evidence/852935d5-3d94-49d1-bfa0-fb7826cad2b7/final_step_8.png`.
3. **Safe Shutdown:**
   - Application safely stopped via `stop-isolated-test.bat`.
   - Process `22512` cleanly terminated. Port `3099` listener closed.

---

## 6. PRODUCTION INTEGRITY VERIFICATION

All production files were verified against established SHA-256 baselines and remain **100% UNTOUCHED**:

| Production File | Baseline SHA-256 Hash | Current Verification | Status |
| :--- | :--- | :--- | :---: |
| `scripts/kiosk-helper.ps1` | `5E8029E9EA6C0271E83EB3F12F2B0CFC22BC01FEDC1D5BAE2D9CA8880F44F523` | `5E8029E9...` | **MATCH (UNTOUCHED)** |
| `start-htwe-htwe-pos.bat` | `A330218F47A68351EA3D3FA74B3FF1B07C2376C12E40A8B4A62B739D5AB9EBD8` | `A330218F...` | **MATCH (UNTOUCHED)** |
| `stop-htwe-htwe-pos.bat` | `6F83346273A6CA33383BF57BF3E072F41888AE452B7379EBA7BECBE65B109679` | `6F833462...` | **MATCH (UNTOUCHED)** |
| `supabase/config.toml` | `5EA558CD96481763EB53BBC0C28C5F181113246A36F2ADB4A0A64543B2EFE7A9` | `5EA558CD...` | **MATCH (UNTOUCHED)** |
| Production `.env.local` | Production credentials preserved | Untouched | **MATCH (UNTOUCHED)** |

- **Production Port 3001:** Untouched; closed.
- **Protected Ports (5432, 54333, 55421, 55422):** Untouched; closed.
- **Docker Desktop:** Remained completely offline throughout this phase.

---

## 7. REMAINING LIMITATIONS & NEXT STEPS

1. **Current Operating Mode:** The application is operating in verified offline-first mode without a live PostgreSQL backend.
2. **Phase C.5 Scope:** Offline queueing, optimistic local storage writes in IndexedDB, and bi-directional synchronization tests remain to be conducted in subsequent phases.
3. **Database Block:** Docker Desktop and Supabase stack provisioning remain intentionally blocked until interactive authorization.
