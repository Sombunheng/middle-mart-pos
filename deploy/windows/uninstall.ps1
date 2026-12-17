# Stop the POS from starting automatically. Data and backups are not touched.
$TaskName = 'Middle Mart POS'
& (Join-Path $PSScriptRoot 'stop.ps1')
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
$Desktop = [Environment]::GetFolderPath('Desktop')
Remove-Item -ErrorAction SilentlyContinue (Join-Path $Desktop 'Middle Mart POS.url'), (Join-Path $Desktop 'Restart POS.lnk')
if (Get-NetFirewallRule -DisplayName $TaskName -ErrorAction SilentlyContinue) {
    try {
        Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden `
            -ArgumentList "-NoProfile -Command Remove-NetFirewallRule -DisplayName '$TaskName'"
    } catch { }
}
Write-Host 'The POS no longer starts automatically. Your data and backups are untouched.'
Read-Host 'Press Enter to close'
