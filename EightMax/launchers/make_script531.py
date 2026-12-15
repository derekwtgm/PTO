#!/usr/bin/env python3
"""EightMax 5.31: writes source/tools/validate_windows531.ps1 from validate_windows530.ps1 and the ONE launcher of 5.31,
"Run 5.11 to 5.31 validation.bat", from "Run 5.11 to 5.30 validation.bat" (release-5.31/plan-5.31.json).
5.31 keeps every section of validate_windows530.ps1 (46 sections, so every check of 5.11 to 5.30) and adds one:
  "5.31"  the stratified fixed flop set flopset-5.31-v1 is shipped as measured (two disjoint sets of 64 flops, 11, 3, 30
          and 20 flops of the paired, monotone, two-tone and rainbow strata, each stratum's weight exactly its raw weight,
          adding up to 22,100, none of the 164 reference flops of 5.26, its SHA-256); no chart comes from it (the chart
          libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes, no library 5.31 in the page); flopset-5.30-v1,
          tools/pf530.js and the 5.29 three-way kit are shipped unchanged; the release folder carries the 5.31 plan and
          reports.
The launcher keeps the thread limit of 5.28 (it starts itself again inside it).

usage: python3 make_script531.py <tree>
"""
import sys, pathlib, hashlib
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
s = (tools / 'validate_windows530.ps1').read_bytes().decode('ascii')
def rep(x, y):
    global s
    assert s.count(x) == 1, (x[:80], s.count(x)); s = s.replace(x, y)
