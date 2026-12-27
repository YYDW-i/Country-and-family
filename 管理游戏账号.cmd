@echo off
chcp 65001 >nul
cd /d "%~dp0"
node scripts\accounts.mjs
if errorlevel 1 pause
