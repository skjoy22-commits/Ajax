@echo off
title Restart Ajax Server
cd /d "%~dp0"
echo Rebuilding and restarting Ajax server...
call npm run build
call pm2 restart ajax
call pm2 save
echo.
echo ==============================================
echo Ajax Server restarted successfully!
echo Local URL: http://localhost:3000
echo ==============================================
echo.
pause
