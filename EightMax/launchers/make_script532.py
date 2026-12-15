#!/usr/bin/env python3
"""EightMax 5.32: writes source/tools/validate_windows532.ps1 from validate_windows531.ps1 and the validation launcher of
5.32, "Run 5.11 to 5.32 validation.bat", from "Run 5.11 to 5.31 validation.bat" (release-5.32/plan-5.32.json).
5.32 keeps every section of validate_windows531.ps1 (47 sections, so every check of 5.11 to 5.31) and adds one:
  "5.32"  the flop set flopset-5.32-v1 (texture by high-card group) is shipped as measured; the Stage A kit carries the
          set decision D532 kept and the 7 pots; the three-way test kit carries its 8 pots, 32 flops and the fit of
          pf-5.32-3r-v1; the two PC launchers of 5.32 refuse to run at the same time (the lock, tried with two
          PowerShell processes); no chart comes from 5.32 (the chart libraries keep their bytes); flopset-5.30-v1,
          flopset-5.31-v1, their tools and the 5.29 kit are shipped unchanged; the release folder carries the 5.32 plan
          and reports.
The launcher keeps the thread limit of 5.28 (it starts itself again inside it).

usage: python3 make_script532.py <tree>
"""
import sys, pathlib, hashlib, json
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
s = (tools / 'validate_windows531.ps1').read_bytes().decode('ascii')
def rep(x, y):
    global s
    assert s.count(x) == 1, (x[:80], s.count(x)); s = s.replace(x, y)
H = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
FLOPSET_SHA = H(tools / 'kit532' / 'flopset.json')
STAGEA_SET = json.loads((tools / 'kit532a' / 'flopset.json').read_text())['method']
assert STAGEA_SET in ('flopset-5.32-v1', 'flopset-5.31-v1')
KEEP = {'source\\tools\\kit530\\flopset.json': '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe',
        'source\\tools\\pf530.js': '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4',
        'source\\tools\\kit531\\flopset.json': '56ff94ec95af8c93a2e12d6cc2721c5f181771bdb628195a1d0aab189bd93c24',
        'source\\tools\\pf531.js': '63dcccd5bcbfdb83fb03e25710adb2844e5b0b76c48d4e9081f16cadf4176607',
        'source\\tools\\kit529\\flops.json': '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727',
        'source\\tools\\kit529\\run.ps1': '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee',
        'source\\tools\\pc529.js': '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4',
        'source\\tools\\pf529.js': '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b',
        'Run 5.29 three-way check on this PC.bat': '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e'}
for f, h in KEEP.items(): assert H(root / f.replace('\\', '/')) == h, f
KEEP_PS = '; '.join("'%s' = '%s'" % (f, h) for f, h in KEEP.items())
HEAD532 = ('# WHAT 5.32 ADDS TO THIS SCRIPT. Every section of validate_windows531.ps1 is kept. New in 5.32 (FINAL-REPORT-5.32.md):\n'
 '#   * section "5.32":\n'
 '#       flop set    source\\tools\\kit532\\flopset.json is flopset-5.32-v1: two disjoint sets of 64 flop classes, the\n'
 '#                   k-medoids run inside each texture by high-card group stratum, each stratum\'s weights adding up to\n'
 '#                   its raw weight, the textures to 3,796, 1,144, 10,296 and 6,864 of the 22,100 raw flops, none of\n'
 '#                   the 164 reference flops of 5.26; its SHA-256 is the one this release measured with;\n'
 '#       PC kits     the Stage A kit (source\\tools\\kit532a) and the three-way test kit (source\\tools\\kit532t) match\n'
 '#                   their manifests; Stage A runs on ' + STAGEA_SET + ' (decision D532) at the 7 pots;\n'
 '#       lock        the two PC launchers of 5.32 refuse to run at the same time (two PowerShell processes);\n'
 '#       charts      no chart model or library comes from 5.32: the chart libraries keep their bytes;\n'
 '#       unchanged   flopset-5.30-v1, flopset-5.31-v1, pf530.js, pf531.js and the 5.29 kit keep their bytes;\n'
 '#       files       the release folder carries plan-5.32.json, CONVERGENCE-5.32.md and WINDOWS-CI-5.31.md.\n'
 '#\n'
 '# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections "5.30", "5.31" and "5.32" have NOT been executed on a physical Windows PC. Whether they ran on a hosted\n'
 '# Windows runner is recorded in WINDOWS-CI-5.30.md, WINDOWS-CI-5.31.md and WINDOWS-CI-5.32.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.32.json          Windows-validation-5.32.txt\n'
 '#   -Focused      Windows-focused-validation-5.32.json  Windows-focused-validation-5.32.txt\n'
 '#\n')
