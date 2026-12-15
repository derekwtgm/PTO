#!/usr/bin/env python3
"""EightMax 5.28: writes source/tools/validate_windows528.ps1 from validate_windows527.ps1 and the ONE launcher of 5.28,
"Run 5.11 to 5.28 validation.bat", from "Run 5.11 to 5.27 validation.bat" (release-5.28/plan-5.28.json).
5.28 keeps every section of validate_windows527.ps1 (43 sections, so every check of 5.11 to 5.27) and adds one:
  "5.28"  mwcli.exe trains the page's raked heads-up flop study with rbes (trainer-rule-5.28-v1, item 2); the page carries
          the trainer rule and the chart model cash-5.28-pt-v1 with its library (item 3); the chart libraries of 5.18,
          5.19 and 5.20 keep their bytes and the library of 5.28 has the bytes of this release; the thread limit of the
          long launchers (item 5) is read and applied; the release folder carries the 5.28 plan and reports.
The launcher starts itself again inside the thread limit (start /affinity), so the self-tests run within it too.

usage: python3 make_script528.py <tree>
"""
import sys, pathlib
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
raw = (tools / 'validate_windows527.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(x, y):
    global s
    assert s.count(x) == 1, (x, s.count(x)); s = s.replace(x, y)
assert s.count('# WHAT 5.27 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.27 ADDS TO THIS SCRIPT.')
s = """# EightMax 5.28 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.28 validation.bat"   (the self-tests, then every section: 20 to 175 minutes,
#   longer within a thread limit)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows528.ps1 [-Focused])
#
# WHAT 5.28 ADDS TO THIS SCRIPT. Every section of validate_windows527.ps1 is kept. New in 5.28 (FINAL-REPORT-5.28.md):
#   * section "5.28":
#       rbes        mwcli.exe trains validation\\5.28\\windows\\rf\\rbes.json (the page's raked heads-up flop study, for which
#                   Automatic chooses rbes by trainer-rule-5.28-v1) and writes a cash state;
#       page        the page carries trainer-rule-5.28-v1, the chart model cash-5.28-pt-v1 and its library EM.DEEP_LIB528;
#       charts      the chart libraries of 5.18, 5.19 and 5.20 keep their bytes; lib_deeplib528.js has those of 5.28;
#       threads     the thread limit of the long launchers: threadlimit-lib.ps1 reads EIGHTMAX_THREADS (a number, all,
#                   a bad value refused) and a program started inside the limit inherits its processor affinity;
#                   threadlimit.ps1 prints the limit for the eqtime.exe launchers;
#       files       the release folder carries plan-5.28.json, CONVERGENCE-5.28.md and WINDOWS-CI-5.27.md.
#
# STATUS OF THIS SCRIPT. Its sections up to "5.27" are validate_windows527.ps1. The section "5.28" ran on a hosted
# Windows runner only (WINDOWS-CI-5.28.md); it has NOT been executed on a physical Windows PC.
#
# Reports (in the release folder, or in -OutDir):
#   full run      Windows-validation-5.28.json          Windows-validation-5.28.txt
#   -Focused      Windows-focused-validation-5.28.json  Windows-focused-validation-5.28.txt
#
""" + s[head_end:].replace('# WHAT 5.27 ADDS TO THIS SCRIPT.', '# WHAT 5.27 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "5.26"', '# STATUS OF validate_windows527.ps1. Its sections up to "5.26"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 43 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.27 added.\n",
    "#  44  5.28             rbes trains the page's raked heads-up flop study; the trainer rule and cash-5.28-pt-v1 in the\n"
    "#                       page; the chart libraries; the thread limit; the 5.28 plan and reports\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 44 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.28 added.\n")
rep("$Release = '5.27'", "$Release = '5.28'")
rep("tool = 'validate_windows527.ps1'", "tool = 'validate_windows528.ps1'")
rep("'5.22', '5.23', '5.24', '5.25', '5.26', '5.27')", "'5.22', '5.23', '5.24', '5.25', '5.26', '5.27', '5.28')")
rep("focused Windows validation (5.27: ", "focused Windows validation (5.28: raked flop rbes, cash-5.28-pt-v1, thread limit; 5.27: ")
import hashlib
LIBS = {'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'}
LIBS['lib_deeplib528.js'] = hashlib.sha256((root / 'source' / 'web' / 'lib_deeplib528.js').read_bytes()).hexdigest()   # the library of this release
for k, v in list(LIBS.items())[:4]: assert hashlib.sha256((root / 'source' / 'web' / k).read_bytes()).hexdigest() == v, k + ' changed'
PLANS = [('mwcli.exe trains the page\'s raked heads-up flop study with rbes (trainer-rule-5.28-v1) and writes a cash state', 'gate'),
         ('the page carries trainer-rule-5.28-v1 and the chart model cash-5.28-pt-v1 with its library', 'gate'),
         ('the chart libraries of 5.18, 5.19 and 5.20 keep their bytes and lib_deeplib528.js has those of 5.28', 'gate'),
         ('the thread limit is read and refused with a reason when bad, and a program started inside it inherits its affinity', 'gate'),
         ('the release folder carries plan-5.28.json, CONVERGENCE-5.28.md and WINDOWS-CI-5.27.md', 'gate')]
anchor = "Plan '5.27' 'the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md' 'gate'\n"
rep(anchor, anchor + ''.join("Plan '5.28' '%s' '%s'\n" % (p[0].replace("'", "''"), p[1]) for p in PLANS))
libcheck = '; '.join("'%s' = '%s'" % kv for kv in LIBS.items())
section = r"""Run-Section '5.28' {
  # What 5.28 changed (FINAL-REPORT-5.28.md): Automatic chooses rbes for raked heads-up flop studies (item 2), the chart
  # model cash-5.28-pt-v1 and its library (item 3), and the thread limit of the long launchers (item 5).
  $n1 = PLAN1
  try {
    $spec = Join-Path $Root 'validation\5.28\windows\rf\rbes.json'; $o1 = Join-Path $work 'rf-rbes.state'
    Remove-Item -LiteralPath $o1 -Force -ErrorAction SilentlyContinue
    $js = [System.IO.File]::ReadAllText($spec)
    $r1 = Invoke-Exe $mwcli @($spec, '20000', '1', $o1, '512') @{} 600
    $magic = ''; if (Test-Path -LiteralPath $o1) { $b = [System.IO.File]::ReadAllBytes($o1); $magic = [System.Text.Encoding]::ASCII.GetString($b, 0, 5) }
    $ok = $js.Contains('"estimator":"rbes"') -and $js.Contains('"rake":{"rate":0.05,"cap":1}') -and ($r1.exit -eq 0) -and ($magic -eq 'EMMC4') -and $r1.out.Contains('"iterations":20000')
    Check '5.28' $n1 $ok ('exit ' + $r1.exit + ', state ' + $magic + '; ' + ($r1.err.Trim() -replace '\s+', ' '))
  } catch { Add-Check '5.28' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = PLAN2
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.28' $n2 ($page.Contains("EM.TRAINER_RULE='trainer-rule-5.28-v1'") -and $page.Contains("const MODEL28PT = 'cash-5.28-pt-v1'") -and $page.Contains('EM.DEEP_LIB528 = ')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.28' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = PLAN3
  try {
    $want = @{ LIBCHECK }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.28' $n3 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.28' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = PLAN4
  try {
    $lib = Join-Path $Root 'source\tools\threadlimit-lib.ps1'; $tl = Join-Path $Root 'source\tools\threadlimit.ps1'
    $total = [Environment]::ProcessorCount
    $probe = { param($v, $cmd) $old = $env:EIGHTMAX_THREADS; $env:EIGHTMAX_THREADS = $v; try { (& powershell.exe -NoProfile -ExecutionPolicy Bypass -Command $cmd 2>&1 | Out-String).Trim() } finally { $env:EIGHTMAX_THREADS = $old } }
    $get = ". '" + $lib + "'; try { (Get-EightMaxThreadLimit '').Limit } catch { 'refused: ' + `$_.Exception.Message }"
    $a2 = & $probe '2' $get; $aAll = & $probe 'all' $get; $aBad = & $probe 'two' $get
    $aff = & $probe '1' (". '" + $lib + "'; `$null = Set-EightMaxThreadLimit ''; (& powershell.exe -NoProfile -Command '[System.Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity.ToInt64()' | Out-String).Trim()")
    $pr = & $probe '2' ("& '" + $tl + "'")
    $affOk = if ($total -gt 1) { ($aff -split "`n")[-1].Trim() -eq '1' } else { $true }
    $ok = ($a2 -eq '2') -and ($aAll -eq [string]$total) -and $aBad.StartsWith('refused: ') -and $aBad.Contains('give a whole number from 1 to') -and $affOk -and ($pr -match ('EMLIMIT 3 2 ' + $total + ' 1'))
    Check '5.28' $n4 $ok ('EIGHTMAX_THREADS=2: ' + $a2 + '; all: ' + $aAll + ' of ' + $total + '; two: ' + $aBad + '; affinity of a program started inside a limit of 1: ' + (($aff -split "`n")[-1].Trim()) + '; threadlimit.ps1: ' + $pr + '; this run: EIGHTMAX_THREADS=' + $env:EIGHTMAX_THREADS)
  } catch { Add-Check '5.28' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = PLAN5
  try {
    $missing = @(@('plan-5.28.json', 'CONVERGENCE-5.28.md', 'WINDOWS-CI-5.27.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.28' $n5 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.28' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

""".replace('LIBCHECK', libcheck)
for k, (x, _) in enumerate(PLANS): section = section.replace('PLAN%d' % (k + 1), "'" + x.replace("'", "''") + "'")
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section '5.27' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.27 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 44 and len(set(names)) == 44, names
assert names[names.index('5.27') + 1] == '5.28' and names[names.index('5.28') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.28' '" + x.replace("'", "''") + "' ") == 1, x
assert "$Release = '5.27'" not in s and "tool = 'validate_windows527.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows528.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.27 launcher with the 5.28 names, started again inside the thread limit ----
b = (root / 'Run 5.11 to 5.27 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows527', 'validate_windows528', 1), ('-5.27.json', '-5.28.json', t.count('-5.27.json')), ('-5.27.txt', '-5.28.txt', t.count('-5.27.txt')),
            ('EightMax-5.27-', 'EightMax-5.28-', t.count('EightMax-5.27-')), ('echo EightMax 5.27: ONE validation of everything 5.11 to 5.27 changed, on this Windows PC.', 'echo EightMax 5.28: ONE validation of everything 5.11 to 5.28 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.26 and the cash pot check of 5.27, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.27 and the raked-flop trainer, chart model and thread limit of 5.28, the GPU sections included^), and puts every report into', 1),
            ('Its 5.27 section has not run on a physical Windows PC before this release', 'Its 5.28 section has not run on a physical Windows PC before this release', 1)))
