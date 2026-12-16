@echo off
setlocal
rem EightMax Test Workbench 0.37.0 Milestone 6.6 (package E): ENDURANCE RUN ON THIS PC (docs\ENDURANCE-0.37.0-M6.6.md).
rem   RUN-ENDURANCE-0370M66.cmd [1h, 4h or 8h] [results folder]
rem The 8-hour run is a PC test: GitHub-hosted jobs stop at 6 hours, so 8 h is BLOCKED on CI. 1 h and 4 h also run on CI.
rem What runs: tools\endurance-0370m65.cjs --profile P (the 6.5 cycle plus the Milestone 6.6 kinds: postflop-root MCCFR, heads-up DCFR,
rem 3-way postflop, linked, cached vs uncached, engine switch, checkpoint resume, cancel, memory pressure), threads 2, memory 1024 MiB,
rem with the engines of this package (solvers\). Nothing is installed. Gameplay, capture and input are not used. Close other heavy programs.
cd /d "%~dp0"
set "EM_PROFILE=%~1"
if "%EM_PROFILE%"=="" set "EM_PROFILE=8h"
if /i not "%EM_PROFILE%"=="1h" if /i not "%EM_PROFILE%"=="4h" if /i not "%EM_PROFILE%"=="8h" (
  echo Choose the profile 1h, 4h or 8h, for example: RUN-ENDURANCE-0370M66.cmd 8h
  exit /b 2
)
set "EM_NODE=%~dp0runtime\node\node.exe"
if not exist "%EM_NODE%" (
  echo RESULT: NOT RUN - the bundled runtime runtime\node\node.exe is missing from this folder.
  exit /b 3
)
if not exist "%~dp0tools\endurance-0370m65.cjs" (
  echo RESULT: NOT RUN - tools\endurance-0370m65.cjs is missing from this folder.
  exit /b 3
)
set "EM_OUT=%~2"
if "%EM_OUT%"=="" set "EM_OUT=%USERPROFILE%\EightMax-endurance\0370m66-%EM_PROFILE%-%RANDOM%%RANDOM%"
echo EightMax 0.37.0 Milestone 6.6 endurance, profile %EM_PROFILE%. Results: "%EM_OUT%"
echo The run takes the whole profile duration. Ctrl+C once stops it after the job in progress (then it is judged as usual).
"%EM_NODE%" "%~dp0tools\endurance-0370m65.cjs" --profile %EM_PROFILE% --threads 2 --mem-mib 1024 --out "%EM_OUT%"
set "EM_EXIT=%ERRORLEVEL%"
if "%EM_EXIT%"=="0" echo RESULT: PASS - every rule was judged and passed.
if "%EM_EXIT%"=="1" echo RESULT: FAIL - see judgement.json failing and summary.md in the results folder.
if "%EM_EXIT%"=="2" echo RESULT: FAIL - usage error or the results folder already holds a run.
if "%EM_EXIT%"=="3" echo RESULT: BLOCKED - no usable engine with a verified identity, or the service did not start.
if "%EM_EXIT%"=="5" echo RESULT: NOT JUDGED - the run ran, but a rule was only recorded (judgement.json notJudged; a skipped job makes it SKIPPED). This is not a pass.
if not "%EM_EXIT%"=="0" if not "%EM_EXIT%"=="1" if not "%EM_EXIT%"=="2" if not "%EM_EXIT%"=="3" if not "%EM_EXIT%"=="5" echo RESULT: FAIL - unexpected exit %EM_EXIT% (for example Node.js crashed); see the console above and the results folder.
echo Send the whole results folder: "%EM_OUT%"
exit /b %EM_EXIT%
