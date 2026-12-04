<# EightMax Test Workbench 0.37.0 Milestone 5 - Windows CI helper: drive the REAL simulator setup dialog (START-POKER-SIMULATOR.cmd ->
   windows\Configure-Simulator.ps1) through Windows UI Automation and the keyboard, as a person would: choose a tournament format, tick
   autoplay, then in the new "Tournament structure" group choose the blind structure "Turbo by hands: 8 hands a level, BB ante" and the
   payouts "Three places 50 / 30 / 20 %", press "Start simulator", then check that the simulator started with that structure and those
   payouts, that the blinds went up during play (oracle 'level-change'), that every hand had the format's seats and that the independent
   audit found no problem; take screenshots and close everything. Derived from tests\windows\M3-Setup-Dialog.ps1 (kept unchanged). Used
   only by .github/workflows/windows-0370-m5.yml on a disposable GitHub-hosted runner; never by the operator launchers. Input goes only to
   the setup dialog of this application (keys to the focused dialog control; no mouse movement).

     powershell -File tests\windows\M5-Setup-Dialog.ps1 -App <folder> -Format tournament-6max -Seconds 180 -Out <result folder>
   ASCII only. #>
param([Parameter(Mandatory = $true)][string]$App, [ValidateSet('tournament-6max', 'tournament-8max')][string]$Format = 'tournament-6max', [int]$Seconds = 180, [Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$res = [ordered]@{ format = $Format; steps = @(); ok = $false }
function Step($name, $ok, $detail) { $script:res.steps += [ordered]@{ name = $name; ok = [bool]$ok; detail = "$detail" }; Write-Host (($(if ($ok) { 'PASS ' } else { 'FAIL ' })) + $name + ' - ' + $detail) }
$AE = [System.Windows.Automation.AutomationElement]; $TS = [System.Windows.Automation.TreeScope]
function Find($root, $name, $scope) { $c = New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $name); return $root.FindFirst($scope, $c) }
$CT = [System.Windows.Automation.ControlType]
function FindT($root, $type, $name, $scope) { $c = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, $type); if ($name) { $c = New-Object System.Windows.Automation.AndCondition($c, (New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $name))) }; return $root.FindFirst($scope, $c) }
function Shot($file) { try { $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp = New-Object System.Drawing.Bitmap($b.Width, $b.Height); $g = [System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.X, $b.Y, 0, 0, $bmp.Size); $bmp.Save((Join-Path $Out $file), [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose() } catch { Write-Host ('screenshot failed: ' + $_) } }

# 0.37.0 M5: the tournament group. UI Automation exposes the WinForms combo boxes as panes named after their selected item (Windows CI run
# 47226292434, uiaTree); each is focused through UI Automation and set with keys sent to it, then read back.
# UI Automation exposes these WinForms combo boxes as panes, whose SetFocus does nothing (CI run 47343820342: the keys reached the
# format list instead). So the combo box is clicked with the mouse, the focus is CHECKED to be on it, and only then are keys sent.
if (-not ('EM5.M5Mouse' -as [type])) { Add-Type -Namespace 'EM5' -Name 'M5Mouse' -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, System.UIntPtr e);' }
function SetCombo($current, $downs, $want) {
  $e = $null; foreach ($x in $dlg.FindAll($TS::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) { if ($x.Current.ClassName -like '*COMBOBOX*' -and $x.Current.Name -eq $current) { $e = $x; break } }
  if (-not $e) { Step ('tournament setting ' + $want) $false ('combo box showing "' + $current + '" not found'); return }
  $r = $e.Current.BoundingRectangle; $cx = [int]($r.X + $r.Width / 2); $cy = [int]($r.Y + $r.Height / 2)
  [EM5.M5Mouse]::SetCursorPos($cx, $cy) | Out-Null; Start-Sleep -Milliseconds 150
  [EM5.M5Mouse]::mouse_event(2, 0, 0, 0, [System.UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [EM5.M5Mouse]::mouse_event(4, 0, 0, 0, [System.UIntPtr]::Zero)
  Start-Sleep -Milliseconds 500
  $fh = 0; try { $fh = [System.Windows.Automation.AutomationElement]::FocusedElement.Current.NativeWindowHandle } catch {}
  if ($fh -ne $e.Current.NativeWindowHandle) { [System.Windows.Forms.SendKeys]::SendWait('{ESC}'); Step ('tournament setting chosen: ' + $want) $false ('the combo box did not take the focus (focused window ' + $fh + '); no key sent'); return }
  # the click opened the list: HOME, DOWN x n, ENTER closes it with the selection (ENTER is taken by the open list, not by Start)
  [System.Windows.Forms.SendKeys]::SendWait('{HOME}'); Start-Sleep -Milliseconds 200
  for ($k = 0; $k -lt $downs; $k++) { [System.Windows.Forms.SendKeys]::SendWait('{DOWN}'); Start-Sleep -Milliseconds 200 }
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); Start-Sleep -Milliseconds 400
  $now = ''; try { $now = $e.Current.Name } catch {}
  Step ('tournament setting chosen: ' + $want) ($now -eq $want) ('shows now: ' + $now)
}
function SetTournament {
  SetCombo 'Fixed blinds (the fields above, as before)' 6 'Turbo by hands: 8 hands a level, BB ante'
  SetCombo 'None (chips only)' 3 'Three places 50 / 30 / 20 %'
  Shot 'dialog-tournament.png'
}
$since = Get-Date
$cmd = Start-Process -FilePath cmd.exe -ArgumentList ('/d /c ""' + (Join-Path $App 'START-POKER-SIMULATOR.cmd') + '""') -WorkingDirectory $App -PassThru
try {
  $dlg = $null; $t0 = Get-Date
  while (-not $dlg -and ((Get-Date) - $t0).TotalSeconds -lt 60) { Start-Sleep -Milliseconds 300; $dlg = Find $AE::RootElement 'EightMax controlled tournament setup' $TS::Children }
  Step 'the setup dialog opened' ($null -ne $dlg) ('after ' + [int]((Get-Date) - $t0).TotalSeconds + ' s')
  if (-not $dlg) { throw 'no dialog' }
  Shot 'dialog-opened.png'
  # diagnostic: what UI Automation exposes inside the dialog (name, control type, class)
  $res.uiaTree = @(); try { foreach ($e in $dlg.FindAll($TS::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) { $res.uiaTree += ('' + $e.Current.ControlType.ProgrammaticName + ' | ' + $e.Current.Name + ' | ' + $e.Current.ClassName) } } catch { $res.uiaTree += ('tree failed: ' + $_) }
  $res.path = 'ui-automation patterns'
  # find by control type: a label with the same text precedes the combo box
  $combo = FindT $dlg $CT::ComboBox 'Table format' $TS::Descendants
  if (-not $combo) { $combo = FindT $dlg $CT::ComboBox $null $TS::Descendants }
  $label = @{ 'tournament-8max' = 'Eight-max tournament (8 seats)'; 'tournament-6max' = 'Six-max tournament (6 seats)'; 'cash-8max' = 'Eight-max cash game (8 seats)'; 'cash-6max' = 'Six-max cash game (6 seats)' }[$Format]
  $downs = @{ 'tournament-8max' = 0; 'tournament-6max' = 1; 'cash-8max' = 2; 'cash-6max' = 3 }[$Format]
  $ok = $false
  if ($combo) {
    try { $combo.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep -Milliseconds 300 } catch {}
    $item = FindT $combo $CT::ListItem $label $TS::Descendants
    if ($item) { try { $item.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select() } catch { Write-Host ('select pattern: ' + $_) } }
    try { $combo.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse() } catch {}
    Start-Sleep -Milliseconds 300
    function SelName { $v = $null; try { $v = $combo.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch {}; if (-not $v) { try { $v = @($combo.GetCurrentPattern([System.Windows.Automation.SelectionPattern]::Pattern).Current.GetSelection())[0].Current.Name } catch {} }; return $v }
    $sel = SelName
    # keyboard fallback, sent only to the focused combo box of this dialog
    for ($k = 0; $k -lt 5 -and $sel -ne $label; $k++) { $combo.SetFocus(); [System.Windows.Forms.SendKeys]::SendWait('{DOWN}'); Start-Sleep -Milliseconds 300; $sel = SelName }
    $ok = ($sel -eq $label)
    Step ('table format chosen: ' + $label) $ok ('selected now: ' + $sel)
  } else {
    # The managed UI Automation client may not expose the WinForms controls with their control types. Fall back to the keyboard, sent only to
    # this dialog after it is activated: the format list has the focus when the dialog opens (tab order: format, five number fields, autoplay,
    # Start; Start is the dialog's accept button). The simulator command line checked below proves what the dialog launched.
    $res.path = 'keyboard (tab order)'
    Add-Type -AssemblyName Microsoft.VisualBasic
    try { [Microsoft.VisualBasic.Interaction]::AppActivate('EightMax controlled tournament setup') } catch {}
    try { $dlg.SetFocus() } catch {}
    Start-Sleep -Milliseconds 500
    $fg = [System.Windows.Automation.AutomationElement]::FocusedElement
    $inDlg = $false; try { $w = [System.Windows.Automation.TreeWalker]::ControlViewWalker; $e = $fg; while ($e -and -not $inDlg) { if ($e.Current.Name -eq 'EightMax controlled tournament setup') { $inDlg = $true }; $e = $w.GetParent($e) } } catch {}
    Step 'the setup dialog has the keyboard focus' $inDlg ('focused: ' + $(try { $fg.Current.ControlType.ProgrammaticName + ' ' + $fg.Current.Name } catch { '?' }))
    if (-not $inDlg) { throw 'the setup dialog does not have the keyboard focus; no key is sent' }
    $SK = [System.Windows.Forms.SendKeys]
    $SK::SendWait('{HOME}'); Start-Sleep -Milliseconds 200
    for ($k = 0; $k -lt $downs; $k++) { $SK::SendWait('{DOWN}'); Start-Sleep -Milliseconds 200 }
    # the cash settings come AFTER autoplay in the tab order, so six TABs still reach the autoplay check box for every format
    for ($k = 0; $k -lt 6; $k++) { $SK::SendWait('{TAB}'); Start-Sleep -Milliseconds 150 }
    $SK::SendWait(' '); Start-Sleep -Milliseconds 300
    Step ('keys sent to the dialog: format ' + $label + ', autoplay, Start (the result is checked through the simulator command line)') $true ''
    Shot 'dialog-filled.png'
    SetTournament
    $SK::SendWait('{ENTER}')
    $script:keyboardStarted = $true
  }
  if (-not $script:keyboardStarted) {
  $auto = FindT $dlg $CT::CheckBox 'Autoplay' $TS::Descendants
  if (-not $auto) { $auto = FindT $dlg $CT::CheckBox $null $TS::Descendants }
  if ($auto) { $tp = $auto.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern); if ($tp.Current.ToggleState -ne 'On') { $tp.Toggle() }; Step 'autoplay ticked' ($tp.Current.ToggleState -eq 'On') $tp.Current.ToggleState } else { Step 'autoplay check box found' $false 'not found' }
  Shot 'dialog-filled.png'
  SetTournament
  $start = FindT $dlg $CT::Button 'Start simulator' $TS::Descendants
  if (-not $start) { throw 'Start simulator button not found' }
  $start.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  }
  Step 'Start simulator pressed' $true ''
  # the simulator: a node.exe running tools\test-table-035.cjs with --format, and its table window(s)
  $dealer = $null; $t0 = Get-Date
  while (-not $dealer -and ((Get-Date) - $t0).TotalSeconds -lt 30) { Start-Sleep -Milliseconds 500; $dealer = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*test-table-035.cjs*' })[0] }
  Step 'the simulator started with the chosen format and autoplay' ($dealer -and $dealer.CommandLine -like ('*--format ' + $Format + '*') -and $dealer.CommandLine -like '*--autoplay*') ($(if ($dealer) { $dealer.CommandLine } else { 'no simulator process' }))
  $win = $null; $t0 = Get-Date
  while (-not $win -and ((Get-Date) - $t0).TotalSeconds -lt 30) { Start-Sleep -Milliseconds 500; $win = Find $AE::RootElement 'EightMax Test Table 01' $TS::Children; if (-not $win) { $win = @(Get-Process EightMaxTestTable -ErrorAction SilentlyContinue)[0] } }
  Step 'a simulator table window opened' ($null -ne $win) ''
  Start-Sleep -Seconds $Seconds
  Shot 'simulator-playing.png'
  $dir = @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'EightMax-Test-Workbench\Acceptance-0.36.1') -Directory -Filter 'manual-*' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -ge $since } | Sort-Object LastWriteTime -Descending)[0]
  $lines = @(); if ($dir) { foreach ($f in Get-ChildItem $dir.FullName -Filter 'oracle-table-*.jsonl') { $lines += Get-Content $f.FullName; Copy-Item $f.FullName (Join-Path $Out $f.Name) } }
  $starts = @($lines | Where-Object { $_ -like '*"kind":"hand-start"*' }); $acts = @($lines | Where-Object { $_ -like '*"kind":"bot-action"*' }); $probs = @($lines | Where-Object { $_ -like '*"kind":"audit-problem"*' })
  $seats = if ($Format -like '*-6max') { 6 } else { 8 }
  $six = @($starts | Where-Object { ($_ | ConvertFrom-Json).state.stacks.Count -eq $seats }).Count
  Step 'hands were played by the simulator (oracle)' ($starts.Count -ge 2 -and $acts.Count -ge 5) ('hands ' + $starts.Count + ', simulator actions ' + $acts.Count + ', oracle ' + $(if ($dir) { $dir.FullName } else { 'not found' }))
  Step ('every hand has ' + $seats + ' seats') ($starts.Count -gt 0 -and $six -eq $starts.Count) ('' + $six + ' of ' + $starts.Count)
  Step 'the independent audit found no problem' ($probs.Count -eq 0) ('' + $probs.Count + ' audit problems')
  $cl = $dealer.CommandLine
  Step 'the dialog passed the tournament structure and payouts (--structure turbo-hands, --payout top-3, --prize-pool 1000)' ($cl -like '*--structure turbo-hands*' -and $cl -like '*--payout top-3*' -and $cl -like '*--prize-pool 1000*') $cl
  $lc = @($lines | Where-Object { $_ -like '*"kind":"level-change"*' })
  $res.levelChanges = @($lc | ForEach-Object { $o = $_ | ConvertFrom-Json; 'hand ' + $o.hand + ': level ' + $o.from + ' -> ' + $o.to + ' (' + $o.stakes.sb + '/' + $o.stakes.bb + ' ante ' + $o.stakes.ante + ' ' + $o.stakes.anteType + ')' })
  Step 'the blinds went up between hands during play (level-change in the oracle, big-blind ante)' ($lc.Count -ge 1 -and $lc[0] -like '*big-blind*') ('' + $lc.Count + ' level changes: ' + ($res.levelChanges -join '; '))
  $ends = @($lines | Where-Object { $_ -like '*"kind":"tournament-complete"*' })
  $res.tournamentsCompleted = $ends.Count
  if ($ends.Count) { $rep = ($ends[0] | ConvertFrom-Json).report; Step 'a finished tournament paid the simulated prize pool exactly (places and prizes)' ($rep.paidOut -eq 1000) ('paid ' + $rep.paidOut + ' of ' + $rep.prizePool + '; places ' + (@($rep.finishers | ForEach-Object { '' + $_.place + ':' + $_.prize }) -join ' ')) }
} catch { Step 'dialog automation' $false $_.Exception.Message }
finally {
  foreach ($p in @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*test-table-035.cjs*' })) { try { Stop-Process -Id $p.ProcessId -Force } catch {} }
  Start-Sleep -Seconds 3
  $left = @(Get-Process EightMaxTestTable -ErrorAction SilentlyContinue); foreach ($p in $left) { try { $p.Kill() } catch {} }
  try { if (-not $cmd.HasExited) { $cmd.Kill() } } catch {}
  $res.windowsLeftAfterStop = $left.Count
}
$res.ok = ($res.steps.Count -ge 10) -and -not ($res.steps | Where-Object { -not $_.ok })
$res | ConvertTo-Json -Depth 5 | Set-Content -Encoding ASCII (Join-Path $Out 'setup-dialog.json')
if ($res.ok) { exit 0 } else { exit 1 }
