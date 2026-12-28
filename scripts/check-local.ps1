$ErrorActionPreference = "Stop"

Write-Host "==> Checking VMCH local services..." -ForegroundColor Cyan

try {
    $b = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/v1/health/" -UseBasicParsing -TimeoutSec 3
    Write-Host "  [OK] Backend API reachable: $($b.Content)" -ForegroundColor Green
} catch {
    Write-Host "  [DOWN] Backend API not reachable at http://127.0.0.1:8000/api/v1/health/" -ForegroundColor Red
    exit 1
}

foreach ($url in @("http://localhost:3000/login", "http://127.0.0.1:3000/login")) {
    try {
        $f = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
        Write-Host "  [OK] Frontend reachable at $url (HTTP $($f.StatusCode))" -ForegroundColor Green
    } catch {
        Write-Host "  [DOWN] Frontend not reachable at $url" -ForegroundColor Red
        exit 1
    }
}
