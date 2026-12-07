<# EightMax Test Workbench 0.37.0 Milestone 6.3 - working-set trim probe (CI diagnosis only; never part of the package; ASCII only).
   Question: in every one-table run of the Milestone 6.2 final runs, Windows reduced the working set of every process of the run between
   about 2 and 5 minutes after it started, with about 13 GB free. Is that tied to each process's own age, to the wall clock, to how
   recently a page was used, or to the kind of process? This starts probe processes that do nothing but hold memory in known ways, two of
   them 120 s after the others, samples every process every 2 s for -Minutes, and writes trim-probe.json (samples, system memory
   counters, memory-manager settings) and a one-line summary per process. It reads only the processes it started.
     powershell -File trim-probe-0370m63.ps1 -Node <node.exe> -Child <trim-probe-child-0370m63.cjs> -Out <dir> [-Minutes 12] #>
param([Parameter(Mandatory = $true)][string]$Node, [Parameter(Mandatory = $true)][string]$Child, [Parameter(Mandatory = $true)][string]$Out, [int]$Minutes = 12)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$secs = $Minutes * 60 + 60
$info = [ordered]@{ format = 'eightmax-m63-trim-probe'; version = 1; startedAt = [DateTime]::UtcNow.ToString('o'); minutes = $Minutes }
$os = Get-CimInstance Win32_OperatingSystem; $cs = Get-CimInstance Win32_ComputerSystem
$info.machine = [ordered]@{ os = $os.Caption + ' ' + $os.Version + ' build ' + $os.BuildNumber; totalMB = [math]::Round($os.TotalVisibleMemorySize / 1KB); logical = $cs.NumberOfLogicalProcessors; model = $cs.Model; hypervisor = $cs.HypervisorPresent }
try { $mm = Get-MMAgent; $info.mmAgent = [ordered]@{ memoryCompression = $mm.MemoryCompression; pageCombining = $mm.PageCombining; applicationPreLaunch = $mm.ApplicationPreLaunch; operationAPI = $mm.OperationAPI } } catch { $info.mmAgent = 'Get-MMAgent failed: ' + $_.Exception.Message }
try { $info.sysMain = (Get-Service -Name SysMain -ErrorAction Stop | Select-Object Status, StartType | ForEach-Object { [string]$_.Status + ' / ' + [string]$_.StartType }) } catch { $info.sysMain = 'not present' }
try { $info.pageFiles = @(Get-CimInstance Win32_PageFileUsage | ForEach-Object { $_.Name + ' ' + $_.AllocatedBaseSize + ' MB' }) } catch { $info.pageFiles = @() }
$procs = @()
function Start-Probe([string]$kind, [string]$label) {
  $p = Start-Process -FilePath $script:Node -ArgumentList ('"' + $script:Child + '" ' + $kind + ' ' + $script:secs) -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $script:Out ($label + '.log')) -RedirectStandardError (Join-Path $script:Out ($label + '.err.log'))
  $null = $p.Handle; return [ordered]@{ label = $label; kind = $kind; pid = $p.Id; startedS = [math]::Round(((Get-Date) - $script:t0).TotalSeconds, 1); proc = $p }
}
function Start-PsIdle([string]$label) {
  $cmd = '$b = New-Object byte[] (48MB); for ($i = 0; $i -lt $b.Length; $i += 4096) { $b[$i] = 1 }; Start-Sleep -Seconds ' + $script:secs + '; $b[0]'
  $p = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-Command', $cmd) -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $script:Out ($label + '.log')) -RedirectStandardError (Join-Path $script:Out ($label + '.err.log'))
  $null = $p.Handle; return [ordered]@{ label = $label; kind = 'dotnet-idle'; pid = $p.Id; startedS = [math]::Round(((Get-Date) - $script:t0).TotalSeconds, 1); proc = $p }
}
$t0 = Get-Date
$procs += Start-Probe 'idle' 'idle-a'; $procs += Start-Probe 'touch' 'touch-a'; $procs += Start-Probe 'churn' 'churn-a'; $procs += Start-Probe 'heap' 'heap-a'; $procs += Start-PsIdle 'ps-idle-a'
$late = $false; $samples = New-Object System.Collections.ArrayList; $sys = New-Object System.Collections.ArrayList
$end = $t0.AddMinutes($Minutes); $next = $t0
while ((Get-Date) -lt $end) {
  $el = ((Get-Date) - $t0).TotalSeconds
  if (-not $late -and $el -ge 120) { $procs += Start-Probe 'idle' 'idle-b-late'; $procs += Start-Probe 'churn' 'churn-b-late'; $late = $true }
  foreach ($q in $procs) {
    try { $g = Get-Process -Id $q.pid -ErrorAction Stop; $g.Refresh(); [void]$samples.Add([pscustomobject][ordered]@{ t = [math]::Round($el, 1); label = $q.label; ws = $g.WorkingSet64; priv = $g.PrivateMemorySize64; minWs = $g.MinWorkingSet.ToInt64(); maxWs = $g.MaxWorkingSet.ToInt64() }) } catch { }
  }
  if ([int]$el % 10 -lt 2) {
    try { $o = Get-CimInstance Win32_OperatingSystem; $c = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
      [void]$sys.Add([ordered]@{ t = [math]::Round($el, 1); freeMB = [math]::Round($o.FreePhysicalMemory / 1KB); availableMB = $c.AvailableMBytes; standbyNormalMB = [math]::Round($c.StandbyCacheNormalPriorityBytes / 1MB); modifiedMB = [math]::Round($c.ModifiedPageListBytes / 1MB); compressedMB = $null; pageFaultsPerSec = $c.PageFaultsPersec; pagesOutputPerSec = $c.PagesOutputPersec; transitionFaultsPerSec = $c.TransitionFaultsPersec }) } catch { }
    try { $mc = Get-Process -Name 'Memory Compression' -ErrorAction Stop; $sys[$sys.Count - 1].compressedMB = [math]::Round($mc.WorkingSet64 / 1MB) } catch { }
  }
  $next = $next.AddSeconds(2); $wait = ($next - (Get-Date)).TotalMilliseconds; if ($wait -gt 0) { Start-Sleep -Milliseconds ([int]$wait) }
}
$sum = @()
foreach ($q in $procs) {
  $s = @($samples | Where-Object { $_.label -eq $q.label }); if (-not $s.Count) { continue }
  $early = ($s | Where-Object { $_.t -le $q.startedS + 60 } | Measure-Object -Property ws -Maximum).Maximum
  $drop = $s | Where-Object { $_.ws -lt 0.7 * $early } | Select-Object -First 1
  $min = ($s | Measure-Object -Property ws -Minimum).Minimum; $last = $s[$s.Count - 1]
  $line = [ordered]@{ label = $q.label; kind = $q.kind; startedS = $q.startedS; earlyMaxMB = [math]::Round($early / 1MB, 1); firstBelow70PctAtS = $(if ($drop) { $drop.t } else { $null }); ageAtDropS = $(if ($drop) { [math]::Round($drop.t - $q.startedS, 1) } else { $null }); minMB = [math]::Round($min / 1MB, 1); lastMB = [math]::Round($last.ws / 1MB, 1); lastPrivateMB = [math]::Round($last.priv / 1MB, 1) }
  $sum += $line; ($line | ConvertTo-Json -Compress)
}
foreach ($q in $procs) { try { if (-not $q.proc.HasExited) { $q.proc.Kill() } } catch { } }
$info.processes = @($procs | ForEach-Object { [ordered]@{ label = $_.label; kind = $_.kind; pid = $_.pid; startedS = $_.startedS } })
$info.summary = $sum; $info.system = $sys; $info.samples = $samples
[IO.File]::WriteAllText((Join-Path $Out 'trim-probe.json'), ($info | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding($false)))
'trim probe done: ' + $samples.Count + ' samples'
