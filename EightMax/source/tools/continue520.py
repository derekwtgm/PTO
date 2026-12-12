#!/usr/bin/env python3
"""EightMax 5.20: plan rules B0(g) and B0(i) (the mwcli part): training continues across versions to the same bytes.

B0(g): every ninth configuration of tools/identity57.py (its lists of games, fixtures and trainer configurations,
read from that file, in its order: games x configurations, then fixtures x fixture configurations; 25 of 225; the
spec, the number of updates and the memory as identity57 builds them, with the last of its thread counts). The 5.19
mwcli trains the spec straight through (the reference). 5.19 trains the first half of the updates and saves; 5.20
continues that state for the rest; the bytes must equal the reference. The other direction (5.20 trains the first
half, 5.19 continues) is run too and must equal the reference. A training that the memory budget stops (limitReached)
is not continued, as in identity57; such a configuration is recorded, not compared.
B0(i), protocols 1 and 3 (the JavaScript side, nativeSpec and exportNative of the old and new web directories, is
tools/js520_identity.js): plain specs written by the 5.20 page code (tools/loadlib.js) with a full betting
traversal: the heads-up river of tools/games48.js (protocol 1), its six-seat flop (protocol 1), the same flop with
compact hand groups (protocol 1, EMMWG) and a three-seat preflop study (protocol 3). 5.19 and 5.20 each train them
straight through (the same EMMW1/EMMWG/EMMW3 bytes required), and each continues the other's half-way state (the bytes
of 5.19 straight through required). The header of these states (the mw_info form) records measured times: the
"seconds" object and the keys ending in "Seconds" or "SecondsThisCall" (except the configured thresholdSeconds), which
differ between two runs of the same binary; and "scheduling" describes the last call only (plannedUpdates and
batchesScored are that call's) and "tableMiB" is the table memory of the process that wrote the state (a table read
from a state is allocated tighter), so a continued state differs there from straight training in 5.19 itself. So:
straight through, the two states must be equal with the measured times removed (every other header value, in the
same key order, and every byte after the header). A continued state must have every byte after the header equal to
5.19 straight through, the header equal to it without the times, "scheduling" and "tableMiB", and the header equal
without the times to 5.19 continuing its own half-way state. Whole-file equality is reported too.

usage: continue520.py <5.19 mwcli> <5.20 mwcli> <work dir>
prints a JSON report (also written to <work dir>/continue520.json); exit 0 when every comparison is identical, 1 otherwise.
"""
import ast, hashlib, json, os, pathlib, re, shutil, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
# B0(i): [name, cfg (games48 options with its base settings, or a preflop cfg), updates, magic]
NODE = r'''
const [src, out] = process.argv.slice(1), fs = require('fs'), path = require('path');
const E = require(src + '/tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(src + '/web/' + l + '.js');
const g48 = require(src + '/tools/games48.js'), none = { bets: '', raises: '', maxBets: 1 };
const game = (key, over) => ({ ...g48.base, ...g48.byKey[key][2], privateSeed: 1, traversal: 'full', ...over });
const pf3 = { preflop: { mode: 'linked', opens: '2.5,a', raises: 'a', maxBets: 2, limps: true }, board: '', dealt: 3, common: 0, stacks: [10, 10, 10], ranges: ['random', 'random', 'random'],
  privateMode: 'sampled', abstraction: 'exact', traversal: 'full', evaluationDeals: 128, anteType: 'none', streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none }, privateSeed: 1 };
const list = [['games48 hu-river, full traversal', game('hu-river', {}), 4000], ['games48 flop6, full traversal', game('flop6', {}), 600],
  ['games48 flop6, compact groups, full traversal', game('flop6', { abstraction: 'compact' }), 600], ['preflop three seats, limps, flop all-in, full traversal', pf3, 4000]];
const rows = [];
list.forEach(([name, cfg, updates], i) => { const s = E.MultiwayGame(cfg).nativeSpec(), f = path.join(out, 'p13-' + i + '.json'); fs.writeFileSync(f, JSON.stringify(s)); rows.push({ name, spec: f, updates, protocol: s.protocol, groupKeys: !!s.groupKeys }); });
process.stdout.write(JSON.stringify(rows));
'''

def identity57_lists():
    """games, fixtures, configs, fixtureConfigs and the default number of deals, from tools/identity57.py itself."""
    text = (HERE / 'identity57.py').read_text(); ns = {}; want = {'games', 'fixtures', 'deal', 'configs', 'fixtureConfigs'}
    body = [n for n in ast.parse(text).body if isinstance(n, ast.Assign) and len(n.targets) == 1 and isinstance(n.targets[0], ast.Name) and n.targets[0].id in want]
    exec(compile(ast.Module(body=body, type_ignores=[]), 'identity57.py', 'exec'), ns)
    deals = int(re.search(r"'--deals', type=int, default=(\d+)", text).group(1))
    return ns['games'], ns['fixtures'], ns['configs'], ns['fixtureConfigs'], deals

