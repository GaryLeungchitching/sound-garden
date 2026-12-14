@echo off
cd /d "%~dp0"
setlocal
set "GARDEN_SERIAL_PORT=COM3"
if not "%~1"=="" set "GARDEN_SERIAL_PORT=%~1"
python "launch_sound_garden.py" --serial-port "%GARDEN_SERIAL_PORT%"
pause
