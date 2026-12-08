@echo off
title Htwe Htwe Jewelry Rental - POS Launcher

echo ======================================================================
echo    HTWE HTWE JEWELRY RENTAL - POS LAUNCHER - HINTHADA
echo ======================================================================
echo.

set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

if not exist "%SCRIPT_DIR%\package.json" (
    echo [ERROR] Invalid Project Directory: %SCRIPT_DIR%
    echo package.json not found!
    echo.
    pause
    exit /b 1
)

echo Verifying prerequisites and starting POS system...
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%\scripts\kiosk-helper.ps1" -Action start -ProjectDir "%SCRIPT_DIR%"
set "EXIT_CODE=%ERRORLEVEL%"

if %EXIT_CODE% neq 0 (
    echo.
    echo ======================================================================
    echo    [ERROR] System startup failed.
    echo    Please check logs\launcher.log for error details.
    echo    Error Code: %EXIT_CODE%
    echo ======================================================================
    echo.
    pause
    exit /b %EXIT_CODE%
)

echo.
timeout /t 2 >nul
exit /b 0