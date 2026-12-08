# ထွေးထွေး ရတနာအငှားဆိုင် — Kiosk Launcher Setup & Operations Guide

**ဆိုင်အမည်:** ထွေးထွေး ရတနာ အငှားဆိုင် (Htwe Htwe Jewelry Rental)  
**စနစ်ဗားရှင်း:** v1.0.0 (Hardened Kiosk Launcher Edition)  
**တည်နေရာ:** `C:\Users\hp\antigravity\Htwe Htwe Fancy`  
**ဆာဗာလိပ်စာ:** `http://localhost:3001` (သို့မဟုတ် `http://127.0.0.1:3001`)  

---

## ၁။ အဓိကဖိုင်များနှင့် လော့ဂ်တည်နေရာ (Key Files & Log Locations)

- **စတင်ဖွင့်လှစ်သည့်ဖိုင် (Start Script):** `start-htwe-htwe-pos.bat`
- **ရပ်တန့်သည့်ဖိုင် (Stop Script):** `stop-htwe-htwe-pos.bat`
- **PowerShell Helper:** `scripts\kiosk-helper.ps1`
- **လော့ဂ်ဖိုင် (Log Location):** `C:\Users\hp\antigravity\Htwe Htwe Fancy\logs\launcher.log`
- **PID အခြေအနေဖိုင် (PID State File):** `C:\Users\hp\antigravity\Htwe Htwe Fancy\logs\.pos-launcher.pid`

---

## ၂။ ဘေးကင်းစွာ ကိုယ်တိုင်စတင်နည်း (Safe Manual Startup)

1. `start-htwe-htwe-pos.bat` (သို့မဟုတ် Desktop Shortcut) ကို Double-Click နှိပ်ပါ။
2. စနစ်သည် အောက်ပါအဆင့်များကို အလိုအလျောက် စစ်ဆေးပါမည် -
   - Project directory (`package.json`, `next.config.mjs`) မှန်ကန်မှု ရှိ/မရှိ စစ်ဆေးခြင်း။
   - Local Supabase (Port `55421`) နှင့် PostgreSQL (Port `55422`) အခြေအနေကို Read-Only စစ်ဆေးခြင်း။
   - Port `3001` တွင် အခြားဆော့ဖ်ဝဲလ်တစ်ခု ပွင့်နေပါက ပဋိပက္ခမဖြစ်စေရန် စစ်ဆေးပြီး အခြားဆော့ဖ်ဝဲလ်ဖြစ်နေပါက စတင်ခြင်းကို ရပ်တန့်ပေးခြင်း။
   - `node.exe` ဖြင့် Next.js production server ကို တိုက်ရိုက်စတင်ပြီး `logs\.pos-launcher.pid` တွင် စုစုပေါင်း JSON **၁၂ ကွက် (12 fields)** ကို မှတ်တမ်းတင်ခြင်း:
     - **Lifecycle Status (၁ ကွက်):** `Status` (`starting` / `running`)
     - **Process Identity (၈ ကွက် — Launcher ၄ ကွက် + Node ၄ ကွက်):** `LauncherPid`, `LauncherStartTime`, `LauncherExecutablePath`, `LauncherCommandLine` နှင့် `NodePid`, `NodeStartTime`, `NodeExecutablePath`, `NodeCommandLine`
     - **Additional Context (၃ ကွက်):** `ParentPid`, `ProjectDir`, `Port`
     *(မှတ်ချက် — "8-field PID tracking" ဟု ရည်ညွှန်းခြင်းထက် Launcher ၄ ကွက် + Node ၄ ကွက် = Process Identity ၈ ကွက် + Context ၃ ကွက် + Status ၁ ကွက် [စုစုပေါင်း ၁၂ ကွက်] ဟု တိကျစွာ ခွဲခြားသတ်မှတ်ပါသည်။)*
   - `/api/health` မှ ဤအပလီကေးရှင်းအစစ် (`version: 1.0.0`, `database`, `system`, `uptimeSeconds`) ဖြစ်ကြောင်း အတည်ပြုပြီးမှ Chrome App Mode ကို ဖွင့်လှစ်ခြင်း။

