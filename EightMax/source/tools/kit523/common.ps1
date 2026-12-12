# EightMax 5.23: shared helpers of the 5.23 measurements (source\tools\kit523; plan-5.23.json).
# They run the programs of THIS release folder and refuse any other build: each program must name the build of
# BUILD-INFO.json (version 5.23), which source\tools\verify_build.js ties to the source.
$ErrorActionPreference = 'Stop'
$Kit = $PSScriptRoot
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $Kit))
$OnWindows = ($env:OS -eq 'Windows_NT')
$InfoFile = Join-Path $Root 'BUILD-INFO.json'
if (-not (Test-Path -LiteralPath $InfoFile)) { throw "$InfoFile is missing: run the 5.23 launchers from the EightMax folder of release 5.23." }
$Info = Get-Content -Raw -LiteralPath $InfoFile | ConvertFrom-Json
$Build = [string]$Info.build
# 5.24 (plan-5.24.json, amendment 1): the measurements of 5.23 also run on 5.24, with the programs of its BUILD-INFO.json
# 5.25 (plan-5.25.json, amendment 3): and on 5.25 (the validation script's section "5.23" runs check.ps1)
if ([string]$Info.version -ne '5.23' -and [string]$Info.version -ne '5.24' -and [string]$Info.version -ne '5.25' -and [string]$Info.version -ne '5.26' -and [string]$Info.version -ne '5.27' -and [string]$Info.version -ne '5.28' -and [string]$Info.version -ne '5.29' -and [string]$Info.version -ne '5.30' -and [string]$Info.version -ne '5.31' -and [string]$Info.version -ne '5.32' -and [string]$Info.version -ne '5.33' -and [string]$Info.version -ne '5.34' -and [string]$Info.version -ne '5.35') { throw "$InfoFile names version $($Info.version); these measurements belong to releases 5.23 to 5.30." }
function Program([string]$name) {
  # on Windows the programs of the EightMax folder; elsewhere (testing the scripts) the folder in EM_KIT_BIN
  if ($OnWindows) { return (Join-Path $Root ($name + '.exe')) }
  return (Join-Path $env:EM_KIT_BIN $name)
}
function Assert-Program([string]$name) {
  $p = Program $name
  if (-not (Test-Path -LiteralPath $p)) { throw "$p is missing. Run the 5.23 launchers from the EightMax folder of release 5.23." }
  $id = (& $p --build-id 2>&1 | Out-String).Trim()
  if ($id -ne "EightMaxBuild=$Build") { throw "$p names '$id', expected EightMaxBuild=$Build (BUILD-INFO.json). Use the programs of release 5.23." }
  return $p
}
function CpuName { if ($OnWindows) { (Get-CimInstance Win32_Processor | Select-Object -First 1).Name.Trim() } else { ((Get-Content /proc/cpuinfo | Where-Object { $_ -like 'model name*' } | Select-Object -First 1) -split ':', 2)[1].Trim() } }
function TotalMiB { if ($OnWindows) { [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1MB) } else { [math]::Round([double]((Get-Content /proc/meminfo | Select-Object -First 1) -replace '\D', '') / 1024) } }
function FreeMiB { if ($OnWindows) { [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024) } else { [math]::Round([double]((Get-Content /proc/meminfo | Where-Object { $_ -like 'MemAvailable*' }) -replace '\D', '') / 1024) } }
function Write-Utf8([string]$path, [string]$text) { [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false))) }
function Read-Text([string]$path) { [System.IO.File]::ReadAllText($path) }
# Student t: two-sided quantile t(p, df) by Simpson's rule on the density and bisection (accurate to about 1e-9)
function TCdf([double]$t, [int]$df) {
  $c = [math]::Exp((LogGamma(($df + 1) / 2.0)) - (LogGamma($df / 2.0))) / [math]::Sqrt($df * [math]::PI)
  $n = 4000; $h = $t / $n; $s = 0.0
  for ($i = 0; $i -le $n; $i++) { $x = $i * $h; $w = if ($i -eq 0 -or $i -eq $n) { 1 } elseif ($i % 2) { 4 } else { 2 }; $s += $w * [math]::Pow(1 + $x * $x / $df, - ($df + 1) / 2.0) }
  return 0.5 + $c * $s * $h / 3
}
function LogGamma([double]$x) {
  $g = @(76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5)
  $y = $x; $tmp = $x + 5.5; $tmp -= ($x + 0.5) * [math]::Log($tmp); $ser = 1.000000000190015
  foreach ($c in $g) { $y += 1; $ser += $c / $y }
  return - $tmp + [math]::Log(2.5066282746310005 * $ser / $x)
}
function TQuantile([double]$p, [int]$df) { $lo = 0.0; $hi = 50.0; for ($k = 0; $k -lt 60; $k++) { $m = ($lo + $hi) / 2; if ((TCdf $m $df) -lt $p) { $lo = $m } else { $hi = $m } }; return ($lo + $hi) / 2 }
function F3([double]$x) { if ([double]::IsNaN($x)) { return 'n/a' }; return $x.ToString('0.000', [Globalization.CultureInfo]::InvariantCulture) }
function Num([double]$x) { return $x.ToString('R', [Globalization.CultureInfo]::InvariantCulture) }
