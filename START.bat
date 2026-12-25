@echo off
chcp 65001 >nul
title NgulikThreads Engine - Guru Pesantren x Tech & Audio
cd /d "%~dp0"
echo.
echo ==========================================================
echo   NgulikThreads Engine (Local Studio)
echo   Persona: Guru Pesantren x Tech ^& Audio Enthusiast
echo ==========================================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan. Install Node.js v22+ dari https://nodejs.org
  pause
  exit /b 1
)
echo Membuka browser di http://127.0.0.1:3456 ...
start "" http://127.0.0.1:3456
node src/server.js
pause
