# LaBook start script for Windows (PowerShell). UNTESTED on Windows.
# Mirrors start.sh without phone scanning / LAN mode: backend and UI listen on this PC only.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$venv = Join-Path $root 'backend\labook_env'
$py = Join-Path $venv 'Scripts\python.exe'

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Node.js (with npm) is required: https://nodejs.org' }
if (Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue) {
  throw 'Port 8080 is already in use (another LaBook running?). Stop it and try again.'
}
if (-not (Test-Path $py)) {
  if (-not (Get-Command py -ErrorAction SilentlyContinue)) { throw 'Python 3.11 or newer is required: https://www.python.org' }
  & py -3 -c 'import sys; sys.exit(sys.version_info < (3, 11))'
  if ($LASTEXITCODE -ne 0) { throw 'Python 3.11 or newer is required: https://www.python.org' }
  & py -3 -m venv $venv
  & $py -m pip install -q -r (Join-Path $root 'backend\requirements.txt')
  if ($LASTEXITCODE -ne 0) { Remove-Item -Recurse -Force $venv; throw 'Could not set up the Python environment (internet needed for the first start).' }
}

$backend = Start-Process -PassThru -NoNewWindow -FilePath $py -WorkingDirectory (Join-Path $root 'backend') `
  -ArgumentList '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8080'
Push-Location (Join-Path $root 'frontend')  # Pop-Location below: the caller's shell stays where it was
try {
  Start-Sleep 2
  if ($backend.HasExited) { throw 'Backend failed to start (see message above).' }
  if (-not (Test-Path node_modules)) { npm install --silent }
  Write-Host 'Frontend: http://localhost:5173   (Ctrl+C to stop)'
  npm run dev
} finally {
  Pop-Location
  Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue
}
