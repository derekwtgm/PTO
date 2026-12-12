# EightMax 5.23, measurement A: rbes against the default trainer at 1,024 s on rg-turn4 and rg-river3
# (plan-5.23.json, written before any run). Runs eqtime of release 5.23 (--unit522, the unit runner of 5.22 item 2;
# the engine of 5.22, unchanged). Resumable: start it again and it runs the units that are missing.
param([int]$Jobs = 0, [string]$Out = '', [switch]$Quick, [string]$Threads = '')
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1')
try { $limit = Set-EightMaxThreadLimit $Threads } catch { Write-Host $_.Exception.Message; exit 2 }   # 5.28 (plan-5.28.json item 5)
$games = @('rg-turn4', 'rg-river3')
if ($Quick) { $seeds = 5131..5133; $budget = 2; $need = 3 } else { $seeds = 5131..5150; $budget = 1024; $need = 18 }
if (-not $Out) { $Out = Join-Path $Root $(if ($Quick) { 'rbes-1024-quick' } else { 'rbes-1024-results' }) }
$eq = Assert-Program 'eqtime'
$allLogical = [Environment]::ProcessorCount; $logical = $limit   # 5.28: runs at a time and their processors come from the thread limit
if ($Jobs -le 0) { $Jobs = [math]::Max(1, [math]::Min(6, [math]::Floor($logical / 4))) }
New-Item -ItemType Directory -Force -Path (Join-Path $Out 'units') | Out-Null
$planText = (Get-Content -Raw (Join-Path $Kit 'plan-5.23.json') | ConvertFrom-Json).'A rbes at 1,024 s on rg-turn4 and rg-river3' | ConvertTo-Json -Compress -Depth 4
$plan = '{"tool":"EightMax 5.23","part":"rbes-1024","engineBuild":"' + $Build + '","quick":' + $(if ($Quick) { 'true' } else { 'false' }) + ',"plan":' + $planText + "}`n"
$planFile = Join-Path $Out 'plan.json'
if (Test-Path $planFile) { if ((Read-Text $planFile) -ne $plan) { Write-Host "$Out holds another plan: not continued. Choose another folder (-Out)."; exit 1 } } else { Write-Utf8 $planFile $plan }
$cpu = CpuName
Add-Content -Path (Join-Path $Out 'machine.txt') -Value "processor: $cpu; logical processors: $allLogical; thread limit: $logical; memory MiB: $(TotalMiB); jobs: $Jobs; started $(Get-Date -Format s)"

# L1: the self-check of 5.22 item 2 with the same eqtime (12 NashConv bits of the 5.13 Linux build)
$l1Dir = Join-Path $Out 'l1'
$l1Sum = Join-Path $l1Dir 'summary.txt'
if (-not ((Test-Path $l1Sum) -and ((Read-Text $l1Sum) -match '12 of 12 identical: PASSED'))) {
  Write-Host 'L1 self-check (eqtime rbes-long --quick, two to five minutes) ...'
  & $eq rbes-long --quick --out $l1Dir | Out-Null
}
$l1 = (Test-Path $l1Sum) -and ((Read-Text $l1Sum) -match '12 of 12 identical: PASSED')
if (-not $l1) { Write-Host 'L1 FAILED: this eqtime does not reproduce the 5.13 values. Nothing of this run counts; send back the folder.'; exit 1 }
Write-Host 'L1 self-check: 12 of 12 identical: PASSED'

