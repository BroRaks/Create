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

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri '%URL%' -OutFile '%EXE%'; Unblock-File -LiteralPath '%EXE%'; Write-Host 'Download OK' -ForegroundColor Green } catch { Write-Host ('Download failed: ' + $_.Exception.Message) -ForegroundColor Red; exit 1 }"
if errorlevel 1 goto fail

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Raks Create Server.lnk')); $lnk.TargetPath = '%EXE%'; $lnk.WorkingDirectory = '%DIR%'; $lnk.IconLocation = '%EXE%,0'; $lnk.Save()"

echo.
echo  Installed to: %EXE%
echo  Desktop shortcut: Raks Create Server
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%EXE%'"
exit /b 0

:fail
echo.
echo  Failed. Check your internet connection and try again.
pause
exit /b 1
