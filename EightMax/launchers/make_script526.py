#!/usr/bin/env python3
"""EightMax 5.26: writes source/tools/validate_windows526.ps1 from validate_windows525.ps1 and the ONE launcher of 5.26,
"Run 5.11 to 5.26 validation.bat", from "Run 5.11 to 5.25 validation.bat" (release-5.26/plan-5.26.json).
5.26 keeps every section of validate_windows525.ps1 (41 sections, so every check of 5.11 to 5.25) and adds one:
  "5.26"  the page carries the read-only three-way estimate (estShare3); the chart libraries of 5.18, 5.19 and 5.20 keep
          their bytes (the 5.18 charts stay first); the PC kit of items 9 and 10 is complete and pins Node.js by SHA-256;
          the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md.
The Defender launcher of 5.24 ("Allow EightMax programs in Defender.bat", allow_defender524.ps1) is kept unchanged.
usage: python3 make_script526.py <tree>
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
raw = (tools / 'validate_windows525.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.25 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.25 ADDS TO THIS SCRIPT.')
s = """# EightMax 5.26 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.26 validation.bat"   (the self-tests, then every section: 20 to 175 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows526.ps1 [-Focused])
#
# WHAT 5.26 ADDS TO THIS SCRIPT. Every section of validate_windows525.ps1 is kept. New in 5.26 (FINAL-REPORT-5.26.md):
#   * section "5.26":
#       page        the page carries the read-only three-way estimate of the preflop charts (estShare3);
#       charts      the chart libraries of 5.18, 5.19 and 5.20 keep their bytes: the 5.18 charts stay first;
#       kit         the PC kit of items 9 and 10 ("Run 5.26 preflop fit on this PC.bat", kit526) is complete and pins
#                   Node.js by its SHA-256; it is run by its own launcher, not by this script;
#       files       the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md.
#
# STATUS OF THIS SCRIPT. Its sections up to "5.25" are validate_windows525.ps1 (they passed on the user's PC for 5.25).
# The section "5.26" ran on a hosted Windows runner only (WINDOWS-CI-5.26.md); it has NOT been executed on a physical
# Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.26.json          Windows-validation-5.26.txt
#   -Focused      Windows-focused-validation-5.26.json  Windows-focused-validation-5.26.txt
#
""" + s[head_end:].replace('# WHAT 5.25 ADDS TO THIS SCRIPT.', '# WHAT 5.25 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "5.24"', '# STATUS OF validate_windows525.ps1. Its sections up to "5.24"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 41 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.25 added.\n",
    "#  42  5.26             estShare3 in the page; the chart libraries unchanged; the PC kit of items 9 and 10; the 5.26\n"
    "#                       plan and reports in the release folder\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 42 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.26 added.\n")
rep("$Release = '5.25'", "$Release = '5.26'")
rep("tool = 'validate_windows525.ps1'", "tool = 'validate_windows526.ps1'")
rep("'5.22', '5.23', '5.24', '5.25')", "'5.22', '5.23', '5.24', '5.25', '5.26')")
rep("focused Windows validation (5.25: ", "focused Windows validation (5.26: preflop fit kit; 5.25: ")
LIBS = {'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'}
PLANS = [('the page carries the read-only three-way estimate (estShare3)', 'gate'),
         ('the chart libraries of 5.18, 5.19 and 5.20 keep their bytes (the 5.18 charts stay first)', 'gate'),
         ('the PC kit of items 9 and 10 is complete and pins Node.js by SHA-256', 'gate'),
         ('the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md', 'gate')]
anchor = "Plan '5.25' 'the measurement launchers of 5.25 and their scripts are present (kit525)' 'gate'\n"
rep(anchor, anchor + ''.join("Plan '5.26' '%s' '%s'\n" % (p[0].replace("'", "''"), p[1]) for p in PLANS))
libcheck = '; '.join("'%s' = '%s'" % kv for kv in LIBS.items())
section = r"""Run-Section '5.26' {
  # What 5.26 changed (FINAL-REPORT-5.26.md): a read-only three-way estimate in the chart model, the fitting tools and the
  # PC kit of items 9 and 10. The charts shown first are the 5.18 charts, byte for byte.
  $n1 = 'the page carries the read-only three-way estimate (estShare3)'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.26' $n1 ($page.Contains('function estShare3(id, reach)') -and $page.Contains('estShare, estShare3, setSolved')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.26' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes (the 5.18 charts stay first)'
  try {
    $want = @{ LIBCHECK }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.26' $n2 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.26' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the PC kit of items 9 and 10 is complete and pins Node.js by SHA-256'
  try {
    $need = @('Run 5.26 preflop fit on this PC.bat', 'source\tools\pf526.js', 'source\tools\pc526.js', 'source\tools\kit526\run.ps1', 'source\tools\kit526\flops-check.json', 'source\tools\kit526\benchmark-compare.json')
    $missing = @($need | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $ok = $missing.Count -eq 0
    if ($ok) {
      $ps = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit526\run.ps1'))
      $fl = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit526\flops-check.json'))
      $ok = $ps.Contains('4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3') -and ([regex]::Matches($fl, '"[2-9TJQKA][shdc][2-9TJQKA][shdc][2-9TJQKA][shdc]"').Count -eq 164)
    }
    Check '5.26' $n3 $ok ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.26' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md'
  try {
    $missing = @(@('plan-5.26.json', 'CONVERGENCE-5.26.md', 'WINDOWS-CI-5.25.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.26' $n4 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.26' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

""".replace('LIBCHECK', libcheck)
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section '5.25' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.25 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 42 and len(set(names)) == 42, names
assert names[names.index('5.25') + 1] == '5.26' and names[names.index('5.26') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.26' '" + x.replace("'", "''") + "' ") == 1, x
assert "$Release = '5.25'" not in s and "tool = 'validate_windows525.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows526.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.25 launcher with the 5.26 names ----
b = (root / 'Run 5.11 to 5.25 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows525', 'validate_windows526', 1), ('-5.25.json', '-5.26.json', t.count('-5.25.json')), ('-5.25.txt', '-5.26.txt', t.count('-5.25.txt')),
            ('EightMax-5.25-', 'EightMax-5.26-', t.count('EightMax-5.25-')), ('echo EightMax 5.25: ONE validation of everything 5.11 to 5.25 changed, on this Windows PC.', 'echo EightMax 5.26: ONE validation of everything 5.11 to 5.26 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.24 and the First in row of 5.25, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.25 and the preflop-fit files of 5.26, the GPU sections included^), and puts every report into', 1),
            ('Its 5.24 and 5.25 sections have not run on a physical Windows PC before this release', 'Its 5.26 section has not run on a physical Windows PC before this release', 1)))
for x in ('validate_windows526.ps1" %*', 'Windows-validation-5.26.json', 'Windows-selftest520-5.26.json', 'EightMax-5.26-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.25.json' not in t and '5.25.txt' not in t and 'validate_windows525' not in t and 'EightMax-5.25' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.26 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows526.ps1 (%d lines, %d sections), "Run 5.11 to 5.26 validation.bat"' % (s.count('\n'), len(names)))
