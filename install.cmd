@echo off
setlocal
title Raks Create Server
set "URL=https://github.com/BroRaks/Create/releases/latest/download/PackPatcher.exe"
set "DIR=%LOCALAPPDATA%\RaksCreateServer"
set "EXE=%DIR%\PackPatcher.exe"

if not exist "%DIR%" mkdir "%DIR%" >nul 2>nul

echo.
echo  Downloading Raks Create Server launcher...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri '%URL%' -OutFile '%EXE%' -UseBasicParsing; Unblock-File -LiteralPath '%EXE%'; Write-Host 'OK - starting launcher' -ForegroundColor Green; Start-Process -FilePath '%EXE%' } catch { Write-Host ('Download failed: ' + $_.Exception.Message) -ForegroundColor Red; exit 1 }"

if errorlevel 1 (
  echo.
  echo  Failed. Check your internet connection and try again.
  pause
)
endlocal
