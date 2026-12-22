@echo off
if not exist "%~dp0files\install.ps1" (
  echo Primero extrae todo el .zip y vuelve a abrir este archivo.
  echo Extract the whole .zip first, then open this file again.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\install.ps1"
if errorlevel 1 pause
