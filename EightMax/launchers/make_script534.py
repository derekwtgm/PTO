#!/usr/bin/env python3
"""EightMax 5.34: writes source/tools/validate_windows534.ps1 from validate_windows533.ps1 and the validation launcher of
5.34, "Run 5.11 to 5.34 validation.bat", from "Run 5.11 to 5.33 validation.bat" (release-5.34/plan-5.34.json).
5.34 keeps every section of validate_windows533.ps1 (49 sections, so every check of 5.11 to 5.33) and adds one:
  "5.34"  the chart-check kit (source/tools/kit534c) matches its manifest: 8 pots at the ranges of R1, refset-5.34-v1,
          flopset-5.32-v1; refset-5.34-v1 has 164 distinct flops, none of the 5.26 reference or of flopset-5.32-v1; the
          chart check takes the lock of the long launchers (tried with two PowerShell processes); the busy check of 5.34
          finds a running chart check by its command line (a stand-in process); the round-2 kit of 5.33, its runner, lock
          and busy check and the library of pf-5.31-fs-v1 keep their bytes; the release folder carries the 5.34 plan and
          reports.
The launcher keeps the thread limit of 5.28 and refuses to start while a long PC launcher runs (exit 3), now with
tools/pcbusy534.ps1, which also knows the chart check of 5.34.

usage: python3 make_script534.py <tree>
"""
import sys, pathlib, hashlib, json
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
s = (tools / 'validate_windows533.ps1').read_bytes().decode('ascii')
def rep(x, y, n=1):
    global s
    assert s.count(x) == n, (x[:80], s.count(x)); s = s.replace(x, y)
H = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
KIT = json.loads((tools / 'kit534c' / 'pots.json').read_text()); assert len(KIT['pots']) == 8
REF = json.loads((tools / 'kit534c' / 'refflops.json').read_text()); assert REF['identifier'] == 'refset-5.34-v1' and len(REF['flops']) == 164
SET = json.loads((tools / 'kit534c' / 'flopset.json').read_text())['method']; assert SET == 'flopset-5.32-v1'
KEEP = json.loads((root / 'validation' / '5.34' / 'keep-5.33.json').read_text())
for f, h in KEEP.items(): assert H(root / f) == h, f
KEEP_PS = '; '.join("'%s' = '%s'" % (f.replace('/', '\\'), h) for f, h in KEEP.items())
HEAD534 = ('# WHAT 5.34 ADDS TO THIS SCRIPT. Every section of validate_windows533.ps1 is kept. New in 5.34 (FINAL-REPORT-5.34.md):\n'
 '#   * section "5.34":\n'
 '#       chart check the kit of the chart check (source\\tools\\kit534c) matches its manifest: 8 pots at the ranges of the\n'
 '#                   round-1 chart (the 7 corrected pots, then UTG Raise 2, BB Call 1), refset-5.34-v1, flopset-5.32-v1;\n'
 '#       flops       refset-5.34-v1 has 164 distinct flops, none of the 5.26 reference and none of flopset-5.32-v1;\n'
 '#       lock        the chart check takes the lock of the long PC launchers: while that lock is held it refuses (exit 3);\n'
 '#       busy check  tools\\pcbusy534.ps1 finds a running chart check by its command line (a stand-in process) and refuses\n'
 '#                   with exit 3; with none running it lets the caller go on;\n'
 '#       unchanged   the round-2 kit of 5.33, its runner, lock and busy check, and the library of pf-5.31-fs-v1 keep\n'
 '#                   their bytes;\n'
 '#       files       the release folder carries plan-5.34.json, CONVERGENCE-5.34.md and WINDOWS-CI-5.33.md.\n'
 '#\n'
 '# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections up to "5.33" are validate_windows533.ps1, which passed on the user\'s PC for 5.33 (552 checks, 0 failed).\n'
 '# The section "5.34" has NOT been executed on a physical Windows PC. Whether it ran on a hosted Windows runner is\n'
 '# recorded in WINDOWS-CI-5.34.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.34.json          Windows-validation-5.34.txt\n'
 '#   -Focused      Windows-focused-validation-5.34.json  Windows-focused-validation-5.34.txt\n'
 '#\n')
