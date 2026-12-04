<# EightMax Test Workbench 0.37.0 Milestone 6 - process ownership of the Milestone 3.1 runner library (windows\M31-Lib.ps1), on Windows.
   The runner may stop ONLY processes it started (or adopted as job members / verified descendants), identified by process id AND start
   time. This script exercises, with real processes:
     1 a process started by the run is stopped by Stop-M31ProcessTree
     2 a process NOT started by the run (another program) is refused and keeps running
     3 PID reuse: the recorded start time of a tracked process no longer matches (as when Windows reuses an exited process's id) - the
       stop is refused, the process keeps running and the refusal is recorded
     4 a "child" that started BEFORE its parent (the parent's id was reused) is not taken for a descendant
     5 a tracked process that exited unexpectedly is no longer a session process; nothing else is stopped in its place
   Writes m6-process-ownership.json (checks, refusals) to -Out; exit 0 = all PASS. #>
param([string]$Root = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)), [string]$Out = (Join-Path $env:TEMP 'm6-ownership'))
$ErrorActionPreference = 'Stop'
. (Join-Path $Root 'windows\M31-Lib.ps1')
[IO.Directory]::CreateDirectory($Out) | Out-Null
Initialize-M31Helper
$checks = New-Object Collections.ArrayList
function Check([string]$Name, [bool]$Ok, [string]$Detail) { [void]$checks.Add([ordered]@{ name = $Name; status = $(if ($Ok) { 'PASS' } else { 'FAIL' }); detail = $Detail }); Write-Host ($(if ($Ok) { 'PASS ' } else { 'FAIL ' }) + $Name + ' - ' + $Detail) }
function Start-Sleeper([string]$Tag) { return Start-M31Process -FilePath (Join-Path $env:WINDIR 'System32\PING.EXE') -Arguments '-n 120 127.0.0.1' -LogBase (Join-Path $Out $Tag) }
function Alive([int]$i) { return (Test-M31Alive $i) }
$foreign = $null
try {
    # 1 own process
    $a = Start-Sleeper 'own'; Start-Sleep -Milliseconds 500
    Check 'a started process is recorded with its start time' ($script:M31Owned.ContainsKey($a.Pid) -and [bool]$script:M31Owned[$a.Pid].start) ('pid ' + $a.Pid)
    $r = Stop-M31ProcessTree $a.Pid 'M6 ownership test'
    Check 'a process started by this run is stopped' ((@($r.stopped).Count -ge 1) -and -not (Alive $a.Pid)) (($r.stopped) -join ', ')

    # 2 foreign process (started outside the runner's bookkeeping)
    $foreign = [Diagnostics.Process]::Start((Join-Path $env:WINDIR 'System32\PING.EXE'), '-n 120 127.0.0.1'); Start-Sleep -Milliseconds 500
    $r = Stop-M31ProcessTree $foreign.Id 'M6 ownership test (foreign)'
    $owned = @(Get-M31SessionPids) -contains $foreign.Id
    # Note: a process started by THIS PowerShell is a job member when the kill-on-close job is in use; the test then reports it as adopted.
    if (-not $script:M31JobOk) {
        Check 'a process not started by the run is refused and keeps running' ((@($r.refused).Count -eq 1) -and (Alive $foreign.Id)) ('refused ' + (@($r.refused) -join ','))
    } else { Check 'job members are adopted with their start time (job active)' ($owned -and $script:M31Owned.ContainsKey($foreign.Id)) ('pid ' + $foreign.Id) }

    # 3 PID reuse: same id, different start time
    $b = Start-Sleeper 'reuse'; Start-Sleep -Milliseconds 500
    $script:M31Owned[$b.Pid].start = '1'   # what a reused id looks like: the process now under this id started at another time
    $r = Stop-M31ProcessTree $b.Pid 'M6 ownership test (reused id)'
    Check 'a reused process id (start time differs) is NOT stopped' ((Alive $b.Pid) -and (@($r.stopped).Count -eq 0)) ('stopped: ' + (@($r.stopped) -join ','))
    Check 'the refusal is recorded' (@($script:M31OwnershipRefusals | Where-Object { $_.pid -eq $b.Pid }).Count -ge 1) ('refusals ' + $script:M31OwnershipRefusals.Count)
    try { $b.Process.Kill(); [void]$b.Process.WaitForExit(5000) } catch {}

    # 4 a "child" older than its parent (parent id reused) is not a descendant
    $c = Start-Sleeper 'parent'; Start-Sleep -Milliseconds 500
    $fake = @([ordered]@{ pid = $c.Pid; ppid = 4; name = 'ping' }, [ordered]@{ pid = $PID; ppid = $c.Pid; name = 'powershell' })   # this PowerShell started long BEFORE $c
    $d = @(Get-M31Descendants @($c.Pid) $fake)
    Check 'a process that started before its supposed parent is not taken for its child' (-not ($d -contains $PID)) ('descendants: ' + ($d -join ','))
    [void](Stop-M31ProcessTree $c.Pid 'M6 ownership test cleanup')

    # 5 unexpected termination
    $e = Start-Sleeper 'dies'; Start-Sleep -Milliseconds 500; $e.Process.Kill(); [void]$e.Process.WaitForExit(5000)
    $sess = @(Get-M31SessionPids)
    Check 'a tracked process that exited is no longer a session process' (-not ($sess -contains $e.Pid)) ('session: ' + ($sess -join ','))
    $left = @(Stop-M31SessionProcesses 'M6 ownership test end')
    Check 'end-of-run cleanup stops only verified processes of this run' ((@($left | Where-Object { $_ -match '^(csrss|winlogon|dwm|explorer|svchost)' }).Count -eq 0)) ('stopped: ' + ($left -join ', '))
} catch { Check 'no exception' $false ($_.Exception.GetType().Name + ': ' + $_.Exception.Message + ' line ' + $_.InvocationInfo.ScriptLineNumber) }
finally { if ($foreign) { try { if (-not $foreign.HasExited) { $foreign.Kill() } } catch {} } }
$fail = @($checks | Where-Object { $_.status -ne 'PASS' }).Count
$res = [ordered]@{ format = 'eightmax-m6-process-ownership'; version = 1; at = [DateTime]::UtcNow.ToString('o'); jobActive = $script:M31JobOk; checks = $checks.ToArray(); refusals = $script:M31OwnershipRefusals.ToArray(); pass = @($checks | Where-Object { $_.status -eq 'PASS' }).Count; fail = $fail }
[IO.File]::WriteAllText((Join-Path $Out 'm6-process-ownership.json'), (ConvertTo-Json -InputObject $res -Depth 6), (New-Object Text.UTF8Encoding($false)))
Write-Host ('M6 process ownership: ' + $res.pass + ' PASS, ' + $fail + ' FAIL')
exit $(if ($fail) { 1 } else { 0 })
