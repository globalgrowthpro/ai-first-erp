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

        $rawPath = [System.Uri]::UnescapeDataString($request.Url.LocalPath.TrimStart('/'))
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
