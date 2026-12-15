@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.14: equal-training-time experiments on this PC (eqtime.exe).
echo   part 1, pruning: the default trainer against the two pruning algorithms, 20 games, exact NashConv
echo   part 2, threads: rbes on one thread against rbes with frozen batches on 8 threads, 6 games
echo   part 3, scaling: sampled deals per second by batch size and thread count on two fixtures
echo This takes about two to two and a half hours. Close other heavy programs and leave the PC alone.
echo It can be interrupted: start it again and it continues with the units that are missing.
echo Nothing is installed and no GPU is used. The rules are in CONVERGENCE-5.14.md and in each plan.json.
echo.
set "EM_TL_EMLIMIT=" & set "EM_TL_EMERROR="
for /f "tokens=1,*" %%a in ('powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\threadlimit.ps1"') do set "EM_TL_%%a=%%b"
if defined EM_TL_EMERROR goto :em_tl_bad
if not defined EM_TL_EMLIMIT goto :em_tl_bad
for /f "tokens=1-4" %%a in ("%EM_TL_EMLIMIT%") do set "EM_MASK=%%a" & set "EIGHTMAX_THREADS=%%b" & set "EM_ALL=%%c" & set "EM_JOBS=%%d"
echo Thread limit: %EIGHTMAX_THREADS% of %EM_ALL% logical processors; eqtime.exe runs %EM_JOBS% unit^(s^) at a time. To change it, put a number or
echo the word all in threads.txt beside this launcher, or set EIGHTMAX_THREADS.  [plan-5.28.json item 5]
echo.
start "" /b /wait /affinity %EM_MASK% eqtime.exe all --jobs %EM_JOBS% %*
set "eq_result=%errorlevel%"
goto :em_tl_end
:em_tl_bad
echo The thread limit could not be read: %EM_TL_EMERROR%
set "eq_result=2"
goto :em_tl_end
:em_tl_end
echo.
echo Exit status: %eq_result%
echo Send back the folder equal-time-results without its "units" subfolders:
echo   pruning\summary.txt summary.json raw.jsonl plan.json machine.txt, the same five of threads,
echo   scaling\scaling.txt and scaling.json.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %eq_result%
