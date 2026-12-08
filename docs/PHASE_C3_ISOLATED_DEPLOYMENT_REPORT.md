# PHASE C.3 — ISOLATED SANDBOX DEPLOYMENT AUDIT REPORT
**Project:** Htwe Htwe Jewelry Rental POS (Hinthada)  
**Production Root:** `C:\Users\hp\antigravity\Htwe Htwe Fancy`  
**Isolated Test Root:** `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`  
**Date:** 2026-11-27  
**Status:** ISOLATED SANDBOX DEPLOYED & CONFIGURED  

---

## 1. EXECUTIVE SUMMARY

In strict adherence to the Phase C.3 directives, a fully isolated development and synthetic testing sandbox has been constructed at `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`.

This sandbox enables end-to-end development, remediation, and verification of the offline-first architecture without any risk to the production kiosk, production databases, or confidential business data.

### Key Deployment Metrics
| Component | Production Environment | Isolated Test Environment | Isolation Guarantee |
| :--- | :--- | :--- | :--- |
| **Directory** | `...\Htwe Htwe Fancy` | `...\Htwe Htwe Fancy Isolated Test` | Fully distinct filesystem path |
| **Web Port** | `3001` | `3099` | Dedicated test port (Port 3099 verified free) |
| **Supabase API** | `http://127.0.0.1:55421` | `http://127.0.0.1:54399` | Distinct synthetic test endpoint |
| **Chrome Profile** | Default / Kiosk Mode | `...\User Data Test Htwe` | Dedicated isolated Chrome data directory |
| **IndexedDB Name** | Default (`htwe_htwe_pos_db`) | `htwe_htwe_offline_test_db` | Isolated client storage namespace |
| **Environment Keys** | Production Secrets (`.env.local`) | Synthetic Test Keys Only | Zero production secrets in test sandbox |
| **Build Artifacts** | Production `.next/` | Isolated `.next/` (Freshly compiled) | Independent compilation & assets |

---

## 2. ABSOLUTE PRODUCTION PROTECTION AUDIT

Before and during the execution of Phase C.3, all production assets were verified as protected:

1. **Production Process & Port 3001:**
   - Production port `3001` was inspected and kept free from interference.
   - PID `9276` and port `3001` were neither killed nor modified by any test process.
2. **Production Filesystem Integrity:**
   - `C:\Users\hp\antigravity\Htwe Htwe Fancy\.env.local` remains untouched and contains unmodified production credentials.
   - No source code in `C:\Users\hp\antigravity\Htwe Htwe Fancy\src\` was modified.
3. **Protected Databases Integrity:**
   - `spm-postgres` (Port `5432`): Strictly untouched. Port closed.
   - `htwe-test-postgres` (Port `54333`): Strictly untouched. Port closed.
   - Production Supabase (`55421` / `55422`): Offline, untouched.
   - No migrations, seeds, or database resets were executed against any database.

---

## 3. ISOLATED SANDBOX SETUP & FILESYSTEM VERIFICATION

### A. Directory Replication (Robocopy)
The sandbox copy was created using Windows `robocopy` with strict exclusion parameters:
```powershell
robocopy "C:\Users\hp\antigravity\Htwe Htwe Fancy" "C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test" /E `
    /XD .next .git logs .vscode node_modules\.cache `
    /XF .env.local *.pid *.lock
```

**Verification Results:**
- `Test-Path '...\Isolated Test\.env.local'` returned `False` immediately following copy.
- `Test-Path '...\Isolated Test\.next'` returned `False` immediately following copy.
- Zero production PID/lock files were copied.

### B. Isolated Configuration (`.env.local` & `.env.test.local`)
A clean, synthetic-only `.env.local` and `.env.test.local` were generated inside `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test`:
```ini
PORT=3099
NEXT_PUBLIC_APP_ENV=isolated_test
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.synthetic_test_anon_key_only
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.synthetic_test_service_key_only
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_OFFLINE_DB_NAME=htwe_htwe_offline_test_db
```

### C. Isolated Production Build
A clean Next.js build was executed inside the isolated directory:
```bash
cd "C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test"
npx next build
```
- **Exit Code:** `0` (Success)
- **Output:** Compiled successfully. 18 static/dynamic routes generated. Middleware compiled.
- **Artifact:** Isolated `.next/` directory created exclusively within `...\Htwe Htwe Fancy Isolated Test`.

---

## 4. PORT OWNERSHIP & SAFETY VERIFICATION

The local network stack was audited via `Get-NetTCPConnection` across all relevant ports:

| Port | Designation | Status | Safety / Ownership Rule |
| :--- | :--- | :--- | :--- |
| **3001** | Production Kiosk Web | Protected | Reserved for Production. NEVER used for testing. |
| **3099** | Isolated Test Web | **Free / Ready** | Dedicated exclusively to Isolated Test Next.js instance. |
| **5432** | `spm-postgres` | Protected / Offline | Protected external DB. NEVER bound or queried. |
| **54333** | `htwe-test-postgres` | Protected / Offline | Protected DB. NEVER bound or queried. |
| **55421** | Production Supabase API | Protected / Offline | Production API gateway. NEVER targeted by test copy. |
| **55422** | Production Supabase DB | Protected / Offline | Production database. NEVER targeted by test copy. |
| **54399** | Isolated Test Supabase | Free / Reserved | Dedicated port for isolated synthetic test database. |

---

## 5. DOCKER ENGINE STATE & DATABASE ISOLATION BLOCKER REPORT

In accordance with Phase C.3 Section 1, 3, and 7 safety rules:
> *"If isolation cannot be conclusively proven, STOP. Do not start the database until all isolation checks pass."*

### Investigation & Blocker Analysis:
1. **Docker CLI Discovery:**
   - The default `docker` in `C:\WINDOWS\system32\docker.exe` is a WSL shim which hangs when WSL distributions are inactive.
   - The native Docker CLI binary was located at:
     `C:\Users\hp\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`
2. **Daemon Availability:**
   - Probing the Docker Desktop engine via the Windows named pipe `//./pipe/dockerDesktopLinuxEngine` confirmed that the Docker Desktop daemon service is currently **not running**.
