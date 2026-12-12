# EightMax 5.23, measurement B: peak memory of the default trainer and rbes at 1,024, 1,536 and 2,048 MiB
# (plan-5.23.json, written before any run; B amendment 3). Runs mwcli --memory523 of release 5.23 (the engine on the
# path of the desktop application: train, then export the state once), one study at a time, with every logical
# processor. Resumable: start it again and it runs what is missing.
param([int]$Seconds = 600, [string]$Out = '', [switch]$Quick, [string]$Threads = '')
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1')
try { $limit = Set-EightMaxThreadLimit $Threads } catch { Write-Host $_.Exception.Message; exit 2 }   # 5.28 (plan-5.28.json item 5)
if ($Quick) { $budgets = @(48, 112); $Seconds = 20 } else { $budgets = @(1024, 1536, 2048) }
if (-not $Out) { $Out = Join-Path $Root $(if ($Quick) { 'memory-5.23-quick' } else { 'memory-5.23-results' }) }
$mw = Assert-Program 'mwcli'
$studies = @('turn8-all', 'river8-all'); $arms = @('default', 'rbes')
$allLogical = [Environment]::ProcessorCount; $logical = $limit;   # 5.28: the threads of each study come from the thread limit
 $total = TotalMiB; $cpu = CpuName
New-Item -ItemType Directory -Force -Path $Out | Out-Null
foreach ($s in $studies) { foreach ($a in $arms) { $f = Join-Path $Kit "specs/$s-$a.json"; if (-not (Test-Path $f)) { throw "$f is missing" } } }
$pj = Get-Content -Raw (Join-Path $Kit 'plan-5.23.json') | ConvertFrom-Json
$planText = [ordered]@{ B = $pj.'B memory at 1,024, 1,536 and 2,048 MiB'; amendment1 = $pj.'B amendment 1'; amendment2 = $pj.'B amendment 2'; amendment3 = $pj.'B amendment 3' } | ConvertTo-Json -Compress -Depth 4
$plan = '{"tool":"EightMax 5.23","part":"memory","engineBuild":"' + $Build + '","quick":' + $(if ($Quick) { 'true' } else { 'false' }) + ',"seconds":' + $Seconds + ',"plan":' + $planText + "}`n"
$planFile = Join-Path $Out 'plan.json'
if (Test-Path $planFile) { if ((Read-Text $planFile) -ne $plan) { Write-Host "$Out holds another plan: not continued. Choose another folder (-Out)."; exit 1 } } else { Write-Utf8 $planFile $plan }
Add-Content -Path (Join-Path $Out 'machine.txt') -Value "processor: $cpu; logical processors: $allLogical; thread limit: $logical; memory MiB: $total; started $(Get-Date -Format s)"
$rowsFile = Join-Path $Out 'rows.jsonl'
$have = @{}; if (Test-Path $rowsFile) { foreach ($l in [System.IO.File]::ReadAllLines($rowsFile)) { if ($l.Length -gt 5) { $r = $l | ConvertFrom-Json; $have["$($r.study)|$($r.trainer)|$($r.budgetMiB)"] = $r } } }
$todo = @(); foreach ($b in $budgets) { foreach ($s in $studies) { foreach ($a in $arms) { if (-not $have.ContainsKey("$s|$a|$b")) { $todo += , @($b, $s, $a) } } } }
Write-Host ("EightMax 5.23: peak memory at {0} MiB{1}" -f ($budgets -join ', '), $(if ($Quick) { ' (QUICK TRIAL - NOT A RESULT)' } else { '' }))
Write-Host ("Processor: $cpu, $allLogical logical processors, thread limit $logical, $total MiB. {0} run(s), one at a time, at most $Seconds s each: at most {1:0} minutes. Close other programs. Results: $Out" -f $todo.Count, ($todo.Count * ($Seconds + 30) / 60))
$k = 0
foreach ($t in $todo) {
  $b = $t[0]; $s = $t[1]; $a = $t[2]; $k++
  $free = FreeMiB; $t0 = Get-Date
  Write-Host ("  {0,2} / {1}  {2,-10} {3,-8} {4,5} MiB  (free memory before: {5} MiB) ..." -f $k, $todo.Count, $s, $a, $b, $free) -NoNewline
  $log = Join-Path $Out "log-$s-$a-$b.txt"
  $spec = Join-Path $Kit "specs/$s-$a.json"
  $res = Join-Path $Out "run-$s-$a-$b.json"; if (Test-Path $res) { Remove-Item -Force $res }
  $p = Start-Process -FilePath $mw -ArgumentList @('--memory523', ('"' + $spec + '"'), ('"' + $res + '"'), "memory=$b", "threads=$logical", "seconds=$Seconds", 'updates=10000000', 'first=100', 'growth=2', 'export=1') -NoNewWindow -PassThru -Wait -RedirectStandardOutput $log -RedirectStandardError ($log + '.err')
  $row = [ordered]@{ study = $s; trainer = $a; budgetMiB = $b; threads = $logical; exit = $p.ExitCode; freeMiBBefore = $free; wallSeconds = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1) }
  if ($p.ExitCode -eq 0 -and (Test-Path $res)) {
    $d = Get-Content -Raw $res | ConvertFrom-Json
    foreach ($key in 'updates', 'trainSeconds', 'tableMiB', 'rows', 'rowsBefore', 'updatesBefore', 'exportMiB', 'rssAfterTrainingMiB') { $row[$key] = $d.$key }
    $row.peakRssMiB = $d.peakMiB; $row.peakTrainedMiB = $d.peakRssMiB.trained; $row.peakExportedMiB = $d.peakRssMiB.exported; $row.peakSource = $d.peakSource
    $row.stop = $d.stop.reason; $row.estimator = $d.estimator; $row.build = $d.build
  } else { $row.error = 'no result: ' + ((Get-Content -Raw ($log + '.err') -ErrorAction SilentlyContinue) -replace '\s+', ' ').Trim() }
  Add-Content -Path $rowsFile -Value ($row | ConvertTo-Json -Compress) -Encoding UTF8
  $have["$s|$a|$b"] = ($row | ConvertTo-Json -Compress | ConvertFrom-Json)
  Write-Host (" peak {0} MiB, {1}" -f $(if ($row.peakRssMiB) { [math]::Round($row.peakRssMiB) } else { '-' }), $(if ($row.stop) { $row.stop } else { 'FAILED' }))
}

