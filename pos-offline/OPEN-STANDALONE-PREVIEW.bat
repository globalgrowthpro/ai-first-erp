@echo off
CHCP 65001 >nul 2>&1
TITLE Wazeer El-Helw - Standalone POS Preview
COLOR 0B

SET SCRIPT_DIR=%~dp0
SET PREVIEW_FILE=%SCRIPT_DIR%preview.html

ECHO [Wazeer El-Helw] Launching Standalone POS Preview...
START "" "file:///%PREVIEW_FILE:\=/%"
EXIT /B 0
