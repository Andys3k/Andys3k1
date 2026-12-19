#!/bin/bash
# Starts Sparky Local on Mac and opens it in your browser. Close this window to stop Sparky.
cd "$(dirname "$0")" || exit 1
open -g -a Ollama 2>/dev/null
for i in $(seq 1 20); do curl -s http://127.0.0.1:11434/api/tags >/dev/null && break; sleep 1; done
NODE=.node/bin/node; [ -x "$NODE" ] || NODE=node
(sleep 1.5; open http://localhost:8787) &
"$NODE" server.mjs
