# EightMax 5.33 (plan-5.33.json validationLauncher): is a long PC launcher of EightMax running on this PC?
# The long launchers are Stage A and the three-way test of 5.32 (in any folder: the 5.32 folder or this one) and round 2 of
# 5.33. They are found by the command line of their processes (Win32_Process): the runner (pc532a.js, pc532t.js, pc533r.js)
# or the launcher's PowerShell script (kit532a\run.ps1, kit532t\run.ps1, kit533r\run.ps1).
#   dot-sourced:  . .\pcbusy533.ps1; $runs = Get-EightMaxPcRuns     ($null when the processes cannot be listed)
#   as a check:   pcbusy533.ps1 -Check -Who 'the 5.33 validation'   exit 3 with the reason if one runs, else exit 0
param([switch]$Check, [string]$Who = 'this launcher')
function Get-EightMaxPcRuns {
  $pat = '(pc532a\.js|pc532t\.js|pc533r\.js|kit532a[\\/]run\.ps1|kit532t[\\/]run\.ps1|kit533r[\\/]run\.ps1)'
  try { $all = @(Get-CimInstance -ClassName Win32_Process -ErrorAction Stop) } catch { try { $all = @(Get-WmiObject -Class Win32_Process -ErrorAction Stop) } catch { return $null } }
  $out = @()
  foreach ($p in $all) {
    $c = [string]$p.CommandLine
    if (-not $c -or [int]$p.ProcessId -eq $PID -or $c -notmatch $pat) { continue }
    $what = 'round 2 of 5.33'; if ($c -match 'pc532a|kit532a') { $what = 'Stage A of 5.32' } elseif ($c -match 'pc532t|kit532t') { $what = 'the three-way test of 5.32' }
    $out += [pscustomobject]@{ pid = [int]$p.ProcessId; what = $what }
  }
  return ,$out
}
if ($Check) {
  $r = Get-EightMaxPcRuns
  if ($null -eq $r) { Write-Host 'NOTE: the running programs could not be listed (Win32_Process), so it was not checked whether a long EightMax PC launcher runs. Going on.'; exit 0 }
  if (@($r).Count) {
    $names = @($r | ForEach-Object { $_.what } | Sort-Object -Unique) -join ' and '
    Write-Host ''
    Write-Host ('REFUSED: ' + $Who + ' does not run while ' + $names + ' runs (process ' + (@($r | ForEach-Object { $_.pid }) -join ', ') + ').')
    Write-Host 'That run uses most of the processors and of the memory for many hours; running both at once could make it run out of'
    Write-Host 'memory and would slow both. Start this one after it has finished or after it was closed (it can be resumed later).'
    exit 3
  }
  exit 0
}
