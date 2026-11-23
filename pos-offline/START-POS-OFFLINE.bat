@echo off
TITLE Wazeer El-Helw - POS Terminal
COLOR 0A

ECHO ==============================================================================
ECHO   [Wazeer El-Helw Confectionery - POS Terminal]
ECHO   Launching Cashier Terminal in Kiosk Mode with Silent Printing...
ECHO ==============================================================================
ECHO.

SET "SCRIPT_DIR=%~dp0"
SET "POS_DATA_DIR=C:\Hafez_POS_Profile"
SET "TARGET_URL=http://localhost:8080/index.html"

REM Ensure dedicated POS profile exists to safeguard cashier IndexedDB
IF NOT EXIST "%POS_DATA_DIR%" MKDIR "%POS_DATA_DIR%" >nul 2>&1

REM 1. Check if main ERP dev/prod server is already running on port 3000
powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3000); exit 0 } catch { exit 1 }" >nul 2>&1
IF %ERRORLEVEL% EQU 0 (
    ECHO [STATUS] Main ERP server detected on port 3000. Connecting...
    SET "TARGET_URL=http://localhost:3000/pos"
    GOTO LAUNCH_BROWSER
)

REM 2. Ensure local high-speed offline HTTP server is running on port 8080
powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 8080); exit 0 } catch { exit 1 }" >nul 2>&1
IF %ERRORLEVEL% NEQ 0 (
    ECHO [STATUS] Starting local offline web server on port 8080...
    START /MIN "WazeerPOSServer" powershell -WindowStyle Hidden -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%server.ps1" -Port 8080
    powershell -NoProfile -Command "Start-Sleep -Milliseconds 400" >nul 2>&1
)

ECHO [STATUS] Connected to Local POS Web Server: http://localhost:8080
SET "TARGET_URL=http://localhost:8080/index.html"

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
ECHO [OK] Silent Printing: --kiosk --kiosk-printing (No Print Dialogs)
ECHO.

START "" "%BROWSER_EXE%" --app="%TARGET_URL%" --kiosk --kiosk-printing --disable-pinch --overscroll-history-navigation=0 --user-data-dir="%POS_DATA_DIR%"

EXIT /B 0