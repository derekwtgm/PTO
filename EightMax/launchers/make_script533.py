#!/usr/bin/env python3
"""EightMax 5.33: writes source/tools/validate_windows533.ps1 from validate_windows532.ps1 and the validation launcher of
5.33, "Run 5.11 to 5.33 validation.bat", from "Run 5.11 to 5.32 validation.bat" (release-5.33/plan-5.33.json).
5.33 keeps every section of validate_windows532.ps1 (48 sections, so every check of 5.11 to 5.32) and adds one:
  "5.33"  the chart library of pf-5.31-fs-v1 (source/web/lib_deeplib531.js, six-max 25 bb only, not shown first) is the one
          this release measured; the chart libraries of 5.18 to 5.28 keep their bytes; the round-2 kit matches its manifest;
          round 2 takes the lock of the 5.32 launchers (tried with two PowerShell processes); the busy check finds a running
          long launcher by its command line (tried with a stand-in PowerShell process); the 5.32 kits and launchers are
          shipped byte for byte; the release folder carries the 5.33 plan and reports.
Three checks of earlier sections said the page carries no chart of pf-5.31-fs-v1 and no other chart library: 5.33 adds
exactly that library, so those checks now allow lib_deeplib531.js (only at the SHA-256 of this release) and no longer
require the page to lack EM.DEEP_LIB531, pf-5.31-fs-v1 and flopset-5.32-v1 (the library names the flop set it was solved on).
The launcher keeps the thread limit of 5.28 and, new in 5.33, refuses to start while a long PC launcher runs (exit 3).

usage: python3 make_script533.py <tree>
"""
import sys, pathlib, hashlib, json
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
s = (tools / 'validate_windows532.ps1').read_bytes().decode('ascii')
def rep(x, y, n=1):
    global s
    assert s.count(x) == n, (x[:80], s.count(x)); s = s.replace(x, y)
H = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
LIB_SHA = H(root / 'source' / 'web' / 'lib_deeplib531.js')
lib = (root / 'source' / 'web' / 'lib_deeplib531.js').read_text()
assert 'EM.DEEP_LIB531' in lib and 'pf-5.31-fs-v1' in lib and '"first":false' in lib and 'flopset-5.31-v1' not in lib and 'set-5.30-v1' not in lib
R2 = json.loads((tools / 'kit533r' / 'pots.json').read_text()); assert len(R2['pots']) == 7
R2SET = json.loads((tools / 'kit533r' / 'flopset.json').read_text())['method']; assert R2SET == 'flopset-5.32-v1'
KEEP = {
        'source\\tools\\kit532\\flopset.json': '4b480a8a71b6168943f8d1f50f68863faf81720aed1a9407791b8b7a9c29db5b',
        'source\\tools\\kit532a\\devtimes.json': 'f16778aada2685f941be56d7dc2bc66a7aa6cc57faf02722dbd09dc0f60bc6b5',
        'source\\tools\\kit532a\\flopset.json': '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba',
        'source\\tools\\kit532a\\manifest.json': 'e3da1277a492a091fdc69668d4cc131c621d9bd3a7a229a7b4cb4eea7b11a56c',
        'source\\tools\\kit532a\\pots.json': '55b7b480d26acc3d90ce40ae055adc74f2b4b7b90c8f5824c36edf4fde56588c',
        'source\\tools\\kit532a\\refflops.json': 'dca27e80063f8b053cc1a2bc79c40fafee87a12b436a9174f763fa4b68479326',
        'source\\tools\\kit532a\\run.ps1': 'b4bdeb0d9026661bfdd79bae371f1075c9cc2fc6fc8a14c0bd3266b03335db9d',
        'source\\tools\\kit532t\\fit.json': 'a2850b5d0d6ea980f181111856d086877c3af86b2e9f2b46a004e365f7a5a671',
        'source\\tools\\kit532t\\flops.json': '1244a96b9997294bbb80e411b0e17f175c478b4af62910c79a47b854c1d96745',
        'source\\tools\\kit532t\\manifest.json': 'c24419e1a2ad93de1eae62bc469b70f050a64fcf00afb7b880ed2cec6ba75cc4',
        'source\\tools\\kit532t\\pots.json': '7b2148e0c05b246023f2385abd970a83599ab17afb666ac88d814485946112bc',
        'source\\tools\\kit532t\\run.ps1': '763d3e9712ceabd06063384dc79320d854006adec13b466d112d309cbe938ea6',
        'source\\tools\\pc532a.js': '6ea9f568d1489ab7165eceb00bd056b9c884f03a3ca958598bec2caa77d3ae18',
        'source\\tools\\pc532t.js': '2bda06a6972f9a397f689d1c37ba87cda2e6dbde151088e5803aec7e8615559f',
        'source\\tools\\pclock532.ps1': '267ef325b258dd7ef24c3b4ab46cbd24aef4a92a5f47946cd3c60c21a201c352',
        'source\\tools\\pf532.js': '1d04ed7326beee89a964d169428b9fa755dc6bbbbb837fe32ccc05bd5f1502ba',
        'source\\tools\\pf532a.js': 'b89fdd9d0d8ab58dfd4c9c3a7ddff127b8805bbac97febd53cc7f93c1d8d4f0e',
        'source\\tools\\pf532t.js': 'c736fdba65c8cd8a6c13f0756119357a6a255b39ffc167e39fa74a8c96dc45ad',
        'Run 5.32 Stage A on this PC.bat': '7fe5366e08f5975e8c9c3c49dac2fbfda9aa4d09392b8e5329089216ca970bc4',
        'Run 5.32 three-way test on this PC.bat': '8f2b7ec9daaaf9701663a15fe9a06a59d8ec505566f6068b5c689853e02b26e7',
}
for f, h in KEEP.items(): assert H(root / f.replace('\\', '/')) == h, f
KEEP_PS = '; '.join("'%s' = '%s'" % (f, h) for f, h in KEEP.items())
HEAD533 = ('# WHAT 5.33 ADDS TO THIS SCRIPT. Every section of validate_windows532.ps1 is kept. New in 5.33 (FINAL-REPORT-5.33.md):\n'
 '#   * section "5.33":\n'
 '#       library     source\\web\\lib_deeplib531.js (EM.DEEP_LIB531, model pf-5.31-fs-v1, six-max 25 bb only, 8 pots with\n'
 '#                   values from flop solves or the estimate, not shown first) is the one this release measured, and the\n'
 '#                   page carries it; the libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes;\n'
 '#       round 2     the round-2 kit (source\\tools\\kit533r) matches its manifest: 7 pots, flopset-5.32-v1;\n'
 '#       lock        round 2 takes the lock of the two 5.32 PC launchers: while that lock is held it refuses (exit 3);\n'
 '#       busy check  tools\\pcbusy533.ps1 finds a running long PC launcher by its command line (a stand-in process) and\n'
 '#                   refuses with exit 3; with none running it lets the caller go on;\n'
 '#       unchanged   the Stage A and three-way test kits of 5.32, their runners and launchers keep their bytes;\n'
 '#       files       the release folder carries plan-5.33.json, CONVERGENCE-5.33.md and WINDOWS-CI-5.32.md.\n'
 '#   * three checks of the sections "5.30", "5.31" and "5.32" allow this one library (at its SHA-256) on the page.\n'
 '#\n'
 '# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections up to "5.32" are validate_windows532.ps1, which passed on the user\'s PC for 5.32 (545 checks, 0 failed).\n'
 '# The section "5.33" has NOT been executed on a physical Windows PC. Whether it ran on a hosted Windows runner is\n'
 '# recorded in WINDOWS-CI-5.33.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.33.json          Windows-validation-5.33.txt\n'
 '#   -Focused      Windows-focused-validation-5.33.json  Windows-focused-validation-5.33.txt\n'
 '#\n')
