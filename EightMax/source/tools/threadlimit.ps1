# EightMax 5.28 (plan-5.28.json item 5): the thread limit for the eqtime.exe launchers, which start eqtime.exe from
# cmd (their arguments never pass through PowerShell). The limit is read as tools\threadlimit-lib.ps1 says (the
# environment variable EIGHTMAX_THREADS, then threads.txt beside the launchers, then half of the logical processors).
# Prints one line for the launcher to read:
#   EMLIMIT <affinity mask in hex> <limit N> <logical processors> <eqtime jobs J>
#   J = max(1, min(6, floor(N / 4))), eqtime's own rule with N for the processor count
# or, when the limit is not valid:
#   EMERROR <reason>
# The launcher then runs:  start "" /b /wait /affinity <mask> eqtime.exe ... --jobs J
. (Join-Path $PSScriptRoot 'threadlimit-lib.ps1')
try { $t = Get-EightMaxThreadLimit '' } catch { Write-Output ('EMERROR ' + $_.Exception.Message); exit 2 }
$mask = [int64]0; for ($i = 0; $i -lt $t.Limit; $i++) { $mask = $mask -bor ([int64]1 -shl $i) }
$jobs = [math]::Max(1, [math]::Min(6, [math]::Floor($t.Limit / 4)))
Write-Output ('EMLIMIT ' + $mask.ToString('x') + ' ' + $t.Limit + ' ' + $t.Total + ' ' + $jobs)
exit 0
