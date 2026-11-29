#!/bin/bash
# usage: with.sh script.mjs   (starts the server, runs the script, stops the server)
cd /projects/sandbox/wt-gesture
APP_DIR=/projects/sandbox/shots-gesture/dist PORT=8792 DATA_DIR=/projects/sandbox/shots-gesture/data node server/index.ts > /projects/sandbox/shots-gesture/server.log 2>&1 &
SP=$!
for i in $(seq 1 30); do curl -s -o /dev/null http://127.0.0.1:8792/ && break; sleep 0.5; done
cd /projects/sandbox/shots-gesture
timeout ${T:-280} node "$@"
kill $SP 2>/dev/null
