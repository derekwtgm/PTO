# EightMax 5.23: the measurement check: both measurements in their quick form (never a result)
param([string]$OutDir = '')
$here = $PSScriptRoot
$ps = (Get-Process -Id $PID).Path
$oa = @(); $ob = @(); if ($OutDir) { $oa = @('-Out', (Join-Path $OutDir 'rbes-1024-quick')); $ob = @('-Out', (Join-Path $OutDir 'memory-5.23-quick')) }
& $ps -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'rbes1024.ps1') -Quick @oa
$a = $LASTEXITCODE
& $ps -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'memory.ps1') -Quick @ob
$b = $LASTEXITCODE
Write-Host ("Measurement check: 1,024 s part exit {0}, memory part exit {1}: {2}" -f $a, $b, $(if ($a -eq 0 -and $b -eq 0) { 'PASSED' } else { 'FAILED' }))
if ($a -eq 0 -and $b -eq 0) { exit 0 }; exit 1
