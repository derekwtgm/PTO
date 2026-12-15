#!/usr/bin/env python3
"""EightMax 5.23: writes source/tools/validate_windows523.ps1 from validate_windows522.ps1, the ONE launcher of 5.23,
"Run 5.11 to 5.23 validation.bat", from "Run 5.11 to 5.22 validation.bat", and the three launchers of the two 5.23
measurements ("Run 5.23 measurement check.bat", "Run 5.23 rbes 1024 s comparison.bat", "Run 5.23 memory
measurement.bat"), which run the scripts of source/tools/kit523 (plan-5.23.json).
5.23 keeps every section of validate_windows522.ps1 (38 sections, so every check of 5.11 to 5.22) and adds one:
  "5.23"  mwcli.exe --memory523 saves the Linux state of each study of measurement B (48 MiB, one thread);
          G1 on this PC: its state equals the final checkpoint of mwcli.exe --monitor with every logical processor;
          the measurement check (both measurements in their quick form) passes;
          information: peak memory of --memory523 on turn8-all at 224 MiB, both trainers, every logical processor.
usage: python3 make_script523.py <tree>
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
raw = (tools / 'validate_windows522.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.22 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.22 ADDS TO THIS SCRIPT.')
s = '''# EightMax 5.23 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.23 validation.bat"   (the self-tests, then every section: 75 to 175 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows523.ps1 [-Focused])
#
# WHAT 5.23 ADDS TO THIS SCRIPT. Every section of validate_windows522.ps1 is kept. New in 5.23 (FINAL-REPORT-5.23.md):
#   * section "5.23":
#       memory      mwcli.exe --memory523 (the engine on the path of the desktop application: train, then export the
#                   state once) saves the states recorded on Linux for the four studies of measurement B (48 MiB, one
#                   thread: validation\\5.23\\windows\\data523.json); G1 on this PC: with every logical processor its state
#                   equals the final checkpoint of mwcli.exe --monitor with the same budget, threads and segments;
#                   information: its peak on turn8-all at 224 MiB with both trainers;
#       check       the measurement check of source\\tools\\kit523 (both measurements of plan-5.23.json in their quick
#                   form, never a result) passes on this PC. The measurements themselves have their own launchers:
#                   "Run 5.23 rbes 1024 s comparison.bat" (about 4 hours) and "Run 5.23 memory measurement.bat".
#
# STATUS OF THIS SCRIPT. Its sections up to "5.22" are validate_windows522.ps1, which passed on the user's PC for 5.22
# (502 passed, 0 failed, the GPU sections included). The section "5.23" ran with PowerShell 7.4 on Linux against the
# Linux programs and on a hosted Windows runner; it has NOT been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.23.json          Windows-validation-5.23.txt
#   -Focused      Windows-focused-validation-5.23.json  Windows-focused-validation-5.23.txt
#
''' + s[head_end:].replace('# WHAT 5.22 ADDS TO THIS SCRIPT.', '# WHAT 5.22 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "fixes 5.21"', '# STATUS OF validate_windows522.ps1. Its sections up to "fixes 5.21"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 38 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.22 added.\n",
    "#  39  5.23             --memory523: the Linux states of measurement B, G1 against --monitor, the measurement check;\n"
    "#                       information: peak memory on this PC\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 39 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.23 added.\n")
rep("$Release = '5.22'", "$Release = '5.23'")
rep("tool = 'validate_windows522.ps1'", "tool = 'validate_windows523.ps1'")
rep("'cash 5.20', 'fixes 5.21', '5.22')", "'cash 5.20', 'fixes 5.21', '5.22', '5.23')")
rep("focused Windows validation (5.22: ", "focused Windows validation (5.23: the memory measurement of the engine and the measurement check; 5.22: ")
PLANS = [('mwcli.exe --memory523 saves the Linux states of the four studies of measurement B (48 MiB, one thread)', 'gate'),
         ('G1: the state of mwcli.exe --memory523 equals the final checkpoint of mwcli.exe --monitor (every logical processor)', 'gate'),
         ('the measurement check passes on this PC (both measurements of plan-5.23.json in their quick form)', 'gate'),
         ('peak memory of mwcli.exe --memory523 on turn8-all at 224 MiB, both trainers, every logical processor', 'information')]
anchor = "Plan '5.22' 'memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)' 'information'\n"
rep(anchor, anchor + ''.join("Plan '5.23' '%s' '%s'\n" % p for p in PLANS))
section = r'''Run-Section '5.23' {
  # What 5.23 added (FINAL-REPORT-5.23.md): mwcli --memory523 and the two measurements of plan-5.23.json. The reference
  # file was recorded from the Linux build by tools\windows523_data.js.
  $dir523 = Join-Path $Root 'validation\5.23\windows'; $d = Read-Json (Join-Path $dir523 'data523.json')
  $specDir = Join-Path $Root 'source\tools\kit523\specs'; $studies = @('turn8-all-default', 'turn8-all-rbes', 'river8-all-default', 'river8-all-rbes')
  $n1 = 'mwcli.exe --memory523 saves the Linux states of the four studies of measurement B (48 MiB, one thread)'
  $n2 = 'G1: the state of mwcli.exe --memory523 equals the final checkpoint of mwcli.exe --monitor (every logical processor)'
  if (-not $d) { Add-Check '5.23' $n1 'untested' 'validation\5.23\windows\data523.json is missing or unreadable' }
  else {
    try {
      $ok = $true; $lines = @()
      foreach ($k in $studies) {
        $f = Join-Path $work ('mem523-' + $k + '.state'); $res = Join-Path $work ('mem523-' + $k + '.json')
        $r = Invoke-Exe $mwcli @('--memory523', (Join-Path $specDir ($k + '.json')), $res, 'memory=48', 'threads=1', 'seconds=3600', ('save=' + $f)) @{} 3600
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }; $want = [string]$d.states.$k.sha256
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ($k + ': exit ' + $r.exit + ', ' + $got + ' (Linux ' + $want + ')')
      }
      Check '5.23' $n1 $ok ($lines -join '; ')
    } catch { Add-Check '5.23' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  }
  try {
    $ok = $true; $lines = @()
    foreach ($k in $studies) {
      $spec = Join-Path $specDir ($k + '.json'); $f = Join-Path $work ('g1-' + $k + '.state'); $res = Join-Path $work ('g1-' + $k + '.json'); $mon = Join-Path $work ('g1-monitor-' + $k)
      $r1 = Invoke-Exe $mwcli @('--memory523', $spec, $res, 'memory=48', ('threads=' + $logical), 'seconds=3600', ('save=' + $f)) @{} 3600
      $r2 = Invoke-Exe $mwcli @('--monitor', $spec, $mon, 'updates=10000000', 'seconds=3600', ('threads=' + $logical), 'memory=48', 'eval=none', 'keep=last') @{} 3600
      $a = Read-Json (Join-Path $mon 'analytics.json'); $ck = ''; if ($a -and $a.finalCheckpoint) { $ck = Join-Path $mon (Split-Path -Leaf ([string]$a.finalCheckpoint)) }
      $h1 = ''; if (Test-Path -LiteralPath $f) { $h1 = Sha256 $f }; $h2 = ''; if ($ck -and (Test-Path -LiteralPath $ck)) { $h2 = Sha256 $ck }
      if ($r1.exit -ne 0 -or $r2.exit -ne 0 -or -not $h1 -or $h1 -ne $h2) { $ok = $false }
      $lines += ($k + ': --memory523 exit ' + $r1.exit + ' ' + $h1 + ', --monitor exit ' + $r2.exit + ' ' + $h2)
    }
    Check '5.23' $n2 $ok ($logical.ToString() + ' threads; ' + ($lines -join '; '))
  } catch { Add-Check '5.23' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the measurement check passes on this PC (both measurements of plan-5.23.json in their quick form)'
  try {
    $ps = (Get-Process -Id $PID).Path; $out = Join-Path $work 'measurement-check'
    $r = Invoke-Exe $ps @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Root 'source\tools\kit523\check.ps1'), '-OutDir', $out) @{} 3600
    $ok = ($r.exit -eq 0 -and $r.out.Contains('Measurement check: 1,024 s part exit 0, memory part exit 0: PASSED') -and $r.out.Contains('12 of 12 identical: PASSED'))
    Check '5.23' $n3 $ok ('exit ' + $r.exit + ', ' + $r.seconds + ' s') '' (Run-Evidence $r 'kit523\check.ps1')
  } catch { Add-Check '5.23' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'peak memory of mwcli.exe --memory523 on turn8-all at 224 MiB, both trainers, every logical processor'
  try {
    $lines = @()
    foreach ($k in @('turn8-all-default', 'turn8-all-rbes')) {
      $res = Join-Path $work ('peak523-' + $k + '.json')
      $r = Invoke-Exe $mwcli @('--memory523', (Join-Path $specDir ($k + '.json')), $res, 'memory=224', ('threads=' + $logical), 'seconds=120') @{} 1800
      $j = Read-Json $res
      if ($j) { $lines += ($k + ': ' + $j.updates + ' updates, table ' + (Num ([double]$j.tableMiB)) + ' MiB, stop ' + [string]$j.stop.reason + ', peak ' + (Num ([double]$j.peakMiB)) + ' MiB (after training ' + (Num ([double]$j.peakRssMiB.trained)) + ' MiB; state ' + (Num ([double]$j.exportMiB)) + ' MiB)') }
      else { $lines += ($k + ': exit ' + $r.exit + ', no result') }
    }
    Add-Check '5.23' $n4 'info' ($lines -join '; ')
  } catch { Add-Check '5.23' $n4 'info' ($_.Exception.Message) }
}

'''
assert "'''" not in section
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section '5.22' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.22 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 39 and len(set(names)) == 39, names
assert names[names.index('5.22') + 1] == '5.23' and names[names.index('5.23') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.23' '" + x + "' ") == 1, x
assert "$Release = '5.22'" not in s and "tool = 'validate_windows522.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows523.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.22 launcher with the 5.23 names ----
b = (root / 'Run 5.11 to 5.22 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows522', 'validate_windows523', 1), ('-5.22.json', '-5.23.json', t.count('-5.22.json')), ('-5.22.txt', '-5.23.txt', t.count('-5.22.txt')),
            ('EightMax-5.22-', 'EightMax-5.23-', t.count('EightMax-5.22-')), ('echo EightMax 5.22: ONE validation of everything 5.11 to 5.22 changed, on this Windows PC.', 'echo EightMax 5.23: ONE validation of everything 5.11 to 5.23 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.21 and the three items of 5.22, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.22 and the memory measurement of 5.23, the GPU sections included^), and puts every report into', 1),
            ('echo   EightMax-5.23-results.zip. Nothing is installed. This takes 75 to 170 minutes. Leave the PC on.', 'echo   EightMax-5.23-results.zip. Nothing is installed. This takes 75 to 175 minutes. Leave the PC on.', 1),
            ('Its 5.22 section has not run on a physical Windows PC before this release', 'Its 5.23 section has not run on a physical Windows PC before this release', 1)))
for x in ('validate_windows523.ps1" %*', 'Windows-validation-5.23.json', 'Windows-selftest520-5.23.json', 'EightMax-5.23-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.22.json' not in t and '5.22.txt' not in t and 'validate_windows522' not in t and 'EightMax-5.22' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.23 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))

# ---- the two measurements of plan-5.23.json (their own launchers; resumable) ----
def bat(title, script, lines, send):
    return ('@echo off\nsetlocal\ncd /d "%~dp0"\n'
            'echo EightMax 5.23: ' + title + '\n'
            + ''.join('echo   ' + l + '\n' for l in lines) +
            'echo   The rules were written before any run ^(source\\tools\\kit523\\plan-5.23.json^).\n'
            'echo.\n'
            'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\kit523\\' + script + '" %*\n'
            'set "m_result=%errorlevel%"\n'
            'echo.\necho Exit status: %m_result%\n'
            + ('echo ' + send + '\n' if send else '') +
            'if not defined EIGHTMAX_NO_PAUSE pause\nexit /b %m_result%\n')
L = {'Run 5.23 measurement check.bat': bat('the measurement check: both measurements in their quick form ^(about 5 minutes; never a result^)', 'check.ps1',
        ['It must end with "Measurement check: ... PASSED".'], ''),
     'Run 5.23 rbes 1024 s comparison.bat': bat('rbes against the default trainer at 1,024 s on rg-turn4 and rg-river3 ^(about 4 hours^)', 'rbes1024.ps1',
        ['Seeds 5131 to 5150, six runs at a time ^(-Jobs N changes it^). Close other heavy programs and leave the PC alone.',
         'It can be interrupted: start it again and it continues with the units that are missing. No GPU is used.'],
        'Send back from the folder rbes-1024-results: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.'),
     'Run 5.23 memory measurement.bat': bat('peak memory of both trainers at 1,024, 1,536 and 2,048 MiB ^(at most 2 hours; close other programs^)', 'memory.ps1',
        ['mwcli.exe --memory523: the engine on the path of the desktop application ^(train, then save the state once^).',
         'Twelve runs, one at a time, every logical processor. It can be interrupted and started again.'],
        'Send back from the folder memory-5.23-results: summary.txt, summary.json, rows.jsonl, plan.json, machine.txt.')}
for name, text in L.items():
    assert all(ord(ch) < 128 for ch in text)
    (root / name).write_bytes(text.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows523.ps1 (%d lines, %d sections), "Run 5.11 to 5.23 validation.bat", %s' % (s.count('\n'), len(names), ', '.join('"' + n + '"' for n in L)))
