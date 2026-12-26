@echo off
title Comuniva - Logs da Ponte Holyrics
cd /d "%~dp0\.."
echo === ULTIMAS LINHAS: logs\bridge.log ===
if exist "logs\bridge.log" (
  powershell -NoProfile -Command "Get-Content -Path 'logs\bridge.log' -Tail 30"
) else (
  echo (arquivo ainda nao criado)
)
echo.
echo === ULTIMAS LINHAS: logs\bridge-error.log ===
if exist "logs\bridge-error.log" (
  powershell -NoProfile -Command "Get-Content -Path 'logs\bridge-error.log' -Tail 30"
) else (
  echo (sem erros registrados)
)
echo.
pause
