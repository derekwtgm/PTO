@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.33: round 2 of the chart model pf-5.31-fs-v1 for this PC (plan-5.33.json, rule F4).
echo.
echo   Rule F4 called a second round on all 7 corrected heads-up pots of six-max 25 bb: the round-1 chart moved their ranges
echo   by more than the twin charts differ. Each pot is solved again on the 64 + 64 flops of flopset-5.32-v1 at the ranges of
echo   the round-1 chart R1: 128 flop solves a pot, 896 in all ^(the same flop solver as Stage A, unchanged^). The chart R2 and
echo   rule F4 are worked out afterwards from the results zip, on the development machine. No chart is shown first in 5.33.
echo.
echo   Runtime: an ESTIMATE of about 4.4 hours ^(between about 3 and 8 hours^) at 6 solves at a time, one thread each, from
echo   this PC's own Stage A times for the same pots ^(the round-1 ranges are different, so solves may take longer or shorter^).
echo   The launcher times its first 6 solves and then prints a measured estimate after every solve. Memory: about 0.75 GB
echo   for each solve, up to about 4.5 GB. One pot is finished before the next starts.
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped.
echo   It writes its results zip whenever it stops ^(and every 30 minutes and after every pot^).
echo   It does NOT start while Stage A or the three-way test of 5.32 runs ^(in this folder or in the 5.32 folder^): run it after
echo   "Run 5.32 three-way test on this PC.bat" has finished. Do not start a 5.32 launcher from the 5.32 folder while this runs.
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org ^(about 33 MB^) and used only if its SHA-256 matches the published value.
echo.
echo   When it finishes, send back this one file:  EightMax-5.33-round2-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit533r\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if "%m_result%"=="3" (echo Not started: another long EightMax launcher is running. Start this one after it has finished.) else if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.33-round2-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
