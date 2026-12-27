param(
    [int]$Port = 8099,
    [string]$RootDirectory = ""
)

$ErrorActionPreference = "SilentlyContinue"

# Reliably resolve script directory
if ([string]::IsNullOrWhiteSpace($RootDirectory) -or -not (Test-Path $RootDirectory)) {
    if ($PSScriptRoot -and (Test-Path $PSScriptRoot)) {
        $RootDirectory = $PSScriptRoot
    } elseif ($MyInvocation.MyCommand.Path) {
        $RootDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
    } else {
        $RootDirectory = (Get-Location).Path
    }
}

function Get-AppVersionPayload {
    $versionFile = Join-Path $RootDirectory "version.json"
    $backupFile = Join-Path (Join-Path $RootDirectory "backup") "index.html.bak"
    $hasBackup = Test-Path $backupFile -PathType Leaf
    if (Test-Path $versionFile -PathType Leaf) {
        try {
            $obj = Get-Content -Path $versionFile -Raw -Encoding UTF8 | ConvertFrom-Json
            $obj | Add-Member -NotePropertyName "hasBackup" -NotePropertyValue $hasBackup -Force
            return @{ StatusCode = 200; Json = ($obj | ConvertTo-Json -Compress) }
        } catch {}
    }
    $fallback = @{ version = "1.0.0"; notes = ""; mandatory = $false; hasBackup = $hasBackup }
    return @{ StatusCode = 200; Json = ($fallback | ConvertTo-Json -Compress) }
}

function Apply-PosAppUpdatePayload([string]$Body) {
    try {
        $payload = $Body | ConvertFrom-Json
        $downloadUrl = [string]$payload.downloadUrl
        $expectedSha = ([string]$payload.sha256).Trim().ToLower()
        $nextVersion = [string]$payload.version
        $notes = [string]$payload.notes
        $mandatory = [bool]$payload.mandatory

        if ([string]::IsNullOrWhiteSpace($downloadUrl) -or -not ($downloadUrl.StartsWith("https://") -or $downloadUrl.StartsWith("http://"))) {
            return @{ StatusCode = 400; Json = (@{ ok = $false; error = "Invalid downloadUrl" } | ConvertTo-Json -Compress) }
        }

        $targetFile = Join-Path $RootDirectory "index.html"
        $versionFile = Join-Path $RootDirectory "version.json"
        $tempFile = Join-Path $RootDirectory "index.html.new"
        $backupDir = Join-Path $RootDirectory "backup"
        $backupHtml = Join-Path $backupDir "index.html.bak"
        $backupVer = Join-Path $backupDir "version.json.bak"

        # 1. Download to temporary file (never overwrite live file yet)
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -Uri $downloadUrl -OutFile $tempFile -UseBasicParsing -TimeoutSec 45

        if (-not (Test-Path $tempFile -PathType Leaf)) {
            return @{ StatusCode = 400; Json = (@{ ok = $false; error = "Download failed" } | ConvertTo-Json -Compress) }
        }

        $bytes = [System.IO.File]::ReadAllBytes($tempFile)
        if ($bytes.Length -lt 1000) {
            Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
            return @{ StatusCode = 400; Json = (@{ ok = $false; error = "Downloaded file too small" } | ConvertTo-Json -Compress) }
        }

        # 2. Sanity check: must be a valid HTML document
        $headSnippet = [System.Text.Encoding]::UTF8.GetString($bytes, 0, [Math]::Min(256, $bytes.Length))
        if ($headSnippet -notmatch "(?i)<!doctype html|<html") {
            Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
            return @{ StatusCode = 400; Json = (@{ ok = $false; error = "Downloaded content is not valid HTML" } | ConvertTo-Json -Compress) }
        }

        # 3. Verify SHA-256 checksum if provided
        $sha = [System.Security.Cryptography.SHA256]::Create()
        $actualSha = ([System.BitConverter]::ToString($sha.ComputeHash($bytes))).Replace("-", "").ToLower()
        $sha.Dispose()
        if (-not [string]::IsNullOrWhiteSpace($expectedSha) -and $actualSha -ne $expectedSha) {
            Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
            return @{ StatusCode = 400; Json = (@{ ok = $false; error = "SHA-256 checksum mismatch" } | ConvertTo-Json -Compress) }
        }

        # 4. Backup current live files before swapping
        if (-not (Test-Path $backupDir)) {
            New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
        }
        if (Test-Path $targetFile -PathType Leaf) {
            Copy-Item -Path $targetFile -Destination $backupHtml -Force
        }
        if (Test-Path $versionFile -PathType Leaf) {
            Copy-Item -Path $versionFile -Destination $backupVer -Force
        }

        # 5. Atomic replace of index.html & version.json (localStorage/orders/CSV untouched)
        Move-Item -Path $tempFile -Destination $targetFile -Force
        $newManifest = @{
            version = $nextVersion
            releasedAt = (Get-Date).ToUniversalTime().ToString("o")
            notes = $notes
            mandatory = $mandatory
            sha256 = $actualSha
            downloadUrl = $downloadUrl
        }
        [System.IO.File]::WriteAllText($versionFile, ($newManifest | ConvertTo-Json -Depth 4), [System.Text.Encoding]::UTF8)

        return @{ StatusCode = 200; Json = (@{ ok = $true; version = $nextVersion; sha256 = $actualSha } | ConvertTo-Json -Compress) }
    } catch {
        return @{ StatusCode = 400; Json = (@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress) }
    }
}

