import json, sys
# args: WINDOWS_COVERAGE_JSON LINUX_COVERAGE_JSON [label]
w = json.load(open(sys.argv[1], encoding='utf-8')); l = json.load(open(sys.argv[2], encoding='utf-8'))
wc = {c['id']: c for c in w['native']['cells']}; lc = {c['id']: c for c in l['native']['cells']}
print('matrix: fingerprint', w['summary']['fingerprint'] == l['summary']['fingerprint'], '; totals', w['summary']['totals'] == l['summary']['totals'], '; every cell status', all(a['status'] == b['status'] for a, b in zip(w['cells'], l['cells'])), '; cell ids in order', [c['id'] for c in w['cells']] == [c['id'] for c in l['cells']])
print('native cells: Windows', len(wc), 'Linux', len(lc), 'same ids', set(wc) == set(lc))
fields = {'status': lambda c: c['status'], 'attempts (deals, status, error)': lambda c: [(a['deals'], a['status'], a['error']) for a in c['attempts']],
          'errors': lambda c: c['errors'], 'actions (id, kind, size, frequency, EV, legal)': lambda c: [(a['id'], a['kind'], a['toChips'], a['frequency'], a['evBB'], a['legal']) for a in c['actions']],
          'spec SHA-256': lambda c: (c.get('hashes') or {}).get('specSha256'), 'state SHA-256': lambda c: (c.get('hashes') or {}).get('stateSha256'),
          'validator ok': lambda c: c['validatorOk'], 'illegal actions': lambda c: c['illegalActions'], 'quality': lambda c: c['quality'], 'warnings': lambda c: sorted(c['warnings']),
          'node output SHA-256': lambda c: (c.get('hashes') or {}).get('nodeOutputSha256')}
for name, f in fields.items():
    diff = [i for i in wc if f(wc[i]) != f(lc[i])]
    print(f'{name}: identical in {len(wc) - len(diff)} of {len(wc)}' + (f'; differ in {len(diff)}: ' + ', '.join(diff[:6]) + (' ...' if len(diff) > 6 else '') if diff else ''))
wd = [i for i in wc if f(wc[i]) != f(lc[i])]
print('Windows totals', json.dumps(w['native']['totals'])); print('Linux totals  ', json.dumps(l['native']['totals']))
print('Windows identity', json.dumps(w['native']['identity'])); print('Linux identity  ', json.dumps(l['native']['identity']))
print('Windows machine', json.dumps(w.get('machine'))[:300])
