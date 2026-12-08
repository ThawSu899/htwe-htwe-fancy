# Htwe Htwe Jewelry Rental — Version 1.0.0 Release Notes

**Release Version:** `v1.0.0`  
**Release Date:** 2026-11-26  
**Build Status:** Next.js 14 Production Build (Static & SSR Optimized)  
**TypeScript Check:** Zero Errors (`tsc --noEmit` Passed)  
**Unit & UAT Tests:** 100% Passed (22 Unit Tests + 37/37 UAT Scenarios)

---

## 1. Overview

**Htwe Htwe Jewelry Rental Manager** is a specialized, offline-first rental management system built for Htwe Htwe Jewelry in Hinthada, Myanmar. The application features a Burmese-first user interface styled in a modern Black & Gold luxury aesthetic, direct authentication-free local store access, strict Burmese jewelry rental business rules, and two-way conflict-resilient offline synchronization.

---

## 2. Completed Features

### 💎 Inventory & Jewelry Sets
- **Single & Set Management:** Create, categorize, edit, and track physical jewelry pieces with daily rental rates and replacement valuations.
- **Set Architecture:** Manage bundled jewelry sets with fixed-rate or sum-of-components pricing. Single-set uniqueness constraint (`uq_physical_item_single_set`) prevents items from existing in multiple sets.
- **Damage Protection:** Permanent damage lifecycle enforcement (`trg_enforce_permanent_damaged`). Damaged items can never transition back to available or be rented (`trg_prevent_damaged_item_rental`).
- **Paginated Listing:** High-performance responsive inventory cards with 24 items per page.

### 👥 Customers
- **Customer Profiles:** Fast contact and address indexing with NRC and phone lookup (`customersDal.searchByPhone`).
- **Profile Reuse:** Automatic association of existing customer profiles with new rentals without duplicate creation.
- **Soft Deletion & Recovery:** Non-destructive soft deletion (`deleted_at`) with full audit history tracking.

### 📅 Rentals & Booking Calendar
- **Date Range Engine:** Dynamic buffer days calculation (before/after) protecting pickup and cleaning turnaround windows.
- **Double Booking Prevention:** PostgreSQL GiST exclusion constraints (`no_double_booking`) prevent overlapping item rentals across individual or set bookings.
- **Status Lifecycle:** `booked` ➔ `picked_up` ➔ `returned` or `cancelled`.

### 💰 Cash Payments & Pricing Integrity
- **Currency:** Strict Myanmar Kyat (`MMK`) only. Formatted with Burmese grouping and English numerals.
- **Cash Payments Only:** Enforced cash payment method (`payment_method = 'cash'`).
- **Deposit & Late Fee Rule:** Deposit is permanently `0 MMK` and Late Fee is permanently `0 MMK` per store policy.
- **Payment Ledger:** Partial advances, balance settlements, damage fee compensation, and idempotency protection (`idempotency_key`).

### 🔄 Offline-First Architecture & Conflict Resolution
- **IndexedDB Storage:** Full offline persistence for items, customers, rentals, and payments via Dexie/IndexedDB.
- **Service Worker (PWA):** Application shell caching (`/`, `/manifest.json`, `/icon.svg`) with Network-First navigation fallback.
- **Background Sync Queue:** Auto-synchronization on network reconnect with dependency ordering.
- **Anti-First-Sync-Wins Conflict Resolution:** Conflicting offline bookings are captured in `offline_conflicts` with `pending_conflict` status without demoting or overwriting confirmed online bookings.

### 📊 Business Dashboard & Analytics
- **Inventory KPIs:** Real-time metrics for total items, available items, currently rented items, and damaged inventory.
- **Financial Analytics:** Total collected revenue, total billed revenue, outstanding customer balances, and payment collection counts.
- **Temporal Reports:** Daily and monthly business reports localized to Myanmar Timezone (`UTC+06:30`).

---

## 3. Technology Stack

- **Framework:** Next.js 14.2.35 (App Router, React 18)
- **Styling:** Tailwind CSS (Custom Black `#0F0F11` & Myanmar Gold `#E6B800` Theme)
- **Database:** PostgreSQL 15+ (Local Supabase & Cloud Supabase)
- **State & DAL:** Modular Data Access Layer (`src/lib/dal/`) with Dexie IndexedDB cache fallback
- **Offline & PWA:** Service Worker v2 (`public/sw.js`) + Manifest (`public/manifest.json`)
- **Testing:** Vitest 2.1 + Custom Node PostgreSQL UAT Suite

---

## 4. Known Limitations & Store Guidance

1. **Local Network / Single Store Scope:**
   - Designed for shop counter staff with shared device access; multi-tenant user authentication has been permanently removed in favor of anonymous public store access.
2. **Offline Photo Uploads:**
   - Large photo files taken while offline are cached locally in IndexedDB and uploaded upon full network restoration.
3. **Currency & Payment Methods:**
   - Card, mobile money, and foreign currencies are disabled by policy. All transactions are recorded in MMK cash.

---

## 5. Database Migration Requirements

Production deployment requires executing the 4 consolidated migrations in exact sequence:
1. `supabase/migrations/01_schema.sql`
2. `supabase/migrations/20261125012500_phase4_add_enums.sql`
3. `supabase/migrations/20261125013000_phase4_consolidated_final.sql`
4. `supabase/migrations/20261125235000_fix_fn_audit_logger.sql`
