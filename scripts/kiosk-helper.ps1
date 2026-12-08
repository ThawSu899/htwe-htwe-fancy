# =====================================================================
# Htwe Htwe Jewelry Rental - Kiosk Launcher Helper Script
# Location: C:\Users\hp\antigravity\Htwe Htwe Fancy\scripts\kiosk-helper.ps1
# Language: PowerShell 5.1+
# =====================================================================

param (
    [Parameter(Mandatory = $true)]
    [ValidateSet("start", "stop", "verify", "health")]
    [string]$Action,

    [string]$ProjectDir = "",
    [int]$AppPort = 3001,
    [string]$PidFile = "",
    [string]$LogFile = "",
    [string]$SupabaseApiUrl = "http://127.0.0.1:55421",
    [int]$PostgresPort = 55422,
    [int]$StartupTimeoutSec = 30,
    [int]$ShutdownTimeoutMs = 4000,
    [switch]$SkipBrowser
)

$ErrorActionPreference = "Stop"

# Resolve Project Root Directory
if (-not $ProjectDir -or $ProjectDir.Trim() -eq "") {
    $ProjectDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
} else {
    if (Test-Path $ProjectDir) {
        $ProjectDir = (Resolve-Path $ProjectDir).Path
    }
}

$LogsDir = Join-Path $ProjectDir "logs"
if (-not $LogFile -or $LogFile.Trim() -eq "") {
    $LogFile = Join-Path $LogsDir "launcher.log"
}
if (-not $PidFile -or $PidFile.Trim() -eq "") {
    $PidFile = Join-Path $LogsDir ".pos-launcher.pid"
}

$PostgresHost = "127.0.0.1"
$LockFile = "$PidFile.lock"

# Ensure logs and pid parent directories exist
foreach ($dir in @((Split-Path -Parent $LogFile), (Split-Path -Parent $PidFile))) {
    if ($dir -and -not (Test-Path -Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
    }
}

function Write-LauncherLog {
    param (
        [string]$Message,
        [string]$Level = "INFO"
    )
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $logLine = "[$timestamp] [$Level] $Message"

    Add-Content -Path $LogFile -Value $logLine -Encoding UTF8 -ErrorAction SilentlyContinue

    switch ($Level) {
        "ERROR"   { Write-Host $logLine -ForegroundColor Red }
        "WARN"    { Write-Host $logLine -ForegroundColor Yellow }
        "SUCCESS" { Write-Host $logLine -ForegroundColor Green }
        default   { Write-Host $logLine -ForegroundColor Cyan }
    }
}

function Write-AtomicJsonFile {
    param (
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)]$Data
    )
    $tmpPath = "$Path.tmp.$PID"
    $json = $Data | ConvertTo-Json -Depth 5
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($tmpPath, $json, $utf8NoBom)
    Move-Item -Path $tmpPath -Destination $Path -Force
}

function Acquire-StartupLock {
    $selfDetails = Get-ProcessDetails -ProcessId $PID
    $lockPayload = @{
        Pid        = $PID
        StartTime  = if ($selfDetails) { $selfDetails.CreationUtc } else { (Get-Date).ToUniversalTime().ToString("o") }
        ProjectDir = $ProjectDir
        Port       = $AppPort
    } | ConvertTo-Json
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)

    for ($try = 0; $try -lt 2; $try++) {
        try {
            $fs = [System.IO.File]::Open($LockFile, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
            $bytes = $utf8NoBom.GetBytes($lockPayload)
            $fs.Write($bytes, 0, $bytes.Length)
            $fs.Close()
            return $true
        } catch [System.IO.IOException] {
            # Lock already exists — inspect whether it belongs to an active launcher
            if (-not (Test-Path $LockFile)) { continue }
            try {
                $existing = Get-Content -Path $LockFile -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
                $holderPid = [int]$existing.Pid
                $holderDetails = Get-ProcessDetails -ProcessId $holderPid
                if ($holderDetails -and (Test-CreationTimeMatch -ExpectedUtc $existing.StartTime -ActualCreationDate $holderDetails.CreationDate)) {
                    Write-LauncherLog "[LOCK] Another active launcher (PID $holderPid) holds startup lock $LockFile. Aborting concurrent start." "ERROR"
                    return $false
                }
                # Stale lock (holder exited or PID reused) — remove safely and retry once
                Write-LauncherLog "Removing stale startup lock (recorded PID $holderPid is no longer active)." "WARN"
                Remove-Item -Path $LockFile -Force -ErrorAction SilentlyContinue
            } catch {
                Write-LauncherLog "Removing unreadable/corrupt startup lock $LockFile." "WARN"
                Remove-Item -Path $LockFile -Force -ErrorAction SilentlyContinue
            }
        }
    }
    return $false
}

function Release-StartupLock {
    if (-not (Test-Path $LockFile)) { return }
    try {
        $existing = Get-Content -Path $LockFile -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
        if ([int]$existing.Pid -eq $PID) {
            Remove-Item -Path $LockFile -Force -ErrorAction SilentlyContinue
        }
    } catch {
        # Never remove another active launcher's lock on read error
    }
}

