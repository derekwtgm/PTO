@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 - MILESTONE 6.2 TESTS (reliability release: the Milestone 6 and 6.1 tests plus the Milestone 6.2 repairs)
rem   A  Startup verification        application files and checksums, bundled Node.js, version 0.37.0 everywhere, the input
rem                                  driver's safety features, the mouse-speed setting, no solver connected. About 1 minute.
rem   B  Input safety                input only to registered bundled simulator windows, outcome classes, emergency stop, window
rem                                  lifecycle, recovery. About 5 minutes.
rem   C  Hand-state reconstruction   the hand tracker against the simulator's own truth in four formats. About 5-10 minutes.
rem   D  Fault injection             close / reopen, move / resize, minimise, focus loss, host outage, emergency stop - in the
rem                                  in-process simulator fixture (no windows). About 10 minutes.
rem   E  Performance                 per-frame profile on offline fixtures and the memory-growth judgement. About 2 minutes.
rem   F  Regression                  Milestone 6.2, 6.1 and 6 releases, Milestones 5, 4, 3, 2, 1 and 4.0 suites. About 15 minutes.
rem   G  Simulator windows           process ownership, then REAL simulator windows with every fault. THE MOUSE MOVES.
rem   H  Sustained simulator windows 1 and 2 tables, tournament eight-max and cash six-max, 10 minutes each, every fault; cash plays
rem                                  the whole 10 minutes with the Windows CI minimum hand count. THE MOUSE MOVES. 45-55 minutes.
rem   J  Memory judgement            2 tables, tournament eight-max, 20 minutes, every fault; every process labelled and judged.
rem                                  THE MOUSE MOVES. 25-30 minutes.
rem   K  Heavy load                  5 tables six-max and 8 tables eight-max tournaments, 30 minutes each, every fault, press and
rem                                  activation trace. THE MOUSE MOVES. 65-75 minutes.
rem   L  One-table memory            the two one-table workloads of H (tournament eight-max, cash six-max), 10 minutes each, every
rem                                  fault; judged exactly as in H. THE MOUSE MOVES. 25-30 minutes.
rem   M  One-table memory, 20 min    the same two workloads for 20 minutes each (diagnosis next to L). THE MOUSE MOVES. 45-50 minutes.
rem   T  Milestone 6.2 regressions   seating frame identity and replay, retired-table memory, tear probe, raise modes, exclusive
rem                                  window changes, then the Milestone 6.1 regressions (no windows). About 12 minutes.
rem   I  Everything                  A to G and T (H, J, K, L and M are separate because they are long). 45-75 minutes.
rem Mouse speed for simulator test operations: N Normal 1200 px/s (default, the benchmark speed), F Fast 2000 px/s, C Custom.
rem No engine is started and decision execution stays disabled. Ctrl+Alt+Shift+F12 or moving the mouse yourself stops all input.
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M6.2-(date)-(time)-(mode)\ (never inside this folder),
rem with display.json: the display resolution, scaling and pointer speed exactly as Windows reports them.
rem Without the menu (advanced, CI):  RUN-0370-MILESTONE6.2-TESTS.cmd A-M or T ["results folder"] [normal or fast or a speed 400-2800]
rem Exit codes: 0 PASS  1 FAIL  2 test-runner error or interrupted  5 the launcher could not start the test
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
title EightMax 0.37.0 Milestone 6.2 tests
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_INTERACTIVE=1"
if defined GITHUB_ACTIONS set "EM_INTERACTIVE="
if defined EIGHTMAX_NONINTERACTIVE set "EM_INTERACTIVE="
set "EM_RC=5"
set "EM_PROBLEM="
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
set "EM_MINUTES="
echo(
echo  EightMax Test Workbench 0.37.0 - Milestone 6.2 tests (reliability release)
echo  ==========================================================================
echo  Nothing needs to be installed. No engine is started. Only choices G to M open simulator windows AND MOVE THE MOUSE.
echo  While they run, do not use the computer. Ctrl+Alt+Shift+F12 or moving the mouse yourself stops all input at once.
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
echo    A  Startup verification (about 1 minute)
echo    B  Input safety and outcome classes (about 5 minutes)
echo    C  Hand-state reconstruction against the simulator (5-10 minutes)
echo    D  Fault injection without windows (about 10 minutes)
echo    E  Performance profile and memory growth (about 2 minutes)
echo    F  Regression: Milestone 6.2, 6.1 and 6 releases, Milestones 5, 4, 3, 2, 1 and 4.0 (about 15 minutes)
echo    G  Simulator windows with every fault - THE MOUSE MOVES (5-10 minutes)
echo    H  Sustained simulator windows: 1 and 2 tables, tournament and cash, 10 minutes each - THE MOUSE MOVES (45-55 minutes)
echo    J  Memory judgement: 2 tables, tournament, 20 minutes - THE MOUSE MOVES (25-30 minutes)
echo    K  Heavy load: 5 and 8 tables, 30 minutes each - THE MOUSE MOVES (65-75 minutes)
echo    L  One-table memory: tournament and cash, 1 table, 10 minutes each - THE MOUSE MOVES (25-30 minutes)
echo    M  One-table memory, 20 minutes each (diagnosis) - THE MOUSE MOVES (45-50 minutes)
echo    T  Milestone 6.2 regressions, no windows (about 12 minutes)
echo    I  Everything: A to G and T (45-75 minutes) - recommended
echo    Q  Quit
echo(
echo  Results are saved under:
echo    "%EM_OUTROOT%"
echo(
set "EM_KEY="
choice /c ABCDEFGHIJKLMTQ /n /m "Press A to M or T, or Q: "
set "EM_K=%ERRORLEVEL%"
if "%EM_K%"=="1" set "EM_KEY=A"
if "%EM_K%"=="2" set "EM_KEY=B"
if "%EM_K%"=="3" set "EM_KEY=C"
if "%EM_K%"=="4" set "EM_KEY=D"
if "%EM_K%"=="5" set "EM_KEY=E"
if "%EM_K%"=="6" set "EM_KEY=F"
if "%EM_K%"=="7" set "EM_KEY=G"
if "%EM_K%"=="8" set "EM_KEY=H"
if "%EM_K%"=="9" set "EM_KEY=I"
if "%EM_K%"=="10" set "EM_KEY=J"
if "%EM_K%"=="11" set "EM_KEY=K"
if "%EM_K%"=="12" set "EM_KEY=L"
if "%EM_K%"=="13" set "EM_KEY=M"
if "%EM_K%"=="14" set "EM_KEY=T"
if "%EM_K%"=="15" set "EM_KEY=Q"
if defined EM_KEY goto :have_key
set /p "EM_KEY=Type A to M or T, or Q, and press Enter: "

:have_key
set "EM_MODE="
if /i "%EM_KEY%"=="A" set "EM_MODE=startup"
if /i "%EM_KEY%"=="B" set "EM_MODE=safety"
if /i "%EM_KEY%"=="C" set "EM_MODE=state"
if /i "%EM_KEY%"=="D" set "EM_MODE=faults"
if /i "%EM_KEY%"=="E" set "EM_MODE=performance"
if /i "%EM_KEY%"=="F" set "EM_MODE=regression"
if /i "%EM_KEY%"=="G" set "EM_MODE=windows"
if /i "%EM_KEY%"=="H" set "EM_MODE=sustained"
if /i "%EM_KEY%"=="I" set "EM_MODE=all"
if /i "%EM_KEY%"=="J" set "EM_MODE=memory"
if /i "%EM_KEY%"=="K" set "EM_MODE=heavy"
if /i "%EM_KEY%"=="L" set "EM_MODE=memory1"
if /i "%EM_KEY%"=="M" set "EM_MODE=memory1"
if /i "%EM_KEY%"=="M" set "EM_MINUTES=20"
if /i "%EM_KEY%"=="T" set "EM_MODE=targeted"
if /i "%EM_KEY%"=="Q" goto :quit
if defined EM_MODE goto :speed
echo  Unknown choice "%EM_KEY%".
if defined EM_INTERACTIVE goto :show_menu
set "EM_PROBLEM=Unknown mode %EM_KEY% (use a letter from A to M, or T)."
goto :launcher_failure

:speed
rem The mouse-speed choice goes to the test runner in EIGHTMAX_MOUSE_SPEED and is never expanded on a command line here;
rem the runner accepts normal, fast or a whole number from 400 to 2800 and refuses anything else before a test starts.
set "EM_SPEEDNAME=Normal (1200 px/s)"
if not "%~3"=="" set "EIGHTMAX_MOUSE_SPEED=%~3"
if defined EIGHTMAX_MOUSE_SPEED goto :speed_named
if not defined EM_INTERACTIVE goto :run
echo(
echo  Mouse speed for the simulator test operations (only the bundled simulator windows; recorded in every report):
echo    N  Normal - 1200 pixels per second (default; the speed of every earlier benchmark)
echo    F  Fast   - 2000 pixels per second
echo    C  Custom - a speed you type, 400 to 2800 pixels per second
choice /c NFC /n /m "Press N, F or C: "
set "EM_K=%ERRORLEVEL%"
if "%EM_K%"=="2" set "EIGHTMAX_MOUSE_SPEED=fast"
if "%EM_K%"=="3" set /p "EIGHTMAX_MOUSE_SPEED=Type the speed in pixels per second (400-2800) and press Enter: "
if not defined EIGHTMAX_MOUSE_SPEED goto :run
:speed_named
set "EM_SPEEDNAME=as chosen (shown by the test runner below)"

:run
echo(
echo  Running mode %EM_MODE% with mouse speed %EM_SPEEDNAME% ...
echo  Progress is shown below and written to progress.log in the results folder.
echo(
if defined EM_MINUTES goto :run_minutes
"%EM_NODE%" "%EM_APP%\tools\m62-0370-tests.cjs" --mode %EM_MODE% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
goto :after_run
:run_minutes
rem EM_MINUTES is set only by this launcher (choice M: 20), never from typed text
"%EM_NODE%" "%EM_APP%\tools\m62-0370-tests.cjs" --mode %EM_MODE% --minutes %EM_MINUTES% --out "%EM_OUTROOT%"
set "EM_RC=%ERRORLEVEL%"
:after_run
echo(
echo  --------------------------------------------------------------------------
if "%EM_RC%"=="0" echo  The tests PASSED (exit code 0).
if "%EM_RC%"=="1" echo  Some tests FAILED (exit code 1). SUMMARY.txt in the results folder names each failed test.
if "%EM_RC%"=="2" echo  The test runner failed, was interrupted or refused a setting (exit code 2). See progress.log in the results folder.
set "EM_LAST="
if exist "%EM_OUTROOT%\last-0370m62-run.txt" for /f "usebackq delims=" %%L in ("%EM_OUTROOT%\last-0370m62-run.txt") do if not defined EM_LAST set "EM_LAST=%%L"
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
set "EM_FAIL=%TEMP%\EightMax-0370-M62-launcher-failure.txt"
>"%EM_FAIL%" echo EightMax Test Workbench 0.37.0 Milestone 6.2 - the launcher could not run the tests
>>"%EM_FAIL%" echo Time: %date% %time%
>>"%EM_FAIL%" echo Problem: "%EM_PROBLEM%"
>>"%EM_FAIL%" echo Launcher: "%~f0"
>>"%EM_FAIL%" echo Application folder: "%EM_APP%"
>>"%EM_FAIL%" ver
if exist "%SystemRoot%\System32\tar.exe" "%SystemRoot%\System32\tar.exe" -a -c -f "%EM_FAIL%.zip" -C "%TEMP%" "EightMax-0370-M62-launcher-failure.txt" >nul 2>&1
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
for %%F in ("runtime\node\node.exe" "tools\m62-0370-tests.cjs" "tools\m61-0370-tests.cjs" "tools\m6-0370-tests.cjs" "tools\state-oracle-0370m6.cjs" "tools\profile-0370m6.cjs" "tools\gameplay-acceptance-0362m3.cjs" "tools\m5-0370-tests.cjs" "tools\m4-0370-tests.cjs" "tools\m3-0370-tests.cjs" "tools\m2-0370-tests.cjs" "tools\m1-0370-tests.cjs" "tools\engine-tools-0370m4.cjs" "tools\release-integrity.cjs" "tools\tournament-campaign-0370m5.cjs" "tools\tournament-session-windows-0370m5.cjs" "src\tournament-structure.js" "src\icm.js" "src\sim-tournament.js" "src\engine-compat.js" "src\input-presets.js" "desktop\bin\EightMaxInput.exe" "desktop\bin\EightMaxTestTable.exe" "desktop\bin\EightMaxWorkbench.exe" "native\mwcli.exe" "START.html" "SHA256SUMS.txt") do if not exist "%EM_APP%\%%~F" call :add_missing "%%~F"
if not defined EM_MISSING goto :eof
set "EM_PROBLEM=This file must be run from the extracted EightMax-Test-Workbench folder, but files are missing: %EM_MISSING%. Extract the complete ZIP into a new folder and run it from there."
echo "%EM_APP%" | find /i ".zip\" >nul && set "EM_PROBLEM=This file was started from inside the ZIP. Right-click the ZIP, choose Extract All, then run RUN-0370-MILESTONE6.2-TESTS.cmd from the extracted EightMax-Test-Workbench folder."
goto :eof
:add_missing
if defined EM_MISSING set "EM_MISSING=%EM_MISSING%, %~1"
if not defined EM_MISSING set "EM_MISSING=%~1"
goto :eof
