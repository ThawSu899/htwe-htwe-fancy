@echo off
title Stop Htwe Htwe Jewelry Rental POS

echo ======================================================================
echo    HTWE HTWE JEWELRY RENTAL - SAFE SERVER STOP
echo ======================================================================
echo.

set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

if not exist "%SCRIPT_DIR%\package.json" (
    echo [ERROR] Invalid Project Directory: %SCRIPT_DIR%
    echo.
    pause
    exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%\scripts\kiosk-helper.ps1" -Action stop -ProjectDir "%SCRIPT_DIR%"
set "EXIT_CODE=%ERRORLEVEL%"

if %EXIT_CODE% neq 0 (
    echo.
    echo ======================================================================
    echo    [WARNING] Server could not be stopped safely.
    echo    Please check logs\launcher.log for details.
    echo ======================================================================
    echo.
    pause
    exit /b %EXIT_CODE%
)

echo.
timeout /t 2 >nul
exit /b 0