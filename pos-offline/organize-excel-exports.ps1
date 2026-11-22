# ==============================================================================
# تجميع ونقل تقارير فواتير ورديات الكاشير من Downloads إلى مجلد الأرشيف
# ==============================================================================

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {}
$OutputEncoding = [System.Text.Encoding]::UTF8

$downloads = Join-Path $env:USERPROFILE "Downloads"
$desktop = [System.Environment]::GetFolderPath("Desktop")
if (-not (Test-Path $desktop)) {
    $desktop = Join-Path $env:USERPROFILE "Desktop"
}
$target = Join-Path $desktop "فواتير ورديات الكاشير - وزير الحلو\أرشيف_فواتير_الورديات_Excel"
if (-not (Test-Path $target)) {
    New-Item -ItemType Directory -Path $target -Force | Out-Null
}

Write-Host ""
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host "   🍬 سلسلة حلويات وزير الحلو — تجميع وأرشفة فواتير الورديات (Excel)" -ForegroundColor Yellow
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "جاري البحث عن ملفات الفواتير في مجلد التنزيلات..." -ForegroundColor Gray

$patterns = @("وردية_*.xlsx", "وردية_*.csv", "shift_*.xlsx", "shift_*.csv")
$count = 0
foreach ($p in $patterns) {
    Get-ChildItem -Path $downloads -Filter $p -File -ErrorAction SilentlyContinue | ForEach-Object {
        Move-Item -Path $_.FullName -Destination $target -Force -ErrorAction SilentlyContinue
        Write-Host ("[OK] تم نقل الملف: " + $_.Name) -ForegroundColor Green
        $count++
    }
}

Write-Host ""
if ($count -gt 0) {
    Write-Host ("[SUCCESS] تم أرشفة " + $count + " ملف فاتورة إكسيل بنجاح داخل مجلد الأرشيف.") -ForegroundColor Green
} else {
    Write-Host "[INFO] لا توجد ملفات جديدة في التنزيلات. المجلد الحالي يحتوي على كافة الفواتير." -ForegroundColor Yellow
}
Write-Host ""
Write-Host "جاري فتح مجلد الفواتير الآن..." -ForegroundColor Cyan
Start-Process explorer.exe -ArgumentList "`"$target`""
