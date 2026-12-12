# EightMax 5.33 (plan-5.33.json chart.F4_details.where): round 2 runs under the same lock as the two PC launchers of 5.32. It
# opens EightMax-5.32-pc.lock in the release folder for writing with no sharing, as tools/pclock532.ps1 does (that file keeps
# its bytes), and keeps it open until it ends; Windows closes it when the process ends, however it ends. If the file is held,
# it says which launcher holds it and stops (exit 3), touching no result. Functions only: dot-sourced by kit533r\run.ps1.
function Enter-EightMax533Lock([string]$Root, [string]$Name) {
  $path = Join-Path $Root 'EightMax-5.32-pc.lock'; $owner = $path + '.owner'
  try { $fs = [System.IO.File]::Open($path, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None) }
  catch {
    $who = ''; if (Test-Path -LiteralPath $owner) { try { $who = (Get-Content -LiteralPath $owner -Raw).Trim() } catch {} }
    Write-Host ''
    Write-Host ('REFUSED: another EightMax PC launcher of this folder is running' + $(if ($who) { ' (' + $who + ')' } else { '' }) + '.')
    Write-Host 'Stage A and the three-way test of 5.32 and round 2 of 5.33 must not run at the same time. Run this one after the other has finished or was closed.'
    exit 3
  }
  Set-Content -LiteralPath $owner -Value ($Name + ', started ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ', process ' + $PID)
  return $fs
}
