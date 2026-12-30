#!/bin/bash
set -e

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
BACKEND="$SCRIPT_DIR/backend"
FRONTEND="$SCRIPT_DIR/frontend"
VENV="$BACKEND/labook_env"

echo ""
echo "  LaBook"
echo "  ------"
echo "  [1/2] Starting backend..."

PYTHON_VENV="$VENV/bin/python3"

command -v npm >/dev/null || { echo "  Node.js (with npm) is required: https://nodejs.org"; exit 1; }
if (echo >/dev/tcp/127.0.0.1/8080) 2>/dev/null; then
  echo "  Port 8080 is already in use (another LaBook running?). Stop it and try again."; exit 1
fi

if [ ! -f "$PYTHON_VENV" ]; then
  command -v python3 >/dev/null && python3 -c 'import sys; sys.exit(sys.version_info < (3, 11))' \
    || { echo "  Python 3.11 or newer is required: https://www.python.org"; exit 1; }
  echo "  Creating environment..."
  # A half-built environment would be skipped on the next start and fail with "ModuleNotFoundError": remove it on any error.
  { python3 -m venv "$VENV" && "$VENV/bin/pip" install -q -r "$BACKEND/requirements.txt"; } \
    || { rm -rf "$VENV"; echo "  Could not set up the Python environment (internet needed for the first start)."; exit 1; }
fi

echo "  Using: $($PYTHON_VENV --version)"

MOBILE_SCANNING=$("$PYTHON_VENV" -c "
import json, os
from pathlib import Path
p = Path(os.environ.get('LABOOK_HOME') or '$BACKEND') / 'labook.config.json'
print('1' if p.exists() and json.loads(p.read_text()).get('mobile_scanning_enabled') else '0')
" 2>/dev/null || echo "0")
# Secure mode (sidebar checkbox): the phone talks to the backend itself (HTTPS 8443) instead of the dev server.
SECURE=$("$PYTHON_VENV" -c "
import json, os
from pathlib import Path
p = Path(os.environ.get('LABOOK_HOME') or '$BACKEND') / 'labook.config.json'
print('1' if p.exists() and json.loads(p.read_text()).get('phone_secure') else '0')
" 2>/dev/null || echo "0")

cd "$BACKEND"
# Bound to all interfaces so Shared Inventory (host/client roles) can reach
# this backend over the LAN. The wider bind alone doesn't expose anything:
# every route still rejects non-loopback requests in-app (see main.py's
# lan_lockdown_middleware), except /api/inventory*/api/stocks* when you've
# explicitly turned on Shared Inventory hosting (backend/lab_share.py).
if [ "$MOBILE_SCANNING" = "1" ] && [ "$SECURE" = "1" ]; then
  # Secure mode: the backend serves the built UI and the phone listener itself (no auto-reload).
  (cd "$FRONTEND" && { [ -d node_modules ] || npm install --silent; } && npm run build)
  "$PYTHON_VENV" main.py &
else
  "$PYTHON_VENV" -m uvicorn main:app --host 0.0.0.0 --port 8080 --reload &
fi
BACKEND_PID=$!
sleep 2
kill -0 $BACKEND_PID 2>/dev/null || { echo "  Backend failed to start (see message above)"; exit 1; }
echo "  Backend ready on port 8080 (PID $BACKEND_PID)"

echo "  [2/2] Starting frontend..."
cd "$FRONTEND"

if [ ! -d "node_modules" ]; then
  npm install --silent
fi

LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')

# Mobile scanning (phone access for barcode scanning etc.) is opt-in — off by
# default so LaBook never touches HTTPS/certificates unless you actually want
# phone access. Toggle it in the Sidebar under "Shared Inventory"; the change
# takes effect on the next start.sh run.
echo ""
echo "  Frontend: http://localhost:5173"
echo "  Backend:  http://localhost:8080"
if [ "$MOBILE_SCANNING" = "1" ] && [ "$SECURE" = "1" ]; then
  echo ""
  echo "  Phone (secure mode): scan the QR code in the sidebar (same WiFi)."
  echo "  macOS: Python must be allowed in the firewall (Allow incoming connections)."
elif [ "$MOBILE_SCANNING" = "1" ] && [ -n "$LAN_IP" ]; then
  echo ""
  echo "  On your phone (same WiFi): https://$LAN_IP:5174"
  echo "  (accept the one-time self-signed certificate warning — needed"
  echo "  for camera access, e.g. barcode scanning)"
elif [ "$MOBILE_SCANNING" != "1" ]; then
  echo ""
  echo "  Phone/mobile scanning is off. Enable it in the Sidebar under"
  echo "  'Shared Inventory' and restart LaBook to use it."
fi
echo "  Ctrl+C to stop"
echo ""

if [ "$MOBILE_SCANNING" = "1" ] && [ "$SECURE" != "1" ]; then
  # Two frontend instances: plain HTTP on 5173 for localhost (no cert, no
  # warning — browsers already trust localhost), self-signed HTTPS on 5174
  # for LAN/phone access (needed for camera access). See vite.config.js.
  # LABOOK_LAN=1 makes Vite reachable from the phone (it listens on localhost only otherwise).
  LABOOK_HTTPS=1 LABOOK_LAN=1 npm run dev -- --port 5174 &
  LAN_PID=$!
  trap "kill $BACKEND_PID $LAN_PID; exit" INT
else
  trap "kill $BACKEND_PID; exit" INT
fi
npm run dev
