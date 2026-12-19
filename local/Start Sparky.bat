@echo off
title Sparky
set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Ollama;%ProgramFiles%\nodejs"
cd /d "%~dp0"
ollama list >nul 2>nul || start "" /min ollama serve
node server.mjs
pause