---

## ၃။ ဘေးကင်းစွာ ရပ်တန့်နည်း (Safe Manual Shutdown)

1. `stop-htwe-htwe-pos.bat` ကို Double-Click နှိပ်ပါ။
2. စနစ်သည် `logs\.pos-launcher.pid` ဖိုင်ကို ဖတ်ရှုပြီး အောက်ပါအချက်အားလုံးကို တိကျစွာ တိုက်ဆိုင်စစ်ဆေးပါမည် -
   - Executable path သည် `node.exe` ဖြစ်ခြင်း။
   - Process Creation Time သည် မှတ်တမ်းတင်ထားသော StartTime နှင့် ကိုက်ညီခြင်း (PID reuse ကာကွယ်မှု)။
   - Command line တွင် ဤ Project directory သို့မဟုတ် မှတ်တမ်းတင်ထားသော server command ပါဝင်ခြင်း။
   - Port `3001` ownership နှင့် Parent-Child relationship မှန်ကန်ခြင်း။
3. စစ်ဆေးမှုအောင်မြင်မှသာ `SIGINT (CTRL_C_EVENT)` ဖြင့် Graceful Shutdown ပြုလုပ်ပါမည်။
4. အကယ်၍ သတ်မှတ်ချိန်အတွင်း မပိတ်ပါက process identity ကို ထပ်မံစစ်ဆေးပြီးမှသာ verified process ကို ရပ်တန့်ပါမည်။ Ownership မသေချာပါက မည်သည့် process ကိုမျှ မသတ်ဘဲ `[SAFETY ALERT]` ပြသ၍ ရပ်တန့်ပါမည်။

---

## ၄။ Stale / Corrupt PID ဖိုင် ပြဿနာ ဖြေရှင်းနည်း (Recovery from Stale PID Files)

- **Port 3001 အားလပ်နေပြီး `.pos-launcher.pid` ကျန်နေခြင်း (Stale PID) သို့မဟုတ် JSON ပျက်စီးနေခြင်း:**
  - `stop-htwe-htwe-pos.bat` ကို Run လိုက်ပါက Port 3001 အားလပ်နေကြောင်း စစ်ဆေးပြီး ကျန်ရှိနေသော stale/corrupt PID ဖိုင်ကို အလိုအလျောက် ဘေးကင်းစွာ ဖျက်သိမ်းပေးပါမည်။
- **Port 3001 ပေါ်တွင် process တစ်ခု ရှိနေသော်လည်း `.pos-launcher.pid` ပျောက်ဆုံးနေခြင်း:**
  - Ownership ကို သက်သေမပြနိုင်သောကြောင့် stop script သည် အလိုအလျောက် ရပ်တန့်မည်မဟုတ်ပါ။
  - `logs\launcher.log` ကို စစ်ဆေးပါ သို့မဟုတ် `netstat -ano | findstr :3001` ဖြင့် မည်သည့် program ဖြစ်ကြောင်း ကိုယ်တိုင်စစ်ဆေးပြီးမှ ပိတ်ပါ။

---

## ၅။ Supabase Offline အခြေအနေ (Supabase Offline Behavior)

- Docker Desktop သို့မဟုတ် Local Supabase (`127.0.0.1:55421` / `55422`) မပွင့်သေးပါက:
  - Launcher သည် `launcher.log` တွင် `[WARN] Local Supabase ... is offline. Application will operate in offline-first IndexedDB mode.` ဟု မှတ်တမ်းတင်ပါမည်။
  - Next.js `/api/health` endpoint သည် HTTP `503` (`status: "degraded"`) ပြန်ပေးသော်လည်း JSON schema အပြည့်အစုံ မှန်ကန်ပါက Launcher က ဤအပလီကေးရှင်းအစစ်ဖြစ်ကြောင်း အသိအမှတ်ပြုပြီး Browser ကို ဆက်လက်ဖွင့်ပေးပါမည်။
  - Offline sync အောင်မြင်သည်ဟု လုံးဝ မှားယွင်းဖော်ပြခြင်း မရှိပါ။

