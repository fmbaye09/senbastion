param(
  [int]$Port = 8000
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path "frontend\dist\index.html")) {
  Write-Host "Construction du frontend SENbastion..."
  Push-Location frontend
  if (-not (Test-Path "node_modules")) { npm install }
  npm run build
  Pop-Location
}

Write-Host "Démarrage de SENbastion sur http://127.0.0.1:$Port"
& ".venv\Scripts\python.exe" -m uvicorn backend.main:app --host 127.0.0.1 --port $Port
