@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.25: the candidate rbes-5.25-uniform on the 20 seeds of rg-river3 ^(about 1.5 hours^)
echo   Each seed is trained to the deal count rbes-5.10-v1 reached there in 1,024 s on this PC in 5.23; at most six runs at a time.
echo   It can be interrupted: start it again and it continues with the runs that are missing. No GPU is used.
echo   The rules were written before any run ^(source\tools\plan-5.25.json: item 2 and amendment 4^).
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit525\uniform.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
echo Send back from the folder rbes-uniform-results: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
