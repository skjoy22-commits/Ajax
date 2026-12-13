@echo off
title Ajax Server Status
call pm2 status
echo.
echo Opening http://localhost:3000 in your browser...
start http://localhost:3000
pause
