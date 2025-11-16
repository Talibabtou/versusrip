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
setlocal enabledelayedexpansion
echo Installing all dependencies...
for %%s in (backend frontend jackpot oracle scraper) do (
    cd %%s && call npm install --silent >nul 2>&1 || (cd .. && exit /b 1)
    call npm audit --audit-level=high --json >..\%%s_audit.json 2>nul
    set VULN_FOUND=0
    findstr /C:"\"severity\": \"high\"" ..\%%s_audit.json >nul 2>&1
    if not errorlevel 1 (
        for /f %%i in ('findstr /C:"\"severity\": \"high\"" ..\%%s_audit.json ^| find /c /v ""') do (
            echo %%s... ⚠️  %%i high vuln. found
            set VULN_FOUND=1
        )
    )
    if !VULN_FOUND! equ 0 (
        echo %%s... ✓
    )
    del ..\%%s_audit.json 2>nul
    cd ..
)
echo All services ready!
endlocal
goto end

:ci
setlocal enabledelayedexpansion
set LINT_ERRORS=0
set LINT_WARNINGS=0
set FORMAT_ERRORS=0
set TYPE_ERRORS=0
set BUILD_ERRORS=0

echo Running all checks...
echo.

echo 1. Linting (autofix)...
for %%s in (backend frontend jackpot oracle scraper) do (
    echo   %%s:
    cd %%s && call npm run lint:fix >nul 2>&1 && cd ..
)
echo   Checking remaining issues...
echo.
echo ========================================
echo ERRORS (Priority)
echo ========================================
set TOTAL_LINT_ERRORS=0
for %%s in (backend frontend jackpot oracle scraper) do (
    cd %%s && call npm run lint 2>&1 | findstr /V "^>" | findstr /V "^$" >..\%%s_lint.log && cd ..
    if exist ..\%%s_lint.log (
        findstr /R "[0-9][0-9]*:[0-9][0-9]*.*error" ..\%%s_lint.log | findstr /V "warning" >..\%%s_errors.tmp 2>nul
        for /f %%i in ('type ..\%%s_errors.tmp 2^>nul ^| find /c /v ""') do set ERR_COUNT=%%i
        if !ERR_COUNT! gtr 0 (
            echo.
            echo   [%%s] !ERR_COUNT! error(s):
            type ..\%%s_lint.log | findstr /R "^\./.*\.ts$" /R "^\./.*\.tsx$" /R "^\./.*\.js$" /R "^\./.*\.jsx$" /R "^[A-Za-z]:.*\.ts$" /R "^[A-Za-z]:.*\.tsx$" /R "^[A-Za-z]:.*\.js$" /R "^[A-Za-z]:.*\.jsx$" /R "[0-9][0-9]*:[0-9][0-9]*.*error" /R "[0-9][0-9]*:[0-9][0-9]*.*Error:" | findstr /V "warning" /V "Warning"
            set /a TOTAL_LINT_ERRORS+=!ERR_COUNT!
        )
        del ..\%%s_errors.tmp 2>nul
        set ERR_COUNT=0
    )
)
if !TOTAL_LINT_ERRORS! equ 0 (
    echo   No errors found
)
echo.
echo ========================================
echo WARNINGS
echo ========================================
set TOTAL_LINT_WARNINGS=0
for %%s in (backend frontend jackpot oracle scraper) do (
    if exist ..\%%s_lint.log (
        findstr /R "[0-9][0-9]*:[0-9][0-9]*.*warning" /R "[0-9][0-9]*:[0-9][0-9]*.*Warning:" /C:"Warning:" ..\%%s_lint.log >..\%%s_warnings.tmp 2>nul
        for /f %%i in ('type ..\%%s_warnings.tmp 2^>nul ^| find /c /v ""') do set WARN_COUNT=%%i
        if !WARN_COUNT! gtr 0 (
            echo.
            echo   [%%s] !WARN_COUNT! warning(s):
            type ..\%%s_lint.log | findstr /R "^\./.*\.ts$" /R "^\./.*\.tsx$" /R "^\./.*\.js$" /R "^\./.*\.jsx$" /R "^[A-Za-z]:.*\.ts$" /R "^[A-Za-z]:.*\.tsx$" /R "^[A-Za-z]:.*\.js$" /R "^[A-Za-z]:.*\.jsx$" /R "[0-9][0-9]*:[0-9][0-9]*.*warning" /R "[0-9][0-9]*:[0-9][0-9]*.*Warning:" /C:"Warning:"
            set /a TOTAL_LINT_WARNINGS+=!WARN_COUNT!
        )
        del ..\%%s_warnings.tmp 2>nul
        set WARN_COUNT=0
    )
)
if !TOTAL_LINT_WARNINGS! equ 0 (
    echo   No warnings found
)
del ..\*_lint.log 2>nul
set LINT_ERRORS=!TOTAL_LINT_ERRORS!
set LINT_WARNINGS=!TOTAL_LINT_WARNINGS!
echo.
echo.

