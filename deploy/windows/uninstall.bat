@echo off
rem Double-click to run uninstall.ps1 (allowed even when PowerShell scripts are blocked)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
