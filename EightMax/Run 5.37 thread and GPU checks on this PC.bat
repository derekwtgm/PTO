@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.37: thread and GPU checks for this PC (PC-TESTS-5.37.md; m66-design 8.1).
echo.
echo   1. Threads: four workloads (8-max preflop training with deal streams, the same with the shared stream, a heads-up
echo      flop solve, a sampled action EV) at 1, 2, 4, 6, 8, 12, 16 and 24 threads, twice each: time, speed, memory and
echo      whether every thread count gives the same result. Training runs above this PC's logical processors are
echo      marked "oversubscribed"; the heads-up solve and the EV are clamped by the engine to the logical processors.
echo   2. GPU: CUDA and OpenCL against the CPU (equity, the heads-up best response, the desktop GPU self-test). Without a
echo      usable GPU these checks are BLOCKED (nothing about a GPU was tested), never passed.
echo.
echo   Runtime: an ESTIMATE of 30 to 60 minutes (not measured on a PC yet). Memory: about 2.2 GB at most ^(the largest
echo   workload took 2,180 MiB on the development machine^); about 0.7 GB of temporary files in the TEMP folder.
echo   Close other programs first: other work on the PC changes the timings. Nothing is installed or downloaded; it
echo   uses Windows PowerShell and the programs in this folder (mwcli.exe, EightMax.exe).
echo   Options from a console: -Threads 1,2,4,8 (other thread counts), -Repeats 1, -SkipThreads, -SkipGpu.
echo.
echo   When it finishes, send back this one file:  EightMax-5.37-PC-results-^<date-time^>.zip
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0validation\5.37\T\pc-537.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if "%m_result%"=="0" (echo Done: every check passed. Send back the results zip.) else if "%m_result%"=="3" (echo Done: no check failed, but some were BLOCKED or not run ^(for example no GPU^). Send back the results zip.) else (echo A check FAILED or the run stopped. Send back the results zip and the window text.)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
