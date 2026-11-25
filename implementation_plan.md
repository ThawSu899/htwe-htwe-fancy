# Implementation Plan: Htwe Htwe Jewelry Rental Manager (ထွေးထွေး ရတနာ ငှားရမ်းမှု စီမံခန့်ခွဲမှု)

## 1. Executive Summary & Architecture Overview

"Htwe Htwe Jewelry Rental Manager" is a mobile-first, Burmese-language Progressive Web App (PWA) tailored for the daily operations of a jewelry rental business in Hinthada, Myanmar. All data is entered manually by staff with zero AI/OCR/external API dependencies.

### Technical Stack
- **Framework**: Next.js 14/15 (App Router) + TypeScript + Tailwind CSS
- **Database & Auth & Storage**: Supabase (PostgreSQL with `btree_gist`, Row Level Security, Supabase Storage buckets for item photos, NRC photos, and return inspection photos)
- **State & Data Access Layer**: Modular data-access layer (`/src/lib/dal/`) isolating Supabase queries from UI components to enable seamless future offline caching/syncing.
- **PWA**: Installable web app with Web App Manifest, Service Worker caching, offline fallback, and standalone display mode.
- **Typography & Localization**:
  - `Noto Sans Myanmar` font configuration in Tailwind.
  - Centralized i18n dictionary (`/src/lib/i18n/mm.ts`) containing all UI strings in Burmese Unicode.
  - Number system utility with toggling between Burmese numerals (`၀-၉`) and Western numerals (`0-9`).
  - Date helper for `DD/MM/YYYY` format and Kyat (`MMK`) currency formatter with thousands separators (`၁,၀၀၀ ကျပ်` / `1,000 Ks`).

---

## 2. Weight Unit System & Math

Traditional Myanmar jewelry measurement system:
- **1 Kyattha (ကျပ်သား)** = 16 Pe (ပဲ)
- **1 Pe (ပဲ)** = 8 Yway (ရွေး)
- **1 Kyattha (ကျပ်သား)** = $16 \times 8 = 128$ Yway (ရွေး)

### Representation Strategy:
- **Database Storage**: Pure integer in **Yway (ရွေး)** (`weight_yway`).
- **Conversion Functions**:
  - `toYway(kyattha: number, pe: number, yway: number): number` $\rightarrow$ `(kyattha * 128) + (pe * 8) + yway`
  - `fromYway(totalYway: number): { kyattha: number, pe: number, yway: number }`
    - `kyattha = Math.floor(totalYway / 128)`
    - `pe = Math.floor((totalYway % 128) / 8)`
    - `yway = (totalYway % 128) % 8`
  - `formatWeight(totalYway: number, useBurmeseDigits: boolean): string` $\rightarrow$ `"X ကျပ်သား Y ပဲ Z ရွေး"`
- **Weight Input UI**: A specialized 3-field component (`Kyattha`, `Pe`, `Yway`) ensuring values within standard fractional limits ($pe < 16, yway < 8$) while synchronizing integer Yway to form state.

---

## 3. Database Schema, Constraints & Logic

### Tables

1. **`settings`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `buffer_days_before`: `int default 0`
   - `buffer_days_after`: `int default 1`
   - `default_late_fee_per_day`: `numeric default 5000`
   - `updated_at`: `timestamptz default now()`

2. **`items`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `code`: `text unique not null` (e.g., `N-001`, `B-002`, `R-005`)
   - `name`: `text not null`
   - `set_group`: `text` (e.g., `မင်္ဂလာဆောင် ဝတ်စုံပြည့်`)
   - `weight_yway`: `int not null check (weight_yway > 0)`
   - `purchase_price`: `numeric default 0`
   - `daily_rent_price`: `numeric not null check (daily_rent_price >= 0)`
   - `late_fee_per_day`: `numeric not null check (late_fee_per_day >= 0)`
   - `status`: `text not null default 'in_shop' check (status in ('in_shop', 'rented', 'cleaning', 'repair'))`
   - `photo_url`: `text`
   - `notes`: `text`
   - `deleted_at`: `timestamptz`

3. **`customers`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `name`: `text not null`
   - `phone`: `text unique not null`
   - `phone2`: `text`
   - `address`: `text`
   - `nrc_photo_url`: `text`
   - `notes`: `text`
   - `flagged`: `boolean default false`
   - `deleted_at`: `timestamptz`

