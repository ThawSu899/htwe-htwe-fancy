# PHASE C.2 — OFFLINE ARCHITECTURE REMEDIATION PLAN
**Project:** Htwe Htwe Jewelry Rental POS (ထွေးထွေး ရတနာ အငှားဆိုင်)  
**Document Reference:** `docs/PHASE_C2_REMEDIATION_PLAN.md`  
**Execution Target:** Isolated Test Copy (`Htwe Htwe Fancy Isolated Test`)  
**Production Status:** Zero Production Code Modifications in this Phase  
**Date:** November 2026  

---

## 1. Overview & Architectural Goals

The deep verification audit (Phase C.1) demonstrated that while the core rental booking and cash payment offline paths are resilient, critical vulnerabilities exist in inventory writes, set management, network reachability heuristics, temporary ID persistence, health route caching, and data freshness visibility.

This document details the engineering specifications for remediating each defect within the isolated test environment before porting to production.

---

## 2. Remediation Specifications by Domain

### A. Mock Seed Data Elimination
- **Current Defect:**
  When IndexedDB is empty and Supabase is unreachable, `itemsDal.getItems()`, `customersDal.getCustomers()`, and `rentalsDal.getRentals()` fall back to hardcoded arrays (`INITIAL_SEED_ITEMS`, `INITIAL_SEED_CUSTOMERS`, `localRentalsStore`). This causes fictitious inventory and rentals to appear on the production dashboard.
- **Remediation Plan:**
  1. Introduce an explicit environment flag: `NEXT_PUBLIC_DEMO_MODE=true|false`.
  2. In production (`NEXT_PUBLIC_DEMO_MODE=false`), completely disable mock fallbacks in all DAL modules.
  3. When IndexedDB has zero records and the backend is unreachable, the DAL returns an empty array `[]`.
  4. In the UI ([src/app/page.tsx](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/app/page.tsx)), detect this state and render an informative empty state component:
     ```tsx
     <div className="bg-amber-50 border border-amber-300 rounded-2xl p-6 text-center">
       <WifiOff className="w-8 h-8 text-amber-600 mx-auto mb-2" />
       <h4 className="font-bold font-myanmar text-amber-900">အော့ဖ်လိုင်းဖြစ်နေပါသည်</h4>
       <p className="text-xs font-myanmar text-amber-700">စက်တွင်း၌ သိမ်းဆည်းထားသော အချက်အလက်မရှိသေးပါ။ ကွန်ရက်ချိတ်ဆက်ပြီး ပြန်လည်စတင်ပါ။</p>
     </div>
     ```

### B. Items Offline Operations
- **Current Defect:**
  [src/lib/dal/items.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/dal/items.ts) attempts direct Supabase writes without an offline fallback. If Supabase is offline, `createItem` and `updateItem` throw unhandled rejections.
- **Remediation Plan:**
  1. Add `enqueueOperation` handling for items:
     - `CREATE_ITEM`: Payload includes item details, client-generated UUID, and `status = 'available'`.
     - `UPDATE_ITEM`: Payload includes item ID and allowed partial updates.
     - `DELETE_ITEM`: Soft deletion payload.
  2. Enforce invariant validation on client before queuing:
     - Enforce `late_fee_per_day: 0`.
     - Enforce permanent damaged-item restriction: If an item's status is `'damaged'`, disallow changing it to `'available'` or `'in_shop'`.
  3. Add matching handlers in [src/lib/offline/sync.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/offline/sync.ts) to execute Supabase `items.insert()` and `items.update()` during sync.

### C. Sets Offline Operations
- **Current Defect:**
  [src/lib/dal/sets.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/dal/sets.ts) lacks a `try/catch` block on `getSets()`, does not read from `getCachedSets()`, and cannot mutate sets offline.
- **Remediation Plan:**
  1. Wrap `setsDal.getSets()` in a `try/catch` block. On network failure, read from IndexedDB `sets` store via `getCachedSets()`.
  2. Implement `setCachedSets()` during online fetches.
  3. Support offline set operations (`CREATE_SET`, `UPDATE_SET`, `DELETE_SET`) via `enqueueOperation`.
  4. Ensure set composition preserves booking availability checks across included items.

### D. Financial Dashboard Offline Reliability
- **Current Defect:**
  [src/lib/dal/money.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/dal/money.ts) invokes `supabase.rpc('get_owner_financial_dashboard')` without `try/catch`. When offline, the RPC throws an unhandled error. Direct queries in `MoneyPage` also fail ungracefully.
- **Remediation Plan:**
  1. In `moneyDal.getOwnerFinancialDashboard()`, wrap the RPC call in a `try/catch`.
  2. On failure, fall back to calculating revenue, cash collected, and outstanding balances from cached rentals (`getCachedRentals()`) and payments.
  3. Attach an `isOfflineEstimate: true` metadata flag to the returned dashboard object.
  4. In `MoneyPage` ([src/app/money/page.tsx](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/app/money/page.tsx)), display an explicit warning banner:
     > ⚠️ **စက်တွင်း ခန့်မှန်းချက် (Estimated Offline Financials):** ဤစာရင်းသည် အော့ဖ်လိုင်း ကာလအတွင်း စက်တွင်းမှတ်တမ်းများပေါ် အခြေခံ၍ တွက်ချက်ထားသော ခန့်မှန်းချက်ဖြစ်ပါသည်။

### E. Network Reachability & Adaptive Backoff
- **Current Defect:**
  [src/lib/offline/useSync.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/offline/useSync.ts) and [sync.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/offline/sync.ts) rely exclusively on `navigator.onLine`. When local Docker/Supabase is offline but host Wi-Fi is connected, `navigator.onLine` evaluates to `true`, causing sync attempts to spam the closed port with `ECONNREFUSED`.
