#!/usr/bin/env python3
"""EightMax 5.22: writes source/tools/validate_windows522.ps1 from validate_windows521.ps1, the ONE launcher of 5.22,
"Run 5.11 to 5.22 validation.bat", from "Run 5.11 to 5.21 validation.bat", and the three launchers of the item-2
experiment ("Run 5.22 rbes long comparison.bat", "... 64 s only.bat", "... quick trial.bat").
5.22 keeps every section of validate_windows521.ps1 (37 sections, so every check of 5.11 to 5.21) and adds one:
  "5.22"  item 3: the page holds the one table of position names (six seats UTG ... BB); mwcli.exe names the six
                  seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report;
          item 1: the page holds the trainer rule and the Trainer setting; the reference study (11 hands a seat, Exact
                  cards, turn start) trained by mwcli.exe with rbes and with the default trainer writes the states
                  recorded on Linux (one thread; a frozen rbes batch with one thread and with every logical processor);
                  EightMax.exe derives the rbes study identifier the page computes and keeps the default study's;
                  information: memory and table limit of both trainers on a 224 MiB study with every logical processor;
          item 2: the self-check L1 of the long comparison on this PC (eqtime.exe rbes-long --quick: 12 values
                  identical to the 5.13 Linux build).
The launcher runs the fourteen self-tests of mwcli.exe (5.7 to 5.20) one by one, then the script in full (every
section: 5.11 to 5.22, the GPU sections included), then puts every report into EightMax-5.22-results.zip.
usage: python3 make_script522.py <tree>
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
raw = (tools / 'validate_windows521.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.21 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.21 ADDS TO THIS SCRIPT.')
s = '''# EightMax 5.22 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.22 validation.bat"   (the self-tests, then every section: 75 to 170 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows522.ps1 [-Focused])
#
# WHAT 5.22 ADDS TO THIS SCRIPT. Every section of validate_windows521.ps1 is kept. New in 5.22 (FINAL-REPORT-5.22.md):
#   * section "5.22":
#       names       item 3: the page holds the one table of position names (six seats read UTG, HJ, CO, BTN, SB, BB;
#                   eight seats unchanged); mwcli.exe names the six seats of a six-seat preflop study the same way in
#                   its exported report (--monitor, analytics.json);
#       trainer     item 1: the page holds the trainer rule (Automatic, Default trainer, rbes); the reference study of
#                   validation\\5.22\\windows (11 hands a seat, Exact cards, turn start, external sampling) trained by
#                   mwcli.exe writes the states recorded on Linux with rbes and with the default trainer, and a frozen
#                   rbes batch writes one state with one thread and with every logical processor; EightMax.exe derives
#                   the identifier of the rbes study that the page computes and keeps the default study's identifier;
#                   information: peak memory and the table limit of both trainers on a 224 MiB study, 20 s each,
#                   every logical processor;
#       long runs   item 2: eqtime.exe rbes-long --quick: the self-check L1 (after 20,000 deals of seed 5131 both
#                   trainers reproduce the 5.13 Linux values in the six WIDE games: 12 values). The long comparison
#                   itself (64 s and 256 s, about 3.6 hours) has its own launcher: "Run 5.22 rbes long comparison.bat".
#
# STATUS OF THIS SCRIPT. Its sections up to "fixes 5.21" are validate_windows521.ps1, which passed on the user's PC for
# 5.21 (495 passed, 0 failed, the GPU sections included). The section "5.22" ran with PowerShell 7.4 on Linux against
# the Linux programs and under Wine; it has NOT been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.22.json          Windows-validation-5.22.txt
#   -Focused      Windows-focused-validation-5.22.json  Windows-focused-validation-5.22.txt
#
''' + s[head_end:].replace('# WHAT 5.21 ADDS TO THIS SCRIPT.', '# WHAT 5.21 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "cash 5.20"', '# STATUS OF validate_windows521.ps1. Its sections up to "cash 5.20"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 37 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.21 added.\n",
    "#  38  5.22             item 3 (position names in the page and in mwcli's exported report), item 1 (the trainer rule;\n"
    "#                       rbes and default states of the reference study; the host's rbes identifier; memory),\n"
    "#                       item 2 (the self-check L1 of the long comparison)\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 38 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.22 added.\n")
rep("$Release = '5.21'", "$Release = '5.22'")
rep("tool = 'validate_windows521.ps1'", "tool = 'validate_windows522.ps1'")
rep("'cash 5.20', 'fixes 5.21')", "'cash 5.20', 'fixes 5.21', '5.22')")
rep("focused Windows validation (the four fixes of 5.21; ", "focused Windows validation (5.22: the automatic trainer, six-max position names, the long-run self-check; the four fixes of 5.21; ")
PLANS = [('the page holds the one table of position names (six seats UTG, HJ, CO, BTN, SB, BB; eight seats unchanged)', 'gate'),
         ('mwcli.exe names the six seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report', 'gate'),
         ('the page holds the trainer rule and the Trainer setting', 'gate'),
         ('the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)', 'gate'),
         ('a frozen rbes batch writes the Linux state with one thread and with every logical processor', 'gate'),
         ('EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier', 'gate'),
         ('item 2 self-check L1 on this PC: eqtime.exe rbes-long --quick reproduces the 5.13 Linux values', 'gate'),
         ('memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)', 'information')]
anchor = "Plan 'fixes 5.21' 'heads-up solver on this PC: instruction set, threads, differences from the JavaScript core' 'information'\n"
rep(anchor, anchor + ''.join("Plan '5.22' '%s' '%s'\n" % p for p in PLANS))
section = r'''Run-Section '5.22' {
  # What 5.22 added (FINAL-REPORT-5.22.md): rbes as the automatic trainer (item 1), the long-run kit (item 2), six-max
  # position names (item 3). The reference files were recorded from the Linux build by tools\windows522_data.js.
  $dir522 = Join-Path $Root 'validation\5.22\windows'; $d = Read-Json (Join-Path $dir522 'data522.json')
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''; if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  # ---- item 3: the page and mwcli's exported report
  $six = "6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']"; $eight = "8: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']"
  Check '5.22' 'the page holds the one table of position names (six seats UTG, HJ, CO, BTN, SB, BB; eight seats unchanged)' ($page.Contains('const POSITION_NAMES = Object.freeze({') -and $page.Contains($six) -and $page.Contains($eight) -and $page.Contains('function positionLabel(stored, table)')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  try {
    $mon = Join-Path $work 'monitor522-six'
    $r = Invoke-Exe $mwcli @('--monitor', (Join-Path $dir522 'six-seat.spec.json'), $mon, 'updates=200', 'first=200', 'threads=2', 'eval=sampled', 'samples=300', 'keep=last') @{} 1800
    $a = Read-Json (Join-Path $mon 'analytics.json'); $names = @()
    if ($a) { $names = @(@($a.evaluations)[-1].evaluation.seats | ForEach-Object { [string]$_.position }) }
    Check '5.22' 'mwcli.exe names the six seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report' ($r.exit -eq 0 -and (($names -join ',') -eq 'UTG,HJ,CO,BTN,SB,BB')) ('exit ' + $r.exit + ', ' + $r.seconds + ' s; positions in analytics.json: ' + ($names -join ', ')) '' (Run-Evidence $r 'mwcli --monitor six-seat.spec.json')
  } catch { Add-Check '5.22' 'mwcli.exe names the six seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- item 1: the page, the states, the host
  Check '5.22' 'the page holds the trainer rule and the Trainer setting' ($page.Contains('EM.chooseTrainer=function') -and $page.Contains('id="rv-trainer"') -and $page.Contains("EM.RBES_MIN_HANDS=10") -and $page.Contains('rbes is refused with ')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  $page = ''
  if (-not $d) {
    foreach ($n in @('the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)', 'a frozen rbes batch writes the Linux state with one thread and with every logical processor', 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier')) { Add-Check '5.22' $n 'untested' 'validation\5.22\windows\data522.json is missing or unreadable' }
  } else {
    try {
      $ok = $true; $lines = @()
      foreach ($k in @('rbes', 'default')) {
        $f = Join-Path $work ('ref522-' + $k + '.state'); $r = Invoke-Exe $mwcli @((Join-Path $dir522 ($k + '.spec.json')), '400', '1', $f, '256') @{} 1800
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }; $want = [string]$d.trainer.states.$k.sha256
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ($k + ': exit ' + $r.exit + ', ' + $got + ' (Linux ' + $want + ')')
      }
      Check '5.22' 'the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)' $ok ($lines -join '; ')
      $ok = $true; $lines = @()
      foreach ($t in @(@(1, $logical) | Sort-Object -Unique)) {
        $f = Join-Path $work ('ref522-batch-' + $t + '.state'); $r = Invoke-Exe $mwcli @((Join-Path $dir522 'rbes-batch.spec.json'), '100', [string]$t, $f, '256') @{} 1800
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }; $want = [string]$d.trainer.states.rbesBatch1.sha256
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ('' + $t + ' thread(s): exit ' + $r.exit + ', ' + $got)
      }
      Check '5.22' 'a frozen rbes batch writes the Linux state with one thread and with every logical processor' $ok (($lines -join '; ') + ' (Linux ' + [string]$d.trainer.states.rbesBatch1.sha256 + ')')
    } catch { Add-Check '5.22' 'the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
    try { & {
      $prof = Join-Path $work 'profile522'; [void](New-Item -ItemType Directory -Force -Path $prof)
      $port = Get-Random -Minimum 20000 -Maximum 45000; $b = 'http://127.0.0.1:' + $port
      $p = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $prof; HOME = $prof; EIGHTMAX_GPU = 'off' }
      try {
        $info = $null; $tries = 0
        while (-not $info -and $tries -lt 300 -and -not $p.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($b + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
        if (-not $info) { Add-Check '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' 'failed' ('EightMax.exe did not answer on ' + $b); return }
        $got = @{}; $est = ''
        foreach ($k in @('rbes', 'default')) {
          $specText = [System.IO.File]::ReadAllText((Join-Path $dir522 ($k + '.spec.json')), [System.Text.Encoding]::UTF8)
          $r = Http-Post ($b + '/api/mw/init') $specText 120000; $j = Parse-Json $r.body
          if ($r.status -eq 200 -and $j -and $j.engine) { $got[$k] = [string]$j.engine.studyId; if ($k -eq 'rbes' -and $j.engine.trainer) { $est = [string]$j.engine.trainer.estimator } } else { $got[$k] = 'status ' + $r.status }
          $null = Http-Post ($b + '/api/mw/free') '{}' 30000
        }
        $ok = ($got['rbes'] -eq [string]$d.trainer.hostRbesStudyId -and $got['default'] -eq [string]$d.trainer.defaultStudyId -and $est -like 'Rao-Blackwellised*')
        Check '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' $ok ('rbes study ' + $got['rbes'] + ' (page ' + [string]$d.trainer.hostRbesStudyId + '), estimator ' + $est + '; default study ' + $got['default'] + ' (5.21 ' + [string]$d.trainer.defaultStudyId + ')')
      } finally { Stop-Child $p }
    } } catch { Add-Check '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  }
  # ---- item 2: the self-check of the long comparison
  $eqtime = Join-Path $Root 'eqtime.exe'
  try {
    $out = Join-Path $work 'eqtime-rbes-long-quick'
    $wantBuild = [string]$report.build; if (-not $wantBuild) { $wantBuild = ((Invoke-Exe $eqtime @('--build-id') @{} 60).out.Trim() -replace '^EightMaxBuild=', '') }   # the integrity section did not run
    $r = Invoke-Exe $eqtime @('rbes-long', '--quick', '--out', $out) @{} 3600
    $doc = Read-Json (Join-Path $out 'summary.json'); $ok = $false; $detail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s'
    if ($doc) {
      $ok = ($r.exit -eq 0 -and [bool]$doc.quick -and [int]$doc.errors -eq 0 -and [bool]$doc.selfCheck.passed -and [int]$doc.selfCheck.compared -eq 12 -and [int]$doc.selfCheck.identical -eq 12 -and [string]$doc.engineBuild -eq $wantBuild)
      $detail += '; rows ' + $doc.rows + ', errors ' + $doc.errors + '; self-check L1: ' + $doc.selfCheck.identical + ' of ' + $doc.selfCheck.compared + ' values identical to the 5.13 Linux build ' + [string]$doc.selfCheck.differing + '; build ' + $doc.engineBuild
    } else { $detail += '; no readable summary.json: ' + (Clip $r.err.Trim() 600) }
    Check '5.22' 'item 2 self-check L1 on this PC: eqtime.exe rbes-long --quick reproduces the 5.13 Linux values' $ok $detail '' (Run-Evidence $r 'eqtime rbes-long --quick')
  } catch { Add-Check '5.22' 'item 2 self-check L1 on this PC: eqtime.exe rbes-long --quick reproduces the 5.13 Linux values' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- item 1, information: memory and the table limit on this PC
  try {
    $lines = @()
    foreach ($k in @('default', 'rbes')) {
      $mon = Join-Path $work ('monitor522-memory-' + $k)
      $r = Invoke-Exe $mwcli @('--monitor', (Join-Path $dir522 ('memory-' + $k + '.spec.json')), $mon, 'updates=10000000', 'seconds=20', ('threads=' + $logical), 'memory=224', 'eval=none', 'keep=last') @{} 1800
      $a = Read-Json (Join-Path $mon 'analytics.json'); $e = $null; if ($a) { $e = @($a.evaluations)[-1] }
      if ($e) { $lines += ($k + ': ' + $e.updates + ' updates in ' + (Num ([double]$e.trainSeconds)) + ' s, peak ' + (Num ([double]$e.peakRssMiB)) + ' MiB (process ' + $r.peakMiB + ' MiB), table ' + (Num ([double]$e.tableMiB)) + ' MiB, stop: ' + [string]$a.stop.reason) }
      else { $lines += ($k + ': exit ' + $r.exit + ', no analytics.json') }
    }
    Add-Check '5.22' 'memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)' 'info' ($lines -join '; ')
  } catch { Add-Check '5.22' 'memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)' 'info' ($_.Exception.Message) }
}

'''
assert "'''" not in section
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section 'fixes 5.21' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.21 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 38 and len(set(names)) == 38, names
assert names[names.index('fixes 5.21') + 1] == '5.22' and names[names.index('5.22') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.22' '" + x + "' ") == 1 and (s.count("Check '5.22' '" + x + "' ") + s.count("Add-Check '5.22' '" + x + "' ")) >= 1, x
assert "$Release = '5.21'" not in s and "tool = 'validate_windows521.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows522.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.21 launcher with the 5.22 names ----
b = (root / 'Run 5.11 to 5.21 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows521', 'validate_windows522', 1), ('-5.21.json', '-5.22.json', t.count('-5.21.json')), ('-5.21.txt', '-5.22.txt', t.count('-5.21.txt')),
            ('EightMax-5.21-', 'EightMax-5.22-', t.count('EightMax-5.21-')), ('echo EightMax 5.21: ONE validation of everything 5.11 to 5.21 changed, on this Windows PC.', 'echo EightMax 5.22: ONE validation of everything 5.11 to 5.22 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.20 and the four fixes of 5.21, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.21 and the three items of 5.22, the GPU sections included^), and puts every report into', 1),
            ('echo   EightMax-5.22-results.zip. Nothing is installed. This takes 70 to 160 minutes. Leave the PC on.', 'echo   EightMax-5.22-results.zip. Nothing is installed. This takes 75 to 170 minutes. Leave the PC on.', 1),
            ('Its 5.11 to 5.21 sections have not run on a physical Windows PC before this release', 'Its 5.22 section has not run on a physical Windows PC before this release', 1)))
for x in ('validate_windows522.ps1" %*', 'Windows-validation-5.22.json', 'Windows-selftest520-5.22.json', 'EightMax-5.22-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.21.json' not in t and '5.21.txt' not in t and 'validate_windows521' not in t and 'EightMax-5.21' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.22 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))

# ---- item 2: the long comparison (its own launchers; resumable) ----
def long_bat(title, args, minutes, note):
    return ('@echo off\nsetlocal\ncd /d "%~dp0"\n'
            'echo EightMax 5.22, item 2: rbes against the default trainer at ' + title + ' on this PC ^(eqtime.exe rbes-long^).\n'
            'echo   Six WIDE games, seeds 5131 to 5150, both trainers, one thread a run, six runs at a time ^(--jobs N changes it^).\n'
            'echo   ' + minutes + ' Close other heavy programs and leave the PC alone.\n'
            'echo   It can be interrupted: start it again and it continues with the units that are missing.\n'
            'echo   The rule was written before any run ^(release-5.22\\plan-5.22.json, item 2; CONVERGENCE-5.22.md^). No GPU is used.\n'
            + note + 'echo.\n'
            'eqtime.exe rbes-long ' + args + ' %*\n'
            'set "eq_result=%errorlevel%"\n'
            'echo.\necho Exit status: %eq_result%\n'
            'echo Send back the folder ' + ('rbes-long-quick' if '--quick' in args else 'rbes-long-results') + ' without its "units" subfolder: summary.txt, summary.json, raw.jsonl, plan.json, machine.txt.\n'
            'if not defined EIGHTMAX_NO_PAUSE pause\nexit /b %eq_result%\n')
L = {'Run 5.22 rbes long comparison.bat': long_bat('64 s and 256 s', '', 'Expected: about 3.6 hours of training plus about 3 minutes of exact NashConv ^(6 jobs^).', ''),
     'Run 5.22 rbes long comparison 64 s only.bat': long_bat('64 s ^(the 64 s family alone^)', '--only64', 'Expected: about 45 minutes ^(6 jobs^). Run the full launcher later to add the 256 s family to the same folder.', ''),
     'Run 5.22 rbes long quick trial.bat': long_bat('0.5 s and 2 s ^(QUICK TRIAL, never a result^)', '--quick', 'Expected: two to five minutes. It must end with "L1 self-check ... 12 of 12 identical: PASSED".', '')}
for name, text in L.items():
    assert all(ord(ch) < 128 for ch in text)
    (root / name).write_bytes(text.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows522.ps1 (%d lines, %d sections), "Run 5.11 to 5.22 validation.bat", %s' % (s.count('\n'), len(names), ', '.join('"' + n + '"' for n in L)))
