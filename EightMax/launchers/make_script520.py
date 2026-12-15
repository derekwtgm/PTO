#!/usr/bin/env python3
"""EightMax 5.20: writes source/tools/validate_windows520.ps1 and the two launchers from their 5.19 predecessors.
5.20 keeps every section of validate_windows519.ps1 (35 sections) and adds one:
  "cash 5.20"   cash games, cash-5.20-v1 (rake and straddle):
                (a) the checks of mwcli.exe --selftest520 on validation\\5.20\\windows\\cash, imported one by one, with
                    the list of checks the shipped cases define;
                (b) the interface file holds EM.DEEP_LIB520 and cash-5.20-v1; source/web/lib_deeplib520.js is the file
                    of the manifest; the page EightMax.exe serves holds the library;
                (c) a raked heads-up solve through EightMax.exe's API (the closed-form river spot of DESIGN-5.20
                    section 7, rake 25%, no cap): call and bluff frequencies within 0.015; an EM8SOL3 save and reload;
                (d) two raked multiway studies of the cases trained with 1, 2, 4 and all threads: the recorded Linux
                    state; their frozen-batch forms (where the threads share the work): one state for every thread
                    count and processing mode, the Linux state written below (recorded with the merged 5.20 build
                    ca76ae714424dbb1; tests/v520_win.test.js trains them again with the Linux mwcli).
The launchers are the 5.19 ones with the 5.20 names and script; like 5.18, which also added a self-test of mwcli.exe,
they run "mwcli.exe --selftest520" on its own before the script (full: step 14 of 15; focused: step 1 of 2, in place
of --selftest518, which the focused script still runs).
usage: python3 make_script520.py <tree> [<folder of the 5.19 launchers> [<folder for the 5.20 launchers>]]
       <tree> holds source/tools/validate_windows519.ps1; both folders default to <tree> (the release root).
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
lin = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else root
lout = pathlib.Path(sys.argv[3]).resolve() if len(sys.argv) > 3 else lin
raw519 = (tools / 'validate_windows519.ps1').read_bytes(); s = raw519.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.19 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.19 ADDS TO THIS SCRIPT.')
s = '''# EightMax 5.20 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.20 Windows validation.bat"   (every section, 60 to 140 minutes)
#                          or:  "Run 5.20 focused validation.bat"   (-Focused: what 5.11 to 5.20 added, 30 to 60 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows520.ps1 [-Focused])
#
# WHAT 5.20 ADDS TO THIS SCRIPT. Every section of validate_windows519.ps1 is kept. 5.20 adds cash games under one
# identifier, cash-5.20-v1: a rake (a rate, an optional cap; no flop, no drop) in the multiway trainer, its exact
# evaluators and the heads-up postflop solver; a 2 bb straddle by the first seat to act; protocol-5 specs with their
# own state magics (EMMC4, EMMC1, EMMC3, EMMCG); the heads-up solution file EM8SOL3; and a cash chart library,
# source\\web\\lib_deeplib520.js (EM.DEEP_LIB520). Without these options every program writes the bytes of 5.19.
# New in 5.20:
#   * section "cash 5.20":
#       self-test   the checks of "mwcli.exe --selftest520" on validation\\5.20\\windows\\cash, imported one by one:
#                   the hand-written rule tables (rake and straddle), the rake invariant at every terminal of the
#                   cases, the states and the exact / exact-hu bits recorded on Linux, refusals, states across cash
#                   rules, translation; every check the shipped cases define must be in the report;
#       interface   text checks: EightMax-Offline.html holds EM.DEEP_LIB520 and cash-5.20-v1, the shipped
#                   lib_deeplib520.js is the file of the manifest, the page EightMax.exe serves holds the library;
#       heads-up    a raked river spot solved through EightMax.exe (pot 10, stack 10, one pot-sized bet, QQ against
#                   AA and KT, rake 25% without a cap): the call and bluff frequencies of the closed form within
#                   0.015; the solution saved as EM8SOL3 and loaded again with its rake and its strategy;
#       training    two raked multiway studies of the cases (six seats on the flop; four seats preflop with a
#                   straddle and a capped rake) trained with 1, 2, 4 and all logical processors: the states recorded
#                   on Linux; the same studies in frozen batches (where the threads share the work): one state for
#                   every thread count and every processing mode, the state of the Linux build.
#     The cash chart model itself runs in the browser: this script does not run it.
#
''' + s[head_end:].replace('# WHAT 5.19 ADDS TO THIS SCRIPT.', '# WHAT 5.19 ADDED TO THIS SCRIPT.', 1)
rep("#  35  preflop 5.19     the chart model pf-5.19-v1 and its library in the shipped files: 3 text checks\n# -Focused runs sections 1, 2, 4, 5 and 20 to 35 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.19 added.\n",
    "#  35  preflop 5.19     the chart model pf-5.19-v1 and its library in the shipped files: 3 text checks\n"
    "#  36  cash 5.20        cash-5.20-v1 (rake, straddle): mwcli --selftest520, recorded as: cash 5.20 (self-test), every\n"
    "#                       check the shipped cases define; the cash chart library in the shipped files and in the\n"
    "#                       page EightMax.exe serves; a raked heads-up solve through EightMax.exe and its EM8SOL3 save;\n"
    "#                       raked multiway training with every thread count and processing mode: the Linux states\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 36 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.20 added.\n")
rep("$Release = '5.19'", "$Release = '5.20'")
rep("tool = 'validate_windows519.ps1'", "tool = 'validate_windows520.ps1'")
rep("'self-test 5.18', 'preflop 5.19')", "'self-test 5.18', 'preflop 5.19', 'cash 5.20')")
rep("focused Windows validation (the preflop chart model of 5.19 in the shipped files; ", "focused Windows validation (the cash rules of 5.20: rake and straddle; the preflop chart model of 5.19 in the shipped files; ")
rep("Plan 'preflop 5.19' 'the chart model without the option is the model of 5.18' 'gate'\n", """Plan 'preflop 5.19' 'the chart model without the option is the model of 5.18' 'gate'
Plan 'cash 5.20' 'mwcli --selftest520 ran and wrote its report' 'gate'
Plan 'cash 5.20' 'every expected 5.20 check is in the report' 'gate'
Plan 'cash 5.20' 'the 5.20 report agrees with the exit status of mwcli' 'gate'
Plan 'cash 5.20' 'EightMax-Offline.html holds the 5.20 chart library' 'gate'
Plan 'cash 5.20' 'source/web/lib_deeplib520.js is the library of the manifest' 'gate'
Plan 'cash 5.20' 'EightMax.exe serves the 5.20 chart library' 'gate'
Plan 'cash 5.20' 'raked heads-up river spot through EightMax.exe: the frequencies of the closed form' 'gate'
Plan 'cash 5.20' 'raked heads-up solution saved as EM8SOL3 and loaded again with its rake' 'gate'
Plan 'cash 5.20' 'raked multiway studies: the Linux state for every thread count' 'gate'
Plan 'cash 5.20' 'raked multiway studies in frozen batches: one state for every thread count, the Linux state' 'gate'
Plan 'cash 5.20' 'raked frozen batches: every processing mode writes the same state' 'gate'
Plan 'cash 5.20' 'raked training on this PC: threads used, processing modes and times' 'information'
""")
section = r'''Run-Section 'cash 5.20' {
  # What 5.20 added: cash games, cash-5.20-v1 (rake and straddle; DESIGN-5.20.md). (a) the checks of mwcli itself
  # (source\native\mwcli_selftest520.hpp), recorded one by one: this part adds nothing of its own to those verdicts;
  # (b) text checks of the shipped interface and library; (c) a raked heads-up solve through EightMax.exe; (d) raked
  # multiway training on this PC.
  $cases = Join-Path $Root 'validation\5.20\windows\cash'; $dir = Join-Path $work 'st520'
  $tables = Read-Json (Join-Path $cases 'tables.json'); $rec = Read-Json (Join-Path $cases 'recorded.json')
  # ---- (a) mwcli --selftest520 on the shipped cases
  $r = Invoke-Exe $mwcli @('--selftest520', $cases, $dir, 'all') @{} 7200
  $reportFile = Join-Path $dir 'selftest520.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + '; model ' + $doc.model + ', build ' + $doc.build } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'cash 5.20' 'mwcli --selftest520 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest520')
  if ($ran) {
    $report.selftest520 = $doc
    $seen = @{}; $notPassed = 0
    foreach ($c in @($doc.checks)) {
      $status = [string]$c.status; if (@('passed', 'failed') -notcontains $status) { $status = 'failed' }
      if ($status -ne 'passed') { $notPassed++ }
      $seen[([string]$c.id)] = $true
      Add-Check 'cash 5.20 (self-test)' ([string]$c.id) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
    }
    # every check the shipped cases define must be there (a report that is shorter than expected is not a pass): one
    # per rule-table row, per refused spec, two per recorded spec (invariant, state), its exact or exact-hu bits when
    # recorded, "exploitability" for a raked exact-hu spec, and the built-in checks of the 5.20 release
    $expected = New-Object System.Collections.Generic.List[string]; $listed = ($null -ne $tables -and $null -ne $rec)
    if ($tables) { foreach ($row in @($tables.rake)) { if ($row) { $expected.Add('tables rake ' + [string]$row.name) } }; foreach ($row in @($tables.straddle)) { if ($row) { $expected.Add('tables straddle ' + [string]$row.name) } } }
    $refuseDir = Join-Path $cases 'refuse'
    if (Test-Path -LiteralPath $refuseDir) { foreach ($f in @(Get-ChildItem -LiteralPath $refuseDir -Filter '*.json' | Sort-Object Name)) { $expected.Add('refuse ' + $f.BaseName) } }
    if ($rec) {
      foreach ($case in @($rec.cases)) {
        if (-not $case) { continue }
        $name = [string]$case.name; $expected.Add('invariant ' + $name); $expected.Add('state ' + $name)
        if ($case.method -is [string] -and $case.method) {
          $expected.Add([string]$case.method + ' ' + $name)
          if ([string]$case.method -eq 'exact-hu') { $sp = Read-Json (Join-Path $cases ('specs\' + [string]$case.file)); if ($sp -and $sp.cash -and $null -ne $sp.cash.rake) { $expected.Add('exploitability ' + $name) } }
        }
      }
    }
    foreach ($b in @('protocol 5 without cash', 'cash under protocol 4', 'baseProtocol 2', 'unknown cash model', 'cash with icm', 'rake rate 0', 'rake rate 0.3', 'rake rate -0.05', 'rake rate "x"', 'rake cap 0',
      'train the raked and the plain study', 'raked state into the plain study', 'plain state into the raked study', 'state of other cash rules', 'translate raked to plain', 'translate plain to raked', 'translate raked to other rake', 'translate across a straddle difference')) { $expected.Add('built-in ' + $b) }
    $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
    foreach ($m in $missing) { Add-Check 'cash 5.20' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest520' 'gate' }
    $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
    $listText = ''; if (-not $listed) { $listText = '; tables.json or recorded.json of validation\5.20\windows\cash is missing or unreadable, so the list is incomplete' }
    Check 'cash 5.20' 'every expected 5.20 check is in the report' ($listed -and $missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported (' + @($doc.checks).Count + ' in the report); missing: ' + $missingText + $listText)
    $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and ([int]$doc.failed -eq $notPassed) -and (([int]$doc.passed + [int]$doc.failed) -eq @($doc.checks).Count)
    Check 'cash 5.20' 'the 5.20 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ' of ' + @($doc.checks).Count + ')')
  }
  # ---- (b) the cash chart library in the shipped files (the model itself runs in the browser)
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $hasPage = Test-Path -LiteralPath $pageFile; $pageLib = $false; $pageId = $false; $pageLength = 0
  if ($hasPage) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8); $pageLength = $page.Length; $pageLib = $page.Contains('EM.DEEP_LIB520'); $pageId = $page.Contains('cash-5.20-v1'); $page = '' }
  Check 'cash 5.20' 'EightMax-Offline.html holds the 5.20 chart library' ($hasPage -and $pageLib -and $pageId) ('EightMax-Offline.html present: ' + $hasPage + ', ' + $pageLength + ' characters; contains EM.DEEP_LIB520: ' + $pageLib + '; contains cash-5.20-v1: ' + $pageId)
  $rel = 'source/web/lib_deeplib520.js'; $libFile = Join-Path $Root 'source\web\lib_deeplib520.js'; $hasLib = Test-Path -LiteralPath $libFile; $libId = $false; $libHash = ''
  if ($hasLib) { $libText = [System.IO.File]::ReadAllText($libFile, [System.Text.Encoding]::UTF8); $libId = ($libText.Contains('cash-5.20-v1') -and $libText.Contains('EM.DEEP_LIB520')); $libText = ''; $libHash = Sha256 $libFile }
  $listedHash = ''; $sums = Join-Path $Root 'SHA256SUMS.txt'
  if (Test-Path -LiteralPath $sums) {
    foreach ($line in [System.IO.File]::ReadAllLines($sums)) {
      if ($line.Length -lt 67) { continue }
      if ($line.Substring(66).Replace('\', '/') -eq $rel) { $listedHash = $line.Substring(0, 64).ToLowerInvariant() }
    }
  }
  $libDetail = $rel + ' present: ' + $hasLib + '; contains EM.DEEP_LIB520 and cash-5.20-v1: ' + $libId + '; sha256 ' + $libHash
  if ($listedHash) { Check 'cash 5.20' 'source/web/lib_deeplib520.js is the library of the manifest' ($hasLib -and $libId -and $libHash -eq $listedHash) ($libDetail + '; SHA256SUMS.txt lists ' + $listedHash) }
  else { Check 'cash 5.20' 'source/web/lib_deeplib520.js is the library of the manifest' ($hasLib -and $libId) ($libDetail + '; no manifest entry was available (SHA256SUMS.txt is missing or does not list this file), so the file was not compared with the manifest') }
  # ---- (c) a raked heads-up solve through the API of EightMax.exe: the river spot of DESIGN-5.20 section 7 (pot P 10,
  # stack B 10, one pot-sized bet, QQ against AA and KT), rake r 25% without a cap. The caller calls with
  # c = (P - R0) / (P + B - R0), R0 = r P (a fold); the bettor bluffs KT with b = B / (P + B - R1), R1 = r (P + 2 B).
  # The host runs with a private profile folder inside the temporary folder, so its saves are never the user's.
  # A step of this part that cannot be made ends this part only (return inside the script block): (d) still runs.
  try { & {
    $profile520 = Join-Path $work 'profile520'; [void](New-Item -ItemType Directory -Force -Path $profile520)
    $proc = $null; $port = Get-Random -Minimum 20000 -Maximum 45000; $base = 'http://127.0.0.1:' + $port
    try {
      $proc = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $profile520; HOME = $profile520; EIGHTMAX_GPU = 'off' }
      $info = $null; $tries = 0
      while (-not $info -and $tries -lt 150 -and -not $proc.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($base + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
      if (-not $info) { Add-Check 'cash 5.20' 'EightMax.exe serves the 5.20 chart library' 'failed' ('no answer on ' + $base + ' (host exited: ' + $proc.HasExited + ')'); return }
      $served = Http-Get ($base + '/') 30000; $body = [string]$served.body
      Check 'cash 5.20' 'EightMax.exe serves the 5.20 chart library' ($served.status -eq 200 -and $body.Contains('EM.DEEP_LIB520') -and $body.Contains('cash-5.20-v1') -and $info.version -eq $Release -and $body.Contains([string]$report.build)) ('status ' + $served.status + ', ' + $body.Length + ' characters, version ' + $info.version + '; contains EM.DEEP_LIB520: ' + $body.Contains('EM.DEEP_LIB520') + '; contains cash-5.20-v1: ' + $body.Contains('cash-5.20-v1'))
      $body = ''
      $saveDir = [string]$info.saveDir
      if (-not $saveDir.StartsWith($profile520, [System.StringComparison]::OrdinalIgnoreCase)) { Add-Check 'cash 5.20' 'raked heads-up river spot through EightMax.exe: the frequencies of the closed form' 'failed' ('the host does not save into the private profile folder (' + $saveDir + '): nothing was solved or saved'); return }
      function Card520([string]$t) { return 4 * '23456789TJQKA'.IndexOf($t[0]) + 'cdhs'.IndexOf($t[1]) }
      function HandId520([string]$t) { $a = Card520 ($t.Substring(0, 2)); $b = Card520 ($t.Substring(2, 2)); if ($a -gt $b) { $x = $a; $a = $b; $b = $x }; return [int]($a * (103 - $a) / 2 + $b - $a - 1) }
      function Range520([string[]]$hands) { $w = New-Object int[] 1326; foreach ($h in $hands) { $w[(HandId520 $h)] = 1 }; return ('[' + ($w -join ',') + ']') }
      function Wait-Solve520 { $s = $null; for ($i = 0; $i -lt 6000; $i++) { $s = Parse-Json (Http-Get ($base + '/api/status') 30000).body; if ($s -and $s.done -and -not $s.running) { return $s }; Start-Sleep -Milliseconds 50 }; return $s }
      $board = '[' + ((@('2c', '4d', '7h', '9s', 'Jc') | ForEach-Object { Card520 $_ }) -join ',') + ']'
      $spot = '"board":' + $board + ',"pot":10,"stack":10,"ranges":[' + (Range520 @('QhQd')) + ',' + (Range520 @('AsAd', 'KsTh')) + '],"sizes":{"bet":[["",""],["",""],["","100"]],"raise":[["",""],["",""],["",""]]},"compress":0,"iso":0,"gpu":0,"forceAllin":0,"maxBets":1'
      $built = Http-Post ($base + '/api/build') ('{' + $spot + ',"rake":{"rate":0.25}}') 60000; $meta = Parse-Json $built.body
      $solve = Http-Post ($base + '/api/solve') '{"maxIter":2000,"target":0.01,"power":0}' 30000; $st = Wait-Solve520
      $ip = Parse-Json (Http-Post ($base + '/api/node') '{"path":[0]}' 30000).body; $oop = Parse-Json (Http-Post ($base + '/api/node') '{"path":[0,1]}' 30000).body
      $aa = -1; $kt = -1; $nq = 0
      if ($meta -and $meta.combos) { $combos = @($meta.combos[1]); $nq = $combos.Count; for ($i = 0; $i -lt $nq; $i++) { if ([int]$combos[$i] -eq (HandId520 'AsAd')) { $aa = $i }; if ([int]$combos[$i] -eq (HandId520 'KsTh')) { $kt = $i } } }
      $P = 10.0; $B = 10.0; $rate = 0.25; $R0 = $rate * $P; $R1 = $rate * ($P + 2 * $B); $wantCall = ($P - $R0) / ($P + $B - $R0); $wantBluff = $B / ($P + $B - $R1)
      $value = $null; $bluff = $null; $call = $null; $shape = $false
      if ($ip -and $oop -and $aa -ge 0 -and $kt -ge 0) { $shape = (@($ip.actions).Count -eq 2 -and @($oop.actions).Count -eq 2); $value = [double]$ip.strategy[$nq + $aa]; $bluff = [double]$ip.strategy[$nq + $kt]; $call = [double]$oop.strategy[1] }
      $solved = ($built.status -eq 200 -and $solve.status -eq 200 -and $st -and $st.done -and -not $st.running -and $null -eq $st.error -and $st.raked -eq $true)
      $freqOk = ($solved -and $shape -and $value -gt 0.995 -and [math]::Abs($call - $wantCall) -le 0.015 -and [math]::Abs($bluff - $wantBluff) -le 0.015)
      $stText = ''; if ($st) { $stText = 'iterations ' + $st.it + ', average gain from deviating ' + $st.ex + '%, raked ' + $st.raked + ', error ' + $st.error }
      Check 'cash 5.20' 'raked heads-up river spot through EightMax.exe: the frequencies of the closed form' $freqOk ('build ' + $built.status + ', solve ' + $solve.status + '; ' + $stText + '; AA bets ' + (Num $value) + '; KT bluffs ' + (Num $bluff) + ' (closed form ' + (Num $wantBluff) + '); QQ calls ' + (Num $call) + ' (closed form ' + (Num $wantCall) + '); tolerance 0.015') '' ([ordered]@{ build = (Clip ([string]$built.body) 600); status = $st })
      if (-not $solved) { return }
      $name = 'cash520 raked river'
      $sv = Http-Post ($base + '/api/save') ('{"name":"' + $name + '"}') 60000; $saved = Parse-Json $sv.body; $file = ''; if ($saved) { $file = [string]$saved.file }
      $magic = ''; if ($file -and (Test-Path -LiteralPath $file)) { $bytes = [System.IO.File]::ReadAllBytes($file); if ($bytes.Length -ge 8) { $magic = [System.Text.Encoding]::ASCII.GetString($bytes, 0, 8) } }
      # another spot replaces the solved one before the file is loaded again
      $other = Http-Post ($base + '/api/build') ('{' + $spot + '}') 60000
      $ld = Http-Post ($base + '/api/load') ('{"name":"' + $name + '"}') 60000; $l = Parse-Json $ld.body
      $st2 = Parse-Json (Http-Get ($base + '/api/status') 30000).body; $ip2 = Parse-Json (Http-Post ($base + '/api/node') '{"path":[0]}' 30000).body
      $rakeBack = ($l -and $l.cfg -and $l.cfg.rake -and [double]$l.cfg.rake.rate -eq 0.25 -and $null -eq $l.cfg.rake.cap)
      # the file keeps the strategy in 16 bits (as EM8SOL2 does), so the reloaded strategy is compared within 0.001
      $before = @($ip.strategy | ForEach-Object { Num $_ }); $after = @(); if ($ip2) { $after = @($ip2.strategy | ForEach-Object { Num $_ }) }
      $sameStrategy = ($before.Count -gt 0 -and $before.Count -eq $after.Count); if ($sameStrategy) { for ($k = 0; $k -lt $before.Count; $k++) { if ([math]::Abs($before[$k] - $after[$k]) -gt 0.001) { $sameStrategy = $false } } }
      $loadOk = ($sv.status -eq 200 -and $magic -eq ('EM8SOL3' + [char]0) -and $other.status -eq 200 -and $ld.status -eq 200 -and $rakeBack -and [int]$l.it -eq [int]$st.it -and $st2 -and $st2.raked -eq $true -and $sameStrategy)
      $magicText = $magic.Replace([string][char]0, '\0')
      $loadDetail = 'save ' + $sv.status + ', file starts with ' + $magicText + '; load ' + $ld.status + ': rake ' + $(if ($l -and $l.cfg) { Text $l.cfg.rake } else { 'none' }) + ', iterations ' + $(if ($l) { $l.it } else { '' }) + ' (solved ' + $st.it + '), raked after the load: ' + $(if ($st2) { $st2.raked } else { '' }) + '; the strategy of the bettor is the same: ' + ($before -eq $after)
      Check 'cash 5.20' 'raked heads-up solution saved as EM8SOL3 and loaded again with its rake' $loadOk $loadDetail '' ([ordered]@{ save = (Clip ([string]$sv.body) 600); load = (Clip ([string]$ld.body) 600) })
      $null = Http-Post ($base + '/api/delete') ('{"name":"' + $name + '"}') 30000
    } finally { Stop-Child $proc }
  } } catch { Add-Check 'cash 5.20' 'the raked heads-up solve through EightMax.exe stopped' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- (d) raked multiway training on this PC. The studies of the cases train without frozen batches (the trainer
  # uses one thread whatever it is offered): their states must be the ones recorded on Linux for every thread count.
  # Their frozen-batch forms (batchDeals 64, philox64, action streams per deal; written here from the spec) share the
  # work between the threads: one state for every thread count and processing mode, the state recorded on Linux with
  # the 5.20 build from the spec file named by its SHA-256 (tests\v520_win.test.js trains them again on Linux).
  $recCases = @(); if ($rec) { $recCases = @($rec.cases) }
  $studies = @(
    [pscustomobject]@{ name = 'b4-six-seat-flop-rake5-500'; specSha256 = '1bfef7e9b25449d8ac60970a74cc3fe47cc61610037c08da60d7ebbf2c1dae72'; batchUpdates = 60; batchStateSha256 = 'fe256b11ec4c25409dd5fe9c8dc7647541fcd9bded72d9f8a9cd331133731fdb' },
    [pscustomobject]@{ name = 'pre4-straddle-rake5cap3-1500'; specSha256 = '03e31b38c581a6656195f309251cd69980a7f7fd08fa050b321d6840f63baceb'; batchUpdates = 60; batchStateSha256 = '70261c2212b5b382caf5268ba808c5bd60f93a655c0ee3738c897be77d19cf39' })
  $counts = @(@(1, 2, 4, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique)
  $recOk = $true; $named = $true; $lines = @(); $fbOk = $true; $fbThreads = $true; $fbLines = @(); $modesOk = $true; $ml = @(); $times = @()
  foreach ($study in $studies) {
    $case = @($recCases | Where-Object { [string]$_.name -eq $study.name })[0]
    $spec = ''; if ($case) { $spec = Join-Path $cases ('specs\' + [string]$case.file) }
    if (-not $case -or -not (Test-Path -LiteralPath $spec)) { $recOk = $false; $fbOk = $false; $modesOk = $false; $lines += ($study.name + ': not in validation\5.20\windows\cash (recorded.json and specs)'); continue }
    $hashes = @(); $used = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('cash-' + $study.name + '-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, '2048') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
      $i = Parse-Json $r.out; $u = ''; if ($i) { $u = [string]$i.threads; $times += ('' + $study.name + ' ' + $n + ' threads: ' + $i.wallSeconds + ' s'); if ([string]$i.payoffModel -ne 'cash-5.20-v1') { $named = $false } } else { $named = $false }
      $used += ('' + $n + ':' + $u)
    }
    $distinct = @($hashes | Sort-Object -Unique)
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256)) { $recOk = $false }
    $lines += ('' + $study.name + ' (' + $case.updates + ' updates): ' + $distinct.Count + ' distinct state(s), ' + $distinct[0] + ' (recorded ' + $case.stateSha256 + '); threads offered:used ' + ($used -join ' '))
    # the frozen-batch form
    $text = [System.IO.File]::ReadAllText($spec); $specHash = Sha256 $spec; $key = '"batchDeals":1,'
    $once = (($text.Length - $text.Replace($key, '').Length) -eq $key.Length)
    if (-not ($specHash -eq $study.specSha256 -and $once -and -not $text.Contains('trainingStreams'))) { $fbOk = $false; $modesOk = $false; $fbLines += ($study.name + ': the spec file (sha256 ' + $specHash + ') is not the one its frozen-batch state was recorded from (' + $study.specSha256 + ')'); continue }
    $fb = $text.Replace($key, '"batchDeals":64,').Replace('"actionStreams":"shared"', '"actionStreams":"deal"'); $at = $fb.IndexOf('{'); $fb = $fb.Substring(0, $at + 1) + '"trainingStreams":"philox64",' + $fb.Substring($at + 1)
    $fbSpec = Join-Path $work ('cash-' + $study.name + '-batch64.spec.json'); Write-Text $fbSpec $fb
    $fh = @(); $fu = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('cash-' + $study.name + '-batch64-' + $n + '.state'); $r = Invoke-Exe $mwcli @($fbSpec, [string]$study.batchUpdates, [string]$n, $state, '2048') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $fh += $h
      $i = Parse-Json $r.out; $u = ''; if ($i) { $u = [string]$i.threads; $times += ('' + $study.name + ' in frozen batches, ' + $n + ' threads: ' + $i.wallSeconds + ' s') }
      if ($u -ne [string][math]::Min($n, 64)) { $fbThreads = $false }   # a frozen batch of 64 deals uses at most 64 threads
      $fu += ('' + $n + ':' + $u)
    }
    $fd = @($fh | Sort-Object -Unique)
    if (-not ($fd.Count -eq 1 -and $fd[0] -eq $study.batchStateSha256)) { $fbOk = $false }
    $fbLines += ('' + $study.name + ' in frozen batches of 64 (' + $study.batchUpdates + ' updates): ' + $fd.Count + ' distinct state(s), ' + $fd[0] + ' (Linux ' + $study.batchStateSha256 + '); threads offered:used ' + ($fu -join ' '))
    # CPU Only, Automatic, Hybrid and GPU-Preferred (with an NVIDIA GPU the last two score the showdowns of a batch there)
    $mh = @()
    foreach ($pm in @('cpu', 'auto', 'hybrid', 'gpu')) {
      $ms = Join-Path $work ('cash-mode-' + $pm + '.spec.json'); $state = Join-Path $work ('cash-mode-' + $pm + '.state')
      if ($fb.Contains('"device":"cpu"')) { $mt = $fb.Replace('"device":"cpu"', '"device":"' + $pm + '"') } else { $at = $fb.IndexOf('{'); $mt = $fb.Substring(0, $at + 1) + '"device":"' + $pm + '",' + $fb.Substring($at + 1) }
      Write-Text $ms $mt
      $r = Invoke-Exe $mwcli @($ms, [string]$study.batchUpdates, '4', $state, '2048') @{} 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
      $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
      $ml += ('' + $study.name + ' ' + $pm + ': ' + $decision + ' (CUDA opened: ' + $opened + ')')
    }
    $md = @($mh | Sort-Object -Unique)
    if (-not ($md.Count -eq 1 -and $md[0] -eq $study.batchStateSha256)) { $modesOk = $false; $ml += ('' + $study.name + ': ' + $md.Count + ' distinct state(s), ' + $md[0] + ' (Linux ' + $study.batchStateSha256 + ')') }
  }
  Check 'cash 5.20' 'raked multiway studies: the Linux state for every thread count' ($recOk -and $named) (($counts -join ', ') + ' threads offered; ' + ($lines -join '; ') + '; payoff model named by the program: ' + $named)
  Check 'cash 5.20' 'raked multiway studies in frozen batches: one state for every thread count, the Linux state' ($fbOk -and $fbThreads) (($counts -join ', ') + ' threads offered; ' + ($fbLines -join '; ') + '; every count used as offered: ' + $fbThreads)
  Check 'cash 5.20' 'raked frozen batches: every processing mode writes the same state' $modesOk ('cpu, auto, hybrid, gpu on ' + $studies.Count + ' raked studies in frozen batches: ' + $(if ($modesOk) { 'one state each, the state of the Linux build' } else { 'NOT one state' }))
  Add-Check 'cash 5.20' 'raked training on this PC: threads used, processing modes and times' 'info' (($ml + $times) -join '; ')
}

'''
assert "'''" not in section
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section 'preflop 5.19' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.19 section is expected right before the configuration section'
assert '5.20' not in s[p:c], 'the 5.19 section is kept as it is'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 36 and len(set(names)) == 36, names
assert names[names.index('preflop 5.19') + 1] == 'cash 5.20' and names[names.index('cash 5.20') + 1] == 'configuration', names
for x in ('mwcli --selftest520 ran and wrote its report', 'every expected 5.20 check is in the report', 'the 5.20 report agrees with the exit status of mwcli',
          'EightMax-Offline.html holds the 5.20 chart library', 'source/web/lib_deeplib520.js is the library of the manifest', 'EightMax.exe serves the 5.20 chart library',
          'raked heads-up river spot through EightMax.exe: the frequencies of the closed form', 'raked heads-up solution saved as EM8SOL3 and loaded again with its rake',
          'raked multiway studies: the Linux state for every thread count', 'raked multiway studies in frozen batches: one state for every thread count, the Linux state',
          'raked frozen batches: every processing mode writes the same state', 'raked training on this PC: threads used, processing modes and times'):
    assert s.count("Plan 'cash 5.20' '" + x + "' ") == 1 and (s.count("Check 'cash 5.20' '" + x + "' ") + s.count("Add-Check 'cash 5.20' '" + x + "' ")) >= 1, x
assert s.count("Plan 'cash 5.20' '") == 12
assert "$Release = '5.19'" not in s and 'validate_windows519.ps1 [-Focused]' not in s and "tool = 'validate_windows519.ps1'" not in s
# 5.21: the status paragraph and the report names of the header, inherited unchanged from the 5.10 script, were
# stale (FINAL-REPORT-5.20.md, decision 10); they are replaced here so that the file stays the output of this script
_a = s.index('# STATUS OF THIS SCRIPT. It was parsed by the PowerShell parser'); _b = s.index('#   -Focused      Windows-focused-validation-5.10.json  Windows-focused-validation-5.10.txt\n')
s = s[:_a] + """# STATUS OF THIS SCRIPT (corrected in 5.21: through 5.20 this paragraph and the report names below were those of
# the 5.10 script; the code below was not changed). This script was executed to its end on a GitHub-hosted Windows
# Server 2025 runner (4 logical processors, no NVIDIA device, no OpenCL platform) for the delivered 5.20 archive:
# the focused run with 280 checks passed, 0 failed, 1 skipped; the full run with 473 passed, 0 failed, 2 skipped
# (WINDOWS-CI-5.20.md). It has NOT been executed on a physical PC with an NVIDIA GPU: the GPU sections run there for
# the first time. The self-tests need no PowerShell: they also ran on Linux and, as the Windows programs, under Wine;
# the launchers run "mwcli.exe --selftest520" first and keep its report (Windows-selftest520-5.20.json) whatever
# happens to this script.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.20.json          Windows-validation-5.20.txt
#   -Focused      Windows-focused-validation-5.20.json  Windows-focused-validation-5.20.txt
""" + s[_b + len('#   -Focused      Windows-focused-validation-5.10.json  Windows-focused-validation-5.10.txt\n'):]
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw519
(tools / 'validate_windows520.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))
# ---- launchers: the 5.19 steps, plus "mwcli.exe --selftest520" on its own before the script (as 5.18 added its self-test) ----
def text(name):
    b = (lin / name).read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b''), name
    return b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
full = text('Run 5.19 Windows validation.bat')
n_json = full.count('-5.19.json')
full = sub(full, (('validate_windows519', 'validate_windows520', 1), ('-5.19.json', '-5.20.json', n_json), ('Windows-validation-5.19.txt', 'Windows-validation-5.20.txt', 3),
                  ('EightMax-5.19-', 'EightMax-5.20-', 13), ('EightMax 5.19 validation', 'EightMax 5.20 validation', 1),
                  ('Its 5.11 to 5.19 sections have not run on a physical Windows PC before this release', 'Its 5.11 to 5.20 sections have not run on a physical Windows PC before this release', 1),
                  ('The self-test results of steps 1 to 13 stand on their own.', 'The self-test results of steps 1 to 14 stand on their own.', 1),
                  ('echo Step 14 of 14: the validation script', 'echo Step 15 of 15: the validation script', 1)))
for k in range(1, 14): full = sub(full, (('echo Step %d of 14: ' % k, 'echo Step %d of 15: ' % k, 1),))
a1 = 'echo   Windows-selftest518-5.20.json     the 5.18 checks made by mwcli.exe itself (no PowerShell needed)\n'
a2 = 'if exist "Windows-selftest518-5.20.json" del /q "Windows-selftest518-5.20.json"\n'
a4 = 'if not "%selftest518_result%"=="0" if "%eightmax_result%"=="0" set "eightmax_result=1"\n'
step14 = '''echo Step 14 of 15: mwcli.exe --selftest520 (cash games: the rake and straddle rule tables, raked and straddled states and exact results recorded on Linux, refusals)
set "em_st14=%TEMP%\\EightMax-5.20-selftest520-%RANDOM%%RANDOM%"
mwcli.exe --selftest520 "validation\\5.20\\windows\\cash" "%em_st14%" all
set "selftest520_result=%errorlevel%"
if exist "%em_st14%\\selftest520.json" copy /y "%em_st14%\\selftest520.json" "Windows-selftest520-5.20.json" >nul
if exist "%em_st14%" rmdir /s /q "%em_st14%"
if "%selftest520_result%"=="0" (echo Self-test 5.20: every check passed.) else (echo Self-test 5.20: exit status %selftest520_result%: a check failed or could not be made. See Windows-selftest520-5.20.json.)
if not exist "Windows-selftest520-5.20.json" if "%selftest520_result%"=="0" set "selftest520_result=2"
echo.
'''
full = sub(full, ((a1, a1 + 'echo   Windows-selftest520-5.20.json     the 5.20 checks made by mwcli.exe itself (no PowerShell needed)\n', 1),
                  (a2, a2 + 'if exist "Windows-selftest520-5.20.json" del /q "Windows-selftest520-5.20.json"\n', 1),
                  ('echo Step 15 of 15: the validation script', step14 + 'echo Step 15 of 15: the validation script', 1),
                  (a4, a4 + 'if not "%selftest520_result%"=="0" if "%eightmax_result%"=="0" set "eightmax_result=1"\n', 1)))
for x in ('mwcli.exe --selftest518 "validation\\5.18\\windows\\offtree" "%em_st13%" all', 'mwcli.exe --selftest520 "validation\\5.20\\windows\\cash" "%em_st14%" all', 'Windows-selftest518-5.20.json', 'Windows-selftest520-5.20.json',
          'Windows-validation-5.20.json', 'Step 13 of 15: mwcli.exe --selftest518', 'Step 14 of 15: mwcli.exe --selftest520', 'Step 15 of 15: the validation script', 'validate_windows520.ps1" %*',
          'if not "%selftest520_result%"=="0" if "%eightmax_result%"=="0" set "eightmax_result=1"', 'steps 1 to 14 stand'): assert x in full, x
assert '5.19.json' not in full and '5.19.txt' not in full and 'validate_windows519' not in full and ' of 14' not in full and full.count('echo Step ') == 15
lout.mkdir(parents=True, exist_ok=True)
(lout / 'Run 5.20 Windows validation.bat').write_bytes(full.replace('\n', '\r\n').encode('ascii'))
foc = text('Run 5.19 focused validation.bat')
assert foc.count('echo EightMax 5.19 focused validation') == 1 and foc.count('echo Saved studies are not touched') == 1
i = foc.index('echo EightMax 5.19 focused validation'); j = foc.index('echo Saved studies are not touched')
tail = sub(foc[j:], (('Windows-selftest518-5.19.json', 'Windows-selftest520-5.20.json', 8), ('Windows-focused-validation-5.19', 'Windows-focused-validation-5.20', 9), ('EightMax-5.19-selftest518', 'EightMax-5.20-selftest520', 1),
                     ('validate_windows519', 'validate_windows520', 1), ('Its 5.11 to 5.19 sections have not run on a physical Windows PC before this release', 'Its 5.11 to 5.20 sections have not run on a physical Windows PC before this release', 1),
                     ('echo Step 1 of 2: mwcli.exe --selftest518', 'echo Step 1 of 2: mwcli.exe --selftest520', 1),
                     ('mwcli.exe --selftest518 "validation\\5.18\\windows\\offtree" "%em_st%" all', 'mwcli.exe --selftest520 "validation\\5.20\\windows\\cash" "%em_st%" all', 1),
                     ('"%em_st%\\selftest518.json"', '"%em_st%\\selftest520.json"', 2), ('Self-test 5.18', 'Self-test 5.20', 2)))
foc = foc[:i] + '''echo EightMax 5.20 focused validation on this Windows PC: the cash rules of 5.20, and the checks of 5.11 to 5.19.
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
''' + tail
for x in ('mwcli.exe --selftest520 "validation\\5.20\\windows\\cash" "%em_st%" all', 'validate_windows520.ps1" -Focused %*', 'Windows-focused-validation-5.20.json', 'Windows-selftest520-5.20.json', 'Step 1 of 2: mwcli.exe --selftest520', 'Step 2 of 2: the validation script'): assert x in foc, x
assert '5.19.json' not in foc and '5.19.txt' not in foc and 'validate_windows519' not in foc and 'selftest518' not in foc and '%' not in foc[i:foc.index('echo Saved studies are not touched')]
assert all(ord(ch) < 128 for ch in foc + full)
(lout / 'Run 5.20 focused validation.bat').write_bytes(foc.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows520.ps1 (%d lines, %d sections), two launchers in %s' % (s.count('\n'), len(set(names)), lout))
