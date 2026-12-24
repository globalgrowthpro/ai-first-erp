@echo off
TITLE Wazeer El-Helw - POS Auto-Setup
COLOR 0A

SET "SCRIPT_DIR=%~dp0"
IF "%SCRIPT_DIR:~-1%"=="\" SET "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

ECHO ==============================================================================
ECHO   [Wazeer El-Helw Confectionery - POS Auto-Setup Developer Mr.Hafez Rahim]  
ECHO ==============================================================================
ECHO.

REM 1. Dedicated POS Profile Directory & stop any old POS server
SET "POS_PROFILE_DIR=C:\Hafez_POS_Profile"
IF NOT EXIST "%POS_PROFILE_DIR%" MKDIR "%POS_PROFILE_DIR%" >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*server.ps1*' -and $_.CommandLine -like '*8099*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
ECHO [1/4] [OK] POS Profile directory initialized at: %POS_PROFILE_DIR%

REM 2. Execute PowerShell setup script
ECHO [2/4] Configuring Desktop Shortcuts and Cashier Reports Folder...
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%\create-desktop-shortcut.ps1"

IF %ERRORLEVEL% EQU 0 ECHO [2/4] [OK] Desktop icons and Shift Reports folder created successfully!
IF %ERRORLEVEL% NEQ 0 ECHO [!] PowerShell exited with non-zero code.

REM 3. Verify Offline Terminal Files
ECHO [3/4] Verifying local POS application files...
IF EXIST "%SCRIPT_DIR%\index.html" ECHO [3/4] [OK] Production terminal file [index.html] ready (Auto-Sync + Per-Branch Receipt # + Dynamic Branding + 66mm Print).
IF EXIST "%SCRIPT_DIR%\server.ps1" ECHO [3/4] [OK] Local HTTP server [server.ps1] ready (Daily Per-Cashier CSV + Legacy Merge + /api/list-local-invoices).
IF EXIST "%SCRIPT_DIR%\START-POS-OFFLINE.bat" ECHO [3/4] [OK] Launcher script [START-POS-OFFLINE.bat] ready.
IF EXIST "%SCRIPT_DIR%\real-products.json" ECHO [3/4] [OK] Offline fallback catalog [real-products.json] ready.
IF EXIST "%SCRIPT_DIR%\wazeer-brand-pos.ico" ECHO [3/4] [OK] Brand icon ready.
IF EXIST "%SCRIPT_DIR%\wazeer-logo.png" ECHO [3/4] [OK] Brand logo ready.

REM 4. Refresh Windows Explorer Icon Cache
ECHO [4/4] Refreshing Windows Desktop icon cache...
ie4uinit.exe -show >nul 2>&1
ECHO [4/4] [OK] Windows icon cache refreshed.

ECHO.
ECHO ==============================================================================
ECHO   [SUCCESS] POS Terminal setup completed 100%!
ECHO ==============================================================================
ECHO.
ECHO   * Desktop Shortcut:       [Wazeer-POS-Offline]
ECHO   * Cashier Shift Invoices: [Wazeer-Cashier-Shift-Invoices] (One CSV per day per cashier)
ECHO   * Folder Auto-Recovery:   Missing disk invoices sync automatically when online
ECHO.
ECHO ==============================================================================
ECHO.

SET /P LAUNCH_NOW="Launch POS Terminal now to test? (Y/N) [Default: Y]: "
IF /I "%LAUNCH_NOW%"=="" SET LAUNCH_NOW=Y
IF /I "%LAUNCH_NOW%"=="Y" (
    ECHO Launching POS Terminal...
    START "" "%SCRIPT_DIR%\START-POS-OFFLINE.bat"
)

EXIT /B 0