@echo off
chcp 65001 >nul
TITLE Publish POS Offline Update (OTA)
COLOR 0A

CD /D "%~dp0"

ECHO ==============================================================================
ECHO   [Wazeer El-Helw - POS Offline OTA Publisher]
ECHO   Double-click to publish pos-offline/index.html to all branches automatically
ECHO ==============================================================================
ECHO.

FOR /F "usebackq delims=" %%V IN (`node -e "const fs=require('fs');try{const v=JSON.parse(fs.readFileSync('pos-offline/version.json','utf8')).version||'1.0.0';const p=v.split('.').map(n=>parseInt(n,10)||0);p[2]=(p[2]||0)+1;console.log(p.join('.'));}catch{console.log('1.0.1');}"`) DO SET "SUGGESTED_VER=%%V"

ECHO Suggested next version: %SUGGESTED_VER%
SET /P "INPUT_VER=Press ENTER to use [%SUGGESTED_VER%] or type a version: "
IF "%INPUT_VER%"=="" SET "INPUT_VER=%SUGGESTED_VER%"

ECHO.
SET /P "INPUT_NOTES=Enter update notes (optional, press ENTER for default): "
IF "%INPUT_NOTES%"=="" SET "INPUT_NOTES=UI/UX and logic update"

ECHO.
ECHO [STATUS] Publishing POS Offline v%INPUT_VER% to Supabase Storage...
node scripts\publish-pos-offline.mjs --version=%INPUT_VER% --notes="%INPUT_NOTES%"

IF %ERRORLEVEL% EQU 0 (
    ECHO.
    ECHO [OK] Update v%INPUT_VER% published successfully! All online branches will see it automatically.
) ELSE (
    COLOR 0C
    ECHO.
    ECHO [ERROR] Publish failed. Please check the error above.
)

ECHO.
PAUSE
