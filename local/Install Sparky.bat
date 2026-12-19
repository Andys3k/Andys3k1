@echo off
title Sparky - installer
echo Installing Ollama (the local AI) and Node.js (runs the Sparky app)...
where winget >nul 2>nul || (echo winget is missing. Install "App Installer" from the Microsoft Store, then run this again. & pause & exit /b 1)
where ollama >nul 2>nul || winget install -e --id Ollama.Ollama --accept-source-agreements --accept-package-agreements
where node >nul 2>nul || winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Ollama;%ProgramFiles%\nodejs"
echo.
echo Downloading the AI model (gemma3:4b, about 3 GB, one time only)...
ollama pull gemma3:4b
echo.
echo Done! Double-click "Start Sparky.bat" to chat.
pause
