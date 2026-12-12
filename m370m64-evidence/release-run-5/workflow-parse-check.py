# Local check of the release workflow's PowerShell steps and of the Defender script, with PowerShell 7.5 on Linux (no Windows PowerShell 5.1 here).
# usage: python3 -I workflow-parse-check.py <workflow.yml> <defender-script-old> <defender-script-new> <pwsh> <workdir>
import subprocess, sys, yaml, os
wf, old, new, pwsh, wd = sys.argv[1:6]
parse = os.path.join(wd, 'parse.ps1')
open(parse, 'w').write('param($f)\n$t = $null; $e = $null\n$null = [System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$t, [ref]$e)\nif ($e.Count) { $e | ForEach-Object { "PARSE ERROR line $($_.Extent.StartLineNumber): $($_.Message)" } } else { "parse ok" }\n')
def run(f): return subprocess.run([pwsh, '-NoProfile', '-File', parse, f], capture_output=True, text=True).stdout.strip()
print(subprocess.run([pwsh, '-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'], capture_output=True, text=True).stdout.strip(), '(PowerShell used)')
w = yaml.safe_load(open(wf)); n = 0
for jn, j in w['jobs'].items():
    for i, st in enumerate(j.get('steps', [])):
        if st.get('shell') in ('powershell', 'pwsh') and 'run' in st:
            f = os.path.join(wd, f'step-{jn}-{i}.ps1'); open(f, 'w', encoding='utf-8-sig').write(st['run'].replace('${{', '__GH__').replace('}}', '__HG__')); n += 1
            print(f'workflow job {jn}, step {i} ({st.get("name", "")[:70]}): {run(f)}')
print('workflow PowerShell steps:', n)
print('Defender script before the rename (commit e96853b6, helper Clean):', run(old))
print('Defender script now (helper HideRunner):', run(new))
chk = os.path.join(wd, 'addtype.ps1')
open(chk, 'w').write("""Add-Type -Namespace M64W -Name Img -MemberDefinition '[DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr OpenProcess(uint access, bool inherit, int pid); [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr h, uint flags, System.Text.StringBuilder name, ref uint size); [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);' -ErrorAction Stop
'the watch declaration compiles: ' + (([M64W.Img].GetMethods() | Where-Object { $_.IsStatic -and $_.DeclaringType.Name -eq 'Img' } | ForEach-Object Name | Sort-Object) -join ', ')
""")
print(subprocess.run([pwsh, '-NoProfile', '-File', chk], capture_output=True, text=True).stdout.strip(), '(it can be called only on Windows)')
