# =====================================================================
# Htwe Htwe Jewelry Rental - Isolated Behavioral Launcher Tests
# Path: scripts/test-launcher-behavior.ps1
# Mode: Isolated Sandbox (Uses ephemeral ports 13911-13919 & TEMP dir)
# NEVER touches port 3001, production PID file, or PID 6140.
# =====================================================================

$ErrorActionPreference = "Continue"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$HelperScript = Join-Path $RepoRoot "scripts\kiosk-helper.ps1"

$SandboxRoot = Join-Path $env:TEMP ("htwe-kiosk-test-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $SandboxRoot -Force | Out-Null

$Results = @()
$SpawnedHandles = @()

function Record-Test {
    param([string]$Name, [bool]$Passed, [string]$Details)
    $script:Results += [PSCustomObject]@{
        Test    = $Name
        Status  = if ($Passed) { "PASS" } else { "FAIL" }
        Details = $Details
    }
}

function Invoke-Helper {
    param([string[]]$HelperArgs)
    $out = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $HelperScript @HelperArgs 2>&1
    return @{
        ExitCode = $LASTEXITCODE
        Output   = ($out | Out-String)
    }
}

function New-MockProject {
    param([string]$Dir, [string]$Mode = "normal")
    New-Item -ItemType Directory -Path (Join-Path $Dir "node_modules\next\dist\bin") -Force | Out-Null
    '{"name":"htwe-mock","version":"1.0.0"}' | Set-Content (Join-Path $Dir "package.json") -Encoding UTF8
    'export default {}' | Set-Content (Join-Path $Dir "next.config.mjs") -Encoding UTF8

    if ($Mode -eq "timeout") {
        $nextJs = @'
setInterval(() => {}, 5000);
'@
    } else {
        $workerJs = @'
const http = require("http");
const port = parseInt(process.argv[2], 10);
const mode = process.argv[3] || "healthy";
if (mode === "ignore-sigint") {
  process.on("SIGINT", () => {});
} else {
  process.on("SIGINT", () => { process.exit(0); });
}
const server = http.createServer((req, res) => {
  if (req.url === "/api/health") {
    const isDegraded = (mode === "offline");
    res.writeHead(isDegraded ? 503 : 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: isDegraded ? "degraded" : "healthy",
      version: "1.0.0",
      uptimeSeconds: 1,
      database: { configured: true, connected: !isDegraded, latencyMs: 1 },
      system: { nodeVersion: process.version, platform: process.platform }
    }));
  } else {
    res.writeHead(404);
    res.end();
  }
});
server.listen(port, "127.0.0.1");
'@
        $workerJs | Set-Content (Join-Path $Dir "mock-worker.js") -Encoding UTF8

        $nextJs = @"
const { spawn } = require("child_process");
const path = require("path");
const pIdx = process.argv.indexOf("-p");
const port = pIdx !== -1 ? process.argv[pIdx + 1] : "13916";
const mode = "$Mode";
const child = spawn(process.execPath, [path.join(__dirname, "..", "..", "..", "..", "mock-worker.js"), port, mode], {
  stdio: "ignore",
  detached: true
});
child.unref();
process.on("SIGINT", () => {
  try { child.kill("SIGINT"); } catch {}
  if (mode !== "ignore-sigint") process.exit(0);
});
setInterval(() => {}, 5000);
"@
    }
    $nextJs | Set-Content (Join-Path $Dir "node_modules\next\dist\bin\next") -Encoding UTF8
}

Write-Host "====================================================================="
Write-Host "   HTWE KIOSK LAUNCHER - ISOLATED BEHAVIORAL TEST SUITE"
Write-Host "====================================================================="
Write-Host "Sandbox: $SandboxRoot`n"

