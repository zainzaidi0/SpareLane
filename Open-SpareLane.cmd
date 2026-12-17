@echo off
setlocal
title SpareLane 0.5.0 - Local dashboard
pushd "%~dp0" || exit /b 1
if not exist "desktop\server.js" (
 echo Extract the entire ZIP before starting.
 pause
 exit /b 1
)
where.exe node.exe >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22 or 24 and reopen this file.
 pause
 exit /b 1
)
node.exe "desktop\server.js"
if errorlevel 1 pause
popd
endlocal
