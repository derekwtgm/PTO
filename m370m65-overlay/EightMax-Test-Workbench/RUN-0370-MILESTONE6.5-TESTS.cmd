@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 - MILESTONE 6.5 TESTS (every test that needs this computer's hardware, plus every 6.4 test)
rem Nothing needs to be installed: these tests use only the bundled Node.js (runtime\node\node.exe). Choice S uses no Node.js at all.
rem Python is never needed (the PC has none; the standalone run uses the committed reference instead).
rem   A  Startup verification        Milestone 6.5 files, release record, every executable identical to Milestone 6.4, the engine
rem                                  folders, the launchers use only the bundled Node.js, the Python status (informational), the
rem                                  ZIP limits; then the Milestone 6.4 startup verification. 1-3 minutes.
rem   X  Milestone 6.5 test suites   every tests\*-0370m65.test.cjs suite with the engines of this computer. 5-20 minutes.
rem   E  Engine install / rollback   the engine manager in a data folder of its own (your selection is not touched): list, verify,
rem                                  select each usable engine, roll back; optionally install an extracted EightMax 5.36 release
rem                                  folder (you are asked for it). 2-10 minutes.
rem   S  Standalone solver checks    EightMax 5.36 and EightMax 5.35 ALONE (no Workbench code, no Node.js): the first integration
rem                                  decision trained and read by each program, compared with the committed expectations. 1-3 min.
rem   T  Thread sweep                1, 2, 4, 6, 8, 12, 16 and 24 threads (package M). About 1-6 hours.
rem   G  GPU benchmark               equity on CPU, CUDA and OpenCL with agreement checks (package M). About 10-60 minutes.
rem   D  8-hour endurance            resource sampling and fault injection for 8 hours (package E). About 8 hours 30 minutes.
rem   V  4K user interface           the Milestone 6.4 4K display check (3840 x 2160 at 125 %% only; THE MOUSE MOVES) and the 6.5
rem                                  Solver Analysis panel at 4K. 35-60 minutes.
rem   I  Everything short            A, X, E and S. 10-35 minutes - recommended first.
rem   O  Milestone 6.4 tests         opens the unchanged Milestone 6.4 menu (RUN-0370-MILESTONE6.4-TESTS.cmd, choices A to W).
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M6.5-(date)-(time)-(mode)\ (never inside this folder).
rem Without the menu (advanced, CI):  RUN-0370-MILESTONE6.5-TESTS.cmd A or X or E or S or T or G or D or V or I ["results folder"]
rem Exit codes: 0 PASS  1 FAIL or NOT RUN  2 test-runner error or interrupted  4 a standalone check could not run (S)
rem             5 the launcher could not start the test
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
title EightMax 0.37.0 Milestone 6.5 tests
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_INTERACTIVE=1"
if defined GITHUB_ACTIONS set "EM_INTERACTIVE="
if defined EIGHTMAX_NONINTERACTIVE set "EM_INTERACTIVE="
set "EM_RC=5"
set "EM_PROBLEM="
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
rem The EightMax 5.36 program pinned for choice S. TODO-MERGE: set from the 5.36 release record (package S) when
rem solvers\eightmax-5.36 is filled; while it says TODO-MERGE the 5.36 check reports NOT RUN.
set "EM_PIN536=TODO-MERGE"
set "EM_BUILD536=TODO-MERGE"
echo(
echo  EightMax Test Workbench 0.37.0 - Milestone 6.5 tests (hardware tests of this computer)
echo  =====================================================================================
echo  Nothing needs to be installed and Python is not needed. Only choice V opens simulator windows AND MOVES THE MOUSE.
echo(

set "EM_OUTROOT=%~2"
if not defined EM_OUTROOT if defined LOCALAPPDATA set "EM_OUTROOT=%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults"
if not defined EM_OUTROOT set "EM_OUTROOT=%TEMP%\EightMax-Test-Workbench\TestResults"
if "%EM_OUTROOT:~-1%"=="\" set "EM_OUTROOT=%EM_OUTROOT:~0,-1%"
if not exist "%EM_OUTROOT%" mkdir "%EM_OUTROOT%" >nul 2>&1
if not exist "%EM_OUTROOT%" set "EM_OUTROOT=%TEMP%\EightMax-Test-Workbench\TestResults"
if not exist "%EM_OUTROOT%" mkdir "%EM_OUTROOT%" >nul 2>&1

call :check_app
if defined EM_PROBLEM goto :launcher_failure

set "EM_KEY=%~1"
if defined EM_KEY goto :have_key
if not defined EM_INTERACTIVE set "EM_KEY=I"
if not defined EM_INTERACTIVE goto :have_key

:show_menu
echo  Choose what to run:
echo(
echo    A  Startup verification, Milestone 6.5 and 6.4 (1-3 minutes)
echo    X  Milestone 6.5 test suites (5-20 minutes)
echo    E  Engine install and rollback (2-10 minutes)
echo    S  Standalone solver checks: EightMax 5.36 and 5.35 alone, no Node.js (1-3 minutes)
echo    T  Thread sweep 1 to 24 threads (1-6 hours)
echo    G  GPU benchmark: CPU, CUDA, OpenCL (10-60 minutes)
echo    D  8-hour endurance (about 8 hours 30 minutes)
echo    V  4K user interface: only at 3840 x 2160 and 125 %% scaling - THE MOUSE MOVES (35-60 minutes)
echo    I  Everything short: A, X, E and S (10-35 minutes) - recommended first
echo    O  The Milestone 6.4 tests (the unchanged 6.4 menu)
echo    Q  Quit
echo(
echo  Results are saved under:
echo    "%EM_OUTROOT%"
echo(
set "EM_KEY="
choice /c AXESTGDVIOQ /n /m "Press A, X, E, S, T, G, D, V, I, O or Q: "
set "EM_K=%ERRORLEVEL%"
if "%EM_K%"=="1" set "EM_KEY=A"
if "%EM_K%"=="2" set "EM_KEY=X"
if "%EM_K%"=="3" set "EM_KEY=E"
if "%EM_K%"=="4" set "EM_KEY=S"
if "%EM_K%"=="5" set "EM_KEY=T"
if "%EM_K%"=="6" set "EM_KEY=G"
if "%EM_K%"=="7" set "EM_KEY=D"
if "%EM_K%"=="8" set "EM_KEY=V"
if "%EM_K%"=="9" set "EM_KEY=I"
if "%EM_K%"=="10" set "EM_KEY=O"
if "%EM_K%"=="11" set "EM_KEY=Q"
if defined EM_KEY goto :have_key
set /p "EM_KEY=Type one of the letters and press Enter: "

:have_key
set "EM_MODE="
if /i "%EM_KEY%"=="A" set "EM_MODE=startup"
if /i "%EM_KEY%"=="X" set "EM_MODE=suites"
if /i "%EM_KEY%"=="E" set "EM_MODE=engines"
if /i "%EM_KEY%"=="T" set "EM_MODE=threads"
if /i "%EM_KEY%"=="G" set "EM_MODE=gpu"
if /i "%EM_KEY%"=="D" set "EM_MODE=endurance8"
if /i "%EM_KEY%"=="V" set "EM_MODE=ui4k"
if /i "%EM_KEY%"=="I" set "EM_MODE=all-short"
if /i "%EM_KEY%"=="Q" goto :quit
if /i "%EM_KEY%"=="S" goto :standalone_only
if /i "%EM_KEY%"=="O" goto :milestone64
if /i "%EM_MODE%"=="engines" goto :ask_engine
if /i "%EM_MODE%"=="all-short" goto :all_short
if defined EM_MODE goto :run
echo  Unknown choice "%EM_KEY%".
if defined EM_INTERACTIVE goto :show_menu
set "EM_PROBLEM=Unknown choice %EM_KEY% (use A, X, E, S, T, G, D, V, I or O)."
goto :launcher_failure

:ask_engine
call :ask_folder
goto :run

:ask_folder
rem the typed folder goes to the runner in EIGHTMAX_M65_ENGINE_FOLDER and is never expanded on a command line here
rem (choices E and I; without a folder the install test is reported as NOT RUN, never as a pass)
if not defined EM_INTERACTIVE goto :eof
echo(
echo  To test installing an engine, type the folder of an extracted EightMax 5.36 release (the folder that holds
echo  TRUSTED-ENGINES-ADDITION.json), or just press Enter to skip the install test.
set "EIGHTMAX_M65_ENGINE_FOLDER="
set /p "EIGHTMAX_M65_ENGINE_FOLDER=Folder: "
goto :eof

:run
echo(
echo  Running mode %EM_MODE% ...
echo  Progress is shown below and written to progress.log in the results folder.
echo(
"%EM_NODE%" "%EM_APP%\tools\m65-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
call :report_run
goto :finish

:all_short
rem the engine folder question of E is asked first, so the long parts then run without waiting for an answer
call :ask_folder
set "EM_MODE=startup"
call :run_one
set "EM_RC_ALL=%EM_RC%"
set "EM_MODE=suites"
call :run_one
if not "%EM_RC%"=="0" set "EM_RC_ALL=%EM_RC%"
set "EM_MODE=engines"
call :run_one
if not "%EM_RC%"=="0" set "EM_RC_ALL=%EM_RC%"
call :standalone
if "%EM_RC%"=="4" set "EM_RC=1"
if not "%EM_RC%"=="0" set "EM_RC_ALL=%EM_RC%"
set "EM_RC=%EM_RC_ALL%"
echo(
echo  ==========================================================================
if "%EM_RC%"=="0" echo  Everything short PASSED (A, X, E and S).
if not "%EM_RC%"=="0" echo  Everything short did NOT pass (exit code %EM_RC%): see each part above and its SUMMARY.txt.
goto :finish

:run_one
echo(
echo  Running mode %EM_MODE% ...
"%EM_NODE%" "%EM_APP%\tools\m65-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
call :report_run
goto :eof

:report_run
echo(
echo  --------------------------------------------------------------------------
if "%EM_RC%"=="0" echo  %EM_MODE%: the tests that ran PASSED (exit code 0). SKIPPED and NOT RUN items are listed below and in SUMMARY.txt; they are not passes.
if "%EM_RC%"=="1" echo  %EM_MODE%: some tests FAILED or were NOT RUN (exit code 1). SUMMARY.txt in the results folder names each one.
if "%EM_RC%"=="2" echo  %EM_MODE%: the test runner failed, was interrupted or refused a setting (exit code 2). See progress.log.
set "EM_LAST="
if exist "%EM_OUTROOT%\last-0370m65-run.txt" for /f "usebackq delims=" %%L in ("%EM_OUTROOT%\last-0370m65-run.txt") do if not defined EM_LAST set "EM_LAST=%%L"
set "EM_RESULTLINE="
if exist "%EM_OUTROOT%\last-0370m65-run.txt" for /f "usebackq skip=2 delims=" %%L in ("%EM_OUTROOT%\last-0370m65-run.txt") do if not defined EM_RESULTLINE set "EM_RESULTLINE=%%L"
if defined EM_RESULTLINE echo  RESULT: %EM_RESULTLINE%
if defined EM_LAST echo  Results folder:
if defined EM_LAST echo    "%EM_LAST%"
if defined EM_LAST if exist "%EM_LAST%.zip" echo  Diagnostic ZIP to send back:
if defined EM_LAST if exist "%EM_LAST%.zip" echo    "%EM_LAST%.zip"
goto :eof

:standalone_only
call :standalone
goto :finish

:standalone
rem Choice S: no Node.js, no Workbench code. EightMax 5.35 by the unchanged Milestone 6.4 script, then EightMax 5.36 below.
echo(
echo  Standalone check of EightMax 5.35 (STANDALONE-SOLVER-CHECK.cmd, unchanged since Milestone 6.4) ...
call "%EM_APP%\STANDALONE-SOLVER-CHECK.cmd" 500000 "%EM_OUTROOT%\StandaloneSolverCheck-5.35"
set "EM_RC535=%ERRORLEVEL%"
echo(
echo  Standalone check of EightMax 5.36 ...
call :standalone536 "%EM_OUTROOT%\StandaloneSolverCheck-5.36"
set "EM_RC536=%ERRORLEVEL%"
echo(
echo  --------------------------------------------------------------------------
echo  EightMax 5.35 standalone: exit %EM_RC535%    EightMax 5.36 standalone: exit %EM_RC536%    (0 identical, 1 different, 4 not run, 5 missing)
set "EM_RC=0"
if not "%EM_RC536%"=="0" set "EM_RC=4"
if not "%EM_RC535%"=="0" set "EM_RC=4"
if "%EM_RC536%"=="1" set "EM_RC=1"
if "%EM_RC535%"=="1" set "EM_RC=1"
goto :eof

:standalone536
rem The same committed decision as the 5.35 check: EightMax 5.36 must reproduce every 5.35 result bit for bit (state, node output,
rem EV bits; design 2.1), so the committed expectations in examples\solver-analysis\first-integration apply unchanged.
setlocal
set "EM_EXE=%EM_APP%\solvers\eightmax-5.36\mwcli.exe"
set "EM_FI=%EM_APP%\examples\solver-analysis\first-integration"
set "EM_OUT=%~1"
set "EM_FAIL="
if "%EM_PIN536%"=="TODO-MERGE" (
  echo NOT RUN: the EightMax 5.36 program is not pinned in this launcher yet ^(TODO-MERGE, package S^). This is not a pass.
  endlocal & exit /b 4
)
if not exist "%EM_EXE%" (
  echo NOT RUN: the EightMax 5.36 program is missing: "%EM_EXE%"
  endlocal & exit /b 5
)
for %%F in (standalone-spec.json standalone-node-request.json standalone-ev-request.json expected-sha256.txt) do if not exist "%EM_FI%\%%F" (
  echo NOT RUN: the committed file is missing: "%EM_FI%\%%F"
  endlocal & exit /b 5
)
if not exist "%EM_OUT%" mkdir "%EM_OUT%"
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
echo EightMax 5.36 standalone solver check> "%EM_OUT%\result.txt"
for /f "tokens=1,2" %%a in ('type "%EM_FI%\expected-sha256.txt"') do set "EM_X_%%a=%%b"
set "EM_SHA="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_EXE%" SHA256') do if not defined EM_SHA set "EM_SHA=%%H"
set "EM_SHA=%EM_SHA: =%"
echo mwcli.exe SHA-256 %EM_SHA%>> "%EM_OUT%\result.txt"
if /i not "%EM_SHA%"=="%EM_PIN536%" (
  echo FAIL solvers\eightmax-5.36\mwcli.exe is not the pinned EightMax 5.36 program: %EM_SHA%
  endlocal & exit /b 1
)
echo ok   mwcli.exe is the pinned EightMax 5.36 program
"%EM_EXE%" --build-id > "%EM_OUT%\build-id.txt"
findstr /x /c:"EightMaxBuild=%EM_BUILD536%" "%EM_OUT%\build-id.txt" >nul
if errorlevel 1 (
  echo FAIL --build-id did not answer EightMaxBuild=%EM_BUILD536%
  endlocal & exit /b 1
)
echo ok   build id EightMaxBuild=%EM_BUILD536%
echo Training %EM_X_deals% deals ^(2 threads, 2048 MiB^) ...
"%EM_EXE%" "%EM_FI%\standalone-spec.json" %EM_X_deals% 2 "%EM_OUT%\study.state" 2048 > "%EM_OUT%\train.json" 2> "%EM_OUT%\train-stderr.txt"
if errorlevel 1 goto :s536_failed
set "EM_STATE="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_OUT%\study.state" SHA256') do if not defined EM_STATE set "EM_STATE=%%H"
set "EM_STATE=%EM_STATE: =%"
"%EM_EXE%" --node "%EM_FI%\standalone-spec.json" "%EM_OUT%\study.state" "%EM_FI%\standalone-node-request.json" 2048 > "%EM_OUT%\node.json" 2> "%EM_OUT%\node-stderr.txt"
if errorlevel 1 goto :s536_failed
"%EM_EXE%" --ev "%EM_FI%\standalone-spec.json" "%EM_OUT%\study.state" "%EM_FI%\standalone-ev-request.json" 2048 > "%EM_OUT%\ev.json" 2> "%EM_OUT%\ev-stderr.txt"
if errorlevel 1 goto :s536_failed
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
set "EM_NODESHA="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_OUT%\node.json" SHA256') do if not defined EM_NODESHA set "EM_NODESHA=%%H"
set "EM_NODESHA=%EM_NODESHA: =%"
if /i "%EM_STATE%"=="%EM_X_state%" (echo ok   trained state SHA-256 %EM_STATE%) else (
  echo DIFFERENT trained state SHA-256 %EM_STATE% - expected %EM_X_state%
  set "EM_FAIL=1"
)
set "EM_NODEMATCH="
if /i "%EM_NODESHA%"=="%EM_X_node%" set "EM_NODEMATCH=lf"
if not defined EM_NODEMATCH if defined EM_X_nodecrlf if /i "%EM_NODESHA%"=="%EM_X_nodecrlf%" set "EM_NODEMATCH=crlf"
if defined EM_NODEMATCH (echo ok   node output identical ^(%EM_NODEMATCH% line ends^) %EM_NODESHA%) else (
  echo DIFFERENT node output %EM_NODESHA% - expected %EM_X_node% ^(LF^) or %EM_X_nodecrlf% ^(CRLF^)
  set "EM_FAIL=1"
)
for %%B in (%EM_X_evbits%) do (
  findstr /c:"%%B" "%EM_OUT%\ev.json" >nul
  if errorlevel 1 (
    echo DIFFERENT EV bits: %%B not in ev.json
    set "EM_FAIL=1"
  ) else (
    echo ok   EV bits %%B
  )
)
if defined EM_FAIL (
  echo RESULT DIFFERENT>> "%EM_OUT%\result.txt"
  echo RESULT: EightMax 5.36 alone does NOT reproduce the committed expectations - "%EM_OUT%"
  endlocal & exit /b 1
)
echo RESULT OK>> "%EM_OUT%\result.txt"
echo RESULT: EightMax 5.36 alone reproduces the committed expectations - "%EM_OUT%\result.txt"
endlocal & exit /b 0
:s536_failed
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
echo FAIL the EightMax 5.36 program ended with an error - see the *-stderr.txt files in "%EM_OUT%"
echo RESULT FAILED>> "%EM_OUT%\result.txt"
endlocal & exit /b 1

:milestone64
call "%EM_APP%\RUN-0370-MILESTONE6.4-TESTS.cmd"
set "EM_RC=%ERRORLEVEL%"
endlocal & exit /b %EM_RC%

:quit
endlocal & exit /b 0

:launcher_failure
set "EM_RC=5"
set "EM_FAIL=%TEMP%\EightMax-0370-M65-launcher-failure.txt"
>"%EM_FAIL%" echo EightMax Test Workbench 0.37.0 Milestone 6.5 - the launcher could not run the tests
>>"%EM_FAIL%" echo Time: %date% %time%
>>"%EM_FAIL%" echo Problem: "%EM_PROBLEM%"
>>"%EM_FAIL%" echo Launcher: "%~f0"
>>"%EM_FAIL%" echo Application folder: "%EM_APP%"
>>"%EM_FAIL%" ver
echo(
echo  THE TESTS COULD NOT BE STARTED.
echo  %EM_PROBLEM%
echo  A diagnostic file was saved:
echo    "%EM_FAIL%"
goto :finish

:finish
echo(
if defined EM_INTERACTIVE pause
endlocal & exit /b %EM_RC%

:check_app
set "EM_MISSING="
for %%F in ("runtime\node\node.exe" "tools\m65-0370-tests.cjs" "tools\m64-0370-tests.cjs" "tools\m63-0370-tests.cjs" "tools\engine-manager-0370m65.cjs" "tools\standalone-run-0370m64.cjs" "analysis\engine-manager.cjs" "analysis\mwcli-bridge.cjs" "solvers\TRUSTED-ENGINES.json" "solvers\eightmax-5.35\mwcli.exe" "native\mwcli.exe" "release-0370-m65.json" "release-0370-m64.json" "RUN-0370-MILESTONE6.4-TESTS.cmd" "STANDALONE-SOLVER-CHECK.cmd" "ENGINES.cmd" "examples\solver-analysis\first-integration\expected-sha256.txt" "SHA256SUMS.txt") do if not exist "%EM_APP%\%%~F" call :add_missing "%%~F"
if not defined EM_MISSING goto :eof
set "EM_PROBLEM=This file must be run from the extracted EightMax-Test-Workbench folder, but files are missing: %EM_MISSING%. Extract the complete ZIP into a new folder and run it from there."
echo "%EM_APP%" | find /i ".zip\" >nul && set "EM_PROBLEM=This file was started from inside the ZIP. Right-click the ZIP, choose Extract All, then run RUN-0370-MILESTONE6.5-TESTS.cmd from the extracted EightMax-Test-Workbench folder."
goto :eof
:add_missing
if defined EM_MISSING set "EM_MISSING=%EM_MISSING%, %~1"
if not defined EM_MISSING set "EM_MISSING=%~1"
goto :eof
