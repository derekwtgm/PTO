#!/usr/bin/env python3
"""EightMax 5.35: writes source/tools/validate_windows535.ps1 from validate_windows534.ps1 and the validation launcher of
5.35, "Run 5.11 to 5.35 validation.bat", from "Run 5.11 to 5.34 validation.bat" (release-5.35/plan-5.35.json).
5.35 keeps every section of validate_windows534.ps1 (50 sections, so every check of 5.11 to 5.34) and adds one:
  "5.35"  the library of pf-5.31-fs-v1-r2 (source/web/lib_deeplib535.js) is the one this release measured: its SHA-256,
          six-max 25 bb only, 8 pots (7 from flop solves), round 2, shown first as decided (validation/5.35/chart/
          decision.json); its chart is chart-R2.json of validation/5.35/chart (the SHA-256 of the chart and its state, the
          iterations and the packed exploitability; the two solves were the same); the page offers the three charts for
          six-max 25 bb and its browser check passed at release; every other library keeps its bytes, lib_deeplib531.js
          included, and the chart-check kit of 5.34 and the round-2 kit of 5.33 with their launchers keep their bytes; the
          validation launcher runs the busy check of 5.34 first; the release folder carries the 5.35 plan and reports.
The sections "5.30" to "5.33" accept the new library (lib_deeplib535.js with its SHA-256) where they list the libraries.
The launcher keeps the thread limit of 5.28 and refuses to start while a long PC launcher runs (exit 3), with
tools/pcbusy534.ps1, unchanged.

usage: python3 make_script535.py <tree>
"""
import sys, pathlib, hashlib, json, re
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
s = (tools / 'validate_windows534.ps1').read_bytes().decode('ascii')
def rep(x, y, n=1):
    global s
    assert s.count(x) == n, (x[:80], s.count(x)); s = s.replace(x, y)
H = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
CH = root / 'validation' / '5.35' / 'chart'
LIB = root / 'source' / 'web' / 'lib_deeplib535.js'; SHA535 = H(LIB); T = LIB.read_text()
DEC = json.loads((CH / 'decision.json').read_text()); assert DEC['chart'] == 'R2' and isinstance(DEC['shownFirst'], bool)
SAME = json.loads((CH / 'same.json').read_text()); assert SAME['same'] is True
C = json.loads((CH / 'chart-R2.json').read_text()); SHAJ = H(CH / 'chart-R2.json'); SHAS = SAME['stateSha256']   # chart-R2.state is delivered beside the archive (the 100 MiB limit)
assert re.fullmatch(r'[0-9a-f]{64}', SHAS) and (not (CH / 'chart-R2.state').exists() or H(CH / 'chart-R2.state') == SHAS)
META = json.loads(T[T.index('EM.DEEP_LIB535 = ') + 17:T.rindex(';\n})(globalThis.EM')])['charts']['25']['meta']
IT_EX = '"it":%d,"ex":%s' % (C['iterations'], json.dumps(META['ex'])); assert IT_EX in T and META['ex'] == round(C['exploitabilityPacked'], 5) and META['first'] == DEC['shownFirst']
UI = json.loads((root / 'validation' / '5.35' / 'ui535.json').read_text()); assert UI['failed'] == 0
KEEP = json.loads((root / 'validation' / '5.35' / 'keep-5.34.json').read_text())
for f, h in KEEP.items(): assert H(root / f) == h, f
KEEP_PS = '; '.join("'%s' = '%s'" % (f.replace('/', '\\'), h) for f, h in KEEP.items())
LIBS = {f.split('/')[-1]: h for f, h in KEEP.items() if f.startswith('source/web/lib_deeplib')}
assert 'lib_deeplib531.js' in LIBS and len(LIBS) == 6
FIRST = 'shown first' if DEC['shownFirst'] else 'not shown first'
HEAD535 = ('# WHAT 5.35 ADDS TO THIS SCRIPT. Every section of validate_windows534.ps1 is kept; the sections "5.30" to "5.33" accept\n'
 '# the round-2 library where they list the chart libraries. New in 5.35 (FINAL-REPORT-5.35.md):\n'
 '#   * section "5.35":\n'
 '#       library     source\\web\\lib_deeplib535.js (EM.DEEP_LIB535, model pf-5.31-fs-v1-r2, six-max 25 bb only, 8 pots, 7 of\n'
 '#                   them with values from flop solves, round 2) is the one this release measured, ' + FIRST + ' as decided\n'
 '#                   in validation\\5.35\\chart\\decision.json;\n'
 '#       chart       its chart is chart-R2.json of validation\\5.35\\chart (SHA-256 of the chart; of its state when present,\n'
 '#                   which is delivered beside the archive; iterations, packed exploitability); the two solves of R2 were the same;\n'
 '#       page        EightMax-Offline.html carries the round-1 and the round-2 library and the third chart choice; the\n'
 '#                   browser check of the release (validation\\5.35\\ui535.json) passed;\n'
 '#       unchanged   every other chart library (lib_deeplib531.js included), the chart-check kit of 5.34 and the round-2\n'
 '#                   kit of 5.33 with their launchers keep their bytes;\n'
 '#       launcher    "Run 5.11 to 5.35 validation.bat" runs the busy check of 5.34 before anything else;\n'
 '#       files       the release folder carries plan-5.35.json, CONVERGENCE-5.35.md and WINDOWS-CI-5.34.md.\n'
 '#\n'
 '# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections up to "5.34" are validate_windows534.ps1, which passed on the user\'s PC for 5.34 (558 checks, 0 failed).\n'
 '# The section "5.35" has NOT been executed on a physical Windows PC. Whether it ran on a hosted Windows runner is\n'
 '# recorded in WINDOWS-CI-5.35.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.35.json          Windows-validation-5.35.txt\n'
 '#   -Focused      Windows-focused-validation-5.35.json  Windows-focused-validation-5.35.txt\n'
 '#\n')
OLD534_STATUS = ('# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user\'s PC for 5.29.\n'
 '# The sections up to "5.33" are validate_windows533.ps1, which passed on the user\'s PC for 5.33 (552 checks, 0 failed).\n'
 '# The section "5.34" has NOT been executed on a physical Windows PC. Whether it ran on a hosted Windows runner is\n'
 '# recorded in WINDOWS-CI-5.34.md.\n'
 '#\n'
 '# Reports (in the release folder, or in -OutDir):\n'
 '#   full run      Windows-validation-5.34.json          Windows-validation-5.34.txt\n'
 '#   -Focused      Windows-focused-validation-5.34.json  Windows-focused-validation-5.34.txt\n'
 '#\n')
N = ['the library of pf-5.31-fs-v1-r2 is the one this release measured: six-max 25 bb only, 8 pots (7 from flop solves), round 2, ' + FIRST + ' as decided',
     'the chart of the library is chart-R2.json of validation\\5.35\\chart (chart as recorded, its state by the recorded SHA-256 when present: it is delivered beside the archive; iterations, packed exploitability); the two solves of R2 were the same',
     'the page offers the three charts for six-max 25 bb (5.18, round 1, round 2), and the browser check of the release passed',
     'every other chart library keeps its bytes (lib_deeplib531.js included), and the chart-check kit of 5.34 and the round-2 kit of 5.33 with their launchers',
     'the validation launcher runs the busy check of 5.34 before anything else',
     'the release folder carries plan-5.35.json, CONVERGENCE-5.35.md and WINDOWS-CI-5.34.md, and the R2 records in validation\\5.35\\chart']
