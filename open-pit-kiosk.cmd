@echo off
rem Opens the kitchen screen fullscreen on the second monitor with sound allowed.
rem If the window lands on the wrong screen, change 1920 below to the width of your main screen.
set URL=http://localhost:1992/pit
set APP="%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist %APP% set APP="%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist %APP% set APP="%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
start "" %APP% --user-data-dir="%TEMP%\vdop-pit" --autoplay-policy=no-user-gesture-required --window-position=1920,0 --kiosk %URL%
rem Press Alt+F4 in the kiosk window to close it.
