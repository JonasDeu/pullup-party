@echo off
title Revival of the Klimmzug - party server
cd /d "%~dp0"
if not exist node_modules (
  echo Installing once...
  call npm install --no-audit --no-fund
)
echo.
echo Keep this window open during the party. Close it to stop the server.
echo.
start "" "http://localhost:1992/"
node server\index.js
pause
