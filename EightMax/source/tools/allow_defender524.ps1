# EightMax 5.24: let Microsoft Defender run the four programs of this release.
# On the user's PC Defender quarantined 5.22's mwcli.exe (Trojan:Win32/Wacatac.C!ml) and 5.23's eqtime.exe: machine-
# learning detections of unsigned programs built from this source (release-5.23/RESULTS-YOUR-PC-5.23.md).
#
#   "Allow EightMax programs in Defender.bat"  runs this script as administrator (Windows asks once).
#   powershell -File source\tools\allow_defender524.ps1 -CheckOnly   only compares the four programs with SHA256SUMS.txt
#                                                                       (no administrator, nothing changed).
#
# For each of EightMax.exe, mwcli.exe, eqtime.exe and gpustress.exe of the release folder, and nothing else:
#   1. add a Defender exclusion for that one file;
#   2. if the file is missing, restore it from quarantine (by its path, then by the names of the detections recorded
#      for it, then by the name of the 5.22 detection);
#   3. compare its SHA-256 with the line of SHA256SUMS.txt (the checksums of this release, written when it was
#      packaged); a file that does not match loses its exclusion again and must not be run.
# No checksum is written into this script, so it does not depend on the build it ships with.
# Exit: 0 every program is the release's file; 2 a program is missing; 3 a program does not match; 4 an error
#       (SHA256SUMS.txt missing or unreadable, or a Defender command failed).
param([switch]$CheckOnly, [string]$Root = '')
$ErrorActionPreference = 'Stop'
if (-not $Root) { $Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot) }
$programs = @('EightMax.exe', 'mwcli.exe', 'eqtime.exe', 'gpustress.exe')
$mp = ''
if ($env:ProgramFiles) { $mp = Join-Path $env:ProgramFiles 'Windows Defender\MpCmdRun.exe' }
$rc = 0
try {
  $sumsFile = Join-Path $Root 'SHA256SUMS.txt'
  if (-not (Test-Path -LiteralPath $sumsFile)) { "SHA256SUMS.txt is not in $Root. Run this from the EightMax folder of the release."; exit 4 }
  $want = @{}
  foreach ($line in [System.IO.File]::ReadAllLines($sumsFile)) {
    if ($line -match '^([0-9a-f]{64})  (\S.*)$') { $want[$Matches[2]] = $Matches[1] }
  }
  foreach ($name in $programs) {
    if (-not $want.ContainsKey($name)) { "SHA256SUMS.txt has no line for $name."; exit 4 }
  }
  if ($CheckOnly) { 'Check only: nothing is changed in Defender.' } else { 'Adding one Defender exclusion per program of ' + $Root }
  $matched = 0
  foreach ($name in $programs) {
    $exe = Join-Path $Root $name
    if (-not $CheckOnly) {
      Add-MpPreference -ExclusionPath $exe
      "${name}: exclusion added for this one file"
      if (-not (Test-Path -LiteralPath $exe)) {
        "${name}: missing; restoring it from quarantine ..."
        $found = @()
        try {
          foreach ($d in @(Get-MpThreatDetection)) {
            if (@($d.Resources) -match [regex]::Escape($name)) {
              $t = Get-MpThreat -ThreatID $d.ThreatID -ErrorAction SilentlyContinue
              if ($t) { $found += [string]$t.ThreatName }
            }
          }
        } catch { }
        $found = @($found | Select-Object -Unique)
        if ($found.Count) { "${name}: detections recorded for it: " + ($found -join ', ') }
        if ($mp -and (Test-Path -LiteralPath $mp)) {
          & $mp -Restore -FilePath $exe | Out-Host
          if (-not (Test-Path -LiteralPath $exe)) { foreach ($n in $found) { & $mp -Restore -Name $n -All | Out-Host } }
          if (-not (Test-Path -LiteralPath $exe)) { & $mp -Restore -Name 'Trojan:Win32/Wacatac.C!ml' -All | Out-Host }
        } else { "${name}: $mp was not found; nothing restored" }
      }
    }
    if (-not (Test-Path -LiteralPath $exe)) {
      "${name}: MISSING. Extract it again from the release archive into this folder, then run this again."
      if ($rc -eq 0) { $rc = 2 }; continue
    }
    $h = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLower()
    if ($h -ne $want[$name]) {
      if (-not $CheckOnly) { Remove-MpPreference -ExclusionPath $exe; "${name}: the exclusion was removed again." }
      "${name}: does NOT match SHA256SUMS.txt (SHA-256 $h, expected $($want[$name])). Do not run it."
      $rc = 3; continue
    }
    $matched++
    "${name}: the file of this release (SHA-256 $h)"
  }
  "$matched of $($programs.Count) programs match SHA256SUMS.txt"
  exit $rc
} catch {
  "Failed: $($_.Exception.Message)"
  exit 4
}
