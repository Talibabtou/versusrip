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
if "%1"=="ci" goto ci
if "%1"=="build" goto build
if "%1"=="type-check" goto type-check
goto help

:help
echo.
echo Versus Development Commands (Windows):
echo.
echo   Development:
echo     dev.bat dev              - All services (local dev)
echo     dev.bat frontend-prod    - Frontend with Production backend
echo     dev.bat frontend-local   - Frontend with Local backend
echo.
echo   Quality:
echo     dev.bat ci               - Run all checks (lint, format, type-check, build)
echo     dev.bat build            - Test all builds
echo     dev.bat type-check       - TypeScript type checking for all services
echo.
echo   Utils:
echo     dev.bat install          - Install all dependencies
echo     dev.bat clean            - Clean all artifacts
echo     dev.bat stop             - Stop all services
echo     dev.bat help             - Show this help
echo.
goto end

:frontend-prod
echo Starting frontend with production backend...
cd frontend
call npm install
copy .env.prod .env.local >nul 2>&1
call npm run dev
cd ..
goto end

:frontend-local
echo Starting frontend with local backend...
cd frontend
call npm install
copy .env.dev .env.local >nul 2>&1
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
cd frontend && copy .env.dev .env.local >nul 2>&1 && cd ..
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
cd jackpot && call npm install && cd ..
echo All services ready!
goto end

:ci
echo Running all checks...
echo.
echo 1. Linting (autofix first)...
call npm run lint:fix
echo Checking for remaining errors...
call npm run lint
if errorlevel 1 (
    set LINT_ERRORS=1
)
echo.
echo 2. Formatting...
call npm run format
if errorlevel 1 (
    echo Formatting failed!
    exit /b 1
)
echo.
echo 3. Type checking...
call dev.bat type-check
if errorlevel 1 (
    echo Type checking failed!
    exit /b 1
)
echo.
echo 4. Building...
call dev.bat build
if errorlevel 1 (
    echo Build failed!
    exit /b 1
)
echo.
if defined LINT_ERRORS (
    echo ⚠️  Not ready to push - linting errors remain
) else (
    echo All checks passed! Ready to push!
)
goto end

:type-check
echo Type checking all services...
echo.
echo Checking backend...
cd backend
call npm run type-check
if errorlevel 1 (
    echo Backend type check failed!
    exit /b 1
)
cd ..
echo.
echo Checking jackpot...
cd jackpot
call npm run type-check
if errorlevel 1 (
    echo Jackpot type check failed!
    exit /b 1
)
cd ..
echo.
echo Checking oracle...
cd oracle
call npx tsc --noEmit
if errorlevel 1 (
    echo Oracle type check failed!
    exit /b 1
)
cd ..
echo.
echo Checking scraper...
cd scraper
call npx tsc --noEmit
if errorlevel 1 (
    echo Scraper type check failed!
    exit /b 1
)
cd ..
echo.
echo Checking frontend...
cd frontend
call npx tsc --noEmit
if errorlevel 1 (
    echo Frontend type check failed!
    exit /b 1
)
cd ..
echo.
echo All type checks passed!
goto end

:build
echo Testing builds...
echo.
echo Building backend...
cd backend
call npm run build
if errorlevel 1 (
    echo Backend build failed!
    exit /b 1
)
cd ..
echo.
echo Building jackpot...
cd jackpot
call npm run build
if errorlevel 1 (
    echo Jackpot build failed!
    exit /b 1
)
cd ..
echo.
echo Building oracle...
cd oracle
call npm run build
if errorlevel 1 (
    echo Oracle build failed!
    exit /b 1
)
cd ..
echo.
echo Building scraper...
cd scraper
call npm run build
if errorlevel 1 (
    echo Scraper build failed!
    exit /b 1
)
cd ..
echo.
echo Building frontend...
cd frontend
call npm run build
if errorlevel 1 (
    echo Frontend build failed!
    exit /b 1
)
cd ..
echo.
echo All builds successful!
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