def sha(p): p = pathlib.Path(p); return hashlib.sha256(p.read_bytes()).hexdigest() if p.exists() else None

def timed(k): return k == 'seconds' or ((k.endswith('Seconds') or k.endswith('SecondsThisCall')) and k != 'thresholdSeconds')
def without_times(v):
    return {k: without_times(x) for k, x in v.items() if not timed(k)} if isinstance(v, dict) else v
def p13_keys(path):
    """A base-1/3 state: SHA-256 of the magic, the header JSON without the measured times (key order kept) and the rest;
    of the header without the times and without the records of the last call ("scheduling", "tableMiB"); of the bytes after the header."""
    b = pathlib.Path(path).read_bytes(); n = int.from_bytes(b[8:12], 'little'); h = without_times(json.loads(b[12:12 + n])); rest = b[12 + n:]
    H = lambda x: hashlib.sha256(x).hexdigest()
    return {'withoutTimes': H(b[:8] + json.dumps(h).encode() + b'\0' + rest), 'headerWithoutCallRecord': H(json.dumps({k: v for k, v in h.items() if k not in ('scheduling', 'tableMiB')}).encode()), 'tables': H(rest)}

def main():
    if len(sys.argv) != 4: print(__doc__, file=sys.stderr); sys.exit(2)
    old, new = (str(pathlib.Path(x).resolve()) for x in sys.argv[1:3]); work = pathlib.Path(sys.argv[3]).resolve()
    (_ for _ in ()).throw(SystemExit('the work directory must be new or empty (it is a scratch directory this tool fills): ' + str(work))) if work.exists() and any(work.iterdir()) else None; d = work / 'work'; d.mkdir(parents=True); t0 = time.time()
    log = lambda m: print(m, file=sys.stderr, flush=True)
    def train(cli, spec, updates, threads, out, mem, prior=None):
        pathlib.Path(out).unlink(missing_ok=True)
        r = subprocess.run([cli, str(spec), str(updates), str(threads), str(out), str(mem)] + ([str(prior)] if prior else []), capture_output=True, text=True, timeout=3600)
        if r.returncode: return {'error': (r.stderr or r.stdout).strip()[-300:]}
        o = json.loads(r.stdout); o['sha256'] = sha(out); o['magic'] = pathlib.Path(out).read_bytes()[:5].decode('latin1')
        if o['magic'] != 'EMMW4': o.update(p13_keys(out))   # a base-1/3 state (EMMW1, EMMW3, EMMWG)
        return o
    def continued(spec, updates, threads, mem, ref):
        """ref: 5.19 straight through; both directions of the half-way continuation"""
        first = updates // 2; out = {'firstHalf': first, 'secondHalf': updates - first}; ok = True; p13 = 'tables' in ref
        legs = (('5.19 then 5.19', old, old),) if p13 else ()   # base 1/3: the header a continued state has in 5.19 itself
        for name, a, b in legs + (('5.19 then 5.20', old, new), ('5.20 then 5.19', new, old)):
            h = train(a, spec, first, threads, d / 'half.state', mem); c = train(b, spec, updates - first, threads, d / 'two.state', mem, d / 'half.state') if 'error' not in h else h
            stopped = bool(h.get('limitReached') or c.get('limitReached'))
            if name == '5.19 then 5.19': self519 = c; out[name] = {'sha256': c.get('sha256'), 'error': c.get('error'), 'withoutTimes': c.get('withoutTimes')}; continue
            if not p13: same = None if stopped else ('error' not in c and c['sha256'] == ref['sha256'])
            else: same = None if stopped else ('error' not in c and 'error' not in self519 and c['tables'] == ref['tables'] and c['headerWithoutCallRecord'] == ref['headerWithoutCallRecord'] and c['withoutTimes'] == self519['withoutTimes'])
            out[name] = {'sha256': c.get('sha256'), 'error': c.get('error'), 'stoppedByTheMemoryBudget': stopped, 'identical': same}
            if p13 and 'error' not in c: out[name].update(tablesAsStraight=c['tables'] == ref['tables'], headerAsStraightWithoutCallRecord=c['headerWithoutCallRecord'] == ref['headerWithoutCallRecord'],
                                                       headerAs519Continuation=c['withoutTimes'] == self519.get('withoutTimes'), wholeFileIdentical=c['sha256'] == ref['sha256'])
            ok &= same is not False
        return out, ok
    games, fixtures, configs, fixture_configs, deals = identity57_lists()
    cases = [('game', g, c, o, t, m, max(2, deals // o.get('batchDeals', 1))) for g in games for c, (o, t, m) in configs.items()]
    cases += [('fixture', f, c, o, t, m, max(2, n // o.get('batchDeals', 1))) for f in fixtures for c, (o, t, m, n) in fixture_configs.items()]
    rows = []; ok = True; counts = {'configurations': 0, 'compared': 0, 'identical': 0, 'stopped': 0, 'notApplicable': 0}
    for i in range(0, len(cases), 9):   # every ninth configuration
        kind, name, cname, opts, threads, mem, updates = cases[i]; spec = d / 'spec.json'; counts['configurations'] += 1
        row = {'index': i, 'kind': kind, 'game': name, 'config': cname, 'options': opts, 'threads': threads[-1], 'memoryMiB': mem, 'updates': updates}
        if kind == 'game':
            mk = subprocess.run(['node', str(HERE / 'games48.js'), 'spec', name, str(spec), '977', json.dumps({**opts, 'device': 'cpu'})], capture_output=True, text=True)
            if mk.returncode: row.update(verdict='not applicable (the spec builder refused this combination)', specError=mk.stderr[-300:]); counts['notApplicable'] += 1; rows.append(row); log('%s %s not applicable' % (name, cname)); continue
        else:
            base = json.loads((HERE.parent / 'studies' / (name + '.emfix.json')).read_text())['variants'][0]['nativeSpec']; spec.write_text(json.dumps({**base, **opts}))
        ref = train(old, spec, updates, threads[-1], d / 'ref.state', mem); row['reference'] = {k: ref.get(k) for k in ('sha256', 'error', 'limitReached', 'trainingDeals', 'iterations')}
        if 'error' in ref: row['verdict'] = 'DIFFERENT: 5.19 failed to train'; ok = False; rows.append(row); log('%s %s 5.19 FAILED' % (name, cname)); continue
        if ref.get('limitReached'): row['verdict'] = 'stopped by the memory budget (not continued, as in identity57)'; counts['stopped'] += 1; rows.append(row); log('%s %s stopped' % (name, cname)); continue
        c, good = continued(spec, updates, threads[-1], mem, ref); row.update(c)
        if any(c[k]['stoppedByTheMemoryBudget'] for k in ('5.19 then 5.20', '5.20 then 5.19')): counts['stopped'] += 1
        counts['compared'] += 1; counts['identical'] += good; ok &= good
        row['verdict'] = 'identical' if good else 'DIFFERENT'; rows.append(row); log('%s %s %s' % (name, cname, row['verdict']))
    # B0(i): protocols 1 and 3
    p13 = json.loads(subprocess.run(['node', '-e', NODE, str(HERE.parent), str(d)], capture_output=True, text=True, check=True).stdout); prow = []
    for p in p13:
        a = train(old, p['spec'], p['updates'], 1, d / 'ref.state', 512); b = train(new, p['spec'], p['updates'], 1, d / 'new.state', 512)
        row = {'name': p['name'], 'protocol': p['protocol'], 'groupKeys': p['groupKeys'], 'updates': p['updates'], 'magic': a.get('magic'),
               'sha256': {'5.19': a.get('sha256'), '5.20': b.get('sha256')}, 'withoutTimes': {'5.19': a.get('withoutTimes'), '5.20': b.get('withoutTimes')},
               'errors': [x.get('error') for x in (a, b) if 'error' in x]}
        good = not row['errors'] and a['withoutTimes'] == b['withoutTimes'] and a['magic'] == ('EMMWG' if p['groupKeys'] else 'EMMW%d' % p['protocol']) and not a.get('limitReached')
        row['wholeFileIdentical'] = not row['errors'] and a['sha256'] == b['sha256']
        row['straightThroughIdentical'] = good
        if not row['errors']: c, g2 = continued(p['spec'], p['updates'], 1, 512, a); row.update(c); good &= g2
        row['verdict'] = 'identical' if good else 'DIFFERENT'; ok &= good; prow.append(row); log('%s %s' % (p['name'], row['verdict']))
    out = {'tool': 'continue520', 'plan': 'B0(g), B0(i) (mwcli)', 'old': old, 'new': new, 'oldSha256': sha(old), 'newSha256': sha(new), 'identity57Deals': deals, 'casesInIdentity57': len(cases),
           'counts': {**counts, 'protocols13': len(prow), 'protocols13Identical': sum(r['verdict'] == 'identical' for r in prow)}, 'configurations': rows, 'protocols13': prow, 'seconds': round(time.time() - t0, 1), 'ok': ok}
    text = json.dumps(out, indent=1); (work / 'continue520.json').write_text(text); print(text); sys.exit(0 if ok else 1)

if __name__ == '__main__': main()
