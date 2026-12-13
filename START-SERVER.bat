@echo off
title Ajax Server Manager
cd /d "%~dp0"
echo Starting Ajax Server in background...
call pm2 start ecosystem.config.cjs
call pm2 save
echo.
echo ==============================================
echo Ajax is now RUNNING in the background!
echo Local URL: http://localhost:3000
echo ==============================================
echo.
pause
