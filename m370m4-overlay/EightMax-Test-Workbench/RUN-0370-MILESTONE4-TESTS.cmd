@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 - MILESTONE 4 TESTS (version-independent solver compatibility, offline strategy validation)
rem   A  Startup verification        application files and checksums, bundled Node.js, engine profiles, no engine registered,
rem                                  EightMax 5.25 not needed, embedded EightMax 5.1 unchanged and verified. About 1 minute.
rem   B  Engine compatibility        identification, build verification, unsupported versions, missing and corrupted files,
rem                                  several versions, engine replacement without a rebuild, the register, isolation, dashboard.
rem   C  Strategy validation         offline import (originals preserved) and structural validation of 5.25, 5.24 and older files.
rem   D  Solver interface            the interface 1.0 with synthetic requests, future versions and offline study responses.
rem   E  Regression                  Milestones 3, 2, 1 and 4.0 suites. About 5-10 minutes.
rem   F  Inspect an engine folder    static inspection of an unpacked EightMax release folder you choose (read only, nothing runs).
rem   G  Everything                  A, B, C, D, E (and F when a folder is given), plus the Milestone 3 simulator windows. 10-25 min.
rem No engine is started and decision execution stays disabled. Only G opens simulator windows; the mouse is never moved.
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M4-(date)-(time)-(mode)\ (never inside this folder).
rem Without the menu (advanced, CI):  RUN-0370-MILESTONE4-TESTS.cmd A|B|C|D|E|F|G ["results folder"] ["engine folder"]
rem Exit codes: 0 PASS  1 FAIL  2 test-runner error  5 the launcher could not start the test
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
title EightMax 0.37.0 Milestone 4 tests
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_INTERACTIVE=1"
if defined GITHUB_ACTIONS set "EM_INTERACTIVE="
if defined EIGHTMAX_NONINTERACTIVE set "EM_INTERACTIVE="
set "EM_RC=5"
set "EM_PROBLEM="
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
echo(
echo  EightMax Test Workbench 0.37.0 - Milestone 4 tests (solver compatibility and offline strategy validation)
echo  ========================================================================================================
echo  Nothing needs to be installed. No engine is started. Only choice G opens simulator windows; the mouse is never moved.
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

set "EM_ENGDIR=%~3"
set "EM_KEY=%~1"
if defined EM_KEY goto :have_key
if not defined EM_INTERACTIVE set "EM_KEY=G"
if not defined EM_INTERACTIVE goto :have_key

:show_menu
echo  Choose what to run:
echo(
echo    A  Startup verification (about 1 minute)
echo    B  Engine compatibility, register and dashboard section (about 1 minute)
echo    C  Strategy import and structural validation (about 1 minute)
echo    D  Solver interface 1.0 (under a minute)
echo    E  Regression: Milestones 3, 2, 1 and 4.0 (about 5-10 minutes)
echo    F  Inspect an unpacked EightMax engine folder, for example EightMax 5.25 (read only)
echo    G  Everything: A to E, F if you give a folder, and the simulator windows (10-25 minutes) - recommended
echo    Q  Quit
echo(
echo  Results are saved under:
echo    "%EM_OUTROOT%"
echo(
set "EM_KEY="
choice /c ABCDEFGQ /n /m "Press A, B, C, D, E, F, G or Q: "
set "EM_K=%ERRORLEVEL%"
if "%EM_K%"=="1" set "EM_KEY=A"
if "%EM_K%"=="2" set "EM_KEY=B"
if "%EM_K%"=="3" set "EM_KEY=C"
if "%EM_K%"=="4" set "EM_KEY=D"
if "%EM_K%"=="5" set "EM_KEY=E"
if "%EM_K%"=="6" set "EM_KEY=F"
if "%EM_K%"=="7" set "EM_KEY=G"
if "%EM_K%"=="8" set "EM_KEY=Q"
if defined EM_KEY goto :have_key
set /p "EM_KEY=Type A, B, C, D, E, F, G or Q and press Enter: "

:have_key
set "EM_MODE="
if /i "%EM_KEY%"=="A" set "EM_MODE=startup"
if /i "%EM_KEY%"=="B" set "EM_MODE=engine"
if /i "%EM_KEY%"=="C" set "EM_MODE=strategy"
if /i "%EM_KEY%"=="D" set "EM_MODE=interface"
if /i "%EM_KEY%"=="E" set "EM_MODE=regression"
if /i "%EM_KEY%"=="F" set "EM_MODE=folder"
if /i "%EM_KEY%"=="G" set "EM_MODE=all"
if /i "%EM_KEY%"=="Q" goto :quit
if defined EM_MODE goto :run
echo  Unknown choice "%EM_KEY%".
if defined EM_INTERACTIVE goto :show_menu
set "EM_PROBLEM=Unknown mode %EM_KEY% (use A, B, C, D, E, F or G)."
goto :launcher_failure

:run
if defined EM_ENGDIR goto :run_mode
if not defined EM_INTERACTIVE goto :run_mode
if /i not "%EM_MODE%"=="folder" if /i not "%EM_MODE%"=="all" goto :run_mode
echo(
echo  Path of an unpacked EightMax release folder to inspect (read only; nothing in it is started or changed),
echo  for example C:\EightMax-5.25\EightMax . Press Enter without a path to skip.
set /p "EM_ENGDIR=Folder: "
if defined EM_ENGDIR set "EM_ENGDIR=%EM_ENGDIR:"=%"
:run_mode
if defined EM_ENGDIR if "%EM_ENGDIR:~-1%"=="\" set "EM_ENGDIR=%EM_ENGDIR:~0,-1%"
echo(
echo  Running mode %EM_MODE% ...
echo(
if defined EM_ENGDIR "%EM_NODE%" "%EM_APP%\tools\m4-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%" --engine-dir "%EM_ENGDIR%"
if defined EM_ENGDIR set "EM_RC=%ERRORLEVEL%"
if defined EM_ENGDIR goto :after_run
"%EM_NODE%" "%EM_APP%\tools\m4-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
:after_run
echo(
echo  --------------------------------------------------------------------------
if "%EM_RC%"=="0" echo  The tests PASSED (exit code 0).
if "%EM_RC%"=="1" echo  Some tests FAILED (exit code 1). SUMMARY.txt in the results folder names each failed test.
if "%EM_RC%"=="2" echo  The test runner itself failed (exit code 2). See progress.log in the results folder.
set "EM_LAST="
if exist "%EM_OUTROOT%\last-0370m4-run.txt" for /f "usebackq delims=" %%L in ("%EM_OUTROOT%\last-0370m4-run.txt") do if not defined EM_LAST set "EM_LAST=%%L"
if defined EM_LAST echo  Results folder:
if defined EM_LAST echo    "%EM_LAST%"
if defined EM_LAST if exist "%EM_LAST%.zip" echo  Diagnostic ZIP to send back:
if defined EM_LAST if exist "%EM_LAST%.zip" echo    "%EM_LAST%.zip"
if defined EM_INTERACTIVE if defined EM_LAST if exist "%EM_LAST%.zip" start "" explorer.exe /select,"%EM_LAST%.zip"
goto :finish

:quit
endlocal & exit /b 0

:launcher_failure
set "EM_RC=5"
set "EM_FAIL=%TEMP%\EightMax-0370-M4-launcher-failure.txt"
>"%EM_FAIL%" echo EightMax Test Workbench 0.37.0 Milestone 4 - the launcher could not run the tests
>>"%EM_FAIL%" echo Time: %date% %time%
>>"%EM_FAIL%" echo Problem: "%EM_PROBLEM%"
>>"%EM_FAIL%" echo Launcher: "%~f0"
>>"%EM_FAIL%" echo Application folder: "%EM_APP%"
>>"%EM_FAIL%" ver
if exist "%SystemRoot%\System32\tar.exe" "%SystemRoot%\System32\tar.exe" -a -c -f "%EM_FAIL%.zip" -C "%TEMP%" "EightMax-0370-M4-launcher-failure.txt" >nul 2>&1
echo(
echo  THE TESTS COULD NOT BE STARTED.
echo  %EM_PROBLEM%
echo  A diagnostic file was saved:
echo    "%EM_FAIL%"
if exist "%EM_FAIL%.zip" echo    "%EM_FAIL%.zip"
goto :finish

:finish
echo(
if defined EM_INTERACTIVE pause
endlocal & exit /b %EM_RC%

:check_app
set "EM_MISSING="
for %%F in ("runtime\node\node.exe" "tools\m4-0370-tests.cjs" "tools\m3-0370-tests.cjs" "tools\m2-0370-tests.cjs" "tools\m1-0370-tests.cjs" "tools\engine-tools-0370m4.cjs" "tools\release-integrity.cjs" "src\engine-compat.js" "src\engine-inspector.js" "src\strategy-import.js" "src\strategy-validate.js" "src\solver-interface.js" "native\mwcli.exe" "START.html" "SHA256SUMS.txt") do if not exist "%EM_APP%\%%~F" call :add_missing "%%~F"
if not defined EM_MISSING goto :eof
set "EM_PROBLEM=This file must be run from the extracted EightMax-Test-Workbench folder, but files are missing: %EM_MISSING%. Extract the complete ZIP into a new folder and run it from there."
echo "%EM_APP%" | find /i ".zip\" >nul && set "EM_PROBLEM=This file was started from inside the ZIP. Right-click the ZIP, choose Extract All, then run RUN-0370-MILESTONE4-TESTS.cmd from the extracted EightMax-Test-Workbench folder."
goto :eof
:add_missing
if defined EM_MISSING set "EM_MISSING=%EM_MISSING%, %~1"
if not defined EM_MISSING set "EM_MISSING=%~1"
goto :eof
