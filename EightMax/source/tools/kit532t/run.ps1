# EightMax 5.32: the three-way test for this PC (plan-5.32.json part3_threeway). Started by
# "Run 5.32 three-way test on this PC.bat" (the form of the 5.29 kit). Resumable: run the launcher again and it goes on
# where it stopped. It refuses to run while "Run 5.32 Stage A on this PC.bat" runs (tools/pclock532.ps1).
# Needs Node.js: the one on PATH (version 18 or later), otherwise the official node-v22.23.5-win-x64.zip from nodejs.org,
# downloaded once into source\tools\kit529\node (shared with the 5.29 kit) and used only after its SHA-256 matches the value below.
param([switch]$Quick, [string]$Threads = '')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\threadlimit-lib.ps1')
try { $limit = Set-EightMaxThreadLimit $Threads } catch { Write-Host $_.Exception.Message; exit 2 }   # 5.28 (plan-5.28.json item 5)
$Kit = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = (Resolve-Path (Join-Path $Kit '..\..\..')).Path
$NodeVer = 'v22.23.5'; $NodeSha = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'
$Work = Join-Path $Root ($(if ($Quick) { 'EightMax-5.32-threeway-quick' } else { 'EightMax-5.32-threeway-run' }))
$Zip = Join-Path $Root ($(if ($Quick) { 'EightMax-5.32-threeway-quick-results.zip' } else { 'EightMax-5.32-threeway-results.zip' }))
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
function Pack-Results {
  $stage = Join-Path $env:TEMP ('em532t-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Force -Path $stage | Out-Null
  $base = (Resolve-Path $Work).Path
  Get-ChildItem -LiteralPath $base -Recurse -File | Where-Object { $_.Name -notlike 'state-*' -and $_.Extension -ne '.state' -and $_.Extension -ne '.job' -and $_.Extension -ne '.tmp' } | ForEach-Object {
    $rel = $_.FullName.Substring($base.Length).TrimStart('\'); $dst = Join-Path $stage $rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null; Copy-Item -LiteralPath $_.FullName -Destination $dst }
  if (Test-Path -LiteralPath $Zip) { Remove-Item -Force $Zip }
  Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $Zip
  Remove-Item -Recurse -Force $stage
  Say ('Results: ' + $Zip + ' (' + [math]::Round((Get-Item $Zip).Length / 1MB, 1) + ' MB)')
}
$node = Find-Node
. (Join-Path $PSScriptRoot '..\pclock532.ps1'); $lock = Enter-EightMax532Lock $Root 'the three-way test (Run 5.32 three-way test on this PC.bat)'
$mw = Join-Path $Root 'mwcli.exe'
if (-not (Test-Path -LiteralPath $mw)) { throw 'mwcli.exe is not in the release folder' }
New-Item -ItemType Directory -Force -Path $Work | Out-Null
$args2 = @((Join-Path $Root 'source\tools\pc532t.js'), $Work, $mw); if ($Quick) { $args2 += 'quick' }
& $node @args2
$code = $LASTEXITCODE
Pack-Results
if ($code -ne 0) { Say ('The run stopped with an error (exit ' + $code + '); see ' + (Join-Path $Work 'progress.log') + '. Run the launcher again to go on.'); exit $code }
$lock.Close()
Say 'FINISHED. Send the results file back.'
exit 0
