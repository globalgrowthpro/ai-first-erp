@echo off
TITLE Wazeer El-Helw - POS Terminal
COLOR 0A

SET "SCRIPT_DIR=%~dp0"
IF "%SCRIPT_DIR:~-1%"=="\" SET "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"
CD /D "%SCRIPT_DIR%"

ECHO ==============================================================================
ECHO   [Wazeer El-Helw Confectionery - POS Terminal]
ECHO   Launching Cashier Terminal in Kiosk Mode with Silent Printing...
ECHO ==============================================================================
ECHO.

SET "POS_DATA_DIR=C:\Hafez_POS_Profile"
SET "CACHE_BUST=%RANDOM%%RANDOM%"
SET "TARGET_URL=http://localhost:8099/index.html?v=%CACHE_BUST%"

REM Ensure dedicated POS profile exists to safeguard cashier IndexedDB
IF NOT EXIST "%POS_DATA_DIR%" MKDIR "%POS_DATA_DIR%" >nul 2>&1

REM 1. Stop any stale server.ps1 process on port 8099 so we always serve the latest files from %SCRIPT_DIR%
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*server.ps1*' -and $_.CommandLine -like '*8099*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

REM 2. Start local high-speed offline HTTP server on port 8099 from %SCRIPT_DIR%
REM    (On startup, server.ps1 auto-merges any legacy single-invoice CSVs into daily per-cashier files)
ECHO [STATUS] Starting local offline web server on port 8099 (merging legacy invoices if any)...
START /MIN "WazeerPOSServer" powershell -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%\server.ps1" -Port 8099 -RootDirectory "%SCRIPT_DIR%"
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 48;$i++){ Start-Sleep -Milliseconds 250; try{ if((Invoke-WebRequest -Uri 'http://127.0.0.1:8099/api/list-local-invoices' -UseBasicParsing -TimeoutSec 1).StatusCode -eq 200){ $ok=$true; break } }catch{} }; if(-not $ok){ exit 1 }" >nul 2>&1

powershell -NoProfile -Command "try { if ((Invoke-WebRequest -Uri 'http://localhost:8099/index.html' -UseBasicParsing -TimeoutSec 1).StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
IF %ERRORLEVEL% EQU 0 (
    ECHO [STATUS] Connected to Local POS Web Server: http://localhost:8099
    SET "TARGET_URL=http://localhost:8099/index.html?v=%CACHE_BUST%"
    GOTO LAUNCH_BROWSER
)

powershell -NoProfile -Command "try { if ((Invoke-WebRequest -Uri 'http://127.0.0.1:8099/index.html' -UseBasicParsing -TimeoutSec 1).StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
IF %ERRORLEVEL% EQU 0 (
    ECHO [STATUS] Connected to Local POS Web Server: http://127.0.0.1:8099
    SET "TARGET_URL=http://127.0.0.1:8099/index.html?v=%CACHE_BUST%"
    GOTO LAUNCH_BROWSER
)

ECHO [WARNING] Local HTTP server could not bind port 8099. Opening local file directly...
SET "TARGET_URL=%SCRIPT_DIR%\index.html"

:LAUNCH_BROWSER
REM Locate Chrome or Edge
SET BROWSER_EXE=
IF EXIST "C:\Program Files\Google\Chrome\Application\chrome.exe" SET "BROWSER_EXE=C:\Program Files\Google\Chrome\Application\chrome.exe"
IF EXIST "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" SET "BROWSER_EXE=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
IF EXIST "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" SET "BROWSER_EXE=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
IF EXIST "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" SET "BROWSER_EXE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
IF EXIST "C:\Program Files\Microsoft\Edge\Application\msedge.exe" SET "BROWSER_EXE=C:\Program Files\Microsoft\Edge\Application\msedge.exe"

IF "%BROWSER_EXE%"=="" (
    ECHO [WARNING] Neither Chrome nor Edge found. Launching in system default browser...
    START "" "%TARGET_URL%"
    EXIT /B 0
)

ECHO [OK] Browser: "%BROWSER_EXE%"
ECHO [OK] Target URL: %TARGET_URL%
ECHO [OK] Kiosk Mode: --kiosk (Print Preview Enabled)
ECHO.

START "" "%BROWSER_EXE%" --app="%TARGET_URL%" --kiosk --disable-pinch --overscroll-history-navigation=0 --disk-cache-size=1 --user-data-dir="%POS_DATA_DIR%"

EXIT /B 0