OLD531_STATUS = ('# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections "5.30" and "5.31" have NOT been executed on a physical Windows PC. Whether they ran on a hosted Windows\n'
 '# runner is recorded in WINDOWS-CI-5.30.md and WINDOWS-CI-5.31.md (for 5.30 the hosted run never started).\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.31.json          Windows-validation-5.31.txt\n'
 '#   -Focused      Windows-focused-validation-5.31.json  Windows-focused-validation-5.31.txt\n'
 '#\n')
N = ['the flop set flopset-5.32-v1 is shipped: two disjoint sets of 64 flops, k-medoids inside texture by high-card group strata, each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops',
     'the Stage A kit matches its manifest and runs on the set decision D532 kept, at the 7 pots of the plan',
     'the three-way test kit matches its manifest: 8 new pots, 32 flops, the fit of pf-5.32-3r-v1',
     'the two PC launchers of 5.32 refuse to run at the same time (the lock, held by one PowerShell process, refuses another)',
     'no chart comes from 5.32: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library or model of 5.32',
     'flopset-5.30-v1, flopset-5.31-v1, tools\\pf530.js, tools\\pf531.js and the 5.29 three-way kit are shipped unchanged',
     'the release folder carries plan-5.32.json, CONVERGENCE-5.32.md and WINDOWS-CI-5.31.md']
