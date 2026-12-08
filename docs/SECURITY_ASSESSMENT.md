# Security Assessment & Anonymous Access Exposure Report

**Project:** Htwe Htwe Jewelry Rental Manager (`Htwe Htwe Fancy`)  
**Assessment Date:** 2026-11-25  
**Scope:** Supabase Database RLS Policies, Public Exposure Model, Client-side Code Audit

---

## 1. Executive Summary

As required by the **Permanent Authentication Removal (Phase 2)** specification, all Supabase Auth login screens, session guards, and role-based checks (Owner vs. Staff) were removed, and the database was transitioned to a **Public Anonymous Access Model**.

This document explicitly details:
1. Every table and operation accessible to anonymous API requests.
2. The exact categories of data (PII, Financials, Inventory) exposed by this model.
3. The mitigation strategies recommended before exposing the application to the public internet.

---

## 2. Table-by-Table Permission Matrix

| Table Name | Anonymous SELECT | Anonymous INSERT | Anonymous UPDATE | Anonymous DELETE | Data Exposure Category |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `customers` | **YES** | **YES** | **YES** | NO | **Critical PII** (Customer Names, Primary Phone, Secondary Phone, Home Addresses, Flagged Status, Notes) |
| `rentals` | **YES** | **YES** | **YES** | NO | **Operational & Financial** (Rental Fees, Dates, Rental Status, Customer References) |
| `rental_items` | **YES** | **YES** | **YES** | **YES** | **Operational** (Items booked per rental) |
| `payments` | **YES** | **YES** | **YES** | NO | **Financial** (Cash Amounts, Payment Types, Timestamps, Idempotency Keys) |
| `items` | **YES** | **YES** | **YES** | NO | **Business Assets** (Jewelry Names, Purchase Prices, Daily Rent Prices, Status, Photos) |
| `sets` | **YES** | **YES** | **YES** | NO | **Business Assets** (Jewelry Set Names, Package Rates) |
| `set_items` | **YES** | **YES** | NO | **YES** | **Business Assets** (Item mappings in sets) |
| `repairs` | **YES** | **YES** | NO | NO | **Financial** (Repair Costs, Descriptions, Dates) |
| `offline_conflicts`| **YES** | **YES** | **YES** | NO | **Operational** (Sync conflict queues) |
| `audit_log` | **YES** | **YES** | NO | NO | **Operational History** (Audit records of database changes) |
| `settings` | **YES** | NO | **YES** | NO | **Shop Configuration** (Shop Name, Defaults) |
| `profiles` | **YES** | NO | NO | NO | **User Profiles** (Legacy user emails/roles) |

---

## 3. Threat Model & Data Exposure Analysis

### 3.1 Customer Personally Identifiable Information (PII)
- **Risk:** Anyone possessing the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` can perform `SELECT * FROM customers` via the Supabase PostgREST API without entering the web UI.
- **Exposed Fields:** Customer names, cellular phone numbers, residence/shop addresses, and private notes.

### 3.2 Business & Financial Intelligence
- **Risk:** Total revenue, daily cash collections, customer outstanding balances, and jewelry purchase costs are queryable via PostgREST.
- **Exposed Fields:** `payments.amount`, `items.purchase_price`, `rentals.rental_fee`.

### 3.3 Data Integrity Risks
- **Risk:** An unauthorized actor who knows the Supabase API URL and Anon Key could send synthetic HTTP POST/PATCH requests to alter jewelry statuses, create fake rentals, or modify payment amounts.
- **Existing Safeguards:**
  - PostgreSQL CHECK constraints (`rentals_status_check`, `payments_amount_check`, `items_daily_rent_price_check`) reject invalid data formats.
  - Database triggers (`trg_calculate_blocked_range`, `trg_prevent_damaged_booking`) prevent overlapping bookings and renting damaged goods.
  - Hard deletion (`DELETE`) is prohibited on `rentals`, `payments`, `customers`, and `items` (only soft-deletion via `deleted_at` is supported).

---

## 4. Client Credential Audit

- **`SUPABASE_SERVICE_ROLE_KEY`:** Audited and verified.
  - The service-role key is **NEVER** prefixed with `NEXT_PUBLIC_`.
  - It is **NOT** bundled into the client-side JavaScript artifact.
  - Server-side administrative operations (`src/lib/supabase/admin.ts`) are not imported by any client pages.
- **Public Keys:**
  - Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are exposed to the browser, as required by Supabase client architecture.

---

## 5. Recommended Production Hardening Strategies

To maintain the requested **"No Login Screen for Shop Workers"** convenience while protecting shop data:

1. **Private Network / VPN Deployment (Highest Recommendation):**
   - Host the application on a local shop machine or a private subnet accessible only via **Tailscale** or local shop Wi-Fi.
   - Do not open ports to the public internet.
2. **Edge Authentication (Cloudflare Zero Trust / Cloudflare Access):**
   - Place the public domain behind Cloudflare Access.
   - Require shop devices or IP addresses to pass an edge network policy (e.g., PIN, One-Time Code, or Fixed Shop IP) before reaching the application.
3. **HTTP Basic Authentication via Reverse Proxy:**
   - Configure basic authentication at the web server / reverse proxy layer (e.g., NGINX / Caddy / Cloudflare Worker) so the browser caches the credential once per device without modifying application code.
4. **Supabase Allowed IP / Allowed Origins:**
   - In the Supabase Cloud Dashboard, restrict CORS origins strictly to your production custom domain (`https://app.htwehtwefancy.com`).
   - If using dedicated shop internet with a static IP, restrict Supabase PostgreSQL access to the shop IP.
