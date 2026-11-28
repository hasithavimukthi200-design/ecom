@echo off
cd /d "%~dp0"
go build -ldflags="-H windowsgui -s -w" -o LumiereSoftEcom.exe .
if errorlevel 1 exit /b 1
echo Built: %~dp0LumiereSoftEcom.exe
