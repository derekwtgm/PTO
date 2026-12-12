<# EightMax Test Workbench 0.37.0 Milestone 6.4 - Microsoft Defender scan of the committed release ZIPs on a GitHub-hosted Windows
   runner (ASCII only; CI only; never part of the package; never run on the operator's PC).
   Why: the Milestone 6.3 release ZIP was once flagged as a trojan by Microsoft Defender on the operator PC, and Milestone 6.4 adds the
   EightMax 5.35 solver program solvers/eightmax-5.35/mwcli.exe. This script finds out whether Defender objects to any file inside the
   Milestone 6.4 ZIP, and whether the Milestone 6.3 ZIP is treated the same way. It reports only: nothing in either ZIP is changed.
     pass A  on-demand scan with the local signatures and models only (no cloud lookup);
     pass B  the same scan with the cloud lookup a default Windows PC makes; file samples are NEVER sent to Microsoft;
     pass C  the download path of a browser: real-time and download protection on, a copy of each ZIP written and then saved through
             the Windows Attachment Services (IAttachmentExecute::Save, which runs the registered antivirus scan for downloads), then
             what Defender did (HRESULT, file kept or removed, detections, event log).
   Every exclusion of the runner image is removed before pass A. Passes A and B use MpCmdRun -DisableRemediation: nothing is
   quarantined, file exclusions are ignored and archives are scanned, so the output names the file inside the ZIP. The runner's user and computer names are replaced by <runner> in every result. #>
param(
    [Parameter(Mandatory = $true)][string]$Zip64,
    [Parameter(Mandatory = $true)][string]$Zip63,
    [Parameter(Mandatory = $true)][string]$Out
)
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$utf8 = New-Object System.Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$log = Join-Path $Out 'defender-scan.txt'
$hide = New-Object System.Collections.ArrayList
foreach ($h in @($env:USERNAME, $env:COMPUTERNAME)) { if ($h -and $h.Length -ge 3) { [void]$hide.Add($h) } }

function HideRunner([string]$t) {
    if ($null -eq $t) { return '' }
    foreach ($h in $hide) { $t = [regex]::Replace($t, [regex]::Escape($h), '<runner>', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase) }
    return $t
}
function Say([string]$t) {
    $t = HideRunner $t
    Write-Host $t
    [System.IO.File]::AppendAllText($log, $t + "`r`n", $utf8)
}

$result = [ordered]@{
    purpose = 'Microsoft Defender scan of the committed release ZIPs (report only; samples never sent)'
    started = (Get-Date).ToUniversalTime().ToString('o')
    zips = New-Object System.Collections.ArrayList
    mpcmdrun = ''
    signatureUpdate = New-Object System.Collections.ArrayList
    states = New-Object System.Collections.ArrayList
    scans = New-Object System.Collections.ArrayList
    attachment = New-Object System.Collections.ArrayList
    detections = New-Object System.Collections.ArrayList
    events = New-Object System.Collections.ArrayList
    programs = New-Object System.Collections.ArrayList
}

foreach ($z in @(@('6.4', $Zip64), @('6.3', $Zip63))) {
    $h = (Get-FileHash -LiteralPath $z[1] -Algorithm SHA256).Hash.ToLowerInvariant()
    [void]$result.zips.Add([ordered]@{ milestone = $z[0]; file = (Split-Path -Leaf $z[1]); bytes = (Get-Item -LiteralPath $z[1]).Length; sha256 = $h })
    Say ('ZIP ' + $z[0] + ': ' + (Split-Path -Leaf $z[1]) + ' sha256 ' + $h)
}

# MpCmdRun: the newest platform copy if there is one, else the one under Program Files
$mp = Join-Path $env:ProgramFiles 'Windows Defender\MpCmdRun.exe'
try {
    $plat = Join-Path $env:ProgramData 'Microsoft\Windows Defender\Platform'
    if (Test-Path -LiteralPath $plat) {
        $best = $null; $bestV = $null
        foreach ($d in @(Get-ChildItem -LiteralPath $plat -Directory)) {
            $exe = Join-Path $d.FullName 'MpCmdRun.exe'
            if (-not (Test-Path -LiteralPath $exe)) { continue }
            $v = $null; try { $v = [version]($d.Name -replace '-.*$', '') } catch { }
            if ($v -and ((-not $bestV) -or ($v -gt $bestV))) { $best = $exe; $bestV = $v }
        }
        if ($best) { $mp = $best }
    }
} catch { }
$result.mpcmdrun = $mp
Say ('MpCmdRun: ' + $mp + ' (exists: ' + (Test-Path -LiteralPath $mp) + ')')

function State([string]$label) {
    $o = [ordered]@{ label = $label }
    try { $svc = Get-Service -Name WinDefend -ErrorAction Stop; $o.service = [string]$svc.Status + ' (' + [string]$svc.StartType + ')' } catch { $o.service = 'not found: ' + $_.Exception.Message }
    try {
        $s = Get-MpComputerStatus -ErrorAction Stop
        foreach ($n in 'AMServiceEnabled', 'AntivirusEnabled', 'RealTimeProtectionEnabled', 'IoavProtectionEnabled', 'OnAccessProtectionEnabled', 'BehaviorMonitorEnabled', 'AMRunningMode', 'AMProductVersion', 'AMEngineVersion', 'AntivirusSignatureVersion', 'AntivirusSignatureLastUpdated', 'IsTamperProtected') { $o[$n] = [string]$s.$n }
    } catch { $o.statusError = $_.Exception.Message }
    try {
        $p = Get-MpPreference -ErrorAction Stop
        foreach ($n in 'MAPSReporting', 'SubmitSamplesConsent', 'CloudBlockLevel', 'CloudExtendedTimeout', 'PUAProtection', 'DisableArchiveScanning', 'DisableRealtimeMonitoring', 'DisableIOAVProtection', 'DisableBehaviorMonitoring', 'DisableBlockAtFirstSeen') { $o[$n] = [string]$p.$n }
        $o.ExclusionPath = (@($p.ExclusionPath) -join '; ')
        $o.ExclusionProcess = (@($p.ExclusionProcess) -join '; ')
        $o.ExclusionExtension = (@($p.ExclusionExtension) -join '; ')
    } catch { $o.preferenceError = $_.Exception.Message }
    Say ('--- Defender state: ' + $label)
    foreach ($k in @($o.Keys)) { if ($k -ne 'label') { Say ('    ' + $k + ' = ' + $o[$k]) } }
    [void]$result.states.Add($o)
}
function Pref([hashtable]$h) {
    $txt = (@($h.Keys | ForEach-Object { [string]$_ + '=' + [string]$h[$_] }) -join ' ')
    try { Set-MpPreference @h -ErrorAction Stop; Say ('Set-MpPreference ' + $txt + ': OK') } catch { Say ('Set-MpPreference ' + $txt + ' failed: ' + $_.Exception.Message) }
}
function Scan([string]$pass, [string]$label, [string]$path) {
    $t = Get-Date
    $o = (& $mp -Scan -ScanType 3 -File $path -DisableRemediation 2>&1 | Out-String)
    $code = $LASTEXITCODE
    $sec = [int]((Get-Date) - $t).TotalSeconds
    Say ('=== pass ' + $pass + ', ' + $label + ': MpCmdRun exit ' + $code + ' after ' + $sec + ' s')
    Say ($o.Trim())
    $threats = @([regex]::Matches($o, '(?m)^\s*Threat\s+:\s*(.+?)\s*$') | ForEach-Object { $_.Groups[1].Value })
    $res = @([regex]::Matches($o, '(?m)^\s*(?:file|containerfile)\s+:\s*(.+?)\s*$') | ForEach-Object { HideRunner $_.Groups[1].Value })
    $found = $null
    $m = [regex]::Match($o, 'found (\d+) threats'); if ($m.Success) { $found = [int]$m.Groups[1].Value } elseif ($o -match 'found no threats') { $found = 0 }
    [void]$result.scans.Add([ordered]@{ pass = $pass; target = $label; exit = $code; seconds = $sec; threatsFound = $found; threats = $threats; resources = $res })
}

State 'initial (as the runner image configures it)'
try { $svc = Get-Service -Name WinDefend -ErrorAction Stop; if ($svc.Status -ne 'Running') { Start-Service -Name WinDefend -ErrorAction Stop; Say 'WinDefend started' } } catch { Say ('WinDefend: ' + $_.Exception.Message) }

# current signatures and engine: the operator PC updates them automatically
$updated = $false
foreach ($us in 'MMPC', 'MicrosoftUpdateServer') {
    $t = Get-Date
    try { Update-MpSignature -UpdateSource $us -ErrorAction Stop; $updated = $true; [void]$result.signatureUpdate.Add(('Update-MpSignature -UpdateSource ' + $us + ': OK after ' + [int]((Get-Date) - $t).TotalSeconds + ' s')) }
    catch { [void]$result.signatureUpdate.Add(('Update-MpSignature -UpdateSource ' + $us + ' failed: ' + $_.Exception.Message)) }
    Say ($result.signatureUpdate[$result.signatureUpdate.Count - 1])
    if ($updated) { break }
}
if (-not $updated) {
    $r = (& $mp -SignatureUpdate -MMPC 2>&1 | Out-String)
    [void]$result.signatureUpdate.Add(('MpCmdRun -SignatureUpdate -MMPC exit ' + $LASTEXITCODE + ': ' + $r.Trim()))
    Say ($result.signatureUpdate[$result.signatureUpdate.Count - 1])
    if ($LASTEXITCODE -eq 0) { $updated = $true }
}
if (-not $updated) {
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $pkg = Join-Path $env:RUNNER_TEMP 'mpam-fe.exe'
        Invoke-WebRequest -Uri 'https://go.microsoft.com/fwlink/?LinkID=121721&arch=x64' -OutFile $pkg -UseBasicParsing
        $p = Start-Process -FilePath $pkg -Wait -PassThru -NoNewWindow
        [void]$result.signatureUpdate.Add(('mpam-fe.exe (Microsoft definition package) exit ' + $p.ExitCode))
    } catch { [void]$result.signatureUpdate.Add(('mpam-fe.exe failed: ' + $_.Exception.Message)) }
    Say ($result.signatureUpdate[$result.signatureUpdate.Count - 1])
}
State 'after the signature update'

