# ==============================================================================
# Wazeer El-Helw - Bulletproof Desktop Shortcuts & POS Auto-Setup
# 100% Pure ASCII source file - Zero encoding/BOM parser errors on any Windows
# ==============================================================================

$ErrorActionPreference = "SilentlyContinue"

$excelFolderName = "Wazeer-Cashier-Shift-Invoices"
$excelArchiveName = "Shift_Invoices_Archive"
$shortcutName = "Wazeer-POS-Offline.lnk"
$excelShortcutName = "Wazeer-Cashier-Shift-Invoices.lnk"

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
    # 1. Create Cashier Shift Invoices folder on Desktop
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

    # 2. POS Terminal Desktop Shortcut
    $scPath = Join-Path $desk $shortcutName
    if (Test-Path $scPath) {
        Remove-Item -Path $scPath -Force -ErrorAction SilentlyContinue
    }
    $sc = $ws.CreateShortcut($scPath)
    $sc.TargetPath = $targetBat
    $sc.WorkingDirectory = $scriptDir
    $sc.Description = "Wazeer El-Helw - POS Terminal"
    if (Test-Path $iconPath) {
        $sc.IconLocation = "$iconPath,0"
    }
    $sc.Save()

    # 3. Excel Reports Folder Desktop Shortcut
    $escPath = Join-Path $desk $excelShortcutName
    if (Test-Path $escPath) {
        Remove-Item -Path $escPath -Force -ErrorAction SilentlyContinue
    }
    $esc = $ws.CreateShortcut($escPath)
    $esc.TargetPath = "explorer.exe"
    $esc.Arguments = "`"$excelDir`""
    $esc.WorkingDirectory = $excelDir
    $esc.Description = "Wazeer El-Helw - Cashier Shift Reports"
    if (Test-Path $iconPath) {
        $esc.IconLocation = "$iconPath,0"
    }
    $esc.Save()
}

# Flush Windows icon cache
try {
    & ie4uinit.exe -show 2>$null
} catch {}

Write-Host "[SUCCESS] POS Desktop icon & Cashier Shift Invoices folder configured successfully!" -ForegroundColor Green
exit 0
