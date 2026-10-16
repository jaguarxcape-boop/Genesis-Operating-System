@echo off
REM Usage: run.cmd <windowWidth> [page.html] [deviceScaleFactor]
set "WIDTH=%~1"
set "PAGE=%~2"
if "%PAGE%"=="" set "PAGE=index.html"
set "SCALE=%~3"
if "%SCALE%"=="" set "SCALE=1"
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
set "DIR=%~dp0"
set "OUT=%DIR%out_%SCALE%_%WIDTH%_%PAGE%.txt"
"%CHROME%" --headless --disable-gpu --no-sandbox --hide-scrollbars --disable-extensions --no-first-run --no-default-browser-check --force-device-scale-factor=%SCALE% --user-data-dir="%DIR%prof_%WIDTH%" --window-size=%WIDTH%,1500 --virtual-time-budget=6000 --dump-dom "file:///%DIR%%PAGE%" > "%OUT%" 2>"%DIR%err.txt"
echo done scale=%SCALE% window=%WIDTH%
