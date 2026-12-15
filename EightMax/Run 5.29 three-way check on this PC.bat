@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.29: the three-way check for this PC (plan-5.29.json, items 7, 8 and 9).
echo.
echo   Item 7: eight three-way pots of the shipped 5.18 charts ^(six and eight seats, 25 and 40 bb, the small blind
echo           or a player in position calling^), each on 32 flops: 256 flop solves of the native multiway engine,
echo           100 million sampled deals each ^(plan amendment 1^), then the per-hand values of the first seat to
echo           act after the flop.
echo   Item 8: if the bias is consistent ^(rule C7^), ONE correction fitted on four pots and tested on the other four
echo           ^(rules F8 and H8^), and the change it makes to the small blind's calling range.
echo   Item 9: which preflop library is shown first ^(rule S9^). Until these results come back, 5.18 stays first.
echo.
echo   Runtime: about 10 to 20 hours at the default thread limit ^(6 flop solves at a time, 2 threads each^),
echo   estimated from the three-way solves of 5.26 on this PC, not measured for this run. The launcher prints a
echo   measured estimate after every finished flop. A thread limit below 12 runs fewer solves at a time and takes longer.
echo   You do not need to run it in one go: close the window when you need the PC and start it again later.
echo   Memory: about 0.4 to 1 GB for each solve, up to about 6 GB in all. Disk: up to about 4 GB free while it runs.
echo.
echo   Resumable: close this window at any time; run this launcher again and it goes on where it stopped
echo   ^(a flop that was cut off is solved again; every finished flop is kept^).
echo   Needs Node.js 18 or later. If it is not installed, the official Node.js 22.23.5 is downloaded once from
echo   nodejs.org ^(about 33 MB^) and used only if its SHA-256 matches the published value.
echo.
echo   When it finishes, send back this one file:  EightMax-5.29-pc-results.zip
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit529\run.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if not "%m_result%"=="0" (echo The run stopped before the end. Run this launcher again to go on.) else (echo Done. Send back EightMax-5.29-pc-results.zip)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
