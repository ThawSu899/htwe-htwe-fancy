# Htwe Htwe Jewelry Rental Manager (ထွေးထွေး ရတနာ အငှားဆိုင်)

A mobile-first, Burmese-language, offline-capable Progressive Web App (PWA) built for a costume jewelry rental shop in **Hinthada (ဟင်္သာတမြို့), Myanmar**.

---

## 🌟 Key Features

1. **Burmese Unicode UI & Self-Hosted Fonts**:
   - Centralized Burmese i18n dictionary ([src/lib/i18n/mm.ts](./src/lib/i18n/mm.ts)).
   - `Noto Sans Myanmar` bundled via `next/font/google` (with `Pyidaungsu`/`Padauk` fallbacks) so typography works reliably offline.
   - Instant toggle between **Burmese numerals (၁၂၃)** and **Western numerals (123)**.
   - Kyat (MMK) formatting with thousands separators and `DD/MM/YYYY` Myanmar date format.

2. **Costume & Fancy Jewelry Inventory, Sets & Photo Checks**:
   - Tracks piece counts (`items.pieces_count`, `rental_items.pieces_out`, `rental_items.pieces_in`) and condition states (`good`, `minor_damage`, `damaged`, `missing`).
   - Automated discrepancy warnings when returned pieces are fewer than checkout or damaged/missing.
   - Direct camera/gallery capture (`PhotoUploadInput` and `SideBySidePhoto`) with client-side JPEG compression, Supabase Storage upload when online, and compressed local data-URL fallback when offline.

3. **Database-Level Double-Booking Prevention & Conflict Queue**:
   - Enforced in PostgreSQL via `btree_gist` exclusion constraint on `rental_items(item_id, blocked_range) WHERE (is_active = true)`.
   - Automatic buffer-day blocking and release on return/cancellation via database triggers.
   - Offline booking conflict resolution UI at `/conflicts`.

4. **Offline-First Sync & Accurate Health Monitoring**:
   - IndexedDB local queue (`src/lib/offline/`) syncs pending rentals, returns, and mutations back to Supabase when connectivity returns.
   - `/api/health` enforces a strict 2-second probe timeout with explicit `no-store` headers and is excluded from the Service Worker cache so the header accurately reports `အွန်လိုင်း`, `Offline`, `စစ်ဆေးနေသည်`, or `ကွန်ရက်မရှိပါ`.
   - Service Worker (`public/sw.js`) precaches core POS routes and PNG/SVG PWA icons (`manifest.json`).

5. **Operations, CRM, Marketing & Financial Tracking**:
   - Dedicated modules for **Customers & Analytics**, **Sets**, **Calendar**, **Money Reports & Repairs**, **Marketing & Promotions**, **Staff Operations**, and **Audit History**.

---

## 🔒 Current Access & Security Model (Important)

As of **Phase 2 (Permanent Authentication Removal)**, the app runs **without a login screen** for frictionless in-shop counter use, using Supabase **anonymous client access** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) on operational tables.

> **Do NOT expose this app directly to the public internet without an outer access control layer.**
> See [docs/SECURITY_ASSESSMENT.md](./docs/SECURITY_ASSESSMENT.md) for the exact table-level exposure matrix and recommended deployment hardening:
> - Run on local shop Wi-Fi or a private VPN (**Tailscale**).
> - Or place behind **Cloudflare Access** / reverse-proxy HTTP Basic Auth.
> - Never prefix `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL` with `NEXT_PUBLIC_`.

*(Legacy login routes `/login` redirect directly to `/` via `src/middleware.ts`.)*

---

## 🛠️ Local Setup

### 1. Configure Environment Variables
Copy [`.env.example`](./.env.example) to `.env.local` and fill in your local or Supabase project values:

```powershell
Copy-Item .env.example .env.local
```

Required client variables:
- `NEXT_PUBLIC_SUPABASE_URL` — e.g. `http://127.0.0.1:55421` (local) or your Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon public key.

CLI/test-only variables (never sent to the browser):
- `DATABASE_URL` — direct PostgreSQL connection string for migrations, backups, and DB tests.
- `SUPABASE_SERVICE_ROLE_KEY` — optional, maintenance scripts only.

### 2. Database Schema & Optional Seed
Apply SQL migrations in `supabase/migrations/` in order (starting from `01_schema.sql`), and optionally run `supabase/seed/seed.sql` for sample data.

If you plan to upload photos directly to Supabase Storage as anonymous shop devices, update the `storage.objects` INSERT policy accordingly (otherwise the app automatically falls back to compressed local JPEG data URLs).

---

## 🧪 Testing & Verification

```powershell
# Unit tests (Vitest)
npm run test

# TypeScript check
npx tsc --noEmit

# Lint
npm run lint

# Production build
npm run build

# Real PostgreSQL booking conflict & security tests (requires DATABASE_URL)
npm run test:db
npm run test:security
```

---

## 🚀 Running the App

```powershell
npm install
npm run dev
```

For shop kiosk launch/stop on Windows, see [docs/LOCAL_KIOSK_SETUP.md](./docs/LOCAL_KIOSK_SETUP.md) (`start-htwe-htwe-pos.bat` / `stop-htwe-htwe-pos.bat`).
