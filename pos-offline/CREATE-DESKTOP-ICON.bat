@echo off
TITLE Wazeer El-Helw - Create Desktop Shortcut
COLOR 0A
chcp 65001 >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create-desktop-shortcut.ps1"

ECHO.
PAUSE
