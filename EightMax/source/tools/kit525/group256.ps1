# EightMax 5.25, item 3 on your PC: rbes against the default trainer with Compact and Detailed hand groups at 256 s
# (source\tools\plan-5.25.json: item 3, amendments 1 and 2, written before any run). The grouped flop starts that rbes
# accepts: rg-hu-flop and rg-flop3c, each with Compact and Detailed groups; seeds 5251 to 5260 paired.
# One unit = one spec of kit525\specs: eqtime --unit525 trains both arms one after the other on one logical processor
# (order alternating with the seed), 256 s each, exact NashConv in the same process, then the default arm again at
# rbes's deal count (equal deals, information). Resumable: start it again and it runs the units that are missing.
param([int]$Jobs = 0, [string]$Out = '', [switch]$Quick, [string]$Threads = '')
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1')
try { $limit = Set-EightMaxThreadLimit $Threads } catch { Write-Host $_.Exception.Message; exit 2 }   # 5.28 (plan-5.28.json item 5)
$pairs = @(@('rg-hu-flop', 'compact'), @('rg-hu-flop', 'detailed'), @('rg-flop3c', 'compact'), @('rg-flop3c', 'detailed'))
if ($Quick) { $seeds = 5251..5252; $budget = 2; $need = 2 } else { $seeds = 5251..5260; $budget = 256; $need = 10 }
if (-not $Out) { $Out = Join-Path $Root $(if ($Quick) { 'grouped-rbes-quick' } else { 'grouped-rbes-results' }) }
$eq = Assert-Program 'eqtime'
$allLogical = [Environment]::ProcessorCount; $logical = $limit   # 5.28: runs at a time and their processors come from the thread limit
if ($Jobs -le 0) { $Jobs = [math]::Max(1, [math]::Min(6, [math]::Floor($logical / 4))) }
$Jobs = [math]::Min($Jobs, 6)
New-Item -ItemType Directory -Force -Path (Join-Path $Out 'units') | Out-Null
$planAll = Get-Content -Raw (Join-Path (Split-Path -Parent $Kit) 'plan-5.25.json') | ConvertFrom-Json
$planText = [ordered]@{ item3 = $planAll.'item 3 rbes with hand groups'; amendment1 = $planAll.'amendment 1'; amendment2 = $planAll.'amendment 2' } | ConvertTo-Json -Compress -Depth 4
$plan = '{"tool":"EightMax 5.25","part":"grouped-rbes-256","engineBuild":"' + $Build + '","quick":' + $(if ($Quick) { 'true' } else { 'false' }) + ',"plan":' + $planText + "}`n"
$planFile = Join-Path $Out 'plan.json'
if (Test-Path $planFile) { if ((Read-Text $planFile) -ne $plan) { Write-Host "$Out holds another plan: not continued. Choose another folder (-Out)."; exit 1 } } else { Write-Utf8 $planFile $plan }
$cpu = CpuName
Add-Content -Path (Join-Path $Out 'machine.txt') -Value "processor: $cpu; logical processors: $allLogical; thread limit: $logical; memory MiB: $(TotalMiB); free MiB: $(FreeMiB); jobs: $Jobs; started $(Get-Date -Format s)"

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

