#!/bin/bash
# runs every end-to-end suite against a fresh app profile
cd "$(dirname "$0")/.."
pgrep -f "test/server.py|python3 server.py" >/dev/null || (cd test && nohup python3 server.py >/tmp/srv.log 2>&1 &)
grep -q doubleclick.net /etc/hosts || true
run() { name=$1; shift; echo "== $name"; python3 test/$name 2>&1 | grep -E "^(PASS|FAIL)|Traceback|Error" ; }
bash test/start.sh; run e2e.py
bash test/start.sh; run e2e2.py
bash test/start.sh; run typing_e2e.py
bash test/start.sh; run theme_e2e.py
pkill -f mock_anthropic.py; (nohup python3 test/mock_anthropic.py >/tmp/ma.log 2>&1 &) ; sleep 1
FORGE_ASK_API_KEY=sk-ant-test123 FORGE_SETTINGS='{"askProvider":"anthropic","askBaseUrl":"http://127.0.0.1:8790"}' bash test/start.sh; run ask_e2e.py
pkill -f mock_ollama.py; (nohup python3 test/mock_ollama.py >/tmp/mo.log 2>&1 &) ; sleep 1
FORGE_SETTINGS='{"askOllamaUrl":"http://127.0.0.1:11435"}' bash test/start.sh; run ollama_e2e.py
