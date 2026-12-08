# Production Deployment & Setup Manual

**Project:** Htwe Htwe Jewelry Rental Manager (`Htwe Htwe Fancy`)  
**Deployment Stack:** Vercel (Frontend & Edge CDN) + Supabase Cloud (PostgreSQL 15+, Realtime, Storage)

---

## 1. Supabase Cloud Setup

### 1.1 Create Supabase Project
1. Log in to [Supabase Dashboard](https://supabase.com/dashboard).
2. Click **New Project**, select organization, and set:
   - **Name:** `htwe-htwe-jewelry`
   - **Region:** `Southeast Asia (Singapore) - ap-southeast-1`
   - **Database Password:** Store securely in password manager.
3. Once provisioned, navigate to **Project Settings -> API** and copy:
   - `Project URL` -> `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public key` -> `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - *(Optional for migrations)* `Database URI` -> `DATABASE_URL`

### 1.2 Apply Database Schema
Deploy migrations using the Supabase CLI:
```bash
# Link to remote project
supabase link --project-ref your-project-id

# Push migrations to production database
supabase db push
```

Or execute the consolidated SQL files via the Supabase Dashboard SQL Editor in order:
1. `supabase/migrations/01_schema.sql`
2. `supabase/migrations/20261125012500_phase4_add_enums.sql`
3. `supabase/migrations/20261125013000_phase4_consolidated_final.sql`
4. `supabase/migrations/20261125235000_fix_fn_audit_logger.sql`

---

## 2. Vercel Frontend Deployment

### 2.1 Project Import & Environment Variables
1. Push this repository to GitHub or GitLab.
2. In the [Vercel Dashboard](https://vercel.com), select **Add New Project** and import the repository.
3. Configure **Environment Variables**:
   | Variable | Value | Environment |
   | :--- | :--- | :--- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://your-project.supabase.co` | Production, Preview |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGciOi...` | Production, Preview |
4. Click **Deploy**. Vercel will build and publish the application globally on its high-speed Edge Network.

---

## 3. Custom Domain & HTTPS Configuration

### 3.1 Adding Custom Domain in Vercel
1. In Vercel Project Settings, navigate to **Domains**.
2. Enter your custom domain (e.g., `app.htwehtwefancy.com` or `htwehtwefancy.com`).
3. Vercel will provide the required DNS records:
   - **Subdomain (`app`):**
     - Type: `CNAME`
     - Name: `app`
     - Value: `cname.vercel-dns.com`
   - **Apex Domain (`@`):**
     - Type: `A`
     - Name: `@`
     - Value: `76.76.21.21`

### 3.2 Automated SSL / TLS
Vercel automatically provisions and renews free Let's Encrypt SSL/TLS certificates for all custom domains. All HTTP requests are automatically redirected to HTTPS.

---

## 4. Progressive Web App (PWA) Installation

The application includes an offline-capable Service Worker (`/sw.js`) and Web App Manifest (`/manifest.json`):

### 4.1 On Android (Google Chrome)
1. Open `https://app.htwehtwefancy.com`.
2. Tap the browser menu (three dots) or the banner **"Add ထွေးထွေး ရတနာ to Home screen"**.
3. Tap **Install**.
4. The app will launch in full-screen standalone mode like a native app.

### 4.2 On iOS (Apple Safari)
1. Open `https://app.htwehtwefancy.com` in Safari.
2. Tap the **Share** button (box with upward arrow).
3. Scroll down and tap **Add to Home Screen (ပင်မစာမျက်နှာသို့ ထည့်သွင်းပါ)**.
4. Tap **Add**.

### 4.3 On Desktop (Chrome / Edge)
1. Click the **Install App** icon in the browser address bar.
2. The application opens in its own window with desktop shortcut integration.

---

## 5. Pre-Deployment Verification Checklist

- [x] TypeScript builds cleanly with zero errors (`npx tsc --noEmit`).
- [x] All 22 automated unit tests pass (`npm run test`).
- [x] Production build completes with all static routes prerendered (`npm run build`).
- [x] Modern Black + Gold theme applied across all screens.
- [x] Service Worker registered and operational.
- [x] Cash payments only, late fee = 0, deposit = 0 strictly enforced.
- [x] Currency strictly formatted in MMK with English digits (0–9).
- [x] No `SUPABASE_SERVICE_ROLE_KEY` exposed in client bundles.
- [x] Documented Public Anonymous Access model in `docs/SECURITY_ASSESSMENT.md`.