# the units: one game, seed and budget; both arms one after the other on one processor (eqtime --unit522)
function UnitFile($g, $s) { Join-Path (Join-Path $Out 'units') ("$g-$s-$($budget)s.jsonl") }
$todo = @(); foreach ($s in $seeds) { foreach ($g in $games) { if (-not (Test-Path (UnitFile $g $s))) { $todo += , @($g, $s) } } }
$rounds = [math]::Ceiling($todo.Count / $Jobs)
Write-Host ("EightMax 5.23: rbes against the default trainer at {0} s on rg-turn4 and rg-river3{1}" -f $budget, $(if ($Quick) { ' (QUICK TRIAL - NOT A RESULT)' } else { '' }))
Write-Host ("Processor: $cpu, $allLogical logical processors, thread limit $logical; $Jobs unit(s) at a time. {0} unit(s) to run: about {1:0.0} hours. Results: $Out" -f $todo.Count, ($rounds * 2 * $budget / 3600 + 0.05))
$slots = @($null) * $Jobs; $next = 0; $done = 0; $failed = 0; $t0 = Get-Date
while ($next -lt $todo.Count -or ($slots | Where-Object { $_ })) {
  for ($j = 0; $j -lt $Jobs; $j++) {
    $p = $slots[$j]
    if ($p -and $p.Proc.HasExited) {
      $done++; if ($p.Proc.ExitCode -ne 0 -or -not (Test-Path (UnitFile $p.G $p.S))) { $failed++ }
      $el = ((Get-Date) - $t0).TotalMinutes
      Write-Host ("  {0,3} / {1}  {2,-10} seed {3}  {4}   elapsed {5:0.0} min, about {6:0.0} min left" -f $done, $todo.Count, $p.G, $p.S, $(if ($p.Proc.ExitCode) { 'FAILED' } else { 'done' }), $el, ($el / $done * ($todo.Count - $done)))
      $slots[$j] = $null
    }
    if (-not $slots[$j] -and $next -lt $todo.Count) {
      $g = $todo[$next][0]; $s = $todo[$next][1]; $next++
      $c = if ($Jobs * 2 -le $logical) { 2 * $j } else { $j }
      $args_ = @('--unit522', $g, "$s", "$budget", "$c", ('"' + $Out + '"'), '0')
      $proc = Start-Process -FilePath $eq -ArgumentList $args_ -NoNewWindow -PassThru; $null = $proc.Handle  # keeps the exit code readable (Windows PowerShell 5.1)
      $slots[$j] = [pscustomobject]@{ Proc = $proc; G = $g; S = $s }
    }
  }
  Start-Sleep -Milliseconds 500
}
if ($failed) { Write-Host "$failed unit(s) did not run. Start it again to retry them." }

# analysis (the rule of plan-5.23.json, A)
$raw = New-Object System.Text.StringBuilder; $rows = 0; $errors = 0; $cells = @{}
foreach ($g in $games) { foreach ($s in $seeds) { $f = UnitFile $g $s; if (-not (Test-Path $f)) { continue }
  foreach ($l in [System.IO.File]::ReadAllLines($f)) { if ($l.Length -lt 5) { continue }; [void]$raw.Append($l + "`n"); $rows++
    $r = $l | ConvertFrom-Json
    if ($r.PSObject.Properties['error']) { $errors++; continue }
    if ($r.kind -eq 'time') { $cells["$g|$s|$($r.arm)"] = $r } } } }
