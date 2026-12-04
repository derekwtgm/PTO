# Graphical setup for a new controlled tournament. No developer software is needed.
# 0.37.0 Milestone 2: the table format (six-max or eight-max tournament) is chosen here, with the starting stack, blinds and ante.
# The configuration is validated by the simulator (tools\test-table-035.cjs --check-setup) before the dialog closes.
# 0.37.0 Milestone 3: six-max and eight-max CASH GAMES. The cash settings (stack depth, buy-ins, straddle, rake, rebuys, top-ups, players
# joining and leaving) are enabled only when a cash format is selected; with a tournament selected they are disabled and nothing of them
# is passed, so the tournament setup is exactly as before (same fields, same tab order). All values are simulated chips.
# 0.37.0 Milestone 5: a 'Tournament structure' group (left, below the tournament fields): blind structure (fixed blinds = exactly as before,
# or a preset with progressive blinds by time or by hands), ante type, level duration, speed (named by the preset), breaks, payout structure
# and simulated prize pool. With 'Fixed blinds' selected nothing new is passed. The group is disabled for cash games.
param([ValidateRange(1,10)][int]$Tables=1,[ValidateSet('','tournament-6max','tournament-8max','cash-6max','cash-8max')][string]$Format='')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$node=Join-Path $root 'runtime\node\node.exe'
$tool=Join-Path $root 'tools\test-table-035.cjs'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form=New-Object System.Windows.Forms.Form
$form.Text='EightMax controlled tournament setup'   # (title unchanged: the Windows CI helpers find the dialog by it; cash games are set up here too)
$form.AutoScaleMode=[System.Windows.Forms.AutoScaleMode]::Font
$form.ClientSize=New-Object System.Drawing.Size(960,740)   # two columns: tournament fields left, cash group right; M5 tournament structure group below (fits 1920 x 1080 at 125 %)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$formats=@(@('tournament-8max','Eight-max tournament (8 seats)',8),@('tournament-6max','Six-max tournament (6 seats)',6),@('cash-8max','Eight-max cash game (8 seats)',8),@('cash-6max','Six-max cash game (6 seats)',6))
$flabel=New-Object System.Windows.Forms.Label
$flabel.Text='Table format';$flabel.Location=New-Object System.Drawing.Point(20,20);$flabel.Size=New-Object System.Drawing.Size(240,24)
$fbox=New-Object System.Windows.Forms.ComboBox
$fbox.DropDownStyle='DropDownList';$fbox.Location=New-Object System.Drawing.Point(280,20);$fbox.Width=180;$fbox.AccessibleName='Table format'
foreach($f in $formats){[void]$fbox.Items.Add($f[1])}
$fbox.SelectedIndex=0
if($Format -eq 'tournament-6max'){$fbox.SelectedIndex=1}
if($Format -eq 'cash-8max'){$fbox.SelectedIndex=2}
if($Format -eq 'cash-6max'){$fbox.SelectedIndex=3}
$form.Controls.Add($flabel);$form.Controls.Add($fbox)
$fields=@{}
$specs=@(@('Tables',1,10,$Tables,0),@('Starting stack (BB)',1,1000,25,2),@('Small blind (BB)',0,100,0.5,2),@('Big blind (BB)',0.01,100,1,2),@('Individual ante (BB)',0,100,0.1,2))
$y=60
foreach($spec in $specs){
 $label=New-Object System.Windows.Forms.Label
 $label.Text=$spec[0];$label.Location=New-Object System.Drawing.Point(20,$y);$label.Size=New-Object System.Drawing.Size(240,24)
 $field=New-Object System.Windows.Forms.NumericUpDown
 $field.Location=New-Object System.Drawing.Point(280,$y);$field.Width=180
 $field.DecimalPlaces=$spec[4];$field.Minimum=$spec[1];$field.Maximum=$spec[2];$field.Value=$spec[3]
 if($spec[4]){$field.Increment=0.1}
 $field.AccessibleName=$spec[0];$fields[$spec[0]]=$field
 $form.Controls.Add($label);$form.Controls.Add($field);$y+=40
}
$auto=New-Object System.Windows.Forms.CheckBox
$auto.Text='Play every seat automatically (scripted test decisions, no input)';$auto.Location=New-Object System.Drawing.Point(20,$y);$auto.Size=New-Object System.Drawing.Size(440,24);$auto.AccessibleName='Autoplay'
$form.Controls.Add($auto)
# ---- 0.37.0 M3: cash-game settings (a group in a right-hand column, created after the tournament fields, so their tab order is unchanged) ----
$cash=New-Object System.Windows.Forms.GroupBox
$cash.Text='Cash game (simulated chips)';$cash.Location=New-Object System.Drawing.Point(488,12);$cash.Size=New-Object System.Drawing.Size(456,410);$cash.AccessibleName='Cash game settings'
$form.Controls.Add($cash)
$cy=24
$depthLabel=New-Object System.Windows.Forms.Label
$depthLabel.Text='Stack depth';$depthLabel.Location=New-Object System.Drawing.Point(8,$cy);$depthLabel.Size=New-Object System.Drawing.Size(250,24)
$depth=New-Object System.Windows.Forms.ComboBox
$depth.DropDownStyle='DropDownList';$depth.Location=New-Object System.Drawing.Point(268,$cy);$depth.Width=176;$depth.AccessibleName='Stack depth'
foreach($d in @('20 BB','50 BB','100 BB','200 BB','Custom (starting stack above)')){[void]$depth.Items.Add($d)}
$depth.SelectedIndex=2
$cash.Controls.Add($depthLabel);$cash.Controls.Add($depth);$cy+=34
$cf=@{}
$cspecs=@(@('Minimum buy-in (BB)',1,100000,20,2),@('Maximum buy-in (BB)',1,100000,100,2),@('Straddle (BB, 0 = none)',0,10,2,2),@('Rake (percent, 0 = none)',0,10,5,2),@('Rake cap (BB, 0 = no cap)',0,1000,3,2),@('Top up below (BB, 0 = off)',0,100000,50,2),@('Top up to (BB)',0,100000,100,2))
foreach($spec in $cspecs){
 $label=New-Object System.Windows.Forms.Label
 $label.Text=$spec[0];$label.Location=New-Object System.Drawing.Point(8,$cy);$label.Size=New-Object System.Drawing.Size(250,24)
 $field=New-Object System.Windows.Forms.NumericUpDown
 $field.Location=New-Object System.Drawing.Point(268,$cy);$field.Width=176
 $field.DecimalPlaces=$spec[4];$field.Minimum=$spec[1];$field.Maximum=$spec[2];$field.Value=$spec[3];$field.Increment=0.5
 $field.AccessibleName=$spec[0];$cf[$spec[0]]=$field
 $cash.Controls.Add($label);$cash.Controls.Add($field);$cy+=34
}
$rebuyLabel=New-Object System.Windows.Forms.Label
$rebuyLabel.Text='Rebuys';$rebuyLabel.Location=New-Object System.Drawing.Point(8,$cy);$rebuyLabel.Size=New-Object System.Drawing.Size(250,24)
$rebuy=New-Object System.Windows.Forms.ComboBox
$rebuy.DropDownStyle='DropDownList';$rebuy.Location=New-Object System.Drawing.Point(268,$cy);$rebuy.Width=176;$rebuy.AccessibleName='Rebuys'
$rebuyModes=@(@('automatic','Automatic (to the maximum buy-in)'),@('manual','Manual (busted players wait)'),@('off','Off (busted players leave)'))
foreach($m in $rebuyModes){[void]$rebuy.Items.Add($m[1])}
$rebuy.SelectedIndex=0
$cash.Controls.Add($rebuyLabel);$cash.Controls.Add($rebuy);$cy+=34
$nfnd=New-Object System.Windows.Forms.CheckBox
$nfnd.Text='No flop, no drop (no rake when no flop is dealt)';$nfnd.Location=New-Object System.Drawing.Point(8,$cy);$nfnd.Size=New-Object System.Drawing.Size(436,24);$nfnd.Checked=$true;$nfnd.AccessibleName='No flop no drop'
$cash.Controls.Add($nfnd);$cy+=30
$events=New-Object System.Windows.Forms.CheckBox
$events.Text='Simulate players joining, leaving and sitting out between hands';$events.Location=New-Object System.Drawing.Point(8,$cy);$events.Size=New-Object System.Drawing.Size(436,24);$events.Checked=$true;$events.AccessibleName='Seat changes'
$cash.Controls.Add($events)
$note=New-Object System.Windows.Forms.Label
$note.Location=New-Object System.Drawing.Point(20,($y+36));$note.Size=New-Object System.Drawing.Size(440,96);$form.Controls.Add($note)
# ---- 0.37.0 M5: tournament structure (created after the cash group, so every earlier control keeps its tab order) ----
$tour=New-Object System.Windows.Forms.GroupBox
$tour.Text='Tournament structure (simulated prize pool)';$tour.Location=New-Object System.Drawing.Point(20,440);$tour.Size=New-Object System.Drawing.Size(924,240);$tour.AccessibleName='Tournament structure settings'
$form.Controls.Add($tour)
$presets=@(@('','Fixed blinds (the fields above, as before)',0,''),@('standard-time','Standard: 50 BB, 10-minute levels',5000,'time'),@('turbo-time','Turbo: 30 BB, 5-minute levels',3000,'time'),@('hyper-turbo-time','Hyper-turbo: 15 BB, 2-minute levels, BB ante',1500,'time'),@('deep-time','Deep: 100 BB, 15-minute levels, BB ante',10000,'time'),@('standard-hands','Standard by hands: 12 hands a level',5000,'hands'),@('turbo-hands','Turbo by hands: 8 hands a level, BB ante',3000,'hands'),@('hyper-turbo-hands','Hyper-turbo by hands: 5 hands a level',1500,'hands'))
$tl={ param($text,$x,$y) $l=New-Object System.Windows.Forms.Label; $l.Text=$text; $l.Location=New-Object System.Drawing.Point($x,$y); $l.Size=New-Object System.Drawing.Size(200,24); $tour.Controls.Add($l) }
& $tl 'Blind structure' 8 26
$sbox=New-Object System.Windows.Forms.ComboBox;$sbox.DropDownStyle='DropDownList';$sbox.Location=New-Object System.Drawing.Point(210,24);$sbox.Width=240;$sbox.AccessibleName='Blind structure'
foreach($p in $presets){[void]$sbox.Items.Add($p[1])};$sbox.SelectedIndex=0;$tour.Controls.Add($sbox)
& $tl 'Ante type' 8 62
$abox=New-Object System.Windows.Forms.ComboBox;$abox.DropDownStyle='DropDownList';$abox.Location=New-Object System.Drawing.Point(210,60);$abox.Width=240;$abox.AccessibleName='Ante type'
$anteTypes=@(@('','As the structure says'),@('none','No ante'),@('individual','Individual ante (every player)'),@('big-blind','Big-blind ante (the big blind pays)'))
foreach($a in $anteTypes){[void]$abox.Items.Add($a[1])};$abox.SelectedIndex=0;$tour.Controls.Add($abox)
& $tl 'Level duration (seconds or hands)' 8 98
$dur=New-Object System.Windows.Forms.NumericUpDown;$dur.Location=New-Object System.Drawing.Point(210,96);$dur.Width=240;$dur.Minimum=0;$dur.Maximum=36000;$dur.Value=0;$dur.AccessibleName='Level duration';$tour.Controls.Add($dur)
& $tl 'Break every (levels, 0 = none)' 8 134
$bev=New-Object System.Windows.Forms.NumericUpDown;$bev.Location=New-Object System.Drawing.Point(210,132);$bev.Width=110;$bev.Minimum=0;$bev.Maximum=50;$bev.Value=0;$bev.AccessibleName='Break every';$tour.Controls.Add($bev)
$bsec=New-Object System.Windows.Forms.NumericUpDown;$bsec.Location=New-Object System.Drawing.Point(340,132);$bsec.Width=110;$bsec.Minimum=1;$bsec.Maximum=7200;$bsec.Value=300;$bsec.AccessibleName='Break seconds';$tour.Controls.Add($bsec)
& $tl 'Payouts' 470 26
$pbox=New-Object System.Windows.Forms.ComboBox;$pbox.DropDownStyle='DropDownList';$pbox.Location=New-Object System.Drawing.Point(670,24);$pbox.Width=240;$pbox.AccessibleName='Payout structure'
$payouts=@(@('','None (chips only)'),@('winner-takes-all','Winner takes all'),@('top-2','Two places 65 / 35 %'),@('top-3','Three places 50 / 30 / 20 %'),@('top-4','Four places 40 / 30 / 20 / 10 %'),@('custom','Custom percentages'))
foreach($p in $payouts){[void]$pbox.Items.Add($p[1])};$pbox.SelectedIndex=0;$tour.Controls.Add($pbox)
& $tl 'Custom percentages (1st, 2nd, ...)' 470 62
$pcust=New-Object System.Windows.Forms.TextBox;$pcust.Location=New-Object System.Drawing.Point(670,60);$pcust.Width=240;$pcust.Text='60,25,15';$pcust.AccessibleName='Custom payout percentages';$tour.Controls.Add($pcust)
& $tl 'Prize pool (simulated units)' 470 98
$pool=New-Object System.Windows.Forms.NumericUpDown;$pool.Location=New-Object System.Drawing.Point(670,96);$pool.Width=240;$pool.Minimum=0;$pool.Maximum=1000000000;$pool.Value=1000;$pool.AccessibleName='Prize pool';$tour.Controls.Add($pool)
# 0.37.0 Milestone 6: resume a SAVED tournament (a file written by the console command "save"): table 1 continues it exactly where it
# was saved (structure, level, clock, stacks, finishing order); the structure fields above are then ignored. Checked before anything starts.
& $tl 'Resume saved tournament (file)' 8 168
$resume=New-Object System.Windows.Forms.TextBox;$resume.Location=New-Object System.Drawing.Point(210,166);$resume.Width=580;$resume.AccessibleName='Resume saved tournament file';$resume.AccessibleDescription='Optional. A tournament file saved with the console command save. Leave empty to start new tournaments.';$tour.Controls.Add($resume)
$browse=New-Object System.Windows.Forms.Button;$browse.Text='Browse...';$browse.Location=New-Object System.Drawing.Point(800,164);$browse.Width=110;$browse.AccessibleName='Browse for a saved tournament';$tour.Controls.Add($browse)
$browse.Add_Click({ $dlg=New-Object System.Windows.Forms.OpenFileDialog; $dlg.Title='Saved tournament'; $dlg.Filter='Saved tournament (*.json)|*.json|All files (*.*)|*.*'; $dlg.InitialDirectory=(Join-Path $env:LOCALAPPDATA 'EightMax-Test-Workbench'); if($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){ $resume.Text=$dlg.FileName }; $dlg.Dispose() })
$tnote=New-Object System.Windows.Forms.Label;$tnote.Location=New-Object System.Drawing.Point(8,202);$tnote.Size=New-Object System.Drawing.Size(900,28);$tour.Controls.Add($tnote)
$tnote.Text='Levels change between hands only. Pause, resume, save and restart: type them in the simulator console window (save writes the file Resume reads). Prizes are simulated units; ICM is analysis only.'
$sbox.Add_SelectedIndexChanged({ $p=$presets[$sbox.SelectedIndex]; $prog=$p[0] -ne ''; foreach($k in @('Small blind (BB)','Big blind (BB)','Individual ante (BB)')){ $fields[$k].Enabled=-not $prog }; if($prog){ $fields['Starting stack (BB)'].Value=[decimal]($p[2]/100) } })
# the tournament arguments for tools\test-table-035.cjs; none with fixed blinds and no payouts (the setup is then exactly as before)
function TourArgs {
 $a=@(); $p=$presets[$sbox.SelectedIndex]
 if($resume.Text.Trim() -ne ''){ return ,@('--resume-from',$resume.Text.Trim()) }   # 0.37.0 M6: the saved tournament carries its own structure and payouts
 if($p[0] -ne ''){ $a+=@('--structure',$p[0],'--starting-stack',[string][int]($fields['Starting stack (BB)'].Value*100)); if($p[3] -eq 'time' -and $dur.Value -gt 0){$a+=@('--level-seconds',[string][int]$dur.Value)}; if($p[3] -eq 'hands' -and $dur.Value -gt 0){$a+=@('--level-hands',[string][int]$dur.Value)}; if($bev.Value -gt 0){$a+=@('--break-every',[string][int]$bev.Value,'--break-seconds',[string][int]$bsec.Value)} }
 if($anteTypes[$abox.SelectedIndex][0] -ne ''){ if($p[0] -eq ''){$a+=@('--structure','fixed-25bb','--starting-stack',[string][int]($fields['Starting stack (BB)'].Value*100))}; $a+=@('--ante-type',$anteTypes[$abox.SelectedIndex][0]) }
 $po=$payouts[$pbox.SelectedIndex][0]
 if($po -ne ''){ if($p[0] -eq '' -and $anteTypes[$abox.SelectedIndex][0] -eq ''){$a+=@('--structure','fixed-25bb','--starting-stack',[string][int]($fields['Starting stack (BB)'].Value*100))}; if($po -eq 'custom'){$a+=@('--payout-percent',$pcust.Text.Trim())}else{$a+=@('--payout',$po)}; $a+=@('--prize-pool',[string][long]$pool.Value) }
 return ,$a
}
$isCash={ $formats[$fbox.SelectedIndex][0] -like 'cash-*' }
$setNote={
 $n=$formats[$fbox.SelectedIndex][2]; $c=& $isCash
 $cash.Enabled=$c; $tour.Enabled=-not $c
 if($c){ $note.Text="$n seats, cash game: busted players rebuy or leave (never eliminated); rake, straddle, buy-ins, rebuys and the profit of each seat are shown on the table. No payouts or ICM. Values are simulated." ; if($fields['Individual ante (BB)'].Value -eq 0.1){$fields['Individual ante (BB)'].Value=0}; if($fields['Starting stack (BB)'].Value -eq 25){$fields['Starting stack (BB)'].Value=100} }
 else { $note.Text="$n players. Positions are shown at every seat (BTN, SB, BB...). Stacks persist; eliminated players sit out. Starting opens new tournaments. Stop automation before replacing tables." }
}
& $setNote
$fbox.Add_SelectedIndexChanged($setNote)
$depth.Add_SelectedIndexChanged({ $v=@(20,50,100,200)[$depth.SelectedIndex]; if($v){ $fields['Starting stack (BB)'].Value=$v; if($cf['Maximum buy-in (BB)'].Value -lt $v){$cf['Maximum buy-in (BB)'].Value=$v}; if($cf['Minimum buy-in (BB)'].Value -gt $v){$cf['Minimum buy-in (BB)'].Value=$v}; if($cf['Top up to (BB)'].Value -gt $cf['Maximum buy-in (BB)'].Value){$cf['Top up to (BB)'].Value=$cf['Maximum buy-in (BB)'].Value} } })
# the cash arguments for tools\test-table-035.cjs (chips: 1 BB = 100 chips, as for the other fields)
function CashArgs {
 $ch={ param($k) [string][int][Math]::Round($cf[$k].Value*100) }
 $a=@('--min-buy-in',(& $ch 'Minimum buy-in (BB)'),'--max-buy-in',(& $ch 'Maximum buy-in (BB)'),'--straddle-chips',(& $ch 'Straddle (BB, 0 = none)'),'--rake-percent',([string]$cf['Rake (percent, 0 = none)'].Value).Replace(',','.'),'--rake-cap',(& $ch 'Rake cap (BB, 0 = no cap)'),'--no-flop-no-drop',$(if($nfnd.Checked){'on'}else{'off'}),'--rebuy',$rebuyModes[$rebuy.SelectedIndex][0])
 if($cf['Top up below (BB, 0 = off)'].Value -gt 0){ $a+=@('--top-up-below',(& $ch 'Top up below (BB, 0 = off)'),'--top-up-to',(& $ch 'Top up to (BB)')) }
 if($events.Checked){ $a+='--cash-events' }
 return ,$a
}
$script:check=$null
$start=New-Object System.Windows.Forms.Button
$start.Text='Start simulator';$start.Location=New-Object System.Drawing.Point(764,696);$start.Width=180;$start.AccessibleName='Start simulator'
$start.Add_Click({
 if($fields['Small blind (BB)'].Value -gt $fields['Big blind (BB)'].Value){[System.Windows.Forms.MessageBox]::Show('Small blind must not exceed big blind.','EightMax simulator setup',[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Warning)|Out-Null;return}
 if((-not (& $isCash)) -and $resume.Text.Trim() -ne '' -and -not (Test-Path -LiteralPath $resume.Text.Trim() -PathType Leaf)){[System.Windows.Forms.MessageBox]::Show('The saved tournament file was not found: '+$resume.Text.Trim(),'EightMax simulator setup',[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Warning)|Out-Null;$resume.Focus()|Out-Null;return}
 $a=@($tool,'--check-setup','--format',$formats[$fbox.SelectedIndex][0],'--stack-chips',[string][int]($fields['Starting stack (BB)'].Value*100),'--sb-chips',[string][int]($fields['Small blind (BB)'].Value*100),'--bb-chips',[string][int]($fields['Big blind (BB)'].Value*100),'--ante-chips',[string][int]($fields['Individual ante (BB)'].Value*100))
 if(& $isCash){ $a+=(CashArgs) } else { $a+=(TourArgs) }
 $text=(& $node @a | Out-String)
 try{$script:check=$text.Trim() | ConvertFrom-Json}catch{$script:check=$null}
 if(-not $script:check -or -not $script:check.ok){$why=if($script:check){$script:check.error}else{$text};[System.Windows.Forms.MessageBox]::Show('This setup cannot be played: '+$why+[Environment]::NewLine+[Environment]::NewLine+'Nothing was started. Correct the setting and press Start simulator again.','EightMax simulator setup',[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Warning)|Out-Null;return}
 $form.DialogResult=[System.Windows.Forms.DialogResult]::OK;$form.Close()
})
$cancel=New-Object System.Windows.Forms.Button;$cancel.Text='Cancel';$cancel.Location=New-Object System.Drawing.Point(624,696);$cancel.Width=120;$cancel.AccessibleName='Cancel';$cancel.DialogResult=[System.Windows.Forms.DialogResult]::Cancel   # 0.37.0 M6: Escape / Cancel closes without starting anything
$form.Controls.Add($start);$form.Controls.Add($cancel);$form.AcceptButton=$start;$form.CancelButton=$cancel
if($form.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK){$form.Dispose();exit 0}
$n=[int]$fields['Tables'].Value
$fmt=$formats[$fbox.SelectedIndex][0]
$stack=[int]($fields['Starting stack (BB)'].Value*100)
$sb=[int]($fields['Small blind (BB)'].Value*100)
$bb=[int]($fields['Big blind (BB)'].Value*100)
$ante=[int]($fields['Individual ante (BB)'].Value*100)
$extra=@(); if($auto.Checked){$extra+='--autoplay'}
if(& $isCash){ $extra+=(CashArgs) } else { $extra+=(TourArgs) }
$form.Dispose()
$out=Join-Path $env:LOCALAPPDATA ('EightMax-Test-Workbench\Acceptance-0.36.1\manual-'+[DateTime]::Now.ToString('yyyyMMdd-HHmmss'))
& $node $tool --tables $n --format $fmt --stack-chips $stack --sb-chips $sb --bb-chips $bb --ante-chips $ante --oracle-dir $out --turn-delay 1500 @extra
exit $LASTEXITCODE
