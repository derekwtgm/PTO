@echo off
rem ==============================================================================================================================
rem EightMax Test Workbench 0.37.0 Milestone 6.4 - STANDALONE SOLVER CHECK: the first integration decision solved by the bundled
rem EightMax 5.35 program ALONE. No Workbench code and no Node.js: this script starts solvers\eightmax-5.35\mwcli.exe directly on the
rem committed files in examples\solver-analysis\first-integration\ (spec and requests written by the independent Python reference
rem tools\standalone-spec-0370m64.py) and compares its outputs with the committed expectations.
rem   1. SHA-256 of mwcli.exe (the pinned EightMax 5.35 release program) and its --build-id
rem   2. training: mwcli.exe standalone-spec.json DEALS 2 study.state 2048       (500,000 deals by default: about 20-60 seconds)
rem   3. mwcli.exe --node ... standalone-node-request.json   and   mwcli.exe --ev ... standalone-ev-request.json
rem   4. compares the trained state SHA-256, the node output SHA-256 and the EV bits with expected-sha256.txt; the state file
rem      (about 440 MB) is deleted afterwards.
rem The committed expectations were produced with the Linux build of the 5.35 source. mwcli.exe writes the node JSON with CRLF line
rem ends: the check accepts the LF hash (node) or the CRLF hash of the same text (nodecrlf) and says which ("identical apart from
rem the line ending"); any other difference is reported, with the files kept for comparison.
rem Usage: STANDALONE-SOLVER-CHECK.cmd [DEALS] ["output folder"]
rem Output: LOCALAPPDATA\EightMax-Test-Workbench\StandaloneSolverCheck\ (never inside this folder): build-id.txt, train.json,
rem node.json, ev.json, *-sha256.txt, result.txt
rem Exit codes: 0 identical, 1 different or failed, 5 mwcli.exe or the committed files are missing
rem ==============================================================================================================================
setlocal EnableExtensions DisableDelayedExpansion
set "EM_APP=%~dp0"
if "%EM_APP:~-1%"=="\" set "EM_APP=%EM_APP:~0,-1%"
set "EM_EXE=%EM_APP%\solvers\eightmax-5.35\mwcli.exe"
set "EM_FI=%EM_APP%\examples\solver-analysis\first-integration"
set "EM_PINNED=621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841"
set "EM_DEALS=%~1"
if not defined EM_DEALS set "EM_DEALS=500000"
if defined LOCALAPPDATA (set "EM_OUT=%LOCALAPPDATA%\EightMax-Test-Workbench\StandaloneSolverCheck") else (set "EM_OUT=%TEMP%\EightMax-Test-Workbench\StandaloneSolverCheck")
if not "%~2"=="" set "EM_OUT=%~2"
set "EM_FAIL="
set "EM_NOTCMP="
if not exist "%EM_EXE%" (
  echo The bundled solver program is missing: "%EM_EXE%"
  exit /b 5
)
for %%F in (standalone-spec.json standalone-node-request.json standalone-ev-request.json expected-node-output.json expected-sha256.txt) do (
  if not exist "%EM_FI%\%%F" (
    echo The committed file is missing: "%EM_FI%\%%F"
    exit /b 5
  )
)
if not exist "%EM_OUT%" mkdir "%EM_OUT%"
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
echo EightMax 5.35 standalone solver check (no Workbench code) - output "%EM_OUT%"
echo EightMax 5.35 standalone solver check> "%EM_OUT%\result.txt"
for /f "tokens=1,2" %%a in ('type "%EM_FI%\expected-sha256.txt"') do set "EM_X_%%a=%%b"

rem 1. the program
set "EM_SHA="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_EXE%" SHA256') do if not defined EM_SHA set "EM_SHA=%%H"
set "EM_SHA=%EM_SHA: =%"
echo mwcli.exe SHA-256 %EM_SHA%>> "%EM_OUT%\result.txt"
if /i not "%EM_SHA%"=="%EM_PINNED%" (
  echo FAIL mwcli.exe is not the pinned EightMax 5.35 program: %EM_SHA%
  echo FAIL not the pinned program>> "%EM_OUT%\result.txt"
  exit /b 1
)
echo ok   mwcli.exe is the pinned EightMax 5.35 program
"%EM_EXE%" --build-id > "%EM_OUT%\build-id.txt"
findstr /x /c:"EightMaxBuild=2e68f567199245a4" "%EM_OUT%\build-id.txt" >nul
if errorlevel 1 (
  echo FAIL --build-id did not answer EightMaxBuild=2e68f567199245a4
  echo FAIL build id>> "%EM_OUT%\result.txt"
  exit /b 1
)
echo ok   build id EightMaxBuild=2e68f567199245a4

rem 2. training (threads 2, memory 2048 MiB)
echo Training %EM_DEALS% deals ...
"%EM_EXE%" "%EM_FI%\standalone-spec.json" %EM_DEALS% 2 "%EM_OUT%\study.state" 2048 > "%EM_OUT%\train.json" 2> "%EM_OUT%\train-stderr.txt"
if errorlevel 1 (
  echo FAIL training ended with an error - see "%EM_OUT%\train-stderr.txt"
  echo FAIL training>> "%EM_OUT%\result.txt"
  goto cleanup
)
set "EM_STATE="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_OUT%\study.state" SHA256') do if not defined EM_STATE set "EM_STATE=%%H"
set "EM_STATE=%EM_STATE: =%"
echo %EM_STATE%  study.state> "%EM_OUT%\state-sha256.txt"

rem 3. node and EV
"%EM_EXE%" --node "%EM_FI%\standalone-spec.json" "%EM_OUT%\study.state" "%EM_FI%\standalone-node-request.json" 2048 > "%EM_OUT%\node.json" 2> "%EM_OUT%\node-stderr.txt"
if errorlevel 1 (
  echo FAIL --node ended with an error - see "%EM_OUT%\node-stderr.txt"
  echo FAIL node>> "%EM_OUT%\result.txt"
  goto cleanup
)
"%EM_EXE%" --ev "%EM_FI%\standalone-spec.json" "%EM_OUT%\study.state" "%EM_FI%\standalone-ev-request.json" 2048 > "%EM_OUT%\ev.json" 2> "%EM_OUT%\ev-stderr.txt"
if errorlevel 1 (
  echo FAIL --ev ended with an error - see "%EM_OUT%\ev-stderr.txt"
  echo FAIL ev>> "%EM_OUT%\result.txt"
  goto cleanup
)
set "EM_NODESHA="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%EM_OUT%\node.json" SHA256') do if not defined EM_NODESHA set "EM_NODESHA=%%H"
set "EM_NODESHA=%EM_NODESHA: =%"
echo %EM_NODESHA%  node.json> "%EM_OUT%\node-sha256.txt"

rem 4. comparison with the committed expectations (only for the committed deal count)
if not "%EM_DEALS%"=="%EM_X_deals%" (
  echo note: %EM_DEALS% deals - the committed expectations are for %EM_X_deals% deals; outputs saved, not compared
  echo not compared: %EM_DEALS% deals>> "%EM_OUT%\result.txt"
  set "EM_NOTCMP=1"
  goto cleanup
)
if /i "%EM_STATE%"=="%EM_X_state%" (
  echo ok   trained state SHA-256 %EM_STATE%
  echo identical state %EM_STATE%>> "%EM_OUT%\result.txt"
) else (
  echo DIFFERENT trained state SHA-256 %EM_STATE% - expected %EM_X_state%
  echo DIFFERENT state %EM_STATE% expected %EM_X_state%>> "%EM_OUT%\result.txt"
  set "EM_FAIL=1"
)
rem the committed node output has LF line ends (Linux); mwcli.exe on Windows writes the same JSON with CRLF line ends:
rem node = SHA-256 of the LF bytes, nodecrlf = SHA-256 of the same text with CRLF (expected-sha256.txt)
set "EM_NODEMATCH="
if /i "%EM_NODESHA%"=="%EM_X_node%" set "EM_NODEMATCH=lf"
if not defined EM_NODEMATCH if defined EM_X_nodecrlf if /i "%EM_NODESHA%"=="%EM_X_nodecrlf%" set "EM_NODEMATCH=crlf"
if "%EM_NODEMATCH%"=="lf" (
  echo ok   node output byte-identical %EM_NODESHA%
  echo identical node output %EM_NODESHA%>> "%EM_OUT%\result.txt"
)
if "%EM_NODEMATCH%"=="crlf" (
  echo ok   node output identical apart from the line ending: CRLF %EM_NODESHA% = LF %EM_X_node%
  echo identical node output apart from the line ending CRLF %EM_NODESHA% LF %EM_X_node%>> "%EM_OUT%\result.txt"
)
if not defined EM_NODEMATCH (
  echo DIFFERENT node output %EM_NODESHA% - expected %EM_X_node% ^(LF^) or %EM_X_nodecrlf% ^(CRLF^)
  echo DIFFERENT node output %EM_NODESHA% expected %EM_X_node% LF or %EM_X_nodecrlf% CRLF>> "%EM_OUT%\result.txt"
  set "EM_FAIL=1"
)
for %%B in (%EM_X_evbits%) do (
  findstr /c:"%%B" "%EM_OUT%\ev.json" >nul
  if errorlevel 1 (
    echo DIFFERENT EV bits: %%B not in ev.json
    echo DIFFERENT EV bits %%B>> "%EM_OUT%\result.txt"
    set "EM_FAIL=1"
  ) else (
    echo ok   EV bits %%B
  )
)

:cleanup
if exist "%EM_OUT%\study.state" del /q "%EM_OUT%\study.state"
findstr /b /c:"FAIL" "%EM_OUT%\result.txt" >nul
if not errorlevel 1 set "EM_FAIL=1"
if defined EM_FAIL (
  echo RESULT: DIFFERENT or FAILED - see "%EM_OUT%\result.txt"
  echo RESULT DIFFERENT>> "%EM_OUT%\result.txt"
  exit /b 1
)
if defined EM_NOTCMP (
  echo RESULT: the solver ran; outputs saved in "%EM_OUT%" - not compared, other deal count
  echo RESULT NOT COMPARED>> "%EM_OUT%\result.txt"
  exit /b 0
)
echo RESULT: the solver alone reproduces the committed expectations - "%EM_OUT%\result.txt"
echo RESULT OK>> "%EM_OUT%\result.txt"
exit /b 0
