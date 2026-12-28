param(
    [switch]$Dev,
    [switch]$NoOpen
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$PidDir = Join-Path $RootDir ".pids"
$LogDir = Join-Path $RootDir "logs"
New-Item -ItemType Directory -Force -Path $PidDir, $LogDir | Out-Null

if (-not $env:WEASYPRINT_DLL_DIRECTORIES) {
    $candidates = @(
        "C:\Program Files\GTK3-Runtime Win64\bin",
        "C:\msys64\mingw64\bin",
        "C:\msys64\ucrt64\bin",
        "C:\Program Files\Tesseract-OCR"
    )
    foreach ($dir in $candidates) {
        if (Test-Path (Join-Path $dir "libgobject-2.0-0.dll")) {
            $env:WEASYPRINT_DLL_DIRECTORIES = $dir
            break
        }
    }
}

function Test-PortListening([int]$Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return $null -ne $conn
}

if (-not (Test-PortListening 8000)) {
    Write-Host "==> Starting Django backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
    $backendPython = Join-Path $RootDir "backend\.venv\Scripts\python.exe"
    if (-not (Test-Path $backendPython)) {
        Write-Error "Backend venv not found. Run .\scripts\setup-local.ps1 first."
        exit 1
    }
    $bp = Start-Process -FilePath $backendPython `
        -ArgumentList "manage.py", "runserver", "127.0.0.1:8000" `
        -WorkingDirectory (Join-Path $RootDir "backend") `
        -RedirectStandardOutput (Join-Path $LogDir "backend.log") `
        -RedirectStandardError (Join-Path $LogDir "backend.err.log") `
        -WindowStyle Hidden `
        -PassThru
    $bp.Id | Set-Content (Join-Path $PidDir "backend.pid")
} else {
    Write-Host "==> Port 8000 already listening." -ForegroundColor Yellow
}

if (-not (Test-PortListening 3000)) {
    Write-Host "==> Starting Next.js frontend on http://localhost:3000 ..." -ForegroundColor Cyan
    $nextMode = if ($Dev -or -not (Test-Path (Join-Path $RootDir "frontend\.next"))) { "dev" } else { "start" }
    $fp = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm.cmd run $nextMode -- -p 3000" `
        -WorkingDirectory (Join-Path $RootDir "frontend") `
        -RedirectStandardOutput (Join-Path $LogDir "frontend.log") `
        -RedirectStandardError (Join-Path $LogDir "frontend.err.log") `
        -WindowStyle Hidden `
        -PassThru
    $fp.Id | Set-Content (Join-Path $PidDir "frontend.pid")
} else {
    Write-Host "==> Port 3000 already listening." -ForegroundColor Yellow
}

Write-Host "==> Waiting for services to become healthy..." -ForegroundColor Cyan
$backendHealthy = $false
for ($i = 0; $i -lt 30; $i++) {
    try {
        $resp = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/v1/health/" -UseBasicParsing -TimeoutSec 2
        if ($resp.StatusCode -eq 200) { $backendHealthy = $true; break }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $backendHealthy) {
    Write-Error "Backend failed health check. See $LogDir\backend.err.log"
    exit 1
}

$frontendHealthy = $false
for ($i = 0; $i -lt 30; $i++) {
    try {
        $resp = Invoke-WebRequest -Uri "http://localhost:3000/login" -UseBasicParsing -TimeoutSec 2
        if ($resp.StatusCode -eq 200) { $frontendHealthy = $true; break }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $frontendHealthy) {
    Write-Error "Frontend failed health check. See $LogDir\frontend.err.log"
    exit 1
}

Write-Host "==> Both services are healthy!" -ForegroundColor Green
Write-Host "    Frontend: http://localhost:3000"
Write-Host "    Backend:  http://127.0.0.1:8000/api/v1/health/"

if (-not $NoOpen) {
    Start-Process "http://localhost:3000"
}