Write-Utf8 (Join-Path $Out 'raw.jsonl') $raw.ToString()
$family = $games.Count; $level = 0.05 / $family
$trend = @{ 'rg-turn4' = @(0.567, 0.667, 0.888, 0.941, 0.990); 'rg-river3' = @(0.445, 0.480, 0.463, 0.621, 0.776) }
$txt = "EightMax 5.23: rbes against the default trainer at $budget s on rg-turn4 and rg-river3$(if ($Quick) { '  [QUICK TRIAL - NOT A RESULT]' })`n"
$txt += "Program: eqtime of release 5.23, build $Build. Processor: $cpu ($logical logical).`nRows $rows, errors $errors.`nL1 self-check (5.22 item 2, the 5.13 Linux values): 12 of 12 identical: PASSED`n`n"
$txt += "Ratio = geometric mean over seeds of NashConv(rbes) / NashConv(default); below 1 favours rbes.`nOne family: $family intervals, each at level 0.05/$family.`n`n"
$txt += "{0,-14} {1,6} {2,6} {3,-18} {4,-11} {5,11} {6,11}`n" -f 'game', 'seeds', 'ratio', 'interval', 'verdict', 'NC default', 'NC rbes'
$res = @(); $worse = @(); $limitR = 0; $limitD = 0; $incomplete = $false
foreach ($g in $games) {
  $x = @(); $nd = @(); $nr = @()
  foreach ($s in $seeds) { $d = $cells["$g|$s|default"]; $r = $cells["$g|$s|rbes"]
    if ($d -and $r) { if ($r.limitReached -and -not $d.limitReached) { $limitR++ }; if ($d.limitReached -and -not $r.limitReached) { $limitD++ }
      if ($d.nashConv -gt 0 -and $r.nashConv -gt 0) { $x += [math]::Log($r.nashConv / $d.nashConv); $nd += $d.nashConv; $nr += $r.nashConv } } }
  $n = $x.Count; $ratio = [double]::NaN; $lo = [double]::NaN; $hi = [double]::NaN; $verdict = 'incomplete'
  if ($n -ge 2) {
    $m = ($x | Measure-Object -Average).Average; $sd = [math]::Sqrt((($x | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($n - 1))
    $tq = TQuantile (1 - $level / 2) ($n - 1); $lo = [math]::Exp($m - $tq * $sd / [math]::Sqrt($n)); $hi = [math]::Exp($m + $tq * $sd / [math]::Sqrt($n)); $ratio = [math]::Exp($m)
    if ($n -ge $need) { $verdict = if ($hi -lt 1) { 'better' } elseif ($lo -gt 1) { 'worse' } else { 'unresolved' } }
  }
  if ($verdict -eq 'incomplete') { $incomplete = $true }; if ($verdict -eq 'worse') { $worse += $g }
  $gm = { param($a) if ($a.Count) { [math]::Exp((($a | ForEach-Object { [math]::Log($_) }) | Measure-Object -Average).Average) } else { [double]::NaN } }
  $txt += "{0,-14} {1,6} {2,6} {3,-18} {4,-11} {5,11} {6,11}`n" -f $g, $n, (F3 $ratio), ("[" + (F3 $lo) + ", " + (F3 $hi) + "]"), $verdict, (& $gm $nd).ToString('0.000000', [Globalization.CultureInfo]::InvariantCulture), (& $gm $nr).ToString('0.000000', [Globalization.CultureInfo]::InvariantCulture)
  $res += [ordered]@{ game = $g; seeds = $n; ratio = $ratio; low = $lo; high = $hi; verdict = $verdict }
}
$txt += "`nTrend (information): ratio by budget; 1 to 16 s from 5.13, 64 and 256 s from 5.22, on your PC.`n"
$txt += "{0,-14} {1,6} {2,6} {3,6} {4,6} {5,6} {6,7}`n" -f 'game', '1 s', '4 s', '16 s', '64 s', '256 s', "$budget s"
foreach ($i in 0..($games.Count - 1)) { $g = $games[$i]; $t = $trend[$g]; $txt += "{0,-14} {1,6} {2,6} {3,6} {4,6} {5,6} {6,7}`n" -f $g, (F3 $t[0]), (F3 $t[1]), (F3 $t[2]), (F3 $t[3]), (F3 $t[4]), (F3 $res[$i].ratio) }
$txt += "`nTable limit: rbes only $limitR, default only $limitD.`n"
if ($Quick) { $decision = 'QUICK TRIAL: no decision. This run only shows that the measurement works on this PC.' }
elseif ($worse.Count -or $limitR) { $decision = "W1024: rbes is worse on $($worse -join ', ')$(if ($limitR) { "; rbes reached the table limit where the default did not ($limitR)" }). By the rule, the automatic choice of rbes is withdrawn in the next release." }
elseif ($incomplete) { $decision = 'Incomplete (fewer than 18 valid seeds on a game): no verdict. Start the launcher again.' }
else { $decision = 'W1024 not triggered: rbes is worse on neither game. The automatic choice stays. ' + (($res | ForEach-Object { "$($_.game) $($_.verdict)" }) -join ', ') + '.' }
$txt += "`nDECISION BY THE RULE OF THE PLAN: $decision`n`nNo percentage of GTO follows from any of this. The games are small reference games with exact evaluation.`n"
Write-Utf8 (Join-Path $Out 'summary.txt') $txt
$js = [ordered]@{ tool = 'EightMax 5.23'; part = 'rbes-1024'; engineBuild = $Build; quick = [bool]$Quick; budgetSeconds = $budget; rows = $rows; errors = $errors; l1 = 'PASSED'; family = $family; games = $res; tableLimit = @{ rbesOnly = $limitR; defaultOnly = $limitD }; decision = $decision; processor = $cpu; logicalProcessors = $logical }
Write-Utf8 (Join-Path $Out 'summary.json') ($js | ConvertTo-Json -Depth 5)
Write-Host ""; Write-Host $txt
if ($failed -or $incomplete) { exit 1 }; exit 0
