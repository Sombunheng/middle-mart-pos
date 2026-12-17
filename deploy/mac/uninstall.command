#!/bin/bash
# Middle Mart POS - stop starting the POS automatically. Data is NOT deleted.
LABEL="com.middlemart.pos"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist" "$HOME/Desktop/Middle Mart POS.webloc" "$HOME/Desktop/Restart POS.command"
echo "The POS no longer starts automatically. Your data and backups are untouched."
read -n 1 -s -r -p "Press any key to close."
