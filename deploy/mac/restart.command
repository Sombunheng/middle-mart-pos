#!/bin/bash
# Middle Mart POS - restart the POS if something seems stuck. Double-click.
LABEL="com.middlemart.pos"
URL="http://localhost:8000"
echo "Restarting the POS..."
if ! launchctl kickstart -k "gui/$(id -u)/$LABEL" 2>/dev/null; then
  echo "The POS is not set up on this Mac yet. Run deploy/mac/install.command first."
  read -n 1 -s -r -p "Press any key to close."; exit 1
fi
for _ in $(seq 1 30); do
  if curl -s -o /dev/null "$URL/docs"; then
    echo "The POS is running again."; open "$URL"; sleep 2; exit 0
  fi
  sleep 1
done
echo "The POS did not come back. Log: ~/Library/Logs/MiddleMartPOS/pos.log"
read -n 1 -s -r -p "Press any key to close."
