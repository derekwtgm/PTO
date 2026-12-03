# Graphical setup for a new controlled tournament. No developer software is needed.
# 0.37.0 Milestone 2: the table format (six-max or eight-max tournament) is chosen here, with the starting stack, blinds and ante.
# The configuration is validated by the simulator (tools\test-table-035.cjs --check-setup) before the dialog closes.
param([ValidateRange(1,10)][int]$Tables=1,[ValidateSet('','tournament-6max','tournament-8max')][string]$Format='')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$node=Join-Path $root 'runtime\node\node.exe'
$tool=Join-Path $root 'tools\test-table-035.cjs'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form=New-Object System.Windows.Forms.Form
$form.Text='EightMax controlled tournament setup'
$form.AutoScaleMode=[System.Windows.Forms.AutoScaleMode]::Font
$form.ClientSize=New-Object System.Drawing.Size(480,440)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$formats=@(@('tournament-8max','Eight-max tournament (8 seats)',8),@('tournament-6max','Six-max tournament (6 seats)',6))
$flabel=New-Object System.Windows.Forms.Label
$flabel.Text='Table format';$flabel.Location=New-Object System.Drawing.Point(20,20);$flabel.Size=New-Object System.Drawing.Size(240,24)
$fbox=New-Object System.Windows.Forms.ComboBox
$fbox.DropDownStyle='DropDownList';$fbox.Location=New-Object System.Drawing.Point(280,20);$fbox.Width=180;$fbox.AccessibleName='Table format'
foreach($f in $formats){[void]$fbox.Items.Add($f[1])}
$fbox.SelectedIndex=0
if($Format -eq 'tournament-6max'){$fbox.SelectedIndex=1}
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
$note=New-Object System.Windows.Forms.Label
$note.Location=New-Object System.Drawing.Point(20,($y+34));$note.Size=New-Object System.Drawing.Size(440,60);$form.Controls.Add($note)
$setNote={ $n=$formats[$fbox.SelectedIndex][2]; $note.Text="$n players. Positions are shown at every seat (BTN, SB, BB...). Stacks persist; eliminated players sit out. Starting opens new tournaments. Stop automation before replacing tables." }
& $setNote
$fbox.Add_SelectedIndexChanged($setNote)
$script:check=$null
$start=New-Object System.Windows.Forms.Button
$start.Text='Start simulator';$start.Location=New-Object System.Drawing.Point(280,390);$start.Width=180
$start.Add_Click({
 if($fields['Small blind (BB)'].Value -gt $fields['Big blind (BB)'].Value){[System.Windows.Forms.MessageBox]::Show('Small blind must not exceed big blind.');return}
 $a=@($tool,'--check-setup','--format',$formats[$fbox.SelectedIndex][0],'--stack-chips',[string][int]($fields['Starting stack (BB)'].Value*100),'--sb-chips',[string][int]($fields['Small blind (BB)'].Value*100),'--bb-chips',[string][int]($fields['Big blind (BB)'].Value*100),'--ante-chips',[string][int]($fields['Individual ante (BB)'].Value*100))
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
$form.Dispose()
$out=Join-Path $env:LOCALAPPDATA ('EightMax-Test-Workbench\Acceptance-0.36.1\manual-'+[DateTime]::Now.ToString('yyyyMMdd-HHmmss'))
& $node $tool --tables $n --format $fmt --stack-chips $stack --sb-chips $sb --bb-chips $bb --ante-chips $ante --oracle-dir $out --turn-delay 1500 @extra
exit $LASTEXITCODE
