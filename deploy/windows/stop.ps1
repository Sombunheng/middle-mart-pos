# Stops the POS server and the loop that keeps it running.
$TaskName = 'Middle Mart POS'
$Backend = (Resolve-Path (Join-Path $PSScriptRoot '..\..\backend')).Path
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
# The task's PowerShell loop and the Python server it started
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    ($_.Name -like 'powershell*' -and $_.CommandLine -like '*deploy\windows\start.ps1*') -or
    ($_.Name -like 'python*' -and $_.CommandLine -like '*uvicorn*' -and $_.ExecutablePath -like "$Backend*")
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