function Rollback-PosAppUpdatePayload {
    try {
        $targetFile = Join-Path $RootDirectory "index.html"
        $versionFile = Join-Path $RootDirectory "version.json"
        $backupDir = Join-Path $RootDirectory "backup"
        $backupHtml = Join-Path $backupDir "index.html.bak"
        $backupVer = Join-Path $backupDir "version.json.bak"

        if (-not (Test-Path $backupHtml -PathType Leaf)) {
            return @{ StatusCode = 400; Json = (@{ ok = $false; error = "No backup found to rollback" } | ConvertTo-Json -Compress) }
        }
        Copy-Item -Path $backupHtml -Destination $targetFile -Force
        if (Test-Path $backupVer -PathType Leaf) {
            Copy-Item -Path $backupVer -Destination $versionFile -Force
        }
        return @{ StatusCode = 200; Json = (@{ ok = $true } | ConvertTo-Json -Compress) }
    } catch {
        return @{ StatusCode = 400; Json = (@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress) }
    }
}

function Get-PosMimeType([string]$FullPath) {
    switch ([System.IO.Path]::GetExtension($FullPath).ToLower()) {
        ".html" { return "text/html; charset=utf-8" }
        ".htm"  { return "text/html; charset=utf-8" }
        ".js"   { return "application/javascript; charset=utf-8" }
        ".css"  { return "text/css; charset=utf-8" }
        ".json" { return "application/json; charset=utf-8" }
        ".png"  { return "image/png" }
        ".jpg"  { return "image/jpeg" }
        ".jpeg" { return "image/jpeg" }
        ".ico"  { return "image/x-icon" }
        ".svg"  { return "image/svg+xml" }
        ".woff2"{ return "font/woff2" }
        default { return "application/octet-stream" }
    }
}