function Test-ProjectDirectory {
    $packageJson = Join-Path $ProjectDir "package.json"
    $nextConfig = Join-Path $ProjectDir "next.config.mjs"

    if (-not (Test-Path $packageJson) -or -not (Test-Path $nextConfig)) {
        Write-LauncherLog "Invalid project directory: $ProjectDir (missing package.json or next.config.mjs)" "ERROR"
        return $false
    }
    return $true
}

function Test-TcpConnectionSafe {
    param (
        [string]$HostName,
        [int]$Port,
        [int]$TimeoutMs = 1500
    )
    try {
        $tcpClient = New-Object System.Net.Sockets.TcpClient
        $connect = $tcpClient.BeginConnect($HostName, $Port, $null, $null)
        $wait = $connect.AsyncWaitHandle.WaitOne($TimeoutMs, $false)
        if (-not $wait) {
            $tcpClient.Close()
            return $false
        }
        $tcpClient.EndConnect($connect)
        $tcpClient.Close()
        return $true
    } catch {
        return $false
    }
}

function Test-SupabaseAvailability {
    $res = @{
        ApiOk   = $false
        DbOk    = $false
        Message = ""
    }

    # 1. Test PostgreSQL port (55422) read-only TCP check
    $res.DbOk = Test-TcpConnectionSafe -HostName $PostgresHost -Port $PostgresPort -TimeoutMs 1500

    # 2. Test Supabase API Gateway (55421)
    try {
        $req = [System.Net.WebRequest]::Create($SupabaseApiUrl)
        $req.Timeout = 2000
        $req.Method = "GET"
        $resp = $req.GetResponse()
        if ($resp) {
            $res.ApiOk = $true
            $resp.Close()
        }
    } catch [System.Net.WebException] {
        if ($_.Exception.Response) {
            $res.ApiOk = $true
            $_.Exception.Response.Close()
        } else {
            $res.ApiOk = $false
        }
    } catch {
        $res.ApiOk = $false
    }

    if ($res.ApiOk -and $res.DbOk) {
        $res.Message = "Local Supabase API ($SupabaseApiUrl) and PostgreSQL ($PostgresPort) are online."
    } elseif ($res.ApiOk) {
        $res.Message = "Local Supabase API is responding, but PostgreSQL ($PostgresPort) is not responding."
    } else {
        $res.Message = "Local Supabase ($SupabaseApiUrl / $PostgresPort) is offline. Application will operate in offline-first IndexedDB mode."
    }
    return $res
}

function Get-PortListeningPids {
    param ([int]$Port = 3001)
    $pids = @()
    try {
        $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        if ($connections) {
            $pids = $connections | ForEach-Object { [int]$_.OwningProcess } | Where-Object { $_ -gt 0 } | Select-Object -Unique
        }
    } catch {
        $netstatOut = netstat -ano | findstr ":$Port" | findstr "LISTENING"
        foreach ($line in $netstatOut) {
            $parts = $line.Trim() -split "\s+"
            if ($parts.Length -ge 5) {
                $p = $parts[$parts.Length - 1]
                if ($p -match '^\d+$' -and [int]$p -gt 0) {
                    $pids += [int]$p
                }
            }
        }
    }
    return @($pids | Select-Object -Unique)
}

function Test-HtweHealthPayload {
    param ([string]$Body)
    if ([string]::IsNullOrWhiteSpace($Body)) { return $false }
    try {
        $json = $Body | ConvertFrom-Json -ErrorAction Stop
        $hasVersion = ($json.version -eq "1.0.0")
        $hasValidStatus = ($json.status -eq "healthy" -or $json.status -eq "degraded")
        $hasDbShape = ($null -ne $json.database -and $null -ne $json.database.PSObject.Properties["connected"])
        $hasSysShape = ($null -ne $json.system -and $null -ne $json.system.PSObject.Properties["nodeVersion"])
        $hasUptime = ($null -ne $json.PSObject.Properties["uptimeSeconds"])

        return ($hasVersion -and $hasValidStatus -and $hasDbShape -and $hasSysShape -and $hasUptime)
    } catch {
        return $false
    }
}

function Test-HtweAppHealth {
    param (
        [int]$Port = 3001,
        [int]$TimeoutMs = 2000
    )
    $healthUrl = "http://127.0.0.1:$Port/api/health"
    try {
        $req = [System.Net.HttpWebRequest]::Create($healthUrl)
        $req.Timeout = $TimeoutMs
        $req.Method = "GET"
        $req.UserAgent = "HtweHtweKioskLauncher/1.0"

        $resp = [System.Net.HttpWebResponse]$req.GetResponse()
        $statusCode = [int]$resp.StatusCode
        $stream = $resp.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $body = $reader.ReadToEnd()
        $reader.Close()
        $stream.Close()
        $resp.Close()

        if ($statusCode -eq 200) {
            return (Test-HtweHealthPayload -Body $body)
        }
        return $false
    } catch [System.Net.WebException] {
        # /api/health returns HTTP 503 with status="degraded" when Supabase is offline
        if ($_.Exception.Response) {
            try {
                $errResp = [System.Net.HttpWebResponse]$_.Exception.Response
                $errCode = [int]$errResp.StatusCode
                if ($errCode -eq 503) {
                    $stream = $errResp.GetResponseStream()
                    $reader = New-Object System.IO.StreamReader($stream)
                    $body = $reader.ReadToEnd()
                    $reader.Close()
                    $stream.Close()
                    $errResp.Close()
                    return (Test-HtweHealthPayload -Body $body)
                }
                $errResp.Close()
            } catch {
                return $false
            }
        }
        return $false
    } catch {
        return $false
    }
}

