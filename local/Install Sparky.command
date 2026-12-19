#!/bin/bash
# Sparky Local installer for Mac: installs Ollama (the local AI), a private copy of Node.js, and the AI model.
cd "$(dirname "$0")" || exit 1
set -e
echo "== Installing Sparky Local =="
if [ ! -d /Applications/Ollama.app ]; then
  echo "Downloading Ollama..."
  curl -fL --progress-bar -o /tmp/Ollama.zip https://github.com/ollama/ollama/releases/latest/download/Ollama-darwin.zip || curl -fL --progress-bar -o /tmp/Ollama.zip https://ollama.com/download/Ollama-darwin.zip
  ditto -x -k /tmp/Ollama.zip /Applications && rm /tmp/Ollama.zip
fi
OLLAMA=/Applications/Ollama.app/Contents/Resources/ollama
open -g -a Ollama
if [ ! -x .node/bin/node ]; then
  echo "Downloading Node.js (kept inside this folder, nothing system-wide)..."
  ARCH=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64)
  FILE=$(curl -fsL https://nodejs.org/dist/latest-v22.x/ | grep -o "node-v22[0-9.]*-darwin-$ARCH.tar.gz" | head -1)
  mkdir -p .node && curl -fL --progress-bar "https://nodejs.org/dist/latest-v22.x/$FILE" | tar -xz -C .node --strip-components 1
fi
echo "Waiting for Ollama to start..."
for i in $(seq 1 30); do curl -s http://127.0.0.1:11434/api/tags >/dev/null && break; sleep 1; done
echo "Downloading the AI model (gemma3:4b, about 3 GB, one time only)..."
"$OLLAMA" pull gemma3:4b
echo; echo "Done! Double-click 'Start Sparky.command' to chat."
