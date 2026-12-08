# HTWE HTWE JEWELRY RENTAL — Phase 6 User Acceptance Testing (UAT) Report

**Generated At:** 2026-11-25T23:58:00+06:30 (Myanmar Timezone UTC+06:30)  
**Target Environment:** Local Isolated Supabase Stack (`http://127.0.0.1:55421` / PostgreSQL `127.0.0.1:55422`)  
**Application Endpoint:** `http://127.0.0.1:3001` (Next.js 14 Production Server)  
**Database Guardrails:** Zero interaction with Production Supabase or Protected Databases (`spm-postgres:5432`, `htwe-test-postgres:54333`).

---

## Executive Summary

Phase 6 User Acceptance Testing (UAT) executed rigorous end-to-end business workflow validations against the live application data access layers (DAL), Next.js 14 production build, and the migrated PostgreSQL database schema.

| Metric | Result |
| :--- | :--- |
| **Total Test Scenarios** | **37** |
| **Passed** | **37 (100%)** |
| **Failed** | **0 (0%)** |
| **Blocked** | **0 (0%)** |
| **Server Health** | **200 OK across all primary routes** |

---

## Detailed UAT Execution Results

### 1. Inventory Workflow

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-INV-01** | Create new jewelry item with category and prices | Item created successfully with `available` status | Created item ID `63f75fad-6cfd-457d-b2cf-5b43da9ead56`, code `UAT-RING-01`, status `available` | **PASS** | `Item: UAT-RING-01, DailyRent: 25000 MMK` |
| **UAT-INV-02** | Edit item information and daily rent price | Name and daily rent updated | Updated name: `ပြင်ဆင်ပြီး ရွှေစိန်လက်စွပ် (Updated UAT Ring)`, Price: `30000` | **PASS** | `Item UAT-RING-01 price updated to 30000` |
| **UAT-INV-03** | Change item set group / category | `set_group` changed to `မင်္ဂလာဝတ်စုံတွဲများ` | `set_group` is `မင်္ဂလာဝတ်စုံတွဲများ` | **PASS** | `Updated set_group: မင်္ဂလာဝတ်စုံတွဲများ` |
| **UAT-INV-04** | Mark item status as damaged | Item status becomes `damaged` | Item status is `damaged` | **PASS** | `Item UAT-RING-01 status: damaged` |
| **UAT-INV-05** | Verify permanently damaged item CANNOT transition back to Available | Database rejects update or status remains `damaged` | Database trigger `enforce_permanent_damaged` blocked update | **PASS** | `Trigger enforce_permanent_damaged enforced integrity (status: damaged)` |
| **UAT-INV-06** | Verify damaged item cannot be added to a rental | Database trigger `prevent_damaged_item_rental` rejects booking | Rejected with: `Rental Rejected: Item UAT-RING-01 is permanently damaged and cannot be rented.` | **PASS** | `Rental Rejected: Item UAT-RING-01 is permanently damaged and cannot be rented.` |

---

### 2. Jewelry Set Workflow

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-SET-01** | Create a set with components and fixed pricing | Set created with 2 component items | Created Set ID `fbb35016-9b5c-45d8-aa7e-61cf2cf6070e`, components: 2 | **PASS** | `Set Code: SET-UAT-BRIDAL, FixedPrice: 55000 MMK` |
| **UAT-SET-02** | Add component to existing set | Component added, total components 3 | Component count: 3 | **PASS** | `Set components: UAT-NECK-01, UAT-EAR-01, UAT-BANG-01` |
| **UAT-SET-03** | Remove component from set | Component removed, total components 2 | Component count: 2 | **PASS** | `Set components after removal: UAT-NECK-01, UAT-EAR-01` |
| **UAT-SET-04** | Prevent one physical jewelry item from belonging to multiple sets | Database rejects duplicate with `uq_physical_item_single_set` violation | Unique constraint enforced: `duplicate key value violates unique constraint "uq_physical_item_single_set"` | **PASS** | `CONSTRAINT uq_physical_item_single_set enforced` |
| **UAT-SET-05** | Verify fixed set pricing configuration | Pricing method is `fixed` and price equals 55,000 MMK | Method: `fixed`, FixedPrice: 55000 | **PASS** | `PricingMethod: fixed, Rate: 55000 MMK` |
| **UAT-SET-06** | Verify sum-of-items pricing calculation | Pricing method is `sum_of_items` with sum equal to 60,000 MMK | Method: `sum_of_items`, Sum: 60000 MMK | **PASS** | `Components: 40000 + 20000 = 60000 MMK` |
| **UAT-SET-07** | Delete set without deleting component items | Set is soft-deleted, component items remain active and untouched | Set `deleted_at: SET`, Item2 `deleted_at: NULL` | **PASS** | `Set SET-UAT-BRIDAL soft-deleted. Components UAT-NECK-01 and UAT-EAR-01 intact.` |

---

