<# EightMax Test Workbench 0.37.0 Milestone 6 - Windows CI helper: the REAL simulator setup dialog (START-POKER-SIMULATOR.cmd ->
   windows\Configure-Simulator.ps1) driven through Windows UI Automation, as a person or a screen reader would:
     1. a saved tournament is written by tools\saved-tournament-0370m6.cjs (bundled Node.js, the simulator's own save format);
     2. the dialog opens; the new controls are found by their accessible names (Resume saved tournament file, Browse for a saved
        tournament, Start simulator, Cancel) and the resume field has its accessible description;
     3. a file that does not exist is typed into the resume field and Start is pressed: a warning names the file, nothing starts, the
        dialog stays open (the message box is closed through UI Automation);
     4. the saved file is typed in, autoplay ticked, Start pressed: the simulator must start with --resume-from <that file>, and table 1
        must continue the saved tournament (its first hand is the hand after the saved one, with the saved players), audited without a
        problem.
   Every process stopped at the end is one this script saw start AFTER it began, identified by process id AND creation time (checked again
   right before it is stopped). Input goes only to the setup dialog of this application, through UI Automation patterns; no mouse movement.
   Used only by .github/workflows/windows-0370-m6.yml on a disposable GitHub-hosted runner.
     powershell -File tests\windows\M6-Setup-Dialog.ps1 -App <folder> -Seconds 90 -Out <result folder>
   ASCII only. #>
param([Parameter(Mandatory = $true)][string]$App, [int]$Seconds = 90, [Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$res = [ordered]@{ steps = @(); ok = $false; stopped = @() }
function Step($name, $ok, $detail) { $script:res.steps += [ordered]@{ name = $name; ok = [bool]$ok; detail = "$detail" }; Write-Host (($(if ($ok) { 'PASS ' } else { 'FAIL ' })) + $name + ' - ' + $detail) }
$AE = [System.Windows.Automation.AutomationElement]; $TS = [System.Windows.Automation.TreeScope]; $CT = [System.Windows.Automation.ControlType]
function FindN($root, $name, $scope) { $c = New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $name); return $root.FindFirst($scope, $c) }
function FindT($root, $type, $name, $scope) { $c = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $type); if ($name) { $c = New-Object System.Windows.Automation.AndCondition($c, (New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $name))) }; return $root.FindFirst($scope, $c) }
function Shot($file) { try { $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp = New-Object System.Drawing.Bitmap($b.Width, $b.Height); $g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.X, $b.Y, 0, 0, $bmp.Size); $bmp.Save((Join-Path $Out $file), [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose() } catch { Write-Host ('screenshot ' + $file + ': ' + $_) } }
function SetText($el, $text) { $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($text); Start-Sleep -Milliseconds 200; return $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value }
function Invoke($el) { $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() }
# processes of THIS run: id + creation time, recorded when first seen; stopped only if both still match
$owned = @{}
function Own($p) { if ($p -and -not $owned.ContainsKey([int]$p.ProcessId)) { $owned[[int]$p.ProcessId] = [ordered]@{ pid = [int]$p.ProcessId; created = $p.CreationDate; name = $p.Name; cmd = $p.CommandLine } } }
function StopOwned {
  foreach ($k in @($owned.Keys)) {
    $o = $owned[$k]; $now = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $o.pid) -ErrorAction SilentlyContinue
    if (-not $now) { $script:res.stopped += ($o.name + ' ' + $o.pid + ': already ended'); continue }
    if ($now.CreationDate -ne $o.created -or $now.Name -ne $o.name) { $script:res.stopped += ($o.name + ' ' + $o.pid + ': NOT stopped - the id now belongs to another process'); continue }
    try { Stop-Process -Id $o.pid -Force -ErrorAction Stop; $script:res.stopped += ($o.name + ' ' + $o.pid + ': stopped (identity verified)') } catch { $script:res.stopped += ($o.name + ' ' + $o.pid + ': ' + $_.Exception.Message) }
  }
}
$since = Get-Date
$node = Join-Path $App 'runtime\node\node.exe'; $save = Join-Path $Out 'saved-tournament.json'
$mk = (& $node (Join-Path $App 'tools\saved-tournament-0370m6.cjs') --out $save --format tournament-6max --hands 6 --seed 7 | Out-String).Trim()
$info = $null; try { $info = $mk | ConvertFrom-Json } catch {}
Step 'a saved tournament was written (six-max, between hands, still running)' ($info -and (Test-Path -LiteralPath $save) -and $info.playersLeft -ge 2) $mk
$cmd = Start-Process -FilePath cmd.exe -ArgumentList ('/d /c ""' + (Join-Path $App 'START-POKER-SIMULATOR.cmd') + '""') -WorkingDirectory $App -PassThru
Own (Get-CimInstance Win32_Process -Filter ('ProcessId=' + $cmd.Id))
try {
  $dlg = $null; $t0 = Get-Date
  while (-not $dlg -and ((Get-Date) - $t0).TotalSeconds -lt 60) { Start-Sleep -Milliseconds 300; $dlg = FindN $AE::RootElement 'EightMax controlled tournament setup' $TS::Children }
  Step 'the setup dialog opened' ($null -ne $dlg) ('after ' + [int]((Get-Date) - $t0).TotalSeconds + ' s')
  if (-not $dlg) { throw 'no dialog' }
  Shot 'dialog-opened.png'
  $res.uiaTree = @(); try { foreach ($e in $dlg.FindAll($TS::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) { $res.uiaTree += ('' + $e.Current.ControlType.ProgrammaticName + ' | ' + $e.Current.Name + ' | ' + $e.Current.ClassName) } } catch { $res.uiaTree += ('tree failed: ' + $_) }
  $field = FindN $dlg 'Resume saved tournament file' $TS::Descendants
  $browse = FindN $dlg 'Browse for a saved tournament' $TS::Descendants
  $start = FindN $dlg 'Start simulator' $TS::Descendants
  $cancel = FindN $dlg 'Cancel' $TS::Descendants
  $desc = ''; try { $desc = $field.GetCurrentPropertyValue($AE::HelpTextProperty) } catch {}
  Step 'accessible names: resume field, Browse, Start simulator, Cancel' ($field -and $browse -and $start -and $cancel) ('field ' + [bool]$field + ', browse ' + [bool]$browse + ', start ' + [bool]$start + ', cancel ' + [bool]$cancel)
  Step 'the resume field has an accessible description' ([string]$desc -like '*saved*') ('"' + $desc + '"')
  if (-not ($field -and $start)) { throw 'controls not found' }
  # 3. a missing file: warned, nothing started, the dialog stays open
  $missing = Join-Path $Out 'no-such-saved-tournament.json'
  $v = SetText $field $missing
  Invoke $start
  $box = $null; $t0 = Get-Date
  while (-not $box -and ((Get-Date) - $t0).TotalSeconds -lt 15) { Start-Sleep -Milliseconds 300; foreach ($w in $AE::RootElement.FindAll($TS::Children, [System.Windows.Automation.Condition]::TrueCondition)) { if ($w.Current.Name -eq 'EightMax simulator setup') { $box = $w } }; if (-not $box) { $box = FindN $dlg 'EightMax simulator setup' $TS::Descendants } }
  $btext = ''; if ($box) { try { foreach ($t in $box.FindAll($TS::Descendants, (New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $CT::Text)))) { $btext += $t.Current.Name + ' ' } } catch {} }
  Shot 'dialog-missing-file.png'
  Step 'a missing saved file is refused with a warning that names it' ($box -and $btext -like '*was not found*' -and $btext -like '*no-such-saved-tournament.json*') $btext.Trim()
  if ($box) { $ok = FindT $box $CT::Button 'OK' $TS::Descendants; if ($ok) { Invoke $ok }; Start-Sleep -Milliseconds 500 }
  $early = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*test-table-035.cjs*' -and $_.CommandLine -notlike '*--check-setup*' -and $_.CreationDate -ge $since })
  foreach ($p in $early) { Own $p }
  Step 'nothing was started for the missing file and the dialog is still open' ($early.Count -eq 0 -and $null -ne (FindN $AE::RootElement 'EightMax controlled tournament setup' $TS::Children)) ('simulator processes ' + $early.Count)
  # 4. the saved file: the simulator resumes it
  $v = SetText $field $save
  Step 'the saved file was entered in the resume field' ($v -eq $save) $v
  $auto = FindT $dlg $CT::CheckBox $null $TS::Descendants
  foreach ($c in $dlg.FindAll($TS::Descendants, (New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $CT::CheckBox)))) { if ($c.Current.Name -like 'Autoplay*') { $auto = $c } }
  if ($auto) { $tp = $auto.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern); if ($tp.Current.ToggleState -ne 'On') { $tp.Toggle() }; Step 'autoplay ticked' ($tp.Current.ToggleState -eq 'On') $tp.Current.ToggleState } else { Step 'autoplay check box found' $false 'not found' }
  Shot 'dialog-filled.png'
  Invoke $start
  Step 'Start simulator pressed' $true ''
  $dealer = $null; $t0 = Get-Date
  while (-not $dealer -and ((Get-Date) - $t0).TotalSeconds -lt 30) { Start-Sleep -Milliseconds 500; $dealer = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*test-table-035.cjs*' -and $_.CommandLine -notlike '*--check-setup*' -and $_.CreationDate -ge $since })[0] }
  Own $dealer
  Step 'the simulator started with --resume-from the saved file and autoplay' ($dealer -and $dealer.CommandLine -like ('*--resume-from*' + (Split-Path $save -Leaf) + '*') -and $dealer.CommandLine -like '*--autoplay*') ($(if ($dealer) { $dealer.CommandLine } else { 'no simulator process' }))
  $win = $null; $t0 = Get-Date
  while (-not $win -and ((Get-Date) - $t0).TotalSeconds -lt 30) { Start-Sleep -Milliseconds 500; if ($dealer) { $win = @(Get-CimInstance Win32_Process -Filter ("ParentProcessId=" + $dealer.ProcessId) | Where-Object { $_.Name -eq 'EightMaxTestTable.exe' })[0] } }
  Own $win
  Step 'a simulator table window opened (a child of that simulator)' ($null -ne $win) ''
  Start-Sleep -Seconds $Seconds
  if ($dealer) { foreach ($c in @(Get-CimInstance Win32_Process -Filter ("ParentProcessId=" + $dealer.ProcessId))) { if ($c.CreationDate -ge $since) { Own $c } } }
  Shot 'simulator-playing.png'
  $dir = @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'EightMax-Test-Workbench\Acceptance-0.36.1') -Directory -Filter 'manual-*' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -ge $since } | Sort-Object LastWriteTime -Descending)[0]
  $lines = @(); $f1 = $null; if ($dir) { $f1 = Join-Path $dir.FullName 'oracle-table-01.jsonl'; if (Test-Path -LiteralPath $f1) { $lines = @(Get-Content $f1); Copy-Item $f1 (Join-Path $Out 'oracle-table-01.jsonl') } }
  $starts = @($lines | Where-Object { $_ -like '*"kind":"hand-start"*' } | ForEach-Object { $_ | ConvertFrom-Json })
  $probs = @($lines | Where-Object { $_ -like '*"kind":"audit-problem"*' })
  $first = if ($starts.Count) { $starts[0].state } else { $null }
  $seated = if ($first) { @($first.stacks | Where-Object { $_ -gt 0 }).Count } else { 0 }
  $savedLeft = if ($info) { [int]$info.playersLeft } else { -1 }
  Step 'table 1 continued the saved tournament: its first hand is the hand after the saved one' ($first -and $info -and [int]$first.hand -eq ([int]$info.hand + 1)) ('saved at hand ' + $(if ($info) { $info.hand } else { '?' }) + ', first hand dealt ' + $(if ($first) { $first.hand } else { 'none' }) + ', hands seen ' + $starts.Count + ', oracle ' + $(if ($f1) { $f1 } else { 'not found' }))
  Step 'the resumed hand has the saved players (players with chips)' ($first -and $seated -eq $savedLeft) ('' + $seated + ' at the table, ' + $savedLeft + ' in the save')
  Step 'the independent audit found no problem' ($starts.Count -ge 1 -and $probs.Count -eq 0) ('' + $probs.Count + ' audit problems in ' + $starts.Count + ' hands')
} catch { Step 'dialog automation' $false $_.Exception.Message }
finally {
  StopOwned
  Start-Sleep -Seconds 2
  $res.ownedProcesses = @($owned.Values)
}
$res.ok = ($res.steps.Count -ge 12) -and -not ($res.steps | Where-Object { -not $_.ok })
$res | ConvertTo-Json -Depth 5 | Set-Content -Encoding ASCII (Join-Path $Out 'setup-dialog-m6.json')
if ($res.ok) { exit 0 } else { exit 1 }
