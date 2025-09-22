@echo off
REM =============================================================================
REM VERSUS - Windows Development Commands
REM =============================================================================

if "%1"=="" goto help
if "%1"=="help" goto help
if "%1"=="frontend-prod" goto frontend-prod
if "%1"=="frontend-local" goto frontend-local
if "%1"=="dev" goto dev
if "%1"=="install" goto install
if "%1"=="clean" goto clean
if "%1"=="stop" goto stop
goto help

:help
echo.
echo Versus Development Commands (Windows):
echo.
echo   dev.bat frontend-prod    - Frontend with Production backend
echo   dev.bat frontend-local   - Frontend with Local backend
echo   dev.bat dev              - All services (local dev)
echo   dev.bat install          - Install all dependencies
echo   dev.bat clean            - Clean all artifacts
echo   dev.bat stop             - Stop all services
echo   dev.bat help             - Show this help
echo.
goto end

:frontend-prod
echo Starting frontend with production backend...
cd frontend
call npm install
copy .env.prod .env.local
call npm run dev
cd ..
goto end

:frontend-local
echo Starting frontend with local backend...
cd frontend
call npm install
copy .env.dev .env.local
call npm run dev
cd ..
goto end

:dev
echo Installing all services...
cd backend && call npm install && cd ..
cd frontend && call npm install && cd ..
cd oracle && call npm install && cd ..
cd scraper && call npm install && cd ..
echo.
echo Starting all services...
cd frontend && copy .env.dev .env.local && cd ..
start "Backend" cmd /k "cd backend && npm run dev"
start "Oracle" cmd /k "cd oracle && npm run dev"
start "Scraper" cmd /k "cd scraper && npm run dev"
echo Starting frontend...
cd frontend && npm run dev
goto end

:install
echo Installing all dependencies...
cd backend && call npm install && cd ..
cd frontend && call npm install && cd ..
cd oracle && call npm install && cd ..
cd scraper && call npm install && cd ..
echo All services ready!
goto end

:clean
echo Cleaning all artifacts...
cd backend && rmdir /s /q node_modules dist 2>nul && cd ..
cd frontend && rmdir /s /q node_modules .next 2>nul && del .env.local 2>nul && cd ..
cd oracle && rmdir /s /q node_modules dist 2>nul && cd ..
cd scraper && rmdir /s /q node_modules dist 2>nul && cd ..
echo Cleaned!
goto end

:stop
echo Stopping all services...
taskkill /f /im node.exe 2>nul
echo Stopped!
goto end

:end
