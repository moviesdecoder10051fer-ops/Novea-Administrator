param(
    [switch]$Install,
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RootDir

Write-Host "==> Checking required local dependencies..." -ForegroundColor Cyan
foreach ($cmd in @("python", "uv", "node", "npm.cmd")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Error "Required command '$cmd' not found in PATH."
        exit 1
    }
}

# Configure WeasyPrint native DLL directory on Windows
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
            Write-Host "    Configured WEASYPRINT_DLL_DIRECTORIES=$dir" -ForegroundColor Gray
            break
        }
    }
}

if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Write-Host "==> Creating .env from .env.example..." -ForegroundColor Cyan
    Copy-Item ".env.example" ".env"
}

if (-not (Test-Path "frontend\.env.local")) {
    Write-Host "==> Creating frontend\.env.local for local development..." -ForegroundColor Cyan
    @(
        "NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1"
        "INTERNAL_API_URL=http://127.0.0.1:8000/api/v1"
    ) | Set-Content "frontend\.env.local" -Encoding UTF8
}

Write-Host "==> Installing backend dependencies (uv sync)..." -ForegroundColor Cyan
if (-not (Test-Path "backend\.venv") -or $Install) {
    Push-Location "backend"
    try {
        uv sync --frozen --no-install-project
    } finally {
        Pop-Location
    }
} else {
    Write-Host "    backend\.venv already present (pass -Install to re-sync)." -ForegroundColor Gray
}

Write-Host "==> Installing frontend dependencies (npm ci)..." -ForegroundColor Cyan
if (-not (Test-Path "frontend\node_modules") -or $Install) {
    Push-Location "frontend"
    try {
        npm.cmd ci
    } finally {
        Pop-Location
    }
} else {
    Write-Host "    frontend\node_modules already present (pass -Install to re-install)." -ForegroundColor Gray
}

Write-Host "==> Running Django system check & local SQLite migrations..." -ForegroundColor Cyan
Push-Location "backend"
try {
    uv run python manage.py check
    uv run python manage.py migrate --noinput
} finally {
    Pop-Location
}

if (-not $SkipBuild -and ((-not (Test-Path "frontend\.next")) -or $Install)) {
    Write-Host "==> Building frontend production bundle..." -ForegroundColor Cyan
    Push-Location "frontend"
    try {
        npm.cmd run build
    } finally {
        Pop-Location
    }
}

New-Item -ItemType Directory -Force -Path (Join-Path $RootDir "logs") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $RootDir ".pids") | Out-Null

Write-Host "==> Windows local setup complete. Run .\scripts\start-local.ps1 to start." -ForegroundColor Green
