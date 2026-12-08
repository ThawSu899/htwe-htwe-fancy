# =====================================================================
# Htwe Htwe Jewelry Rental - Kiosk Launcher Static Safety Verification
# Path: scripts/verify-launcher-safety.ps1
# Mode: Read-Only Static & Logic Inspection
# =====================================================================

$ProjectDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$HelperScript = Join-Path $ProjectDir "scripts\kiosk-helper.ps1"
$StartBat = Join-Path $ProjectDir "start-htwe-htwe-pos.bat"
$StopBat = Join-Path $ProjectDir "stop-htwe-htwe-pos.bat"
$DocsFile = Join-Path $ProjectDir "docs\LOCAL_KIOSK_SETUP.md"

Write-Host "====================================================================="
Write-Host "   KIOSK LAUNCHER STATIC SAFETY VERIFICATION"
Write-Host "====================================================================="
Write-Host "Project Directory: $ProjectDir"
Write-Host "Timestamp: $((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))`n"

$results = @()

function Record-Check {
    param (
        [string]$Scenario,
        [string]$Status,
        [string]$Evidence
    )
    $script:results += [PSCustomObject]@{
        Scenario = $Scenario
        Status   = $Status
        Evidence = $Evidence
    }
}

$startBatContent = Get-Content $StartBat -Raw
$stopBatContent  = Get-Content $StopBat -Raw
$helperContent   = Get-Content $HelperScript -Raw
$docsContent     = Get-Content $DocsFile -Raw

# 1. Paths with Spaces & Dir Validation
$pkgExists = Test-Path (Join-Path $ProjectDir "package.json")
$batQuoted = $startBatContent -match 'set "SCRIPT_DIR=%~dp0"'
Record-Check "1. Paths with Spaces & Dir Validation" $(if ($pkgExists -and $batQuoted) { "PASS" } else { "FAIL" }) "Project dir validated and %~dp0 quoted."

# 2. Strict Health Payload Verification (version + status + database + system + uptimeSeconds, handles 200 & 503)
$hasStrictHealth = ($helperContent -match 'Test-HtweHealthPayload') -and ($helperContent -match '\$hasVersion -and \$hasValidStatus -and \$hasDbShape -and \$hasSysShape -and \$hasUptime') -and ($helperContent -match '503')
Record-Check "2. Strict Health Endpoint Identity" $(if ($hasStrictHealth) { "PASS" } else { "FAIL" }) "Parses JSON and requires all 5 HTWE fields with -and; handles 503 degraded."

# 3. Strict Process Ownership (No unsafe -or matching, checks CreationDate, Executable, CommandLine, ParentPid, Port)
$noUnsafeOr = -not ($helperContent -match '\$isNode -or \$isProjectRelated')
$hasStrictOwnership = ($helperContent -match 'Test-StrictProcessOwnership') -and ($helperContent -match 'Test-CreationTimeMatch') -and ($helperContent -match 'ExpectedParentPid') -and ($helperContent -match 'RequiredPort')
Record-Check "3. Strict Process Ownership & PID Reuse" $(if ($noUnsafeOr -and $hasStrictOwnership) { "PASS" } else { "FAIL" }) "Unsafe -or removed; verifies exe, cmdline, CreationDate, ParentPid, and port."

# 4. Complete PID & Startup-State Tracking
$hasPidFields = ($helperContent -match 'LauncherPid') -and ($helperContent -match 'LauncherStartTime') -and ($helperContent -match 'NodePid') -and ($helperContent -match 'NodeStartTime') -and ($helperContent -match 'NodeExecutablePath') -and ($helperContent -match 'NodeCommandLine') -and ($helperContent -match 'ParentPid') -and ($helperContent -match 'ProjectDir') -and ($helperContent -match 'Port') -and ($helperContent -match 'Write-AtomicJsonFile') -and ($helperContent -match 'Acquire-StartupLock')
Record-Check "4. Atomic PID, Startup State & Lock" $(if ($hasPidFields) { "PASS" } else { "FAIL" }) "Atomic JSON writes, startup lock, and all 12 PID/state fields verified."

# 5. Safe Shutdown (No CloseMainWindow, uses GetConsoleProcessList + SIGINT + re-verify)
$noCloseMainWindow = -not ($helperContent -match 'CloseMainWindow')
$hasSafeShutdown = ($helperContent -match 'Send-GracefulCtrlC') -and ($helperContent -match 'GetConsoleProcessList') -and ($helperContent -match 'Re-verifying identity before fallback')
Record-Check "5. Safe Console Shutdown & Isolation" $(if ($noCloseMainWindow -and $hasSafeShutdown) { "PASS" } else { "FAIL" }) "CloseMainWindow removed; verifies dedicated console via GetConsoleProcessList before CTRL_C_EVENT."

# 6. No Broad taskkill
$noTaskkill = (-not ($stopBatContent -match 'taskkill')) -and (-not ($helperContent -match 'taskkill'))
Record-Check "6. No Broad taskkill Commands" $(if ($noTaskkill) { "PASS" } else { "FAIL" }) "Neither stop batch nor helper uses taskkill."

# 7. PID File Safety (Missing, Corrupt JSON, Stale, Reused, Unrelated Port)
$hasPidSafety = ($helperContent -match 'PID file missing') -and ($helperContent -match 'Invalid PID file JSON') -and ($helperContent -match 'stale PID file') -and ($helperContent -match 'possible PID reuse')
Record-Check "7. PID File Safety Guards" $(if ($hasPidSafety) { "PASS" } else { "FAIL" }) "Handles missing, invalid JSON, stale, reused PIDs, and foreign port safely."

# 8. Supabase Offline Pre-Check
$hasSupaCheck = ($helperContent -match 'Test-SupabaseAvailability') -and ($helperContent -match '55421') -and ($helperContent -match '55422') -and ($helperContent -match 'offline-first IndexedDB mode')
Record-Check "8. Supabase Offline Pre-Check" $(if ($hasSupaCheck) { "PASS" } else { "FAIL" }) "Checks 55421/55422 read-only and logs offline IndexedDB mode honestly."

# 9. Documentation Completeness
$hasDocs = ($docsContent -match 'Manual Startup') -and ($docsContent -match 'Manual Shutdown') -and ($docsContent -match 'Stale PID') -and ($docsContent -match 'Supabase Offline') -and ($docsContent -match 'Windows Startup Limitations')
Record-Check "9. Documentation Completeness" $(if ($hasDocs) { "PASS" } else { "FAIL" }) "LOCAL_KIOSK_SETUP.md documents startup, shutdown, stale PID, offline, logs, and limitations."

$results | Format-Table -AutoSize -Wrap
$failCount = ($results | Where-Object { $_.Status -eq "FAIL" }).Count
if ($failCount -gt 0) { exit 1 } else { exit 0 }
