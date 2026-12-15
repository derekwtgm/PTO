@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.23: the measurement check: both measurements in their quick form ^(about 5 minutes; never a result^)
echo   It must end with "Measurement check: ... PASSED".
echo   The rules were written before any run ^(source\tools\kit523\plan-5.23.json^).
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\tools\kit523\check.ps1" %*
set "m_result=%errorlevel%"
echo.
echo Exit status: %m_result%
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
