@echo off
chcp 65001 >nul
title Comuniva - Ponte Holyrics Local
echo Iniciando ponte local Comuniva -> Holyrics...
cd /d "%~dp0\.."

if not exist ".env" (
  echo [ERRO] Arquivo .env nao encontrado. Copie .env.example para .env e preencha os tokens.
  pause
  exit /b 1
)

if not exist "dist\index.js" (
  echo Compilando ponte...
  call pnpm build
)

:loop
node --env-file-if-exists=.env dist\index.js
echo [AVISO] A ponte foi encerrada. Reiniciando em 5 segundos (Ctrl+C para sair)...
timeout /t 5 /nobreak >nul
goto loop
