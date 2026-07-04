@echo off
REM Ostef AI - one-command launcher (Windows)
cd /d "%~dp0"
echo Ostef AI - starting cinematic studio...

if not exist node_modules (
  echo Installing dependencies...
  call npm install
)

if not exist .env (
  echo Creating .env from template...
  copy .env.example .env
)

start "" http://localhost:4321
node server/index.js
