#!/usr/bin/env python3
"""EightMax 5.27: writes source/tools/validate_windows527.ps1 from validate_windows526.ps1 and the ONE launcher of 5.27,
"Run 5.11 to 5.27 validation.bat", from "Run 5.11 to 5.26 validation.bat" (release-5.27/plan-5.27.json).
5.27 keeps every section of validate_windows526.ps1 (42 sections, so every check of 5.11 to 5.26) and adds one:
  "5.27"  mwcli.exe refuses a postflop cash study with unequal earlier contributions written without potInputs, with the
          reason, and trains the same study written by 5.27 (item 16); the page writes potInputs and carries the
          measurement model cash-5.27-sl-v1; the chart libraries of 5.18, 5.19 and 5.20 keep their bytes; the PC kit of
          items 12 and 14 is complete; the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md.

usage: python3 make_script527.py <tree>
"""
import sys, pathlib
root = pathlib.Path(sys.argv[1]); tools = root / 'source' / 'tools'
raw = (tools / 'validate_windows526.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(x, y):
    global s
    assert s.count(x) == 1, (x, s.count(x)); s = s.replace(x, y)
assert s.count('# WHAT 5.26 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.26 ADDS TO THIS SCRIPT.')
s = """# EightMax 5.27 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.27 validation.bat"   (the self-tests, then every section: 20 to 175 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows527.ps1 [-Focused])
#
# WHAT 5.27 ADDS TO THIS SCRIPT. Every section of validate_windows526.ps1 is kept. New in 5.27 (FINAL-REPORT-5.27.md):
#   * section "5.27":
#       pot check   mwcli.exe refuses validation\\5.27\\windows\\i16\\old.json (a raked three-seat river study with unequal
#                   earlier contributions, written without potInputs) with the reason, writes no state, and trains
#                   new.json (the same study written by 5.27, with potInputs);
#       page        the page writes potInputs and carries the measurement model cash-5.27-sl-v1 (not used by any chart);
#       charts      the chart libraries of 5.18, 5.19 and 5.20 keep their bytes;
#       kit         the PC kit of items 12 and 14 ("Run 5.27 cash checks on this PC.bat", kit527) is complete and pins
#                   Node.js by its SHA-256; it is run by its own launcher, not by this script;
#       files       the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md.
#
# STATUS OF THIS SCRIPT. Its sections up to "5.26" are validate_windows526.ps1. The section "5.27" ran on a hosted
# Windows runner only (WINDOWS-CI-5.27.md); it has NOT been executed on a physical Windows PC.
#
# Reports (in the release folder, or in -OutDir):
#   full run      Windows-validation-5.27.json          Windows-validation-5.27.txt
#   -Focused      Windows-focused-validation-5.27.json  Windows-focused-validation-5.27.txt
#
""" + s[head_end:].replace('# WHAT 5.26 ADDS TO THIS SCRIPT.', '# WHAT 5.26 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "5.25"', '# STATUS OF validate_windows526.ps1. Its sections up to "5.25"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 42 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.26 added.\n",
    "#  43  5.27             the pot check of item 16 with mwcli.exe; potInputs and cash-5.27-sl-v1 in the page; the chart\n"
    "#                       libraries unchanged; the PC kit of items 12 and 14; the 5.27 plan and reports\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 43 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.27 added.\n")
rep("$Release = '5.26'", "$Release = '5.27'")
rep("tool = 'validate_windows526.ps1'", "tool = 'validate_windows527.ps1'")
rep("'5.22', '5.23', '5.24', '5.25', '5.26')", "'5.22', '5.23', '5.24', '5.25', '5.26', '5.27')")
rep("focused Windows validation (5.26: ", "focused Windows validation (5.27: cash pot check and kit; 5.26: ")
LIBS = {'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'}
PLANS = [('mwcli.exe refuses a cash study with unequal earlier contributions written without potInputs, with the reason, and trains it with potInputs', 'gate'),
         ('the page writes potInputs and carries the measurement model cash-5.27-sl-v1', 'gate'),
         ('the chart libraries of 5.18, 5.19 and 5.20 keep their bytes', 'gate'),
         ('the PC kit of items 12 and 14 is complete and pins Node.js by SHA-256', 'gate'),
         ('the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md', 'gate')]
anchor = "Plan '5.26' 'the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md' 'gate'\n"
rep(anchor, anchor + ''.join("Plan '5.27' '%s' '%s'\n" % (p[0].replace("'", "''"), p[1]) for p in PLANS))
libcheck = '; '.join("'%s' = '%s'" % kv for kv in LIBS.items())
section = r"""Run-Section '5.27' {
  # What 5.27 changed (FINAL-REPORT-5.27.md): the native pot check of postflop cash studies with unequal earlier
  # contributions (item 16), a measurement-only chart model, and the PC kit of items 12 and 14.
  $n1 = 'mwcli.exe refuses a cash study with unequal earlier contributions written without potInputs, with the reason, and trains it with potInputs'
  try {
    $dir = Join-Path $Root 'validation\5.27\windows\i16'; $o1 = Join-Path $work 'i16-old.state'; $o2 = Join-Path $work 'i16-new.state'
    Remove-Item -LiteralPath $o1, $o2 -Force -ErrorAction SilentlyContinue
    $r1 = Invoke-Exe $mwcli @((Join-Path $dir 'old.json'), '20', '1', $o1, '1024') @{} 300
    $r2 = Invoke-Exe $mwcli @((Join-Path $dir 'new.json'), '20', '1', $o2, '1024') @{} 300
    $ok = ($r1.exit -eq 1) -and (($r1.err + $r1.out).Contains('the earlier contributions are not in the spec (written before 5.27)')) -and (-not (Test-Path -LiteralPath $o1)) -and ($r2.exit -eq 0) -and (Test-Path -LiteralPath $o2)
    Check '5.27' $n1 $ok ('old.json exit ' + $r1.exit + ', new.json exit ' + $r2.exit + '; ' + ($r1.err.Trim() -replace '\s+', ' '))
  } catch { Add-Check '5.27' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the page writes potInputs and carries the measurement model cash-5.27-sl-v1'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.27' $n2 ($page.Contains('spec.potInputs={prior:rules.prior.slice()') -and $page.Contains("const MODEL27SL = 'cash-5.27-sl-v1'")) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.27' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes'
  try {
    $want = @{ LIBCHECK }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.27' $n3 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.27' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the PC kit of items 12 and 14 is complete and pins Node.js by SHA-256'
  try {
    $need = @('Run 5.27 cash checks on this PC.bat', 'source\tools\pf527.js', 'source\tools\pc527.js', 'source\tools\kit527\run.ps1', 'source\tools\kit527\refs.json', 'source\tools\kit527\flops.json', 'validation\5.27\c14\rghuflop-rungs.sh')
    $missing = @($need | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $ok = $missing.Count -eq 0
    if ($ok) {
      $ps = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit527\run.ps1'))
      $fl = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit527\flops.json'))
      $ok = $ps.Contains('4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3') -and ([regex]::Matches($fl, '"text":"[2-9TJQKA][shdc][2-9TJQKA][shdc][2-9TJQKA][shdc]"').Count -eq 164)
    }
    Check '5.27' $n4 $ok ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.27' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md'
  try {
    $missing = @(@('plan-5.27.json', 'CONVERGENCE-5.27.md', 'WINDOWS-CI-5.26.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.27' $n5 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.27' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

""".replace('LIBCHECK', libcheck)
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section '5.26' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.26 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 43 and len(set(names)) == 43, names
assert names[names.index('5.26') + 1] == '5.27' and names[names.index('5.27') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.27' '" + x.replace("'", "''") + "' ") == 1, x
assert "$Release = '5.26'" not in s and "tool = 'validate_windows526.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows527.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.26 launcher with the 5.27 names ----
b = (root / 'Run 5.11 to 5.26 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows526', 'validate_windows527', 1), ('-5.26.json', '-5.27.json', t.count('-5.26.json')), ('-5.26.txt', '-5.27.txt', t.count('-5.26.txt')),
            ('EightMax-5.26-', 'EightMax-5.27-', t.count('EightMax-5.26-')), ('echo EightMax 5.26: ONE validation of everything 5.11 to 5.26 changed, on this Windows PC.', 'echo EightMax 5.27: ONE validation of everything 5.11 to 5.27 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.25 and the preflop-fit files of 5.26, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.26 and the cash pot check of 5.27, the GPU sections included^), and puts every report into', 1),
            ('Its 5.26 section has not run on a physical Windows PC before this release', 'Its 5.27 section has not run on a physical Windows PC before this release', 1)))
for x in ('validate_windows527.ps1" %*', 'Windows-validation-5.27.json', 'Windows-selftest520-5.27.json', 'EightMax-5.27-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.26.json' not in t and '5.26.txt' not in t and 'validate_windows526' not in t and 'EightMax-5.26' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.27 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows527.ps1 (%d lines, %d sections), "Run 5.11 to 5.27 validation.bat"' % (s.count('\n'), len(names)))
