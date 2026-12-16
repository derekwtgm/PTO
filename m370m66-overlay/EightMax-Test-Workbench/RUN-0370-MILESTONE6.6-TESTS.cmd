@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 - MILESTONE 6.6 TESTS (the tests of Milestone 6.6 that need this computer, plus every 6.5 test)
rem Nothing needs to be installed: these tests use only the bundled Node.js (runtime\node\node.exe). Choice S uses no Node.js at all.
rem Python is never needed.
rem   A  Startup verification        Milestone 6.6 files, release record, every executable identical to Milestone 6.5, the bundled
rem                                  engines (5.37, 5.36, 5.35, 5.1) = trust store = record, ZIP limits, release integrity, the
rem                                  launchers use only the bundled Node.js. 1-3 minutes.
rem   X  Milestone 6.6 test suites   every tests\*-0370m66.test.cjs suite with the engines of this computer. 10-30 minutes.
rem   E  Engine compatibility        each bundled engine selected in turn (a data folder of the run; your selection is not touched):
rem                                  RUN-SOLVER-ANALYSIS.cmd identity and a short analysis. 3-10 minutes.
rem   S  Standalone 5.37 check       EightMax 5.37 ALONE (no Workbench code, no Node.js): the first-integration decision trained and
rem                                  read, compared with the committed expectations (5.37 must give exactly the 5.36 results). 1-3 min.
rem   D  8-hour endurance            RUN-ENDURANCE-0370M66.cmd 8h (package E). About 8 hours 30 minutes.
rem   I  Everything short            A, X, E and S. 15-45 minutes - recommended first.
rem   O  Milestone 6.5 tests         opens the unchanged Milestone 6.5 menu (RUN-0370-MILESTONE6.5-TESTS.cmd: T, G, V and the others).
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M6.6-(date)-(time)-(mode)\ (never inside this folder).
rem Without the menu (advanced, CI):  RUN-0370-MILESTONE6.6-TESTS.cmd A or X or E or S or I ["results folder"]
rem Exit codes: 0 PASS  1 FAIL or NOT RUN  2 test-runner error or interrupted  4 the standalone check could not run (S)
rem             5 the launcher could not start the test
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
title EightMax 0.37.0 Milestone 6.6 tests
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_INTERACTIVE=1"
if defined GITHUB_ACTIONS set "EM_INTERACTIVE="
if defined EIGHTMAX_NONINTERACTIVE set "EM_INTERACTIVE="
set "EM_RC=5"
set "EM_PROBLEM="
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
rem The EightMax 5.37 program pinned for choice S: solvers\eightmax-5.37\mwcli.exe, build 7f6da16c6019e6a4
rem (BUILD-IDENTITY-5.37.md of the 5.37 tree; solvers\eightmax-5.37\IDENTITY.json; tests/fixtures/m65/pinned-engines-0370m65.cjs)
set "EM_PIN537=15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96"
set "EM_BUILD537=7f6da16c6019e6a4"
echo(
echo  EightMax Test Workbench 0.37.0 - Milestone 6.6 tests (this computer)
echo  ====================================================================
echo  Nothing needs to be installed and Python is not needed. No choice here moves the mouse (choice V of the 6.5 menu does).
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
echo    A  Startup verification, Milestone 6.6 (1-3 minutes)
echo    X  Milestone 6.6 test suites (10-30 minutes)
echo    E  Engine compatibility: 5.37, 5.36, 5.35 and 5.1 each selected, identity and a short analysis (3-10 minutes)
echo    S  Standalone check: EightMax 5.37 alone, no Node.js (1-3 minutes)
echo    D  8-hour endurance (about 8 hours 30 minutes)
echo    I  Everything short: A, X, E and S (15-45 minutes) - recommended first
echo    O  The Milestone 6.5 tests (the unchanged 6.5 menu: thread sweep, GPU, 4K and the others)
echo    Q  Quit
echo(
echo  Results are saved under:
echo    "%EM_OUTROOT%"
echo(
set "EM_KEY="
choice /c AXESDIOQ /n /m "Press A, X, E, S, D, I, O or Q: "
set "EM_K=%ERRORLEVEL%"
if "%EM_K%"=="1" set "EM_KEY=A"
if "%EM_K%"=="2" set "EM_KEY=X"
if "%EM_K%"=="3" set "EM_KEY=E"
if "%EM_K%"=="4" set "EM_KEY=S"
if "%EM_K%"=="5" set "EM_KEY=D"
if "%EM_K%"=="6" set "EM_KEY=I"
if "%EM_K%"=="7" set "EM_KEY=O"
if "%EM_K%"=="8" set "EM_KEY=Q"
if defined EM_KEY goto :have_key
set /p "EM_KEY=Type one of the letters and press Enter: "

:have_key
set "EM_MODE="
if /i "%EM_KEY%"=="A" set "EM_MODE=startup"
if /i "%EM_KEY%"=="X" set "EM_MODE=suites"
if /i "%EM_KEY%"=="E" set "EM_MODE=engines"
if /i "%EM_KEY%"=="Q" goto :quit
if /i "%EM_KEY%"=="S" goto :standalone_only
if /i "%EM_KEY%"=="D" goto :endurance8
if /i "%EM_KEY%"=="I" goto :all_short
if /i "%EM_KEY%"=="O" goto :milestone65
if defined EM_MODE goto :run
echo  Unknown choice "%EM_KEY%".
if defined EM_INTERACTIVE goto :show_menu
set "EM_PROBLEM=Unknown choice %EM_KEY% (use A, X, E, S, D, I or O)."
goto :launcher_failure

:run
call :run_one
goto :finish

:all_short
set "EM_MODE=all-short"
call :run_one
set "EM_RC_ALL=%EM_RC%"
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
echo  Progress is shown below and written to progress.log in the results folder.
echo(
"%EM_NODE%" "%EM_APP%\tools\m66-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
echo(
echo  --------------------------------------------------------------------------
if "%EM_RC%"=="0" echo  %EM_MODE%: PASS (exit code 0). SKIPPED tests are listed in SUMMARY.txt; they are not passes.
if "%EM_RC%"=="1" echo  %EM_MODE%: something FAILED or was NOT RUN (exit code 1). SUMMARY.txt in the results folder names each one.
if "%EM_RC%"=="2" echo  %EM_MODE%: the test runner failed, was interrupted or refused a setting (exit code 2). See progress.log.
set "EM_LAST="
if exist "%EM_OUTROOT%\last-0370m66-run.txt" for /f "usebackq delims=" %%L in ("%EM_OUTROOT%\last-0370m66-run.txt") do if not defined EM_LAST set "EM_LAST=%%L"
if defined EM_LAST echo  Results folder - send it back as a ZIP (right-click, Send to, Compressed folder):
if defined EM_LAST echo    "%EM_LAST%"
goto :eof

:standalone_only
call :standalone
goto :finish

:standalone
echo(
echo  Standalone check of EightMax 5.37 ...
call :standalone537 "%EM_OUTROOT%\StandaloneSolverCheck-5.37"
set "EM_RC=%ERRORLEVEL%"
echo  EightMax 5.37 standalone: exit %EM_RC%    (0 identical, 1 different or failed, 4 not run, 5 missing)
goto :eof

:standalone537
setlocal
set "EM_EXE=%EM_APP%\solvers\eightmax-5.37\mwcli.exe"
set "EM_FI=%EM_APP%\examples\solver-analysis\first-integration"
set "EM_OUT=%~1"
set "EM_FAIL="
if not exist "%EM_EXE%" (
  echo NOT RUN: the EightMax 5.37 program is missing: "%EM_EXE%"
  endlocal & exit /b 5
)
for %%F in (standalone-spec.json standalone-node-request.json standalone-ev-request.json expected-sha256.txt) do if not exist "%EM_FI%\%%F" (
  echo NOT RUN: the committed file is missing: "%EM_FI%\%%F"
  endlocal & exit /b 5
)
if not exist "%EM_OUT%" mkdir "%EM_OUT%"
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
echo EightMax 5.37 standalone solver check> "%EM_OUT%\result.txt"
for /f "tokens=1,2" %%a in ('type "%EM_FI%\expected-sha256.txt"') do set "EM_X_%%a=%%b"
set "EM_SHA="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_EXE%" SHA256') do if not defined EM_SHA set "EM_SHA=%%H"
set "EM_SHA=%EM_SHA: =%"
echo mwcli.exe SHA-256 %EM_SHA%>> "%EM_OUT%\result.txt"
if /i not "%EM_SHA%"=="%EM_PIN537%" (
  echo FAIL solvers\eightmax-5.37\mwcli.exe is not the pinned EightMax 5.37 program: %EM_SHA%
  echo RESULT FAILED>> "%EM_OUT%\result.txt"
  endlocal & exit /b 1
)
echo ok   mwcli.exe is the pinned EightMax 5.37 program
"%EM_EXE%" --build-id > "%EM_OUT%\build-id.txt"
findstr /x /c:"EightMaxBuild=%EM_BUILD537%" "%EM_OUT%\build-id.txt" >nul
if errorlevel 1 (
  echo FAIL --build-id did not answer EightMaxBuild=%EM_BUILD537%
  echo RESULT FAILED>> "%EM_OUT%\result.txt"
  endlocal & exit /b 1
)
echo ok   build id EightMaxBuild=%EM_BUILD537%
echo Training %EM_X_deals% deals ^(2 threads, 2048 MiB^) ...
"%EM_EXE%" "%EM_FI%\standalone-spec.json" %EM_X_deals% 2 "%EM_OUT%\study.state" 2048 > "%EM_OUT%\train.json" 2> "%EM_OUT%\train-stderr.txt"
if errorlevel 1 goto :s537_failed
set "EM_STATE="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_OUT%\study.state" SHA256') do if not defined EM_STATE set "EM_STATE=%%H"
set "EM_STATE=%EM_STATE: =%"
"%EM_EXE%" --node "%EM_FI%\standalone-spec.json" "%EM_OUT%\study.state" "%EM_FI%\standalone-node-request.json" 2048 > "%EM_OUT%\node.json" 2> "%EM_OUT%\node-stderr.txt"
if errorlevel 1 goto :s537_failed
"%EM_EXE%" --ev "%EM_FI%\standalone-spec.json" "%EM_OUT%\study.state" "%EM_FI%\standalone-ev-request.json" 2048 > "%EM_OUT%\ev.json" 2> "%EM_OUT%\ev-stderr.txt"
if errorlevel 1 goto :s537_failed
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
  echo RESULT: EightMax 5.37 alone does NOT reproduce the committed expectations - "%EM_OUT%"
  endlocal & exit /b 1
)
echo RESULT OK>> "%EM_OUT%\result.txt"
echo RESULT: EightMax 5.37 alone reproduces the committed expectations - "%EM_OUT%\result.txt"
endlocal & exit /b 0
:s537_failed
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
echo FAIL the EightMax 5.37 program ended with an error - see the *-stderr.txt files in "%EM_OUT%"
echo RESULT FAILED>> "%EM_OUT%\result.txt"
endlocal & exit /b 1

:endurance8
call "%EM_APP%\RUN-ENDURANCE-0370M66.cmd" 8h "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
goto :finish

:milestone65
call "%EM_APP%\RUN-0370-MILESTONE6.5-TESTS.cmd"
set "EM_RC=%ERRORLEVEL%"
endlocal & exit /b %EM_RC%

:quit
endlocal & exit /b 0

:launcher_failure
set "EM_RC=5"
set "EM_FAIL=%TEMP%\EightMax-0370-M66-launcher-failure.txt"
>"%EM_FAIL%" echo EightMax Test Workbench 0.37.0 Milestone 6.6 - the launcher could not run the tests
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
for %%F in ("runtime\node\node.exe" "tools\m66-0370-tests.cjs" "tools\ci-verdict-0370m66.cjs" "tools\m65-0370-tests.cjs" "tools\engine-manager-0370m65.cjs" "analysis\engine-manager.cjs" "analysis\mwcli-bridge.cjs" "solvers\TRUSTED-ENGINES.json" "solvers\eightmax-5.37\mwcli.exe" "native\mwcli.exe" "release-0370-m66.json" "release-0370-m65.json" "RUN-0370-MILESTONE6.5-TESTS.cmd" "RUN-ENDURANCE-0370M66.cmd" "RUN-SOLVER-ANALYSIS.cmd" "ENGINES.cmd" "examples\solver-analysis\first-integration\expected-sha256.txt" "SHA256SUMS.txt") do if not exist "%EM_APP%\%%~F" call :add_missing "%%~F"
if not defined EM_MISSING goto :eof
set "EM_PROBLEM=This file must be run from the extracted EightMax-Test-Workbench folder, but files are missing: %EM_MISSING%. Extract the complete ZIP into a new folder and run it from there."
echo "%EM_APP%" | find /i ".zip\" >nul && set "EM_PROBLEM=This file was started from inside the ZIP. Right-click the ZIP, choose Extract All, then run RUN-0370-MILESTONE6.6-TESTS.cmd from the extracted EightMax-Test-Workbench folder."
goto :eof
:add_missing
if defined EM_MISSING set "EM_MISSING=%EM_MISSING%, %~1"
if not defined EM_MISSING set "EM_MISSING=%~1"
goto :eof
