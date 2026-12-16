# EightMax 5.37 package T (m66-design 8.1): thread and GPU checks on a PC. Windows PowerShell 5.1 or later; no Node,
# Python or other install. Started by "Run 5.37 thread and GPU checks on this PC.bat" (release root).
#  1. Threads: the workloads of validation/5.37/T/inputs/plan-537.json at scale "pc" (8-max preflop MCCFR with deal
#     streams, thread choice auto and fixed; the same root with the shared stream; heads-up DCFR on a flop tree;
#     sampled action EV) at 1, 2, 4, 6, 8, 12, 16 and 24 threads (or -Threads), 2 repeats: wall time, rate, peak
#     working set (Process.PeakWorkingSet64 polled every 50 ms, a lower bound; and the program's own
#     processPeakRssMiB where it prints one), the result hash, the speed-up against 1 thread, and whether the
#     result is identical at every thread count (a difference is a FAIL). Each run is labelled from the threads the
#     engine reports it ran (engine.threads), not from the request: "oversubscribed" only if the engine ran more
#     threads than the logical processors (MCCFR training); heads-up DCFR and the EV clamp their threads to the
#     logical processors, so a request above them is "clamped to N", not oversubscribed; mccfr-shared always runs one
#     traversal thread (a single-thread control: no threading tested).
#  2. GPU: mwcli --cuda-info, --opencl-info, --equity device "both" (CUDA against the CPU, five cases), --selftest517
#     gpu (OpenCL against the CPU, bit for bit) and EightMax --gpu-test. No usable GPU: BLOCKED, never PASS.
# Writes one folder EightMax-5.37-PC-results-<time> beside the launcher (threads-pc.json, gpu-pc.json, summary.txt,
# machine.json, log.txt) and the zip of that folder. Local paths in these files are replaced by <work>, <em537>, <tmp>
# and <home> (the user name is part of the temp and profile paths). Exit status: 0 everything PASS; 1 a FAIL; 3 no FAIL but
# something BLOCKED or not run.
param([string]$Threads = '', [int]$Repeats = 0, [switch]$SkipThreads, [switch]$SkipGpu, [string]$Exe = '', [string]$EightMax = '', [string]$Scale = 'pc', [string]$OutRoot = '')
$ErrorActionPreference = 'Stop'
Remove-TypeData System.Array -ErrorAction SilentlyContinue
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$onWindows = ($env:OS -eq 'Windows_NT')
if (-not $Exe) { $Exe = Join-Path $root $(if ($onWindows) { 'mwcli.exe' } else { 'build/linux/mwcli' }) }
if (-not $EightMax) { $EightMax = Join-Path $root $(if ($onWindows) { 'EightMax.exe' } else { 'build/linux/eightmax' }) }
$plan = Get-Content -Raw (Join-Path $PSScriptRoot 'inputs/plan-537.json') | ConvertFrom-Json
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$outDir = Join-Path $(if ($OutRoot) { $OutRoot } else { $root }) ('EightMax-5.37-PC-results-' + $stamp)
$work = Join-Path ([IO.Path]::GetTempPath()) ('EightMax-5.37-T-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $outDir, $work | Out-Null
$logFile = Join-Path $outDir 'log.txt'
# local paths -> placeholders in every file written (plain, JSON-escaped and forward-slash spellings; longest first)
$hidePairs = @()
foreach ($p in @(@($work, '<work>'), @($root, '<em537>'), @(([IO.Path]::GetTempPath()).TrimEnd('\', '/'), '<tmp>'), @($env:USERPROFILE, '<home>'), @($HOME, '<home>'))) { if ($p[0]) { $hidePairs += , $p } }
function Hide([string]$t) {
  if (-not $t) { return $t }
  foreach ($p in $hidePairs) { foreach ($v in @($p[0].Replace('\', '\\'), $p[0], $p[0].Replace('\', '/'))) { $t = [regex]::Replace($t, [regex]::Escape($v), $p[1], [Text.RegularExpressions.RegexOptions]::IgnoreCase) } }
  $t
}
function Say($t) { Write-Host $t; Add-Content -Path $logFile -Value (Hide ([string]$t)) -Encoding UTF8 }
function Write-Json($path, $value) { [IO.File]::WriteAllText($path, (Hide ($value | ConvertTo-Json -Depth 20)), [Text.UTF8Encoding]::new($false)) }
function Sha($path) { (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant() }
function ShaText($text) { $s = [Security.Cryptography.SHA256]::Create(); try { -join ($s.ComputeHash([Text.Encoding]::UTF8.GetBytes($text)) | ForEach-Object { $_.ToString('x2') }) } finally { $s.Dispose() } }
function Inv($x) { ([double]$x).ToString('R', [Globalization.CultureInfo]::InvariantCulture) }
function Q($a) { $s = [string]$a; if ($s -match '[\s"]') { '"' + $s.Replace('"', '\"') + '"' } else { $s } }
# runs a program; returns exit, seconds, peak working set (MiB), stdout and stderr text
function Measure-Run([string]$prog, [object[]]$argList, [hashtable]$envExtra, [double]$limitSeconds = 3600) {
  $o = Join-Path $work 'run.out'; $e = Join-Path $work 'run.err'
  $saved = @{}; foreach ($k in $envExtra.Keys) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $envExtra[$k]) }
  try {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $p = Start-Process -FilePath $prog -ArgumentList (' ' + (($argList | ForEach-Object { Q $_ }) -join ' ')) -RedirectStandardOutput $o -RedirectStandardError $e -PassThru -NoNewWindow -WorkingDirectory $work
    $null = $p.Handle; $pk = 0; $to = $false
    while (-not $p.HasExited) { try { $p.Refresh(); if ($p.PeakWorkingSet64 -gt $pk) { $pk = $p.PeakWorkingSet64 } } catch { }; if ($sw.Elapsed.TotalSeconds -gt $limitSeconds) { $to = $true; try { $p.Kill() } catch { } }; Start-Sleep -Milliseconds 50 }
    $p.WaitForExit(); $sec = $sw.Elapsed.TotalSeconds
  } finally { foreach ($k in $saved.Keys) { [Environment]::SetEnvironmentVariable($k, $saved[$k]) } }
  [pscustomobject]@{ exit = $(if ($to) { $null } else { $p.ExitCode }); timedOut = $to; seconds = $sec; peakMiB = $(if ($pk -gt 0) { [math]::Round($pk / 1MB, 1) } else { $null });
    stdout = [IO.File]::ReadAllText($o); stderr = [IO.File]::ReadAllText($e) }
}
function Last-Json($text) { $lines = @($text -split "`n" | Where-Object { $_.Trim() }); for ($i = $lines.Count - 1; $i -ge 0; $i--) { try { return ($lines[$i] | ConvertFrom-Json) } catch { } }; return $null }
$logical = [Environment]::ProcessorCount
$build = ((& $Exe --build-id) -join '').Trim() -replace '^EightMaxBuild=', ''
$hw = (& $Exe --hardware) | ConvertFrom-Json
$others = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -in @('mwcli', 'EightMax', 'eqtime', 'gpustress') }).Count
$machine = [ordered]@{ computer = 'this PC'; os = [Environment]::OSVersion.VersionString; logicalProcessors = $logical; powershell = $PSVersionTable.PSVersion.ToString();
  cpu = $(try { (Get-CimInstance Win32_Processor | Select-Object -First 1).Name } catch { try { ((Get-Content /proc/cpuinfo | Where-Object { $_ -like 'model name*' } | Select-Object -First 1) -split ':\s*', 2)[1] } catch { $null } }); hardware = $hw; program = @{ file = (Split-Path $Exe -Leaf); sha256 = (Sha $Exe); build = $build };
  otherEightMaxProcessesAtStart = $others }
Write-Json (Join-Path $outDir 'machine.json') $machine
Say ("EightMax 5.37 thread and GPU checks: {0}, {1} logical processors, {2}" -f $build, $logical, $machine.cpu)
if ($others -gt 0) { Say ("WARNING: {0} other EightMax programs were running at the start: the timings are disturbed (recorded in machine.json)" -f $others) }
$verdicts = @()

if (-not $SkipThreads) {
  $tlist = if ($Threads) { @($Threads -split ',' | ForEach-Object { [int]$_ }) } else { @($plan.threads.$Scale | ForEach-Object { [int]$_ }) }
  $reps = if ($Repeats -gt 0) { $Repeats } else { [int]$plan.repeats.$Scale }
  $rows = @()
  $wls = $plan.workloads   # (PowerShell names are case-insensitive: not $W beside $w)
  # the EV state, trained once
  $evw = $wls.'ev-sampled'; $evState = Join-Path $work 'ev-train.state'
  $t = Measure-Run $Exe @((Join-Path $root $evw.spec), $evw.train.deals, $evw.train.threads, $evState, $evw.train.memMiB) @{ EIGHTMAX_GPU = 'off' }
  if ($t.exit -ne 0) { Say ('training the EV state failed: ' + $t.stderr); $evState = $null }
  foreach ($wl in @('mccfr-deal', 'mccfr-shared', 'hu-dcfr', 'ev-sampled')) {
    $w = $wls.$wl; $choices = if ($w.choices) { @($w.choices) } else { @('-') }
    foreach ($choice in $choices) { for ($rep = 1; $rep -le $reps; $rep++) { foreach ($th in $tlist) {
      $row = [ordered]@{ workload = $wl; choice = $choice; threads = $th; threadsRequested = $th; repeat = $rep }
      $envX = @{ EIGHTMAX_GPU = 'off'; EIGHTMAX_THREAD_CHOICE = $(if ($choice -eq 'fixed') { 'fixed' } else { $null }) }
      $r = $null; $j = $null
      if ($wl -like 'mccfr-*') {
        $state = Join-Path $work 'run.state'
        $r = Measure-Run $Exe @((Join-Path $root $w.spec), $w.iterations.$Scale, $th, $state, $w.memMiB.$Scale) $envX
        $j = Last-Json $r.stdout
        if ($r.exit -eq 0 -and $j -and (Test-Path $state)) {
          $row.resultHash = Sha $state; $row.resultHashOf = 'state file SHA-256'
          $row.engine = [ordered]@{ iterations = $j.iterations; trainingDeals = $j.trainingDeals; threads = $j.threads; wallSeconds = $j.wallSeconds; processPeakRssMiB = $j.processPeakRssMiB; limitReached = $j.limitReached }
          $row.rate = [ordered]@{ unit = 'deals/s'; value = $j.trainingDeals / $j.wallSeconds; basis = 'trainingDeals / engine wallSeconds' }
        }
        Remove-Item -Force -ErrorAction SilentlyContinue $state
      } elseif ($wl -eq 'hu-dcfr') {
        $sol = Join-Path $work 'run.husol'
        $r = Measure-Run $Exe @('--hu-solve', (Join-Path $root $w.cfg.$Scale), $sol, 'target=0', ('maxIter=' + $w.maxIter.$Scale), ('checkEvery=' + $w.checkEvery), 'det=1', ('threads=' + $th)) $envX
        $j = Last-Json $r.stdout
        if ($r.exit -eq 0 -and $j -and (Test-Path $sol)) {
          $row.resultHash = Sha $sol; $row.resultHashOf = 'solution file SHA-256'
          $row.engine = [ordered]@{ iterations = $j.iterations; core = $j.core; threads = $j.threads; det = $j.det; exploitabilityPct = $j.exploitabilityPct; secondsIterating = $j.secondsIterating; processPeakRssMiB = $j.processPeakRssMiB }
          $row.rate = [ordered]@{ unit = 'iterations/s'; value = $j.iterations / $j.secondsIterating; basis = 'iterations / engine secondsIterating' }
        }
        Remove-Item -Force -ErrorAction SilentlyContinue $sol
      } elseif ($wl -eq 'ev-sampled' -and $evState) {
        $req = Join-Path $work 'run.req.json'
        $q = [ordered]@{ path = @($w.request.path); hands = @($w.request.hands); method = $w.request.method; seed = $w.request.seed; timeLimitMs = $w.request.timeLimitMs; samples = $w.samples.$Scale; threads = $th }
        [IO.File]::WriteAllText($req, ($q | ConvertTo-Json -Compress), [Text.UTF8Encoding]::new($false))
        $r = Measure-Run $Exe @('--ev', (Join-Path $root $w.spec), $evState, $req) $envX
        $j = Last-Json $r.stdout
        if ($r.exit -eq 0 -and $j) {
          $bits = @($j.hands | ForEach-Object { ($_.evBits -join ',') + '|' + $_.samples + '|' + $_.status }) -join ';'
          $row.resultHash = ShaText $bits; $row.resultHashOf = 'SHA-256 of every hand''s evBits, samples and status (pc-537.ps1; threads-537.cjs hashes the whole response without its volatile fields)'
          $row.evBits = @($j.hands | ForEach-Object { , @($_.evBits) })
          $row.engine = [ordered]@{ status = $j.status; elapsedMs = $j.elapsedMs; threads = $j.threads }
          $row.rate = [ordered]@{ unit = 'samples/s'; value = $j.hands[0].samples / ($j.elapsedMs / 1000); basis = 'samples of the hand / engine elapsedMs' }
        }
      }
      if ($r) {
        $row.exit = $r.exit; $row.timedOut = $r.timedOut; $row.wallSeconds = $r.seconds; $row.peakRssMiB = $r.peakMiB; $row.peakRssMethod = 'powershell-poll'
        if ($r.exit -ne 0) { $row.error = $r.stderr.Trim() }
        $row.class = $(if ($r.timedOut) { 'TIMED OUT' } elseif ($r.exit -eq 0 -and $row.resultHash) { 'completed' } else { 'FAIL' })
      } else { $row.class = 'NOT RUN'; $row.error = 'the EV state could not be trained' }
      # label from the effective engine threads (engine.threads), not from the request
      $eff = $null; if ($row.engine -and $null -ne $row.engine.threads) { $eff = [int]$row.engine.threads }
      $row.effectiveThreads = $eff
      $row.oversubscribed = $(if ($null -eq $eff) { $null } else { $eff -gt $logical })
      $lp = @()
      if ($null -ne $eff -and $wl -eq 'mccfr-shared' -and $eff -eq 1 -and $th -gt 1) { $lp += ('1 traversal thread (shared stream; ' + $th + ' asked)') } elseif ($null -ne $eff -and $eff -lt $th) { $lp += ('clamped to ' + $eff + ' by the engine (' + $th + ' asked)') }
      if ($null -ne $eff -and $eff -gt $logical) { $lp += ('oversubscribed (' + $eff + ' engine threads on ' + $logical + ' logical processors)') }
      $row.threadLabel = $(if ($null -eq $eff) { 'unknown (no engine output)' } elseif ($lp.Count) { $lp -join ', ' } else { '' + $eff + ' engine threads' })
      $rows += [pscustomobject]$row
      Say ("{0} {1} t{2} r{3}: {4}, {5:N2} s, {6}, peak {7} MiB ({8})" -f $wl, $choice, $th, $rep, $row.class, $row.wallSeconds, $(if ($row.rate) { '{0:N1} {1}' -f $row.rate.value, $row.rate.unit } else { '-' }), $row.peakRssMiB, $row.threadLabel)
    } } }
  }
  if ($evState) { Remove-Item -Force -ErrorAction SilentlyContinue $evState }
  $summary = [ordered]@{}
  foreach ($wl in @('mccfr-deal', 'mccfr-shared', 'hu-dcfr', 'ev-sampled')) {
    $w = $wls.$wl; $choices = if ($w.choices) { @($w.choices) } else { @('-') }
    foreach ($choice in $choices) {
      $rs = @($rows | Where-Object { $_.workload -eq $wl -and $_.choice -eq $choice }); $key = $wl + $(if ($choice -ne '-') { ':' + $choice } else { '' })
      $hashes = @($rs | Where-Object { $_.resultHash } | ForEach-Object { $_.resultHash } | Sort-Object -Unique)
      $bad = @($rs | Where-Object { $_.class -ne 'completed' })
      $per = [ordered]@{}
      foreach ($th in $tlist) {
        $ok = @($rs | Where-Object { $_.threads -eq $th -and $_.class -eq 'completed' })
        $walls = @($ok | ForEach-Object { $_.wallSeconds } | Sort-Object)
        $med = if ($walls.Count) { if ($walls.Count % 2) { $walls[($walls.Count - 1) / 2] } else { ($walls[$walls.Count / 2 - 1] + $walls[$walls.Count / 2]) / 2 } } else { $null }
        $rates = @($ok | ForEach-Object { $_.rate.value } | Sort-Object)
        $medRate = if ($rates.Count) { if ($rates.Count % 2) { $rates[($rates.Count - 1) / 2] } else { ($rates[$rates.Count / 2 - 1] + $rates[$rates.Count / 2]) / 2 } } else { $null }
        $per["$th"] = [ordered]@{ runs = $ok.Count; medianWallSeconds = $med; medianRate = $medRate; rateUnit = $(if ($ok.Count) { $ok[0].rate.unit } else { $null }); maxPeakRssMiB = $(if ($ok.Count) { ($ok | Measure-Object -Property peakRssMiB -Maximum).Maximum } else { $null });
          engineThreads = @($ok | ForEach-Object { $_.effectiveThreads } | Sort-Object -Unique); oversubscribed = $(if ($ok.Count) { [bool](@($ok | Where-Object { $_.oversubscribed }).Count) } else { $null });
          threadLabels = @($ok | ForEach-Object { $_.threadLabel } | Sort-Object -Unique) }
      }
      $b = $per['1'].medianWallSeconds
      foreach ($th in $tlist) { $per["$th"].speedupVs1 = $(if ($b -and $per["$th"].medianWallSeconds) { $b / $per["$th"].medianWallSeconds } else { $null }) }
      $v = if (@($bad | Where-Object { $_.class -eq 'TIMED OUT' }).Count) { 'TIMED OUT' } elseif (@($bad | Where-Object { $_.class -eq 'NOT RUN' }).Count -eq $rs.Count) { 'NOT RUN' } elseif ($bad.Count -or $hashes.Count -ne 1) { 'FAIL' } else { 'PASS' }
      $effSet = @($rs | Where-Object { $null -ne $_.effectiveThreads } | ForEach-Object { $_.effectiveThreads } | Sort-Object -Unique)
      $summary[$key] = [ordered]@{ verdict = $v; identicalAcrossThreadCounts = ($hashes.Count -eq 1 -and -not $bad.Count); effectiveThreadCounts = $effSet; threadingTested = ($effSet.Count -gt 1);
        kind = $(if ($effSet.Count -gt 1) { 'multi-thread determinism' } else { 'single-thread control (one effective thread count: no threading tested)' }); distinctResultHashes = $hashes.Count; perThreads = $per; what = $w.what }
      $verdicts += $v
    }
  }
  $tv = if (@($summary.Values | Where-Object { $_.verdict -ne 'PASS' }).Count -eq 0) { 'PASS' } elseif (@($summary.Values | Where-Object { $_.verdict -eq 'FAIL' }).Count) { 'FAIL' } else { 'NOT PASSED' }
  Write-Json (Join-Path $outDir 'threads-pc.json') ([ordered]@{ format = 'eightmax-537-threads'; version = 1; tool = 'validation/5.37/T/pc-537.ps1'; design = 'm66-design 8.1 item 1'; scale = $Scale; threads = $tlist; repeats = $reps;
    program = $machine.program; logicalProcessors = $logical; peakRssNote = 'peakRssMiB: Process.PeakWorkingSet64 polled every 50 ms (a lower bound); engine.processPeakRssMiB: the program''s own figure'; rows = $rows; workloads = $summary; verdict = $tv;
    verdictRule = 'PASS only if every workload completed at every thread count and gave one result hash; speed-ups and rates are reported, not judged' })
}

if (-not $SkipGpu) {
  $checks = [ordered]@{}; $probes = [ordered]@{}   # probes say whether a device is present; they are not checks
  $cuda = $null; try { $cuda = (& $Exe --cuda-info) | ConvertFrom-Json } catch { }
  $probes['cuda-info'] = [ordered]@{ result = $(if (-not $cuda) { 'probe failed: no JSON output' } elseif ($cuda.available) { 'device present' } else { 'no usable CUDA device: ' + $cuda.reason }); output = $cuda }
  $ocl = $null; try { $ocl = (& $Exe --opencl-info) | ConvertFrom-Json } catch { }
  $probes['opencl-info'] = [ordered]@{ result = $(if (-not $ocl) { 'probe failed: no JSON output' } elseif ($ocl.usable) { 'device present' } else { 'no usable OpenCL GPU: ' + $ocl.why }); output = $ocl }
  if (-not $cuda -or -not $ocl) { $checks['probes'] = [ordered]@{ class = 'FAIL'; reason = 'a device probe printed no JSON' } }
  foreach ($k in $probes.Keys) { Say ("GPU probe {0}: {1}" -f $k, $probes[$k].result) }
  $cases = @(
    @{ name = 'heads-up preflop AA vs KK'; hands = @(@(48, 49), @(44, 45)); board = @() },
    @{ name = '3-way preflop'; hands = @(@(48, 49), @(44, 45), @(40, 36)); board = @() },
    @{ name = '6-way preflop'; hands = @(@(48, 49), @(44, 45), @(40, 36), @(0, 5), @(1, 9), @(2, 30)); board = @() },
    @{ name = '8-way preflop'; hands = @(@(48, 49), @(44, 45), @(40, 36), @(0, 5), @(1, 9), @(2, 30), @(3, 31), @(20, 24)); board = @() },
    @{ name = '4-way flop'; hands = @(@(48, 49), @(44, 45), @(40, 36), @(0, 5)); board = @(46, 30, 13) })
  $eq = @()
  foreach ($c in $cases) {
    $f = Join-Path $work 'equity.json'
    [IO.File]::WriteAllText($f, (@{ hands = $c.hands; board = $c.board; device = 'both'; threads = $logical; gpuMiB = 512 } | ConvertTo-Json -Depth 5 -Compress), [Text.UTF8Encoding]::new($false))
    $r = Measure-Run $Exe @('--equity', $f) @{}
    $j = Last-Json $r.stdout
    $eq += [pscustomobject][ordered]@{ case = $c.name; exit = $r.exit; boards = $j.boards; cpuSeconds = $j.cpuSeconds; equity = $j.equity; shareUnits = @($j.shareUnits | ForEach-Object { [string]$_ });
      gpuUsed = $j.gpuUsed; gpuSeconds = $(if ($j.gpuUsed) { $j.gpuSeconds } else { $null }); gpuMatchesCpu = $j.gpuMatchesCpu; gpuFallbackReason = $j.gpuFallbackReason }
  }
  $eqErr = @($eq | Where-Object { $_.exit -ne 0 }); $eqGpu = @($eq | Where-Object { $_.gpuUsed })
  $cls = if ($eqErr.Count) { 'FAIL' } elseif (-not $eqGpu.Count) { 'BLOCKED' } elseif ($eqGpu.Count -eq $eq.Count -and -not @($eqGpu | Where-Object { $_.gpuMatchesCpu -ne $true }).Count) { 'PASS' } else { 'FAIL' }
  $checks['cuda-equity'] = [ordered]@{ class = $cls; reason = $(if ($cls -eq 'BLOCKED') { 'the GPU was not used (' + $eq[0].gpuFallbackReason + '); CPU equities computed' } else { $null }); cases = $eq }
  $w517 = Join-Path $work 'st517'
  $r = Measure-Run $Exe @('--selftest517', (Join-Path $root 'validation/5.17/windows/brhu'), (Join-Path $root 'studies'), $w517, 'gpu') @{} 3600
  $rep = if (Test-Path (Join-Path $w517 'selftest517.json')) { Get-Content -Raw (Join-Path $w517 'selftest517.json') | ConvertFrom-Json } else { $null }
  $incomplete = ($rep -and $rep.openclDevice.usable -and ($rep.skipped -gt 0 -or $rep.untested -gt 0))
  $cls = if (-not $rep -or $r.exit -ne 0 -or $rep.failed -gt 0 -or $incomplete) { 'FAIL' } elseif ($rep.openclDevice.usable) { 'PASS' } else { 'BLOCKED' }
  $checks['opencl-brhu'] = [ordered]@{ class = $cls; reason = $(if ($cls -eq 'BLOCKED') { 'no usable OpenCL GPU: the GPU checks of --selftest517 were skipped (' + $rep.openclDevice.why + ')' } elseif ($cls -eq 'FAIL' -and $incomplete -and $r.exit -eq 0 -and $rep.failed -eq 0) { 'OpenCL device usable but ' + $rep.skipped + ' checks skipped and ' + $rep.untested + ' untested' } elseif ($cls -eq 'FAIL') { 'exit ' + $r.exit } else { $null }); exit = $r.exit; summary = $(if ($rep) { [ordered]@{ passed = $rep.passed; failed = $rep.failed; untested = $rep.untested; skipped = $rep.skipped; openclUsable = $rep.openclDevice.usable } } else { $null }); report = $rep }
  if (Test-Path $EightMax) {
    $r = Measure-Run $EightMax @('--gpu-test') @{} 3600
    $text = $r.stdout + $r.stderr
    $cls = if ($r.exit -eq 2 -and $text -match 'No usable GPU') { 'BLOCKED' } elseif ($r.exit -eq 0 -and $text -match 'PASS: the GPU engine agrees') { 'PASS' } else { 'FAIL' }
    $checks['gpu-test'] = [ordered]@{ class = $cls; reason = $(if ($cls -eq 'BLOCKED') { ([regex]::Match($text, 'No usable GPU: [^\r\n]*')).Value } elseif ($cls -eq 'FAIL') { 'exit ' + $r.exit } else { $null }); exit = $r.exit; output = @($text -split "`n" | ForEach-Object { $_.Trim() }) }
  } else { $checks['gpu-test'] = [ordered]@{ class = 'NOT RUN'; reason = 'EightMax.exe not found' } }
  foreach ($k in $checks.Keys) { Say ("GPU {0}: {1} {2}" -f $k, $checks[$k].class, $checks[$k].reason) }
  $cl = @($checks.Values | ForEach-Object { $_.class })
  $gv = if ($cl -contains 'FAIL') { 'FAIL' } elseif (@($cl | Where-Object { $_ -ne 'PASS' }).Count -eq 0) { 'PASS' } elseif ($cl -contains 'BLOCKED') { 'BLOCKED' } else { 'NOT RUN' }
  Write-Json (Join-Path $outDir 'gpu-pc.json') ([ordered]@{ format = 'eightmax-537-gpu'; version = 2; tool = 'validation/5.37/T/pc-537.ps1'; design = 'm66-design 8.1 item 3'; program = $machine.program; probes = $probes; checks = $checks; verdict = $gv;
    verdictRule = 'FAIL if any check failed; PASS only if every agreement check ran on a GPU and agreed; otherwise BLOCKED or NOT RUN; the device probes are not checks' })
  $verdicts += $gv
}
# summary
$lines = @('EightMax 5.37 thread and GPU checks on this PC', ('build ' + $build + ', ' + $logical + ' logical processors, ' + $machine.cpu), '')
if (-not $SkipThreads) {
  $lines += 'Threads (median wall seconds, speed-up against 1 thread; "e" = the threads the engine ran; * = oversubscribed, c = clamped by the engine):'
  foreach ($k in $summary.Keys) {
    $s = $summary[$k]; $parts = foreach ($th in $tlist) { $p = $s.perThreads["$th"]; $e = (@($p.engineThreads) -join '/'); '{0}(e{1}){2}: {3} s x{4}' -f $th, $(if ($e) { $e } else { '?' }), $(if ($p.oversubscribed) { '*' } elseif ($e -and $e -ne "$th") { 'c' } else { '' }), $(if ($p.medianWallSeconds) { '{0:N2}' -f $p.medianWallSeconds } else { '-' }), $(if ($p.speedupVs1) { '{0:N2}' -f $p.speedupVs1 } else { '-' }) }
    $lines += ('  {0}: {1} (same result at every thread count: {2}; {3})' -f $k, $s.verdict, $s.identicalAcrossThreadCounts, $s.kind)
    $lines += ('    ' + ($parts -join '; '))
  }
  $lines += ''
}
if (-not $SkipGpu) { $lines += 'GPU device probes (not tests):'; foreach ($k in $probes.Keys) { $lines += ('  {0}: {1}' -f $k, $probes[$k].result) }; $lines += 'GPU checks:'; foreach ($k in $checks.Keys) { $lines += ('  {0}: {1} {2}' -f $k, $checks[$k].class, $checks[$k].reason) } }
$overall = if ($verdicts -contains 'FAIL') { 'FAIL' } elseif (@($verdicts | Where-Object { $_ -ne 'PASS' }).Count) { 'NOT ALL PASSED (BLOCKED, NOT RUN or TIMED OUT items; none of them is a pass)' } else { 'PASS' }
$lines += ''; $lines += ('Overall: ' + $overall)
[IO.File]::WriteAllText((Join-Path $outDir 'summary.txt'), (Hide ($lines -join "`r`n")) + "`r`n", [Text.UTF8Encoding]::new($false))
$lines | ForEach-Object { Write-Host $_ }
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $work
$zip = $outDir + '.zip'
try { Compress-Archive -Path $outDir -DestinationPath $zip -Force; Write-Host ('Results: ' + $zip) } catch { Write-Host ('Results folder: ' + $outDir + ' (the zip could not be written: ' + $_ + ')') }
if ($overall -eq 'PASS') { exit 0 } elseif ($overall -eq 'FAIL') { exit 1 } else { exit 3 }
