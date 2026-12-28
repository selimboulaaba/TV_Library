@echo off
rem Double-click to make "TV Library.zip" on the desktop, ready to copy to
rem another computer. It includes your settings, so keep it private.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0package.ps1"
echo.
pause
