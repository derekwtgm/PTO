# builds one PowerShell script per scenario from the workflow's own post-run block (mocks only for the Windows-only parts)
import yaml, re, json, sys, os
wf, outdir = sys.argv[1], sys.argv[2]
w = yaml.safe_load(open(wf))
run = [s for s in w['jobs']['launcher']['steps'] if s.get('id') == 'm64'][0]['run']
L = run.split('\n')
start = [i for i, l in enumerate(L) if l.startswith('$engines = @(); if (Test-Path $watch)')][0]
block = L[start:]
dosline = [i for i, l in enumerate(block) if l.startswith('$dos = @{}; try { Add-Type')][0]
block[dosline] = "$dos = @{ '\\Device\\HarddiskVolume5' = 'D:'; '\\Device\\HarddiskVolume3' = 'C:' }"
pre = [l for l in L[:start] if l.startswith('$legacy = ') or l.startswith('$solver = ')]
assert len(pre) == 2
pre = [re.sub(r"\(Join-Path \$env:APP '([^']+)'\)", lambda m: "($env:APP + '\\" + m.group(1) + "')", l) for l in pre]
APP = r'D:\a\_temp\EightMax CI (M6.4 launcher) é\EightMax-Test-Workbench'
S535 = APP + r'\solvers\eightmax-5.35\mwcli.exe'; S51 = APP + r'\native\mwcli.exe'
DEV = lambda p: p.replace('D:', r'\Device\HarddiskVolume5', 1).replace('C:', r'\Device\HarddiskVolume3', 1)
H535 = '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841'; H51 = 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72'
TMPCOPY = r'C:\Users\RUNNER~1\AppData\Local\Temp\m64-ident-real-HTPAU1\mwcli.exe'
FOREIGN = r'C:\Users\runneradmin\AppData\Local\Temp\x\mwcli.exe'
files = {S535: H535, S51: H51}
def ev(pid, path): return {'pid': pid, 'name': path}
SC = [
 ('run4-N-like-with-temp-copy', 'N', [f"mwcli 100\t{S535}\t{H535}", "mwcli 200\t\t"], [ev(200, DEV(S535)), ev(300, DEV(S535)), ev(400, DEV(TMPCOPY)), ev(500, DEV(r'C:\Windows\System32\cmd.exe'))], True, 1),
 ('run4-N-like-without-temp-copy', 'N', [f"mwcli 100\t{S535}\t{H535}", "mwcli 200\t\t"], [ev(200, DEV(S535)), ev(300, DEV(S535))], True, 0),
 ('pid-reuse-foreign-under-a-watched-id', 'B', [f"mwcli 6296\t{S51}\t{H51}"], [ev(6296, DEV(S51)), ev(6296, DEV(FOREIGN))], True, 1),
 ('pathless-id-with-two-allowed-programs', 'N', ["mwcli 6296\t\t"], [ev(6296, DEV(S51)), ev(6296, DEV(S535))], True, 0),
 ('event-path-differs-only-in-case', 'N', [f"mwcli 100\t{S535}\t{H535}"], [ev(100, DEV(S535).replace('solvers', 'Solvers').replace('mwcli.exe', 'MWCLI.exe'))], True, 0),
 ('security-log-wrapped', 'N', [f"mwcli 100\t{S535}\t{H535}"], [ev(100, DEV(S535))], False, 1),
 ('gameplay-option-runs-5.35-seen-only-in-events', 'B', [], [ev(700, DEV(S535))], True, 1),
 ('unreadable-event-is-skipped', 'N', [f"mwcli 100\t{S535}\t{H535}"], [ev(100, DEV(S535)), {'bad': True}], True, 0),
 ('pathless-entry-without-event', 'N', ["mwcli 900\t\t"], [], True, 1),
 ('unknown-device-stays-unresolved', 'N', ["mwcli 901\t\t"], [ev(901, S535.replace('D:', r'\Device\HarddiskVolume9', 1))], True, 1),
]
def esc(s): return s.replace("'", "''")
for name, mode, watch, evs, covered, want in SC:
    b = [l.replace('${{ matrix.mode }}', mode).replace('[IO.Path]::GetFileNameWithoutExtension($np)', '(WinLeafNoExt $np)') for l in block]
    assert any('(WinLeafNoExt $np)' in l for l in b)
    ps = []
    ps.append("$ErrorActionPreference = 'Stop'")
    ps.append("$env:APP = '" + esc(APP) + "'")
    ps += pre
    ps.append("$hashes = @{ '" + esc(S535) + "' = '" + H535 + "'; '" + esc(S51) + "' = '" + H51 + "' }")
    ps.append("function HashOf([string]$q) { foreach ($k in $hashes.Keys) { if ($k -eq $q) { return $hashes[$k] } }; return '' }")
    ps.append("$progBefore = $true; $auditOk = $true; $tAudit = Get-Date; $before = @(); $p = [pscustomobject]@{ ExitCode = 0 }; $snap = @{}; $out = 'D:\\out'; $watch = 'WATCH'")
    ps.append("$script:watchLines = @(" + ', '.join("\"" + l.replace('\t', '`t').replace('$', '`$') + "\"" for l in watch) + ")")
    evo = []
    for e in evs:
        if e.get('bad'): x = "<Event><EventData><Data Name='NewProcessId'>zz</Data><Data Name='NewProcessName'>C:\\x\\mwcli.exe</Data></EventData></Event>"
        else: x = "<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><EventData><Data Name='SubjectUserSid'>S-1-5-18</Data><Data Name='NewProcessId'>0x%x</Data><Data Name='NewProcessName'>%s</Data></EventData></Event>" % (e['pid'], e['name'])
        evo.append("(New-Object psobject | Add-Member -PassThru ScriptMethod ToXml { '" + esc(x).replace('{', '{').replace('}', '}') + "' })")
    ps.append("$script:events = @(" + ', '.join(evo) + ")")
    ps.append("$script:oldest = " + ("(Get-Date).AddHours(-3)" if covered else "(Get-Date).AddMinutes(5)"))
    ps.append("function Get-WinEvent { [CmdletBinding()] param($FilterHashtable, $LogName, $MaxEvents, [switch]$Oldest) if ($Oldest) { return [pscustomobject]@{ TimeCreated = $script:oldest } }; return $script:events }")
    ps.append("function Test-Path { [CmdletBinding()] param([Parameter(Position=0)]$Path, $LiteralPath, $PathType) return $true }")
    ps.append("function Get-Content { [CmdletBinding()] param([Parameter(Position=0)]$Path) if ($Path -eq 'WATCH') { return $script:watchLines }; return @('(summary)') }")
    ps.append("function Get-ChildItem { [CmdletBinding()] param([Parameter(Position=0)]$Path, $LiteralPath, [switch]$Recurse, [switch]$File, [switch]$Directory) if ($Directory) { return [pscustomobject]@{ Name = 'Milestone0.37.0-M6.4-sim'; FullName = 'D:\\out\\Milestone0.37.0-M6.4-sim'; LastWriteTime = (Get-Date) } }; return @() }")
    ps.append("function WinLeafNoExt([string]$q) { $leaf = ($q -split '\\\\')[-1]; $i = $leaf.LastIndexOf('.'); if ($i -gt 0) { $leaf.Substring(0, $i) } else { $leaf } }")
    ps.append("function Join-Path { [CmdletBinding()] param([Parameter(Position=0)]$Path, [Parameter(Position=1)]$ChildPath) return ($Path + '\\' + $ChildPath) }")
    ps.append("$global:LASTEXITCODE = 0")
    ps += b
    open(os.path.join(outdir, name + '.ps1'), 'w', encoding='utf-8-sig').write('\n'.join(ps) + '\n')
json.dump([[n, w_] for n, *_, w_ in SC], open(os.path.join(outdir, 'expected.json'), 'w'))
print(len(SC), 'scenarios')
