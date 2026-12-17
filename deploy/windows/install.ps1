# ------------------------------------------------------------------
#  Middle Mart POS - set up this Windows PC so the POS starts by itself.
#  Double-click install.bat. Run it again after updating the code.
# ------------------------------------------------------------------
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$TaskName = 'Middle Mart POS'
$Port = 8000
$Url = "http://localhost:$Port"
$Logs = Join-Path $env:LOCALAPPDATA 'MiddleMartPOS'

function Fail($msg) {
    Write-Host ''
    Write-Host "!! $msg" -ForegroundColor Red
    Write-Host ''
    Read-Host 'Press Enter to close'
    exit 1
}

function Test-Port($port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $port); return $true } catch { return $false } finally { $client.Close() }
}

# Run a program and stop if it fails
function Run($exe, [string[]]$arguments, $where) {
    Push-Location $where
    try {
        & $exe @arguments
        if ($LASTEXITCODE -ne 0) { Fail "This step failed: $exe $($arguments -join ' ')" }
    } finally { Pop-Location }
}

try {
    Write-Host '== 1/7 Checking the database'
    if (-not (Test-Port 5432)) {
        $svc = Get-Service -Name 'postgresql*' -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($svc) {
            try { Start-Service $svc.Name; Start-Sleep -Seconds 3 } catch { }
        }
        if (-not (Test-Port 5432)) { Fail 'PostgreSQL is not running. Install PostgreSQL 17 first (see README.md).' }
    }
    if (-not (Test-Path (Join-Path $Backend '.env'))) {
        Fail 'backend\.env is missing. Copy backend\.env.example to backend\.env and fill it in (see README.md).'
    }

    Write-Host '== 2/7 Installing backend packages'
    $Python = Join-Path $Backend 'venv\Scripts\python.exe'
    if (-not (Test-Path $Python)) {
        if (Get-Command py -ErrorAction SilentlyContinue) { Run 'py' @('-3', '-m', 'venv', 'venv') $Backend }
        elseif (Get-Command python -ErrorAction SilentlyContinue) { Run 'python' @('-m', 'venv', 'venv') $Backend }
        else { Fail 'Python is not installed. Install it from python.org (tick "Add python.exe to PATH").' }
    }
    Run $Python @('-m', 'pip', 'install', '-q', '-r', 'requirements.txt') $Backend

    Write-Host '== 3/7 Updating the database tables'
    Run $Python @('-m', 'alembic', 'upgrade', 'head') $Backend

    Write-Host '== 4/7 Building the app'
    if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { Fail 'Node.js is not installed (needed to build the app). Install the LTS version from nodejs.org.' }
    Run 'npm.cmd' @('ci', '--silent') $Frontend
    Run 'npm.cmd' @('run', 'build', '--silent') $Frontend

    Write-Host '== 5/7 Making the POS start automatically'
    New-Item -ItemType Directory -Force -Path $Logs | Out-Null
    $StartScript = Join-Path $PSScriptRoot 'start.ps1'
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$StartScript`"" `
        -WorkingDirectory $Backend
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
    & (Join-Path $PSScriptRoot 'stop.ps1')
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
        -Description 'Starts the Middle Mart POS server when you log in.' | Out-Null

    Write-Host '== 6/7 Letting phones on the shop Wi-Fi reach the POS'
    $rule = Get-NetFirewallRule -DisplayName $TaskName -ErrorAction SilentlyContinue
    if (-not $rule) {
        $cmd = "New-NetFirewallRule -DisplayName '$TaskName' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Any | Out-Null"
        try {
            # Needs administrator rights: Windows asks for permission
            Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden `
                -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command $cmd"
        } catch {
            Write-Host "   Skipped (no permission). Phones may not reach the POS until port $Port is allowed in Windows Firewall." -ForegroundColor Yellow
        }
    }

    Write-Host '== 7/7 Adding shortcuts to the Desktop'
    $Desktop = [Environment]::GetFolderPath('Desktop')
    Set-Content -Path (Join-Path $Desktop 'Middle Mart POS.url') -Value "[InternetShortcut]`r`nURL=$Url`r`n"
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut((Join-Path $Desktop 'Restart POS.lnk'))
    $lnk.TargetPath = Join-Path $PSScriptRoot 'restart.bat'
    $lnk.WorkingDirectory = $PSScriptRoot
    $lnk.Save()

    Start-ScheduledTask -TaskName $TaskName
    Write-Host -NoNewline 'Starting'
    for ($i = 0; $i -lt 60; $i++) {
        try {
            Invoke-WebRequest -UseBasicParsing -Uri "$Url/docs" -TimeoutSec 2 | Out-Null
            Write-Host ''
            Write-Host ''
            Write-Host 'Done! The POS now starts by itself when you log in to this PC.' -ForegroundColor Green
            Write-Host 'Staff: double-click "Middle Mart POS" on the Desktop.'
            $ip = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
                Select-Object -First 1 | ForEach-Object { ($_.IPv4Address | Select-Object -First 1).IPAddress }
            if ($ip) { Write-Host "Phones on the shop Wi-Fi: http://${ip}:$Port" }
            Start-Process $Url
            Read-Host 'Press Enter to close'
            exit 0
        } catch {
            Write-Host -NoNewline '.'
            Start-Sleep -Seconds 1
        }
    }
    Fail "The POS did not start. Look at the log: $Logs\pos.log"
} catch {
    Fail "Setup stopped because of an error: $($_.Exception.Message)"
}
