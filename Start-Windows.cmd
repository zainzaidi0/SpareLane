@echo off
setlocal
title SpareLane - Download Test
pushd "%~dp0" || exit /b 1
if not exist "windows\run.js" goto missing
where.exe node.exe >nul 2>&1
if errorlevel 1 goto node
echo.
echo    SPARELANE   /   Windows download test
echo    ======================================
echo.
echo    1   Local test - no internet data
echo    2   Internet test - Cloudflare, up to 195 MB plus overhead
echo    3   Light local test - 45 Mbps, no internet data
echo    4   Smaller internet test - 60 Mbps, up to 80 MB plus overhead
echo    Q   Quit
echo.
echo    Only test streams are affected. No administrator access needed.
echo.
choice /C 1234Q /N /M "Choose 1, 2, 3, 4 or Q: "
if errorlevel 5 goto done
if errorlevel 4 goto small
if errorlevel 3 goto light
if errorlevel 2 goto internet
if errorlevel 1 goto local
goto done
:small
set "profile=--internet-small"
goto confirm
:internet
set "profile=--internet"
:confirm
echo This sends three HTTPS download requests to speed.cloudflare.com.
echo The server sees your public IP. Files are discarded after reading.
choice /C YN /N /M "Start internet test? [Y/N] "
if errorlevel 2 goto done
if not errorlevel 1 goto done
node.exe "windows\run.js" %profile%
goto finish
:light
node.exe "windows\run.js" --light
goto finish
:local
node.exe "windows\run.js" --local
goto finish
:missing
echo Extract the whole ZIP first, then open Start-Windows.cmd again.
goto finish
:node
echo Node.js not found. Install Node.js 22 or 24 and reopen this file.
:finish
echo.
pause
:done
popd
endlocal