function Get-ProcessDetails {
    param ([int]$ProcessId)
    if ($ProcessId -le 0) { return $null }
    try {
        $proc = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
        if (-not $proc) { return $null }

        $wmi = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
        if (-not $wmi) { return $null }

        $creationUtc = $null
        if ($wmi.CreationDate) {
            $creationUtc = ([DateTime]$wmi.CreationDate).ToUniversalTime().ToString("o")
        }

        return @{
            ProcessId      = [int]$ProcessId
            ParentPid      = [int]$wmi.ParentProcessId
            ProcessName    = $proc.ProcessName
            ExecutablePath = $wmi.ExecutablePath
            CommandLine    = $wmi.CommandLine
            CreationDate   = $wmi.CreationDate
            CreationUtc    = $creationUtc
        }
    } catch {
        return $null
    }
}

function Test-CreationTimeMatch {
    param (
        [string]$ExpectedUtc,
        $ActualCreationDate,
        [int]$ToleranceSeconds = 3
    )
    if ([string]::IsNullOrWhiteSpace($ExpectedUtc) -or $null -eq $ActualCreationDate) {
        return $false
    }
    try {
        $expectedDt = [DateTimeOffset]::Parse($ExpectedUtc).UtcDateTime
        $actualDt = ([DateTime]$ActualCreationDate).ToUniversalTime()
        $diff = [Math]::Abs(($expectedDt - $actualDt).TotalSeconds)
        return ($diff -le $ToleranceSeconds)
    } catch {
        return $false
    }
}

