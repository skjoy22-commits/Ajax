@echo off
cd /d "%~dp0"
call pm2 start ecosystem.config.cjs >nul 2>&1
call pm2 save >nul 2>&1
