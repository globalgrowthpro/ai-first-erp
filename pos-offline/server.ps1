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

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")

try {
    $listener.Start()
} catch {
    # Port already active or another instance listening
    exit 0
}

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        # Add CORS Headers for local terminal integration
        $response.AddHeader("Access-Control-Allow-Origin", "*")
        $response.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        $response.AddHeader("Access-Control-Allow-Headers", "Content-Type, Authorization")

        # Handle CORS Preflight
        if ($request.HttpMethod -eq "OPTIONS") {
            $response.StatusCode = 200
            $response.OutputStream.Close()
            continue
        }

        $rawPath = [System.Uri]::UnescapeDataString($request.Url.LocalPath.TrimStart('/'))

        # =========================================================================
        # API ENDPOINT: /api/save-invoice
        # Automatically saves invoices and shift reports directly into Desktop:
        # Wazeer-Cashier-Shift-Invoices
        # =========================================================================
        if ($request.HttpMethod -eq "POST" -and ($rawPath -eq "api/save-invoice" -or $rawPath -eq "save-invoice")) {
            $response.ContentType = "application/json; charset=utf-8"
            $body = ""
            using ($reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)) {
                $body = $reader.ReadToEnd()
            }

            $respData = @{ success = $false }
            try {
                $payload = $body | ConvertFrom-Json
                $filename = [string]$payload.filename
                if ([string]::IsNullOrWhiteSpace($filename)) {
                    $filename = "invoice_" + (Get-Date -Format "yyyyMMdd_HHmmss") + ".csv"
                }
                $filename = [System.IO.Path]::GetFileName($filename)

                # Locate all valid Desktop directories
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
                    } else {
                        # Write with UTF-8 BOM so Excel opens Arabic text in perfect alignment
                        $contentStr = [string]$payload.content
                        $utf8WithBom = New-Object System.Text.UTF8Encoding($true)
                        [System.IO.File]::WriteAllText($targetFile, $contentStr, $utf8WithBom)
                    }
                    $writtenFiles += $targetFile

                    # If shift report, create an archive backup copy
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
                $response.StatusCode = 200
            } catch {
                $respData = @{
                    success = $false
                    error = $_.Exception.Message
                }
                $response.StatusCode = 500
            }

            $outJson = $respData | ConvertTo-Json -Compress
            $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes($outJson)
            $response.ContentLength64 = $jsonBytes.Length
            $response.OutputStream.Write($jsonBytes, 0, $jsonBytes.Length)
            $response.OutputStream.Close()
            continue
        }

        if ([string]::IsNullOrWhiteSpace($rawPath) -or $rawPath -eq "/" -or $rawPath -eq "pos" -or $rawPath -eq "pos.html") {
            $rawPath = "index.html"
        }

        $relPath = $rawPath.Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        $fullPath = Join-Path $RootDirectory $relPath

        # If static file not found, fallback to index.html (SPA Fallback - never 404 on app)
        if (-not (Test-Path $fullPath -PathType Leaf)) {
            $candidateIndex = Join-Path $RootDirectory "index.html"
            if (Test-Path $candidateIndex -PathType Leaf) {
                $fullPath = $candidateIndex
            }
        }

        if (Test-Path $fullPath -PathType Leaf) {
            $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
            switch ($ext) {
                ".html" { $response.ContentType = "text/html; charset=utf-8" }
                ".htm"  { $response.ContentType = "text/html; charset=utf-8" }
                ".js"   { $response.ContentType = "application/javascript; charset=utf-8" }
                ".css"  { $response.ContentType = "text/css; charset=utf-8" }
                ".json" { $response.ContentType = "application/json; charset=utf-8" }
                ".png"  { $response.ContentType = "image/png" }
                ".jpg"  { $response.ContentType = "image/jpeg" }
                ".jpeg" { $response.ContentType = "image/jpeg" }
                ".ico"  { $response.ContentType = "image/x-icon" }
                ".svg"  { $response.ContentType = "image/svg+xml" }
                ".woff2"{ $response.ContentType = "font/woff2" }
                default { $response.ContentType = "application/octet-stream" }
            }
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