OLD532_STATUS = ('# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections "5.30", "5.31" and "5.32" have NOT been executed on a physical Windows PC. Whether they ran on a hosted\n'
 '# Windows runner is recorded in WINDOWS-CI-5.30.md, WINDOWS-CI-5.31.md and WINDOWS-CI-5.32.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.32.json          Windows-validation-5.32.txt\n'
 '#   -Focused      Windows-focused-validation-5.32.json  Windows-focused-validation-5.32.txt\n'
 '#\n')
N = ['the chart library of pf-5.31-fs-v1 is the one this release measured: six-max 25 bb only, 8 pots, not shown first, and the page carries it',
     'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and no other library is shipped',
     'the round-2 kit matches its manifest: 7 pots at the ranges of the round-1 chart, flop set flopset-5.32-v1',
     'round 2 takes the lock of the 5.32 PC launchers: while it is held round 2 refuses (exit 3), afterwards it runs',
     'the busy check finds a running long PC launcher by its command line and refuses (exit 3); with none running it goes on',
     'the Stage A and three-way test kits of 5.32, their runners and their launchers are shipped byte for byte',
     'the release folder carries plan-5.33.json, CONVERGENCE-5.33.md and WINDOWS-CI-5.32.md']
SECTION533 = r"""
Run-Section '5.33' {
  # What 5.33 changed (FINAL-REPORT-5.33.md): the Stage A results of 5.32 were filed and recomputed; the chart model
  # pf-5.31-fs-v1 (six-max 25 bb, the pots of Stage A corrected from flop solves) in its own library, not shown first; the
  # kit and launcher of round 2 for the PC; a check that refuses the long launchers while another one runs.
  $n1 = '@@N1@@'
  try {
    $f = Join-Path $Root 'source\web\lib_deeplib531.js'; $t = [System.IO.File]::ReadAllText($f)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $np = ([regex]::Matches($t, '"shareOfDeals":')).Count
    $ok = ($hash -eq '@@LIB_SHA@@') -and $t.Contains('EM.DEEP_LIB531') -and $t.Contains('"model":"pf-5.31-fs-v1"') -and $t.Contains('"first":false') -and $t.Contains('"depths":[25]') -and ($np -eq 8) -and $page.Contains('EM.DEEP_LIB531') -and $page.Contains('pf-5.31-fs-v1') -and $page.Contains('data-dp-src6')
    Check '5.33' $n1 $ok ('SHA-256 ' + $hash + '; pots ' + $np + '; page holds EM.DEEP_LIB531: ' + $page.Contains('EM.DEEP_LIB531') + '; chart choice on the page: ' + $page.Contains('data-dp-src6'))
  } catch { Add-Check '5.33' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = '@@N2@@'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928'; 'lib_deeplib531.js' = '@@LIB_SHA@@' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not $want.ContainsKey($_.Name) } | ForEach-Object { $_.Name })
    Check '5.33' $n2 (($bad.Count -eq 0) -and ($extra.Count -eq 0)) ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', '))
  } catch { Add-Check '5.33' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = '@@N3@@'
  try {
    $kd = Join-Path $Root 'source\tools\kit533r'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $set = Read-Json (Join-Path $kd 'flopset.json'); $pots = Read-Json (Join-Path $kd 'pots.json')
    $np = 0; if ($pots) { $np = @($pots.pots).Count }
    $ok = $man -and ($names.Count -eq 3) -and ($bad.Count -eq 0) -and $set -and ([string]$set.method -eq '@@R2SET@@') -and ($np -eq 7) -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.33 round 2 on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc533r.js'))
    Check '5.33' $n3 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; set ' + [string]$set.method + '; pots ' + $np)
  } catch { Add-Check '5.33' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = '@@N4@@'
  try {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.33-lock-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    $lib2 = Join-Path $Root 'source\tools\pclock532.ps1'; $lib3 = Join-Path $Root 'source\tools\pclock533.ps1'; $exe = (Get-Process -Id $PID).Path
    $cmd = ". '" + $lib3.Replace("'", "''") + "'; `$l = Enter-EightMax533Lock '" + $dir.Replace("'", "''") + "' 'round 2 (test)'; `$l.Close(); exit 0"
    . $lib2; $held = Enter-EightMax532Lock $dir 'the three-way test of 5.32 (test)'
    $p1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    $held.Close()
    $p2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    $said = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $r = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit533r\run.ps1')); $takes = $r.Contains('Enter-EightMax533Lock') -and $r.Contains('pcbusy533.ps1')
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    Check '5.33' $n4 (($p1.ExitCode -eq 3) -and ($p2.ExitCode -eq 0) -and $said.Contains('three-way test of 5.32') -and $takes) ('while the 5.32 lock is held: exit ' + $p1.ExitCode + ' (3 = refused), names the holder: ' + $said.Contains('three-way test of 5.32') + '; after release: exit ' + $p2.ExitCode + '; the round-2 launcher takes the lock and the busy check: ' + $takes)
  } catch { Add-Check '5.33' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = '@@N5@@'
  try {
    $exe = (Get-Process -Id $PID).Path; $busy = Join-Path $Root 'source\tools\pcbusy533.ps1'
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.33-busy-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    # a stand-in for a running three-way test: a PowerShell process whose command line names its runner (it runs nothing)
    $stand = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-Command', 'Start-Sleep -Seconds 120 # stand-in for node source\tools\pc532t.js') -PassThru -WindowStyle Hidden
    $null = $stand.Handle; Start-Sleep -Seconds 2
    $q1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    Stop-Process -Id $stand.Id -Force -ErrorAction SilentlyContinue; $stand.WaitForExit(20000) | Out-Null
    $q2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    # an empty output file (the check prints nothing when nothing runs) reads as an empty string, never as null
    $said1 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said1 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $said2 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out2.txt')) { $said2 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out2.txt')) }
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    $bat = [System.IO.File]::ReadAllText((Join-Path $Root 'Run 5.11 to 5.33 validation.bat')); $batChecks = $bat.Contains('pcbusy533.ps1') -and $bat.Contains('-Check')
    $listed = -not $said2.Contains('could not be listed')
    Check '5.33' $n5 (($q1.ExitCode -eq 3) -and $said1.Contains('three-way test of 5.32') -and ($q2.ExitCode -eq 0) -and $listed -and $batChecks) ('with the stand-in running: exit ' + $q1.ExitCode + ' (3 = refused), names the three-way test: ' + $said1.Contains('three-way test of 5.32') + '; after it stopped: exit ' + $q2.ExitCode + ', processes listed: ' + $listed + '; the validation launcher runs the check: ' + $batChecks)
  } catch { Add-Check '5.33' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = '@@N6@@'
  try {
    $want = @{ @@KEEP@@ }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.33' $n6 ($bad.Count -eq 0) ('' + $want.Count + ' files; changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.33' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n7 = '@@N7@@'
  try {
    $missing = @(@('plan-5.33.json', 'CONVERGENCE-5.33.md', 'WINDOWS-CI-5.32.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.33' $n7 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.33' $n7 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}
"""
ps = lambda x: x.replace("'", "''")
PLAN533 = ''.join("Plan '5.33' '%s' 'gate'\n" % ps(n) for n in N)
rep("# EightMax 5.32 validation on a Windows PC.", "# EightMax 5.33 validation on a Windows PC.")
rep('"Run 5.11 to 5.32 validation.bat"', '"Run 5.11 to 5.33 validation.bat"')
rep("source\\tools\\validate_windows532.ps1 [-Focused])", "source\\tools\\validate_windows533.ps1 [-Focused])")
rep(OLD532_STATUS, "")
rep("# WHAT 5.32 ADDS TO THIS SCRIPT.", HEAD533 + "# WHAT 5.32 ADDED TO THIS SCRIPT.")
rep("""#                       the chart libraries; the sets and kits of 5.29 to 5.31 unchanged; the 5.32 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 48 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.32 added.""", """#                       the chart libraries; the sets and kits of 5.29 to 5.31 unchanged; the 5.32 plan and reports
#  49  5.33             the chart library of pf-5.31-fs-v1; the other libraries unchanged; the round-2 kit, its lock and
#                       the busy check; the 5.32 kits unchanged; the 5.33 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 49 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.33 added.""")
rep("$Release = '5.32'", "$Release = '5.33'")
rep("tool = 'validate_windows532.ps1'", "tool = 'validate_windows533.ps1'")
rep("'5.30', '5.31', '5.32')\n", "'5.30', '5.31', '5.32', '5.33')\n")
rep("focused Windows validation (5.32: the flop set", "focused Windows validation (5.33: the chart of pf-5.31-fs-v1, round 2, its lock and the busy check; 5.32: the flop set")
rep("Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'", PLAN533 + "Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'")
# the three earlier checks that the page carries no chart of 5.31 / 5.32 and no other library (see the head of this file)
ALLOW = "$want.ContainsKey($_.Name) -or ($_.Name -eq 'lib_deeplib531.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq '" + LIB_SHA + "')"
rep("Where-Object { -not $want.ContainsKey($_.Name) } | ForEach-Object { $_.Name })\n    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))",
    "Where-Object { -not (" + ALLOW + ") } | ForEach-Object { $_.Name })   # 5.33: its library of pf-5.31-fs-v1 is allowed\n    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))", 3)
