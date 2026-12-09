@echo off
chcp 65001 >nul
setlocal
title Raks Create Server 설치

rem ─────────────────────────────────────────────────────────────
rem  이 파일은 "Windows가 PC를 보호했습니다" 경고 없이 런처를 설치합니다.
rem  브라우저로 exe를 직접 받으면 '인터넷에서 받은 파일' 표시가 붙어
rem  SmartScreen 경고가 뜨는데, 여기서는 PowerShell로 받은 뒤
rem  Unblock-File 로 표시를 지우고 실행합니다.
rem ─────────────────────────────────────────────────────────────

set "URL=https://github.com/BroRaks/Create/releases/latest/download/PackPatcher.exe"
set "DIR=%LOCALAPPDATA%\RaksCreateServer"
set "EXE=%DIR%\PackPatcher.exe"

if not exist "%DIR%" mkdir "%DIR%" >nul 2>nul

echo.
echo  Raks Create Server 런처를 받는 중입니다...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ProgressPreference='SilentlyContinue';" ^
  "try {" ^
  "  Invoke-WebRequest -Uri '%URL%' -OutFile '%EXE%' -UseBasicParsing;" ^
  "} catch { Write-Host ''; Write-Host '다운로드에 실패했습니다:' $_.Exception.Message -ForegroundColor Red; exit 1 };" ^
  "if (-not (Test-Path '%EXE%')) { Write-Host '파일이 만들어지지 않았습니다.' -ForegroundColor Red; exit 1 };" ^
  "Unblock-File -LiteralPath '%EXE%' -ErrorAction SilentlyContinue;" ^
  "Write-Host '설치 완료! 런처를 실행합니다.' -ForegroundColor Green;" ^
  "Start-Process -FilePath '%EXE%'"

if errorlevel 1 (
  echo.
  echo  설치하지 못했습니다. 인터넷 연결을 확인하고 다시 실행해 주세요.
  pause
)
endlocal