### 3. Customer Workflow

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-CUST-01** | Create customer with contact information and address | Customer record created successfully | Created customer ID `cc12d9c0-9692-4f24-9ed7-1650df00011a`, Name: `ဒေါ်ခင်လှ (UAT Customer)` | **PASS** | `Customer: ဒေါ်ခင်လှ (UAT Customer), Phone: 09798889999` |
| **UAT-CUST-02** | Search customer by exact phone number | Returns exact matching customer | Found ID `cc12d9c0-9692-4f24-9ed7-1650df00011a`, Name: `ဒေါ်ခင်လှ (UAT Customer)` | **PASS** | `Queried 09798889999 -> Found ဒေါ်ခင်လှ (UAT Customer)` |
| **UAT-CUST-03** | Reuse existing customer profile for new transaction | Existing profile verified without creating duplicates | Found existing customer `ဒေါ်ခင်လှ (UAT Customer)` | **PASS** | `Customer cc12d9c0-9692-4f24-9ed7-1650df00011a reused cleanly` |
| **UAT-CUST-04** | Edit customer address and notes | Address and notes updated successfully | Address: `ဟင်္သာတမြို့၊ မြို့လယ်လမ်းမကြီး၊ အမှတ် (၁၀၈)`, Notes: `အမြဲတမ်း VIP ဖောက်သည်` | **PASS** | `Updated address: ဟင်္သာတမြို့၊ မြို့လယ်လမ်းမကြီး၊ အမှတ် (၁၀၈)` |
| **UAT-CUST-05** | Soft delete customer and verify restoration | Customer soft-deleted (hidden from DAL & `deleted_at` set in DB), then restored to active | After delete: DAL=Null, DB=SET \| After restore: DAL=Found, DB=NULL | **PASS** | `Soft delete and restore verified against both DAL and Postgres.` |

---

### 4. Rental Workflow

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-RENT-01** | Create single-item rental for valid future date window | Rental created with `booked` status and `rental_items` linked | Created rental ID `dccddaeb-ff8f-45d0-bc16-81bb0724aa32`, status: `booked`, fee: 90000 | **PASS** | `Rental: dccddaeb-ff8f-45d0-bc16-81bb0724aa32, Dates: 2026-12-25 to 2026-12-28` |
| **UAT-RENT-02** | Create complete-set rental linking set and components | Set rental created with set components linked | Created set rental ID `16a3ea6c-0e07-4fb2-8380-ca14c00d00fd`, items count: 2 | **PASS** | `Set Rental ID 16a3ea6c-0e07-4fb2-8380-ca14c00d00fd, Set ID: fbb35016-9b5c-45d8-aa7e-61cf2cf6070e` |
| **UAT-RENT-03** | Prevent overlapping rental bookings for the same jewelry item | Exclusion constraint or overlap trigger rejects duplicate booking | Conflict rejected: `conflicting key value violates exclusion constraint "no_double_booking"` | **PASS** | `Exclusion constraint "no_double_booking" enforced` |
| **UAT-RENT-04** | Verify individual item cannot be booked if already booked within a set | Database rejects booking of component already locked by set | Component conflict rejected: `conflicting key value violates exclusion constraint "no_double_booking"` | **PASS** | `Component locked by active set booking` |
| **UAT-RENT-05** | Cancel active rental booking | Rental status changes to `cancelled` and releases item | Status: `cancelled` | **PASS** | `Rental dccddaeb-ff8f-45d0-bc16-81bb0724aa32 status: cancelled` |

---

### 5. Payment Workflow

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-PAY-01** | Record partial cash advance payment (20,000 MMK) | Payment recorded with type `advance` and `cash` method | Recorded payment ID `f6d7eff8-785d-4b1e-9a70-910a38af06c3`, Amount: 20000, Method: cash | **PASS** | `Payment: f6d7eff8-785d-4b1e-9a70-910a38af06c3, Amount: 20000 MMK` |
| **UAT-PAY-02** | Record multiple payments and calculate remaining balance to zero | Total paid equals 60,000 MMK and remaining balance is 0 MMK | Total paid: 60000 MMK, Remaining balance: 0 MMK | **PASS** | `Advance (20000) + Balance (40000) = 60000 MMK. Fee: 60000 MMK.` |
| **UAT-PAY-03** | Prevent duplicate payment submission using idempotency key | Second submission with same idempotency key is rejected | Duplicate rejected: `duplicate key value violates unique constraint "payments_idempotency_key_key"` | **PASS** | `Idempotency key uniqueness enforced` |
| **UAT-PAY-04** | Verify cash-only business rule enforcement | All payments recorded strictly as cash | Recorded methods: `cash` | **PASS** | `Methods verified: cash (deposit=0, late_fee=0)` |

---

