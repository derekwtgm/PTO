@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.22, item 2: rbes against the default trainer at 64 s ^(the 64 s family alone^) on this PC ^(eqtime.exe rbes-long^).
echo   Six WIDE games, seeds 5131 to 5150, both trainers, one thread a run, six runs at a time ^(--jobs N changes it^).
echo   Expected: about 45 minutes ^(6 jobs^). Run the full launcher later to add the 256 s family to the same folder. Close other heavy programs and leave the PC alone.
echo   It can be interrupted: start it again and it continues with the units that are missing.
echo   The rule was written before any run ^(release-5.22\plan-5.22.json, item 2; CONVERGENCE-5.22.md^). No GPU is used.
echo.
set "EM_TL_EMLIMIT=" & set "EM_TL_EMERROR="
for /f "tokens=1,*" %%a in ('powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\threadlimit.ps1"') do set "EM_TL_%%a=%%b"
if defined EM_TL_EMERROR goto :em_tl_bad
if not defined EM_TL_EMLIMIT goto :em_tl_bad
for /f "tokens=1-4" %%a in ("%EM_TL_EMLIMIT%") do set "EM_MASK=%%a" & set "EIGHTMAX_THREADS=%%b" & set "EM_ALL=%%c" & set "EM_JOBS=%%d"
echo Thread limit: %EIGHTMAX_THREADS% of %EM_ALL% logical processors; eqtime.exe runs %EM_JOBS% unit^(s^) at a time. To change it, put a number or
echo the word all in threads.txt beside this launcher, or set EIGHTMAX_THREADS.  [plan-5.28.json item 5]
echo.
start "" /b /wait /affinity %EM_MASK% eqtime.exe rbes-long --only64 --jobs %EM_JOBS% %*
set "eq_result=%errorlevel%"
goto :em_tl_end
:em_tl_bad
echo The thread limit could not be read: %EM_TL_EMERROR%
set "eq_result=2"
goto :em_tl_end
:em_tl_end
echo.
echo Exit status: %eq_result%
echo Send back the folder rbes-long-results without its "units" subfolder: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %eq_result%
