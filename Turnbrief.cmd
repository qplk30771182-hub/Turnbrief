@echo off
setlocal
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 20+ is required for the local launcher. Opening the offline viewer.
  start "" "%~dp0index.html"
  exit /b 0
)
node.exe "%~dp0start.js" --pick-project
pause