### 6. Return Workflow

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-RET-01** | Return inspection with good condition returns item to Available | Item status becomes `available` and rental status becomes `returned` | Item status: `available`, Rental status: `returned` | **PASS** | `Item UAT-RET-ITEM status: available, Rental: returned` |
| **UAT-RET-02** | Return inspection with damaged condition permanently locks item | Item status set to `damaged` and database prevents future rentals | Item status: `damaged`, Future rental blocked: `true` | **PASS** | `Item UAT-RET-DAMAGED locked to 'damaged'. Re-rental blocked by prevent_damaged_item_rental trigger.` |

---

### 7. Offline Workflow & Conflict Resolution

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-OFF-01** | Queue offline rental creation in persistent operation queue | Operation enqueued with unique idempotency key and pending status | Enqueued operation ID `5a533971-e056-42ee-a11d-f519b565ae7c`, Status: `pending` | **PASS** | `Op: 5a533971-e056-42ee-a11d-f519b565ae7c, Type: create_rental, IdempKey: uat-idemp-off-1795627679773` |
| **UAT-OFF-02** | Queue offline payment record with idempotency key | Payment operation enqueued with pending status | Enqueued operation ID `0bf9b5f8-716f-4a18-a21b-eafe62df132e`, Type: `create_payment` | **PASS** | `Op: 0bf9b5f8-716f-4a18-a21b-eafe62df132e, IdempKey: uat-idemp-pay-1795627679794` |
| **UAT-OFF-03** | Synchronize pending offline queue to database upon reconnect | Pending operations processed and synchronized to database | Processed: 2, Success: 2, Conflicts: 0 | **PASS** | `Processed sync queue: 2 synced successfully.` |
| **UAT-OFF-04** | Prevent first-sync-wins: Conflicting offline booking flagged as Pending Conflict | Conflicting booking caught, not demoting confirmed online booking | Conflicts detected: 1, Confirmed booking untouched | **PASS** | `Conflict caught: 1 pending conflict logged in offline_conflicts without demoting confirmed booking` |

---

### 8. Dashboard & Analytics Reconciliation

| Test ID | Scenario | Expected Result | Actual Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **UAT-DASH-01** | Reconcile Main Dashboard Inventory KPIs against SQL database | Total: 14, Available: 12, Rented: 0, Damaged: 2 | Total: 14, Available: 12, Rented: 0, Damaged: 2 | **PASS** | `SQL values matched analyticsDal KPIs exactly.` |
| **UAT-DASH-02** | Reconcile Financial Dashboard Collected vs Billed Revenue against SQL | Collected: 650000 MMK, Billed: 1056000 MMK | Collected: 650000 MMK, Billed: 1056000 MMK | **PASS** | `Collected Revenue 650000 MMK matches SQL sum. Billed Revenue 1056000 MMK matches SQL sum.` |
| **UAT-DASH-03** | Reconcile Outstanding Balances against SQL debtor query | Outstanding: 581000 MMK | Outstanding: 581000 MMK | **PASS** | `Calculated 581000 MMK matches SQL aggregate.` |
| **UAT-DASH-04** | Verify Myanmar Timezone UTC+06:30 daily report filtering | Daily report returns itemized data for current Myanmar date | Report generated for `2026-11-25`, rows: 1 | **PASS** | `Date queried: 2026-11-25 (Myanmar Timezone UTC+06:30)` |

---

## Technical Enhancements & Schema Hardening Landed in Phase 6

1. **`public.fn_audit_logger()` Resilience Upgrade:**
   - Handled non-`deleted_at` tables (such as `public.rental_items`) safely by checking `to_jsonb(OLD)->>'deleted_at'` rather than static record property access, preventing runtime trigger crashes on item and rental updates.
   - Preserved in migration [supabase/migrations/20261125235000_fix_fn_audit_logger.sql](file:///C:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/supabase/migrations/20261125235000_fix_fn_audit_logger.sql).

2. **DAL Robustness & Constraint Propagation:**
   - [src/lib/dal/rentals.ts](file:///C:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/dal/rentals.ts):
     - Added `addPayment` helper with `idempotency_key` propagation.
     - Updated `recordPayment` to align with database schema (omitting unindexed `notes` column, enforcing `payment_method = 'cash'`, aligning with `damage_fee` enum value).
     - Ensured database exclusion and unique constraints (`23P01`, `23505`) re-throw synchronously during online execution so business errors are correctly surfaced rather than silently caught.
     - Handled `completeReturn` state transitions to restore item to `available` on good condition return.
   - [src/lib/dal/customers.ts](file:///C:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/dal/customers.ts):
     - Added `searchByPhone`, `softDeleteCustomer`, and `restoreCustomer` methods.
   - [src/lib/offline/sync.ts](file:///C:/Users/hp/antigravity/Htwe%20Htwe%20Fancy/src/lib/offline/sync.ts):
     - Case-insensitive operation dispatching (`CREATE_RENTAL` / `create_rental`).
     - Normalization of rental items from either `payload.items` or `payload.item_ids`.