# scan copies in a folder of their own (C:\avscan); the runner's exclusions are removed before pass A
$root = 'C:\avscan'
$src = Join-Path $root 'src'
New-Item -ItemType Directory -Force -Path $src | Out-Null
$c64 = Join-Path $src 'm64.zip'; $c63 = Join-Path $src 'm63.zip'
$x64 = Join-Path $root 'x64'; $x63 = Join-Path $root 'x63'
Copy-Item -LiteralPath $Zip64 -Destination $c64 -Force
Copy-Item -LiteralPath $Zip63 -Destination $c63 -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
try { [System.IO.Compression.ZipFile]::ExtractToDirectory($c64, $x64); Say ('extracted 6.4 to ' + $x64) } catch { Say ('extracting 6.4 failed: ' + $_.Exception.Message) }
try { [System.IO.Compression.ZipFile]::ExtractToDirectory($c63, $x63); Say ('extracted 6.3 to ' + $x63) } catch { Say ('extracting 6.3 failed: ' + $_.Exception.Message) }

# the programs in both trees: signature, version information and SHA-256 (read before real-time protection is switched on)
foreach ($tr in @(@('6.4', $x64), @('6.3', $x63))) {
    if (-not (Test-Path -LiteralPath $tr[1])) { continue }
    foreach ($f in @(Get-ChildItem -LiteralPath $tr[1] -Recurse -File | Where-Object { $_.Extension -eq '.exe' -or $_.Extension -eq '.dll' })) {
        $rel = $f.FullName.Substring($tr[1].Length).TrimStart('\')
        $sig = $null; try { $sig = Get-AuthenticodeSignature -LiteralPath $f.FullName -ErrorAction Stop } catch { }
        $vi = $f.VersionInfo
        $o = [ordered]@{
            milestone = $tr[0]; file = $rel; bytes = $f.Length; sha256 = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
            signature = $(if ($sig) { [string]$sig.Status } else { 'unknown' }); signer = $(if ($sig -and $sig.SignerCertificate) { [string]$sig.SignerCertificate.Subject } else { '' })
            fileVersion = [string]$vi.FileVersion; productName = [string]$vi.ProductName; companyName = [string]$vi.CompanyName; description = [string]$vi.FileDescription
        }
        [void]$result.programs.Add($o)
        Say ('program ' + $tr[0] + ' ' + $rel + ': ' + $o.bytes + ' bytes, signature ' + $o.signature + $(if ($o.signer) { ' (' + $o.signer + ')' } else { '' }) + ', file version ' + $o.fileVersion + ', sha256 ' + $o.sha256)
    }
}

$targets = @(@('6.4 ZIP', $c64), @('6.3 ZIP', $c63), @('6.4 extracted', $x64), @('6.3 extracted', $x63))

# the runner image excludes whole drives (C:\ and D:\ in Defender runs 1 to 3): every exclusion is removed before pass A, so no pass
# depends on -DisableRemediation ignoring them (Defender runs 1 to 3 removed them only before pass C)
try {
    $p = Get-MpPreference -ErrorAction Stop
    if ($p.ExclusionPath) { Remove-MpPreference -ExclusionPath $p.ExclusionPath -ErrorAction Stop; Say ('removed exclusion paths: ' + (@($p.ExclusionPath) -join '; ')) }
    if ($p.ExclusionProcess) { Remove-MpPreference -ExclusionProcess $p.ExclusionProcess -ErrorAction Stop; Say ('removed exclusion processes: ' + (@($p.ExclusionProcess) -join '; ')) }
    if ($p.ExclusionExtension) { Remove-MpPreference -ExclusionExtension $p.ExclusionExtension -ErrorAction Stop; Say ('removed exclusion extensions: ' + (@($p.ExclusionExtension) -join '; ')) }
} catch { Say ('removing exclusions failed: ' + $_.Exception.Message) }
State 'exclusions removed'

# pass A: local signatures and models only
Pref @{ MAPSReporting = 0; SubmitSamplesConsent = 2 }
Pref @{ PUAProtection = 1 }
Pref @{ DisableArchiveScanning = $false }
State 'pass A: local only (MAPSReporting 0; SubmitSamplesConsent 2 = never send samples)'
foreach ($t in $targets) { Scan 'A' $t[0] $t[1] }

# pass B: with the cloud lookup of a default PC, samples never sent
Pref @{ MAPSReporting = 2; SubmitSamplesConsent = 2 }
Pref @{ CloudBlockLevel = 0 }
State 'pass B: cloud lookup (MAPSReporting 2 = advanced), samples never sent (SubmitSamplesConsent 2)'
foreach ($t in $targets) { Scan 'B' $t[0] $t[1] }

# pass C: the download path (real-time and download protection on, exclusions removed before pass A, Attachment Services save)
$since = Get-Date
Pref @{ DisableRealtimeMonitoring = $false }
Pref @{ DisableIOAVProtection = $false }
Pref @{ DisableBehaviorMonitoring = $false }
Start-Sleep -Seconds 5
State 'pass C: real-time and download protection requested on; cloud lookup; samples never sent'

$cs = @'
using System;
using System.Runtime.InteropServices;
namespace EightMaxCi {
    [ComImport, Guid("73DB1241-1E85-4581-8E4F-A81E1D0F8C57"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IAttachmentExecute {
        [PreserveSig] int SetClientTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
        [PreserveSig] int SetClientGuid([In] ref Guid guid);
        [PreserveSig] int SetLocalPath([MarshalAs(UnmanagedType.LPWStr)] string pszLocalPath);
        [PreserveSig] int SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
        [PreserveSig] int SetSource([MarshalAs(UnmanagedType.LPWStr)] string pszSource);
        [PreserveSig] int SetReferrer([MarshalAs(UnmanagedType.LPWStr)] string pszReferrer);
        [PreserveSig] int CheckPolicy();
        [PreserveSig] int Prompt(IntPtr hwnd, int prompt, out int action);
        [PreserveSig] int Save();
        [PreserveSig] int Execute(IntPtr hwnd, [MarshalAs(UnmanagedType.LPWStr)] string pszVerb, IntPtr phProcess);
        [PreserveSig] int SaveWithUI(IntPtr hwnd);
        [PreserveSig] int ClearClientState();
    }
    [ComImport, Guid("4125DD96-E03A-4103-8F70-E0597D803B9C")]
    public class AttachmentServices { }
    public static class AttachmentProbe {
        // Saves a written file as a browser saves a finished download: zone information and the registered antivirus scan.
        public static int Save(string path, string source) {
            IAttachmentExecute ae = (IAttachmentExecute)new AttachmentServices();
            try {
                Guid client = new Guid("5C1A9E31-7D0B-4B36-9E3A-0370A6300063");
                int hr = ae.SetClientGuid(ref client); if (hr < 0) return hr;
                hr = ae.SetLocalPath(path); if (hr < 0) return hr;
                hr = ae.SetSource(source); if (hr < 0) return hr;
                return ae.Save();
            } finally { Marshal.ReleaseComObject(ae); }
        }
    }
}
'@
$attOk = $true
try { Add-Type -TypeDefinition $cs -Language CSharp -ErrorAction Stop } catch { $attOk = $false; Say ('Attachment Services probe not compiled: ' + $_.Exception.Message) }
$dl = Join-Path $root 'downloads'
New-Item -ItemType Directory -Force -Path $dl | Out-Null
$urls = @{
    '6.4' = 'https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.4/EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip'
    '6.3' = 'https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.3/EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip'
}
foreach ($z in @(@('6.4', $c64, 'EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip'), @('6.3', $c63, 'EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip'))) {
    $dst = Join-Path $dl $z[2]
    $o = [ordered]@{ milestone = $z[0]; file = $z[2]; source = $urls[$z[0]] }
    try { Copy-Item -LiteralPath $z[1] -Destination $dst -Force -ErrorAction Stop; $o.written = $true } catch { $o.written = $false; $o.writeError = $_.Exception.Message }
    Start-Sleep -Seconds 3
    $o.presentAfterWrite = (Test-Path -LiteralPath $dst)
    if ($attOk -and $o.presentAfterWrite) {
        $t = Get-Date
        try { $hr = [EightMaxCi.AttachmentProbe]::Save($dst, $urls[$z[0]]); $o.saveHresult = ('0x{0:X8}' -f $hr) } catch { $o.saveError = $_.Exception.Message }
        $o.saveSeconds = [math]::Round(((Get-Date) - $t).TotalSeconds, 1)
        Start-Sleep -Seconds 5
        $o.presentAfterSave = (Test-Path -LiteralPath $dst)
        if ($o.presentAfterSave) {
            try { $o.zone = ((Get-Content -LiteralPath $dst -Stream Zone.Identifier -ErrorAction Stop) -join ' | ') } catch { $o.zone = 'none' }
            try { $o.sha256After = (Get-FileHash -LiteralPath $dst -Algorithm SHA256).Hash.ToLowerInvariant() } catch { $o.sha256After = 'unreadable: ' + $_.Exception.Message }
        }
    }
    [void]$result.attachment.Add($o)
    Say ('pass C ' + $z[0] + ': ' + (@($o.Keys | ForEach-Object { [string]$_ + '=' + [string]$o[$_] }) -join '; '))
}
Start-Sleep -Seconds 15

try {
    $names = @{}
    foreach ($t in @(Get-MpThreat -ErrorAction Stop)) { $names[[string]$t.ThreatID] = [string]$t.ThreatName }
    foreach ($d in @(Get-MpThreatDetection -ErrorAction Stop)) {
        $o = [ordered]@{ time = $d.InitialDetectionTime.ToUniversalTime().ToString('o'); threatId = [string]$d.ThreatID; threat = $names[[string]$d.ThreatID]; resources = @($d.Resources | ForEach-Object { HideRunner ([string]$_) }); detectionSource = [string]$d.DetectionSourceTypeID; actionSuccess = [string]$d.ActionSuccess; process = (HideRunner ([string]$d.ProcessName)) }
        [void]$result.detections.Add($o)
    }
    Say ('Defender detections recorded on the runner: ' + $result.detections.Count)
    foreach ($d in $result.detections) { Say ('    ' + $d.time + ' ' + $d.threat + ' (id ' + $d.threatId + ', source ' + $d.detectionSource + ', action ' + $d.actionSuccess + '): ' + ($d.resources -join ' | ')) }
} catch { Say ('Get-MpThreatDetection: ' + $_.Exception.Message) }
try {
    $ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Windows Defender/Operational'; StartTime = $since.AddMinutes(-1) } -MaxEvents 300 -ErrorAction Stop | Where-Object { @(1006, 1007, 1008, 1015, 1116, 1117, 1118, 1119) -contains $_.Id })
    foreach ($e in $ev) { [void]$result.events.Add([ordered]@{ time = $e.TimeCreated.ToUniversalTime().ToString('o'); id = $e.Id; message = (HideRunner ([string]$e.Message)) }) }
    Say ('Defender detection events since pass C: ' + $result.events.Count)
    foreach ($e in $result.events) { Say ('    ' + $e.time + ' event ' + $e.id + ': ' + ($e.message -replace '\s+', ' ')) }
} catch { if ($_.Exception.Message -match 'No events were found') { Say 'Defender detection events since pass C: 0' } else { Say ('Defender event log: ' + $_.Exception.Message) } }

Say '===== SUMMARY'
foreach ($s in $result.scans) {
    $n = $(if ($null -ne $s.threatsFound) { [string]$s.threatsFound } else { '?' })
    $d = $(if ($s.threats.Count -gt 0) { ': ' + ($s.threats -join ', ') + ' -- ' + ($s.resources -join ' | ') } else { '' })
    Say ('pass ' + $s.pass + ', ' + $s.target + ': MpCmdRun exit ' + $s.exit + ', threats found ' + $n + $d)
}
foreach ($a in $result.attachment) { Say ('pass C ' + $a.milestone + ' download save: HRESULT ' + $a.saveHresult + $(if ($a.saveError) { ' error ' + $a.saveError } else { '' }) + ', kept after write ' + $a.presentAfterWrite + ', kept after save ' + $a.presentAfterSave) }
$result.finished = (Get-Date).ToUniversalTime().ToString('o')
[System.IO.File]::WriteAllText((Join-Path $Out 'defender-scan.json'), (HideRunner ($result | ConvertTo-Json -Depth 8)), $utf8)
exit 0