---

## ၆။ Windows Startup Limitations (အလိုအလျောက် စတင်ခြင်းဆိုင်ရာ ကန့်သတ်ချက်များ)

- **Windows Startup (`shell:startup`) တွင် ထည့်သွင်းအသုံးပြုရန် စဉ်းစားပါက အောက်ပါကန့်သတ်ချက်များကို သတိပြုပါ:**
  1. **User Session & UAC:** `shell:startup` သည် Windows user login ဝင်ပြီးမှသာ စတင်နိုင်သည်။
  2. **Docker / Supabase Boot Delay:** Windows စတင်ဖွင့်ချိန်တွင် Docker Desktop နှင့် Supabase container များသည် Next.js ထက် နောက်ကျမှ ပွင့်လာတတ်သဖြင့် စတင်ချိန်တွင် offline degraded mode ဖြင့် တက်လာနိုင်သည်။
  3. **Production Build Requirement:** `next start` အလုပ်လုပ်ရန် `npm run build` ပြီးစီးထားရန် လိုအပ်သည်။
  4. **Unattended Recovery:** Port 3001 ကို အခြားဆော့ဖ်ဝဲလ်က ဦးစွာယူထားပါက Launcher သည် ဘေးကင်းရေးအတွက် ရပ်တန့်သွားမည်ဖြစ်ရာ လူကိုယ်တိုင် ဝင်ရောက်စစ်ဆေးရန် လိုအပ်သည်။
  5. **Recommendation:** နေ့စဉ်ဆိုင်ဖွင့်ချိန်တွင် Desktop shortcut မှတစ်ဆင့် **Manual Startup** (`start-htwe-htwe-pos.bat`) ဖြင့် အသုံးပြုခြင်းသည် အလုံခြုံဆုံးနှင့် အတည်ငြိမ်ဆုံး ဖြစ်ပါသည်။

---

## ၇။ စစ်ဆေးအတည်ပြုမှု နယ်ပယ်များ (Verification Scope & Readiness Boundaries)

> [!IMPORTANT]
> Isolated sandbox tests နှင့် static checks များ အောင်မြင်ရုံဖြင့် **Full Production Readiness ပြီးမြောက်ပြီဟု မသတ်မှတ်ပါ**။ Actual production runtime tests များ အောင်မြင်မှသာ အပြီးသတ် အတည်ပြုနိုင်ပါမည်။

| Verification Layer | Tool / Method | Status | Notes & Boundaries |
| :--- | :--- | :---: | :--- |
| **1. Static Safety Checks** | `scripts\verify-launcher-safety.ps1` | **9 / 9 PASS** | Script syntax, path quoting, health schema, ownership guards, no `taskkill`, no `CloseMainWindow`. |
| **2. Isolated Behavioral Tests** | `scripts\test-launcher-behavior.ps1` (Ports `13911–13922`, TEMP mock servers) | **Tests 1–10 PASS (10/10)**<br>Extended 11, 12, 14 PASS; **13 FAIL** | Uses mock `next` workers & isolated TEMP dirs. Never touches Port `3001`, PID `6140`, Docker, or Supabase. Test 13 (`GetConsoleProcessList` SIGINT proof) failed under headless/non-interactive session and fell back cleanly to re-verified process termination. |
| **3. Actual Production Runtime Verification** | Live `start-htwe-htwe-pos.bat` + `stop-htwe-htwe-pos.bat` on Port `3001` with live Supabase & Chrome | **PENDING (Not Run)** | Must be tested live at the counter after an authorized maintenance window before claiming full production readiness. |
| **4. Windows Reboot / Login Auto-Start Verification** | Full Windows reboot + login test (`shell:startup` / Task Scheduler) | **NOT TESTED** | Not configured as active auto-start; subject to Docker Desktop boot timing and UAC/session constraints in Section 6. |