SECTION535 = r"""
Run-Section '5.35' {
  # What 5.35 changed (FINAL-REPORT-5.35.md): rule F4 of plan-5.33.json decided. The round-2 chart R2 of pf-5.31-fs-v1, solved
  # with the round-2 values from the user's PC, in its own library (model pf-5.31-fs-v1-r2) and as a third chart on the page.
  $n1 = '@@N1@@'
  try {
    $f = Join-Path $Root 'source\web\lib_deeplib535.js'; $t = [System.IO.File]::ReadAllText($f)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $dec = Read-Json (Join-Path $Root 'validation\5.35\chart\decision.json')
    $np = ([regex]::Matches($t, '"shareOfDeals":')).Count; $nfs = ([regex]::Matches($t, '"values":"flop solves"')).Count
    $first = '"first":@@FIRST@@'
    $ok = ($hash -eq '@@SHA535@@') -and $t.Contains('EM.DEEP_LIB535') -and $t.Contains('"model":"pf-5.31-fs-v1-r2"') -and $t.Contains('"engineModel":"pf-5.19-v1"') -and $t.Contains('"depths":[25]') -and $t.Contains('"chart":"R2","round":2') -and ($np -eq 8) -and ($nfs -eq 7) -and $t.Contains($first) -and $dec -and ([string]$dec.chart -eq 'R2') -and ([string]$dec.shownFirst -eq '@@FIRSTPS@@')
    Check '5.35' $n1 $ok ('SHA-256 ' + $hash + '; pots ' + $np + ' (from flop solves ' + $nfs + '); shown first: ' + [string]$dec.shownFirst + ' (' + [string]$dec.why + ')')
  } catch { Add-Check '5.35' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = '@@N2@@'
  try {
    $cd = Join-Path $Root 'validation\5.35\chart'; $t = [System.IO.File]::ReadAllText((Join-Path $Root 'source\web\lib_deeplib535.js'))
    $hj = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $cd 'chart-R2.json')).Hash.ToLower(); $sp = Join-Path $cd 'chart-R2.state'; $hs = if (Test-Path -LiteralPath $sp) { (Get-FileHash -Algorithm SHA256 -LiteralPath $sp).Hash.ToLower() } else { 'delivered beside the archive' }
    $same = Read-Json (Join-Path $cd 'same.json'); $rules = Read-Json (Join-Path $cd 'rules.json')
    $ok = ($hj -eq '@@SHAJ@@') -and (($hs -eq '@@SHAS@@') -or ($hs -eq 'delivered beside the archive')) -and $t.Contains('@@ITEX@@') -and $same -and ($same.same -eq $true) -and ([string]$same.stateSha256 -eq '@@SHAS@@') -and $rules -and ($null -ne $rules.F4.d_R2_R1)
    Check '5.35' $n2 $ok ('chart-R2.json ' + $hj + '; chart-R2.state ' + $hs + '; the two solves the same: ' + [string]$same.same + '; d(R2, R1) ' + [string]$rules.F4.d_R2_R1 + ' against d(C1, C2) ' + [string]$rules.F2.d.C1_C2)
  } catch { Add-Check '5.35' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = '@@N3@@'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html')); $ui = Read-Json (Join-Path $Root 'validation\5.35\ui535.json')
    $need = @('EM.DEEP_LIB535', 'EM.DEEP_LIB531', 'pf-5.31-fs-v1-r2', 'data-dp-src6="535"', '5.35 flop solves, round 2', 'dp-535-note', 'dp-531-round')
    $miss = @($need | Where-Object { -not $page.Contains($_) })
    $ok = ($miss.Count -eq 0) -and $ui -and ([int]$ui.failed -eq 0) -and ([int]$ui.passed -ge 15)
    Check '5.35' $n3 $ok ('missing from the page: ' + ($miss -join ', ') + '; browser check at release: ' + [string]$ui.passed + ' passed, ' + [string]$ui.failed + ' failed')
  } catch { Add-Check '5.35' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = '@@N4@@'
  try {
    $want = @{ @@KEEP@@ }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    $libs = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | ForEach-Object { $_.Name })
    $wantLibs = @(@@LIBLIST@@); $d = @(Compare-Object -ReferenceObject $wantLibs -DifferenceObject $libs)
    $ok = ($bad.Count -eq 0) -and ($d.Count -eq 0) -and ($libs.Count -eq 7)
    Check '5.35' $n4 $ok ('' + $want.Count + ' files; changed or missing: ' + ($bad -join ', ') + '; chart libraries: ' + ($libs -join ', '))
  } catch { Add-Check '5.35' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = '@@N5@@'
  try {
    $bat = [System.IO.File]::ReadAllText((Join-Path $Root 'Run 5.11 to 5.35 validation.bat'))
    $i = $bat.IndexOf('pcbusy534.ps1" -Check'); $j = $bat.IndexOf('mwcli.exe'); $k = $bat.IndexOf('validate_windows535.ps1')
    $ok = ($i -gt 0) -and ($j -gt $i) -and ($k -gt $i) -and $bat.Contains('-Who "The validation of 5.11 to 5.35"')
    Check '5.35' $n5 $ok ('busy check at ' + $i + ', first self-test at ' + $j + ', validation script at ' + $k)
  } catch { Add-Check '5.35' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = '@@N6@@'
  try {
    $missing = @(@('plan-5.35.json', 'CONVERGENCE-5.35.md', 'WINDOWS-CI-5.34.md', 'validation\5.35\chart\decision.json', 'validation\5.35\chart\rules.json', 'validation\5.35\chart\pre.json', 'validation\5.35\chart\p2.json', 'validation\5.35\chart\dcheck.json', 'validation\5.35\chart\tables-R2.json') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.35' $n6 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.35' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}
"""
ps = lambda x: x.replace("'", "''")
PLAN535 = ''.join("Plan '5.35' '%s' 'gate'\n" % ps(n) for n in N)
rep("# EightMax 5.34 validation on a Windows PC.", "# EightMax 5.35 validation on a Windows PC.")
rep('"Run 5.11 to 5.34 validation.bat"', '"Run 5.11 to 5.35 validation.bat"')
rep("source\\tools\\validate_windows534.ps1 [-Focused])", "source\\tools\\validate_windows535.ps1 [-Focused])")
rep(OLD534_STATUS, "")
rep("# WHAT 5.34 ADDS TO THIS SCRIPT.", HEAD535 + "# WHAT 5.34 ADDED TO THIS SCRIPT.")
rep("""#  50  5.34             the chart-check kit and refset-5.34-v1; its lock and the busy check of 5.34; the round-2 kit and
#                       the library of 5.33 unchanged; the 5.34 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 50 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.34 added.""", """#  50  5.34             the chart-check kit and refset-5.34-v1; its lock and the busy check of 5.34; the round-2 kit and
#                       the library of 5.33 unchanged; the 5.34 plan and reports
#  51  5.35             the library of pf-5.31-fs-v1-r2 (round 2) and its chart; the page's three charts; the other
#                       libraries and the kits of 5.33 and 5.34 unchanged; the launcher's busy check; the 5.35 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 51 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.35 added.""")
rep("$Release = '5.34'", "$Release = '5.35'")
rep("tool = 'validate_windows534.ps1'", "tool = 'validate_windows535.ps1'")
rep("'5.30', '5.31', '5.32', '5.33', '5.34')\n", "'5.30', '5.31', '5.32', '5.33', '5.34', '5.35')\n")
rep("focused Windows validation (5.34: the chart check of pf-5.31-fs-v1", "focused Windows validation (5.35: the round-2 chart of pf-5.31-fs-v1 and its library; 5.34: the chart check of pf-5.31-fs-v1")
rep("Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'", PLAN535 + "Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'")
# the sections that list the chart libraries accept the round-2 library (with its SHA-256)
ALLOW = "($_.Name -eq 'lib_deeplib535.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq '" + SHA535 + "')"
x531 = "($_.Name -eq 'lib_deeplib531.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772')) } | ForEach-Object { $_.Name })   # 5.33: its library of pf-5.31-fs-v1 is allowed"
rep(x531, x531.replace("')) } | ForEach-Object", "') -or " + ALLOW + ") } | ForEach-Object") + "   # 5.35: and the round-2 library", 3)
x533 = "$extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\\web') -Filter 'lib_deeplib*.js' | Where-Object { -not $want.ContainsKey($_.Name) } | ForEach-Object { $_.Name })"
rep(x533, "$extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\\web') -Filter 'lib_deeplib*.js' | Where-Object { -not ($want.ContainsKey($_.Name) -or " + ALLOW + ") } | ForEach-Object { $_.Name })   # 5.35: the round-2 library is allowed")
sec = (SECTION535.replace('@@SHA535@@', SHA535).replace('@@SHAJ@@', SHAJ).replace('@@SHAS@@', SHAS).replace('@@ITEX@@', ps(IT_EX)).replace('@@KEEP@@', KEEP_PS)
       .replace('@@FIRSTPS@@', 'True' if DEC['shownFirst'] else 'False').replace('@@FIRST@@', 'true' if DEC['shownFirst'] else 'false')
       .replace('@@LIBLIST@@', ', '.join("'%s'" % x for x in sorted(list(LIBS) + ['lib_deeplib535.js']))))