FLOPSET_SHA = hashlib.sha256((tools / 'kit531' / 'flopset.json').read_bytes()).hexdigest()
FLOPSET530_SHA = '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe'
PF530_SHA = '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4'
assert hashlib.sha256((tools / 'kit530' / 'flopset.json').read_bytes()).hexdigest() == FLOPSET530_SHA
assert hashlib.sha256((tools / 'pf530.js').read_bytes()).hexdigest() == PF530_SHA
HEAD531 = '# WHAT 5.31 ADDS TO THIS SCRIPT. Every section of validate_windows530.ps1 is kept. New in 5.31 (FINAL-REPORT-5.31.md):\n#   * section "5.31":\n#       flop set    source\\tools\\kit531\\flopset.json is the stratified fixed flop set flopset-5.31-v1: two sets of 64\n#                   flop classes, 11 paired, 3 monotone, 30 two-tone and 20 rainbow, each stratum\'s weights adding up\n#                   to its raw weight (3,796, 1,144, 10,296 and 6,864 of the 22,100 raw flops), each flop\'s stratum\n#                   that of its texture tags, the two sets disjoint and disjoint from the 164 reference flops of 5.26;\n#                   its SHA-256 is the one this release measured with;\n#       charts      no chart model, library or correction table comes from it: the chart libraries of 5.18, 5.19,\n#                   5.20 and 5.28 keep their bytes and the page carries no library 5.31;\n#       unchanged   flopset-5.30-v1 (source\\tools\\kit530\\flopset.json), source\\tools\\pf530.js and the 5.29 three-way\n#                   kit keep their bytes;\n#       files       the release folder carries plan-5.31.json, CONVERGENCE-5.31.md and WINDOWS-CI-5.30.md.\n#\n# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n# The sections "5.30" and "5.31" have NOT been executed on a physical Windows PC. Whether they ran on a hosted Windows\n# runner is recorded in WINDOWS-CI-5.30.md and WINDOWS-CI-5.31.md (for 5.30 the hosted run never started).\n#\n# Reports (in the release folder, or in -OutDir):\n#   full run      Windows-validation-5.31.json          Windows-validation-5.31.txt\n#   -Focused      Windows-focused-validation-5.31.json  Windows-focused-validation-5.31.txt\n#\n'
SECTION531 = r"""
Run-Section '5.31' {
  # What 5.31 changed (FINAL-REPORT-5.31.md): the stratified fixed flop set flopset-5.31-v1 (Stage 0 of
  # EXTENSION-PROPOSAL-5.30.md), measured by item 10 and item 11 of 5.30 again. Values only: no chart model, chart library
  # or correction table comes from it.
  $n1 = 'the stratified flop set flopset-5.31-v1 is shipped: two disjoint sets of 64 flops (11 paired, 3 monotone, 30 two-tone, 20 rainbow), each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops'
  try {
    $f = Join-Path $Root 'source\tools\kit531\flopset.json'; $fs = Read-Json $f; $ref = Read-Json (Join-Path $Root 'source\tools\kit526\flops-check.json')
    $refTexts = @(); if ($ref) { $refTexts = @($ref.flops | ForEach-Object { [string]$_ }) }
    $sets = @(); if ($fs) { $sets = @($fs.sets) }
    $wantK = @{ 'paired' = 11; 'monotone' = 3; 'two-tone' = 30; 'rainbow' = 20 }; $wantW = @{ 'paired' = 3796; 'monotone' = 1144; 'two-tone' = 10296; 'rainbow' = 6864 }
    $detail = @(); $ok = $fs -and ([string]$fs.method -eq 'flopset-5.31-v1') -and ([int]$fs.K -eq 64) -and ($sets.Count -eq 2) -and ($refTexts.Count -eq 164)
    $all = @()
    foreach ($st in $sets) {
      $fl = @($st.flops); $w = 0; $whole = $true; $tagged = $true; $nS = @{}; $wS = @{}
      foreach ($x in $fl) {
        $wx = [double]$x.weight; $w += $wx; if ($wx -ne [math]::Floor($wx) -or $wx -le 0) { $whole = $false }
        $t = 'rainbow'; if ([string]$x.tags.paired -ne 'Unpaired') { $t = 'paired' } elseif ([string]$x.tags.suits -eq 'Monotone') { $t = 'monotone' } elseif ([string]$x.tags.suits -eq 'Two-tone') { $t = 'two-tone' }
        if ([string]$x.stratum -ne $t) { $tagged = $false }
        $nS[$t] = 1 + [int]$nS[$t]; $wS[$t] = $wx + [double]$wS[$t]
      }
      $strataOk = $true; foreach ($k in $wantK.Keys) { if ([int]$nS[$k] -ne $wantK[$k] -or [double]$wS[$k] -ne $wantW[$k]) { $strataOk = $false } }
      $texts = @($fl | ForEach-Object { [string]$_.text }); $inRef = @($texts | Where-Object { $refTexts -contains $_ }).Count; $all += $texts
      $ok = $ok -and ($fl.Count -eq 64) -and ($w -eq 22100) -and $whole -and $tagged -and $strataOk -and ($inRef -eq 0) -and (@($texts | Sort-Object -Unique).Count -eq 64)
      $detail += ('set ' + $st.set + ': ' + $fl.Count + ' flops, weight ' + $w + ', paired ' + [int]$nS['paired'] + ' (' + [double]$wS['paired'] + '), monotone ' + [int]$nS['monotone'] + ' (' + [double]$wS['monotone'] + '), two-tone ' + [int]$nS['two-tone'] + ' (' + [double]$wS['two-tone'] + '), rainbow ' + [int]$nS['rainbow'] + ' (' + [double]$wS['rainbow'] + '), strata as tagged ' + $tagged + ', reference flops in it ' + $inRef)
    }
    $ok = $ok -and (@($all | Sort-Object -Unique).Count -eq 128)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $ok = $ok -and ($hash -eq '@@FLOPSET_SHA@@')
    Check '5.31' $n1 $ok (($detail -join '; ') + '; distinct ' + @($all | Sort-Object -Unique).Count + '; SHA-256 ' + $hash)
  } catch { Add-Check '5.31' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'no chart comes from the flop set: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library 5.31'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not $want.ContainsKey($_.Name) } | ForEach-Object { $_.Name })
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = ($bad.Count -eq 0) -and ($extra.Count -eq 0) -and $page.Contains('EM.DEEP_LIB = ') -and $page.Contains('EM.DEEP_LIB6 = ') -and -not $page.Contains('EM.DEEP_LIB531') -and -not $page.Contains('flopset-5.31-v1') -and -not $page.Contains('pf-5.31-fs-v1')
    Check '5.31' $n2 $ok ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', ') + '; EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.31' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'flopset-5.30-v1, tools\pf530.js and the 5.29 three-way kit are shipped unchanged'
  try {
    $want = @{ 'source\tools\kit530\flopset.json' = '@@FLOPSET530_SHA@@'; 'source\tools\pf530.js' = '@@PF530_SHA@@'; 'source\tools\kit529\flops.json' = '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727'; 'source\tools\kit529\run.ps1' = '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee'; 'source\tools\pc529.js' = '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4'; 'source\tools\pf529.js' = '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b'; 'Run 5.29 three-way check on this PC.bat' = '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.31' $n3 ($bad.Count -eq 0) ('changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.31' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the release folder carries plan-5.31.json, CONVERGENCE-5.31.md and WINDOWS-CI-5.30.md'
  try {
    $missing = @(@('plan-5.31.json', 'CONVERGENCE-5.31.md', 'WINDOWS-CI-5.30.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.31' $n4 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.31' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}
"""
PLAN531 = "Plan '5.31' 'the stratified flop set flopset-5.31-v1 is shipped: two disjoint sets of 64 flops (11 paired, 3 monotone, 30 two-tone, 20 rainbow), each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops' 'gate'\nPlan '5.31' 'no chart comes from the flop set: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library 5.31' 'gate'\nPlan '5.31' 'flopset-5.30-v1, tools\\pf530.js and the 5.29 three-way kit are shipped unchanged' 'gate'\nPlan '5.31' 'the release folder carries plan-5.31.json, CONVERGENCE-5.31.md and WINDOWS-CI-5.30.md' 'gate'\n"
OLD530_STATUS = '# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1. The section "5.30" ran on a hosted\n# Windows runner only (WINDOWS-CI-5.30.md); it has NOT been executed on a physical Windows PC.\n#\n# Reports (in the release folder, or in -OutDir):\n#   full run      Windows-validation-5.30.json          Windows-validation-5.30.txt\n#   -Focused      Windows-focused-validation-5.30.json  Windows-focused-validation-5.30.txt\n#\n'
rep("# EightMax 5.30 validation on a Windows PC.", "# EightMax 5.31 validation on a Windows PC.")
rep('"Run 5.11 to 5.30 validation.bat"', '"Run 5.11 to 5.31 validation.bat"')
rep("source\\tools\\validate_windows530.ps1 [-Focused])", "source\\tools\\validate_windows531.ps1 [-Focused])")
# corrected in 5.31: the 5.30 paragraph said the section had run on a hosted runner; that run never started
rep(OLD530_STATUS, "# (5.30: the hosted Windows run never started, WINDOWS-CI-5.30.md, and 5.30 has not been run on the user's PC.)\n#\n")
rep("# WHAT 5.30 ADDS TO THIS SCRIPT.", HEAD531 + "# WHAT 5.30 ADDED TO THIS SCRIPT.")
rep("""#  46  5.30             the fixed flop set of item 10; the chart libraries; the 5.29 kit unchanged; the 5.30 plan and
#                       reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 46 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.30 added.""", """#  46  5.30             the fixed flop set of item 10; the chart libraries; the 5.29 kit unchanged; the 5.30 plan and
#                       reports
#  47  5.31             the stratified flop set; the chart libraries; flopset-5.30-v1, pf530.js and the 5.29 kit
#                       unchanged; the 5.31 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 47 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.31 added.""")
rep("$Release = '5.30'", "$Release = '5.31'")
rep("tool = 'validate_windows530.ps1'", "tool = 'validate_windows531.ps1'")
rep("'5.28', '5.29', '5.30')\n", "'5.28', '5.29', '5.30', '5.31')\n")
rep("focused Windows validation (5.30: the fixed flop set;", "focused Windows validation (5.31: the stratified flop set; 5.30: the fixed flop set;")
rep("Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'", PLAN531 + "Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'")
sec = SECTION531.replace('@@FLOPSET_SHA@@', FLOPSET_SHA).replace('@@FLOPSET530_SHA@@', FLOPSET530_SHA).replace('@@PF530_SHA@@', PF530_SHA)
rep("\nRun-Section 'configuration' {", sec + "\nRun-Section 'configuration' {")
assert '@@' not in s
assert all(ord(c) < 128 for c in s)
(tools / 'validate_windows531.ps1').write_bytes(s.encode('ascii'))
# the launcher: the 5.30 one with the 5.31 names; the thread limit stays the rule of plan-5.28.json item 5
b = (root / 'Run 5.11 to 5.30 validation.bat').read_bytes().decode('latin1'); assert '\r\n' in b
b = b.replace('5.30', '5.31').replace('validate_windows530.ps1', 'validate_windows531.ps1')
for x, y in [('^(5.11 to 5.29 and the fixed flop set of 5.31, the GPU sections included^)', '^(5.11 to 5.30 and the stratified flop set of 5.31, the GPU sections included^)')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
assert b.count('plan-5.28.json item 5') == 2
(root / 'Run 5.11 to 5.31 validation.bat').write_bytes(b.encode('latin1'))
print('wrote validate_windows531.ps1 and Run 5.11 to 5.31 validation.bat')
