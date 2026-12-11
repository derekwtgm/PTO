<# EightMax Test Workbench 0.37.0 Milestone 6.3 - CI attempt at the target PC's desktop: 3840 x 2160 at 125 % (ASCII only; CI only;
   never part of the package; never run on the operator's PC). The hosted runner's own display offers at most 1920 x 1080
   (Milestone 6.2). This script records what the runner offers, then tries, in order:
     A  the runner's own display at 3840 x 2160 (tests\windows\M32-Display.ps1 of the tree)
     B  a virtual display: the Amyuni usbmmidd_v2 indirect display driver (downloaded from the vendor, up to four attempts; its SHA-256
        is recorded), made the only active display (SetDisplayConfig, "second screen only"), or else the primary one, then M32-Display.ps1
   and writes display-4k.json with every step and what was measured afterwards (resolution, DPI of the primary monitor). It never claims
   a desktop it did not measure. Exit code 0 when 3840 x 2160 at 125 % was measured, 3 otherwise.
     powershell -File display-4k-0370m63.ps1 -App <tree> -Out <dir> #>
param([Parameter(Mandatory = $true)][string]$App, [Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
Add-Type -TypeDefinition @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class EmM63Disp {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)] public struct DISPLAY_DEVICE { public int cb; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString; public int StateFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)] public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName; public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
    public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput; public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName; public short dmLogPixels;
    public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency, dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight; }
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] static extern bool EnumDisplayDevices(string dev, uint i, ref DISPLAY_DEVICE dd, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] static extern int ChangeDisplaySettingsEx(string dev, ref DEVMODE dm, IntPtr hwnd, uint flags, IntPtr lparam);
  [DllImport("user32.dll", CharSet = CharSet.Ansi, EntryPoint = "ChangeDisplaySettingsEx")] static extern int ApplyDisplaySettings(string dev, IntPtr dm, IntPtr hwnd, uint flags, IntPtr lparam);
  [DllImport("user32.dll")] static extern int SetDisplayConfig(uint numPaths, IntPtr paths, uint numModes, IntPtr modes, uint flags);
  /// <summary>One line per display device: name, description, attached/primary, current mode, largest mode offered.</summary>
  public static List<string> Devices() {
    List<string> rows = new List<string>();
    for (uint i = 0; i < 16; i++) {
      DISPLAY_DEVICE d = new DISPLAY_DEVICE(); d.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE)); if (!EnumDisplayDevices(null, i, ref d, 0)) break;
      DEVMODE cur = new DEVMODE(); cur.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); bool hasCur = EnumDisplaySettings(d.DeviceName, -1, ref cur);
      int maxW = 0, maxH = 0, modes = 0; for (int m = 0; m < 4000; m++) { DEVMODE x = new DEVMODE(); x.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); if (!EnumDisplaySettings(d.DeviceName, m, ref x)) break; modes++; if ((long)x.dmPelsWidth * x.dmPelsHeight > (long)maxW * maxH) { maxW = x.dmPelsWidth; maxH = x.dmPelsHeight; } }
      rows.Add(d.DeviceName + " | " + d.DeviceString + " | attached=" + ((d.StateFlags & 1) != 0) + " primary=" + ((d.StateFlags & 4) != 0) + " | current=" + (hasCur ? cur.dmPelsWidth + "x" + cur.dmPelsHeight + "@" + cur.dmPositionX + "," + cur.dmPositionY : "none") + " | modes=" + modes + " largest=" + maxW + "x" + maxH);
    }
    return rows;
  }
  /// <summary>The first device whose description matches one of the words (case-insensitive), or null.</summary>
  public static string Find(string[] words) {
    for (uint i = 0; i < 16; i++) { DISPLAY_DEVICE d = new DISPLAY_DEVICE(); d.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE)); if (!EnumDisplayDevices(null, i, ref d, 0)) break; foreach (string w in words) if (d.DeviceString.IndexOf(w, StringComparison.OrdinalIgnoreCase) >= 0) return d.DeviceName; }
    return null;
  }
  /// <summary>SetDisplayConfig with a database topology: 8 = external (second screen only), 4 = extend.</summary>
  public static int Topology(uint topology) { return SetDisplayConfig(0, IntPtr.Zero, 0, IntPtr.Zero, topology | 0x80); }
  /// <summary>Make `dev` the primary display at w x h (position 0,0), then apply.</summary>
  public static string MakePrimary(string dev, int w, int h) {
    DEVMODE dm = new DEVMODE(); dm.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); EnumDisplaySettings(dev, -1, ref dm);
    dm.dmPelsWidth = w; dm.dmPelsHeight = h; dm.dmPositionX = 0; dm.dmPositionY = 0; dm.dmFields = 0x80000 | 0x100000 | 0x20;
    int r1 = ChangeDisplaySettingsEx(dev, ref dm, IntPtr.Zero, 0x10 | 0x01 | 0x10000000, IntPtr.Zero);   // CDS_SET_PRIMARY | CDS_UPDATEREGISTRY | CDS_NORESET
    int r2 = ApplyDisplaySettings(null, IntPtr.Zero, IntPtr.Zero, 0, IntPtr.Zero);
    return "set primary " + dev + " " + w + "x" + h + ": " + r1 + ", apply: " + r2;
  }
}
"@
$res = [ordered]@{ format = 'eightmax-m63-display-4k'; version = 1; at = [DateTime]::UtcNow.ToString('o'); target = '3840x2160 at 125 %'; steps = @(); achieved = $false; via = $null }
# Step writes its line to the host, never to the pipeline: a function that calls it returns only its own value (round 0 bug: the line made
# Measure-Desktop return a non-empty array, which PowerShell treats as true, so 1024 x 768 was reported as achieved).
function Step([string]$name, $value) { $script:res.steps += [ordered]@{ step = $name; at = [DateTime]::UtcNow.ToString('o'); result = $value }; Write-Host ($name + ': ' + ($value | ConvertTo-Json -Compress -Depth 5)) }
$disp = Join-Path $App 'tests\windows\M32-Display.ps1'
function Measure-Desktop([string]$label) {
  $j = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $disp -Width 3840 -Height 2160 -ScalePercent 125 -Out (Join-Path $Out ('display-' + $label + '.json'))
  try { $d = Get-Content -Raw (Join-Path $Out ('display-' + $label + '.json')) | ConvertFrom-Json } catch { $d = $null }
  Step ('M32-Display.ps1 3840x2160 125% (' + $label + ')') $(if ($d) { [ordered]@{ after = $d.after; achieved = $d.achieved; resolutionResult = $d.resolutionResult; scaleResult = $d.scaleResult } } else { 'no result' })
  return [bool]($d -and $d.achieved -and $d.achieved.resolution -eq $true -and $d.achieved.scaling -eq $true -and $d.after.width -eq 3840 -and $d.after.height -eq 2160 -and $d.after.scalePercent -eq 125)
}
Step 'display devices before' ([EmM63Disp]::Devices())
if (Measure-Desktop 'native') { $res.achieved = $true; $res.via = 'the runner display' }
if (-not $res.achieved) {
  $zip = Join-Path $Out 'usbmmidd_v2.zip'; $dir = Join-Path $env:RUNNER_TEMP 'usbmmidd'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $url = 'https://www.amyuni.com/downloads/usbmmidd_v2.zip'
    # The first attempt of final runs 47951355570 and 48689053177 could not connect to the vendor's site ('Unable to connect to the
    # remote server'): up to four attempts, 20, 40 and 80 s apart. Each failed attempt is recorded; the fourth failure ends the virtual
    # display attempt as before (exit code 3, and the launcher's option V plays nothing on another display).
    for ($dl = 1; $dl -le 4; $dl++) {
      try { Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing; break }
      catch {
        Step ('download attempt ' + $dl + ' of 4 failed') ($_.Exception.GetType().Name + ': ' + $_.Exception.Message)
        if ($dl -eq 4) { throw }
        Start-Sleep -Seconds (10 * [int][math]::Pow(2, $dl))
      }
    }
    Step 'download usbmmidd_v2.zip' ([ordered]@{ bytes = (Get-Item $zip).Length; sha256 = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant(); url = $url; attempt = $dl })
    Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force; Remove-Item -LiteralPath $zip -Force
    $inst = Get-ChildItem -LiteralPath $dir -Recurse -Filter 'deviceinstaller64.exe' | Select-Object -First 1
    if (-not $inst) { throw 'deviceinstaller64.exe not found in the archive' }
    Push-Location $inst.DirectoryName
    $o1 = (& $inst.FullName install usbmmidd.inf usbmmidd 2>&1 | Out-String).Trim(); Step 'deviceinstaller64 install usbmmidd.inf usbmmidd' ([ordered]@{ exit = $LASTEXITCODE; output = $o1 })
    $o2 = (& $inst.FullName enableidd 1 2>&1 | Out-String).Trim(); Step 'deviceinstaller64 enableidd 1' ([ordered]@{ exit = $LASTEXITCODE; output = $o2 })
    Pop-Location
    Start-Sleep -Seconds 10
    Step 'display devices after the driver' ([EmM63Disp]::Devices())
    $r = [EmM63Disp]::Topology(8); Start-Sleep -Seconds 6; Step 'SetDisplayConfig topology external (second screen only)' ([ordered]@{ returned = $r; devices = [EmM63Disp]::Devices() })
    if (Measure-Desktop 'virtual-external') { $res.achieved = $true; $res.via = 'usbmmidd_v2 virtual display, second screen only' }
    if (-not $res.achieved) {
      $v = [EmM63Disp]::Find(@('USB Mobile Monitor', 'usbmmidd', 'Virtual'))
      if ($v) { Step 'make the virtual display primary' ([EmM63Disp]::MakePrimary($v, 3840, 2160)); Start-Sleep -Seconds 6; Step 'display devices after making it primary' ([EmM63Disp]::Devices())
        if (Measure-Desktop 'virtual-primary') { $res.achieved = $true; $res.via = 'usbmmidd_v2 virtual display, primary' } }
      else { Step 'virtual display device' 'not found among the display devices' }
    }
  } catch { Step 'virtual display attempt failed' ($_.Exception.GetType().Name + ': ' + $_.Exception.Message) }
}
Step 'display devices at the end' ([EmM63Disp]::Devices())
[IO.File]::WriteAllText((Join-Path $Out 'display-4k.json'), ($res | ConvertTo-Json -Depth 7), (New-Object Text.UTF8Encoding($false)))
'achieved: ' + $res.achieved + ' via ' + $res.via
if ($res.achieved) { exit 0 } else { exit 3 }
