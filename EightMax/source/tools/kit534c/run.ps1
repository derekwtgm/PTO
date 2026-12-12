# EightMax 5.34: the chart check of pf-5.31-fs-v1 for this PC (plan-5.34.json part3_launcher). Started by "Run 5.34 chart check on this PC.bat".
# Resumable: run the launcher again and it goes on where it stopped. The runner (tools\pc534c.js) writes the results zip
# itself whenever it stops. It refuses to run while Stage A or the three-way test of 5.32, round 2 of 5.33 or another chart
# check runs, in this folder or any other (tools/pcbusy534.ps1), and takes the lock of the long launchers of this folder
# (tools/pclock534.ps1).
# Needs Node.js: the one on PATH (version 18 or later), otherwise the official node-v22.23.5-win-x64.zip from nodejs.org,
# downloaded once into source\tools\kit529\node (shared with the 5.29 kit) and used only after its SHA-256 matches the value below.
param([switch]$Quick, [string]$Threads = '')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1')
try { $limit = Set-EightMaxThreadLimit $Threads } catch { Write-Host $_.Exception.Message; exit 2 }   # 5.28 (plan-5.28.json item 5)
$Kit = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = (Resolve-Path (Join-Path $Kit '..\..\..')).Path
$NodeVer = 'v22.23.5'; $NodeSha = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'
$Work = Join-Path $Root ($(if ($Quick) { 'EightMax-5.34-chart-check-quick' } else { 'EightMax-5.34-chart-check-run' }))
$Zip = Join-Path $Root ($(if ($Quick) { 'EightMax-5.34-chart-check-quick-results.zip' } else { 'EightMax-5.34-chart-check-results.zip' }))
function Say($t) { Write-Host $t }
function Find-Node {
  $c = Get-Command node -ErrorAction SilentlyContinue
  if ($c) { try { $v = (& $c.Source --version).Trim(); if ([int]($v.TrimStart('v').Split('.')[0]) -ge 18) { Say ('Node.js ' + $v + ' from PATH: ' + $c.Source); return $c.Source } } catch {} }
  $dir = Join-Path $Kit '..\kit529\node'; $exe = Join-Path $dir ('node-' + $NodeVer + '-win-x64\node.exe')
  if (Test-Path -LiteralPath $exe) { Say ('Node.js ' + $NodeVer + ' (downloaded earlier): ' + $exe); return $exe }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $zip = Join-Path $dir ('node-' + $NodeVer + '-win-x64.zip'); $url = 'https://nodejs.org/dist/' + $NodeVer + '/node-' + $NodeVer + '-win-x64.zip'
  if (-not (Test-Path -LiteralPath $zip)) {
    Say ('Downloading ' + $url + ' (about 33 MB, once)')
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest -Uri $url -OutFile ($zip + '.part') -UseBasicParsing; Move-Item -Force ($zip + '.part') $zip
  }
  $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLower()
  if ($h -ne $NodeSha) { Remove-Item -Force $zip; throw ('The downloaded Node.js does not match its published SHA-256 (got ' + $h + '); it was deleted. Run again, or install Node.js 18 or later from nodejs.org.') }
  Say 'SHA-256 of the Node.js download matches; unpacking'
  Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force
  return $exe
}
& (Join-Path $PSScriptRoot '..\pcbusy534.ps1') -Check -Who 'The chart check of 5.34'; if ($LASTEXITCODE -eq 3) { exit 3 }
$node = Find-Node
. (Join-Path $PSScriptRoot '..\pclock534.ps1'); $lock = Enter-EightMax534Lock $Root 'the chart check of 5.34 (Run 5.34 chart check on this PC.bat)'
New-Item -ItemType Directory -Force -Path $Work | Out-Null
$args2 = @((Join-Path $Root 'source\tools\pc534c.js'), $Work, $Zip); if ($Quick) { $args2 += 'quick' }
& $node @args2
$code = $LASTEXITCODE
if ($code -ne 0) { Say ('The run stopped with an error (exit ' + $code + '); see ' + (Join-Path $Work 'progress.log') + '. Run the launcher again to go on.'); exit $code }
$lock.Close()
Say ('FINISHED. Send the results file back: ' + $Zip)
exit 0