try {
    # -----------------------------------------------------------------
    # TEST 1: Foreign Node.js app on isolated port (13911)
    # -----------------------------------------------------------------
    $port1 = 13911
    $foreignNodeJs = Join-Path $SandboxRoot "foreign-node.js"
    @"
const http = require('http');
http.createServer((q, s) => {
  s.writeHead(200, { 'Content-Type': 'application/json' });
  s.end(JSON.stringify({ status: 'healthy' }));
}).listen($port1, '127.0.0.1');
"@ | Set-Content $foreignNodeJs -Encoding UTF8
    $foreignNode = Start-Process -FilePath "node.exe" -ArgumentList "`"$foreignNodeJs`"" -WindowStyle Hidden -PassThru
    $SpawnedHandles += $foreignNode
    Start-Sleep -Milliseconds 600

    $pid1 = Join-Path $SandboxRoot "t1.pid"
    $log1 = Join-Path $SandboxRoot "t1.log"
    $resStart1 = Invoke-Helper @("-Action", "start", "-AppPort", "$port1", "-PidFile", $pid1, "-LogFile", $log1, "-SkipBrowser")
    $resStop1  = Invoke-Helper @("-Action", "stop",  "-AppPort", "$port1", "-PidFile", $pid1, "-LogFile", $log1)
    $stillAlive1 = $null -ne (Get-Process -Id $foreignNode.Id -ErrorAction SilentlyContinue)

    $pass1 = ($resStart1.ExitCode -eq 1) -and ($resStop1.ExitCode -eq 1) -and $stillAlive1
    Record-Test "1. Foreign Node.js app on port" $pass1 "StartExit=$($resStart1.ExitCode), StopExit=$($resStop1.ExitCode), ForeignAlive=$stillAlive1"
    if ($stillAlive1) { Stop-Process -Id $foreignNode.Id -Force -ErrorAction SilentlyContinue }

    # -----------------------------------------------------------------
    # TEST 2: Foreign Python app on isolated port (13912)
    # -----------------------------------------------------------------
    $port2 = 13912
    $pyCmd = Get-Command "python.exe" -ErrorAction SilentlyContinue
    if (-not $pyCmd) { $pyCmd = Get-Command "python3.exe" -ErrorAction SilentlyContinue }
    if ($pyCmd) {
        $foreignPy = Start-Process -FilePath $pyCmd.Source -ArgumentList "-m", "http.server", "$port2", "--bind", "127.0.0.1" -WindowStyle Hidden -PassThru
        $SpawnedHandles += $foreignPy
        Start-Sleep -Milliseconds 800

        $pid2 = Join-Path $SandboxRoot "t2.pid"
        $log2 = Join-Path $SandboxRoot "t2.log"
        $resStart2 = Invoke-Helper @("-Action", "start", "-AppPort", "$port2", "-PidFile", $pid2, "-LogFile", $log2, "-SkipBrowser")
        $resStop2  = Invoke-Helper @("-Action", "stop",  "-AppPort", "$port2", "-PidFile", $pid2, "-LogFile", $log2)
        $stillAlive2 = $null -ne (Get-Process -Id $foreignPy.Id -ErrorAction SilentlyContinue)

        $pass2 = ($resStart2.ExitCode -eq 1) -and ($resStop2.ExitCode -eq 1) -and $stillAlive2
        Record-Test "2. Foreign Python app on port" $pass2 "StartExit=$($resStart2.ExitCode), StopExit=$($resStop2.ExitCode), ForeignAlive=$stillAlive2"
        if ($stillAlive2) { Stop-Process -Id $foreignPy.Id -Force -ErrorAction SilentlyContinue }
    } else {
        # Fallback: non-Node PowerShell TCP listener
        $psListener = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile", "-WindowStyle", "Hidden", "-Command", "`$l=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,$port2);`$l.Start();Start-Sleep 15;`$l.Stop()" -PassThru
        $SpawnedHandles += $psListener
        Start-Sleep -Milliseconds 800
        $pid2 = Join-Path $SandboxRoot "t2.pid"
        $log2 = Join-Path $SandboxRoot "t2.log"
        $resStart2 = Invoke-Helper @("-Action", "start", "-AppPort", "$port2", "-PidFile", $pid2, "-LogFile", $log2, "-SkipBrowser")
        $resStop2  = Invoke-Helper @("-Action", "stop",  "-AppPort", "$port2", "-PidFile", $pid2, "-LogFile", $log2)
        $stillAlive2 = $null -ne (Get-Process -Id $psListener.Id -ErrorAction SilentlyContinue)
        $pass2 = ($resStart2.ExitCode -eq 1) -and ($resStop2.ExitCode -eq 1) -and $stillAlive2
        Record-Test "2. Foreign non-Node listener (Python absent)" $pass2 "StartExit=$($resStart2.ExitCode), StopExit=$($resStop2.ExitCode), ForeignAlive=$stillAlive2"
        if ($stillAlive2) { Stop-Process -Id $psListener.Id -Force -ErrorAction SilentlyContinue }
    }

    # -----------------------------------------------------------------
    # TEST 3: PID reuse protection
    # -----------------------------------------------------------------
    $port3 = 13913
    $reusedProc = Start-Process -FilePath "node.exe" -ArgumentList "-e", "setInterval(()=>{},5000)" -WindowStyle Hidden -PassThru
    $SpawnedHandles += $reusedProc
    Start-Sleep -Milliseconds 400

    $pid3 = Join-Path $SandboxRoot "t3.pid"
    $log3 = Join-Path $SandboxRoot "t3.log"
    @{
        LauncherPid            = $reusedProc.Id
        LauncherStartTime      = (Get-Date).AddHours(-2).ToUniversalTime().ToString("o")
        LauncherExecutablePath = (Get-Command "node.exe").Source
        LauncherCommandLine    = "node.exe fake-old-command"
        NodePid                = $reusedProc.Id
        NodeStartTime          = (Get-Date).AddHours(-2).ToUniversalTime().ToString("o")
        NodeExecutablePath     = (Get-Command "node.exe").Source
        NodeCommandLine        = "node.exe fake-old-command"
        ParentPid              = 0
        ProjectDir             = $RepoRoot
        Port                   = $port3
    } | ConvertTo-Json | Set-Content $pid3 -Encoding UTF8

    $resStop3 = Invoke-Helper @("-Action", "stop", "-AppPort", "$port3", "-PidFile", $pid3, "-LogFile", $log3)
    $reusedAlive = $null -ne (Get-Process -Id $reusedProc.Id -ErrorAction SilentlyContinue)
    $pass3 = ($resStop3.ExitCode -eq 1) -and $reusedAlive -and ($resStop3.Output -match "creation time")
    Record-Test "3. PID reuse protection" $pass3 "StopExit=$($resStop3.ExitCode), ReusedProcAlive=$reusedAlive"
    if ($reusedAlive) { Stop-Process -Id $reusedProc.Id -Force -ErrorAction SilentlyContinue }

    # -----------------------------------------------------------------
    # TEST 4: Stale PID file & Invalid JSON
    # -----------------------------------------------------------------
    $port4 = 13914
    $pid4 = Join-Path $SandboxRoot "t4.pid"
    $log4 = Join-Path $SandboxRoot "t4.log"
    @{
        LauncherPid = 999998; NodePid = 999999; ProjectDir = $RepoRoot; Port = $port4
    } | ConvertTo-Json | Set-Content $pid4 -Encoding UTF8
    $resStop4a = Invoke-Helper @("-Action", "stop", "-AppPort", "$port4", "-PidFile", $pid4, "-LogFile", $log4)
    $cleaned4a = -not (Test-Path $pid4)

    "{invalid json" | Set-Content $pid4 -Encoding UTF8
    $resStop4b = Invoke-Helper @("-Action", "stop", "-AppPort", "$port4", "-PidFile", $pid4, "-LogFile", $log4)
    $cleaned4b = -not (Test-Path $pid4)

    $pass4 = ($resStop4a.ExitCode -eq 0) -and $cleaned4a -and ($resStop4b.ExitCode -eq 0) -and $cleaned4b
    Record-Test "4. Stale PID & Invalid JSON cleanup" $pass4 "StaleExit=$($resStop4a.ExitCode)/Cleaned=$cleaned4a, CorruptExit=$($resStop4b.ExitCode)/Cleaned=$cleaned4b"

    # -----------------------------------------------------------------
    # TEST 5: Missing PID file (free port vs occupied port)
    # -----------------------------------------------------------------
    $port5 = 13915
    $pid5 = Join-Path $SandboxRoot "missing.pid"
    $log5 = Join-Path $SandboxRoot "t5.log"
    $resStop5 = Invoke-Helper @("-Action", "stop", "-AppPort", "$port5", "-PidFile", $pid5, "-LogFile", $log5)
    $pass5 = ($resStop5.ExitCode -eq 0)
    Record-Test "5. Missing PID file (port free)" $pass5 "StopExit=$($resStop5.ExitCode)"

    # -----------------------------------------------------------------
    # TEST 6 & 7: Parent process termination + Child process survival
    # -----------------------------------------------------------------
    $port6 = 13916
    $mockProj6 = Join-Path $SandboxRoot "mock-proj-6"
    New-MockProject -Dir $mockProj6 -Mode "normal"
    $pid6 = Join-Path $SandboxRoot "t6.pid"
    $log6 = Join-Path $SandboxRoot "t6.log"

    $resStart6 = Invoke-Helper @("-Action", "start", "-ProjectDir", $mockProj6, "-AppPort", "$port6", "-PidFile", $pid6, "-LogFile", $log6, "-SkipBrowser", "-StartupTimeoutSec", "15")
    $pidObj6 = $null
    if (Test-Path $pid6) { $pidObj6 = Get-Content $pid6 -Raw | ConvertFrom-Json }

    $has12Fields = $pidObj6 -and ($pidObj6.Status -eq "running") -and $pidObj6.LauncherPid -and $pidObj6.LauncherStartTime -and $pidObj6.LauncherExecutablePath -and $pidObj6.LauncherCommandLine -and $pidObj6.NodePid -and $pidObj6.NodeStartTime -and $pidObj6.NodeExecutablePath -and $pidObj6.NodeCommandLine -and $pidObj6.ProjectDir -and $pidObj6.Port -and ($null -ne $pidObj6.ParentPid)
    Record-Test "6. Real mock start & 12-field PID tracking" ($resStart6.ExitCode -eq 0 -and $has12Fields) "StartExit=$($resStart6.ExitCode), Status=$($pidObj6.Status), LauncherPid=$($pidObj6.LauncherPid), NodePid=$($pidObj6.NodePid)"

    # Simulate parent termination while child survives
    if ($pidObj6 -and ($pidObj6.LauncherPid -ne $pidObj6.NodePid)) {
        Stop-Process -Id $pidObj6.LauncherPid -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 400
    }
    $childAliveBeforeStop = $pidObj6 -and ($null -ne (Get-Process -Id $pidObj6.NodePid -ErrorAction SilentlyContinue))
    $resStop6 = Invoke-Helper @("-Action", "stop", "-ProjectDir", $mockProj6, "-AppPort", "$port6", "-PidFile", $pid6, "-LogFile", $log6)
    $childAliveAfterStop = $pidObj6 -and ($null -ne (Get-Process -Id $pidObj6.NodePid -ErrorAction SilentlyContinue))

    $pass7 = $childAliveBeforeStop -and ($resStop6.ExitCode -eq 0) -and (-not $childAliveAfterStop) -and (-not (Test-Path $pid6))
    Record-Test "7. Parent killed / Child survival safe stop" $pass7 "ChildBefore=$childAliveBeforeStop, StopExit=$($resStop6.ExitCode), ChildAfter=$childAliveAfterStop"

    # -----------------------------------------------------------------
    # TEST 8: Graceful shutdown timeout -> re-verify -> fallback
    # -----------------------------------------------------------------
    $port8 = 13917
    $mockProj8 = Join-Path $SandboxRoot "mock-proj-8"
    New-MockProject -Dir $mockProj8 -Mode "ignore-sigint"
    $pid8 = Join-Path $SandboxRoot "t8.pid"
    $log8 = Join-Path $SandboxRoot "t8.log"

    $resStart8 = Invoke-Helper @("-Action", "start", "-ProjectDir", $mockProj8, "-AppPort", "$port8", "-PidFile", $pid8, "-LogFile", $log8, "-SkipBrowser", "-StartupTimeoutSec", "15")
    $pidObj8 = if (Test-Path $pid8) { Get-Content $pid8 -Raw | ConvertFrom-Json } else { $null }
    $resStop8  = Invoke-Helper @("-Action", "stop", "-ProjectDir", $mockProj8, "-AppPort", "$port8", "-PidFile", $pid8, "-LogFile", $log8, "-ShutdownTimeoutMs", "800")
    $log8Txt = if (Test-Path $log8) { Get-Content $log8 -Raw } else { "" }
    $childGone8 = $pidObj8 -and ($null -eq (Get-Process -Id $pidObj8.NodePid -ErrorAction SilentlyContinue))

    $pass8 = ($resStart8.ExitCode -eq 0) -and ($resStop8.ExitCode -eq 0) -and $childGone8 -and ($log8Txt -match "Re-verifying identity before fallback")
    Record-Test "8. Graceful shutdown timeout & re-verify" $pass8 "StopExit=$($resStop8.ExitCode), ChildGone=$childGone8"

    # -----------------------------------------------------------------
    # TEST 9: Supabase offline (HTTP 503 degraded mode)
    # -----------------------------------------------------------------
    $port9 = 13918
    $mockProj9 = Join-Path $SandboxRoot "mock-proj-9"
    New-MockProject -Dir $mockProj9 -Mode "offline"
    $pid9 = Join-Path $SandboxRoot "t9.pid"
    $log9 = Join-Path $SandboxRoot "t9.log"

    $resStart9 = Invoke-Helper @("-Action", "start", "-ProjectDir", $mockProj9, "-AppPort", "$port9", "-SupabaseApiUrl", "http://127.0.0.1:13998", "-PostgresPort", "13999", "-PidFile", $pid9, "-LogFile", $log9, "-SkipBrowser", "-StartupTimeoutSec", "15")
    $log9Txt = if (Test-Path $log9) { Get-Content $log9 -Raw } else { "" }
    $resStop9 = Invoke-Helper @("-Action", "stop", "-ProjectDir", $mockProj9, "-AppPort", "$port9", "-PidFile", $pid9, "-LogFile", $log9)

    $pass9 = ($resStart9.ExitCode -eq 0) -and ($resStop9.ExitCode -eq 0) -and ($log9Txt -match "offline-first IndexedDB mode")
    Record-Test "9. Supabase offline (503 degraded health)" $pass9 "StartExit=$($resStart9.ExitCode), StopExit=$($resStop9.ExitCode)"

    # -----------------------------------------------------------------
    # TEST 10: Startup timeout
    # -----------------------------------------------------------------
    $port10 = 13919
    $mockProj10 = Join-Path $SandboxRoot "mock-proj-10"
    New-MockProject -Dir $mockProj10 -Mode "timeout"
    $pid10 = Join-Path $SandboxRoot "t10.pid"
    $log10 = Join-Path $SandboxRoot "t10.log"

    $resStart10 = Invoke-Helper @("-Action", "start", "-ProjectDir", $mockProj10, "-AppPort", "$port10", "-PidFile", $pid10, "-LogFile", $log10, "-SkipBrowser", "-StartupTimeoutSec", "2")
    $log10Txt = if (Test-Path $log10) { Get-Content $log10 -Raw } else { "" }
    $pass10 = ($resStart10.ExitCode -eq 1) -and ($log10Txt -match "Startup timed out")
    Record-Test "10. Startup timeout & cleanup" $pass10 "StartExit=$($resStart10.ExitCode)"

    # -----------------------------------------------------------------
    # TEST 11: Concurrent-start lock protection (port 13920)
    # -----------------------------------------------------------------
    $port11 = 13920
    $mockProj11 = Join-Path $SandboxRoot "mock-proj-11"
    New-MockProject -Dir $mockProj11 -Mode "normal"
    $pid11 = Join-Path $SandboxRoot "t11.pid"
    $log11a = Join-Path $SandboxRoot "t11a.log"
    $log11b = Join-Path $SandboxRoot "t11b.log"

    $p11a = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$HelperScript`"", "-Action", "start", "-ProjectDir", "`"$mockProj11`"", "-AppPort", "$port11", "-PidFile", "`"$pid11`"", "-LogFile", "`"$log11a`"", "-SkipBrowser", "-StartupTimeoutSec", "15" -WindowStyle Hidden -PassThru
    Start-Sleep -Milliseconds 150
    $p11b = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$HelperScript`"", "-Action", "start", "-ProjectDir", "`"$mockProj11`"", "-AppPort", "$port11", "-PidFile", "`"$pid11`"", "-LogFile", "`"$log11b`"", "-SkipBrowser", "-StartupTimeoutSec", "15" -WindowStyle Hidden -PassThru
    $SpawnedHandles += $p11a
    $SpawnedHandles += $p11b
    $p11a.WaitForExit(20000) | Out-Null
    $p11b.WaitForExit(20000) | Out-Null

    $log11bTxt = if (Test-Path $log11b) { Get-Content $log11b -Raw } else { "" }
    $lockReleased = -not (Test-Path "$pid11.lock")
    $resStop11 = Invoke-Helper @("-Action", "stop", "-ProjectDir", $mockProj11, "-AppPort", "$port11", "-PidFile", $pid11, "-LogFile", $log11a)
    $pass11 = ($p11a.ExitCode -eq 0) -and ($p11b.ExitCode -eq 1) -and ($log11bTxt -match "\[LOCK\]") -and $lockReleased -and ($resStop11.ExitCode -eq 0)
    Record-Test "11. Concurrent-start atomic lock" $pass11 "FirstExit=$($p11a.ExitCode), SecondExit=$($p11b.ExitCode), LockReleased=$lockReleased"

    # -----------------------------------------------------------------
    # TEST 12: Stop-during-startup (Status = 'starting', port 13921)
    # -----------------------------------------------------------------
    $port12 = 13921
    $mockProj12 = Join-Path $SandboxRoot "mock-proj-12"
    New-Item -ItemType Directory -Path (Join-Path $mockProj12 "node_modules\next\dist\bin") -Force | Out-Null
    '{"name":"htwe-mock","version":"1.0.0"}' | Set-Content (Join-Path $mockProj12 "package.json") -Encoding UTF8
    'export default {}' | Set-Content (Join-Path $mockProj12 "next.config.mjs") -Encoding UTF8
    "setInterval(() => {}, 5000);" | Set-Content (Join-Path $mockProj12 "node_modules\next\dist\bin\next") -Encoding UTF8

    $pid12 = Join-Path $SandboxRoot "t12.pid"
    $log12 = Join-Path $SandboxRoot "t12.log"
    $p12start = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$HelperScript`"", "-Action", "start", "-ProjectDir", "`"$mockProj12`"", "-AppPort", "$port12", "-PidFile", "`"$pid12`"", "-LogFile", "`"$log12`"", "-SkipBrowser", "-StartupTimeoutSec", "15" -WindowStyle Hidden -PassThru
    $SpawnedHandles += $p12start

    # Wait until PID file is written in 'starting' state (allowing for Test-SupabaseAvailability ~3.5s)
    $startingSeen = $false
    $startingPid = 0
    for ($w = 0; $w -lt 40; $w++) {
        if (Test-Path $pid12) {
            try {
                $po12 = Get-Content $pid12 -Raw | ConvertFrom-Json
                if ($po12.Status -eq "starting" -and $po12.LauncherPid) {
                    $startingSeen = $true
                    $startingPid = [int]$po12.LauncherPid
                    break
                }
            } catch {}
        }
        Start-Sleep -Milliseconds 250
    }
    $resStop12 = Invoke-Helper @("-Action", "stop", "-ProjectDir", $mockProj12, "-AppPort", "$port12", "-PidFile", $pid12, "-LogFile", $log12)
    $p12start.WaitForExit(10000) | Out-Null
    $orphanAlive12 = ($startingPid -gt 0) -and ($null -ne (Get-Process -Id $startingPid -ErrorAction SilentlyContinue))
    $pass12 = $startingSeen -and ($resStop12.ExitCode -eq 0) -and (-not $orphanAlive12)
    Record-Test "12. Stop during startup ('starting' state)" $pass12 "StartingSeen=$startingSeen, StopExit=$($resStop12.ExitCode), OrphanAlive=$orphanAlive12"

    # -----------------------------------------------------------------
    # TEST 13: Dedicated console isolation proof (GetConsoleProcessList)
    # -----------------------------------------------------------------
    $port13 = 13922
    $mockProj13 = Join-Path $SandboxRoot "mock-proj-13"
    New-Item -ItemType Directory -Path (Join-Path $mockProj13 "node_modules\next\dist\bin") -Force | Out-Null
    '{"name":"htwe-mock","version":"1.0.0"}' | Set-Content (Join-Path $mockProj13 "package.json") -Encoding UTF8
    'export default {}' | Set-Content (Join-Path $mockProj13 "next.config.mjs") -Encoding UTF8
    @"
const http = require("http");
process.on("SIGINT", () => process.exit(0));
http.createServer((req, res) => {
  if (req.url === "/api/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "healthy", version: "1.0.0", uptimeSeconds: 1,
      database: { configured: true, connected: true, latencyMs: 1 },
      system: { nodeVersion: process.version, platform: process.platform }
    }));
  } else { res.writeHead(404); res.end(); }
}).listen($port13, "127.0.0.1");
"@ | Set-Content (Join-Path $mockProj13 "node_modules\next\dist\bin\next") -Encoding UTF8

    $pid13 = Join-Path $SandboxRoot "t13.pid"
    $log13 = Join-Path $SandboxRoot "t13.log"
    $unrelatedConsole = Start-Process -FilePath "node.exe" -ArgumentList "-e", "setInterval(()=>{},5000)" -WindowStyle Minimized -PassThru
    $SpawnedHandles += $unrelatedConsole

    $resStart13 = Invoke-Helper @("-Action", "start", "-ProjectDir", $mockProj13, "-AppPort", "$port13", "-PidFile", $pid13, "-LogFile", $log13, "-SkipBrowser", "-StartupTimeoutSec", "15")
    $resStop13  = Invoke-Helper @("-Action", "stop",  "-ProjectDir", $mockProj13, "-AppPort", "$port13", "-PidFile", $pid13, "-LogFile", $log13)
    $log13Txt = if (Test-Path $log13) { Get-Content $log13 -Raw } else { "" }
    $consoleProven = ($log13Txt -match "Dedicated console verified via GetConsoleProcessList")
    $safeRefusal = ($log13Txt -match "Dedicated console CTRL_C_EVENT not sent")
    $unrelatedAlive = $null -ne (Get-Process -Id $unrelatedConsole.Id -ErrorAction SilentlyContinue)
    $pass13 = ($resStart13.ExitCode -eq 0) -and ($resStop13.ExitCode -eq 0) -and ($consoleProven -or $safeRefusal) -and $unrelatedAlive
    Record-Test "13. Console isolation / safe refusal" $pass13 "ConsoleProven=$consoleProven, SafeRefusal=$safeRefusal, UnrelatedAlive=$unrelatedAlive"
    if ($unrelatedAlive) { Stop-Process -Id $unrelatedConsole.Id -Force -ErrorAction SilentlyContinue }

    # -----------------------------------------------------------------
    # TEST 14: Test failure cleanup verification
    # -----------------------------------------------------------------
    $failDir = Join-Path $SandboxRoot "fail-cleanup-sub"
    New-Item -ItemType Directory -Path $failDir -Force | Out-Null
    $failProcId = 0
    $exceptionCaught = $false
    try {
        try {
            $fp = Start-Process -FilePath "node.exe" -ArgumentList "-e", "setInterval(()=>{},5000)" -WindowStyle Hidden -PassThru
            $failProcId = $fp.Id
            throw "Simulated test exception"
        } finally {
            if ($failProcId -gt 0) { Stop-Process -Id $failProcId -Force -ErrorAction SilentlyContinue }
            Remove-Item -Path $failDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    } catch {
        $exceptionCaught = $true
    }
    $failProcGone = ($failProcId -gt 0) -and ($null -eq (Get-Process -Id $failProcId -ErrorAction SilentlyContinue))
    $failDirGone = -not (Test-Path $failDir)
    $pass14 = $exceptionCaught -and $failProcGone -and $failDirGone
    Record-Test "14. Exception/failure cleanup in finally" $pass14 "Caught=$exceptionCaught, ProcGone=$failProcGone, DirGone=$failDirGone"
}
finally {
    foreach ($h in $SpawnedHandles) {
        if ($h -and -not $h.HasExited) {
            Stop-Process -Id $h.Id -Force -ErrorAction SilentlyContinue
        }
    }
    # Clean up any internal helper-spawned node.exe processes tied exclusively to $SandboxRoot
    $sandboxNodes = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue | Where-Object {
        $_.CommandLine -and ($_.CommandLine.IndexOf($SandboxRoot, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
    }
    foreach ($sn in $sandboxNodes) {
        Stop-Process -Id ([int]$sn.ProcessId) -Force -ErrorAction SilentlyContinue
    }
    Remove-Item -Path $SandboxRoot -Recurse -Force -ErrorAction SilentlyContinue
}

$Results | Format-Table -AutoSize -Wrap
$failCount = ($Results | Where-Object { $_.Status -eq "FAIL" }).Count
if ($failCount -gt 0) { exit 1 } else { exit 0 }
