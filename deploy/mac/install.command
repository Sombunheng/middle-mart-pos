#!/bin/bash
# ------------------------------------------------------------------
#  Middle Mart POS - set up this Mac so the POS starts by itself.
#  Double-click this file. Run it again after updating the code.
# ------------------------------------------------------------------
set -euo pipefail
cd "$(dirname "$0")/../.."
ROOT="$(pwd)"
LABEL="com.middlemart.pos"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOGS="$HOME/Library/Logs/MiddleMartPOS"
PORT=8000
URL="http://localhost:$PORT"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

fail() { echo; echo "!! $1"; echo; read -n 1 -s -r -p "Press any key to close."; exit 1; }
trap 'fail "Setup stopped because of an error (see above)."' ERR

echo "== 1/6 Checking the database"
if ! nc -z localhost 5432 2>/dev/null; then
  if command -v brew >/dev/null && brew list postgresql@17 >/dev/null 2>&1; then
    brew services start postgresql@17
    sleep 3
  fi
  nc -z localhost 5432 2>/dev/null || fail "PostgreSQL is not running. Install PostgreSQL 17 first."
fi
[ -f backend/.env ] || fail "backend/.env is missing. Copy backend/.env.example to backend/.env and fill it in."

echo "== 2/6 Installing backend packages"
[ -x backend/venv/bin/python ] || python3 -m venv backend/venv
backend/venv/bin/pip install -q -r backend/requirements.txt

echo "== 3/6 Updating the database tables"
(cd backend && venv/bin/python -m alembic upgrade head)

echo "== 4/6 Building the app"
command -v npm >/dev/null || fail "Node.js is not installed (needed once, to build the app)."
(cd frontend && npm ci --silent && npm run build --silent)

echo "== 5/6 Making the POS start automatically"
mkdir -p "$LOGS" "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$ROOT/backend</string>
  <key>ProgramArguments</key>
  <array>
    <string>$ROOT/backend/venv/bin/uvicorn</string>
    <string>app.main:app</string>
    <string>--host</string><string>0.0.0.0</string>
    <string>--port</string><string>$PORT</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOGS/pos.log</string>
  <key>StandardErrorPath</key><string>$LOGS/pos.log</string>
</dict>
</plist>
PLIST
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

echo "== 6/6 Adding shortcuts to the Desktop"
cat > "$HOME/Desktop/Middle Mart POS.webloc" <<WEBLOC
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>URL</key><string>$URL</string></dict></plist>
WEBLOC
ln -sf "$ROOT/deploy/mac/restart.command" "$HOME/Desktop/Restart POS.command"

echo -n "Starting"
for _ in $(seq 1 40); do
  if curl -s -o /dev/null "$URL/docs"; then
    echo; echo
    echo "Done! The POS now starts by itself when this Mac starts."
    echo "Staff: double-click \"Middle Mart POS\" on the Desktop."
    IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
    [ -n "$IP" ] && echo "Phones on the shop Wi-Fi: http://$IP:$PORT"
    open "$URL"
    exit 0
  fi
  echo -n "."; sleep 1
done
fail "The POS did not start. Look at the log: $LOGS/pos.log"
