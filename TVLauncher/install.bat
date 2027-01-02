@echo off
rem Double-click to install. Keep this file ASCII only (cmd reads it in the system code page).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install.ps1"
echo.
pause
