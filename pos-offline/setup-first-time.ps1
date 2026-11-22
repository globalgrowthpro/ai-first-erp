# ==============================================================================
# سكريبت الإعداد والتهيئة لأول مرة — نقطة بيع سلسلة حلويات وزير الحلو
# First-Time Setup & Prerequisites Auto-Installer for Wazeer El-Helw Offline POS
# ==============================================================================

param(
    [switch]$NonInteractive
)

$ErrorActionPreference = "Continue"

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {}
$OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir

function Show-Header {
    Write-Host ""
    Write-Host "==============================================================================" -ForegroundColor Magenta
    Write-Host "   🍬 سلسلة حلويات وزير الحلو — Wazeer El-Helw Confectionery" -ForegroundColor Yellow
    Write-Host "   🚀 أداة الفحص والتثبيت التلقائي لنقطة البيع (Offline-First POS Setup)" -ForegroundColor Cyan
    Write-Host "==============================================================================" -ForegroundColor Magenta
    Write-Host ""
}

Show-Header

# ------------------------------------------------------------------------------
# 1. تهيئة مجلدات حفظ تقارير وفواتير إكسيل (Excel Shift Folders)
# ------------------------------------------------------------------------------
Write-Host "📂 [1/5] تهيئة مجلدات حفظ تقارير وفواتير إكسيل (Excel Shift Folders)..." -ForegroundColor Yellow

$desktopPath = [System.Environment]::GetFolderPath("Desktop")
if (-not (Test-Path $desktopPath)) {
    $desktopPath = Join-Path $env:USERPROFILE "Desktop"
}

$excelExportDir = Join-Path $desktopPath "فواتير ورديات الكاشير - وزير الحلو"
$excelArchiveSubdir = Join-Path $excelExportDir "أرشيف_فواتير_الورديات_Excel"

if (-not (Test-Path $excelExportDir)) {
    New-Item -ItemType Directory -Path $excelExportDir -Force | Out-Null
}
if (-not (Test-Path $excelArchiveSubdir)) {
    New-Item -ItemType Directory -Path $excelArchiveSubdir -Force | Out-Null
}

# Create a clear README in the Excel folder
$excelReadme = Join-Path $excelExportDir "تعليمات_حفظ_فواتير_الورديات.txt"
$readmeLines = @(
    "==============================================================================",
    "سلسلة حلويات وزير الحلو — مجلد فواتير وتقارير ورديات الكاشير",
    "==============================================================================",
    "هذا المجلد مخصص لحفظ كافة تقارير شيتات الإكسيل (.xlsx) المصدرة من نقاط البيع.",
    "",
    "* يتم تسمية الملفات تلقائيا بالصيغة:",
    "  وردية_[اسم_الكاشير]_[التاريخ].xlsx",
    "  مثال: وردية_احمد_سالم_2026-11-20.xlsx",
    "",
    "* يحتوي كل ملف على:",
    "  - اسم الكاشير المسؤول والفرع",
    "  - رقم الفاتورة وتاريخ ووقت العملية",
    "  - تفاصيل الأصناف والكميات",
    "  - المبلغ وطريقة الدفع (كاش / فيزا)",
    "  - حالة السداد والمزامنة",
    "  - إجمالي مبيعات الوردية لمطابقة درج النقدية والخزينة",
    "",
    "* يرجى عدم حذف هذا المجلد لضمان بقاء نسخ احتياطية آمنة في الفرع."
)
try {
    [System.IO.File]::WriteAllLines($excelReadme, $readmeLines, [System.Text.Encoding]::UTF8)
} catch {}

Write-Host "   [OK] تم إنشاء مجلد فواتير إكسيل بنجاح على سطح المكتب:" -ForegroundColor Green
Write-Host "        $excelExportDir" -ForegroundColor Gray
Write-Host ""

# ------------------------------------------------------------------------------
# 2. فحص المتصفح المدعوم لنظام الكاشير (Chrome أو Edge بنمط Kiosk)
# ------------------------------------------------------------------------------
Write-Host "🌐 [2/5] فحص المتصفح المدعوم لنظام الكاشير (Chrome / Edge)..." -ForegroundColor Yellow

