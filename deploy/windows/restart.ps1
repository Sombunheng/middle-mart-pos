# Restart the POS (Desktop shortcut "Restart POS").
$TaskName = 'Middle Mart POS'
$Url = 'http://localhost:8000'
Write-Host 'Restarting the POS...'
if (-not (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) {
    Write-Host 'The POS is not set up on this PC yet. Run deploy\windows\install.bat first.' -ForegroundColor Red
    Read-Host 'Press Enter to close'; exit 1
}
& (Join-Path $PSScriptRoot 'stop.ps1')
Start-ScheduledTask -TaskName $TaskName
for ($i = 0; $i -lt 40; $i++) {
    try {
        Invoke-WebRequest -UseBasicParsing -Uri "$Url/docs" -TimeoutSec 2 | Out-Null
        Write-Host 'The POS is running again.' -ForegroundColor Green
        Start-Process $Url
        Start-Sleep -Seconds 2
        exit 0
    } catch { Start-Sleep -Seconds 1 }
}
Write-Host "The POS did not come back. Log: $env:LOCALAPPDATA\MiddleMartPOS\pos.log" -ForegroundColor Red
Read-Host 'Press Enter to close'
