@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24.3 or later is required. See README.md.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\tsc.cmd" (
  echo Installing locked dependencies without lifecycle scripts...
  call npm ci --ignore-scripts
  if errorlevel 1 goto :failed
)
if not exist "apps\server\dist\index.js" goto :build
if not exist "apps\mcp\dist\index.js" goto :build
if not exist "apps\web\dist\index.html" goto :build
goto :serve
:build
call npm run build
if errorlevel 1 goto :failed
:serve
call npm start
if errorlevel 1 goto :failed
exit /b 0
:failed
echo Nox Vault could not start. See the output above and README.md.
pause
exit /b 1
