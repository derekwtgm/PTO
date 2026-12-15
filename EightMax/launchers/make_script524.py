#!/usr/bin/env python3
"""EightMax 5.24: writes source/tools/validate_windows524.ps1 from validate_windows523.ps1, the ONE launcher of 5.24,
"Run 5.11 to 5.24 validation.bat", from "Run 5.11 to 5.23 validation.bat", and "Allow EightMax programs in
Defender.bat", which runs source/tools/allow_defender524.ps1 as administrator (plan-5.24.json, change 2).
5.24 keeps every section of validate_windows523.ps1 (39 sections, so every check of 5.11 to 5.23) and adds one:
  "5.24"  the page holds the 5.24 trainer rule (Automatic may choose rbes up to 2,048 MiB);
          mwcli.exe trains the Automatic study at 2,048 MiB (rbes; the 5.23 rbes spec) to the Linux state, with one
          thread and with every logical processor;
          allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt (nothing changed in Defender).
usage: python3 make_script524.py <tree>
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
raw = (tools / 'validate_windows523.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.23 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.23 ADDS TO THIS SCRIPT.')
s = '''# EightMax 5.24 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.24 validation.bat"   (the self-tests, then every section: 20 to 175 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows524.ps1 [-Focused])
#
# WHAT 5.24 ADDS TO THIS SCRIPT. Every section of validate_windows523.ps1 is kept. New in 5.24 (FINAL-REPORT-5.24.md):
#   * section "5.24":
#       rule        the page holds the 5.24 trainer rule: Automatic may choose rbes up to 2,048 MiB (the 1,536 MiB cap
#                   was removed after the 5.23 memory measurement on the user's PC);
#       state       the Automatic study at 2,048 MiB (rbes; its spec is the 5.23 rbes spec) trains with mwcli.exe to the
#                   state recorded on Linux, with one thread and with every logical processor
#                   (validation\\5.24\\windows\\data524.json);
#       defender    source\\tools\\allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt.
#
# STATUS OF THIS SCRIPT. Its sections up to "5.23" are validate_windows523.ps1, which passed on the user's PC for 5.23
# (505 passed, 0 failed, the GPU sections included, after Defender exclusions for mwcli.exe and eqtime.exe). The
# section "5.24" ran with PowerShell 7.4 on Linux against the Linux programs and on a hosted Windows runner; it has NOT
# been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.24.json          Windows-validation-5.24.txt
#   -Focused      Windows-focused-validation-5.24.json  Windows-focused-validation-5.24.txt
#
''' + s[head_end:].replace('# WHAT 5.23 ADDS TO THIS SCRIPT.', '# WHAT 5.23 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "5.22"', '# STATUS OF validate_windows523.ps1. Its sections up to "5.22"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 39 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.23 added.\n",
    "#  40  5.24             the 5.24 trainer rule in the page; the Automatic study at 2,048 MiB (rbes) against the Linux\n"
    "#                       state; the four programs against SHA256SUMS.txt (allow_defender524.ps1 -CheckOnly)\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 40 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.24 added.\n")
rep("$Release = '5.23'", "$Release = '5.24'")
rep("tool = 'validate_windows523.ps1'", "tool = 'validate_windows524.ps1'")
rep("'cash 5.20', 'fixes 5.21', '5.22', '5.23')", "'cash 5.20', 'fixes 5.21', '5.22', '5.23', '5.24')")
rep("focused Windows validation (5.23: ", "focused Windows validation (5.24: the trainer rule up to 2,048 MiB and the Defender check; 5.23: ")
PLANS = [('the page holds the 5.24 trainer rule (Automatic may choose rbes up to 2,048 MiB)', 'gate'),
         ('the Automatic study at 2,048 MiB (rbes) trains to the Linux state with one thread and with every logical processor', 'gate'),
         ('allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt', 'gate')]
anchor = "Plan '5.23' 'peak memory of mwcli.exe --memory523 on turn8-all at 224 MiB, both trainers, every logical processor' 'information'\n"
rep(anchor, anchor + ''.join("Plan '5.24' '%s' '%s'\n" % p for p in PLANS))
section = r'''Run-Section '5.24' {
  # What 5.24 changed (FINAL-REPORT-5.24.md): the cap of 1,536 MiB on the automatic choice of rbes is removed. The
  # reference file was recorded from the Linux build by tools\windows524_data.js.
  $n1 = 'the page holds the 5.24 trainer rule (Automatic may choose rbes up to 2,048 MiB)'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = $page.Contains('EM.RBES_AUTO_MAX_BUDGET_MIB=2048;') -and -not $page.Contains('EM.RBES_AUTO_MAX_BUDGET_MIB=1536') -and $page.Contains('EM.chooseTrainer=function') -and $page.Contains('EM.RBES_MIN_HANDS=10') -and $page.Contains('rbes is refused with ')
    Check '5.24' $n1 $ok ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.24' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the Automatic study at 2,048 MiB (rbes) trains to the Linux state with one thread and with every logical processor'
  $d = Read-Json (Join-Path $Root 'validation\5.24\windows\data524.json')
  if (-not $d) { Add-Check '5.24' $n2 'untested' 'validation\5.24\windows\data524.json is missing or unreadable' }
  else {
    try {
      $spec = Join-Path $Root ([string]$d.state.spec).Replace('/', '\'); $want = [string]$d.state.sha256; $ok = ([string]$d.trainer -eq 'rbes'); $lines = @()
      foreach ($t in @(1, $logical)) {
        $f = Join-Path $work ('auto2048-' + $t + '.state')
        $r = Invoke-Exe $mwcli @($spec, [string]$d.state.updates, [string]$t, $f, [string]$d.state.memoryMiB) @{} 1800
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ([string]$t + ' thread(s): exit ' + $r.exit + ', ' + $got)
      }
      Check '5.24' $n2 $ok (($lines -join '; ') + ' (Linux ' + $want + ')')
    } catch { Add-Check '5.24' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  }
  $n3 = 'allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt'
  if ($SkipIntegrity -and -not (Test-Path -LiteralPath (Join-Path $Root 'SHA256SUMS.txt'))) { Add-Check '5.24' $n3 'skipped' '-SkipIntegrity was given and this folder has no SHA256SUMS.txt (it is not a packaged release)' }
  else { try {
    $ps = (Get-Process -Id $PID).Path
    $r = Invoke-Exe $ps @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Root 'source\tools\allow_defender524.ps1'), '-CheckOnly', '-Root', $Root) @{} 600
    $ok = ($r.exit -eq 0 -and $r.out.Contains('4 of 4 programs match SHA256SUMS.txt'))
    Check '5.24' $n3 $ok ('exit ' + $r.exit + ', ' + $r.seconds + ' s') '' (Run-Evidence $r 'allow_defender524.ps1 -CheckOnly')
  } catch { Add-Check '5.24' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') } }
}

'''
assert "'''" not in section
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section '5.23' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.23 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 40 and len(set(names)) == 40, names
assert names[names.index('5.23') + 1] == '5.24' and names[names.index('5.24') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.24' '" + x + "' ") == 1, x
assert "$Release = '5.23'" not in s and "tool = 'validate_windows523.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows524.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.23 launcher with the 5.24 names ----
b = (root / 'Run 5.11 to 5.23 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows523', 'validate_windows524', 1), ('-5.23.json', '-5.24.json', t.count('-5.23.json')), ('-5.23.txt', '-5.24.txt', t.count('-5.23.txt')),
            ('EightMax-5.23-', 'EightMax-5.24-', t.count('EightMax-5.23-')), ('echo EightMax 5.23: ONE validation of everything 5.11 to 5.23 changed, on this Windows PC.', 'echo EightMax 5.24: ONE validation of everything 5.11 to 5.24 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.22 and the memory measurement of 5.23, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.23 and the trainer rule of 5.24, the GPU sections included^), and puts every report into', 1),
            ('echo   EightMax-5.24-results.zip. Nothing is installed. This takes 75 to 175 minutes. Leave the PC on.', 'echo   EightMax-5.24-results.zip. Nothing is installed. This takes 20 to 175 minutes. Leave the PC on.', 1),
            ('Its 5.23 section has not run on a physical Windows PC before this release', 'Its 5.24 section has not run on a physical Windows PC before this release', 1)))
for x in ('validate_windows524.ps1" %*', 'Windows-validation-5.24.json', 'Windows-selftest520-5.24.json', 'EightMax-5.24-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.23.json' not in t and '5.23.txt' not in t and 'validate_windows523' not in t and 'EightMax-5.23' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.24 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))

# ---- the Defender launcher (plan-5.24.json, change 2) ----
d = ('@echo off\nsetlocal\ncd /d "%~dp0"\n'
     'echo EightMax 5.24: let Microsoft Defender run the four programs of this folder ^(EightMax.exe, mwcli.exe, eqtime.exe,\n'
     'echo   gpustress.exe^): one exclusion per program, restored from quarantine if it is missing, and each one checked\n'
     'echo   against SHA256SUMS.txt of this release ^(a program that does not match loses its exclusion again^).\n'
     'echo   Windows asks for administrator permission once. Use it only if Defender flags or removes one of them.\n'
     'echo.\n'
     'if not exist "%~dp0source\\tools\\allow_defender524.ps1" (\n'
     '  echo source\\tools\\allow_defender524.ps1 is missing. Run this from the EightMax folder of the release.\n'
     '  if not defined EIGHTMAX_NO_PAUSE pause\n'
     '  exit /b 1\n'
     ')\n'
     'powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Start-Process powershell -Verb RunAs -Wait -PassThru -ArgumentList \'-NoProfile\',\'-ExecutionPolicy\',\'Bypass\',\'-Command\',\'& \'\'%~dp0source\\tools\\allow_defender524.ps1\'\' *> \'\'%~dp0allow-defender-5.24.log\'\'; exit $LASTEXITCODE\'; exit $p.ExitCode"\n'
     'set "m_result=%errorlevel%"\n'
     'if exist "%~dp0allow-defender-5.24.log" type "%~dp0allow-defender-5.24.log"\n'
     'echo.\necho Exit status: %m_result% ^(0 = the four programs are allowed and are the files of this release^)\n'
     'if not defined EIGHTMAX_NO_PAUSE pause\nexit /b %m_result%\n')
assert all(ord(ch) < 128 for ch in d)
(root / 'Allow EightMax programs in Defender.bat').write_bytes(d.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows524.ps1 (%d lines, %d sections), "Run 5.11 to 5.24 validation.bat", "Allow EightMax programs in Defender.bat"' % (s.count('\n'), len(names)))