SECTION532 = r"""
Run-Section '5.32' {
  # What 5.32 changed (FINAL-REPORT-5.32.md): the flop set flopset-5.32-v1 (texture by high-card group), measured by item 10
  # and item 11 again, decision D532; the Stage A kit for the PC; the role-based three-way correction pf-5.32-3r-v1 (a
  # tool-level value model, fitted on the 5.29 PC results) and its test kit for the PC. No chart model or library.
  $n1 = '@@N1@@'
  try {
    $f = Join-Path $Root 'source\tools\kit532\flopset.json'; $fs = Read-Json $f; $ref = Read-Json (Join-Path $Root 'source\tools\kit526\flops-check.json')
    $refTexts = @(); if ($ref) { $refTexts = @($ref.flops | ForEach-Object { [string]$_ }) }
    $sets = @(); if ($fs) { $sets = @($fs.sets) }
    $wantT = @{ 'paired' = 3796; 'monotone' = 1144; 'two-tone' = 10296; 'rainbow' = 6864 }
    $wantS = @{}; $wantK = @{}; if ($fs) { foreach ($t in @($fs.strata)) { foreach ($g in @($t.groups)) { $wantS[[string]$t.texture + '/' + [string]$g.name] = [double]$g.rawWeight; $wantK[[string]$t.texture + '/' + [string]$g.name] = [int]$g.K } } }
    $sumT = @{}; foreach ($k in $wantS.Keys) { $t = $k.Split('/')[0]; $sumT[$t] = $wantS[$k] + [double]$sumT[$t] }
    $detail = @(); $ok = $fs -and ([string]$fs.method -eq 'flopset-5.32-v1') -and ([int]$fs.K -eq 64) -and ($sets.Count -eq 2) -and ($refTexts.Count -eq 164)
    foreach ($t in $wantT.Keys) { if ([double]$sumT[$t] -ne $wantT[$t]) { $ok = $false } }
    # 5.32 (fixed after the hosted run): a stratum may be merged (plan-5.32.json part1: a group that gets no flop joins its
    # neighbour, e.g. monotone/AK); each flop's stratum is the group of its texture that holds its high-card group, as
    # flopset.json lists it (strata[].groups[].groups, indices into A, K, QJ, T9), and the high-card group is read from its tags.
    $hcOf = @{ 'A-high' = 'A'; 'K-high' = 'K'; 'Q-high' = 'QJ'; 'J-high' = 'QJ'; 'T-high' = 'T9'; '9-high or lower' = 'T9' }
    $hcIdx = @{ 'A' = 0; 'K' = 1; 'QJ' = 2; 'T9' = 3 }
    $stratumOf = @{}; if ($fs) { foreach ($t in @($fs.strata)) { foreach ($g in @($t.groups)) { foreach ($i in @($g.groups)) { $stratumOf[[string]$t.texture + '/' + [string][int]$i] = [string]$t.texture + '/' + [string]$g.name } } } }
    $all = @()
    foreach ($st in $sets) {
      $fl = @($st.flops); $w = 0; $whole = $true; $tagged = $true; $nS = @{}; $wS = @{}
      foreach ($x in $fl) {
        $wx = [double]$x.weight; $w += $wx; if ($wx -ne [math]::Floor($wx) -or $wx -le 0) { $whole = $false }
        $t = 'rainbow'; if ([string]$x.tags.paired -ne 'Unpaired') { $t = 'paired' } elseif ([string]$x.tags.suits -eq 'Monotone') { $t = 'monotone' } elseif ([string]$x.tags.suits -eq 'Two-tone') { $t = 'two-tone' }
        $h = [string]$hcOf[[string]$x.tags.high]
        if (-not $h -or [string]$x.texture -ne $t -or [string]$x.highCardGroup -ne $h -or [string]$x.stratum -ne [string]$stratumOf[$t + '/' + [string]$hcIdx[$h]]) { $tagged = $false }
        $k = [string]$x.stratum; $nS[$k] = 1 + [int]$nS[$k]; $wS[$k] = $wx + [double]$wS[$k]
      }
      $strataOk = ($wantS.Count -ge 12); foreach ($k in $wantS.Keys) { if ([int]$nS[$k] -ne $wantK[$k] -or [double]$wS[$k] -ne $wantS[$k]) { $strataOk = $false } }
      foreach ($k in $nS.Keys) { if (-not $wantS.ContainsKey($k)) { $strataOk = $false } }
      $texts = @($fl | ForEach-Object { [string]$_.text }); $inRef = @($texts | Where-Object { $refTexts -contains $_ }).Count; $all += $texts
      $ok = $ok -and ($fl.Count -eq 64) -and ($w -eq 22100) -and $whole -and $tagged -and $strataOk -and ($inRef -eq 0) -and (@($texts | Sort-Object -Unique).Count -eq 64)
      $detail += ('set ' + $st.set + ': ' + $fl.Count + ' flops, weight ' + $w + ', ' + $nS.Count + ' strata each at its raw weight ' + $strataOk + ', strata as tagged ' + $tagged + ', reference flops in it ' + $inRef)
    }
    $ok = $ok -and (@($all | Sort-Object -Unique).Count -eq 128)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $ok = $ok -and ($hash -eq '@@FLOPSET_SHA@@')
    Check '5.32' $n1 $ok (($detail -join '; ') + '; ' + $wantS.Count + ' strata; distinct ' + @($all | Sort-Object -Unique).Count + '; SHA-256 ' + $hash)
  } catch { Add-Check '5.32' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = '@@N2@@'
  try {
    $kd = Join-Path $Root 'source\tools\kit532a'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $set = Read-Json (Join-Path $kd 'flopset.json'); $pots = Read-Json (Join-Path $kd 'pots.json')
    $np = 0; if ($pots) { $np = @($pots.pots).Count }
    $ok = $man -and ($names.Count -ge 3) -and ($bad.Count -eq 0) -and $set -and ([string]$set.method -eq '@@STAGEA_SET@@') -and ($np -eq 7) -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.32 Stage A on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc532a.js'))
    Check '5.32' $n2 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; set ' + [string]$set.method + '; pots ' + $np)
  } catch { Add-Check '5.32' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = '@@N3@@'
  try {
    $kd = Join-Path $Root 'source\tools\kit532t'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $pots = Read-Json (Join-Path $kd 'pots.json'); $fl = Read-Json (Join-Path $kd 'flops.json'); $fit = Read-Json (Join-Path $kd 'fit.json')
    $np = 0; if ($pots) { $np = @($pots.pots).Count }; $nf = 0; if ($fl) { $nf = @($fl.flops).Count }
    $ok = $man -and ($names.Count -eq 3) -and ($bad.Count -eq 0) -and ($np -eq 8) -and ($nf -eq 32) -and $fit -and ([string]$fit.model -eq 'pf-5.32-3r-v1') -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.32 three-way test on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc532t.js'))
    Check '5.32' $n3 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; pots ' + $np + '; flops ' + $nf + '; model ' + [string]$fit.model)
  } catch { Add-Check '5.32' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = '@@N4@@'
  try {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.32-lock-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    $lib = Join-Path $Root 'source\tools\pclock532.ps1'; $exe = (Get-Process -Id $PID).Path
    $cmd = ". '" + $lib.Replace("'", "''") + "'; `$l = Enter-EightMax532Lock '" + $dir.Replace("'", "''") + "' 'second'; `$l.Close(); exit 0"
    . $lib; $held = Enter-EightMax532Lock $dir 'first'
    $p1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    $held.Close()
    $p2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    $both = @((Get-Content -LiteralPath (Join-Path $Root 'source\tools\kit532a\run.ps1') -Raw), (Get-Content -LiteralPath (Join-Path $Root 'source\tools\kit532t\run.ps1') -Raw) | Where-Object { $_.Contains('Enter-EightMax532Lock') }).Count
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    Check '5.32' $n4 (($p1.ExitCode -eq 3) -and ($p2.ExitCode -eq 0) -and ($both -eq 2)) ('while held: exit ' + $p1.ExitCode + ' (3 = refused); after release: exit ' + $p2.ExitCode + '; launchers taking the lock: ' + $both + ' of 2')
  } catch { Add-Check '5.32' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = '@@N5@@'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not $want.ContainsKey($_.Name) } | ForEach-Object { $_.Name })
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = ($bad.Count -eq 0) -and ($extra.Count -eq 0) -and $page.Contains('EM.DEEP_LIB = ') -and -not $page.Contains('EM.DEEP_LIB532') -and -not $page.Contains('flopset-5.32-v1') -and -not $page.Contains('pf-5.32-3r-v1') -and -not $page.Contains('pf-5.31-fs-v1')
    Check '5.32' $n5 $ok ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', ') + '; EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.32' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = '@@N6@@'
  try {
    $want = @{ @@KEEP@@ }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.32' $n6 ($bad.Count -eq 0) ('changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.32' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n7 = '@@N7@@'
  try {
    $missing = @(@('plan-5.32.json', 'CONVERGENCE-5.32.md', 'WINDOWS-CI-5.31.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.32' $n7 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.32' $n7 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}
"""
ps = lambda x: x.replace("'", "''")
PLAN532 = ''.join("Plan '5.32' '%s' 'gate'\n" % ps(n) for n in N)
rep("# EightMax 5.31 validation on a Windows PC.", "# EightMax 5.32 validation on a Windows PC.")
rep('"Run 5.11 to 5.31 validation.bat"', '"Run 5.11 to 5.32 validation.bat"')
rep("source\\tools\\validate_windows531.ps1 [-Focused])", "source\\tools\\validate_windows532.ps1 [-Focused])")
rep(OLD531_STATUS, "")
rep("# WHAT 5.31 ADDS TO THIS SCRIPT.", HEAD532 + "# WHAT 5.31 ADDED TO THIS SCRIPT.")
rep("""#  47  5.31             the stratified flop set; the chart libraries; flopset-5.30-v1, pf530.js and the 5.29 kit
#                       unchanged; the 5.31 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 47 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.31 added.""", """#  47  5.31             the stratified flop set; the chart libraries; flopset-5.30-v1, pf530.js and the 5.29 kit
#                       unchanged; the 5.31 plan and reports
#  48  5.32             the flop set by texture and high card; the two PC kits; the lock between the two PC launchers;
#                       the chart libraries; the sets and kits of 5.29 to 5.31 unchanged; the 5.32 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 48 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.32 added.""")
rep("$Release = '5.31'", "$Release = '5.32'")
rep("tool = 'validate_windows531.ps1'", "tool = 'validate_windows532.ps1'")
rep("'5.29', '5.30', '5.31')\n", "'5.29', '5.30', '5.31', '5.32')\n")
rep("focused Windows validation (5.31: the stratified flop set;", "focused Windows validation (5.32: the flop set by texture and high card, the two PC kits and their lock; 5.31: the stratified flop set;")
rep("Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'", PLAN532 + "Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'")
sec = SECTION532.replace('@@FLOPSET_SHA@@', FLOPSET_SHA).replace('@@STAGEA_SET@@', STAGEA_SET).replace('@@KEEP@@', KEEP_PS)
for i, n in enumerate(N): sec = sec.replace('@@N%d@@' % (i + 1), ps(n))
rep("\nRun-Section 'configuration' {", sec + "\nRun-Section 'configuration' {")
assert '@@' not in s
assert all(ord(c) < 128 for c in s)
(tools / 'validate_windows532.ps1').write_bytes(s.encode('ascii'))
b = (root / 'Run 5.11 to 5.31 validation.bat').read_bytes().decode('latin1'); assert '\r\n' in b
b = b.replace('5.31', '5.32').replace('validate_windows531.ps1', 'validate_windows532.ps1')
for x, y in [('^(5.11 to 5.30 and the stratified flop set of 5.32, the GPU sections included^)', '^(5.11 to 5.31, and the flop set by texture and high card, the two PC kits and their lock of 5.32, the GPU sections included^)')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
assert b.count('plan-5.28.json item 5') == 2
(root / 'Run 5.11 to 5.32 validation.bat').write_bytes(b.encode('latin1'))
print('wrote validate_windows532.ps1 and Run 5.11 to 5.32 validation.bat')
