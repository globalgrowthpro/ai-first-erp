@echo off
REM ==============================================================================
REM   Wazeer El-Helw POS - First-Time Setup & Auto-Installer
REM ==============================================================================

chcp 65001 >nul 2>&1
TITLE Wazeer El-Helw - POS First-Time Setup
COLOR 0A

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-first-time.ps1"

IF %ERRORLEVEL% NEQ 0 (
    COLOR 0C
    ECHO.
    ECHO [!] Setup encountered an issue. Please run as Administrator if needed.
    ECHO.
)

ECHO.
PAUSE