4. **`rentals`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `customer_id`: `uuid not null references customers(id)`
   - `pickup_date`: `date not null`
   - `return_date`: `date not null check (return_date >= pickup_date)`
   - `actual_return_date`: `date`
   - `rental_fee`: `numeric not null default 0`
   - `advance_paid`: `numeric not null default 0`
   - `deposit_amount`: `numeric not null default 0`
   - `status`: `text not null default 'booked' check (status in ('booked', 'picked_up', 'returned', 'cancelled'))`
   - `notes`: `text`
   - `created_by`: `uuid references auth.users(id)`
   - `created_at`: `timestamptz default now()`
   - `deleted_at`: `timestamptz`

5. **`rental_items`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `rental_id`: `uuid not null references rentals(id) on delete cascade`
   - `item_id`: `uuid not null references items(id)`
   - `weight_out_yway`: `int not null check (weight_out_yway > 0)`
   - `weight_in_yway`: `int`
   - `photo_out_url`: `text`
   - `photo_in_url`: `text`
   - `blocked_range`: `daterange not null`
   - `is_active`: `boolean not null default true` (synchronized by trigger based on rental status not in `('returned', 'cancelled')` and `deleted_at is null`)

6. **`payments`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `rental_id`: `uuid not null references rentals(id) on delete cascade`
   - `type`: `text not null check (type in ('advance', 'balance', 'deposit_in', 'deposit_refund', 'late_fee', 'damage_fee'))`
   - `amount`: `numeric not null check (amount > 0)`
   - `paid_at`: `timestamptz default now()`
   - `created_by`: `uuid references auth.users(id)`

7. **`repairs`**:
   - `id`: `uuid primary key default gen_random_uuid()`
   - `item_id`: `uuid not null references items(id)`
   - `date`: `date not null default current_date`
   - `cost`: `numeric not null check (cost >= 0)`
   - `description`: `text`

8. **`audit_log`**:
   - `id`: `bigserial primary key`
   - `table_name`: `text not null`
   - `record_id`: `uuid not null`
   - `action`: `text not null check (action in ('INSERT', 'UPDATE', 'DELETE', 'SOFT_DELETE'))`
   - `old_data`: `jsonb`
   - `new_data`: `jsonb`
   - `user_id`: `uuid`
   - `created_at`: `timestamptz default now()`

### Preventing Double Booking (PostgreSQL Exclusion Constraint)
- Enable extension `btree_gist`.
- To prevent overlapping bookings while taking buffer days into account:
  - When a rental item is created or updated, a trigger computes `blocked_range`:
    `daterange(pickup_date - buffer_days_before, return_date + buffer_days_after + 1, '[)')`.
  - An exclusion constraint is placed on `rental_items`:
    ```sql
    ALTER TABLE rental_items
    ADD CONSTRAINT no_double_booking
    EXCLUDE USING gist (
      item_id WITH =,
      blocked_range WITH &&
    )
    WHERE (is_active = true);
    ```
  - When rental status becomes `returned` or `cancelled`, or rental/rental_item is soft-deleted, `is_active` is toggled to `false`, releasing the exclusion lock cleanly.

### Audit Logging Triggers
- Generic PostgreSQL trigger function `fn_audit_logger()` attached to `items`, `customers`, `rentals`, `rental_items`, `payments`, `repairs`.
- Logs user ID from `auth.uid()`, records full row changes in `old_data` and `new_data`, and flags `SOFT_DELETE` if `deleted_at` was transitioned from `null` to non-null.

### Row Level Security (RLS) & Roles
- Profile table or `auth.jwt() -> app_metadata`:
  - `owner`: full read, insert, update on all tables, soft delete permission.
  - `staff`:
    - Full access to day-to-day operations (`items`, `customers`, `rentals`, `rental_items`, `payments`, `repairs`).
    - **Denied**: `DELETE` / soft-delete updates (`deleted_at is not null`).
    - **Denied**: reading `purchase_price` or reading summary `Money` analytics / profit metrics.
    - **Denied**: altering item base prices.

---

## 4. Screen-by-Screen User Workflows (Staff Mobile Experience)

