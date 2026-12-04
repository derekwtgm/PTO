@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 - MILESTONE 5 TESTS (advanced tournament functionality)
rem   A  Startup verification        application files and checksums, bundled Node.js, structure and payout presets, the default
rem                                  fixed-blind tournament unchanged, ICM analysis only, no solver connected. About 1 minute.
rem   B  Tournament rules            blind levels by time and by hands, breaks, antes (none, individual, big-blind), payouts,
rem                                  finishing places, the tournament session (pause, resume, restart, save, load), hand tracking.
rem   C  ICM calculator              the offline ICM calculator against exact reference cases; never used by gameplay.
rem   D  Tournament campaign         1000 complete tournaments per format (six-max and eight-max), every hand audited. 1-3 min.
rem   E  Regression                  Milestones 4, 3, 2, 1 and 4.0 suites. About 10-15 minutes.
rem   F  Simulator windows           tournament sessions in real simulator windows (pause, resume, save, resume in a new process),
rem                                  then the Milestone 3 simulator windows. Windows open and close by themselves. 15-30 minutes.
rem   G  Everything                  A to F. 30-50 minutes.
rem No engine is started and decision execution stays disabled. Only F and G open simulator windows; the mouse is never moved.
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M5-(date)-(time)-(mode)\ (never inside this folder).
rem Without the menu (advanced, CI):  RUN-0370-MILESTONE5-TESTS.cmd A|B|C|D|E|F|G ["results folder"]
rem Exit codes: 0 PASS  1 FAIL  2 test-runner error  5 the launcher could not start the test
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
title EightMax 0.37.0 Milestone 5 tests
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_INTERACTIVE=1"
if defined GITHUB_ACTIONS set "EM_INTERACTIVE="
if defined EIGHTMAX_NONINTERACTIVE set "EM_INTERACTIVE="
set "EM_RC=5"
set "EM_PROBLEM="
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
echo(
echo  EightMax Test Workbench 0.37.0 - Milestone 5 tests (advanced tournament functionality)
echo  ======================================================================================
echo  Nothing needs to be installed. No engine is started. Only choices F and G open simulator windows; the mouse is never moved.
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
if not defined EM_INTERACTIVE set "EM_KEY=G"
if not defined EM_INTERACTIVE goto :have_key

:show_menu
echo  Choose what to run:
echo(
echo    A  Startup verification (about 1 minute)
echo    B  Tournament rules, session, save and load, hand tracking (about 2 minutes)
echo    C  ICM calculator against reference cases (under a minute)
echo    D  Tournament campaign: 1000 complete tournaments per format (1-3 minutes)
echo    E  Regression: Milestones 4, 3, 2, 1 and 4.0 (about 10-15 minutes)
echo    F  Simulator windows: tournament sessions and the Milestone 3 windows (15-30 minutes)
echo    G  Everything: A to F (30-50 minutes) - recommended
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
if /i "%EM_KEY%"=="B" set "EM_MODE=tournament"
if /i "%EM_KEY%"=="C" set "EM_MODE=icm"
if /i "%EM_KEY%"=="D" set "EM_MODE=campaign"
if /i "%EM_KEY%"=="E" set "EM_MODE=regression"
if /i "%EM_KEY%"=="F" set "EM_MODE=windows"
if /i "%EM_KEY%"=="G" set "EM_MODE=all"
if /i "%EM_KEY%"=="Q" goto :quit
if defined EM_MODE goto :run
echo  Unknown choice "%EM_KEY%".
if defined EM_INTERACTIVE goto :show_menu
set "EM_PROBLEM=Unknown mode %EM_KEY% (use A, B, C, D, E, F or G)."
goto :launcher_failure

:run
echo(
echo  Running mode %EM_MODE% ...
echo(
"%EM_NODE%" "%EM_APP%\tools\m5-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
:after_run
echo(
echo  --------------------------------------------------------------------------
if "%EM_RC%"=="0" echo  The tests PASSED (exit code 0).
if "%EM_RC%"=="1" echo  Some tests FAILED (exit code 1). SUMMARY.txt in the results folder names each failed test.
if "%EM_RC%"=="2" echo  The test runner itself failed (exit code 2). See progress.log in the results folder.
set "EM_LAST="
if exist "%EM_OUTROOT%\last-0370m5-run.txt" for /f "usebackq delims=" %%L in ("%EM_OUTROOT%\last-0370m5-run.txt") do if not defined EM_LAST set "EM_LAST=%%L"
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
set "EM_FAIL=%TEMP%\EightMax-0370-M5-launcher-failure.txt"
>"%EM_FAIL%" echo EightMax Test Workbench 0.37.0 Milestone 5 - the launcher could not run the tests
>>"%EM_FAIL%" echo Time: %date% %time%
>>"%EM_FAIL%" echo Problem: "%EM_PROBLEM%"
>>"%EM_FAIL%" echo Launcher: "%~f0"
>>"%EM_FAIL%" echo Application folder: "%EM_APP%"
>>"%EM_FAIL%" ver
if exist "%SystemRoot%\System32\tar.exe" "%SystemRoot%\System32\tar.exe" -a -c -f "%EM_FAIL%.zip" -C "%TEMP%" "EightMax-0370-M5-launcher-failure.txt" >nul 2>&1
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
for %%F in ("runtime\node\node.exe" "tools\m5-0370-tests.cjs" "tools\m4-0370-tests.cjs" "tools\m3-0370-tests.cjs" "tools\m2-0370-tests.cjs" "tools\m1-0370-tests.cjs" "tools\engine-tools-0370m4.cjs" "tools\release-integrity.cjs" "tools\tournament-campaign-0370m5.cjs" "tools\tournament-session-windows-0370m5.cjs" "src\tournament-structure.js" "src\icm.js" "src\sim-tournament.js" "src\engine-compat.js" "native\mwcli.exe" "START.html" "SHA256SUMS.txt") do if not exist "%EM_APP%\%%~F" call :add_missing "%%~F"
if not defined EM_MISSING goto :eof
set "EM_PROBLEM=This file must be run from the extracted EightMax-Test-Workbench folder, but files are missing: %EM_MISSING%. Extract the complete ZIP into a new folder and run it from there."
echo "%EM_APP%" | find /i ".zip\" >nul && set "EM_PROBLEM=This file was started from inside the ZIP. Right-click the ZIP, choose Extract All, then run RUN-0370-MILESTONE5-TESTS.cmd from the extracted EightMax-Test-Workbench folder."
goto :eof
:add_missing
if defined EM_MISSING set "EM_MISSING=%EM_MISSING%, %~1"
if not defined EM_MISSING set "EM_MISSING=%~1"
goto :eof
