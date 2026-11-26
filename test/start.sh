#!/bin/bash
# starts Xvfb + Forge Browser with a debug port, for testing
pkill -f "electron . --no-sandbox" 2>/dev/null; pkill Xvfb 2>/dev/null; sleep 0.5
rm -rf /tmp/fb-data; mkdir -p /tmp/fb-data
[ -n "$FORGE_SETTINGS" ] && echo "$FORGE_SETTINGS" > /tmp/fb-data/settings.json
export DISPLAY=:99
Xvfb :99 -screen 0 1280x800x24 >/dev/null 2>&1 &
sleep 1
cd "$(dirname "$0")/.."
FORGE_NO_REGISTER=${FORGE_NO_REGISTER-1} FORGE_USER_DATA=/tmp/fb-data FORGE_DEBUG_PORT=9333 FORGE_NO_GPU=1 npx electron . --no-sandbox > /tmp/fb.log 2>&1 &
sleep 5
