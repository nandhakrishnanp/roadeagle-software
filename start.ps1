# RoadEagle dev launcher
# Starts backend (FastAPI/Uvicorn on 8000) and frontend (Next.js on 3001)
# in separate PowerShell windows. Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File .\start.ps1

$ErrorActionPreference = "Continue"

$root = $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

if (-not (Test-Path $backend)) { Write-Host "Backend folder not found: $backend" -ForegroundColor Red; exit 1 }
if (-not (Test-Path $frontend)) { Write-Host "Frontend folder not found: $frontend" -ForegroundColor Red; exit 1 }

# --- Free ports 8000 (backend) and 3001 (frontend) if anything is listening ---
foreach ($port in @(8000, 3001)) {
    $owners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($ownerPid in $owners) {
        Write-Host "Freeing port $port (stopping PID $ownerPid)"
        Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
    }
}
Start-Sleep -Seconds 1

# --- Backend: prefer the venv python if present, else system python ---
$python = Join-Path $backend ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) { $python = "python" }

Write-Host "Starting backend  -> http://127.0.0.1:8000  (docs: /api/v1/docs)"
Start-Process powershell -WorkingDirectory $backend -ArgumentList `
    "-NoExit", "-Command",
    "`$host.UI.RawUI.WindowTitle = 'RoadEagle Backend (8000)'; & '$python' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

# --- Frontend: Next.js dev server pinned to 3001 ---
Write-Host "Starting frontend -> http://localhost:3001"
Start-Process powershell -WorkingDirectory $frontend -ArgumentList `
    "-NoExit", "-Command",
    "`$host.UI.RawUI.WindowTitle = 'RoadEagle Frontend (3001)'; npm run dev -- -p 3001"

Write-Host ""
Write-Host "Both started in separate windows. Frontend: http://localhost:3001" -ForegroundColor Green
Write-Host "Close a server with Ctrl+C in its window." -ForegroundColor DarkGray
