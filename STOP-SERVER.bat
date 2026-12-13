@echo off
title Stop Ajax Server
cd /d "%~dp0"
echo Stopping Ajax server...
call pm2 stop ajax
call pm2 save
echo Ajax server stopped.
pause
