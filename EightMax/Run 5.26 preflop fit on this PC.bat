@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.26: the preflop-fit run for this PC (plan-5.26.json, items 9 and 10).
echo.
echo   Item 10: a three-way pot (six-max 25 bb, HJ opens, SB and BB call) solved on 24 flops, 3 at a time,
echo            against the estimate of the preflop charts.                       About 2 to 4 hours.
echo   Item 9:  not run. The benchmark of 5.26 did not pass its held-out rule, so the extension does not start
echo            ^(plan-5.26.json, item9_extension^). The 5.18 charts stay first.
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped.
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org (about 33 MB) and used only if its SHA-256 matches the published value.
echo   Uses every processor thread and up to about 6 GB of memory while it runs.
echo.
echo   When it finishes, send back this one file:  EightMax-5.26-pc-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit526\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.26-pc-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