- **Remediation Plan:**
  1. Implement an active endpoint reachability probe:
     ```typescript
     export async function checkServerReachable(timeoutMs = 1500): Promise<boolean> {
       try {
         const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/`
         const controller = new AbortController()
         const timer = setTimeout(() => controller.abort(), timeoutMs)
         const res = await fetch(url, {
           method: 'HEAD',
           headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
           cache: 'no-store',
           signal: controller.signal,
         })
         clearTimeout(timer)
         return res.ok || res.status === 401 || res.status === 404 // Gateway is responding
       } catch {
         return false
       }
     }
     ```
  2. Integrate `checkServerReachable()` before invoking `processSyncQueue()`.
  3. Implement adaptive exponential backoff on consecutive sync failures (5s $\rightarrow$ 15s $\rightarrow$ 30s $\rightarrow$ 60s max).

### F. Sync Reliability & Concurrency Guard
- **Current Defects:**
  - `idMap` (mapping temp client IDs to server UUIDs) is in volatile RAM; lost on browser reload.
  - No cross-tab mutex; multiple open kiosk tabs can trigger duplicate sync requests simultaneously.
  - On retry, PostgreSQL unique constraint violation `23505` on `idempotency_key` is marked as a failure rather than recognized as an existing successful insert.
- **Remediation Plan:**
  1. **Persistent ID Mapping:** Create a new IndexedDB store `sync_id_mappings` with `{ keyPath: 'temp_id' }`. On successful creation, persist `{ temp_id, server_id, created_at }` to disk.
  2. **Cross-Tab Mutex:** Use the Web Locks API:
     ```typescript
     if (navigator.locks) {
       return await navigator.locks.request('htwe_sync_queue_lock', { ifAvailable: true }, async (lock) => {
         if (!lock) return null // Another tab is syncing
         return await doSync()
       })
     }
     ```
  3. **Idempotency Reconciliation:** In `processSyncQueue()`, if an insert returns PostgreSQL error code `23505` (`duplicate key value violates unique constraint`), query the existing record by `idempotency_key`, capture its server UUID into `idMap`, and mark the queued operation as `synced` instead of `failed`.

### G. Health Route Fetch-Cache Bypass
- **Current Defect:**
  Next.js App Router monkey-patches `globalThis.fetch`. The database query in `/api/health` was cached at build time in `.next/cache/fetch-cache/`, serving a stale 2ms HTTP 200 even when port 55421 is closed.
- **Remediation Plan:**
  1. Add explicit route segment configuration in [src/app/api/health/route.ts](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/app/api/health/route.ts):
     ```typescript
     export const dynamic = 'force-dynamic'
     export const revalidate = 0
     ```
  2. Replace `supabase.from('settings').select(...)` with an explicit uncached fetch:
     ```typescript
     const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/settings?select=id&limit=1`, {
       headers: {
         apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
         Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}`,
       },
       cache: 'no-store',
       signal: AbortSignal.timeout(1000),
     })
     ```
  3. If fetch throws or returns non-2xx, return HTTP 503 with `"database": { "connected": false }`.

### H. Data Freshness & Sync State UI Indicators
- **Remediation Plan:**
  1. In [src/components/Header.tsx](file:///c:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/components/Header.tsx):
     - Display live sync state badges:
       - `🟢 Live Server` (when endpoint is reachable)
       - `🟡 Offline Cache` (when serving local IndexedDB data)
       - `🟠 Syncing (N pending)`
       - `🔴 Sync Failed (Retrying...)`
  2. In List Views (Rentals, Items, Customers):
     - Display a subtle chip on newly created offline items: `[စက်တွင်းမှတ်တမ်း - မချိန်ကိုက်ရသေး] (Local - Pending Sync)`.

---

## 3. List of Files Requiring Modification (In Isolated Test Sandbox)

| File Path | Nature of Modification |
| :--- | :--- |
| `src/lib/offline/db.ts` | Add `sync_id_mappings` store; support dynamic DB name from env var. |
| `src/lib/offline/sync.ts` | Add reachability probe; handle `23505` duplicate key; add `CREATE_ITEM`, `CREATE_SET` handlers; use persistent ID map. |
| `src/lib/offline/useSync.ts` | Add Web Locks API cross-tab mutex; adaptive exponential backoff. |
| `src/lib/dal/items.ts` | Remove mock data fallbacks in production mode; add `enqueueOperation` for item creates/updates. |
| `src/lib/dal/sets.ts` | Add `try/catch` with `getCachedSets` fallback; implement `setCachedSets`; add offline mutations. |
| `src/lib/dal/customers.ts` | Remove mock data fallbacks in production mode; improve offline temp lookup. |
| `src/lib/dal/rentals.ts` | Remove mock data fallbacks; integrate persistent ID map lookup. |
| `src/lib/dal/money.ts` | Add `try/catch` on RPC with fallback to local calculations; add `isOfflineEstimate` flag. |
| `src/app/api/health/route.ts` | Add `export const revalidate = 0`; use direct uncached fetch probe with timeout. |
| `src/app/page.tsx` | Add explicit offline empty-state alert component when IndexedDB has no records. |
| `src/components/Header.tsx` | Add detailed data freshness and endpoint reachability indicators. |

---

## 4. Risks and Rollback Strategy

1. **Isolation Verification Gate:**
   - Changes are strictly quarantined inside `Htwe Htwe Fancy Isolated Test` running on port `3099`.
   - The production kiosk on port `3001` remains active and un-rebuilt.
2. **Rollback Plan:**
   - If any unexpected behavior occurs in the isolated test sandbox, the sandbox directory can be deleted immediately with zero impact on production.
   - Production port `3001` has zero dependencies on port `3099` or test files.
