# Graphical setup for a new controlled tournament. No developer software is needed.
# 0.37.0 Milestone 2: the table format (six-max or eight-max tournament) is chosen here, with the starting stack, blinds and ante.
# The configuration is validated by the simulator (tools\test-table-035.cjs --check-setup) before the dialog closes.
# 0.37.0 Milestone 3: six-max and eight-max CASH GAMES. The cash settings (stack depth, buy-ins, straddle, rake, rebuys, top-ups, players
# joining and leaving) are enabled only when a cash format is selected; with a tournament selected they are disabled and nothing of them
# is passed, so the tournament setup is exactly as before (same fields, same tab order). All values are simulated chips.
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
$form.ClientSize=New-Object System.Drawing.Size(960,470)   # two columns: tournament fields left, cash group right (fits 1920 x 1080 at 125 %)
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
$isCash={ $formats[$fbox.SelectedIndex][0] -like 'cash-*' }
$setNote={
 $n=$formats[$fbox.SelectedIndex][2]; $c=& $isCash
 $cash.Enabled=$c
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
$start.Text='Start simulator';$start.Location=New-Object System.Drawing.Point(764,430);$start.Width=180
$start.Add_Click({
 if($fields['Small blind (BB)'].Value -gt $fields['Big blind (BB)'].Value){[System.Windows.Forms.MessageBox]::Show('Small blind must not exceed big blind.');return}
 $a=@($tool,'--check-setup','--format',$formats[$fbox.SelectedIndex][0],'--stack-chips',[string][int]($fields['Starting stack (BB)'].Value*100),'--sb-chips',[string][int]($fields['Small blind (BB)'].Value*100),'--bb-chips',[string][int]($fields['Big blind (BB)'].Value*100),'--ante-chips',[string][int]($fields['Individual ante (BB)'].Value*100))
 if(& $isCash){ $a+=(CashArgs) }
 $text=(& $node @a | Out-String)
 try{$script:check=$text.Trim() | ConvertFrom-Json}catch{$script:check=$null}
 if(-not $script:check -or -not $script:check.ok){$why=if($script:check){$script:check.error}else{$text};[System.Windows.Forms.MessageBox]::Show('This setup cannot be played: '+$why);return}
 $form.DialogResult=[System.Windows.Forms.DialogResult]::OK;$form.Close()
})
$form.Controls.Add($start);$form.AcceptButton=$start
if($form.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK){$form.Dispose();exit 0}
$n=[int]$fields['Tables'].Value
$fmt=$formats[$fbox.SelectedIndex][0]
$stack=[int]($fields['Starting stack (BB)'].Value*100)
$sb=[int]($fields['Small blind (BB)'].Value*100)
$bb=[int]($fields['Big blind (BB)'].Value*100)
$ante=[int]($fields['Individual ante (BB)'].Value*100)
$extra=@(); if($auto.Checked){$extra+='--autoplay'}
if(& $isCash){ $extra+=(CashArgs) }
$form.Dispose()
$out=Join-Path $env:LOCALAPPDATA ('EightMax-Test-Workbench\Acceptance-0.36.1\manual-'+[DateTime]::Now.ToString('yyyyMMdd-HHmmss'))
& $node $tool --tables $n --format $fmt --stack-chips $stack --sb-chips $sb --bb-chips $bb --ante-chips $ante --oracle-dir $out --turn-delay 1500 @extra
exit $LASTEXITCODE
