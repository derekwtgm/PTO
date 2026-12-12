# EightMax 5.25, item 2 on your PC: the candidate rbes-5.25-uniform (rbes-5.10-v1 with uniform weighting) on the 20
# seeds of rg-river3, each trained to the deal count rbes-5.10-v1 reached there in 1,024 s on your PC in 5.23
# (source\tools\plan-5.25.json: item 2 "fix" and amendment 4, written before any run of this check).
# Training at a fixed deal count is deterministic, so rbes-5.10-v1's NashConv at those counts is already recorded
# (kit525\uniform-reference.json, from release-5.23\your-pc\rbes-1024-results\raw.jsonl); only the candidate runs.
# R: the candidate's bits on seeds 5145, 5139 and 5142 must equal the development machine's (a mismatch stops the verdict).
# Resumable: start it again and it runs the units that are missing.
param([int]$Jobs = 0, [string]$Out = '', [switch]$Quick, [string]$Threads = '')
. (Join-Path $PSScriptRoot 'common.ps1')
. (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1')
try { $limit = Set-EightMaxThreadLimit $Threads } catch { Write-Host $_.Exception.Message; exit 2 }   # 5.28 (plan-5.28.json item 5)
$ref = Get-Content -Raw (Join-Path $Kit 'uniform-reference.json') | ConvertFrom-Json
$rows = @($ref.seeds)
if ($Quick) { $rows = @($rows | Where-Object { $_.seed -eq 5145 -or $_.seed -eq 5139 }); $scale = 1000 } else { $scale = 1 }
if (-not $Out) { $Out = Join-Path $Root $(if ($Quick) { 'rbes-uniform-quick' } else { 'rbes-uniform-results' }) }
$eq = Assert-Program 'eqtime'
$allLogical = [Environment]::ProcessorCount; $logical = $limit   # 5.28: runs at a time and their processors come from the thread limit
if ($Jobs -le 0) { $Jobs = [math]::Max(1, [math]::Min(6, [math]::Floor($logical / 4))) }
$Jobs = [math]::Min($Jobs, 6)
New-Item -ItemType Directory -Force -Path (Join-Path $Out 'units') | Out-Null
$planAll = Get-Content -Raw (Join-Path (Split-Path -Parent $Kit) 'plan-5.25.json') | ConvertFrom-Json
$planText = [ordered]@{ item2 = $planAll.'item 2 rbes blow-ups'; amendment4 = $planAll.'amendment 4' } | ConvertTo-Json -Compress -Depth 4
$plan = '{"tool":"EightMax 5.25","part":"rbes-uniform","engineBuild":"' + $Build + '","quick":' + $(if ($Quick) { 'true' } else { 'false' }) + ',"plan":' + $planText + "}`n"
$planFile = Join-Path $Out 'plan.json'
if (Test-Path $planFile) { if ((Read-Text $planFile) -ne $plan) { Write-Host "$Out holds another plan: not continued. Choose another folder (-Out)."; exit 1 } } else { Write-Utf8 $planFile $plan }
$cpu = CpuName
Add-Content -Path (Join-Path $Out 'machine.txt') -Value "processor: $cpu; logical processors: $allLogical; thread limit: $logical; memory MiB: $(TotalMiB); jobs: $Jobs; started $(Get-Date -Format s)"
function Deals($r) { [long]([math]::Floor([double]$r.deals / $scale)) }
function UnitFile($r) { Join-Path (Join-Path $Out 'units') ("rg-river3-$($r.seed)-$(Deals $r).jsonl") }
# the three reproduction seeds first, so a mismatch shows early
$order = @($rows | Where-Object { $_.candidateBitsDev }) + @($rows | Where-Object { -not $_.candidateBitsDev })
$todo = @($order | Where-Object { -not (Test-Path (UnitFile $_)) })
Write-Host ("EightMax 5.25: rbes-5.25-uniform on rg-river3 at your rbes-5.10-v1 deal counts{0}" -f $(if ($Quick) { ' (QUICK TRIAL, 1/1000 of the deals - NOT A RESULT)' } else { '' }))
Write-Host ("Processor: $cpu, $allLogical logical processors, thread limit $logical; $Jobs run(s) at a time. {0} run(s) to do: about {1:0.0} hours. Results: $Out" -f $todo.Count, ([math]::Ceiling($todo.Count / $Jobs) * 1100 / $scale / 3600 + 0.02))
$slots = @($null) * $Jobs; $next = 0; $done = 0; $failed = 0; $t0 = Get-Date
while ($next -lt $todo.Count -or ($slots | Where-Object { $_ })) {
  for ($j = 0; $j -lt $Jobs; $j++) {
    $p = $slots[$j]
    if ($p -and $p.Proc.HasExited) {
      $done++; if ($p.Proc.ExitCode -ne 0 -or -not (Test-Path (UnitFile $p.R))) { $failed++ }
      $el = ((Get-Date) - $t0).TotalMinutes
      Write-Host ("  {0,3} / {1}  seed {2}  {3}   elapsed {4:0.0} min, about {5:0.0} min left" -f $done, $todo.Count, $p.R.seed, $(if ($p.Proc.ExitCode) { 'FAILED' } else { 'done' }), $el, ($el / $done * ($todo.Count - $done)))
      $slots[$j] = $null
    }
    if (-not $slots[$j] -and $next -lt $todo.Count) {
      $r = $todo[$next]; $next++
      $c = if ($Jobs * 2 -le $logical) { 2 * $j } else { $j }
      $args_ = @('--unit525u', 'rg-river3', "$($r.seed)", "$(Deals $r)", "$c", ('"' + (UnitFile $r) + '"'))
      $proc = Start-Process -FilePath $eq -ArgumentList $args_ -NoNewWindow -PassThru; $null = $proc.Handle
      $slots[$j] = [pscustomobject]@{ Proc = $proc; R = $r }
    }
  }
  Start-Sleep -Milliseconds 500
}
if ($failed) { Write-Host "$failed run(s) did not finish. Start it again to retry them." }

# analysis (amendment 4, part 2)
$raw = New-Object System.Text.StringBuilder; $x = @(); $errors = 0; $repro = @(); $lines = ''
foreach ($r in $rows) { $f = UnitFile $r; if (-not (Test-Path $f)) { continue }
  foreach ($l in [System.IO.File]::ReadAllLines($f)) { if ($l.Length -lt 5) { continue }; [void]$raw.Append($l + "`n")
    $u = $l | ConvertFrom-Json
    if ($u.PSObject.Properties['error']) { $errors++; continue }
    if ($r.candidateBitsDev -and -not $Quick) { $repro += [ordered]@{ seed = $r.seed; bits = $u.bits; development = $r.candidateBitsDev; equal = ($u.bits -eq $r.candidateBitsDev) } }
    if (-not $Quick -and $u.nashConv -gt 0) { $x += [math]::Log($u.nashConv / [double]$r.rbes510NashConv) }
    $lines += "{0,6} {1,12} {2,14} {3,14} {4,7}`n" -f $r.seed, (Deals $r), ([double]$u.nashConv).ToString('0.000000000', [Globalization.CultureInfo]::InvariantCulture), ([double]$r.rbes510NashConv).ToString('0.000000000', [Globalization.CultureInfo]::InvariantCulture), $(if ($Quick) { '-' } else { F3 ($u.nashConv / [double]$r.rbes510NashConv) }) } }
Write-Utf8 (Join-Path $Out 'raw.jsonl') $raw.ToString()
$n = $x.Count; $ratio = [double]::NaN; $lo = [double]::NaN; $hi = [double]::NaN
if ($n -ge 2) { $m = ($x | Measure-Object -Average).Average; $sd = [math]::Sqrt((($x | ForEach-Object { ($_ - $m) * ($_ - $m) } | Measure-Object -Sum).Sum) / ($n - 1))
  $tq = TQuantile 0.975 ($n - 1); $lo = [math]::Exp($m - $tq * $sd / [math]::Sqrt($n)); $hi = [math]::Exp($m + $tq * $sd / [math]::Sqrt($n)); $ratio = [math]::Exp($m) }
$reproOk = ($repro.Count -eq 3) -and (@($repro | Where-Object { -not $_.equal }).Count -eq 0)
$txt = "EightMax 5.25: rbes-5.25-uniform on rg-river3 at your rbes-5.10-v1 deal counts$(if ($Quick) { '  [QUICK TRIAL - NOT A RESULT]' })`n"
$txt += "Program: eqtime of release 5.25, build $Build. Processor: $cpu ($logical logical). Errors $errors.`n`n"
$txt += "{0,6} {1,12} {2,14} {3,14} {4,7}`n" -f 'seed', 'deals', 'NC candidate', 'NC rbes-5.10', 'ratio'
$txt += $lines
if ($Quick) { $decision = 'QUICK TRIAL: no decision. This run only shows that the check works on this PC.' }
else {
  $txt += "`nReproduction of the development machine's bits (5145, 5139, 5142): " + (($repro | ForEach-Object { "$($_.seed) $(if ($_.equal) { 'equal' } else { 'DIFFERENT' })" }) -join ', ') + "`n"
  $txt += "Paired geometric-mean ratio candidate / rbes-5.10-v1 over $n seeds: $(F3 $ratio), 95% interval [$(F3 $lo), $(F3 $hi)]`n"
  if (-not $reproOk) { $decision = 'NO VERDICT: this PC did not reproduce the development machine''s bits on the three seeds (or they are missing). Send back the folder.' }
  elseif ($n -lt 20) { $decision = "Incomplete ($n of 20 seeds): start the launcher again." }
  elseif ($hi -le 1) { $decision = 'PART 2 MET: the 95% interval is not above 1. With part 1 (met on the development machine) the fix rule holds; a later release may offer rbes-5.25-uniform as an explicit setting.' }
  else { $decision = 'PART 2 NOT MET: the 95% interval reaches above 1. rbes-5.25-uniform is not offered; rbes-5.10-v1 stays as it is.' }
}
$txt += "`nDECISION BY THE RULE OF THE PLAN: $decision`n`nNo percentage of GTO follows from any of this. rg-river3 is a small reference game with exact evaluation.`n"
Write-Utf8 (Join-Path $Out 'summary.txt') $txt
$js = [ordered]@{ tool = 'EightMax 5.25'; part = 'rbes-uniform'; engineBuild = $Build; quick = [bool]$Quick; seeds = $n; ratio = $ratio; low = $lo; high = $hi; reproduction = $repro; errors = $errors; decision = $decision; processor = $cpu; logicalProcessors = $logical }
Write-Utf8 (Join-Path $Out 'summary.json') ($js | ConvertTo-Json -Depth 5)
Write-Host ""; Write-Host $txt
if ($failed -or ($n -lt 20 -and -not $Quick)) { exit 1 }; exit 0
