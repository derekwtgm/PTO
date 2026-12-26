<# Writes down which computer this is (JSON). -Guard first switches the virus protection on as on a PC at home: on the computers of GitHub
   it only runs when it is asked, and it leaves out the drives C: and D:. It never sends a file to anybody. ASCII only. #>
param([Parameter(Mandatory = $true)][string]$Out, [switch]$Guard)
$ErrorActionPreference = 'Continue'
$trouble = @()
if ($Guard) {
  try {
    $p = Get-MpPreference -ErrorAction Stop
    if ($p.ExclusionPath) { Remove-MpPreference -ExclusionPath $p.ExclusionPath -ErrorAction Stop }
    # SubmitSamplesConsent 2: never send a file. MAPSReporting 0: ask nobody.
    foreach ($set in @{ MAPSReporting = 0 }, @{ SubmitSamplesConsent = 2 }, @{ DisableRealtimeMonitoring = $false }, @{ DisableIOAVProtection = $false }, @{ DisableBehaviorMonitoring = $false }) { Set-MpPreference @set -ErrorAction Stop }
    Start-Sleep -Seconds 5
  } catch { $trouble += "virus protection: $($_.Exception.Message)" }
}
# One value that cannot be read must not cost the others.
function Try-Value([scriptblock]$what) { try { & $what } catch { $null } }
function Setting($path, $name) { Try-Value { (Get-ItemProperty -Path $path -Name $name -ErrorAction Stop).$name } }
function Version-Of($file) { Try-Value { (Get-Item $file -ErrorAction Stop).VersionInfo.ProductVersion } }
$os = Try-Value { Get-CimInstance Win32_OperatingSystem -ErrorAction Stop }
$cpu = Try-Value { Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object -First 1 }
$mp = Try-Value { Get-MpComputerStatus -ErrorAction Stop }
$free = [ordered]@{}
foreach ($d in Get-PSDrive -PSProvider FileSystem) { $free[$d.Name] = [math]::Round($d.Free / 1048576) }
$all = [ordered]@{
  system = "$($os.Caption) $($os.Version)"
  image = "$env:ImageOS $env:ImageVersion"
  processor = "$($cpu.Name)".Trim()
  logicalProcessors = [int]$env:NUMBER_OF_PROCESSORS
  memoryMB = [math]::Round($os.TotalVisibleMemorySize / 1024)
  freeMemoryMB = [math]::Round($os.FreePhysicalMemory / 1024)
  freeMB = $free
  graphics = @(Try-Value { Get-CimInstance Win32_VideoController -ErrorAction Stop | ForEach-Object { $_.Name } })
  edge = Version-Of "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  chrome = Version-Of "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
  longPaths = Setting 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' 'LongPathsEnabled'
  shortNamesOff = Setting 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' 'NtfsDisable8dot3NameCreation'
  asksForAdministratorRights = Setting 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' 'EnableLUA'
  desktop = [bool](Get-Process -Name explorer -ErrorAction SilentlyContinue)
  interactive = [Environment]::UserInteractive
  guard = $(if ($mp) { [ordered]@{ service = $mp.AMServiceEnabled; realTime = $mp.RealTimeProtectionEnabled; behaviour = $mp.BehaviorMonitorEnabled; signatures = "$($mp.AntivirusSignatureVersion)"; leavesOut = @(Try-Value { (Get-MpPreference).ExclusionPath }) } } else { $null })
  trouble = $trouble
}
$text = $all | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText($Out, $text + "`n", (New-Object System.Text.UTF8Encoding($false)))
Write-Host $text
if ($Guard -and -not ($mp -and $mp.RealTimeProtectionEnabled)) { Write-Host '::warning title=virus protection::it could not be switched on, so this part runs without it' }
exit 0
