# Answers questions of the long run (stability-host.js) about the processes of the program, one line for each line it is asked:
#   "<number> list"           all processes whose program file lies in the folder of the test
#   "<number> end-solver"     ends one solver process that is calculating just now, and tells its number (0: none was seen)
#   "<number> freeze-solver"  lets one that works out a decision stand still, and tells its number (0: none was seen; "refused": this cannot be done here)
#   "<number> size 12,34"     the memory that these processes have for themselves, together: those of the browser with the window of the app
# It only touches processes from the folder EMW_FOLDER; at others it only looks. It ends by itself when the long run is gone.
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
  } elseif ($what -eq 'freeze-solver') {
    # Windows has no command for this, but functions that its own tools use. A solver process lives for a fraction of a second, so they are made ready first.
    $answer.frozen = 0
    if (-not ('Emw.Hold' -as [type])) {
      try { Add-Type -Namespace Emw -Name Hold -ErrorAction Stop -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr process); [DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr process);' } catch { $answer.refused = $true }
    }
    $until = [DateTime]::UtcNow.AddSeconds(5)
    while ($answer.frozen -eq 0 -and -not $answer.refused -and [DateTime]::UtcNow -lt $until) {
      $one = Get-Process -Name 'mwcli' | Where-Object { Ours $_.Path } | Select-Object -First 1
      if (-not $one) { continue }
      try {
        if ([Emw.Hold]::NtSuspendProcess($one.Handle) -eq 0) {
          # Only now there is time to look what it works on: one that reads what a finished hand says about the players goes on.
          $command = (Get-CimInstance Win32_Process -Filter ('ProcessId=' + $one.Id)).CommandLine
          if ($command -and $command -notlike '*--read*') { $answer.frozen = [int]$one.Id } else { [void][Emw.Hold]::NtResumeProcess($one.Handle) }
        }
      } catch { } finally { $one.Dispose() }
    }
  } elseif ($what -like 'size *') {
    $answer.own = [int64](Get-Process -Id ($what.Substring(5) -split ',') | Measure-Object -Property PrivateMemorySize64 -Sum).Sum
  } else {
    $answer.processes = @(Get-CimInstance Win32_Process | Where-Object { Ours $_.ExecutablePath } | ForEach-Object {
      [ordered]@{ pid = [int]$_.ProcessId; name = [string]$_.Name; memory = [int64]$_.WorkingSetSize; own = [int64]$_.PrivatePageCount; handles = [int]$_.HandleCount; threads = [int]$_.ThreadCount; cpu = [math]::Round(($_.KernelModeTime + $_.UserModeTime) / 1e7, 1) }
    })
  }
  [Console]::Out.WriteLine(($answer | ConvertTo-Json -Compress -Depth 4))
}
