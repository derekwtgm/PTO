#!/usr/bin/env python3
"""EightMax 5.21: writes source/tools/validate_windows521.ps1 from validate_windows520.ps1, and the ONE launcher of
5.21, "Run 5.11 to 5.21 validation.bat", from "Run 5.20 Windows validation.bat".
5.21 keeps every section of validate_windows520.ps1 (36 sections, so every check of 5.11 to 5.20) and adds one:
  "fixes 5.21"  (a) fix 1: EightMax.exe derives the study identifier of the shipped tour-5.15 and satellite studies as the
                    Linux host does (validation/5.21/windows/import521.json) and names the payoff model; the page holds
                    the 5.21 derivation (EM.hostStudyId, exportForHost);
                (b) fix 3: the page holds the Compact warning and the Fast preset with Detailed;
                (c) fix 4: the four heads-up presets of plan.json solved by EightMax.exe on this PC with one thread and
                    with every logical processor, to 1,000 iterations; at every checkpoint /api/check64 (the stored
                    strategy in double): rule A2 (the float32 figure within 1e-3 points of the double one), rule A1 (the
                    interval of this PC meets the JavaScript core's interval recorded on Linux), rule A3 (below 0.5
                    points at 1,000 iterations); information: the instruction set the host chose, the differences.
The launcher runs the fourteen self-tests of mwcli.exe (5.7 to 5.20) one by one, then the script in full (every
section: 5.11 to 5.21, the GPU sections included), then puts every report into EightMax-5.21-results.zip.
usage: python3 make_script521.py <tree>     (<tree>: the release root, holding source/tools/validate_windows520.ps1
                                             and "Run 5.20 Windows validation.bat")
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
raw = (tools / 'validate_windows520.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.20 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.20 ADDS TO THIS SCRIPT.')
s = '''# EightMax 5.21 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.21 validation.bat"   (the self-tests, then every section: 70 to 160 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows521.ps1 [-Focused])
#
# WHAT 5.21 ADDS TO THIS SCRIPT. Every section of validate_windows520.ps1 is kept. 5.21 is four fixes and no new
# feature; without their options every program writes the bytes of 5.20. New in 5.21:
#   * section "fixes 5.21":
#       import      fix 1: EightMax.exe derives the study identifier of the shipped tour-5.15 and satellite studies
#                   (bounties, future hands, satellite field) as the Linux host does and names the payoff model; the
#                   page holds the 5.21 derivation that lets it import the host's state (EM.hostStudyId, exportForHost);
#       grouping    fix 3: the page holds the warning shown when Compact is chosen and the Fast preset with Detailed;
#       heads-up    fix 4: the four heads-up presets of validation\\5.21\\plan.json (no rake) solved by EightMax.exe on
#                   this PC with one thread and with every logical processor, to 1,000 iterations; at 1, 5, 10, 30,
#                   100, 300 and 1,000 iterations the new route /api/check64 scores the stored strategy in double:
#                   rule A2: the solver's own float32 figure within 1e-3 points of the pot of the double one; rule A1:
#                   the interval [-BR1, BR0] of this PC meets the interval of the JavaScript core recorded on Linux
#                   (both contain the value of the game); rule A3: below 0.5 points at 1,000 iterations.
#
# STATUS OF THIS SCRIPT. Its sections up to "cash 5.20" are validate_windows520.ps1, which ran to its end on a
# GitHub-hosted Windows runner for 5.20 (WINDOWS-CI-5.20.md). The section "fixes 5.21" ran with PowerShell 7.4 on
# Linux against the Linux programs and, before delivery, on a GitHub-hosted Windows runner (WINDOWS-CI-5.21.md). It
# has NOT been executed on a physical PC with an NVIDIA GPU.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.21.json          Windows-validation-5.21.txt
#   -Focused      Windows-focused-validation-5.21.json  Windows-focused-validation-5.21.txt
#
''' + s[head_end:].replace('# WHAT 5.20 ADDS TO THIS SCRIPT.', '# WHAT 5.20 ADDED TO THIS SCRIPT.', 1)
# the corrected status paragraph of 5.20 (5.21's small fix) now describes the 5.20 script: it stays, under its heading
rep('# STATUS OF THIS SCRIPT (corrected in 5.21:', '# STATUS OF validate_windows520.ps1 (corrected in 5.21:')
rep("#  36  cash 5.20        cash-5.20-v1 (rake, straddle): mwcli --selftest520, recorded as: cash 5.20 (self-test), every\n",
    "#  36  cash 5.20        cash-5.20-v1 (rake, straddle): mwcli --selftest520, recorded as: cash 5.20 (self-test), every\n")
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 36 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.20 added.\n",
    "#  37  fixes 5.21       fix 1 (the host's study identifiers of tour-5.15 and satellite studies), fix 3 (the Compact\n"
    "#                       warning and the Fast preset in the page), fix 4 (/api/check64 and rules A1 to A3 on the four\n"
    "#                       heads-up presets, one thread and every logical processor)\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 37 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.21 added.\n")
rep("$Release = '5.20'", "$Release = '5.21'")
rep("tool = 'validate_windows520.ps1'", "tool = 'validate_windows521.ps1'")
rep("'preflop 5.19', 'cash 5.20')", "'preflop 5.19', 'cash 5.20', 'fixes 5.21')")
rep("focused Windows validation (the cash rules of 5.20: rake and straddle; ", "focused Windows validation (the four fixes of 5.21; the cash rules of 5.20: rake and straddle; ")
PLANS = [('the host derives the identifier of tour-5.15 and satellite studies as on Linux', 'gate'),
         ('the page holds the 5.21 import of the host state (EM.hostStudyId, exportForHost)', 'gate'),
         ('the page holds the Compact warning and the Fast preset with Detailed', 'gate'),
         ('/api/check64 answers at every checkpoint', 'gate'),
         ('rule A2: the float32 figure within 1e-3 points of the double evaluation', 'gate'),
         ('rule A1: the interval of this PC meets the JavaScript interval recorded on Linux', 'gate'),
         ('rule A3: below 0.5 points of the pot at 1,000 iterations', 'gate'),
         ('heads-up solver on this PC: instruction set, threads, differences from the JavaScript core', 'information')]
anchor = "Plan 'cash 5.20' 'raked training on this PC: threads used, processing modes and times' 'information'\n"
rep(anchor, anchor + ''.join("Plan 'fixes 5.21' '%s' '%s'\n" % p for p in PLANS))
section = r'''Run-Section 'fixes 5.21' {
  # What 5.21 fixed (FINAL-REPORT-5.21.md). Fix 2 changed no code (a measurement), so there is nothing of it to run here.
  $dir521 = Join-Path $Root 'validation\5.21\windows'
  # ---- (a) fix 1 and (c) fix 4 need EightMax.exe; one host per thread count, each with a private profile folder
  $imp = Read-Json (Join-Path $dir521 'import521.json'); $hu = Read-Json (Join-Path $dir521 'hu521.json')
  function Start-Host521([int]$threads, [string]$tag) {
    $prof = Join-Path $work ('profile521-' + $tag); [void](New-Item -ItemType Directory -Force -Path $prof)
    $port = Get-Random -Minimum 20000 -Maximum 45000; $b = 'http://127.0.0.1:' + $port
    $p = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $prof; HOME = $prof; EIGHTMAX_GPU = 'off'; EIGHTMAX_THREADS = [string]$threads }
    $info = $null; $tries = 0
    while (-not $info -and $tries -lt 300 -and -not $p.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($b + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
    return [pscustomobject]@{ proc = $p; base = $b; info = $info }
  }
  try { & {
    $h = Start-Host521 2 'import'
    try {
      if (-not $h.info) { Add-Check 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' 'failed' ('EightMax.exe did not answer on ' + $h.base); return }
      $ok = ($null -ne $imp -and @($imp.cases).Count -ge 4); $lines = @()
      foreach ($c in @($imp.cases)) {
        $specText = [System.IO.File]::ReadAllText((Join-Path $dir521 ('import\' + [string]$c.fixture + '.spec.json')), [System.Text.Encoding]::UTF8)
        $r = Http-Post ($h.base + '/api/mw/init') $specText 120000; $j = Parse-Json $r.body; $e = $null; if ($j) { $e = $j.engine }
        $got = ''; $model = $null; $key = $null; if ($e) { $got = [string]$e.studyId; $model = $e.payoffModel; $key = $e.payoffKey }
        $want = [string]$c.hostStudyId; $one = ($r.status -eq 200 -and $got -eq $want -and [string]$model -eq [string]$c.payoffModel -and [string]$key -eq [string]$c.payoffKey)
        if (-not $one) { $ok = $false }
        $lines += ([string]$c.fixture + ': ' + $got + ' (Linux ' + $want + '), model ' + $model + ', derived ' + $c.derived)
        $null = Http-Post ($h.base + '/api/mw/free') '{}' 30000
      }
      Check 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' $ok ($lines -join '; ')
    } finally { Stop-Child $h.proc }
  } } catch { Add-Check 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- (a) and (b): the shipped page
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''; if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  Check 'fixes 5.21' 'the page holds the 5.21 import of the host state (EM.hostStudyId, exportForHost)' ($page.Contains('EM.hostStudyId=function') -and $page.Contains('function exportForHost(engine)') -and $page.Contains('g.exportForHost(init.engine)')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  Check 'fixes 5.21' 'the page holds the Compact warning and the Fast preset with Detailed' ($page.Contains('id="rv-compact-warning"') -and $page.Contains("fast:[1,48,'detailed',1000]") -and -not $page.Contains("fast:[1,48,'compact',1000]")) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  $page = ''
  # ---- (c) fix 4 on this PC
  $answered = $true; $a2 = $true; $a1 = $true; $a3 = $true; $info = @(); $worstA2 = 0.0; $worstGap = -1e300
  if (-not $hu) { foreach ($n in @('/api/check64 answers at every checkpoint', 'rule A2: the float32 figure within 1e-3 points of the double evaluation', 'rule A1: the interval of this PC meets the JavaScript interval recorded on Linux', 'rule A3: below 0.5 points of the pot at 1,000 iterations')) { Add-Check 'fixes 5.21' $n 'untested' 'validation\5.21\windows\hu521.json is missing or unreadable' } }
  else {
    $tol = 1e-9 * [double]$hu.P0
    foreach ($threads in @(@(1, $logical) | Sort-Object -Unique)) {
      $h = $null
      try {
        $h = Start-Host521 $threads ('hu' + $threads)
        if (-not $h.info) { $answered = $false; $info += ('' + $threads + ' threads: EightMax.exe did not answer'); continue }
        foreach ($spot in @($hu.spots)) {
          $built = Http-Post ($h.base + '/api/build') ([string]$spot.build) 120000
          if ($built.status -ne 200) { $answered = $false; $info += ([string]$spot.name + ': build ' + $built.status); continue }
          $k = 0; $maxDiff = 0.0; $build = ''; $last = $null
          foreach ($cp in @($hu.checkpoints)) {
            $null = Http-Post ($h.base + '/api/solve') ('{"maxIter":' + $cp + ',"target":0,"power":0}') 30000
            $st = $null; for ($i = 0; $i -lt 24000; $i++) { $st = Parse-Json (Http-Get ($h.base + '/api/status') 30000).body; if ($st -and $st.done -and -not $st.running) { break }; Start-Sleep -Milliseconds 25 }
            $c = Parse-Json (Http-Post ($h.base + '/api/check64') '{}' 600000).body
            $js = @($spot.js)[$k]; $k++
            if (-not $c -or -not $c.double -or [int]$c.iterations -ne [int]$cp) { $answered = $false; $info += ([string]$spot.name + ' ' + $threads + ' threads at ' + $cp + ': no double evaluation'); continue }
            $build = [string]$c.build; $last = $c
            $d2 = [math]::Abs([double]$c.float32.pct - [double]$c.double.pct); if ($d2 -gt $worstA2) { $worstA2 = $d2 }; if ($d2 -gt 1e-3) { $a2 = $false }
            $lo = [math]::Max([double]$c.double.interval[0], [double]$js.interval[0]); $hi = [math]::Min([double]$c.double.interval[1], [double]$js.interval[1]); $gap = $lo - $hi
            if ($gap -gt $worstGap) { $worstGap = $gap }; if ($gap -gt $tol) { $a1 = $false }
            $dd = [math]::Abs([double]$c.double.pct - [double]$js.pct); if ($dd -gt $maxDiff) { $maxDiff = $dd }
            if ([int]$cp -eq 1000 -and [double]$c.double.pct -ge 0.5) { $a3 = $false }
          }
          $at = ''; if ($last) { $at = '; at ' + $last.iterations + ' iterations native ' + (Num ([double]$last.double.pct)) + ', JavaScript ' + (Num ([double]@($spot.js)[-1].pct)) }
          $info += ([string]$spot.name + ', ' + $threads + ' thread(s), build ' + $build + ': largest |native - JavaScript| ' + (Num $maxDiff) + ' points' + $at)
        }
      } catch { $answered = $false; $info += ('' + $threads + ' threads: ' + $_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
      finally { if ($h) { Stop-Child $h.proc } }
    }
    Check 'fixes 5.21' '/api/check64 answers at every checkpoint' $answered ('' + @($hu.spots).Count + ' presets, checkpoints ' + (@($hu.checkpoints) -join ', ') + ', threads 1 and ' + $logical)
    Check 'fixes 5.21' 'rule A2: the float32 figure within 1e-3 points of the double evaluation' ($answered -and $a2) ('largest |float32 - double| ' + (Num $worstA2) + ' points of the pot (limit 0.001)')
    Check 'fixes 5.21' 'rule A1: the interval of this PC meets the JavaScript interval recorded on Linux' ($answered -and $a1) ('largest gap between the intervals ' + (Num $worstGap) + ' chips (negative: they overlap; limit ' + $tol + ')')
    Check 'fixes 5.21' 'rule A3: below 0.5 points of the pot at 1,000 iterations' ($answered -and $a3) 'double evaluation at 1,000 iterations, every preset and thread count'
    Add-Check 'fixes 5.21' 'heads-up solver on this PC: instruction set, threads, differences from the JavaScript core' 'info' ($info -join '; ')
  }
}

'''
assert "'''" not in section
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section 'cash 5.20' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.20 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 37 and len(set(names)) == 37, names
assert names[names.index('cash 5.20') + 1] == 'fixes 5.21' and names[names.index('fixes 5.21') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan 'fixes 5.21' '" + x + "' ") == 1 and (s.count("Check 'fixes 5.21' '" + x + "' ") + s.count("Add-Check 'fixes 5.21' '" + x + "' ")) >= 1, x
assert "$Release = '5.20'" not in s and "tool = 'validate_windows520.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows521.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.20 full launcher with the 5.21 names, then the results archive ----
b = (root / 'Run 5.20 Windows validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
nj = t.count('-5.20.json')
t = sub(t, (('validate_windows520', 'validate_windows521', 1), ('-5.20.json', '-5.21.json', nj), ('Windows-validation-5.20.txt', 'Windows-validation-5.21.txt', 3),
            ('EightMax-5.20-', 'EightMax-5.21-', 14),
            ('echo EightMax 5.20 validation on this Windows PC. Nothing is installed. This takes 60 to 140 minutes.',
             'echo EightMax 5.21: ONE validation of everything 5.11 to 5.21 changed, on this Windows PC.\n'
             'echo   It runs the fourteen self-tests of mwcli.exe ^(5.7 to 5.20^), then every section of the validation script\n'
             'echo   ^(5.11 to 5.20 and the four fixes of 5.21, the GPU sections included^), and puts every report into\n'
             'echo   EightMax-5.21-results.zip. Nothing is installed. This takes 70 to 160 minutes. Leave the PC on.', 1),
            ('Its 5.11 to 5.20 sections have not run on a physical Windows PC before this release', 'Its 5.11 to 5.21 sections have not run on a physical Windows PC before this release', 1)))
pack = '''echo.
echo Packing the reports into EightMax-5.21-results.zip ...
if exist "EightMax-5.21-results.zip" del /q "EightMax-5.21-results.zip"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$f = @(Get-ChildItem -LiteralPath . -File | Where-Object { $_.Name -like 'Windows-*-5.21.json' -or $_.Name -like 'Windows-*-5.21.txt' -or $_.Name -eq 'hardware-validation.json' } | ForEach-Object { $_.FullName }); if ($f.Count) { Compress-Archive -LiteralPath $f -DestinationPath 'EightMax-5.21-results.zip' -Force }; 'Files in the archive: ' + $f.Count"
if exist "EightMax-5.21-results.zip" (echo PLEASE SEND BACK: EightMax-5.21-results.zip ^(in this folder^), and tell me the overall exit status below.) else (echo The archive could not be written. Please send back every file named Windows-*-5.21.json and Windows-*-5.21.txt, and hardware-validation.json if it is there.)
'''
anchor = 'echo Overall exit status:'
assert t.count(anchor) == 1
t = t.replace(anchor, pack + anchor)
for x in ('validate_windows521.ps1" %*', 'Windows-validation-5.21.json', 'Windows-selftest520-5.21.json', 'EightMax-5.21-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.20.json' not in t and '5.20.txt' not in t and 'validate_windows520' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.21 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows521.ps1 (%d lines, %d sections), "Run 5.11 to 5.21 validation.bat"' % (s.count('\n'), len(names)))