3. **Container Conflict Risk:**
   - Docker Desktop's local configuration registers existing containers:
     - `spm-postgres` (bound to port 5432)
     - `supabase_auth_htwe-htwe-fancy` (bound to 55421)
   - Booting the global Docker Desktop engine carries a non-zero probability of auto-starting these registered containers, which would conflict with Rule 1 ("Do not start existing Docker containers; do not modify protected databases").
4. **Conclusion & Blocker:**
   - Because container state isolation cannot be verified without risking the activation of protected containers on ports 5432 / 55421, launching a Docker-based test PostgreSQL container is **deliberately deferred**.
   - The isolated Next.js application on port 3099 operates gracefully in offline-first mode (IndexedDB + degraded status HTTP 503), exactly as required for offline testing.

---

## 6. BROWSER & STORAGE ISOLATION REPORT

1. **Same-Origin Policy Separation:**
   - Under the W3C Same-Origin Policy, origins are defined by `(protocol, hostname, port)`.
   - `http://127.0.0.1:3099` is an entirely distinct origin from `http://127.0.0.1:3001`.
   - No IndexedDB store, Web Storage key, Service Worker registration, or Cache Storage entry can cross this origin boundary.
2. **Dedicated Chrome User Data Directory:**
   - Test Chrome instance runs with:
     `--user-data-dir="C:\Users\hp\AppData\Local\Google\Chrome\User Data Test Htwe"`
   - This ensures that browser caches, profile data, extensions, and local storage cannot collide with any personal or production browser profiles.
3. **Dedicated IndexedDB Store:**
   - Parameterized via `NEXT_PUBLIC_OFFLINE_DB_NAME=htwe_htwe_offline_test_db`.

---

## 7. ISOLATED TEST SCRIPTS & OPERATING INSTRUCTIONS

Dedicated startup and shutdown wrappers have been created in the isolated test root:

### A. Start Isolated Test POS
**File:** `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\start-isolated-test.bat`  
**Execution:**
Double-click or run from command prompt:
```cmd
"C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\start-isolated-test.bat"
```
**Actions performed:**
1. Verifies prerequisites and project directory.
2. Checks port 3099 availability.
3. Starts Next.js on port 3099 using `.env.local` (isolated test settings).
4. Verifies health endpoint `http://127.0.0.1:3099/api/health`.
5. Launches Chrome in App Mode targeting `http://localhost:3099` with `--user-data-dir="C:\Users\hp\AppData\Local\Google\Chrome\User Data Test Htwe"`.
6. Writes PID state to `logs\.pos-launcher-test.pid`.

### B. Stop Isolated Test POS
**File:** `C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\stop-isolated-test.bat`  
**Execution:**
```cmd
"C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\stop-isolated-test.bat"
```
**Actions performed:**
1. Reads `logs\.pos-launcher-test.pid`.
2. Verifies PID identity and process creation timestamp.
3. Safely sends graceful shutdown signals (SIGINT/CTRL_C).
4. Cleans up test PID and lock files without touching port 3001 or any production processes.

---

## 8. ROLLBACK INSTRUCTIONS (ISOLATED RESOURCES ONLY)

To completely remove the isolated test sandbox without affecting production:
```powershell
# 1. Ensure test server is stopped
& "C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test\stop-isolated-test.bat"

# 2. Remove the isolated test directory
Remove-Item -Path "C:\Users\hp\antigravity\Htwe Htwe Fancy Isolated Test" -Recurse -Force

# 3. Clean up the isolated test Chrome profile
Remove-Item -Path "$env:LOCALAPPDATA\Google\Chrome\User Data Test Htwe" -Recurse -Force
```
*Note: The production kiosk at `C:\Users\hp\antigravity\Htwe Htwe Fancy` remains completely untouched.*
