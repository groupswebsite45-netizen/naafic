@echo off
title Starting NAAFIC Hospital Management System (Next.js)...
echo ===================================================
echo   Starting NAAFIC Hospital Management System...
echo   Frontend: Next.js + React + TypeScript + Tailwind CSS
echo   Backend:  Next.js API Routes + Prisma ORM + MySQL
echo ===================================================
echo.

set SCRIPT_DIR=%~dp0
cd /d %SCRIPT_DIR%

echo Launching Next.js Application on http://localhost:3000 ...
npm run dev
