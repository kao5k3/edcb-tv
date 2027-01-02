@echo off
rem Double-click to uninstall. Keep this file ASCII only (cmd reads it in the system code page).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\uninstall.ps1"
echo.
pause
