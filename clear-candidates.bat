@echo off
setlocal
cd /d "%~dp0"

echo Clearing saved candidates (users and companies are kept)...
node scripts/clear-candidates.js
if errorlevel 1 (
  echo Failed to clear candidates.
  exit /b 1
)

echo Candidates cleared.
endlocal