function Test-StrictProcessOwnership {
    param (
        [int]$ProcessId,
        [string]$ExpectedStartTimeUtc = "",
        [string]$ExpectedExecutablePath = "",
        [string]$ExpectedCommandLine = "",
        [int]$ExpectedParentPid = 0,
        [int]$RequiredPort = 0
    )

    $details = Get-ProcessDetails -ProcessId $ProcessId
    if (-not $details) {
        return @{ Verified = $false; Reason = "Process $ProcessId does not exist or could not be queried." }
    }

    # 1. Correct executable: must be node.exe
    if ([string]::IsNullOrWhiteSpace($details.ExecutablePath) -or ($details.ExecutablePath -notmatch '(?i)\\node\.exe$')) {
        return @{ Verified = $false; Reason = "PID $ProcessId executable '$($details.ExecutablePath)' is not node.exe." }
    }
    if ($ExpectedExecutablePath -and ($details.ExecutablePath -ne $ExpectedExecutablePath)) {
        return @{ Verified = $false; Reason = "PID $ProcessId executable '$($details.ExecutablePath)' does not match expected '$ExpectedExecutablePath'." }
    }

    # 2. PID reuse protection via CreationTime
    if (-not (Test-CreationTimeMatch -ExpectedUtc $ExpectedStartTimeUtc -ActualCreationDate $details.CreationDate)) {
        return @{ Verified = $false; Reason = "PID $ProcessId creation time '$($details.CreationUtc)' does not match recorded '$ExpectedStartTimeUtc' (possible PID reuse)." }
    }

    # 3. Exact project-specific command line (never match generic 'node.exe' or 'next' alone)
    if ([string]::IsNullOrWhiteSpace($details.CommandLine)) {
        return @{ Verified = $false; Reason = "PID $ProcessId has an empty command line." }
    }
    if ($ExpectedCommandLine -and ($details.CommandLine -ne $ExpectedCommandLine)) {
        return @{ Verified = $false; Reason = "PID $ProcessId command line does not match recorded launcher command." }
    }

    $normProj = $ProjectDir.TrimEnd('\')
    $hasProjectRef = ($details.CommandLine.IndexOf($normProj, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
    $hasNextServerRef = ($details.CommandLine -match '(?i)(next\\dist\\bin\\next|next-server|start-server\.js)')
    $isParentVerified = ($ExpectedParentPid -gt 0 -and $details.ParentPid -eq $ExpectedParentPid)

    if (-not ($hasProjectRef -or ($isParentVerified -and $hasNextServerRef))) {
        return @{ Verified = $false; Reason = "PID $ProcessId command line lacks project-specific path '$normProj' and verified parent relationship." }
    }

    # 4. Expected parent-child relationship if specified
    if ($ExpectedParentPid -gt 0 -and $details.ParentPid -ne $ExpectedParentPid -and $ProcessId -ne $ExpectedParentPid) {
        return @{ Verified = $false; Reason = "PID $ProcessId ParentPid ($($details.ParentPid)) does not match expected ParentPid ($ExpectedParentPid)." }
    }

    # 5. Expected port ownership if specified
    if ($RequiredPort -gt 0) {
        $listeningPids = Get-PortListeningPids -Port $RequiredPort
        if (-not ($listeningPids -contains $ProcessId)) {
            return @{ Verified = $false; Reason = "PID $ProcessId is not listening on expected port $RequiredPort." }
        }
    }

    return @{
        Verified = $true
        Reason   = "All strict ownership checks passed."
        Details  = $details
    }
}

function Send-GracefulCtrlC {
    param (
        [int]$TargetPid,
        [int[]]$AllowedPids = @()
    )
    # Build allowlist of PIDs permitted on the target console (TargetPid + verified siblings/children)
    $allowSet = @($TargetPid) + @($AllowedPids | Where-Object { $_ -gt 0 })
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $TargetPid" -ErrorAction SilentlyContinue
    foreach ($c in $children) {
        if ([int]$c.ProcessId -gt 0 -and ($c.ExecutablePath -match '(?i)\\node\.exe$')) {
            $allowSet += [int]$c.ProcessId
        }
    }
    $allowCsv = ($allowSet | Select-Object -Unique) -join ","

    # Invoke in an isolated child PowerShell process so AttachConsole + CTRL_C_EVENT
    # does not terminate the launcher script itself.
    # Crucially, verify dedicated console isolation via GetConsoleProcessList BEFORE signaling.
    $code = @"
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class ConsoleCtrl {
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool AttachConsole(uint dwProcessId);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool SetConsoleCtrlHandler(IntPtr HandlerRoutine, bool Add);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool GenerateConsoleCtrlEvent(uint dwCtrlEvent, uint dwProcessGroupId);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern uint GetConsoleProcessList(uint[] lpdwProcessList, uint dwProcessCount);
}
'@
`$allowed = @(`$PID) + @("$allowCsv" -split ',' | Where-Object { `$_ -match '^\d+$' } | ForEach-Object { [int]`$_ })
[ConsoleCtrl]::FreeConsole() | Out-Null
if ([ConsoleCtrl]::AttachConsole($TargetPid)) {
    `$buf = New-Object uint[] 64
    `$count = [ConsoleCtrl]::GetConsoleProcessList(`$buf, 64)
    if (`$count -eq 0 -or `$count -gt 64) {
        [ConsoleCtrl]::FreeConsole() | Out-Null
        exit 2
    }
    for (`$i = 0; `$i -lt `$count; `$i++) {
        if (`$allowed -notcontains [int]`$buf[`$i]) {
            [ConsoleCtrl]::FreeConsole() | Out-Null
            exit 3
        }
    }
    [ConsoleCtrl]::SetConsoleCtrlHandler([IntPtr]::Zero, `$true) | Out-Null
    [ConsoleCtrl]::GenerateConsoleCtrlEvent(0, 0) | Out-Null
    Start-Sleep -Milliseconds 150
    [ConsoleCtrl]::FreeConsole() | Out-Null
    exit 0
}
exit 1
"@
    try {
        $bytes = [System.Text.Encoding]::Unicode.GetBytes($code)
        $encoded = [Convert]::ToBase64String($bytes)
        $proc = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile", "-WindowStyle", "Hidden", "-EncodedCommand", $encoded -Wait -PassThru
        if ($proc.ExitCode -eq 3) {
            Write-LauncherLog "[SAFETY ALERT] Target PID $TargetPid shares a console with an unrelated process. Refusing CTRL_C_EVENT." "WARN"
            return $false
        }
        return ($proc.ExitCode -eq 0)
    } catch {
        return $false
    }
}

function Stop-VerifiedProcessSafely {
    param (
        [int]$ProcessId,
        [string]$ExpectedStartTimeUtc,
        [string]$ExpectedExecutablePath,
        [string]$ExpectedCommandLine,
        [int]$ExpectedParentPid = 0,
        [int]$RequiredPort = 0,
        [int[]]$AllowedConsolePids = @()
    )

    $check = Test-StrictProcessOwnership `
        -ProcessId $ProcessId `
        -ExpectedStartTimeUtc $ExpectedStartTimeUtc `
        -ExpectedExecutablePath $ExpectedExecutablePath `
        -ExpectedCommandLine $ExpectedCommandLine `
        -ExpectedParentPid $ExpectedParentPid `
        -RequiredPort $RequiredPort

    if (-not $check.Verified) {
        Write-LauncherLog "[SAFETY ALERT] Ownership verification failed for PID ${ProcessId}: $($check.Reason)" "ERROR"
        return $false
    }

    Write-LauncherLog "Requesting graceful shutdown (verified dedicated console SIGINT) for PID $ProcessId..."
    $ctrlSent = Send-GracefulCtrlC -TargetPid $ProcessId -AllowedPids $AllowedConsolePids
    if ($ctrlSent) {
        Write-LauncherLog "Dedicated console verified via GetConsoleProcessList; CTRL_C_EVENT delivered to PID $ProcessId."
    } else {
        Write-LauncherLog "Dedicated console CTRL_C_EVENT not sent (shared console or no console attached); proceeding to bounded wait + re-verification." "WARN"
    }

    # Wait for bounded termination
    $elapsed = 0
    $stepMs = 200
    while ($elapsed -lt $ShutdownTimeoutMs) {
        $p = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
        if (-not $p) {
            Write-LauncherLog "[OK] Process $ProcessId exited gracefully in ${elapsed}ms." "SUCCESS"
            return $true
        }
        Start-Sleep -Milliseconds $stepMs
        $elapsed += $stepMs
    }

    # Recheck process identity before any fallback termination
    Write-LauncherLog "Graceful shutdown timed out after ${ShutdownTimeoutMs}ms for PID $ProcessId. Re-verifying identity before fallback..." "WARN"
    $recheck = Test-StrictProcessOwnership `
        -ProcessId $ProcessId `
        -ExpectedStartTimeUtc $ExpectedStartTimeUtc `
        -ExpectedExecutablePath $ExpectedExecutablePath `
        -ExpectedCommandLine $ExpectedCommandLine `
        -ExpectedParentPid $ExpectedParentPid `
        -RequiredPort $RequiredPort

    if (-not $recheck.Verified) {
        Write-LauncherLog "[SAFETY ALERT] Re-verification failed before fallback for PID ${ProcessId}: $($recheck.Reason). Aborting termination." "ERROR"
        return $false
    }

    Stop-Process -Id $ProcessId -Force -ErrorAction Stop
    Write-LauncherLog "[OK] Verified process $ProcessId terminated after graceful timeout." "SUCCESS"
    return $true
}

# =====================================================================
# ACTION: START
# =====================================================================
function Start-KioskAction {
    Write-LauncherLog "==================== LAUNCHER START INITIATED ===================="
    Write-LauncherLog "Project Directory: $ProjectDir"
    Write-LauncherLog "Target Port: $AppPort"

    if (-not (Test-ProjectDirectory)) {
        Write-LauncherLog "Fatal: Project directory validation failed. Aborting." "ERROR"
        return 1
    }

    # Acquire atomic startup lock before port check / server spawn
    if (-not (Acquire-StartupLock)) {
        Write-Host "`n[သတိပေးချက်] Launcher တစ်ခု စတင်နေဆဲဖြစ်ပါသည်။ ခဏစောင့်ပြီးမှ ထပ်မံကြိုးစားပါ။" -ForegroundColor Yellow
        return 1
    }

    try {
        Write-LauncherLog "Checking backend prerequisites (Supabase & PostgreSQL)..."
        $supaCheck = Test-SupabaseAvailability
        if ($supaCheck.ApiOk -and $supaCheck.DbOk) {
            Write-LauncherLog "[OK] $($supaCheck.Message)" "SUCCESS"
        } else {
            Write-LauncherLog "[WARN] $($supaCheck.Message)" "WARN"
        }

        $listeningPids = Get-PortListeningPids -Port $AppPort
        $serverAlreadyRunning = $false

        if ($listeningPids.Count -gt 0) {
            Write-LauncherLog "Port $AppPort is currently in use by PID(s): $($listeningPids -join ', '). Testing application identity..."
            if (Test-HtweAppHealth -Port $AppPort) {
                Write-LauncherLog "[OK] Port $AppPort is already serving the verified Htwe Htwe Jewelry Rental application." "SUCCESS"
                $serverAlreadyRunning = $true
            } else {
                Write-LauncherLog "[ERROR] Port $AppPort is occupied by an UNRELATED application or service. Aborting to avoid conflicts." "ERROR"
                Write-Host "`n[အမှား] Port $AppPort တွင် အခြားဆော့ဖ်ဝဲလ်တစ်ခု လည်ပတ်နေပါသည်။ ပဋိပက္ခမဖြစ်စေရန် ရပ်တန့်လိုက်ပါသည်။" -ForegroundColor Red
                return 1
            }
        }

        if (-not $serverAlreadyRunning) {
            $nodeCmd = Get-Command "node.exe" -ErrorAction SilentlyContinue
            if (-not $nodeCmd) {
                Write-LauncherLog "Fatal: node.exe not found in PATH." "ERROR"
                return 1
            }
            $nodeExe = $nodeCmd.Source
            $nextBin = Join-Path $ProjectDir "node_modules\next\dist\bin\next"
            if (-not (Test-Path $nextBin)) {
                Write-LauncherLog "Fatal: Next.js binary not found at $nextBin. Run npm install first." "ERROR"
                return 1
            }

            Write-LauncherLog "Starting Next.js production server directly via node.exe on port $AppPort..."
            $startInfo = New-Object System.Diagnostics.ProcessStartInfo
            $startInfo.FileName = $nodeExe
            $startInfo.Arguments = "`"$nextBin`" start -p $AppPort"
            $startInfo.WorkingDirectory = $ProjectDir
            $startInfo.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Minimized
            $startInfo.UseShellExecute = $true

            $serverProc = [System.Diagnostics.Process]::Start($startInfo)
            if (-not $serverProc) {
                Write-LauncherLog "Failed to spawn Next.js server process." "ERROR"
                return 1
            }

            $launcherPid = $serverProc.Id
            $launcherDetails = Get-ProcessDetails -ProcessId $launcherPid

            # Record startup state atomically BEFORE health polling so concurrent Stop cannot orphan it
            $startingState = @{
                Status                 = "starting"
                LauncherPid            = $launcherPid
                LauncherStartTime      = if ($launcherDetails) { $launcherDetails.CreationUtc } else { (Get-Date).ToUniversalTime().ToString("o") }
                LauncherExecutablePath = if ($launcherDetails) { $launcherDetails.ExecutablePath } else { $nodeExe }
                LauncherCommandLine    = if ($launcherDetails) { $launcherDetails.CommandLine } else { "`"$nodeExe`" `"$nextBin`" start -p $AppPort" }
                NodePid                = $launcherPid
                NodeStartTime          = if ($launcherDetails) { $launcherDetails.CreationUtc } else { (Get-Date).ToUniversalTime().ToString("o") }
                NodeExecutablePath     = if ($launcherDetails) { $launcherDetails.ExecutablePath } else { $nodeExe }
                NodeCommandLine        = if ($launcherDetails) { $launcherDetails.CommandLine } else { "`"$nodeExe`" `"$nextBin`" start -p $AppPort" }
                ParentPid              = if ($launcherDetails) { $launcherDetails.ParentPid } else { $PID }
                ProjectDir             = $ProjectDir
                Port                   = $AppPort
            }
            Write-AtomicJsonFile -Path $PidFile -Data $startingState
            Write-LauncherLog "Recorded initial 'starting' PID state atomically (LauncherPid=$launcherPid)."

            Write-LauncherLog "Waiting for Next.js HTTP health verification (up to ${StartupTimeoutSec}s)..."
            $attempt = 1
            $isHealthy = $false
            while ($attempt -le $StartupTimeoutSec) {
                Write-Host -NoNewline "."
                if (Test-HtweAppHealth -Port $AppPort -TimeoutMs 1500) {
                    $isHealthy = $true
                    break
                }
                if ($serverProc.HasExited) {
                    Write-Host ""
                    Write-LauncherLog "Next.js process exited prematurely with code $($serverProc.ExitCode)." "ERROR"
                    if (Test-Path $PidFile) { Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue }
                    return 1
                }
                Start-Sleep -Seconds 1
                $attempt++
            }
            Write-Host ""

            if (-not $isHealthy) {
                Write-LauncherLog "Startup timed out! Health check failed on http://127.0.0.1:$AppPort/api/health after ${StartupTimeoutSec} seconds." "ERROR"
                Write-Host "`n[အမှား] ဆာဗာ စတင်လည်ပတ်ရန် သတ်မှတ်ချိန် ကျော်လွန်သွားပါသည်။ launcher.log ကို စစ်ဆေးပါ။" -ForegroundColor Red
                if ($launcherDetails) {
                    Stop-VerifiedProcessSafely `
                        -ProcessId $launcherPid `
                        -ExpectedStartTimeUtc $launcherDetails.CreationUtc `
                        -ExpectedExecutablePath $launcherDetails.ExecutablePath `
                        -ExpectedCommandLine $launcherDetails.CommandLine | Out-Null
                }
                if (Test-Path $PidFile) { Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue }
                return 1
            }

            # Identify the actual Node.js process listening on $AppPort
            $portPids = Get-PortListeningPids -Port $AppPort
            $nodePid = $launcherPid
            foreach ($pp in $portPids) {
                $pd = Get-ProcessDetails -ProcessId $pp
                if ($pd -and ($pp -eq $launcherPid -or $pd.ParentPid -eq $launcherPid)) {
                    $nodePid = $pp
                    break
                }
            }
            $nodeDetails = Get-ProcessDetails -ProcessId $nodePid

            $runningState = @{
                Status                 = "running"
                LauncherPid            = $launcherPid
                LauncherStartTime      = if ($launcherDetails) { $launcherDetails.CreationUtc } else { (Get-Date).ToUniversalTime().ToString("o") }
                LauncherExecutablePath = if ($launcherDetails) { $launcherDetails.ExecutablePath } else { $nodeExe }
                LauncherCommandLine    = if ($launcherDetails) { $launcherDetails.CommandLine } else { "`"$nodeExe`" `"$nextBin`" start -p $AppPort" }
                NodePid                = $nodePid
                NodeStartTime          = if ($nodeDetails) { $nodeDetails.CreationUtc } else { (Get-Date).ToUniversalTime().ToString("o") }
                NodeExecutablePath     = if ($nodeDetails) { $nodeDetails.ExecutablePath } else { $nodeExe }
                NodeCommandLine        = if ($nodeDetails) { $nodeDetails.CommandLine } else { "" }
                ParentPid              = if ($nodeDetails) { $nodeDetails.ParentPid } else { $launcherPid }
                ProjectDir             = $ProjectDir
                Port                   = $AppPort
            }
            Write-AtomicJsonFile -Path $PidFile -Data $runningState
            Write-LauncherLog "[OK] Next.js healthy. Status=running, LauncherPid=$launcherPid, NodePid=$nodePid saved atomically to $PidFile." "SUCCESS"
        }

        if (-not $SkipBrowser) {
            Write-LauncherLog "Launching user interface in Google Chrome App Mode..."
            $chromePaths = @(
                "C:\Program Files\Google\Chrome\Application\chrome.exe",
                "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                (Join-Path $env:LOCALAPPDATA "Google\Chrome\Application\chrome.exe")
            )

            $chromeExe = $null
            foreach ($p in $chromePaths) {
                if (Test-Path $p) {
                    $chromeExe = $p
                    break
                }
            }

            if ($chromeExe) {
                Write-LauncherLog "Launching Chrome: $chromeExe --app=http://localhost:$AppPort"
                Start-Process -FilePath $chromeExe -ArgumentList "--app=http://localhost:$AppPort", "--start-maximized"
            } else {
                Write-LauncherLog "Google Chrome not found in standard paths. Launching system default browser." "WARN"
                Start-Process "http://localhost:$AppPort"
            }
        }

        Write-LauncherLog "[SUCCESS] Htwe Htwe Jewelry Rental POS is fully operational." "SUCCESS"
        return 0
    }
    finally {
        Release-StartupLock
    }
}

# =====================================================================
# ACTION: STOP
# =====================================================================
function Stop-KioskAction {
    Write-LauncherLog "==================== LAUNCHER STOP INITIATED ===================="
    Write-LauncherLog "Project Directory: $ProjectDir"
    Write-LauncherLog "Target Port: $AppPort"

    $listeningPids = Get-PortListeningPids -Port $AppPort

    # 1. Missing PID file handling
    if (-not (Test-Path $PidFile)) {
        if ($listeningPids.Count -eq 0) {
            Write-LauncherLog "PID file not found and port $AppPort is free. System is already stopped." "SUCCESS"
            return 0
        }
        Write-LauncherLog "[SAFETY ALERT] PID file missing ($PidFile), but port $AppPort is occupied by PID(s): $($listeningPids -join ', '). Ownership cannot be proven. Refusing to stop." "ERROR"
        Write-Host "`n[လုံခြုံရေးတားမြစ်ချက်] PID ဖိုင်မရှိသောကြောင့် Port $AppPort ပေါ်ရှိ process အား ဤအပလီကေးရှင်းပိုင်ဖြစ်ကြောင်း သက်သေမပြနိုင်ပါ။ ရပ်တန့်ခြင်းမပြုပါ။" -ForegroundColor Red
        return 1
    }

    # 2. Invalid JSON handling
    $pidData = $null
    try {
        $raw = Get-Content -Path $PidFile -Raw -ErrorAction Stop
        $pidData = $raw | ConvertFrom-Json -ErrorAction Stop
        if ($null -eq $pidData.LauncherPid -or $null -eq $pidData.NodePid) {
            throw "Missing required LauncherPid or NodePid fields."
        }
    } catch {
        Write-LauncherLog "[SAFETY ALERT] Invalid PID file JSON ($PidFile): $($_.Exception.Message)" "ERROR"
        if ($listeningPids.Count -eq 0) {
            Write-LauncherLog "Port $AppPort is free. Removing corrupt PID file safely." "WARN"
            Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
            return 0
        }
        Write-LauncherLog "[SAFETY ALERT] Port $AppPort is occupied by PID(s) $($listeningPids -join ', ') and PID file is corrupt. Refusing to stop." "ERROR"
        return 1
    }

    # Verify PID file belongs to this ProjectDir & Port
    if ($pidData.ProjectDir -and ($pidData.ProjectDir.TrimEnd('\') -ne $ProjectDir.TrimEnd('\'))) {
        Write-LauncherLog "[SAFETY ALERT] PID file ProjectDir '$($pidData.ProjectDir)' does not match '$ProjectDir'. Refusing to stop." "ERROR"
        return 1
    }
    if ($pidData.Port -and ([int]$pidData.Port -ne $AppPort)) {
        Write-LauncherLog "[SAFETY ALERT] PID file Port '$($pidData.Port)' does not match '$AppPort'. Refusing to stop." "ERROR"
        return 1
    }

    $nodePid = [int]$pidData.NodePid
    $launcherPid = [int]$pidData.LauncherPid
    if ($pidData.Status -eq "starting") {
        Write-LauncherLog "PID state indicates server is currently in 'starting' phase (LauncherPid=$launcherPid). Proceeding with verified shutdown." "WARN"
    }

    # Check if any unrelated process is occupying the target port
    foreach ($pPort in $listeningPids) {
        if ($pPort -ne $nodePid -and $pPort -ne $launcherPid) {
            Write-LauncherLog "[SAFETY ALERT] Port $AppPort is occupied by PID $pPort, which is NOT the recorded launcher process (NodePid=$nodePid, LauncherPid=$launcherPid). Refusing to stop." "ERROR"
            Write-Host "`n[လုံခြုံရေးတားမြစ်ချက်] Port $AppPort ပေါ်ရှိ process (PID: $pPort) သည် မှတ်တမ်းတင်ထားသော process မဟုတ်ပါ။ ရပ်တန့်ခြင်းမပြုပါ။" -ForegroundColor Red
            return 1
        }
    }

    $nodeAlive = $null -ne (Get-Process -Id $nodePid -ErrorAction SilentlyContinue)
    $launcherAlive = $null -ne (Get-Process -Id $launcherPid -ErrorAction SilentlyContinue)

    if (-not $nodeAlive -and -not $launcherAlive) {
        if ($listeningPids.Count -eq 0) {
            Write-LauncherLog "Recorded PIDs ($launcherPid, $nodePid) are no longer running and port $AppPort is free (stale PID file). Cleaning up." "WARN"
            Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
            return 0
        }
        Write-LauncherLog "[SAFETY ALERT] Recorded PIDs are dead, but port $AppPort is still occupied. Refusing to stop." "ERROR"
        return 1
    }

    $allStopped = $true

    # Stop child/server Node process first if alive
    if ($nodeAlive) {
        $portToCheck = if ($listeningPids -contains $nodePid) { $AppPort } else { 0 }
        $ok = Stop-VerifiedProcessSafely `
            -ProcessId $nodePid `
            -ExpectedStartTimeUtc $pidData.NodeStartTime `
            -ExpectedExecutablePath $pidData.NodeExecutablePath `
            -ExpectedCommandLine $pidData.NodeCommandLine `
            -ExpectedParentPid $pidData.ParentPid `
            -RequiredPort $portToCheck `
            -AllowedConsolePids @($launcherPid, $nodePid)
        if (-not $ok) { $allStopped = $false }
    } elseif ($launcherAlive) {
        Write-LauncherLog "Child NodePid $nodePid already exited; checking parent LauncherPid $launcherPid." "WARN"
    }

    # Stop parent Launcher process if different and still alive
    if ($allStopped -and $launcherPid -ne $nodePid) {
        $launcherStillAlive = $null -ne (Get-Process -Id $launcherPid -ErrorAction SilentlyContinue)
        if ($launcherStillAlive) {
            $okParent = Stop-VerifiedProcessSafely `
                -ProcessId $launcherPid `
                -ExpectedStartTimeUtc $pidData.LauncherStartTime `
                -ExpectedExecutablePath $pidData.LauncherExecutablePath `
                -ExpectedCommandLine $pidData.LauncherCommandLine
            if (-not $okParent) { $allStopped = $false }
        }
    }

    # Check for any remaining verified child processes of LauncherPid or NodePid
    if ($allStopped) {
        $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $launcherPid OR ParentProcessId = $nodePid" -ErrorAction SilentlyContinue
        foreach ($child in $children) {
            $cPid = [int]$child.ProcessId
            if ($cPid -gt 0 -and ($child.ExecutablePath -match '(?i)\\node\.exe$')) {
                $cDetails = Get-ProcessDetails -ProcessId $cPid
                if ($cDetails) {
                    $cOk = Stop-VerifiedProcessSafely `
                        -ProcessId $cPid `
                        -ExpectedStartTimeUtc $cDetails.CreationUtc `
                        -ExpectedExecutablePath $cDetails.ExecutablePath `
                        -ExpectedCommandLine $cDetails.CommandLine `
                        -ExpectedParentPid $cDetails.ParentPid
                    if (-not $cOk) { $allStopped = $false }
                }
            }
        }
    }

    if (-not $allStopped) {
        Write-LauncherLog "[ERROR] Could not safely verify and stop all launcher processes. PID file preserved." "ERROR"
        return 1
    }

    if (Test-Path $PidFile) {
        Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
    }

    Write-LauncherLog "[SUCCESS] Htwe Htwe Jewelry Rental POS server has been stopped safely." "SUCCESS"
    return 0
}

# =====================================================================
# ACTION: HEALTH
# =====================================================================
function Health-KioskAction {
    $isHealthy = Test-HtweAppHealth -Port $AppPort
    $supa = Test-SupabaseAvailability
    @{
        AppPort     = $AppPort
        AppHealthy  = $isHealthy
        SupabaseApi = $supa.ApiOk
        PostgresDb  = $supa.DbOk
        Message     = $supa.Message
    } | ConvertTo-Json
    return 0
}

# =====================================================================
# MAIN ENTRY POINT
# =====================================================================
switch ($Action) {
    "start"  { $code = Start-KioskAction; exit $code }
    "stop"   { $code = Stop-KioskAction; exit $code }
    "health" { $code = Health-KioskAction; exit $code }
    "verify" {
        $projOk = Test-ProjectDirectory
        $supa = Test-SupabaseAvailability
        $pids = Get-PortListeningPids -Port $AppPort
        $healthy = Test-HtweAppHealth -Port $AppPort
        Write-Host "Project Directory OK: $projOk"
        Write-Host "Supabase Status: $($supa.Message)"
        Write-Host "Listening PIDs on $AppPort : $($pids -join ', ')"
        Write-Host "Htwe App Health: $healthy"
        exit 0
    }
}
