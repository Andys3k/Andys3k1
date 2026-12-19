# Sparky Local

Sparky running fully on your own PC: a free local AI (Ollama) instead of Claude. No account, no internet needed after setup, chats stay on your computer.

## Windows setup (one time)
1. Download this repository as a ZIP and unzip it anywhere (keep the folders together: `local`, `chat-artifact`, `sparky`).
2. Open the `local` folder and double-click **Install Sparky.bat**. It installs Ollama and Node.js with winget, then downloads the AI model `gemma3:4b` (~3 GB).
3. Double-click **Start Sparky.bat**. Sparky opens in your browser at http://localhost:8787. Keep the black window open while you chat.

## Other models
Smarter but heavier: `ollama pull qwen3:8b` (16 GB RAM) or `ollama pull gemma3:12b` (12 GB graphics card).
Every installed model shows up in the **Model** menu under the message box.

## Use it from your phone
Start it with `set HOST=0.0.0.0` before `node server.mjs`, then open `http://<your PC's IP>:8787` on a phone on the same Wi-Fi.
