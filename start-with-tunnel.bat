@echo off
title Keel Server + Cloudflare Tunnel
cd /d "%~dp0"

echo ========================================================
echo        Starting Keel App + Cloudflare Tunnel
echo ========================================================
echo.
echo Local URLs:
echo   - Localhost:    http://127.0.0.1:4187
echo   - Custom Host:  http://keelpavan.com:4187
echo   - Local Wi-Fi:  http://192.168.1.10:4187
echo.
echo [*] Starting Keel Next.js server...
start "Keel Next.js Server (:4187)" cmd /c "npm run dev"

echo [*] Waiting for Next.js server to start...
timeout /t 4 /nobreak >nul

echo.
echo [*] Starting Cloudflare Tunnel...
echo ========================================================
echo Look for your Public URL below (ends in .trycloudflare.com):
echo ========================================================
echo.
cloudflared tunnel --url http://127.0.0.1:4187
pause