echo 2. Formatting...
call npm run format >nul 2>&1
if errorlevel 1 (
    echo   Formatting failed!
    set FORMAT_ERRORS=1
) else (
    echo   Formatting OK
)
echo.

echo 3. Type checking...
call dev.bat type-check >nul 2>&1
if errorlevel 1 (
    echo   Type check failed!
    set TYPE_ERRORS=1
) else (
    echo   Type check OK
)
echo.

echo 4. Building...
call dev.bat build >nul 2>&1
if errorlevel 1 (
    echo   Build failed!
    set BUILD_ERRORS=1
) else (
    echo   Build OK
)
echo.

echo ========================================
echo SUMMARY
echo ========================================
if !TOTAL_LINT_ERRORS! equ 0 (
    echo   Errors: 0
) else (
    echo   Errors: !TOTAL_LINT_ERRORS!
)
if !TOTAL_LINT_WARNINGS! equ 0 (
    echo   Warnings: 0
) else (
    echo   Warnings: !TOTAL_LINT_WARNINGS!
)
if !FORMAT_ERRORS! equ 0 (
    echo   Formatting: OK
) else (
    echo   Formatting: FAILED
)
if !TYPE_ERRORS! equ 0 (
    echo   Type Check: OK
) else (
    echo   Type Check: FAILED
)
if !BUILD_ERRORS! equ 0 (
    echo   Build: OK
) else (
    echo   Build: FAILED
)
echo ========================================
echo.

if !TOTAL_LINT_ERRORS! gtr 0 (
    echo Not ready to push - errors found
    endlocal
    exit /b 1
)
if !TOTAL_LINT_WARNINGS! gtr 0 (
    echo Ready to push (warnings present)
)
if !FORMAT_ERRORS! gtr 0 (
    echo Not ready to push - formatting failed
    endlocal
    exit /b 1
)
if !TYPE_ERRORS! gtr 0 (
    echo Not ready to push - type check failed
    endlocal
    exit /b 1
)
if !BUILD_ERRORS! gtr 0 (
    echo Not ready to push - build failed
    endlocal
    exit /b 1
)

echo All checks passed! Ready to push!
endlocal
goto end

:type-check
echo   Checking backend...
cd backend
call npm run type-check >nul 2>&1
if errorlevel 1 (
    echo     Backend type check failed!
    cd ..
    exit /b 1
)
cd ..
echo   Checking frontend...
cd frontend
call npx tsc --noEmit >nul 2>&1
if errorlevel 1 (
    echo     Frontend type check failed!
    cd ..
    exit /b 1
)
cd ..
echo   Checking jackpot...
cd jackpot
call npm run type-check >nul 2>&1
if errorlevel 1 (
    echo     Jackpot type check failed!
    cd ..
    exit /b 1
)
cd ..
echo   Checking oracle...
cd oracle
call npm run type-check >nul 2>&1
if errorlevel 1 (
    echo     Oracle type check failed!
    cd ..
    exit /b 1
)
cd ..
echo   Checking scraper...
cd scraper
call npx tsc --noEmit >nul 2>&1
if errorlevel 1 (
    echo     Scraper type check failed!
    cd ..
    exit /b 1
)
cd ..
goto end

:build
echo   Building backend...
cd backend
call npm run build >nul 2>&1
if errorlevel 1 (
    echo     Backend build failed!
    cd ..
    exit /b 1
)
cd ..
echo   Building frontend...
cd frontend
call npm run build >nul 2>&1
if errorlevel 1 (
    echo     Frontend build failed!
    cd ..
    exit /b 1
)
cd ..
echo   Building jackpot...
cd jackpot
call npm run build >nul 2>&1
if errorlevel 1 (
    echo     Jackpot build failed!
    cd ..
    exit /b 1
)
cd ..
echo   Building oracle...
cd oracle
call npm run build >nul 2>&1
if errorlevel 1 (
    echo     Oracle build failed!
    cd ..
    exit /b 1
)
cd ..
echo   Building scraper...
cd scraper
call npm run build >nul 2>&1
if errorlevel 1 (
    echo     Scraper build failed!
    cd ..
    exit /b 1
)
cd ..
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
