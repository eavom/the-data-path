@echo off
rem Starts The Data Path on this computer and opens it in the browser. Nothing goes to GitHub.
title The Data Path - Local
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing. Install the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules\esbuild (echo Getting ready. This is only needed the first time... & call npm ci --omit=dev --no-audit --no-fund || (pause & exit /b 1))
node tools\local.mjs --open
pause
