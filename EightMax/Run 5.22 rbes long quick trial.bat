@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.22, item 2: rbes against the default trainer at 0.5 s and 2 s ^(QUICK TRIAL, never a result^) on this PC ^(eqtime.exe rbes-long^).
echo   Six WIDE games, seeds 5131 to 5150, both trainers, one thread a run, six runs at a time ^(--jobs N changes it^).
echo   Expected: two to five minutes. It must end with "L1 self-check ... 12 of 12 identical: PASSED". Close other heavy programs and leave the PC alone.
echo   It can be interrupted: start it again and it continues with the units that are missing.
echo   The rule was written before any run ^(release-5.22\plan-5.22.json, item 2; CONVERGENCE-5.22.md^). No GPU is used.
echo.
eqtime.exe rbes-long --quick %*
set "eq_result=%errorlevel%"
echo.
echo Exit status: %eq_result%
echo Send back the folder rbes-long-quick without its "units" subfolder: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %eq_result%
