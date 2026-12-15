@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.32: Stage A for this PC (plan-5.32.json, part 2; EXTENSION-PROPOSAL-5.30.md).
echo.
echo   The 7 heads-up pots of six-max 25 bb not solved yet, most frequent first ^(SB Limp BB Check; CO, HJ and UTG
echo   against the BB; SB Limp BB Raise SB Call; SB Raise BB Call; UTG against the SB^), each on the 64 + 64 flops of
echo   flopset-5.32-v1 (kept by decision D532) and on the 164 reference flops of 5.26, at that pot's ranges: 292 flop solves a pot,
echo   2,044 in all. Rule F1 on each pot ^(V11 and A11 of 5.30^); fewer than three passing pots: the line of work stops.
echo   No chart is made from it in 5.32. Library 5.18 stays first.
echo.
echo   Runtime: an ESTIMATE of about 8.5 hours ^(between about 6 and 13 hours^) at the default thread limit ^(6 solves at a time, one thread
echo   each^), from the development machine's times; not measured on this PC. The launcher times its first 6 solves and
echo   prints an estimate for the rest, then a measured estimate after every solve. Memory: about 0.75 GB for each solve, up to about 4.5 GB.
echo   One pot is finished before the next starts.
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped.
echo   It writes its results zip whenever it stops ^(and every 30 minutes and after every pot^).
echo   Do not run it while "Run 5.32 three-way test on this PC.bat" runs: each of the two refuses to start while the other
echo   runs. Run this one FIRST.
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org ^(about 33 MB^) and used only if its SHA-256 matches the published value.
echo.
echo   When it finishes, send back this one file:  EightMax-5.32-stageA-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit532a\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if "%m_result%"=="3" (echo Not started: the other 5.32 launcher is running. Start this one after it has finished.) else if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.32-stageA-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