function UnitFile($g, $ab, $s) { Join-Path (Join-Path $Out 'units') ("$g-$ab-$s-$($budget)s.jsonl") }
function SpecFile($g, $ab, $s) { Join-Path (Join-Path $Kit 'specs') ("$g-$ab-$s.json") }
$todo = @(); foreach ($s in $seeds) { foreach ($p in $pairs) { if (-not (Test-Path (UnitFile $p[0] $p[1] $s))) { $todo += , @($p[0], $p[1], $s) } } }
$rounds = [math]::Ceiling($todo.Count / $Jobs)
Write-Host ("EightMax 5.25: rbes against the default trainer with hand groups at {0} s{1}" -f $budget, $(if ($Quick) { ' (QUICK TRIAL - NOT A RESULT)' } else { '' }))
Write-Host ("Processor: $cpu, $allLogical logical processors, thread limit $logical; $Jobs unit(s) at a time. {0} unit(s) to run: about {1:0.0} hours. Results: $Out" -f $todo.Count, ($rounds * (2.3 * $budget + 60) / 3600 + 0.05))
$slots = @($null) * $Jobs; $next = 0; $done = 0; $failed = 0; $t0 = Get-Date
while ($next -lt $todo.Count -or ($slots | Where-Object { $_ })) {
  for ($j = 0; $j -lt $Jobs; $j++) {
    $p = $slots[$j]
    if ($p -and $p.Proc.HasExited) {
      $done++; if ($p.Proc.ExitCode -ne 0 -or -not (Test-Path (UnitFile $p.G $p.A $p.S))) { $failed++ }
      $el = ((Get-Date) - $t0).TotalMinutes
      Write-Host ("  {0,3} / {1}  {2,-10} {3,-8} seed {4}  {5}   elapsed {6:0.0} min, about {7:0.0} min left" -f $done, $todo.Count, $p.G, $p.A, $p.S, $(if ($p.Proc.ExitCode) { 'FAILED' } else { 'done' }), $el, ($el / $done * ($todo.Count - $done)))
      $slots[$j] = $null
    }
    if (-not $slots[$j] -and $next -lt $todo.Count) {
      $g = $todo[$next][0]; $ab = $todo[$next][1]; $s = $todo[$next][2]; $next++
      $c = if ($Jobs * 2 -le $logical) { 2 * $j } else { $j }
      $args_ = @('--unit525', ('"' + (SpecFile $g $ab $s) + '"'), $g, $ab, "$s", "$budget", "$c", ('"' + (UnitFile $g $ab $s) + '"'))
      $proc = Start-Process -FilePath $eq -ArgumentList $args_ -NoNewWindow -PassThru; $null = $proc.Handle  # keeps the exit code readable (Windows PowerShell 5.1)
      $slots[$j] = [pscustomobject]@{ Proc = $proc; G = $g; A = $ab; S = $s }
    }
  }
  Start-Sleep -Milliseconds 500
}
if ($failed) { Write-Host "$failed unit(s) did not run. Start it again to retry them." }

# analysis (plan-5.25.json item 3 with amendment 2: one family of 4 intervals, each at level 0.05/4)
$raw = New-Object System.Text.StringBuilder; $rows = 0; $errors = 0; $cells = @{}
foreach ($p in $pairs) { foreach ($s in $seeds) { $f = UnitFile $p[0] $p[1] $s; if (-not (Test-Path $f)) { continue }
  foreach ($l in [System.IO.File]::ReadAllLines($f)) { if ($l.Length -lt 5) { continue }; [void]$raw.Append($l + "`n"); $rows++
    $r = $l | ConvertFrom-Json
    if ($r.PSObject.Properties['error']) { $errors++; continue }
    $cells["$($p[0])|$($p[1])|$s|$($r.arm)|$($r.kind)"] = $r } } }
