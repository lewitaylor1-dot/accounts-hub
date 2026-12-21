@echo off
rem Sets up the HubAIO Multilogin runner. Run it normally (NOT as administrator), on the VPS, signed in as the user that runs Multilogin.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-runner.ps1"
pause
