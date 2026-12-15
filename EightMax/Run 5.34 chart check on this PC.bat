@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.34: the chart check of the chart model pf-5.31-fs-v1 for this PC (plan-5.34.json, parts 1 and 2).
echo.
echo   Part 1 ^(check G534^): the 7 corrected heads-up pots of six-max 25 bb are solved at the ranges of the round-1 chart
echo   on 164 fresh random flops ^(refset-5.34-v1, none of them used before^): 1,148 flop solves. G534 compares them with
echo   the set values of round 2 of 5.33, so it is decided on the development machine from this zip and the round-2 zip.
echo   Part 2 ^(the one retest of UTG Raise 2, BB Call 1^): set 1, set 2 and the same 164 flops at its round-1 ranges: 292
echo   flop solves. 1,440 solves in all, with the same flop solver as Stage A, unchanged. No chart is changed or shown first.
echo.
echo   Runtime: an ESTIMATE of about 6.4 hours ^(between about 5 and 12 hours^) at 6 solves at a time, one thread each,
echo   from this PC's own Stage A times for the same pots ^(the ranges and flops differ, so solves may take longer or shorter;
echo   the development machine's own first solves at these ranges give about 11.9 hours^). The launcher times its first 6
echo   solves and then prints a measured estimate after every solve. Memory: about 0.75 GB for each solve, up to about 4.5 GB.
echo   One pot is finished before the next starts.
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped.
echo   It writes its results zip whenever it stops ^(and every 30 minutes and after every pot^).
echo   It does NOT start while Stage A or the three-way test of 5.32 or round 2 of 5.33 runs ^(in this folder or in another
echo   folder^): run it after "Run 5.33 round 2 on this PC.bat" has finished. While this runs, do not start round 2 of 5.33
echo   or a 5.32 launcher from the 5.33 or 5.32 folder: those older launchers do not know this one and would not be refused.
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org ^(about 33 MB^) and used only if its SHA-256 matches the published value.
echo.
echo   When it finishes, send back this one file:  EightMax-5.34-chart-check-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit534c\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if "%m_result%"=="3" (echo Not started: another long EightMax launcher is running. Start this one after it has finished.) else if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.34-chart-check-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
