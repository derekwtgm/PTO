@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 Milestone 6.6 - ENGINES (the solver engines of the offline Solver Analysis)
rem   ENGINES.cmd                    list (the default): every engine folder, usable or rejected with the reason, and the selection
rem   ENGINES.cmd list
rem   ENGINES.cmd verify [ID]        checks one engine (or all) again: trust store, every file SHA-256, --build-id, capabilities
rem   ENGINES.cmd select ID          selects engine ID (for example eightmax-5.37, eightmax-5.36, eightmax-5.35,
rem                                  eightmax-5.1-rollback; nothing selected = the default engine, EightMax 5.37) for the
rem                                  engine-manager entry points: RUN-SOLVER-ANALYSIS.cmd (Milestone 6.6: by default; its choice
rem                                  5.35 runs the pinned EightMax 5.35 program and does not use this selection),
rem                                  tools\solver-analysis-0370m64.cjs ... --engine-manager and the service's api/analysis/engines.
rem   ENGINES.cmd rollback           goes back to the previous engine
rem   ENGINES.cmd install FOLDER TRUSTFILE
rem                                  installs an engine folder; TRUSTFILE is the release's TRUSTED-ENGINES-ADDITION.json
rem   ENGINES.cmd capabilities [ID]  what the engine can do
rem Add --json after the choice for JSON output. The selection is kept in LOCALAPPDATA\EightMax-Test-Workbench\engine-selection.json
rem (never inside this folder). Gameplay never uses an engine. See docs\ENGINES-0.37.0-M6.6.md and docs\ENGINES-0.37.0-M6.5.md.
rem Exit codes: 0 ok, 1 refused (engine rejected, selection or install refused), 2 wrong option, 3 no usable engine,
rem             5 the bundled Node.js is missing
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
set "EM_TOOL=%EM_APP%\tools\engine-manager-0370m65.cjs"
if not exist "%EM_NODE%" (
  echo The bundled Node.js is missing: "%EM_NODE%"
  exit /b 5
)
set "EM_VERB=%~1"
if not defined EM_VERB set "EM_VERB=list"
if /i "%EM_VERB%"=="list" goto plain
if /i "%EM_VERB%"=="verify" goto plain
if /i "%EM_VERB%"=="select" goto plain
if /i "%EM_VERB%"=="rollback" goto plain
if /i "%EM_VERB%"=="capabilities" goto plain
if /i "%EM_VERB%"=="hardware" goto plain
if /i "%EM_VERB%"=="install" goto install
echo Unknown choice "%EM_VERB%". Use: list, verify [ID], select ID, rollback, install FOLDER TRUSTFILE, capabilities [ID]
exit /b 2

:plain
"%EM_NODE%" "%EM_TOOL%" %EM_VERB% %2 %3 %4
exit /b %ERRORLEVEL%

:install
if "%~3"=="" (
  echo Usage: ENGINES.cmd install FOLDER TRUSTED-ENGINES-ADDITION.json
  exit /b 2
)
"%EM_NODE%" "%EM_TOOL%" install "%~2" --trust "%~3" %4 %5
exit /b %ERRORLEVEL%
