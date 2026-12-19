# LaBook start script for Windows (PowerShell). UNTESTED on Windows.
# Mirrors start.sh without phone scanning / LAN mode: backend and UI listen on this PC only.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$venv = Join-Path $root 'backend\labook_env'
$py = Join-Path $venv 'Scripts\python.exe'

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Node.js (with npm) is required: https://nodejs.org' }
if (-not (Test-Path $py)) {
  if (-not (Get-Command py -ErrorAction SilentlyContinue)) { throw 'Python 3.11 or newer is required: https://www.python.org' }
  & py -3 -m venv $venv
  & $py -m pip install -q -r (Join-Path $root 'backend\requirements.txt')
  if ($LASTEXITCODE -ne 0) { Remove-Item -Recurse -Force $venv; throw 'Could not set up the Python environment (internet needed for the first start).' }
}

$backend = Start-Process -PassThru -NoNewWindow -FilePath $py -WorkingDirectory (Join-Path $root 'backend') `
  -ArgumentList '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8080'
try {
  Set-Location (Join-Path $root 'frontend')
  if (-not (Test-Path node_modules)) { npm install --silent }
  Write-Host 'Frontend: http://localhost:5173   (Ctrl+C to stop)'
  npm run dev
} finally {
  Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue
}