1. **Today (ဒီကနေ့ လုပ်ငန်းများ - Home)**:
   - High-contrast summary cards:
     - 📤 **ယနေ့ ပစ္စည်းထုတ်ရန်** (Pickups due today)
     - 📥 **ယနေ့ ပြန်အပ်ရန်** (Returns expected today)
     - ⚠️ **ရက်ကျော်နေသော စာရင်းများ** (Overdue rentals)
   - Overdue cards show customer name, phone with direct tap-to-call link (`tel:`), days late, and current accrued late fee.
   - Quick search bar and quick action buttons.

2. **Items (ရတနာပစ္စည်းများ စာရင်း)**:
   - Code & name search, status filters (ဆိုင်တွင်းရှိ, ငှားထားဆဲ, ဆေးကြောသန့်စင်ဆဲ, ပြင်ဆင်ဆဲ).
   - Card view with item photo thumbnail, code, Burmese weight, rent price/day.
   - Add Item / Edit Item modal with standard Kyattha-Pe-Yway inputs.
   - "ပုံတူပွားမည်" (Duplicate) button to quickly register similar items.
   - CSV import module for bulk initial stock ingestion with validation.

3. **Booking Calendar (ကြိုတင်ရက်ချိန်း ပြက္ခဒိန်)**:
   - Visual timeline / schedule view per item.
   - Month & Week views showing reserved spans.
   - Buffer periods explicitly highlighted in light grey hatching.
   - Tap on reserved block to view customer and rental details.

4. **New Rental Flow (အသစ်ငှားရမ်းခြင်း - Core Flow)**:
   - **Step 1: Customer Lookup**: Search by phone. If found, auto-fills NRC photo, name, address, and warns if `flagged = true`. If not found, inline form allows creating a new customer without losing progress.
   - **Step 2: Dates Selection**: Pickup date and Return date selection with automatic date difference calculation.
   - **Step 3: Item Picker**: Code lookup dropdown / searchable picker filtering *only* available items (excluding items blocked by `blocked_range` overlapping the chosen dates + buffers).
   - **Step 4: Financial Calculation**:
     - Total rental fee = $\sum (\text{item.daily\_rent\_price} \times \text{rental\_days})$.
     - Advance payment input (စရန်ငွေ).
     - Security deposit amount input (အာမခံစပေါ်ငွေ).
     - Remaining balance display (ကျန်ငွေ).
   - **Step 5: Inspection Photo Out**: Upload or snap baseline photos for checkout.
   - **Step 6: Final Review Modal**: Burmese summary sheet with big confirmation button.

5. **Return Flow (ပစ္စည်းပြန်အပ်ခြင်း စစ်ဆေးမှု)**:
   - Item-by-item verification list:
     - Outgoing weight (`weight_out_yway`) shown vs input field for returned weight (`weight_in_yway`).
     - **Weight Discrepancy Alert**: Prominent bright red warning if returned weight is less than outgoing weight.
     - Side-by-side photo comparison: `photo_out` thumbnail next to incoming `photo_in` camera capture.
   - **Late Fee Calculation**:
     - If $\text{actual\_return\_date} > \text{return\_date}$, auto-calculate:
       $\text{Late Days} \times \sum \text{item.late\_fee\_per\_day}$.
   - **Settlement & Deposit Handling**:
     - Net refund or additional balance due:
       $\text{Deposit} - (\text{Unpaid Balance} + \text{Late Fee} + \text{Damage Deductions})$.
     - One-click record of `deposit_refund` or remaining payment.
     - Status updates to `returned`, item statuses update to `cleaning` or `in_shop`.

6. **Customers (ဖောက်သည်များ စာရင်း)**:
   - Search by phone number.
   - Flagging toggle with reason notes (e.g. past weight discrepancy or payment delay).
   - Comprehensive rental history list with statuses and financial summaries.

7. **Money / Finance (ငွေစာရင်း အစီရင်ခံစာ - Owner Only)**:
   - Date range selector (ယနေ့, ယခုလ, စိတ်ကြိုက်ရက်စွဲ).
   - **Distinct Separation**:
     - 💰 **အမှန်တကယ်ရရှိသော ဝင်ငွေ (Actual Revenue)**: Advance + Balance fees collected.
     - 🛡️ **လက်ဝယ်ထိန်းသိမ်းထားသော စပေါ်ငွေ (Deposits Held)**: Kept completely separate from income to avoid misleading accounting.
     - ⏳ **ရရန်ကျန်ငွေများ (Unpaid Balances)**.
     - 🔧 **ပြင်ဆင်စရိတ်များ (Repair Costs)**.
   - **Per-Item ROI / Performance Table**: Item code, Total Rent Income vs Total Repair Costs, Net Profit.