$browserDetected = $false
$browserName = ""
$browserPath = ""

$chromePaths = @(
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
foreach ($cp in $chromePaths) {
    if ($cp -and (Test-Path $cp)) {
        $browserDetected = $true
        $browserName = "Google Chrome"
        $browserPath = $cp
        break
    }
}

if (-not $browserDetected) {
    $edgePaths = @(
        "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
    )
    foreach ($ep in $edgePaths) {
        if ($ep -and (Test-Path $ep)) {
            $browserDetected = $true
            $browserName = "Microsoft Edge"
            $browserPath = $ep
            break
        }
    }
}

if ($browserDetected) {
    Write-Host "   [OK] تم العثور على المتصفح: $browserName" -ForegroundColor Green
    Write-Host "        المسار: $browserPath" -ForegroundColor Gray
} else {
    Write-Host "   [!] لم يتم العثور على Chrome أو Edge، سيتم استخدام المتصفح الافتراضي للنظام." -ForegroundColor DarkYellow
}
Write-Host ""

# ------------------------------------------------------------------------------
# 3. فحص ملفات حزمة POS الأساسية (Zero Dependencies)
# ------------------------------------------------------------------------------
Write-Host "📦 [3/5] فحص ملفات تشغيل النظام المستقل (Standalone Offline POS)..." -ForegroundColor Yellow

$requiredOfflineFiles = @(
    "preview.html",
    "wazeer-brand-pos.ico",
    "real-products.json",
    "START-POS-OFFLINE.bat"
)
$missingCount = 0
foreach ($rf in $requiredOfflineFiles) {
    $fp = Join-Path $scriptDir $rf
    if (Test-Path $fp) {
        Write-Host "   [OK] ملف النظام الأساسي: $rf" -ForegroundColor Green
    } else {
        Write-Host "   [!] ملف مفقود: $rf" -ForegroundColor Red
        $missingCount++
    }
}
Write-Host ""

# ------------------------------------------------------------------------------
# 4. فحص بيئة تشغيل Node.js (اختياري للوضع المحلي المتقدم)
# ------------------------------------------------------------------------------
Write-Host "⚙️  [4/5] فحص بيئة تشغيل Node.js و NPM..." -ForegroundColor Yellow

$nodeInstalled = $false
$nodeVersion = ""
try {
    $nodeVersion = (& node -v 2>$null)
    if ($nodeVersion -and $nodeVersion.StartsWith("v")) {
        $nodeInstalled = $true
    }
} catch {
    $nodeInstalled = $false
}

if ($nodeInstalled) {
    Write-Host "   [OK] تم العثور على Node.js بنجاح ($nodeVersion)." -ForegroundColor Green
} else {
    Write-Host "   [معلومة] Node.js غير مثبت (غير إلزامي، نظام الكاشير المستقل يعمل بدونه 100%)." -ForegroundColor Gray
}
Write-Host ""

# ------------------------------------------------------------------------------
# 5. إنشاء أيقونات واختصارات سطح المكتب الرسمية (Desktop Shortcuts)
# ------------------------------------------------------------------------------
Write-Host "🖥️  [5/5] إنشاء اختصارات سطح المكتب الرسمية بنقرة واحدة..." -ForegroundColor Yellow

$targetBat = Join-Path $scriptDir "START-POS-OFFLINE.bat"
$iconPath = Join-Path $scriptDir "wazeer-brand-pos.ico"

$desktopPaths = @(
    [System.Environment]::GetFolderPath("Desktop"),
    (Join-Path $env:USERPROFILE "OneDrive\Desktop"),
    (Join-Path $env:USERPROFILE "Desktop")
) | Select-Object -Unique

foreach ($desk in $desktopPaths) {
    if ($desk -and (Test-Path $desk)) {
        try {
            $ws = New-Object -ComObject WScript.Shell
            
            # 1. Main POS Shortcut
            $posShortcutFile = Join-Path $desk "Wazeer-POS-Offline.lnk"
            if (Test-Path $posShortcutFile) {
                Remove-Item -Path $posShortcutFile -Force -ErrorAction SilentlyContinue
            }
            $sc = $ws.CreateShortcut($posShortcutFile)
            $sc.TargetPath = $targetBat
            $sc.WorkingDirectory = $scriptDir
            $sc.Description = "Wazeer El-Helw - POS Offline Terminal"
            if (Test-Path $iconPath) {
                $sc.IconLocation = "$iconPath,0"
            }
            $sc.Save()

            # 2. Excel Archive Folder Shortcut (Explorer opens folder)
            $excelShortcutFile = Join-Path $desk "Wazeer-Cashier-Excel-Reports.lnk"
            if (Test-Path $excelShortcutFile) {
                Remove-Item -Path $excelShortcutFile -Force -ErrorAction SilentlyContinue
            }
            $sc2 = $ws.CreateShortcut($excelShortcutFile)
            $sc2.TargetPath = "explorer.exe"
            $sc2.Arguments = "`"$excelExportDir`""
            $sc2.WorkingDirectory = $excelExportDir
            $sc2.Description = "Wazeer El-Helw - Cashier Shift Excel Reports"
            $sc2.Save()

            # 3. Helper script to organize excel files
            $organizerBatSrc = Join-Path $scriptDir "ORGANIZE-EXCEL-EXPORTS.bat"
            $organizerBatDst = Join-Path $excelExportDir "تجميع_الفواتير_الجديدة_من_التنزيلات.bat"
            if (Test-Path $organizerBatSrc) {
                Copy-Item -Path $organizerBatSrc -Destination $organizerBatDst -Force -ErrorAction SilentlyContinue
            }

            Write-Host "   [OK] تم إنشاء اختصارات سطح المكتب بنجاح في:" -ForegroundColor Green
            Write-Host "        $desk" -ForegroundColor Gray
            Write-Host "        • الاختصار الأول: Wazeer-POS-Offline.lnk" -ForegroundColor White
            Write-Host "        • الاختصار الثاني: Wazeer-Cashier-Excel-Reports.lnk" -ForegroundColor White
        } catch {
            Write-Host "   [!] تعذر إنشاء الاختصار في $desk : $($_.Exception.Message)" -ForegroundColor DarkYellow
        }
    }
}

# Refresh explorer icon cache
try {
    & ie4uinit.exe -show 2>$null
} catch {}

Write-Host ""
Write-Host "==============================================================================" -ForegroundColor Green
Write-Host "   🎉 تم الانتهاء من فحص وتهيئة النظام بنجاح 100%!" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Green
Write-Host ""
Write-Host "   • اختصار التشغيل: تم وضعه على سطح المكتب باسم [Wazeer-POS-Offline]" -ForegroundColor White
Write-Host "   • اختصار مجلد الإكسيل: تم وضعه على سطح المكتب باسم [Wazeer-Cashier-Excel-Reports]" -ForegroundColor White
Write-Host "   • المجلد الفعلي لحفظ الإكسيل: [فواتير ورديات الكاشير - وزير الحلو]" -ForegroundColor White
Write-Host "   • بيانات تسجيل الدخول الافتراضية للفرع:" -ForegroundColor White
Write-Host "       - اسم المستخدم: cashier_korba  أو  101" -ForegroundColor Yellow
Write-Host "       - كلمة المرور: Korba@2026      أو  123456" -ForegroundColor Yellow
Write-Host ""

if (-not $NonInteractive) {
    try {
        $launchChoice = Read-Host "هل ترغب في فتح نقطة البيع الآن لتجربتها؟ (Y/N) [الافتراضي: Y]"
        if ($launchChoice -eq "" -or $launchChoice.ToUpper() -eq "Y") {
            Write-Host "🚀 جاري تشغيل نقطة البيع..." -ForegroundColor Cyan
            Start-Process -FilePath $targetBat
        }
    } catch {}
}
exit 0
