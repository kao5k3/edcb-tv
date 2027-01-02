@echo off
rem Test and build both TVWeb and TVLauncher. Nothing is installed or copied to other PCs.
rem Keep this file ASCII only (cmd reads it in the system code page).
setlocal

pushd "%~dp0TVWeb"
if not exist public\config.json (
    echo TVWeb\public\config.json not found. Copy config.sample.json and edit it.
    goto failed
)
if not exist node_modules (
    call npm install
    if errorlevel 1 goto failed
)
call npm test
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
popd

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0TVLauncher\scripts\test.ps1"
if errorlevel 1 goto failed_root
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0TVLauncher\scripts\build.ps1"
if errorlevel 1 goto failed_root

echo.
echo OK: dist\TV and TVLauncher\TVLauncher.exe
set result=0
goto end

:failed
popd
:failed_root
echo.
echo BUILD FAILED
set result=1

:end
rem "build.bat nopause" skips the pause
if /i not "%~1"=="nopause" pause
exit /b %result%
