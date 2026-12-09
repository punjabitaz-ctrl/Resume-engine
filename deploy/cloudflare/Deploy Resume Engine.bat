@echo off
rem Resume Engine: deploys the hosted copy to your Cloudflare account. Double-click to run.
cd /d "%~dp0\..\.."
where node >nul 2>nul || (echo Node is not installed. Get the LTS from https://nodejs.org, then double-click this again. & pause & exit /b 1)
node deploy\cloudflare\deploy.mjs %*
pause
