#!/usr/bin/env python3
"""EightMax 5.29: writes source/tools/validate_windows529.ps1 from validate_windows528.ps1 and the ONE launcher of 5.29,
"Run 5.11 to 5.29 validation.bat", from "Run 5.11 to 5.28 validation.bat" (release-5.29/plan-5.29.json).
5.29 keeps every section of validate_windows528.ps1 (44 sections, so every check of 5.11 to 5.28) and adds one:
  "5.29"  mwcli.exe trains one three-way flop of the 5.29 kit (validation/5.29/windows/three) and gives the per-hand values
          of the first seat to act (item 7); the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (items 8
          and 9); the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes; the PC kit of items 7 to 9 is complete
          and pins Node.js by SHA-256; the release folder carries the 5.29 plan and reports.
The launcher keeps the thread limit of 5.28 (it starts itself again inside it).

usage: python3 make_script529.py <tree>
"""
import sys, pathlib
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
s = (tools / 'validate_windows528.ps1').read_bytes().decode('ascii')
def rep(x, y):
    global s
    assert s.count(x) == 1, (x[:80], s.count(x)); s = s.replace(x, y)
HEAD529 = '# WHAT 5.29 ADDS TO THIS SCRIPT. Every section of validate_windows528.ps1 is kept. New in 5.29 (FINAL-REPORT-5.29.md):\n#   * section "5.29":\n#       three       mwcli.exe trains validation\\5.29\\windows\\three\\spec.json (pot 1 of plan item 7, \'CO Raise 2, SB Call\n#                   1.5, BB Call 1\' of the six-max 25 bb chart, on the first flop of set F) and gives the per-hand values\n#                   of the first seat to act (the measurement of the 5.29 kit, at a tiny budget); with the per-deal\n#                   action streams of amendment 1 it trains the same state on 1 and on 2 threads;\n#       page        the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (the 5.18 charts stay first);\n#       charts      the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes;\n#       kit         the PC kit of items 7 to 9 is complete (the 64 flops of the plan, the launcher) and pins Node.js by\n#                   SHA-256;\n#       files       the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md.\n#\n# STATUS OF THIS SCRIPT. Its sections up to "5.28" are validate_windows528.ps1. The section "5.29" ran on a hosted\n# Windows runner only (WINDOWS-CI-5.29.md); it has NOT been executed on a physical Windows PC.\n#\n# Reports (in the release folder, or in -OutDir):\n#   full run      Windows-validation-5.29.json          Windows-validation-5.29.txt\n#   -Focused      Windows-focused-validation-5.29.json  Windows-focused-validation-5.29.txt\n#\n'
SECTION529 = '\nRun-Section \'5.29\' {\n  # What 5.29 changed (FINAL-REPORT-5.29.md): the chart model pf-5.29-3w-v1 (one correction in three-way pots, item 8; no\n  # library of it is shipped until the PC results return) and the PC kit of the three-way measurement (items 7 to 9).\n  $n1 = \'mwcli.exe trains a three-way flop of the 5.29 kit and gives the per-hand values of the first seat to act\'\n  try {\n    $spec = Join-Path $Root \'validation\\5.29\\windows\\three\\spec.json\'; $req = Join-Path $Root \'validation\\5.29\\windows\\three\\req.json\'; $o1 = Join-Path $work \'three.state\'\n    Remove-Item -LiteralPath $o1 -Force -ErrorAction SilentlyContinue\n    $r1 = Invoke-Exe $mwcli @($spec, \'2000\', \'1\', $o1, \'512\') @{ EIGHTMAX_THREAD_CHOICE = \'fixed\' } 900\n    $o2 = Join-Path $work \'three2.state\'; Remove-Item -LiteralPath $o2 -Force -ErrorAction SilentlyContinue\n    $r3 = Invoke-Exe $mwcli @($spec, \'2000\', \'2\', $o2, \'512\') @{ EIGHTMAX_THREAD_CHOICE = \'fixed\' } 900\n    $same = (Test-Path -LiteralPath $o1) -and (Test-Path -LiteralPath $o2) -and ((Get-FileHash -Algorithm SHA256 -LiteralPath $o1).Hash -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $o2).Hash)\n    $magic = \'\'; if (Test-Path -LiteralPath $o1) { $b = [System.IO.File]::ReadAllBytes($o1); $magic = [System.Text.Encoding]::ASCII.GetString($b, 0, 4) }\n    $r2 = Invoke-Exe $mwcli @(\'--ev\', $spec, $o1, $req, \'512\') @{} 900\n    $ev = $null; try { $ev = $r2.out | ConvertFrom-Json } catch { }\n    $hands = @(); if ($ev) { $hands = @($ev.hands) }\n    $finite = @($hands | Where-Object { $_.mixed -ne $null -and -not [double]::IsNaN([double]$_.mixed) }).Count\n    $ok = ($r1.exit -eq 0) -and ($magic -eq \'EMMW\') -and $r1.out.Contains(\'"trainingDeals":64000\') -and ($r3.exit -eq 0) -and $same -and ($r2.exit -eq 0) -and $ev -and ([string]$ev.status -eq \'completed\') -and ($hands.Count -eq 4) -and ($finite -eq 4)\n    $first = \'\'; if ($hands.Count -gt 0) { $first = \'first hand \' + (@($hands[0].cards) -join \',\') + \' mixed \' + [string]$hands[0].mixed }\n    Check \'5.29\' $n1 $ok (\'train exit \' + $r1.exit + \', state \' + $magic + \'; on 2 threads exit \' + $r3.exit + \', the same state: \' + $same + \'; ev exit \' + $r2.exit + \', status \' + $(if ($ev) { [string]$ev.status } else { \'unreadable\' }) + \', \' + $hands.Count + \' hands; \' + $first + \'; \' + (($r1.err + \' \' + $r2.err).Trim() -replace \'\\s+\', \' \'))\n  } catch { Add-Check \'5.29\' $n1 \'failed\' ($_.Exception.Message + \' (line \' + $_.InvocationInfo.ScriptLineNumber + \')\') }\n  $n2 = \'the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (the 5.18 charts stay first)\'\n  try {\n    $page = [System.IO.File]::ReadAllText((Join-Path $Root \'EightMax-Offline.html\'))\n    Check \'5.29\' $n2 ($page.Contains("const MODEL29 = \'pf-5.29-3w-v1\'") -and $page.Contains(\'EM.DEEP_LIB = \') -and $page.Contains(\'EM.DEEP_LIB6 = \') -and -not $page.Contains(\'EM.DEEP_LIB529\')) (\'EightMax-Offline.html: \' + $page.Length + \' characters\')\n  } catch { Add-Check \'5.29\' $n2 \'failed\' ($_.Exception.Message + \' (line \' + $_.InvocationInfo.ScriptLineNumber + \')\') }\n  $n3 = \'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes\'\n  try {\n    $want = @{ \'lib_deeplib.js\' = \'310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383\'; \'lib_deeplib6.js\' = \'3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65\'; \'lib_deeplib519.js\' = \'952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582\'; \'lib_deeplib520.js\' = \'901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce\'; \'lib_deeplib528.js\' = \'563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928\' }\n    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root (\'source\\web\\\' + $_))).Hash.ToLower() -ne $want[$_] })\n    Check \'5.29\' $n3 ($bad.Count -eq 0) (\'changed: \' + ($bad -join \', \'))\n  } catch { Add-Check \'5.29\' $n3 \'failed\' ($_.Exception.Message + \' (line \' + $_.InvocationInfo.ScriptLineNumber + \')\') }\n  $n4 = \'the PC kit of items 7 to 9 is complete and pins Node.js by SHA-256\'\n  try {\n    $files = @(\'Run 5.29 three-way check on this PC.bat\', \'source\\tools\\kit529\\run.ps1\', \'source\\tools\\kit529\\flops.json\', \'source\\tools\\pc529.js\', \'source\\tools\\pf529.js\', \'source\\tools\\pf519.js\', \'source\\tools\\threadlimit-lib.ps1\', \'plan-5.29.json\')\n    $missing = @($files | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })\n    $run = [System.IO.File]::ReadAllText((Join-Path $Root \'source\\tools\\kit529\\run.ps1\'))\n    $fl = Read-Json (Join-Path $Root \'source\\tools\\kit529\\flops.json\'); $flops = @(); if ($fl) { $flops = @($fl.flops) }\n    $nF = @($flops | Where-Object { $_.set -eq \'F\' }).Count; $nH = @($flops | Where-Object { $_.set -eq \'H\' }).Count; $distinct = @($flops | ForEach-Object { $_.text } | Sort-Object -Unique).Count\n    $ok = ($missing.Count -eq 0) -and $run.Contains(\'4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3\') -and $run.Contains(\'pc529.js\') -and ($nF -eq 32) -and ($nH -eq 32) -and ($distinct -eq 64) -and ([int]$fl.seed -eq 5290001)\n    Check \'5.29\' $n4 $ok (\'missing: \' + ($missing -join \', \') + \'; flops F \' + $nF + \', H \' + $nH + \', distinct \' + $distinct)\n  } catch { Add-Check \'5.29\' $n4 \'failed\' ($_.Exception.Message + \' (line \' + $_.InvocationInfo.ScriptLineNumber + \')\') }\n  $n5 = \'the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md\'\n  try {\n    $missing = @(@(\'plan-5.29.json\', \'CONVERGENCE-5.29.md\', \'WINDOWS-CI-5.28.md\') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })\n    Check \'5.29\' $n5 ($missing.Count -eq 0) (\'missing: \' + ($missing -join \', \'))\n  } catch { Add-Check \'5.29\' $n5 \'failed\' ($_.Exception.Message + \' (line \' + $_.InvocationInfo.ScriptLineNumber + \')\') }\n}\n'
PLAN529 = "Plan '5.29' 'mwcli.exe trains a three-way flop of the 5.29 kit and gives the per-hand values of the first seat to act' 'gate'\nPlan '5.29' 'the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (the 5.18 charts stay first)' 'gate'\nPlan '5.29' 'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes' 'gate'\nPlan '5.29' 'the PC kit of items 7 to 9 is complete and pins Node.js by SHA-256' 'gate'\nPlan '5.29' 'the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md' 'gate'\n"
rep("""# EightMax 5.28 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.28 validation.bat"   (the self-tests, then every section: 20 to 175 minutes,
#   longer within a thread limit)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows528.ps1 [-Focused])
#
# WHAT 5.28 ADDS TO THIS SCRIPT.""", """# EightMax 5.29 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.29 validation.bat"   (the self-tests, then every section: 20 to 175 minutes,
#   longer within a thread limit)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows529.ps1 [-Focused])
#
""" + HEAD529 + "# WHAT 5.28 ADDED TO THIS SCRIPT.")
rep("""# STATUS OF THIS SCRIPT. Its sections up to "5.27" are validate_windows527.ps1. The section "5.28" ran on a hosted
# Windows runner only (WINDOWS-CI-5.28.md); it has NOT been executed on a physical Windows PC.
#
# Reports (in the release folder, or in -OutDir):
#   full run      Windows-validation-5.28.json          Windows-validation-5.28.txt
#   -Focused      Windows-focused-validation-5.28.json  Windows-focused-validation-5.28.txt
#
""", """# (5.28 ran on a hosted Windows runner, WINDOWS-CI-5.28.md, and on the user's PC: 525 passed, 0 failed, 0 untested.)
#
""")
rep("""#  44  5.28             rbes trains the page's raked heads-up flop study; the trainer rule and cash-5.28-pt-v1 in the
#                       page; the chart libraries; the thread limit; the 5.28 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 44 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.28 added.""", """#  44  5.28             rbes trains the page's raked heads-up flop study; the trainer rule and cash-5.28-pt-v1 in the
#                       page; the chart libraries; the thread limit; the 5.28 plan and reports
#  45  5.29             one three-way flop of the 5.29 kit trained by mwcli.exe with per-hand values; pf-5.29-3w-v1 in
#                       the page; the chart libraries; the PC kit of items 7 to 9; the 5.29 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 45 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.29 added.""")
rep("$Release = '5.28'", "$Release = '5.29'")
rep("tool = 'validate_windows528.ps1'", "tool = 'validate_windows529.ps1'")
rep("'5.26', '5.27', '5.28')\n", "'5.26', '5.27', '5.28', '5.29')\n")
rep("focused Windows validation (5.28: raked flop rbes,", "focused Windows validation (5.29: pf-5.29-3w-v1 and the three-way kit; 5.28: raked flop rbes,")
rep("Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'", PLAN529 + "Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'")
rep("\nRun-Section 'configuration' {", SECTION529 + "\nRun-Section 'configuration' {")
assert all(ord(c) < 128 for c in s)
(tools / 'validate_windows529.ps1').write_bytes(s.encode('ascii'))
# the launcher: the 5.28 one with the 5.29 names; the thread limit stays the rule of plan-5.28.json item 5
b = (root / 'Run 5.11 to 5.28 validation.bat').read_bytes().decode('latin1'); assert '\r\n' in b
b = b.replace('5.28', '5.29').replace('validate_windows528.ps1', 'validate_windows529.ps1')
for x, y in [('rem 5.29 (plan-5.29.json item 5): the whole run', 'rem 5.28 (plan-5.28.json item 5): the whole run'),
             ('set EIGHTMAX_THREADS.  [plan-5.29.json item 5]', 'set EIGHTMAX_THREADS.  [plan-5.28.json item 5]'),
             ('^(5.11 to 5.27 and the raked-flop trainer, chart model and thread limit of 5.29, the GPU sections included^)', '^(5.11 to 5.28 and the three-way chart model and PC kit of 5.29, the GPU sections included^)')]:
    assert b.count(x) == 1, x; b = b.replace(x, y)
(root / 'Run 5.11 to 5.29 validation.bat').write_bytes(b.encode('latin1'))
print('wrote validate_windows529.ps1 and Run 5.11 to 5.29 validation.bat')
