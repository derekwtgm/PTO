$dos = @{ '\Device\HarddiskVolume4' = 'D:'; '\Device\HarddiskVolume3' = 'C:'; '\Device\HarddiskVolume40' = 'E:' }
function DosPath([string]$q) { if ($q.StartsWith('\\?\') -or $q.StartsWith('\??\')) { $q = $q.Substring(4) }; foreach ($k in $dos.Keys) { if ($q.StartsWith($k + '\', [StringComparison]::OrdinalIgnoreCase)) { return $dos[$k] + $q.Substring($k.Length) } }; return $q }
$cases = @(
 @('\Device\HarddiskVolume4\a\_temp\EightMax CI (M6.4 launcher) é\EightMax-Test-Workbench\solvers\eightmax-5.35\mwcli.exe', 'D:\a\_temp\EightMax CI (M6.4 launcher) é\EightMax-Test-Workbench\solvers\eightmax-5.35\mwcli.exe'),
 @('\Device\HarddiskVolume40\x\mwcli.exe', 'E:\x\mwcli.exe'),
 @('\Device\HarddiskVolume3\Windows\System32\cmd.exe', 'C:\Windows\System32\cmd.exe'),
 @('D:\a\_temp\x\mwcli.exe', 'D:\a\_temp\x\mwcli.exe'),
 @('\\?\D:\a\mwcli.exe', 'D:\a\mwcli.exe'),
 @('\Device\HarddiskVolume9\a\mwcli.exe', '\Device\HarddiskVolume9\a\mwcli.exe'),
 @('', ''))
$bad = 0; foreach ($c in $cases) { $r = DosPath $c[0]; if ($r -cne $c[1]) { $bad++; "FAIL [$($c[0])] -> [$r]" } }
"dospath cases: $($cases.Count), failed $bad"