---

## 5. Work Division: Agent A vs Agent B

### Agent A: Database, Constraints, Booking Logic & Tests
- **A1**: PostgreSQL migration scripts:
  - Tables creation (`items`, `customers`, `rentals`, `rental_items`, `payments`, `repairs`, `audit_log`, `settings`).
  - Enable `btree_gist` extension.
  - Double booking exclusion constraint using GIST on `(item_id, blocked_range)` with trigger for buffer days.
  - Soft-delete triggers and audit logging trigger function.
  - RLS policies for `owner` and `staff` roles.
- **A2**: Seed dataset (`seeds.sql`):
  - 10 realistic Myanmar jewelry rental items (bracelets, necklaces, earrings with codes like `NK-001`, `BR-001`, `ER-001`, prices, and exact weights in Yway).
  - 3 sample customers with local phone numbers and addresses in Hinthada.
- **A3**: Core Business Logic & Data Access Layer (`/src/lib/`):
  - Weight conversion math (`toYway`, `fromYway`, `formatWeight`).
  - Booking conflict detection & buffer window calculator.
  - Late fee calculation engine.
  - Isolated DAL functions (`itemsDal`, `rentalsDal`, `customersDal`, `financeDal`).
- **A4**: Automated Unit & Integration Tests:
  - Unit tests for weight conversion edge cases.
  - Unit tests for late fee calculation (on-time, 1 day late, multiple days late with item-specific rates).
  - Booking overlap test cases verifying buffer before/after and exclusion constraint behavior.

### Agent B: UI, Forms, Burmese i18n & Mobile PWA
- **B1**: Project Foundation & PWA setup:
  - Next.js setup with Tailwind CSS, Lucide icons, `Noto Sans Myanmar` typography.
  - Mobile-first responsive layout with bottom navigation bar for staff.
  - PWA manifest (`manifest.json`), service worker, and icons.
- **B2**: Localization & Burmese UI Utilities:
  - Centralized Burmese translation dictionary (`/src/lib/i18n/mm.ts`).
  - Burmese $\leftrightarrow$ Western numerals converter hook & toggle switch component.
  - Currency & date formatting components.
- **B3**: Specialized UI Components:
  - `WeightInput` (Kyattha / Pe / Yway 3-input group).
  - `WeightDisplay` badge with discrepancy alert color-coding.
  - Image preview & camera capture upload component.
  - Phone lookup customer selector.
- **B4**: All 7 Screens Implementation:
  - Today Dashboard with quick action cards.
  - Items catalog, Add/Edit modal, duplicate button, and CSV upload parser.
  - Booking Calendar with visual timeline and shaded buffer days.
  - New Rental wizard with inline customer creation and summary step.
  - Return workflow with side-by-side photo inspection and deposit refund math.
  - Customers registry and flagged status indicators.
  - Money & Profit Analytics dashboard with Owner-only guard.
- **B5**: Documentation:
  - Complete `README.md` covering Supabase project setup, env vars, running migrations, seeding, running tests, and starting the local server.

---

## 6. Verification & Test Plan

1. **Unit Testing**:
   - Run test suite with Vitest:
     - Weight conversions: `1 kyattha = 128 yway`, `1 pe = 8 yway`, remainder checks, formatting in both Burmese and Western numerals.
     - Overlap / double-booking calculations including `buffer_days_before = 0` and `buffer_days_after = 1`.
     - Late fee math calculations.
2. **Database Verification**:
   - Execute migrations against local Supabase / PostgreSQL.
   - Insert overlapping reservation attempt $\rightarrow$ confirm PostgreSQL `no_double_booking` exclusion error is raised.
   - Insert cancellation / return $\rightarrow$ confirm slot frees up.
   - Perform update/delete $\rightarrow$ confirm entry in `audit_log`.
3. **End-to-End User Flow Verification**:
   - Check mobile layout across phone viewports.
   - Test full rental cycle: Create Customer $\rightarrow$ Book Items $\rightarrow$ Pickup $\rightarrow$ Inspect & Return $\rightarrow$ Calculate Deposit & Refund $\rightarrow$ Check Money report.
