@echo off
rem Double-click to unregister the autostart task. Keep this file ASCII only (cmd reads it in the system code page).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\autostart.ps1" -Remove
echo.
pause
