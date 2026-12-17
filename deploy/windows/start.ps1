# Runs the POS server (started by the "Middle Mart POS" scheduled task at log in).
# If the server stops, it is started again after 10 seconds.
$Backend = (Resolve-Path (Join-Path $PSScriptRoot '..\..\backend')).Path
$Logs = Join-Path $env:LOCALAPPDATA 'MiddleMartPOS'
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
$Log = Join-Path $Logs 'pos.log'
$Python = Join-Path $Backend 'venv\Scripts\python.exe'
Set-Location $Backend

while ($true) {
    Add-Content -Path $Log -Value "`r`n==== $(Get-Date -Format s) starting the POS ===="
    & $Python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 *>> $Log
    Add-Content -Path $Log -Value "==== $(Get-Date -Format s) the POS stopped (exit $LASTEXITCODE), restarting in 10 s ===="
    Start-Sleep -Seconds 10
}
