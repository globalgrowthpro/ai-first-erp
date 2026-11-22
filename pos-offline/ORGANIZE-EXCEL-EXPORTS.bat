@echo off
REM ==============================================================================
REM   Wazeer El-Helw - Cashier Shift Excel Organizer
REM ==============================================================================

chcp 65001 >nul 2>&1
TITLE Wazeer El-Helw - Organize Excel Shifts
COLOR 0B

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0organize-excel-exports.ps1"

ECHO.
PAUSE
