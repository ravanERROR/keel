@echo off
if exist "%~dp0install.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -UseBasicParsing -Headers @{ 'User-Agent'='Keel-Assist-Installer' } -Uri 'https://raw.githubusercontent.com/ravanERROR/keel/main/installer/install.ps1' -OutFile ($env:TEMP + '\keel-install.ps1'); if (-not $?) { exit 1 }; & ($env:TEMP + '\keel-install.ps1'); exit $LASTEXITCODE"
)
if errorlevel 1 (
  echo.
  echo Keel Assist could not be installed.
  pause
)