OLD533_STATUS = ('# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections up to "5.32" are validate_windows532.ps1, which passed on the user\'s PC for 5.32 (545 checks, 0 failed).\n'
 '# The section "5.33" has NOT been executed on a physical Windows PC. Whether it ran on a hosted Windows runner is\n'
 '# recorded in WINDOWS-CI-5.33.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.33.json          Windows-validation-5.33.txt\n'
 '#   -Focused      Windows-focused-validation-5.33.json  Windows-focused-validation-5.33.txt\n'
 '#\n')
N = ['the chart-check kit matches its manifest: 8 pots at the ranges of the round-1 chart, refset-5.34-v1, flopset-5.32-v1',
     'refset-5.34-v1 has 164 distinct flops, none of the 5.26 reference and none of flopset-5.32-v1',
     'the chart check takes the lock of the long PC launchers: while it is held the chart check refuses (exit 3), afterwards it runs',
     'the busy check of 5.34 finds a running chart check by its command line and refuses (exit 3); with none running it goes on',
     'the round-2 kit of 5.33, its runner, lock and busy check, and the library of pf-5.31-fs-v1 are shipped byte for byte',
     'the release folder carries plan-5.34.json, CONVERGENCE-5.34.md and WINDOWS-CI-5.33.md']
SECTION534 = r"""
Run-Section '5.34' {
  # What 5.34 changed (FINAL-REPORT-5.34.md): no chart; the chart check of pf-5.31-fs-v1 for the PC (G534 and the retest of
  # UTG Raise 2, BB Call 1 on 164 fresh reference flops at the ranges of the round-1 chart), its lock and its busy check.
  $n1 = '@@N1@@'
  try {
    $kd = Join-Path $Root 'source\tools\kit534c'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $set = Read-Json (Join-Path $kd 'flopset.json'); $pots = Read-Json (Join-Path $kd 'pots.json'); $ref = Read-Json (Join-Path $kd 'refflops.json')
    $np = 0; $p1 = 0; $p2 = ''; if ($pots) { $np = @($pots.pots).Count; $p1 = @($pots.pots | Where-Object { [int]$_.part -eq 1 }).Count; $p2 = '' + (@($pots.pots | Where-Object { [int]$_.part -eq 2 }) | ForEach-Object { $_.key }) }
    $nr = 0; if ($ref) { $nr = @($ref.flops).Count }
    $ok = $man -and ($names.Count -eq 5) -and ($bad.Count -eq 0) -and $set -and ([string]$set.method -eq '@@SET@@') -and ($np -eq 8) -and ($p1 -eq 7) -and ($p2 -eq '0:Raise 2|5:Call 1') -and ([string]$ref.identifier -eq 'refset-5.34-v1') -and ($nr -eq 164) -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.34 chart check on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc534c.js'))
    Check '5.34' $n1 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; set ' + [string]$set.method + '; pots ' + $np + ' (part 1: ' + $p1 + ', part 2: ' + $p2 + '); reference flops ' + $nr)
  } catch { Add-Check '5.34' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = '@@N2@@'
  try {
    $key = { param($c) (@($c | ForEach-Object { [int]$_ } | Sort-Object) -join ',') }
    $ref = Read-Json (Join-Path $Root 'source\tools\kit534c\refflops.json'); $old = Read-Json (Join-Path $Root 'source\tools\kit532a\refflops.json'); $fset = Read-Json (Join-Path $Root 'source\tools\kit533r\flopset.json')
    $mine = @($ref.flops | ForEach-Object { & $key $_.cards }); $excl = @{}
    foreach ($f in @($old.flops)) { $excl[(& $key $f.cards)] = 1 }; foreach ($s in @($fset.sets)) { foreach ($f in @($s.flops)) { $excl[(& $key $f.cards)] = 1 } }
    $distinct = @($mine | Sort-Object -Unique).Count; $hit = @($mine | Where-Object { $excl.ContainsKey($_) }).Count
    Check '5.34' $n2 (($mine.Count -eq 164) -and ($distinct -eq 164) -and ($hit -eq 0) -and ($excl.Count -eq 292)) ('flops ' + $mine.Count + ', distinct ' + $distinct + '; excluded flops ' + $excl.Count + ', of them in refset-5.34-v1: ' + $hit)
  } catch { Add-Check '5.34' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = '@@N3@@'
  try {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.34-lock-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    $lib3 = Join-Path $Root 'source\tools\pclock533.ps1'; $lib4 = Join-Path $Root 'source\tools\pclock534.ps1'; $exe = (Get-Process -Id $PID).Path
    $cmd = ". '" + $lib4.Replace("'", "''") + "'; `$l = Enter-EightMax534Lock '" + $dir.Replace("'", "''") + "' 'the chart check of 5.34 (test)'; `$l.Close(); exit 0"
    . $lib3; $held = Enter-EightMax533Lock $dir 'round 2 (test)'
    $p1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    $held.Close()
    $p2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    $said = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $r = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit534c\run.ps1')); $takes = $r.Contains('Enter-EightMax534Lock') -and $r.Contains('pcbusy534.ps1') -and ($r.IndexOf('pcbusy534.ps1') -lt $r.IndexOf('Enter-EightMax534Lock $Root'))
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    Check '5.34' $n3 (($p1.ExitCode -eq 3) -and ($p2.ExitCode -eq 0) -and $said.Contains('round 2') -and $takes) ('while round 2 holds the lock: exit ' + $p1.ExitCode + ' (3 = refused), names the holder: ' + $said.Contains('round 2') + '; after release: exit ' + $p2.ExitCode + '; the chart check runs the busy check and then takes the lock: ' + $takes)
  } catch { Add-Check '5.34' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = '@@N4@@'
  try {
    $exe = (Get-Process -Id $PID).Path; $busy = Join-Path $Root 'source\tools\pcbusy534.ps1'
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.34-busy-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    # a stand-in for a running chart check: a PowerShell process whose command line names its runner (it runs nothing)
    $stand = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-Command', 'Start-Sleep -Seconds 120 # stand-in for node source\tools\pc534c.js') -PassThru -WindowStyle Hidden
    $null = $stand.Handle; Start-Sleep -Seconds 2
    $q1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    Stop-Process -Id $stand.Id -Force -ErrorAction SilentlyContinue; $stand.WaitForExit(20000) | Out-Null
    $q2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    # an empty output file (the check prints nothing when nothing runs) reads as an empty string, never as null
    $said1 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said1 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $said2 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out2.txt')) { $said2 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out2.txt')) }
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    $bat = [System.IO.File]::ReadAllText((Join-Path $Root 'Run 5.11 to 5.34 validation.bat')); $batChecks = $bat.Contains('pcbusy534.ps1') -and $bat.Contains('-Check')
    $listed = -not $said2.Contains('could not be listed')
    Check '5.34' $n4 (($q1.ExitCode -eq 3) -and $said1.Contains('chart check of 5.34') -and ($q2.ExitCode -eq 0) -and $listed -and $batChecks) ('with the stand-in running: exit ' + $q1.ExitCode + ' (3 = refused), names the chart check: ' + $said1.Contains('chart check of 5.34') + '; after it stopped: exit ' + $q2.ExitCode + ', processes listed: ' + $listed + '; the validation launcher runs the check: ' + $batChecks)
  } catch { Add-Check '5.34' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = '@@N5@@'
  try {
    $want = @{ @@KEEP@@ }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.34' $n5 ($bad.Count -eq 0) ('' + $want.Count + ' files; changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.34' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = '@@N6@@'
  try {
    $missing = @(@('plan-5.34.json', 'CONVERGENCE-5.34.md', 'WINDOWS-CI-5.33.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.34' $n6 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.34' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}
"""
ps = lambda x: x.replace("'", "''")
PLAN534 = ''.join("Plan '5.34' '%s' 'gate'\n" % ps(n) for n in N)
rep("# EightMax 5.33 validation on a Windows PC.", "# EightMax 5.34 validation on a Windows PC.")
rep('"Run 5.11 to 5.33 validation.bat"', '"Run 5.11 to 5.34 validation.bat"')
rep("source\\tools\\validate_windows533.ps1 [-Focused])", "source\\tools\\validate_windows534.ps1 [-Focused])")
rep(OLD533_STATUS, "")
rep("# WHAT 5.33 ADDS TO THIS SCRIPT.", HEAD534 + "# WHAT 5.33 ADDED TO THIS SCRIPT.")
rep("""#  49  5.33             the chart library of pf-5.31-fs-v1; the other libraries unchanged; the round-2 kit, its lock and
#                       the busy check; the 5.32 kits unchanged; the 5.33 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 49 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.33 added.""", """#  49  5.33             the chart library of pf-5.31-fs-v1; the other libraries unchanged; the round-2 kit, its lock and
#                       the busy check; the 5.32 kits unchanged; the 5.33 plan and reports
#  50  5.34             the chart-check kit and refset-5.34-v1; its lock and the busy check of 5.34; the round-2 kit and
#                       the library of 5.33 unchanged; the 5.34 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 50 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.34 added.""")
rep("$Release = '5.33'", "$Release = '5.34'")
rep("tool = 'validate_windows533.ps1'", "tool = 'validate_windows534.ps1'")
rep("'5.30', '5.31', '5.32', '5.33')\n", "'5.30', '5.31', '5.32', '5.33', '5.34')\n")
rep("focused Windows validation (5.33: the chart of pf-5.31-fs-v1", "focused Windows validation (5.34: the chart check of pf-5.31-fs-v1, its lock and the busy check; 5.33: the chart of pf-5.31-fs-v1")
rep("Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'", PLAN534 + "Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'")
sec = SECTION534.replace('@@SET@@', SET).replace('@@KEEP@@', KEEP_PS)
for i, n in enumerate(N): sec = sec.replace('@@N%d@@' % (i + 1), ps(n))
rep("\nRun-Section 'configuration' {", sec + "\nRun-Section 'configuration' {")
assert '@@' not in s
assert all(ord(c) < 128 for c in s)
(tools / 'validate_windows534.ps1').write_bytes(s.encode('ascii'))
b = (root / 'Run 5.11 to 5.33 validation.bat').read_bytes().decode('latin1'); assert '\r\n' in b
for x, y in [('rem 5.33 (plan-5.33.json validationLauncher): this validation does not run while a long PC launcher runs (Stage A or the\r\n'
              'rem three-way test of 5.32, round 2 of 5.33), in this folder or any other: source\\tools\\pcbusy533.ps1 finds it and says why.\r\n'
              'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\pcbusy533.ps1" -Check -Who "The validation of 5.11 to 5.33"\r\n',
              'rem 5.34 (plan-5.34.json validationLauncher): this validation does not run while a long PC launcher runs (Stage A or the\r\n'
              'rem three-way test of 5.32, round 2 of 5.33, the chart check of 5.34), in this folder or any other: source\\tools\\pcbusy534.ps1\r\n'
              'rem finds it and says why.\r\n'
              'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\pcbusy534.ps1" -Check -Who "The validation of 5.11 to 5.34"\r\n')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
b = b.replace('5.33', '5.34').replace('validate_windows533.ps1', 'validate_windows534.ps1')
for x, y in [('^(5.11 to 5.32, and the chart of pf-5.31-fs-v1, the round-2 kit, its lock and the busy check of 5.34, the GPU sections included^)', '^(5.11 to 5.33, and the chart-check kit, its lock and the busy check of 5.34, the GPU sections included^)'),
             ('rem three-way test of 5.32, round 2 of 5.34, the chart check of 5.34)', 'rem three-way test of 5.32, round 2 of 5.33, the chart check of 5.34)')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
assert b.count('plan-5.28.json item 5') == 2 and 'pcbusy533' not in b and b.count('pcbusy534.ps1') == 2
(root / 'Run 5.11 to 5.34 validation.bat').write_bytes(b.encode('latin1'))
print('wrote validate_windows534.ps1 and Run 5.11 to 5.34 validation.bat')
