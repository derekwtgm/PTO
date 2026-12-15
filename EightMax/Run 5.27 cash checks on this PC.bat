@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.27: the cash checks for this PC (plan-5.27.json, items 11, 12 and 14).
echo.
echo   First:   a 5-minute timing calibration of both trainers (leave the PC idle for it).
echo   Item 14: the rbes trainer on the raked heads-up flop game, seeds 5201 to 5205, to 440 million deals,
echo            five seeds at a time on one thread each.                         About 8 to 10 hours.
echo   Item 12: the button-versus-big-blind pot at 100 bb with rake, 164 flops solved 6 at a time, then the
echo            fitted estimate against the 64 held-out flops.  Runs beside item 14.  About 5 to 7 hours.
echo   Item 11: after item 12, the limped pot ^(SB limps, BB checks^) on 16 flops, ONE at a time ^(a solve
echo            needs about 7 GB^). The development machine could not finish it.  About 11 to 20 hours.
echo   In all: about 16 to 27 hours ^(estimated from the development machine, not measured on this PC^).
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped
echo   (a flop or a rung that was cut off is started again).
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org (about 33 MB) and used only if its SHA-256 matches the published value.
echo   Processor threads: at most the thread limit below; at a limit of 12 or more, 11 as in 5.27 ^(5 seeds and 6 solves^), fewer at a time below 12.
echo   Memory: up to about 10 GB while it runs ^(about 8 GB for item 11^).
echo.
echo   When it finishes, send back this one file:  EightMax-5.27-pc-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit527\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.27-pc-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
