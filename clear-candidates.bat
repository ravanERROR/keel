@echo off
title Clear Keel candidates
cd /d "%~dp0"

echo Clearing saved candidates and resetting credits...
node scripts\clear-candidates.js
if errorlevel 1 (
  echo.
  echo Failed to clear candidates and reset credits.
  pause
  exit /b 1
)

echo.
echo Candidates cleared and credits reset.
pause
