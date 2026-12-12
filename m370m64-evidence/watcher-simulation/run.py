# runs every scenario script that make.py wrote and compares the exit code with the expected one
# usage: python3 -I make.py <workflow.yml> <dir>  then  python3 -I run.py <dir> <pwsh>
import json, subprocess, sys
S, PWSH = sys.argv[1], sys.argv[2]
bad = 0
for name, want in json.load(open(S + '/expected.json')):
    r = subprocess.run([PWSH, '-NoProfile', '-File', f'{S}/{name}.ps1'], capture_output=True, text=True)
    ok = r.returncode == want; bad += not ok
    print(('PASS' if ok else 'FAIL'), name, 'exit', r.returncode, 'want', want)
    for l in (r.stdout + r.stderr).splitlines():
        if l.startswith(('process creation events', 'engine processes', 'Security log', 'FAIL', 'mwcli ', 'allowed programs')) or 'xception' in l or 'rror' in l: print('    ', l[:260])
print('scenarios', len(json.load(open(S + '/expected.json'))), 'failed', bad)
