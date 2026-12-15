@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.23: peak memory of both trainers at 1,024, 1,536 and 2,048 MiB ^(at most 2 hours; close other programs^)
echo   mwcli.exe --memory523: the engine on the path of the desktop application ^(train, then save the state once^).
echo   Twelve runs, one at a time, every logical processor. It can be interrupted and started again.
echo   The rules were written before any run ^(source\tools\kit523\plan-5.23.json^).
echo.
echo   Thread limit: by default half of the logical processors. To change it, put a number or the word all in
echo   threads.txt beside this launcher, or start it from a console with -Threads N.  [plan-5.28.json item 5]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit523\memory.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
echo Send back from the folder memory-5.23-results: summary.txt, summary.json, rows.jsonl, plan.json, machine.txt.
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
