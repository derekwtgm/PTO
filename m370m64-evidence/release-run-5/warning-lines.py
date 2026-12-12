# args: OUT JOBLOG:LABEL ... ; writes, for every run of each job log, its name, its [WARN] and late-journal lines, its verdict
# (=> PASS / WARNING / FAIL) and the "Gameplay acceptance" line. Timestamps and terminal colour codes removed.
import re, sys
out = sys.argv[1]
ts = re.compile(r'^[0-9T:.-]+Z ?'); col = re.compile(r'\x1b\[[0-9;]*m')
name = re.compile(r'^\s*\|?\s*([a-z0-9]+(-[a-z0-9]+)+) \.\.\.( \(time limit [0-9]+ min\))?\s*$')
keep = re.compile(r'\[WARN\]|the late journal evidence|no incorrect action|=> (PASS|WARNING|FAIL)|Gameplay acceptance')
with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write('# Release run 5 (48947273685, commit aa5be198, release candidate 4 adb50299...): for every run of the jobs below, its name, its\n'
            '# [WARN] lines, the late journal check, the oracle check where printed, its verdict (=> PASS / WARNING / FAIL) and the Gameplay\n'
            '# acceptance line, from the job logs (gh api repos/derekwtgm/PTO/actions/jobs/<job id>/logs). Timestamps and colour codes removed;\n'
            '# long lines cut at 400 characters.\n')
    for a in sys.argv[2:]:
        path, label = a.split(':', 1)
        f.write(f'\n## {label}\n')
        for n, raw in enumerate(open(path, encoding='utf-8', errors='replace'), 1):
            l = col.sub('', ts.sub('', raw.rstrip('\n')))
            if l.lstrip().startswith(('"', '$', '#', 'if ', 'foreach')): continue
            if name.match(l) or keep.search(l): f.write(f'{n}: {l[:400]}\n')
print('written', out)
