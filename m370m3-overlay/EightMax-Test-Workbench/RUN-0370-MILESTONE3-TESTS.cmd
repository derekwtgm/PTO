@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 - MILESTONE 3 TESTS (six-max and eight-max CASH GAMES in the simulator)
rem   A  Startup verification        application files and checksums, bundled Node.js, cash and tournament setups, one audited cash
rem                                  session per format, the dashboard cash settings, EightMax 5.24 absent. About 1 minute.
rem   B  Cash-game simulator         rake, cap, no-flop-no-drop, side pots, live straddle, rebuys, top-ups, seat changes; at least
rem                                  10,000 audited hands per format and a 20,000-hand session per format. About 1-2 minutes.
rem   C  Workbench on cash tables    the Workbench reads and plays six-max and eight-max cash tables (fake desktop host). 3-6 min.
rem   D  Regression                  Milestone 2 tournaments, Milestone 1 architecture, Milestone 4.0 suites. About 4-8 minutes.
rem   E  Simulator windows           real simulator windows: six-max and eight-max cash sessions, then tournaments, play BY
rem                                  THEMSELVES. Windows open and close on their own; no input is sent and the mouse is not moved.
rem   F  Everything                  A, B, C, D and E. About 12-25 minutes.
rem Only E opens windows. Nothing moves the mouse. Every run ends with SUMMARY.txt and a diagnostic ZIP, also when a test fails.
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M3-(date)-(time)-(mode)\ (never inside this folder).
rem Without the menu (advanced, CI):  RUN-0370-MILESTONE3-TESTS.cmd A|B|C|D|E|F ["results folder"]
rem Exit codes: 0 PASS  1 FAIL  2 test-runner error  5 the launcher could not start the test
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
title EightMax 0.37.0 Milestone 3 tests
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_INTERACTIVE=1"
if defined GITHUB_ACTIONS set "EM_INTERACTIVE="
if defined EIGHTMAX_NONINTERACTIVE set "EM_INTERACTIVE="
set "EM_RC=5"
set "EM_PROBLEM="
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
echo(
echo  EightMax Test Workbench 0.37.0 - Milestone 3 tests (six-max and eight-max cash games)
echo  ======================================================================================
echo  Nothing needs to be installed. Only choice E opens simulator windows; the mouse is never moved. All amounts are simulated chips.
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
if not defined EM_INTERACTIVE set "EM_KEY=F"
if not defined EM_INTERACTIVE goto :have_key

:show_menu
echo  Choose what to run:
echo(
echo    A  Startup verification (about 1 minute)
echo    B  Cash-game simulator, six-max and eight-max (about 1-2 minutes)
echo    C  Workbench plays six-max and eight-max cash tables (about 3-6 minutes)
echo    D  Regression: Milestone 2, Milestone 1 and Milestone 4.0 suites (about 4-8 minutes)
echo    E  Simulator windows play cash sessions and tournaments by themselves (3-8 minutes; windows open, no input)
echo    F  Everything: A, B, C, D and E (about 12-25 minutes) - recommended
echo    Q  Quit
echo(
echo  Results are saved under:
echo    "%EM_OUTROOT%"
echo(
set "EM_KEY="
choice /c ABCDEFQ /n /m "Press A, B, C, D, E, F or Q: "
set "EM_K=%ERRORLEVEL%"
if "%EM_K%"=="1" set "EM_KEY=A"
if "%EM_K%"=="2" set "EM_KEY=B"
if "%EM_K%"=="3" set "EM_KEY=C"
if "%EM_K%"=="4" set "EM_KEY=D"
if "%EM_K%"=="5" set "EM_KEY=E"
if "%EM_K%"=="6" set "EM_KEY=F"
if "%EM_K%"=="7" set "EM_KEY=Q"
if defined EM_KEY goto :have_key
set /p "EM_KEY=Type A, B, C, D, E, F or Q and press Enter: "

:have_key
set "EM_MODE="
if /i "%EM_KEY%"=="A" set "EM_MODE=startup"
if /i "%EM_KEY%"=="B" set "EM_MODE=cash"
if /i "%EM_KEY%"=="C" set "EM_MODE=workbench"
if /i "%EM_KEY%"=="D" set "EM_MODE=regression"
if /i "%EM_KEY%"=="E" set "EM_MODE=windows"
if /i "%EM_KEY%"=="F" set "EM_MODE=all"
if /i "%EM_KEY%"=="Q" goto :quit
if defined EM_MODE goto :run
echo  Unknown choice "%EM_KEY%".
if defined EM_INTERACTIVE goto :show_menu
set "EM_PROBLEM=Unknown mode %EM_KEY% (use A, B, C, D, E or F)."
goto :launcher_failure

:run
echo(
echo  Running mode %EM_MODE% ...
echo(
"%EM_NODE%" "%EM_APP%\tools\m3-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
echo(
echo  --------------------------------------------------------------------------
if "%EM_RC%"=="0" echo  The tests PASSED (exit code 0).
if "%EM_RC%"=="1" echo  Some tests FAILED (exit code 1). SUMMARY.txt in the results folder names each failed test.
if "%EM_RC%"=="2" echo  The test runner itself failed (exit code 2). See progress.log in the results folder.
set "EM_LAST="
if exist "%EM_OUTROOT%\last-0370m3-run.txt" for /f "usebackq delims=" %%L in ("%EM_OUTROOT%\last-0370m3-run.txt") do if not defined EM_LAST set "EM_LAST=%%L"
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
set "EM_FAIL=%TEMP%\EightMax-0370-M3-launcher-failure.txt"
>"%EM_FAIL%" echo EightMax Test Workbench 0.37.0 Milestone 3 - the launcher could not run the tests
>>"%EM_FAIL%" echo Time: %date% %time%
>>"%EM_FAIL%" echo Problem: "%EM_PROBLEM%"
>>"%EM_FAIL%" echo Launcher: "%~f0"
>>"%EM_FAIL%" echo Application folder: "%EM_APP%"
>>"%EM_FAIL%" ver
if exist "%SystemRoot%\System32\tar.exe" "%SystemRoot%\System32\tar.exe" -a -c -f "%EM_FAIL%.zip" -C "%TEMP%" "EightMax-0370-M3-launcher-failure.txt" >nul 2>&1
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
for %%F in ("runtime\node\node.exe" "tools\m3-0370-tests.cjs" "tools\m2-0370-tests.cjs" "tools\m1-0370-tests.cjs" "tools\release-integrity.cjs" "tools\test-table-035.cjs" "src\sim-cash.js" "src\sim-tournament.js" "src\sim-audit.js" "src\game-format.js" "desktop\bin\EightMaxTestTable.exe" "START.html" "SHA256SUMS.txt") do if not exist "%EM_APP%\%%~F" call :add_missing "%%~F"
if not defined EM_MISSING goto :eof
set "EM_PROBLEM=This file must be run from the extracted EightMax-Test-Workbench folder, but files are missing: %EM_MISSING%. Extract the complete ZIP into a new folder and run it from there."
echo "%EM_APP%" | find /i ".zip\" >nul && set "EM_PROBLEM=This file was started from inside the ZIP. Right-click the ZIP, choose Extract All, then run RUN-0370-MILESTONE3-TESTS.cmd from the extracted EightMax-Test-Workbench folder."
goto :eof
:add_missing
if defined EM_MISSING set "EM_MISSING=%EM_MISSING%, %~1"
if not defined EM_MISSING set "EM_MISSING=%~1"
goto :eof
