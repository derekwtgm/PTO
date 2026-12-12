# EightMax 5.28 (plan-5.28.json item 5): the thread limit of the long launchers.
#
# The limit is read, in this order, from:
#   1. -Threads N or -Threads all (the launcher's command line, e.g.  "Run 5.27 cash checks on this PC.bat" -Threads 8)
#   2. the environment variable EIGHTMAX_THREADS
#   3. the file threads.txt beside the launchers (the release folder): one line, a number or the word all
# Default: half of the logical processors, rounded down, at least 1 (12 on a 24-thread processor).
#
# The limit is applied by giving this PowerShell process a processor affinity of the first N logical processors; every
# program it starts (node.exe, mwcli.exe, eqtime.exe) inherits it, so together they never run on more than N logical
# processors. EIGHTMAX_THREADS is set to N for them, and the kits size the number of solves or runs at a time and the
# threads of each from it. The limit changes how many run at once and where, not what is computed.
#
# This file holds the functions only (no param block, so that dot-sourcing it changes no variable of the caller):
#   dot-sourced by a kit:  . (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1'); $limit = Set-EightMaxThreadLimit $Threads
# The eqtime.exe launchers start eqtime.exe from cmd with the affinity and --jobs that tools\threadlimit.ps1 prints;
# for them the limit comes from EIGHTMAX_THREADS or threads.txt (no -Threads on their command line).

$script:EightMaxRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path   # the release folder (source\tools\..\..)

function Get-EightMaxThreadLimit([string]$Value) {
  $total = [Environment]::ProcessorCount
  $source = 'default (half of the logical processors)'; $text = ''
  if ($Value -and $Value.Trim()) { $text = $Value.Trim(); $source = 'the command line (-Threads)' }
  elseif ($env:EIGHTMAX_THREADS -and $env:EIGHTMAX_THREADS.Trim()) { $text = $env:EIGHTMAX_THREADS.Trim(); $source = 'the environment variable EIGHTMAX_THREADS' }
  else {
    $f = Join-Path $script:EightMaxRoot 'threads.txt'
    if (Test-Path -LiteralPath $f) { $line = @(Get-Content -LiteralPath $f | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith('#') })[0]; if ($line) { $text = $line.Trim(); $source = 'threads.txt' } }
  }
  if (-not $text) { $n = [math]::Max(1, [math]::Floor($total / 2)) }
  elseif ($text -ieq 'all') { $n = $total }
  elseif ($text -match '^[0-9]+$' -and [int64]$text -ge 1) { $n = [int][math]::Min([int64]$text, $total) }
  else { throw ('The thread limit from ' + $source + ' is "' + $text + '": give a whole number from 1 to ' + $total + ', or all') }
  if ($n -gt 64) { $n = 64 }   # one processor group
  return [pscustomobject]@{ Limit = [int]$n; Total = $total; Source = $source }
}

function Set-EightMaxThreadLimit([string]$Value) {
  $t = Get-EightMaxThreadLimit $Value
  $env:EIGHTMAX_THREADS = [string]$t.Limit
  if ($t.Limit -lt $t.Total) {
    $mask = [int64]0; for ($i = 0; $i -lt $t.Limit; $i++) { $mask = $mask -bor ([int64]1 -shl $i) }
    $p = [System.Diagnostics.Process]::GetCurrentProcess(); $p.ProcessorAffinity = [IntPtr]$mask
  }
  Write-Host ('Thread limit: ' + $t.Limit + ' of ' + $t.Total + ' logical processors, from ' + $t.Source + '. To change it, put a number or the word all in threads.txt beside the launcher, or start the launcher with -Threads N.')
  return $t.Limit
}
