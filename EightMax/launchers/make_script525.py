#!/usr/bin/env python3
"""EightMax 5.25: writes source/tools/validate_windows525.ps1 from validate_windows524.ps1 and the ONE launcher of 5.25,
"Run 5.11 to 5.25 validation.bat", from "Run 5.11 to 5.24 validation.bat" (release-5.25/plan-5.25.json).
5.25 keeps every section of validate_windows524.ps1 (40 sections, so every check of 5.11 to 5.24) and adds one:
  "5.25"  the page shows BB in the First in row as a disabled seat with the note "BB wins if everyone folds" (item 5);
          the release folder carries WINDOWS-CI-5.24.md and DEFENDER-REPORT-5.25.md (item 6).
The Defender launcher of 5.24 ("Allow EightMax programs in Defender.bat", allow_defender524.ps1) is kept unchanged.
usage: python3 make_script525.py <tree>
Every edit asserts that its pattern is there exactly as often as expected; the script stops otherwise."""
import sys, pathlib
root = pathlib.Path(sys.argv[1]).resolve(); tools = root / 'source/tools'
raw = (tools / 'validate_windows524.ps1').read_bytes(); s = raw.decode('ascii').replace('\r\n', '\n')
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:70], s.count(a)); s = s.replace(a, b)
assert s.count('# WHAT 5.24 ADDS TO THIS SCRIPT.') == 1
head_end = s.index('# WHAT 5.24 ADDS TO THIS SCRIPT.')
s = '''# EightMax 5.25 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.25 validation.bat"   (the self-tests, then every section: 20 to 175 minutes)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\\tools\\validate_windows525.ps1 [-Focused])
#
# WHAT 5.25 ADDS TO THIS SCRIPT. Every section of validate_windows524.ps1 is kept. New in 5.25 (FINAL-REPORT-5.25.md):
#   * section "5.25":
#       first in    the page shows BB in the First in row of the preflop chart as a disabled seat with the note
#                   "BB wins if everyone folds";
#       files       the release folder carries WINDOWS-CI-5.24.md (the hosted Windows run of 5.24) and
#                   DEFENDER-REPORT-5.25.md (how to report the Defender false positive to Microsoft).
#       kits        the two measurement launchers of 5.25 and their scripts are present (kit525: the grouped rbes
#                   comparison of item 3 and the rbes uniform check of item 2); they are run by their own launchers.
#
# STATUS OF THIS SCRIPT. Its sections up to "5.24" are validate_windows524.ps1 (its sections up to "5.23" passed on
# the user's PC for 5.23; 5.24 has not run there yet). The section "5.25" ran on a hosted Windows runner only
# (WINDOWS-CI-5.25.md); it has NOT been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.25.json          Windows-validation-5.25.txt
#   -Focused      Windows-focused-validation-5.25.json  Windows-focused-validation-5.25.txt
#
''' + s[head_end:].replace('# WHAT 5.24 ADDS TO THIS SCRIPT.', '# WHAT 5.24 ADDED TO THIS SCRIPT.', 1)
rep('# STATUS OF THIS SCRIPT. Its sections up to "5.23"', '# STATUS OF validate_windows524.ps1. Its sections up to "5.23"')
rep("# -Focused runs sections 1, 2, 4, 5 and 20 to 40 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.24 added.\n",
    "#  41  5.25             the First in row shows BB disabled with its note; WINDOWS-CI-5.24.md and the Defender reporting\n"
    "#                       steps are in the release folder\n"
    "# -Focused runs sections 1, 2, 4, 5 and 20 to 41 only: the 5.10-stream trainer against the recorded states with\n# every thread count, and everything 5.11 to 5.25 added.\n")
rep("$Release = '5.24'", "$Release = '5.25'")
rep("tool = 'validate_windows524.ps1'", "tool = 'validate_windows525.ps1'")
rep("'5.22', '5.23', '5.24')", "'5.22', '5.23', '5.24', '5.25')")
rep("focused Windows validation (5.24: ", "focused Windows validation (5.25: BB in the First in row; 5.24: ")
PLANS = [('the page shows BB in the First in row as a disabled seat with the note "BB wins if everyone folds"', 'gate'),
         ('the release folder carries WINDOWS-CI-5.24.md and DEFENDER-REPORT-5.25.md', 'gate'),
         ('the measurement launchers of 5.25 and their scripts are present (kit525)', 'gate')]
