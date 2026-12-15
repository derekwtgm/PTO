@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.25: rbes against the default trainer with Compact and Detailed hand groups at 256 s ^(about 2 hours^)
echo   rg-hu-flop and rg-flop3c, seeds 5251 to 5260, at most six runs at a time ^(-Jobs N changes it^). Close other heavy programs and leave the PC alone.
echo   It can be interrupted: start it again and it continues with the units that are missing. No GPU is used.
echo   The rules were written before any run ^(source\tools\plan-5.25.json: item 3, amendments 1 and 2^).
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit525\group256.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
echo Send back from the folder grouped-rbes-results: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
