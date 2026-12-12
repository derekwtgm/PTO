# EightMax 5.32 (plan-5.32.json part3_threeway.lock): the two PC launchers of 5.32 ("Run 5.32 Stage A on this PC.bat" and
# "Run 5.32 three-way test on this PC.bat") refuse to run at the same time. Each opens EightMax-5.32-pc.lock in the
# release folder for writing with no sharing and keeps it open until it ends; Windows closes it when the process ends,
# however it ends. If the file is held, the launcher says which one holds it and stops (exit 3), touching no result.
# Functions only: dot-sourced by a kit's run.ps1.
function Enter-EightMax532Lock([string]$Root, [string]$Name) {
  $path = Join-Path $Root 'EightMax-5.32-pc.lock'; $owner = $path + '.owner'
  try { $fs = [System.IO.File]::Open($path, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None) }
  catch {
    $who = ''; if (Test-Path -LiteralPath $owner) { try { $who = (Get-Content -LiteralPath $owner -Raw).Trim() } catch {} }
    Write-Host ''
    Write-Host ('REFUSED: the other 5.32 launcher is running' + $(if ($who) { ' (' + $who + ')' } else { '' }) + '.')
    Write-Host 'The two 5.32 PC launchers must not run at the same time. Run this one after the other has finished or was closed.'
    exit 3
  }
  Set-Content -LiteralPath $owner -Value ($Name + ', started ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ', process ' + $PID)
  return $fs
}
