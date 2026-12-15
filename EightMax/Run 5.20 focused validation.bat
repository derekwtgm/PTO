@echo off
setlocal
cd /d "%~dp0"
echo EightMax 5.20 focused validation on this Windows PC: the cash rules of 5.20, and the checks of 5.11 to 5.19.
echo   - cash-5.20-v1, rake and straddle: mwcli.exe --selftest520 checks the rule tables, the states and exact results
echo     recorded on Linux for raked and straddled studies, and the refusals. The script imports its checks, solves a
echo     raked heads-up river spot through EightMax.exe (the frequencies of the closed form; an EM8SOL3 save and
echo     reload), trains raked multiway studies with every thread count and processing mode, and checks that
echo     EightMax-Offline.html holds the cash chart library (EM.DEEP_LIB520). The chart model itself runs in the
echo     browser: this validation does not run it
echo   - unchanged, and run here because 5.20 must not have changed them: the preflop chart model of 5.19
echo     (pf-5.19-v1, in the shipped files), bet sizes outside the tree of 5.18 (map-5.18-v1: the mapping rule,
echo     mwcli --translate, mwcli --offtree), method exact-hu of 5.17 on the CPU and on the GPU of this PC (through
echo     its OpenCL driver; skipped if no OpenCL GPU answers), the Ranked grouping of 5.16, bounties and future
echo     hands of 5.15, pruning, the merge of frozen batches and the equal-time tool of 5.14, the satellite checks of
echo     5.13, the 6-max checks of 5.12, the philox64 checks of 5.11, and the trainer against the recorded states of
echo     5.10
echo Nothing is installed. This takes about 30 to 60 minutes.
echo Saved studies are not touched: everything is written to a temporary folder, which is removed at the end.
echo Reports are written into this folder:
echo   Windows-selftest520-5.20.json          the checks made by mwcli.exe itself (no PowerShell needed)
echo   Windows-focused-validation-5.20.json   every check, with its status and its evidence
echo   Windows-focused-validation-5.20.txt    the same as text
echo.
rem Reports of an earlier run are removed first, so that a file found afterwards was written by this run.
if exist "Windows-selftest520-5.20.json" del /q "Windows-selftest520-5.20.json"
if exist "Windows-focused-validation-5.20.json" del /q "Windows-focused-validation-5.20.json"
if exist "Windows-focused-validation-5.20.txt" del /q "Windows-focused-validation-5.20.txt"
echo Step 1 of 2: mwcli.exe --selftest520
set "em_st=%TEMP%\EightMax-5.20-selftest520-%RANDOM%%RANDOM%"
mwcli.exe --selftest520 "validation\5.20\windows\cash" "%em_st%" all
set "selftest_result=%errorlevel%"
if exist "%em_st%\selftest520.json" copy /y "%em_st%\selftest520.json" "Windows-selftest520-5.20.json" >nul
if exist "%em_st%" rmdir /s /q "%em_st%"
if "%selftest_result%"=="0" (echo Self-test 5.20: every check passed.) else (echo Self-test 5.20: exit status %selftest_result%: a check failed or could not be made. See Windows-selftest520-5.20.json.)
rem A self-test that ends with status 0 but wrote no report has not shown anything: that is not a pass.
if not exist "Windows-selftest520-5.20.json" if "%selftest_result%"=="0" set "selftest_result=2"
if not exist "Windows-selftest520-5.20.json" echo NOTE: Windows-selftest520-5.20.json was not written.
echo.
echo Step 2 of 2: the validation script, focused mode
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "source\tools\validate_windows520.ps1" -Focused %*
set "eightmax_result=%errorlevel%"
rem A script that ends with status 0 but wrote no report has not validated anything: that is not a pass.
if not exist "Windows-focused-validation-5.20.json" if "%eightmax_result%"=="0" set "eightmax_result=2"
echo.
if "%eightmax_result%"=="0" echo Every required check of the script passed.
if "%eightmax_result%"=="1" echo At least one required check failed or could not be made. Please keep the report files.
if not "%eightmax_result%"=="0" if not "%eightmax_result%"=="1" echo The validation script itself did not finish ^(exit status %eightmax_result%^). Its 5.11 to 5.20 sections have not run on a physical Windows PC before this release; please keep the report files and the text above. The self-test result of step 1 stands on its own.
if not exist "Windows-focused-validation-5.20.json" echo NOTE: Windows-focused-validation-5.20.json was not written, so nothing of the script is counted as passed.
if not "%selftest_result%"=="0" if "%eightmax_result%"=="0" set "eightmax_result=1"
echo Overall exit status: %eightmax_result% ^(0 = every required check passed^)
if not defined EIGHTMAX_NO_PAUSE pause
exit /b %eightmax_result%
