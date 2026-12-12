@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 Milestone 6.4 - SOLVER ANALYSIS (offline: recorded hands analysed with the bundled EightMax 5.35)
rem   RUN-SOLVER-ANALYSIS.cmd                          serve (the default): starts the local analysis service in its own window on
rem                                                    http://127.0.0.1:48764/ (this computer only) and opens START.html from it, with
rem                                                    the Solver Analysis section connected. Close the service window to stop it.
rem   RUN-SOLVER-ANALYSIS.cmd serve [PORT]             the same on another port
rem   RUN-SOLVER-ANALYSIS.cmd analyze FILE.jsonl H K [options]
rem                                                    one recorded decision: hand H of FILE.jsonl, before its action K (0 = first);
rem                                                    options: --source auto/native/precomputed, --deals N, --threads N, --mem-mib N,
rem                                                    --timeout-s N, --allow-approximation, --json
rem   RUN-SOLVER-ANALYSIS.cmd first-test [options]     the first integration test: the Workbench result against the solver alone
rem   RUN-SOLVER-ANALYSIS.cmd standalone [DEALS]       the solver alone, without any Workbench code (STANDALONE-SOLVER-CHECK.cmd)
rem   RUN-SOLVER-ANALYSIS.cmd identity                 checks the bundled solver program (SHA-256 and build id)
rem   RUN-SOLVER-ANALYSIS.cmd verify FILE.json         verifies a saved analysis result again (replay, legality, hashes)
rem Results: LOCALAPPDATA\EightMax-Test-Workbench\SolverAnalysis\ (never inside this folder). Nothing is sent to a table; gameplay
rem never uses the solver; results are the solver's numbers for its own model (no claim of game-theory-optimal play).
rem Exit codes: 0 ok, 1 refused / unsupported / error / difference, 2 wrong option, 5 the bundled Node.js is missing
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_NODE=%EM_APP%\runtime\node\node.exe"
set "EM_TOOL=%EM_APP%\tools\solver-analysis-0370m64.cjs"
if defined LOCALAPPDATA (set "EM_OUT=%LOCALAPPDATA%\EightMax-Test-Workbench\SolverAnalysis") else (set "EM_OUT=%TEMP%\EightMax-Test-Workbench\SolverAnalysis")
if not exist "%EM_NODE%" (
  echo The bundled Node.js is missing: "%EM_NODE%"
  exit /b 5
)
set "EM_VERB=%~1"
if not defined EM_VERB set "EM_VERB=serve"
if /i "%EM_VERB%"=="serve" goto serve
if /i "%EM_VERB%"=="analyze" goto analyze
if /i "%EM_VERB%"=="first-test" goto firsttest
if /i "%EM_VERB%"=="standalone" goto standalone
if /i "%EM_VERB%"=="identity" goto identity
if /i "%EM_VERB%"=="verify" goto verify
echo Unknown choice "%EM_VERB%". Use: serve [PORT], analyze FILE.jsonl H K, first-test, standalone [DEALS], identity, verify FILE.json
exit /b 2

:serve
set "EM_PORT=%~2"
if not defined EM_PORT set "EM_PORT=48764"
echo Starting the EightMax solver analysis service on http://127.0.0.1:%EM_PORT%/ ...
start "EightMax solver analysis service - close this window to stop it" "%EM_NODE%" "%EM_TOOL%" serve --port %EM_PORT%
"%EM_NODE%" "%EM_TOOL%" wait-ready --port %EM_PORT% --timeout-s 30
if errorlevel 1 (
  echo The analysis service did not answer. Look at its window for the reason, for example another program on port %EM_PORT%.
  exit /b 1
)
start "" "http://127.0.0.1:%EM_PORT%/"
echo Opened http://127.0.0.1:%EM_PORT%/ - use the Solver Analysis section. Close the service window to stop the service.
exit /b 0

:analyze
if "%~2"=="" (
  echo Usage: RUN-SOLVER-ANALYSIS.cmd analyze FILE.jsonl HAND ACTION [options]
  exit /b 2
)
"%EM_NODE%" "%EM_TOOL%" analyze --hands "%~2" --hand %3 --action %4 --out "%EM_OUT%\results" %5 %6 %7 %8 %9
exit /b %ERRORLEVEL%

:firsttest
"%EM_NODE%" "%EM_APP%\tools\first-integration-0370m64.cjs" --out "%EM_OUT%\first-integration" %2 %3 %4 %5 %6 %7 %8 %9
set "EM_RC=%ERRORLEVEL%"
echo Results: "%EM_OUT%\first-integration\first-integration.md"
exit /b %EM_RC%

:standalone
call "%EM_APP%\STANDALONE-SOLVER-CHECK.cmd" %2
exit /b %ERRORLEVEL%

:identity
"%EM_NODE%" "%EM_TOOL%" identity
exit /b %ERRORLEVEL%

:verify
if "%~2"=="" (
  echo Usage: RUN-SOLVER-ANALYSIS.cmd verify FILE.json [--recompute]
  exit /b 2
)
"%EM_NODE%" "%EM_TOOL%" verify-result "%~2" %3
exit /b %ERRORLEVEL%