Write-Utf8 (Join-Path $Out 'raw.jsonl') $raw.ToString()
$family = $pairs.Count; $level = 0.05 / $family
$txt = "EightMax 5.25: rbes against the default trainer with hand groups at $budget s$(if ($Quick) { '  [QUICK TRIAL - NOT A RESULT]' })`n"
$txt += "Program: eqtime of release 5.25, build $Build. Processor: $cpu ($logical logical).`nRows $rows, errors $errors.`nL1 self-check (5.22 item 2, the 5.13 Linux values): 12 of 12 identical: PASSED`n`n"
$txt += "Ratio = geometric mean over seeds of NashConv(rbes) / NashConv(default) at equal time; below 1 favours rbes.`nOne family: $family intervals, each at level 0.05/$family. Equal deals: the same ratio against the default at rbes's deal count (information).`n`n"
$txt += "{0,-11} {1,-9} {2,6} {3,6} {4,-18} {5,-11} {6,12}`n" -f 'game', 'grouping', 'seeds', 'ratio', 'interval', 'verdict', 'equal deals'
$res = @(); $incomplete = $false
foreach ($p in $pairs) {
  $x = @(); $xd = @(); $limitR = 0
  foreach ($s in $seeds) { $d = $cells["$($p[0])|$($p[1])|$s|default|time"]; $r = $cells["$($p[0])|$($p[1])|$s|rbes|time"]; $e = $cells["$($p[0])|$($p[1])|$s|default|deals"]
    if ($d -and $r) { if ($r.limitReached -and -not $d.limitReached) { $limitR++ }
      if ($d.nashConv -gt 0 -and $r.nashConv -gt 0) { $x += [math]::Log($r.nashConv / $d.nashConv) } }
    if ($e -and $r -and $e.nashConv -gt 0 -and $r.nashConv -gt 0) { $xd += [math]::Log($r.nashConv / $e.nashConv) } }
  $n = $x.Count; $ratio = [double]::NaN; $lo = [double]::NaN; $hi = [double]::NaN; $verdict = 'incomplete'
  if ($n -ge 2) {
    $m = ($x | Measure-Object -Average).Average; $sd = [math]::Sqrt((($x | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($n - 1))
    $tq = TQuantile (1 - $level / 2) ($n - 1); $lo = [math]::Exp($m - $tq * $sd / [math]::Sqrt($n)); $hi = [math]::Exp($m + $tq * $sd / [math]::Sqrt($n)); $ratio = [math]::Exp($m)
    if ($n -ge $need) { $verdict = if ($hi -lt 1) { 'better' } elseif ($lo -gt 1) { 'worse' } else { 'unresolved' } }
  }
  if ($verdict -eq 'incomplete') { $incomplete = $true }
  $eqd = if ($xd.Count) { [math]::Exp(($xd | Measure-Object -Average).Average) } else { [double]::NaN }
  $txt += "{0,-11} {1,-9} {2,6} {3,6} {4,-18} {5,-11} {6,12}`n" -f $p[0], $p[1], $n, (F3 $ratio), ("[" + (F3 $lo) + ", " + (F3 $hi) + "]"), $verdict, (F3 $eqd)
  $res += [ordered]@{ game = $p[0]; grouping = $p[1]; seeds = $n; ratio = $ratio; low = $lo; high = $hi; verdict = $verdict; equalDealsRatio = $eqd; rbesOnlyAtTableLimit = $limitR }
}
$conf = @()
foreach ($ab in @('compact', 'detailed')) {
  $two = @($res | Where-Object { $_.grouping -eq $ab })
  $ok = (@($two | Where-Object { $_.verdict -eq 'better' -and $_.rbesOnlyAtTableLimit -eq 0 }).Count -eq 2)
  $conf += [ordered]@{ grouping = $ab; confirmed = $ok }
  $txt += "`n$($ab): rbes better on both games at $budget s with no table limit reached by rbes alone: $(if ($ok) { 'YES' } else { 'no' })"
}
if ($Quick) { $decision = 'QUICK TRIAL: no decision. This run only shows that the measurement works on this PC.' }
elseif ($incomplete) { $decision = 'Incomplete (fewer than 10 valid seeds on a pair): no verdict. Start the launcher again.' }
else { $decision = 'Recorded. Whether a YES above counts depends on the development-machine result for that grouping (FINAL-REPORT-5.25.md, item 3): it counts only for a grouping that was a candidate there; otherwise this run is information. Automatic does not change in 5.25 either way.' }
$txt += "`n`nDECISION BY THE RULE OF THE PLAN: $decision`n`nNo percentage of GTO follows from any of this. The games are small reference games with exact evaluation.`n"
Write-Utf8 (Join-Path $Out 'summary.txt') $txt
$js = [ordered]@{ tool = 'EightMax 5.25'; part = 'grouped-rbes-256'; engineBuild = $Build; quick = [bool]$Quick; budgetSeconds = $budget; rows = $rows; errors = $errors; l1 = 'PASSED'; family = $family; pairs = $res; confirmedOnThisPc = $conf; decision = $decision; processor = $cpu; logicalProcessors = $logical }
Write-Utf8 (Join-Path $Out 'summary.json') ($js | ConvertTo-Json -Depth 5)
Write-Host ""; Write-Host $txt
if ($failed -or $incomplete) { exit 1 }; exit 0
