$ErrorActionPreference = "SilentlyContinue"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$PidDir = Join-Path $RootDir ".pids"

foreach ($name in @("backend", "frontend")) {
    $pidFile = Join-Path $PidDir "$name.pid"
    if (Test-Path $pidFile) {
        $procId = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
        if ($procId -match "^\d+$") {
            Write-Host "==> Stopping $name (PID $procId)..." -ForegroundColor Cyan
            cmd.exe /c "taskkill /T /F /PID $procId >nul 2>&1"
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}

foreach ($port in @(8000, 3000)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            Write-Host "==> Stopping listener on port $port (PID $($c.OwningProcess))..." -ForegroundColor Yellow
            cmd.exe /c "taskkill /T /F /PID $($c.OwningProcess) >nul 2>&1"
        }
    }
}

Write-Host "==> All local servers stopped." -ForegroundColor Green
