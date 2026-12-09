@echo off
title NAAFIC Hospital Management System
color 0B
echo ================================================================
echo    NAAFIC HOSPITAL MANAGEMENT SYSTEM - STARTUP
echo ================================================================
echo.
echo [*] Checking directory...
cd /d "%~dp0"

echo [*] Starting Next.js Web Server...
echo [*] URL: http://localhost:3000
echo.
start http://localhost:3000

npm run dev
pause