for i, n in enumerate(N): sec = sec.replace('@@N%d@@' % (i + 1), ps(n))
rep("\nRun-Section 'configuration' {", sec + "\nRun-Section 'configuration' {")
assert '@@' not in s
assert all(ord(c) < 128 for c in s)
(tools / 'validate_windows535.ps1').write_bytes(s.encode('ascii'))
b = (root / 'Run 5.11 to 5.34 validation.bat').read_bytes().decode('latin1'); assert '\r\n' in b
for x, y in [('rem 5.34 (plan-5.34.json validationLauncher): this validation does not run while a long PC launcher runs (Stage A or the\r\n'
              'rem three-way test of 5.32, round 2 of 5.33, the chart check of 5.34), in this folder or any other: source\\tools\\pcbusy534.ps1\r\n'
              'rem finds it and says why.\r\n'
              'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\pcbusy534.ps1" -Check -Who "The validation of 5.11 to 5.34"\r\n',
              'rem 5.35 (plan-5.35.json validationLauncher): this validation does not run while a long PC launcher runs (Stage A or the\r\n'
              'rem three-way test of 5.32, round 2 of 5.33, the chart check of 5.34), in this folder or any other: source\\tools\\pcbusy534.ps1\r\n'
              'rem (unchanged) finds it and says why.\r\n'
              'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0source\\tools\\pcbusy534.ps1" -Check -Who "The validation of 5.11 to 5.35"\r\n')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
b = b.replace('pcbusy534.ps1', '@@BUSY@@').replace('chart check of 5.34', '@@CC@@').replace('5.34', '5.35').replace('validate_windows534.ps1', 'validate_windows535.ps1').replace('@@BUSY@@', 'pcbusy534.ps1').replace('@@CC@@', 'chart check of 5.34')
for x, y in [('^(5.11 to 5.33, and the chart-check kit, its lock and the busy check of 5.35, the GPU sections included^)', '^(5.11 to 5.34, and the round-2 chart of pf-5.31-fs-v1 and its library of 5.35, the GPU sections included^)')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
assert b.count('plan-5.28.json item 5') == 2 and b.count('pcbusy534.ps1') == 2 and 'validate_windows535.ps1' in b and '5.34' in b
(root / 'Run 5.11 to 5.35 validation.bat').write_bytes(b.encode('latin1'))
print('wrote validate_windows535.ps1 and Run 5.11 to 5.35 validation.bat')