rep("-not $page.Contains('EM.DEEP_LIB531') -and -not $page.Contains('flopset-5.31-v1') -and -not $page.Contains('pf-5.31-fs-v1')", "-not $page.Contains('flopset-5.31-v1')")
rep("-not $page.Contains('flopset-5.32-v1') -and -not $page.Contains('pf-5.32-3r-v1') -and -not $page.Contains('pf-5.31-fs-v1')", "-not $page.Contains('pf-5.32-3r-v1')")
rep("keep their bytes and the page carries no library 5.31", "keep their bytes and no chart comes from 5.31 (the library EM.DEEP_LIB531 is of 5.33: section 5.33)", 3)
sec = SECTION533.replace('@@LIB_SHA@@', LIB_SHA).replace('@@R2SET@@', R2SET).replace('@@KEEP@@', KEEP_PS)
for i, n in enumerate(N): sec = sec.replace('@@N%d@@' % (i + 1), ps(n))
rep("\nRun-Section 'configuration' {", sec + "\nRun-Section 'configuration' {")
assert '@@' not in s
assert all(ord(c) < 128 for c in s)
(tools / 'validate_windows533.ps1').write_bytes(s.encode('ascii'))
b = (root / 'Run 5.11 to 5.32 validation.bat').read_bytes().decode('latin1'); assert '\r\n' in b
b = b.replace('5.32', '5.33').replace('validate_windows532.ps1', 'validate_windows533.ps1')
for x, y in [('^(5.11 to 5.31, and the flop set by texture and high card, the two PC kits and their lock of 5.33, the GPU sections included^)', '^(5.11 to 5.32, and the chart of pf-5.31-fs-v1, the round-2 kit, its lock and the busy check of 5.33, the GPU sections included^)'),
             ('set "EM_TL_EMLIMIT=" & set "EM_TL_EMERROR="\r\n',
              'rem 5.33 (plan-5.33.json validationLauncher): this validation does not run while a long PC launcher runs (Stage A or the\r\n'
              'rem three-way test of 5.32, round 2 of 5.33), in this folder or any other: source\\tools\\pcbusy533.ps1 finds it and says why.\r\n'
              'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\pcbusy533.ps1" -Check -Who "The validation of 5.11 to 5.33"\r\n'
              'if errorlevel 3 goto :em_busy\r\n'
              'set "EM_TL_EMLIMIT=" & set "EM_TL_EMERROR="\r\n'),
             ('\r\n:em_tl_bad\r\n', '\r\n:em_busy\r\necho Nothing was run. Start this validation again when that launcher has finished.\r\nif not defined EIGHTMAX_NO_PAUSE pause\r\nexit /b 3\r\n:em_tl_bad\r\n')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
assert b.count('plan-5.28.json item 5') == 2
(root / 'Run 5.11 to 5.33 validation.bat').write_bytes(b.encode('latin1'))
print('wrote validate_windows533.ps1 and Run 5.11 to 5.33 validation.bat; library SHA-256 ' + LIB_SHA)
