# Htwe Htwe Jewelry Rental Manager (ထွေးထွေး ရတနာ အငှားဆိုင်)

A mobile-first, Burmese-language Progressive Web App (PWA) built for a small jewelry rental shop in **Hinthada (ဟင်္သာတမြို့), Myanmar**.

Rental is the primary business; all transactions, inventory, and customer interactions are entered manually by staff without any external AI/OCR dependencies.

---

## 🌟 Key Features

1. **Burmese Unicode & Noto Sans Myanmar UI**:
   - Centralized i18n dictionary (`/src/lib/i18n/mm.ts`).
   - Dynamic numeral switch: Toggle between **Burmese numerals (၁၂၃)** and **Western numerals (123)** anywhere in the app.
   - Burmese Kyat (MMK) currency formatting with thousands separators (`၁,၀၀၀ ကျပ်`).
   - Standard Myanmar date format `DD/MM/YYYY`.
   - Prominent red banner in Burmese when Supabase is not configured: **"စမ်းသပ်မုဒ် - ဒေတာများ သိမ်းမထားပါ"**.

2. **Costume & Fancy Jewelry Inventory Model (Non-Gold)**:
   - Piece counts tracked per item and per set (`items.pieces_count`, `rental_items.pieces_out`, `rental_items.pieces_in`).
   - Condition monitoring (`good`, `minor_damage`, `damaged`, `missing`) with inspection notes.
   - Automated discrepancy warning: Alerts staff in bright red if returned pieces are fewer than checkout or if pieces are damaged/missing.
   - Side-by-side photo comparison (`photo_out` vs `photo_in`).

3. **Database-Level Double-Booking Prevention**:
   - Enforced by PostgreSQL `btree_gist` exclusion constraint:
     `rental_items(item_id, blocked_range) WHERE (is_active = true)`
   - Inclusive range bounds (`'[]'`) calculated automatically via trigger from `pickup_date - buffer_days_before` to `return_date + buffer_days_after`.
   - Cancelled or returned rentals automatically release their dates via trigger.

4. **Security & Role-Based Access (Owner vs Staff)**:
   - Real Supabase Email/Password authentication and session guards.
   - Roles are read directly from the `profiles` table (`owner` | `staff`).
   - **Staff Safe View (`items_staff_view`)**: Omits `purchase_price` at the database level. Direct table `SELECT` on `items` is restricted to owner via RLS.
   - Staff cannot view financial reports, alter base prices, or delete records.
   - **Owner-Only Money RPC (`get_money_report`)**: Server-side `SECURITY DEFINER` check that verifies `is_owner()` before returning any financial or profit data.
   - **Soft Delete**: `deleted_at` only; hard deletion is prohibited.
   - **Audit Log**: Triggers log all changes (`INSERT`, `UPDATE`, `SOFT_DELETE`, `DELETE`) with user ID and snapshots.

5. **Financial Clarity & Separation of Funds**:
   - **Deposits Held (`deposit_in - deposit_refund`)**: Reported in a **strictly separate section** as liability, never mixed into shop income.
   - **Actual Income**: Composed only of `advance + balance + late_fee + damage_fee` (forfeited deposit deductions count as income).
   - Unpaid balance tracking and item-by-item ROI (rental revenue vs repair costs).

---

## 🛠️ Supabase Cloud Setup & Onboarding Guide

### Step 1: Create Supabase Project
1. Log in to [Supabase](https://supabase.com) and create a new project.
2. Under **Project Settings -> Database**, find your connection string.
3. Under **Project Settings -> API**, copy your `Project URL` and `anon public key`.

### Step 2: Run Database Migrations in Supabase SQL Editor
1. In your Supabase Dashboard, click on **SQL Editor** on the left menu.
2. Click **New query**, paste the entire content of [`supabase/migrations/01_schema.sql`](./supabase/migrations/01_schema.sql), and click **Run**.
   - This sets up all enums, tables, `profiles`, `items_staff_view`, triggers, RLS policies, and the `get_money_report` RPC.
3. (Optional Seed) Open a new query, paste the content of [`supabase/seed/seed.sql`](./supabase/seed/seed.sql), and click **Run**.
   - This seeds 10 sample costume jewelry sets and synthetic test customer accounts. All seeded phones and addresses are synthetic placeholders (e.g. `09000000001`).

### Step 3: Create the First Owner Account
1. In Supabase Dashboard, navigate to **Authentication -> Users**.
2. Click **Add user** -> **Create user**.
   - Enter your email (e.g. `owner@htwehtwe.com`) and a secure password.
   - Check **Auto Confirm User** (or verify via email).
3. The trigger `on_auth_user_created` automatically creates a corresponding row in `public.profiles` with the default role `staff`.
4. Go back to the **SQL Editor** and promote this account to `owner`:
   ```sql
   UPDATE public.profiles
   SET role = 'owner'
   WHERE email = 'owner@htwehtwe.com';
   ```
5. Confirm the role:
   ```sql
   SELECT id, email, role FROM public.profiles WHERE email = 'owner@htwehtwe.com';
   ```

### Step 4: Configure Local Environment Variables
In PowerShell, create or update `.env.local` in your project root:

```powershell
Set-Content -Path .env.local -Value @"
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...

# Postgres connection string for real database tests:
DATABASE_URL=postgresql://postgres.your-project:your-password@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres

# Optional: set to true only if you want the visual role-switcher button in the header for demo presentations:
NEXT_PUBLIC_DEMO_MODE=false
"@
```

---

## 🧪 Testing

### 1. Run Unit Tests (Vitest)
Executes all unit tests for pieces mismatch detection, buffer range & overlap logic, late fee calculation, deposit vs income separation, and Burmese numeral formatting:

```powershell
npm run test
```

### 2. Run Real PostgreSQL Booking Conflict Tests
Runs the self-cleaning test suite against your live Supabase/PostgreSQL instance.
It prints the target host, runs the 4 conflict cases, and automatically cleans up all test fixtures:

```powershell
$env:DATABASE_URL="postgresql://postgres.your-project:your-password@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
npm run test:db
```

Test cases verified:
1. Overlapping reservation for the same item is rejected by PostgreSQL exclusion constraint (`23P01 exclusion_violation`).
2. Booking on the buffer day after scheduled return is rejected.
3. Booking on the first day after the buffer period is allowed.
4. A cancelled or returned rental frees its dates for new bookings.

---

## 🚀 Running the App

```powershell
# Install dependencies
npm install

# Start local Next.js development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) on your desktop or mobile browser.
