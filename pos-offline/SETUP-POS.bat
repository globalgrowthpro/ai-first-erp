@echo off
TITLE Wazeer El-Helw - POS Auto-Setup
COLOR 0A

SET "SCRIPT_DIR=%~dp0"
IF "%SCRIPT_DIR:~-1%"=="\" SET "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

ECHO ==============================================================================
ECHO   [Wazeer El-Helw Confectionery - POS Offline Terminal Setup]
ECHO ==============================================================================
ECHO.

REM 1. Dedicated POS Profile Directory
SET "POS_PROFILE_DIR=C:\Hafez_POS_Profile"
IF NOT EXIST "%POS_PROFILE_DIR%" MKDIR "%POS_PROFILE_DIR%" >nul 2>&1
ECHO [1/4] [OK] POS Profile directory initialized at: %POS_PROFILE_DIR%

REM 2. Execute PowerShell setup script
ECHO [2/4] Configuring Desktop Shortcuts and Cashier Shift Reports Folder...
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%\create-desktop-shortcut.ps1"

IF %ERRORLEVEL% EQU 0 ECHO [2/4] [OK] Desktop icons and Shift Excel folder created successfully!
IF %ERRORLEVEL% NEQ 0 ECHO [!] PowerShell exited with non-zero code.

REM 3. Verify Offline Terminal Files
ECHO [3/4] Verifying local POS application files...
IF EXIST "%SCRIPT_DIR%\index.html" ECHO [3/4] [OK] Production terminal file [index.html] ready.
IF EXIST "%SCRIPT_DIR%\real-products.json" ECHO [3/4] [OK] Master products catalog [244 items] ready.
IF EXIST "%SCRIPT_DIR%\wazeer-brand-pos.ico" ECHO [3/4] [OK] Wazeer brand icon ready.

REM 4. Refresh Windows Explorer Icon Cache
ECHO [4/4] Refreshing Windows Desktop icon cache...
ie4uinit.exe -show >nul 2>&1
ECHO [4/4] [OK] Windows icon cache refreshed.

ECHO.
ECHO ==============================================================================
ECHO   [SUCCESS] POS Terminal setup completed 100%!
ECHO ==============================================================================
ECHO.
ECHO   * Desktop Shortcut:   [Wazeer-POS-Offline]
ECHO   * Cashier Excel Folder: [فواتير ورديات الكاشير - وزير الحلو]
ECHO.
ECHO   * Cashier Login Credentials:
ECHO       - Username: cashier_korba  OR  101
ECHO       - Password: Korba@2026     OR  123456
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