@echo off
rem Double-click to set up TV Library on this computer: adds the desktop and
rem Start menu shortcuts. Safe to run again.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
echo.
pause