anchor = "Plan '5.24' 'allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt' 'gate'\n"
rep(anchor, anchor + ''.join("Plan '5.25' '%s' '%s'\n" % (p[0].replace("'", "''"), p[1]) for p in PLANS))
section = r'''Run-Section '5.25' {
  # What 5.25 changed in the page (FINAL-REPORT-5.25.md, item 5): the First in row shows BB, disabled, with its note.
  $n1 = 'the page shows BB in the First in row as a disabled seat with the note "BB wins if everyone folds"'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = $page.Contains('id="dp-first-bb" disabled aria-disabled="true" title="BB wins if everyone folds"') -and $page.Contains('id="dp-first-bb-note">BB wins if everyone folds</span>')
    Check '5.25' $n1 $ok ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.25' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the release folder carries WINDOWS-CI-5.24.md and DEFENDER-REPORT-5.25.md'
  try {
    $a = Join-Path $Root 'WINDOWS-CI-5.24.md'; $b = Join-Path $Root 'DEFENDER-REPORT-5.25.md'
    $ok = (Test-Path -LiteralPath $a) -and (Test-Path -LiteralPath $b)
    if ($ok) { $ok = ([System.IO.File]::ReadAllText($b)).Contains('wdsi/filesubmission') }
    Check '5.25' $n2 $ok ('WINDOWS-CI-5.24.md ' + (Test-Path -LiteralPath $a) + ', DEFENDER-REPORT-5.25.md ' + (Test-Path -LiteralPath $b))
  } catch { Add-Check '5.25' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the measurement launchers of 5.25 and their scripts are present (kit525)'
  try {
    $need = @('Run 5.25 grouped rbes comparison.bat', 'Run 5.25 rbes uniform check.bat', 'source\tools\kit525\common.ps1', 'source\tools\kit525\group256.ps1', 'source\tools\kit525\uniform.ps1', 'source\tools\kit525\uniform-reference.json')
    $missing = @($need | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $specs = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\tools\kit525\specs') -Filter '*.json' -ErrorAction SilentlyContinue).Count
    Check '5.25' $n3 ($missing.Count -eq 0 -and $specs -eq 40) ('missing: ' + ($missing -join ', ') + '; specs ' + $specs + ' of 40')
  } catch { Add-Check '5.25' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

'''
c = s.index("\nRun-Section 'configuration' {") + 1; p = s.index("\nRun-Section '5.24' {") + 1
assert p < c and s[p:c].count('\nRun-Section ') == 0 and s[p:c].endswith('\n}\n\n'), 'the 5.24 section is expected right before the configuration section'
s = s[:c] + section + s[c:]
names = [l.split("'")[1] for l in s.split('\n') if l.startswith("Run-Section '")]
assert len(names) == 41 and len(set(names)) == 41, names
assert names[names.index('5.24') + 1] == '5.25' and names[names.index('5.25') + 1] == 'configuration', names
for x, _ in PLANS:
    assert s.count("Plan '5.25' '" + x.replace("'", "''") + "' ") == 1, x
assert "$Release = '5.24'" not in s and "tool = 'validate_windows524.ps1'" not in s
assert all(ord(ch) < 128 for ch in s)
crlf = b'\r\n' in raw
(tools / 'validate_windows525.ps1').write_bytes(s.replace('\n', '\r\n' if crlf else '\n').encode('ascii'))

# ---- the one launcher: the 5.24 launcher with the 5.25 names ----
b = (root / 'Run 5.11 to 5.24 validation.bat').read_bytes(); assert b'\r\n' in b and b'\n' not in b.replace(b'\r\n', b'')
t = b.decode('ascii').replace('\r\n', '\n')
def sub(t, pairs):
    for x, y, n in pairs:
        assert t.count(x) == n, (x, t.count(x), n); t = t.replace(x, y)
    return t
t = sub(t, (('validate_windows524', 'validate_windows525', 1), ('-5.24.json', '-5.25.json', t.count('-5.24.json')), ('-5.24.txt', '-5.25.txt', t.count('-5.24.txt')),
            ('EightMax-5.24-', 'EightMax-5.25-', t.count('EightMax-5.24-')), ('echo EightMax 5.24: ONE validation of everything 5.11 to 5.24 changed, on this Windows PC.', 'echo EightMax 5.25: ONE validation of everything 5.11 to 5.25 changed, on this Windows PC.', 1),
            ('echo   ^(5.11 to 5.23 and the trainer rule of 5.24, the GPU sections included^), and puts every report into', 'echo   ^(5.11 to 5.24 and the First in row of 5.25, the GPU sections included^), and puts every report into', 1),
            ('Its 5.24 section has not run on a physical Windows PC before this release', 'Its 5.24 and 5.25 sections have not run on a physical Windows PC before this release', 1)))
for x in ('validate_windows525.ps1" %*', 'Windows-validation-5.25.json', 'Windows-selftest520-5.25.json', 'EightMax-5.25-results.zip', 'Step 15 of 15: the validation script'): assert x in t, x
assert '5.24.json' not in t and '5.24.txt' not in t and 'validate_windows524' not in t and 'EightMax-5.24' not in t
assert all(ord(ch) < 128 for ch in t)
(root / 'Run 5.11 to 5.25 validation.bat').write_bytes(t.replace('\n', '\r\n').encode('ascii'))
print('written: validate_windows525.ps1 (%d lines, %d sections), "Run 5.11 to 5.25 validation.bat"' % (s.count('\n'), len(names)))
