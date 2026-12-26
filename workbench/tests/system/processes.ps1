# Answers questions of the long run (stability-host.js) about the processes of the program, one line for each line it is asked:
#   "<number> list"        all processes whose program file lies in the folder of the test
#   "<number> end-solver"  ends one solver process that is calculating just now, and tells its number (0: none was seen)
# It only touches processes from the folder EMW_FOLDER. It ends by itself when the long run is gone.
$ErrorActionPreference = 'SilentlyContinue'
$folder = $env:EMW_FOLDER.TrimEnd('\') + '\'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Ours($file) { return ($file -and $file.StartsWith($folder, [StringComparison]::OrdinalIgnoreCase)) }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $id, $what = $line.Trim() -split ' ', 2
  $answer = [ordered]@{ id = [int]$id }
  if ($what -eq 'end-solver') {
    $answer.ended = 0
    $until = [DateTime]::UtcNow.AddSeconds(5)
    while ($answer.ended -eq 0 -and [DateTime]::UtcNow -lt $until) {
      $one = Get-Process -Name 'mwcli' | Where-Object { Ours $_.Path } | Select-Object -First 1
      if ($one) { try { $one.Kill(); $answer.ended = [int]$one.Id } catch { } }
    }
  } else {
    $answer.processes = @(Get-CimInstance Win32_Process | Where-Object { Ours $_.ExecutablePath } | ForEach-Object {
      [ordered]@{ pid = [int]$_.ProcessId; name = [string]$_.Name; memory = [int64]$_.WorkingSetSize; own = [int64]$_.PrivatePageCount; handles = [int]$_.HandleCount; threads = [int]$_.ThreadCount; cpu = [math]::Round(($_.KernelModeTime + $_.UserModeTime) / 1e7, 1) }
    })
  }
  [Console]::Out.WriteLine(($answer | ConvertTo-Json -Compress -Depth 4))
}
