@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.23: rbes against the default trainer at 1,024 s on rg-turn4 and rg-river3 ^(about 4 hours^)
echo   Seeds 5131 to 5150, six runs at a time ^(-Jobs N changes it^). Close other heavy programs and leave the PC alone.
echo   It can be interrupted: start it again and it continues with the units that are missing. No GPU is used.
echo   The rules were written before any run ^(source\tools\kit523\plan-5.23.json^).
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit523\rbes1024.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
echo Send back from the folder rbes-1024-results: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
