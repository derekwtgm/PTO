@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.32: the three-way test for this PC (plan-5.32.json, part 3).
echo.
echo   Eight NEW three-way pots of the shipped 5.18 charts ^(six and eight seats, 25 and 40 bb, the small blind cold-calling
echo   or the big blind behind a caller in position; none of the eight pots of 5.29^), each on 32 new flops: 256 flop
echo   solves of the native multiway engine, 100 million sampled deals each ^(as in 5.29^), then the per-hand values of the
echo   first seat to act after the flop. Rule H532: is the role correction pf-5.32-3r-v1, fitted on your 5.29 results,
echo   nearer the solved shares than the 5.18 estimate, with no role made worse? Library 5.18 stays first either way.
echo.
echo   Runtime: an ESTIMATE of about 16 to 21 hours at the default thread limit ^(6 flop solves at a time, 2 threads
echo   each^): the 5.29 three-way run of the same method on this PC took 15.9 hours for 256 solves at 12 threads. Not
echo   measured for these pots; the launcher prints a measured estimate after every finished flop. A thread limit below
echo   12 runs fewer solves at a time and takes longer. Memory: about 0.4 to 1 GB for each solve, up to about 6 GB in all. Disk: up to about 4 GB free.
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped.
echo   Do not run it while "Run 5.32 Stage A on this PC.bat" runs: each of the two refuses to start while the other runs.
echo   Run Stage A FIRST, then this one.
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org ^(about 33 MB^) and used only if its SHA-256 matches the published value.
echo.
echo   When it finishes, send back this one file:  EightMax-5.32-threeway-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit532t\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if "%m_result%"=="3" (echo Not started: the other 5.32 launcher is running. Start this one after it has finished.) else if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.32-threeway-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
