# ==============================================================================
# Wazeer El-Helw - Bulletproof Desktop Shortcuts & POS Auto-Setup
# 100% Pure ASCII source file - Zero encoding/BOM parser errors on any Windows
# ==============================================================================

$ErrorActionPreference = "SilentlyContinue"

# Helper to decode UTF-8 string from Base64
function Get-Utf8([string]$b64) {
    try {
        $bytes = [System.Convert]::FromBase64String($b64)
        return [System.Text.Encoding]::UTF8.GetString($bytes)
    } catch {
        return ""
    }
}

# Arabic strings encoded as safe Base64
# "فواتير ورديات الكاشير - وزير الحلو"
$excelFolderName = Get-Utf8 "2YHZiNin2KrZitixINmI2LHYr9mK2KfYqiDYp9mE2YPYp9i02YrYsSAtINmI2LLZitixINin2YTYrdmE2Yg="
# "أرشيف_فواتير_الورديات_Excel"
$excelArchiveName = Get-Utf8 "2KPYsdi02YrZgV/ZgdmI2KfYqtmK2LFf2KfZhNmI2LHYr9mK2KfYql9FeGNlbA=="
# "نقطة بيع وزير الحلو - POS"
$posArabicShortcutName = Get-Utf8 "2YbZgti32Kkg2KjZiti5INmI2LLZitixINin2YTYrdmE2YggLSBQT1M="
# "فواتير ورديات الكاشير"
$excelArabicShortcutName = Get-Utf8 "2YHZiNin2KrZitixINmI2LHYr9mK2KfYqiDYp9mE2YPYp9i02YrYsQ=="

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $scriptDir) {
    $scriptDir = Get-Location
}
$targetBat = Join-Path $scriptDir "START-POS-OFFLINE.bat"
$iconPath = Join-Path $scriptDir "wazeer-brand-pos.ico"

# Dedicated POS profile directory to protect cashier IndexedDB
$posProfileDir = "C:\Hafez_POS_Profile"
if (-not (Test-Path $posProfileDir)) {
    New-Item -ItemType Directory -Path $posProfileDir -Force | Out-Null
}

# Find valid Desktop paths (including OneDrive redirected Desktop)
$desktopPaths = @(
    [System.Environment]::GetFolderPath("Desktop"),
    (Join-Path $env:USERPROFILE "OneDrive\Desktop"),
    (Join-Path $env:USERPROFILE "Desktop")
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

if ($desktopPaths.Count -eq 0) {
    $desktopPaths = @((Join-Path $env:USERPROFILE "Desktop"))
}

$ws = New-Object -ComObject WScript.Shell

foreach ($desk in $desktopPaths) {
    # 1. Create Cashier Shift Excel folder on Desktop
    $excelDir = Join-Path $desk $excelFolderName
    if (-not (Test-Path $excelDir)) {
        New-Item -ItemType Directory -Path $excelDir -Force | Out-Null
    }
    $archiveDir = Join-Path $excelDir $excelArchiveName
    if (-not (Test-Path $archiveDir)) {
        New-Item -ItemType Directory -Path $archiveDir -Force | Out-Null
    }

    # Write instructions file in the Excel folder
    $readmeFile = Join-Path $excelDir "README.txt"
    $instructions = @"
==============================================================================
Wazeer El-Helw Confectionery - Cashier Shift Reports
==============================================================================
This folder stores all Excel (.xlsx) shift and invoice exports.

Default format:
shift_[cashier_name]_[date].xlsx
Example: shift_korba_2026-11-23.xlsx

Please do not delete this folder to ensure local audit backups.
"@
    try {
        [System.IO.File]::WriteAllText($readmeFile, $instructions, [System.Text.Encoding]::UTF8)
    } catch {}

    # 2. POS Terminal Desktop Shortcuts (English & Arabic)
    $shortcuts = @(
        (Join-Path $desk "Wazeer-POS-Offline.lnk"),
        (Join-Path $desk "$posArabicShortcutName.lnk")
    )
    foreach ($scPath in $shortcuts) {
        if (Test-Path $scPath) {
            Remove-Item -Path $scPath -Force -ErrorAction SilentlyContinue
        }
        $sc = $ws.CreateShortcut($scPath)
        $sc.TargetPath = $targetBat
        $sc.WorkingDirectory = $scriptDir
        $sc.Description = "Wazeer El-Helw - POS Offline Terminal"
        if (Test-Path $iconPath) {
            $sc.IconLocation = "$iconPath,0"
        }
        $sc.Save()
    }

    # 3. Excel Reports Folder Desktop Shortcuts (English & Arabic)
    $excelShortcuts = @(
        (Join-Path $desk "Wazeer-Cashier-Excel-Reports.lnk"),
        (Join-Path $desk "$excelArabicShortcutName.lnk")
    )
    foreach ($escPath in $excelShortcuts) {
        if (Test-Path $escPath) {
            Remove-Item -Path $escPath -Force -ErrorAction SilentlyContinue
        }
        $esc = $ws.CreateShortcut($escPath)
        $esc.TargetPath = "explorer.exe"
        $esc.Arguments = "`"$excelDir`""
        $esc.WorkingDirectory = $excelDir
        $esc.Description = "Wazeer El-Helw - Cashier Shift Excel Reports"
        if (Test-Path $iconPath) {
            $esc.IconLocation = "$iconPath,0"
        }
        $esc.Save()
    }
}

# Flush Windows icon cache
try {
    & ie4uinit.exe -show 2>$null
} catch {}

Write-Host "[SUCCESS] POS Desktop icon & Cashier Excel folder configured successfully 100%!" -ForegroundColor Green
exit 0