function Save-PosInvoicePayload([string]$Body) {
    $respData = @{ success = $false }
    $statusCode = 500
    try {
        $payload = $Body | ConvertFrom-Json
        $filename = [string]$payload.filename
        if ([string]::IsNullOrWhiteSpace($filename)) {
            $filename = "invoice_" + (Get-Date -Format "yyyyMMdd_HHmmss") + ".csv"
        }
        $filename = [System.IO.Path]::GetFileName($filename)

        $desktopPaths = @(
            [System.Environment]::GetFolderPath("Desktop"),
            (Join-Path $env:USERPROFILE "OneDrive\Desktop"),
            (Join-Path $env:USERPROFILE "Desktop")
        ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

        if ($desktopPaths.Count -eq 0) {
            $desktopPaths = @((Join-Path $env:USERPROFILE "Desktop"))
        }

        $writtenFiles = @()
        foreach ($desk in $desktopPaths) {
            $mainFolder = Join-Path $desk "Wazeer-Cashier-Shift-Invoices"
            if (-not (Test-Path $mainFolder)) {
                New-Item -ItemType Directory -Path $mainFolder -Force | Out-Null
            }
            $archiveFolder = Join-Path $mainFolder "Shift_Invoices_Archive"
            if (-not (Test-Path $archiveFolder)) {
                New-Item -ItemType Directory -Path $archiveFolder -Force | Out-Null
            }

            $targetFile = Join-Path $mainFolder $filename

            if ($payload.isBase64) {
                $rawBytes = [System.Convert]::FromBase64String([string]$payload.content)
                [System.IO.File]::WriteAllBytes($targetFile, $rawBytes)
            } elseif ($payload.append) {
                $contentStr = [string]$payload.content
                $headerStr = [string]$payload.header
                $invIdCheck = [string]$payload.invoiceId
                $utf8WithBom = New-Object System.Text.UTF8Encoding($true)
                $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
                if (Test-Path $targetFile) {
                    $alreadyInFile = $false
                    if (-not [string]::IsNullOrWhiteSpace($invIdCheck)) {
                        $existingCsv = [System.IO.File]::ReadAllText($targetFile, [System.Text.Encoding]::UTF8)
                        if ($existingCsv.Contains('"' + $invIdCheck.Trim() + '"')) {
                            $alreadyInFile = $true
                        }
                    }
                    if (-not $alreadyInFile) {
                        [System.IO.File]::AppendAllText($targetFile, $contentStr, $utf8NoBom)
                    }
                } else {
                    $fullContent = if (-not [string]::IsNullOrEmpty($headerStr)) { $headerStr + $contentStr } else { $contentStr }
                    [System.IO.File]::WriteAllText($targetFile, $fullContent, $utf8WithBom)
                }
            } else {
                $contentStr = [string]$payload.content
                $utf8WithBom = New-Object System.Text.UTF8Encoding($true)
                [System.IO.File]::WriteAllText($targetFile, $contentStr, $utf8WithBom)
            }
            $writtenFiles += $targetFile

            if ($payload.isShiftReport) {
                $archiveTarget = Join-Path $archiveFolder $filename
                Copy-Item -Path $targetFile -Destination $archiveTarget -Force -ErrorAction SilentlyContinue
            }
        }

        $respData = @{
            success = $true
            filename = $filename
            paths = $writtenFiles
            message = "Invoice saved successfully to Wazeer-Cashier-Shift-Invoices"
        }
        $statusCode = 200
    } catch {
        $respData = @{
            success = $false
            error = $_.Exception.Message
        }
        $statusCode = 500
    }

    return @{
        StatusCode = $statusCode
        Json = ($respData | ConvertTo-Json -Compress)
    }
}

function Resolve-PosStaticFile([string]$RawPath) {
    if ([string]::IsNullOrWhiteSpace($RawPath) -or $RawPath -eq "/" -or $RawPath -eq "pos" -or $RawPath -eq "pos.html") {
        $RawPath = "index.html"
    }
    $relPath = $RawPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
    $fullPath = Join-Path $RootDirectory $relPath

    if (-not (Test-Path $fullPath -PathType Leaf)) {
        $candidateIndex = Join-Path $RootDirectory "index.html"
        if (Test-Path $candidateIndex -PathType Leaf) {
            $fullPath = $candidateIndex
        }
    }
    return $fullPath
}

function Merge-LegacySingleInvoices {
    try {
        $desktopPaths = @(
            [System.Environment]::GetFolderPath("Desktop"),
            (Join-Path $env:USERPROFILE "OneDrive\Desktop"),
            (Join-Path $env:USERPROFILE "Desktop")
        ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

        $utf8WithBom = New-Object System.Text.UTF8Encoding($true)
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        $invalidChars = '[\/\\:*?"<>|]'

        foreach ($desk in $desktopPaths) {
            $mainFolder = Join-Path $desk "Wazeer-Cashier-Shift-Invoices"
            if (-not (Test-Path $mainFolder)) { continue }

            $legacyFiles = Get-ChildItem -Path $mainFolder -Filter "invoice_*.csv" -File -ErrorAction SilentlyContinue
            if (-not $legacyFiles -or $legacyFiles.Count -eq 0) { continue }

            $legacyArchive = Join-Path (Join-Path $mainFolder "Shift_Invoices_Archive") "Legacy_Single_Invoices"
            if (-not (Test-Path $legacyArchive)) {
                New-Item -ItemType Directory -Path $legacyArchive -Force | Out-Null
            }

            foreach ($file in $legacyFiles) {
                try {
                    $lines = [System.IO.File]::ReadAllLines($file.FullName, [System.Text.Encoding]::UTF8)
                    if (-not $lines -or $lines.Count -lt 2) { continue }

                    $headerLine = $lines[0].TrimStart([char]0xFEFF)
                    $dataLines = @($lines[1..($lines.Count - 1)] | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
                    if ($dataLines.Count -eq 0) { continue }

                    $firstObj = $null
                    try {
                        $parsed = @($headerLine, $dataLines[0]) | ConvertFrom-Csv
                        if ($parsed -and $parsed.Count -gt 0) { $firstObj = $parsed[0] }
                    } catch {}

                    # Resolve Cashier Name
                    $cashierRaw = ""
                    if ($firstObj) {
                        $cashierProp = $firstObj.PSObject.Properties | Where-Object { $_.Name -like "*الكاشير*" -or $_.Name -like "*Cashier*" } | Select-Object -First 1
                        if ($cashierProp) { $cashierRaw = [string]$cashierProp.Value }
                    }
                    $safeCashier = ($cashierRaw -replace $invalidChars, "").Trim() -replace '\s+', '_'
                    if ([string]::IsNullOrWhiteSpace($safeCashier)) { $safeCashier = "Cashier" }

                    # Resolve Business Date (09:00 AM -> 05:00 AM next day)
                    $bizDate = ""
                    if ($firstObj) {
                        $dtProp = $firstObj.PSObject.Properties | Where-Object { $_.Name -like "*التاريخ*" -or $_.Name -like "*Date*" } | Select-Object -First 1
                        if ($dtProp -and -not [string]::IsNullOrWhiteSpace([string]$dtProp.Value)) {
                            $parsedDt = [datetime]::MinValue
                            if ([datetime]::TryParse([string]$dtProp.Value, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::None, [ref]$parsedDt)) {
                                if ($parsedDt.Hour -lt 9) { $parsedDt = $parsedDt.AddDays(-1) }
                                $bizDate = $parsedDt.ToString("yyyy-MM-dd")
                            }
                        }
                    }
                    if ([string]::IsNullOrWhiteSpace($bizDate)) {
                        if ($file.Name -match '(\d{4}-\d{2}-\d{2})') {
                            $bizDate = $Matches[1]
                        } else {
                            $dtFallback = $file.LastWriteTime
                            if ($dtFallback.Hour -lt 9) { $dtFallback = $dtFallback.AddDays(-1) }
                            $bizDate = $dtFallback.ToString("yyyy-MM-dd")
                        }
                    }

                    # Invoice ID for deduplication
                    $invId = ""
                    if ($firstObj) {
                        $invProp = $firstObj.PSObject.Properties | Where-Object { $_.Name -like "*رقم الفاتورة*" -or $_.Name -like "*Invoice*" } | Select-Object -First 1
                        if ($invProp) { $invId = [string]$invProp.Value }
                    }

                    $targetFile = Join-Path $mainFolder ("{0}_{1}.csv" -f $bizDate, $safeCashier)
                    $alreadyExists = $false
                    if ((Test-Path $targetFile) -and -not [string]::IsNullOrWhiteSpace($invId)) {
                        $existingText = [System.IO.File]::ReadAllText($targetFile, [System.Text.Encoding]::UTF8)
                        if ($existingText.Contains('"' + $invId + '"')) {
                            $alreadyExists = $true
                        }
                    }

                    if (-not $alreadyExists) {
                        $rowsBlock = ($dataLines -join "`r`n") + "`r`n"
                        if (Test-Path $targetFile) {
                            [System.IO.File]::AppendAllText($targetFile, $rowsBlock, $utf8NoBom)
                        } else {
                            [System.IO.File]::WriteAllText($targetFile, $headerLine + "`r`n" + $rowsBlock, $utf8WithBom)
                        }
                    }

                    $archiveDest = Join-Path $legacyArchive $file.Name
                    Move-Item -Path $file.FullName -Destination $archiveDest -Force -ErrorAction SilentlyContinue
                } catch {}
            }
        }
    } catch {}
}

function Get-LocalInvoicesPayload {
    $respData = @{ success = $true; count = 0; orders = @() }
    try {
        $desktopPaths = @(
            [System.Environment]::GetFolderPath("Desktop"),
            (Join-Path $env:USERPROFILE "OneDrive\Desktop"),
            (Join-Path $env:USERPROFILE "Desktop")
        ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

        $cutoff = (Get-Date).AddDays(-7)
        $orderMap = @{}
        $orderList = New-Object System.Collections.ArrayList

        foreach ($desk in $desktopPaths) {
            $mainFolder = Join-Path $desk "Wazeer-Cashier-Shift-Invoices"
            if (-not (Test-Path $mainFolder)) { continue }

            $csvFiles = Get-ChildItem -Path $mainFolder -Filter "*.csv" -File -ErrorAction SilentlyContinue |
                Where-Object {
                    $_.LastWriteTime -ge $cutoff -and
                    $_.Name -notlike "*_Summary.csv" -and
                    $_.Name -notlike "shift_*.csv"
                }

            foreach ($f in $csvFiles) {
                try {
                    $rawText = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
                    if ([string]::IsNullOrWhiteSpace($rawText)) { continue }
                    $rows = $rawText | ConvertFrom-Csv
                    foreach ($r in $rows) {
                        $invId = ""
                        $pInv = $r.PSObject.Properties | Where-Object { $_.Name -like "*رقم الفاتورة*" -or $_.Name -like "*Invoice*" } | Select-Object -First 1
                        if ($pInv) { $invId = ([string]$pInv.Value).Trim() }
                        if ([string]::IsNullOrWhiteSpace($invId) -or $invId -eq "===") { continue }

                        $getCol = {
                            param($patterns)
                            foreach ($pat in $patterns) {
                                $prop = $r.PSObject.Properties | Where-Object { $_.Name -like $pat } | Select-Object -First 1
                                if ($prop -and -not [string]::IsNullOrWhiteSpace([string]$prop.Value)) {
                                    return ([string]$prop.Value).Trim()
                                }
                            }
                            return ""
                        }

                        if (-not $orderMap.ContainsKey($invId)) {
                            $subVal = 0.0; [double]::TryParse((& $getCol @("*المجموع الفرعي*", "*Subtotal*")), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$subVal) | Out-Null
                            $discVal = 0.0; [double]::TryParse((& $getCol @("*الخصم*", "*Discount*")), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$discVal) | Out-Null
                            $vatVal = 0.0; [double]::TryParse((& $getCol @("*ضريبة القيمة المضافة*", "*VAT*")), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$vatVal) | Out-Null
                            $totVal = 0.0; [double]::TryParse((& $getCol @("*الصافي الإجمالي*", "*Total*")), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$totVal) | Out-Null

                            $entry = @{
                                id             = $invId
                                dateTime       = (& $getCol @("*التاريخ*", "*Date*"))
                                branch         = (& $getCol @("*الفرع*", "*Branch*"))
                                cashier        = (& $getCol @("*الكاشير*", "*Cashier*"))
                                customerName   = (& $getCol @("*العميل*", "*Customer*"))
                                orderType      = (& $getCol @("*نوع الطلب*", "*Type*"))
                                payMethodLabel = (& $getCol @("*طريقة الدفع*", "*Payment*"))
                                subtotal       = $subVal
                                discountAmount = $discVal
                                taxAmount      = $vatVal
                                total          = $totVal
                                items          = (New-Object System.Collections.ArrayList)
                            }
                            $orderMap[$invId] = $entry
                            [void]$orderList.Add($entry)
                        }

                        $itemName = (& $getCol @("*الصنف*", "*Item*"))
                        $qtyVal = 1.0; [double]::TryParse((& $getCol @("*الكمية*", "*Qty*")), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$qtyVal) | Out-Null
                        $unitVal = 0.0; [double]::TryParse((& $getCol @("*سعر الوحدة*", "*Unit*")), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$unitVal) | Out-Null
                        if ([string]::IsNullOrWhiteSpace($itemName)) { $itemName = "صنف" }

                        [void]$orderMap[$invId].items.Add(@{
                            nameAr    = $itemName
                            quantity  = if ($qtyVal -gt 0) { $qtyVal } else { 1 }
                            unitPrice = $unitVal
                        })
                    }
                } catch {}
            }
            # Stop after the first Desktop path that had the folder so OneDrive + Desktop don't duplicate
            break
        }

        $respData = @{
            success = $true
            count   = $orderList.Count
            orders  = $orderList
        }
    } catch {
        $respData = @{
            success = $false
            count   = 0
            orders  = @()
            error   = $_.Exception.Message
        }
    }

    return @{
        StatusCode = 200
        Json = ($respData | ConvertTo-Json -Depth 6 -Compress)
    }
}

# Merge any legacy single-invoice CSVs asynchronously in a background runspace so port 8099 binds immediately
try {
    $bgRunspace = [runspacefactory]::CreateRunspace()
    $bgRunspace.Open()
    $bgPs = [powershell]::Create()
    $bgPs.Runspace = $bgRunspace
    [void]$bgPs.AddScript(${function:Merge-LegacySingleInvoices}.ToString())
    [void]$bgPs.BeginInvoke()
} catch {}

# Primary: HttpListener (supports both 127.0.0.1 and localhost if allowed)
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")

$httpStarted = $false
try {
    $listener.Start()
    $httpStarted = $true
} catch {
    try { $listener.Close() } catch {}
    $httpStarted = $false
}

if ($httpStarted) {
    while ($listener.IsListening) {
        try {
            $context = $listener.GetContext()
            $request = $context.Request
            $response = $context.Response

            $response.AddHeader("Access-Control-Allow-Origin", "*")
            $response.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            $response.AddHeader("Access-Control-Allow-Headers", "Content-Type, Authorization")

            if ($request.HttpMethod -eq "OPTIONS") {
                $response.StatusCode = 200
                $response.OutputStream.Close()
                continue
            }

            $rawPath = [System.Uri]::UnescapeDataString($request.Url.LocalPath.TrimStart('/'))

            if ($request.HttpMethod -eq "GET" -and ($rawPath -eq "api/ping" -or $rawPath -eq "ping")) {
                $response.ContentType = "application/json; charset=utf-8"
                $pingBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
                $response.ContentLength64 = $pingBytes.Length
                $response.OutputStream.Write($pingBytes, 0, $pingBytes.Length)
                $response.OutputStream.Close()
                continue
            }

            if ($request.HttpMethod -eq "GET" -and $rawPath -eq "api/app-version") {
                $response.ContentType = "application/json; charset=utf-8"
                $result = Get-AppVersionPayload
                $response.StatusCode = $result.StatusCode
                $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
                $response.ContentLength64 = $jsonBytes.Length
                $response.OutputStream.Write($jsonBytes, 0, $jsonBytes.Length)
                $response.OutputStream.Close()
                continue
            }

            if ($request.HttpMethod -eq "POST" -and $rawPath -eq "api/apply-update") {
                $response.ContentType = "application/json; charset=utf-8"
                $body = ""
                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                try { $body = $reader.ReadToEnd() } finally { $reader.Dispose() }
                $result = Apply-PosAppUpdatePayload $body
                $response.StatusCode = $result.StatusCode
                $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
                $response.ContentLength64 = $jsonBytes.Length
                $response.OutputStream.Write($jsonBytes, 0, $jsonBytes.Length)
                $response.OutputStream.Close()
                continue
            }

            if ($request.HttpMethod -eq "POST" -and $rawPath -eq "api/rollback-update") {
                $response.ContentType = "application/json; charset=utf-8"
                $result = Rollback-PosAppUpdatePayload
                $response.StatusCode = $result.StatusCode
                $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
                $response.ContentLength64 = $jsonBytes.Length
                $response.OutputStream.Write($jsonBytes, 0, $jsonBytes.Length)
                $response.OutputStream.Close()
                continue
            }

            if ($request.HttpMethod -eq "GET" -and ($rawPath -eq "api/list-local-invoices" -or $rawPath -eq "list-local-invoices")) {
                $response.ContentType = "application/json; charset=utf-8"
                $result = Get-LocalInvoicesPayload
                $response.StatusCode = $result.StatusCode
                $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
                $response.ContentLength64 = $jsonBytes.Length
                $response.OutputStream.Write($jsonBytes, 0, $jsonBytes.Length)
                $response.OutputStream.Close()
                continue
            }

            if ($request.HttpMethod -eq "POST" -and ($rawPath -eq "api/save-invoice" -or $rawPath -eq "save-invoice")) {
                $response.ContentType = "application/json; charset=utf-8"
                $body = ""
                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                try { $body = $reader.ReadToEnd() } finally { $reader.Dispose() }
                $result = Save-PosInvoicePayload $body
                $response.StatusCode = $result.StatusCode
                $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
                $response.ContentLength64 = $jsonBytes.Length
                $response.OutputStream.Write($jsonBytes, 0, $jsonBytes.Length)
                $response.OutputStream.Close()
                continue
            }

            $fullPath = Resolve-PosStaticFile $rawPath
            if (Test-Path $fullPath -PathType Leaf) {
                $response.ContentType = Get-PosMimeType $fullPath
                $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                $response.AddHeader("Cache-Control", "no-cache, no-store, must-revalidate")
                $response.AddHeader("Pragma", "no-cache")
                $response.AddHeader("Expires", "0")
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $response.StatusCode = 404
                $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
            }
            $response.OutputStream.Close()
        } catch {
            # Keep server alive on socket exceptions
        }
    }
    exit 0
}

# Fallback: TcpListener (works on ANY Windows PC without admin rights or http.sys URL ACLs)
try {
    $tcpListener = [System.Net.Sockets.TcpListener]::Create($Port)
    $tcpListener.Start()
} catch {
    try {
        $tcpListener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
        $tcpListener.Start()
    } catch {
        exit 1
    }
}

while ($true) {
    $client = $null
    try {
        $client = $tcpListener.AcceptTcpClient()
        $stream = $client.GetStream()
        $stream.ReadTimeout = 5000

        $buffer = New-Object byte[] 65536
        $ms = New-Object System.IO.MemoryStream
        $headerEnd = -1
        $contentLength = 0

        while ($true) {
            $read = $stream.Read($buffer, 0, $buffer.Length)
            if ($read -le 0) { break }
            $ms.Write($buffer, 0, $read)
            $allBytes = $ms.ToArray()
            $textSoFar = [System.Text.Encoding]::ASCII.GetString($allBytes)
            $idx = $textSoFar.IndexOf("`r`n`r`n")
            if ($idx -ge 0) {
                $headerEnd = $idx + 4
                $headerBlock = $textSoFar.Substring(0, $idx)
                if ($headerBlock -match "(?im)^Content-Length:\s*(\d+)") {
                    $contentLength = [int]$matches[1]
                }
                while (($ms.Length - $headerEnd) -lt $contentLength) {
                    $more = $stream.Read($buffer, 0, $buffer.Length)
                    if ($more -le 0) { break }
                    $ms.Write($buffer, 0, $more)
                }
                break
            }
        }

        $reqBytes = $ms.ToArray()
        $ms.Dispose()
        if ($headerEnd -lt 0) {
            $client.Close()
            continue
        }

        $headerText = [System.Text.Encoding]::ASCII.GetString($reqBytes, 0, $headerEnd - 4)
        $firstLine = ($headerText -split "`r`n")[0]
        $parts = $firstLine -split "\s+"
        $method = if ($parts.Count -ge 1) { $parts[0].ToUpper() } else { "GET" }
        $rawTarget = if ($parts.Count -ge 2) { $parts[1] } else { "/" }
        $qIdx = $rawTarget.IndexOf('?')
        if ($qIdx -ge 0) { $rawTarget = $rawTarget.Substring(0, $qIdx) }
        $rawPath = [System.Uri]::UnescapeDataString($rawTarget.TrimStart('/'))

        $corsHeaders = "Access-Control-Allow-Origin: *`r`nAccess-Control-Allow-Methods: GET, POST, OPTIONS`r`nAccess-Control-Allow-Headers: Content-Type, Authorization`r`nConnection: close`r`n"

        if ($method -eq "OPTIONS") {
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`n${corsHeaders}Content-Length: 0`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $client.Close()
            continue
        }

        if ($method -eq "GET" -and ($rawPath -eq "api/ping" -or $rawPath -eq "ping")) {
            $pingBytes = [System.Text.Encoding]::UTF8.GetBytes('{"ok":true}')
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`n${corsHeaders}Content-Type: application/json; charset=utf-8`r`nContent-Length: $($pingBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($pingBytes, 0, $pingBytes.Length)
            $client.Close()
            continue
        }

        if ($method -eq "GET" -and $rawPath -eq "api/app-version") {
            $result = Get-AppVersionPayload
            $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`n${corsHeaders}Content-Type: application/json; charset=utf-8`r`nContent-Length: $($jsonBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($jsonBytes, 0, $jsonBytes.Length)
            $client.Close()
            continue
        }

        if ($method -eq "POST" -and $rawPath -eq "api/apply-update") {
            $bodyLen = [Math]::Min($contentLength, $reqBytes.Length - $headerEnd)
            $body = if ($bodyLen -gt 0) { [System.Text.Encoding]::UTF8.GetString($reqBytes, $headerEnd, $bodyLen) } else { "" }
            $result = Apply-PosAppUpdatePayload $body
            $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
            $statusText = if ($result.StatusCode -eq 200) { "200 OK" } else { "400 Bad Request" }
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $statusText`r`n${corsHeaders}Content-Type: application/json; charset=utf-8`r`nContent-Length: $($jsonBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($jsonBytes, 0, $jsonBytes.Length)
            $client.Close()
            continue
        }

        if ($method -eq "POST" -and $rawPath -eq "api/rollback-update") {
            $result = Rollback-PosAppUpdatePayload
            $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
            $statusText = if ($result.StatusCode -eq 200) { "200 OK" } else { "400 Bad Request" }
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $statusText`r`n${corsHeaders}Content-Type: application/json; charset=utf-8`r`nContent-Length: $($jsonBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($jsonBytes, 0, $jsonBytes.Length)
            $client.Close()
            continue
        }

        if ($method -eq "GET" -and ($rawPath -eq "api/list-local-invoices" -or $rawPath -eq "list-local-invoices")) {
            $result = Get-LocalInvoicesPayload
            $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`n${corsHeaders}Content-Type: application/json; charset=utf-8`r`nContent-Length: $($jsonBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($jsonBytes, 0, $jsonBytes.Length)
            $client.Close()
            continue
        }

        if ($method -eq "POST" -and ($rawPath -eq "api/save-invoice" -or $rawPath -eq "save-invoice")) {
            $bodyLen = [Math]::Min($contentLength, $reqBytes.Length - $headerEnd)
            $body = if ($bodyLen -gt 0) { [System.Text.Encoding]::UTF8.GetString($reqBytes, $headerEnd, $bodyLen) } else { "" }
            $result = Save-PosInvoicePayload $body
            $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($result.Json)
            $statusText = if ($result.StatusCode -eq 200) { "200 OK" } else { "500 Internal Server Error" }
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $statusText`r`n${corsHeaders}Content-Type: application/json; charset=utf-8`r`nContent-Length: $($jsonBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($jsonBytes, 0, $jsonBytes.Length)
            $client.Close()
            continue
        }

        $fullPath = Resolve-PosStaticFile $rawPath
        if (Test-Path $fullPath -PathType Leaf) {
            $mime = Get-PosMimeType $fullPath
            $bytes = [System.IO.File]::ReadAllBytes($fullPath)
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`n${corsHeaders}Content-Type: $mime`r`nCache-Control: no-cache, no-store, must-revalidate`r`nPragma: no-cache`r`nExpires: 0`r`nContent-Length: $($bytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($bytes, 0, $bytes.Length)
        } else {
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $hdr = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 404 Not Found`r`n${corsHeaders}Content-Type: text/plain; charset=utf-8`r`nContent-Length: $($errBytes.Length)`r`n`r`n")
            $stream.Write($hdr, 0, $hdr.Length)
            $stream.Write($errBytes, 0, $errBytes.Length)
        }
        $client.Close()
    } catch {
        if ($client) { try { $client.Close() } catch {} }
    }
}