LIMIT = """rem 5.28 (plan-5.28.json item 5): the whole run, the self-tests included, runs inside the thread limit: this launcher
rem starts itself again with the processor affinity that source\\tools\\threadlimit.ps1 prints (EIGHTMAX_THREADS, then
rem threads.txt beside this launcher, then half of the logical processors).
if defined EM_TL_INSIDE goto :em_tl_inside
set "EM_TL_EMLIMIT=" & set "EM_TL_EMERROR="
for /f "tokens=1,*" %%a in ('powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\threadlimit.ps1"') do set "EM_TL_%%a=%%b"
if defined EM_TL_EMERROR goto :em_tl_bad
if not defined EM_TL_EMLIMIT goto :em_tl_bad
for /f "tokens=1-4" %%a in ("%EM_TL_EMLIMIT%") do set "EM_MASK=%%a" & set "EIGHTMAX_THREADS=%%b" & set "EM_ALL=%%c"
echo Thread limit: %EIGHTMAX_THREADS% of %EM_ALL% logical processors. To change it, put a number or the word all in
echo threads.txt beside this launcher, or set EIGHTMAX_THREADS.  [plan-5.28.json item 5]
set "EM_TL_INSIDE=1"
start "" /b /wait /affinity %EM_MASK% cmd /c ""%~f0" %*"
exit /b %errorlevel%
:em_tl_bad
echo The thread limit could not be read: %EM_TL_EMERROR%
if not defined EIGHTMAX_NO_PAUSE pause
exit /b 2
:em_tl_inside
"""
first = 'setlocal\ncd /d "%~dp0"\n'; assert t.count(first) == 1 and t.startswith('@echo off\n' + first)
t = t.replace(first, first + LIMIT, 1)
for x in ('validate_windows528.ps1" %*', 'Windows-validation-5.28.json', 'Windows-selftest520-5.28.json', 'EightMax-5.28-results.zip', 'Step 15 of 15: the validation script', 'start "" /b /wait /affinity %EM_MASK%'): assert x in t, x
assert '5.27.json' not in t and '5.27.txt' not in t and 'validate_windows527' not in t and 'EightMax-5.27' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.28 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows528.ps1 (%d lines, %d sections), "Run 5.11 to 5.28 validation.bat"' % (s.count('\n'), len(names)))
