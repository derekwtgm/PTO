import sys, json, subprocess, re
# args: REPO RUN_ID V63_MD OUT_MD OUT_JSON
# Reads sustained.json of every sustained result branch of the run (fetched as refs/remotes/origin/r<run>s/<name>) and writes a
# table against the 6.3 final run's 20-workload table of the 6.3 validation report (section 7.1).
repo, run, v63, out_md, out_json = sys.argv[1:6]
refs = subprocess.check_output(['git', '-C', repo, 'for-each-ref', '--format=%(refname:short)', f'refs/remotes/origin/r{run}s']).decode().split()
t63 = {}
inside = False
for line in open(v63, encoding='utf-8'):
    if line.startswith('| workload | 6.3 result |'): inside = True; continue
    if inside:
        if not line.startswith('|'): break
        c = [x.strip() for x in line.strip().strip('|').split('|')]
        if c[0].startswith('---'): continue
        t63[c[0]] = {'result': c[1], 'hands': c[2], 'actions': c[3], 'slope': c[4], 'p95': c[5]}
rows = []
for r in refs:
    name = r.split('/')[-1]
    d = json.loads(subprocess.check_output(['git', '-C', repo, 'show', r + ':sustained.json']))
    run_json = json.loads(subprocess.check_output(['git', '-C', repo, 'show', r + ':run.json']).decode('utf-8-sig'))
    s = d['scenarios'][0]; m = s['metrics']
    mem = next(c for c in s['checks'] if c['name'].startswith('bounded memory'))
    hn = (mem.get('detail') or {}).get('harnessNode') or {}
    warns = [c['name'] for c in s['checks'] if c.get('warning') and not c.get('pass')]; failed = [c['name'] for c in s['checks'] if not c.get('pass') and not c.get('warning')]
    rows.append({
        'workload': name, 'zip': 'm63' if name.startswith('b63-') else 'm64', 'overall': d['overall'], 'status': s['status'],
        'warnings': warns, 'failedChecks': failed, 'scenarioStatus': s['status'], 'unconfirmedReconciliation': m.get('unconfirmedReconciliation'), 'tables': m.get('tables'), 'seconds': m.get('seconds'), 'hands': m.get('completedHands'),
        'attempted': m.get('actionsAttempted'), 'confirmed': m.get('actionsConfirmed'), 'incorrect': m.get('incorrectActions'),
        'invalidWagers': m.get('invalidWagers'), 'uncertainOrUnconfirmed': m.get('uncertainOrUnconfirmed'),
        'harnessSlope': hn.get('slopeMBPerMin'), 'harnessJudged': hn.get('judged'), 'memoryFailing': (mem.get('detail') or {}).get('failing'),
        'confirmP95': ((m.get('measurements') or {}).get('confirmationMs') or {}).get('p95'),
        'cpu': (d.get('machine') or {}).get('cpu'), 'zipSha256': run_json.get('zipSha256'), 'sha': run_json.get('sha'),
    })
order = list(t63.keys())
def key(r):
    n = r['workload']
    return (1 if n.startswith('b63-') else 0, order.index(n) if n in order else 100, n)
rows.sort(key=key)
fmt = lambda v: f'{v:,}' if isinstance(v, int) else ('' if v is None else str(v))
with open(out_md, 'w', encoding='utf-8') as f:
    f.write('| workload | 6.4 result | hands | actions attempted / confirmed | harness slope (MB/min) | confirmation p95 (ms) | 6.3 result | 6.3 hands | 6.3 attempted / confirmed | 6.3 slope | 6.3 p95 |\n|---|---|---|---|---|---|---|---|---|---|---|\n')
    for r in rows:
        res = r['overall'] + (', warning' if r['warnings'] else '')
        o = t63.get(r['workload'], {})
        f.write(f"| {r['workload']} | {res} | {fmt(r['hands'])} | {fmt(r['attempted'])} / {fmt(r['confirmed'])} | {fmt(r['harnessSlope'])} | {fmt(r['confirmP95'])} | {o.get('result', '')} | {o.get('hands', '')} | {o.get('actions', '')} | {o.get('slope', '')} | {o.get('p95', '')} |\n")
    m64 = [r for r in rows if r['zip'] == 'm64' and r['workload'] in t63]
    f.write(f"\nTotals of the {len(m64)} workloads of the 6.3 matrix: {sum(r['attempted'] for r in m64):,} actions attempted, {sum(r['confirmed'] for r in m64):,} confirmed; incorrect actions {sum(r['incorrect'] or 0 for r in m64)}, invalid wagers {sum(r['invalidWagers'] or 0 for r in m64)}.\n")
json.dump(rows, open(out_json, 'w', encoding='utf-8'), indent=1)
print(open(out_md, encoding='utf-8').read())
