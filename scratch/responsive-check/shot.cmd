@echo off
REM Usage: shot.cmd <vw> <yOffset> <outName> [page.html]
set "VW=%~1"
set "Y=%~2"
set "OUT=%~3"
set "PG=%~4"
if "%PG%"=="" set "PG=shot.html"
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
set "DIR=%~dp0"
"%CHROME%" --headless --disable-gpu --no-sandbox --hide-scrollbars --no-first-run --no-default-browser-check --user-data-dir="%DIR%shp_%PG%_%VW%_%Y%" --window-size=470,1250 --screenshot="%DIR%%OUT%.png" --virtual-time-budget=5000 "file:///%DIR%%PG%?w=%VW%&h=3000&y=%Y%" 2>"%DIR%shote_%VW%_%Y%.txt"
echo shot %OUT% (%PG%)
