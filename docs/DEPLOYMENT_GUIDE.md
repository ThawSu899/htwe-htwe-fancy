# Production Deployment & Hardening Manual

**Project:** Htwe Htwe Jewelry Rental Manager (`Htwe Htwe Fancy`)  
**Deployment Stack:** Shop LAN / Vercel (Frontend & Edge CDN) + Supabase Cloud or Local Stack (PostgreSQL 15+, Storage)

---

## 1. Supabase Setup & Migrations

### 1.1 Apply All Database Migrations in Order
Deploy migrations using the Supabase CLI or Dashboard SQL Editor:
1. `supabase/migrations/01_schema.sql`
2. `supabase/migrations/20261125012500_phase4_add_enums.sql`
3. `supabase/migrations/20261125013000_phase4_consolidated_final.sql`
4. `supabase/migrations/20261125235000_fix_fn_audit_logger.sql`
5. `supabase/migrations/20261126010000_phase11_marketing.sql`
6. `supabase/migrations/20261126020000_phase12_staff_operations.sql`
7. `supabase/migrations/20261226000000_storage_anon_photo_policies.sql` *(allows `anon` upload to `item-photos` and `inspection-photos` only; keeps `nrc-photos` PII restricted)*

When using a live database with `DATABASE_URL` configured, run:
```powershell
npm run test:db
npm run test:security
```

---

## 2. Mandatory Access Control (Before Public Exposure)

Because **Phase 2 removed the login screen** (anonymous client access via `NEXT_PUBLIC_SUPABASE_ANON_KEY`), **never expose the app directly to the public internet without an outer access control layer**. See [SECURITY_ASSESSMENT.md](./SECURITY_ASSESSMENT.md) for the table-level exposure matrix.

Recommended options (choose at least one):
1. **Local Shop Wi-Fi / Private VPN (Tailscale — Recommended for Hinthada shop)**:
   - Run the Next.js app on the shop PC and access it only over shop Wi-Fi or a **Tailscale** tailnet.
   - Do not port-forward `3000`/`3001`/`55421`/`55422` on the router.
2. **Cloudflare Access / Zero Trust (if hosted on a domain)**:
   - Put the production domain behind Cloudflare Access requiring a shop email OTP, PIN, or fixed shop IP.
3. **Environment Variable Safety**:
   - Client/browser-exposed: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` only.
   - Server/CLI only (never prefix with `NEXT_PUBLIC_`): `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

---

## 3. Vercel Frontend Deployment (Optional)

1. Configure a git remote and push the repository:
   ```powershell
   git remote add origin https://github.com/<your-org>/<your-repo>.git
   git push -u origin master
   ```
2. Import the repository in Vercel and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Protect the custom domain with Cloudflare Access or Vercel Password Protection.

---

## 4. Progressive Web App (PWA) & Mobile Camera Checklist

- **HTTPS required for phone camera**: Mobile browsers only allow `camera=(self)` / direct camera capture over `https://` or `http://localhost` (or via a Tailscale HTTPS domain).
- **Android (Chrome)**: Open app URL → Menu → **Install app / Add to Home screen** (`icon-192.png` / `icon-512.png`).
- **iOS (Safari)**: Open app URL → Share → **Add to Home Screen** (`apple-touch-icon.png`).
- **In-shop photo test**:
  1. Open `/rentals/new`, select an item, tap `ဓာတ်ပုံရိုက်` (`PhotoUploadInput`).
  2. Confirm the phone camera opens, compresses to JPEG, and shows the thumbnail preview.
  3. Online + migration applied: uploads to `inspection-photos` bucket and stores public URL.
  4. Offline (or storage upload blocked): stores compressed JPEG data URL locally without blocking checkout.
  5. Repeat on return screen (`/rentals/[id]/return`) via `SideBySidePhoto`.

---

## 5. Pre-Deployment Verification Checklist

- [x] `npx tsc --noEmit` exits `0` (zero TypeScript errors).
- [x] `npm run lint` exits `0` (zero ESLint warnings/errors).
- [x] `npm test` passes (130 unit tests across 17 files).
- [x] `npm run build` succeeds (18/18 routes compiled, `Noto Sans Myanmar` self-hosted).
- [x] `/api/health` enforces 2s probe timeout, `no-store` headers, and omits internal runtime metadata.
- [x] Service Worker (`public/sw.js` `v4`) precaches all primary POS routes and bypasses `/api/` and Supabase endpoints.
- [x] Thermal receipt voucher (`58mm`/`80mm` print + Viber/Messenger copy), dashboard reminder copy, and `/audit` Sync Queue + Local JSON Backup/Restore enabled.
- [x] GitHub Actions CI workflow (`.github/workflows/ci.yml`) configured for `tsc`, `lint`, `test`, and `build`.
- [x] Cash-only, `late_fee = 0`, `deposit_amount = 0` rules enforced.
- [x] Burmese (၁၂၃) / Western (123) numeral toggle working across the app.
- [x] No `SUPABASE_SERVICE_ROLE_KEY` exposed in client bundles.
- [x] Documented anonymous access model in `docs/SECURITY_ASSESSMENT.md`.
