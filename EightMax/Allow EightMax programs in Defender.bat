@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.24: let Microsoft Defender run the four programs of this folder ^(EightMax.exe, mwcli.exe, eqtime.exe,
echo   gpustress.exe^): one exclusion per program, restored from quarantine if it is missing, and each one checked
echo   against SHA256SUMS.txt of this release ^(a program that does not match loses its exclusion again^).
echo   Windows asks for administrator permission once. Use it only if Defender flags or removes one of them.
echo.
if not exist "%~dp0source\tools\allow_defender524.ps1" (
  echo source\tools\allow_defender524.ps1 is missing. Run this from the EightMax folder of the release.
  if not defined EIGHTMAX_NO_PAUSE pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Start-Process powershell -Verb RunAs -Wait -PassThru -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-Command','& ''%~dp0source\tools\allow_defender524.ps1'' *> ''%~dp0allow-defender-5.24.log''; exit $LASTEXITCODE'; exit $p.ExitCode"
set "m_result=%errorlevel%"
if exist "%~dp0allow-defender-5.24.log" type "%~dp0allow-defender-5.24.log"
echo.
echo Exit status: %m_result% ^(0 = the four programs are allowed and are the files of this release^)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %m_result%
