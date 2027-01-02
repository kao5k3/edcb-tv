@echo off
rem Double-click before overwriting this folder. Keep this file ASCII only (cmd reads it in the system code page).
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop.ps1"
if errorlevel 1 (echo FAILED) else (echo Stopped. You can copy the folder now.)
echo.
pause
