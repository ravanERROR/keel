@echo off
title Clear Keel candidates
cd /d "%~dp0"

echo Clearing saved candidates...
node scripts\clear-candidates.js
if errorlevel 1 (
  echo.
  echo Failed to clear candidates.
  pause
  exit /b 1
)

echo.
echo Candidates cleared.
pause