# analysis (the rule of plan-5.23.json, B)
# complete (plan, amendment 2): only a run that ended at the table limit (stop reason 'memory budget')
function Complete($r) { return ($r -and -not $r.PSObject.Properties['error'] -and $r.stop -eq 'memory budget') }
$txt = "EightMax 5.23: peak memory of the default trainer and rbes$(if ($Quick) { '  [QUICK TRIAL - NOT A RESULT]' })`nProgram: mwcli --memory523 of release 5.23, build $Build (train, then export the state once; the peak covers both). Processor: $cpu ($logical logical), $total MiB.`n"
$txt += "Studies: the form's Turn and River examples with eight players (turn8-all, river8-all), all hands, Exact cards, External sampling (plan, amendment 2).`nEach run: every logical processor, at most $Seconds s, 10,000,000 updates, or the table limit (memory budget).`n`n"
$txt += "{0,-10} {1,6} {2,-8} {3,10} {4,9} {5,10} {6,-46}`n" -f 'study', 'MiB', 'trainer', 'updates', 'table MiB', 'peak MiB', 'stop'
$perBudget = @(); $cap = $null; $ok = $true; $largest = 0
foreach ($b in $budgets) {
  $m1a = $true; $m1b = $true; $complete = $true; $peak = 0; $diffs = @()
  foreach ($s in $studies) {
    $d = $have["$s|default|$b"]; $r = $have["$s|rbes|$b"]
    foreach ($x in @($d, $r)) { if (-not (Complete $x)) { $complete = $false } else { $peak = [math]::Max($peak, [double]$x.peakRssMiB) } }
    if ((Complete $d) -and (Complete $r)) { $diff = [double]$r.peakRssMiB - [double]$d.peakRssMiB; $diffs += $diff; if ($diff -gt 300) { $m1a = $false } } else { $m1a = $false }
    foreach ($x in @($d, $r)) { if ($x) { $txt += "{0,-10} {1,6} {2,-8} {3,10} {4,9} {5,10} {6,-46}`n" -f $s, $b, $x.trainer, $(if ($x.updates) { $x.updates } else { '-' }), $(if ($x.tableMiB) { [math]::Round([double]$x.tableMiB) } else { '-' }), $(if ($x.peakRssMiB) { [math]::Round([double]$x.peakRssMiB) } else { '-' }), $(if ($x.stop) { $x.stop + $(if (-not (Complete $x)) { ' (LOWER BOUND)' }) } else { 'FAILED: ' + $x.error }) } }
  }
  if ($peak -gt 8192 -or -not $complete) { $m1b = $false }
  $largest = [math]::Max($largest, $peak)
  $holds = $m1a -and $m1b
  if ($ok -and $holds) { $cap = $b } else { $ok = $false }
  $perBudget += ("  {0} MiB: largest peak {1:0} MiB; rbes - default {2} MiB; every run complete: {3}; M1a {4}; M1b {5}" -f $b, $peak, (($diffs | ForEach-Object { '{0:+0.0;-0.0}' -f $_ }) -join ' / '), $(if ($complete) { 'yes' } else { 'NO (a lower bound only)' }), $(if ($m1a) { 'holds' } else { 'fails' }), $(if ($m1b) { 'holds' } else { 'fails' }))
}
$txt += "`nBy budget (M1a: rbes peak <= default peak + 300 MiB; M1b: largest peak <= 8,192 MiB, every run at the table limit):`n" + ($perBudget -join "`n") + "`n"
if ($Quick) { $decision = 'QUICK TRIAL: no decision. This run only shows that the measurement works on this PC.' }
elseif ($cap -eq 2048) { $decision = 'M1a and M1b hold at 1,024, 1,536 and 2,048 MiB: the cap of 1,536 MiB is removed in the next release (Automatic may choose rbes up to 2,048 MiB, the largest budget of the form).' }
elseif ($cap -eq 1536) { $decision = 'M1a and M1b hold up to 1,536 MiB, not at 2,048 MiB: the cap of 1,536 MiB stays.' }
elseif ($cap -eq 1024) { $decision = 'M1a and M1b hold at 1,024 MiB, not at 1,536 MiB: the cap is lowered to 1,024 MiB in the next release.' }
else { $decision = 'M1a or M1b fails at 1,024 MiB: the cap is lowered to 224 MiB in the next release.' }
$txt += "`nDECISION BY THE RULE OF THE PLAN: $decision`n"
$dmax = 0; foreach ($v in $have.Values) { if ($v.trainer -eq 'default' -and (Complete $v)) { $dmax = [math]::Max($dmax, [double]$v.peakRssMiB) } }
if ($dmax -gt 8192) { $txt += "FINDING: the default trainer also peaked above 8,192 MiB ($([math]::Round($dmax)) MiB): the memory budget of the form bounds the table, not the program. This is separate from the cap of rbes.`n" }
if ($largest -gt 12288) { $txt += "FINDING: a peak above 12,288 MiB ($([math]::Round($largest)) MiB) on this PC with $total MiB; the form's largest budgets may not fit in memory.`n" }
Write-Utf8 (Join-Path $Out 'summary.txt') $txt
$all = @(); foreach ($v in $have.Values) { $all += $v }
Write-Utf8 (Join-Path $Out 'summary.json') ([ordered]@{ tool = 'EightMax 5.23'; part = 'memory'; engineBuild = $Build; quick = [bool]$Quick; processor = $cpu; logicalProcessors = $logical; memoryMiB = $total; capMiB = $cap; largestPeakMiB = $largest; decision = $decision; runs = $all } | ConvertTo-Json -Depth 5)
Write-Host ""; Write-Host $txt
if (($have.Values | Where-Object { $_.PSObject.Properties['error'] }).Count) { exit 1 }; exit 0
