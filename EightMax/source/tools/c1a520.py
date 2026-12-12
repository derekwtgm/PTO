#!/usr/bin/env python3
"""EightMax 5.20: plan rule C1(a), the independent check of the rake (cash-5.20-v1) on named postflop games.

For every game a protocol-5 spec is written: the protocol-4 nativeSpec of the page code (node, tools/loadlib.js and
the game's cfg) with "protocol": 5, "baseProtocol": 4 and "cash": {"model": "cash-5.20-v1", "rake": {...}} in the
place of "protocol" and the study id recomputed as the page computes it (a hash of the spec without device, gpuMiB and
state). mwcli trains it (the default trainer, one thread); tools/independent_br48.py (its own tree, seven-card
evaluator, settlement, rake and E_sigma[R]) evaluates the trained average strategy and compares it with
`mwcli --gain` (method exact). Reported per game: the largest relative difference |independent - engine| /
max(1, |engine|) over every seat's policy value, best-response value and gain, and br48's exit test
sum_p policyValue_p = pot0 - E_sigma[R] within 1e-9 max(1, pot0).

Games (plan C1(a); integration notes item 5): the heads-up river and turn games rg-hu-river and rg-hu-turn of
tools/games517.js (exact cards; 2,923 and 913 deals) with rake A = 5% capped at 1 bb and B = 10% with no cap, and
"three": rg-river3 of tools/games510.js (three seats, 4, 12 and 30 bb behind, 6 bb in the pot, exact cards), in which
the cap of rake A binds in the three-way all-in with a side pot (T = 6 + 12 + 16 = 34 bb, 5% = 1.7 bb > 1 bb).
Whole-range ot-river and ot-turn are not independently checked (the checker enumerates every deal).
When tools/games520.js exists in the JavaScript tree used, each raked spec must equal its output byte for byte.

usage: c1a520.py <mwcli> <work dir> [--check-only] [--js <source dir>] [--games g1,g2] [--updates N] [--seed S]
  --seed        privateSeed of the heads-up games (default 1; "three" always 1, as tools/games520.js three)
  --js          the source directory whose web/ and tools/ write the protocol-4 spec (default: this tree's source/;
                plain specs are the bytes of 5.19, plan B0(f)); e.g. the 5.19 tree's source/
  --check-only  the independent side alone, for an mwcli without the 5.20 rake (5.19, or 5.20 before integration):
                per game the plain twin (the same spec without cash, protocol 4) is trained and checked by br48 against
                method exact, and br48 evaluates the RAKED spec with the twin's strategy (the rake does not change the
                tree) without the engine: its own policy values, best responses, E_sigma[R] and the exit test; the twin's
                stored rows must be the ones it uses (storedRowsUsed above 0 and equal to the twin's own). Nothing of the
                native rake is compared in this mode, and its raked side is a consistency check of br48 with itself (its
                exit test fails only when its rake walk and its settlement disagree), not a check of the rake rule.
prints a JSON report (also written to <work dir>/c1a520.json); exit 0 when every game is within 1e-9 and passes the
exit test; 1 above 1e-9 or on any failure.
"""
import hashlib, json, os, pathlib, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
BR48 = HERE / 'independent_br48.py'
RAKES = {'A': {'rate': 0.05, 'cap': 1}, 'B': {'rate': 0.1}}
GAMES = [('rg-hu-river', 'A'), ('rg-hu-river', 'B'), ('rg-hu-turn', 'A'), ('rg-hu-turn', 'B'), ('three', 'A')]
TOL = 1e-9
# the protocol-4 spec of the page code, and the protocol-5 wrapper of a raked spec (DESIGN-5.20 section 3.1)
NODE = r'''
const [src, game, seed, rakeJson] = process.argv.slice(1);
const E = require(src + '/tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require(src + '/web/' + l);
const spec = game === 'three'
  ? E.MultiwayGame({ ...require(src + '/tools/games510.js').base, ...require(src + '/tools/games510.js').byKey['rg-river3'].options, abstraction: 'exact', privateSeed: +seed }).nativeSpec()
  : require(src + '/tools/games517.js').spec(game, 'exact', +seed);
const rake = JSON.parse(rakeJson); let out = spec;
if (rake) {
  const { studyId, ...plain } = spec; out = {};
  for (const k of Object.keys(plain)) if (k === 'protocol') { out.protocol = 5; out.baseProtocol = plain.protocol; out.cash = { model: 'cash-5.20-v1', rake }; } else out[k] = plain[k];
  const { device, gpuMiB, state, ...id } = out, text = JSON.stringify(id); let hi = 0x811c9dc5, lo = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) { hi = Math.imul(hi ^ text.charCodeAt(i), 16777619); lo = Math.imul(lo ^ text.charCodeAt(i), 1597334677); }
  out.studyId = [hi, lo].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
process.stdout.write(JSON.stringify(out));
'''

def run(args, timeout=None):
    t0 = time.time(); r = subprocess.run([str(a) for a in args], capture_output=True, text=True, timeout=timeout); return r, time.time() - t0

def write_spec(js, game, rake, seed, out):
    r, _ = run(['node', '-e', NODE, js, game, seed, json.dumps(rake)])
    if r.returncode: raise RuntimeError('spec of %s: %s' % (game, r.stderr.strip()[-400:]))
    out.write_text(r.stdout); return r.stdout

def games520_spec(js, game, rake, seed, out):
    """The raked spec of tools/games520.js (5.20 page code), or None when that tool is not in the tree."""
    tool = pathlib.Path(js) / 'tools' / 'games520.js'
    if not tool.exists(): return None
    arg = '%g:%g' % (rake['rate'], rake['cap']) if 'cap' in rake else '%g' % rake['rate']
    r, _ = run(['node', tool, 'three', arg, out] if game == 'three' else ['node', tool, 'spec', game, arg, 'exact', out, seed])
    if r.returncode: raise RuntimeError('games520.js: ' + r.stderr.strip()[-400:])
    return out.read_text()

def train(cli, spec, state, updates):
    state.unlink(missing_ok=True); r, sec = run([cli, spec, updates, 1, state, 1024])
    if r.returncode or not state.exists(): raise RuntimeError('training %s: %s' % (spec.name, (r.stderr.strip() or r.stdout.strip())[-400:]))
    return sec

def br48(args):
    r, sec = run([sys.executable, '-I', BR48] + list(args))
    try: rep = json.loads(r.stdout)
    except ValueError: raise RuntimeError('independent_br48.py exit %d: %s' % (r.returncode, r.stderr.strip()[-400:]))
    return rep, r.returncode, sec

def largest(rep):
    """The largest |independent - engine| / max(1, |engine|) over every seat's policy value, best response and gain."""
    worst = 0.0
    for s in rep['seats']:
        for a, b in (('independentPolicyValue', 'enginePolicyValue'), ('independentBestResponse', 'engineBestResponse'), ('independentGain', 'engineGain')):
            worst = max(worst, abs(s[a] - s[b]) / max(1.0, abs(s[b])))
    return worst

def side_ok(game, rep):
    """'three' is the game whose cap binds in a side pot: the policy must reach such a terminal (else the check of it is vacuous)."""
    return game != 'three' or rep['cash']['probabilityCapBindsWithASidePot'] > 0

def main():
    a = sys.argv[1:]
    if len(a) < 2: print(__doc__, file=sys.stderr); sys.exit(2)
    cli, work = os.path.abspath(a[0]), pathlib.Path(a[1]); opts = a[2:]
    check_only = '--check-only' in opts
    val = lambda k, d: opts[opts.index(k) + 1] if k in opts else d
    js = os.path.abspath(val('--js', str(HERE.parent))); updates = int(val('--updates', '100000')); seed = val('--seed', '1')
    chosen = val('--games', None); games = [g for g in GAMES if chosen is None or g[0] in chosen.split(',') or '%s:%s' % g in chosen.split(',')]
    work.mkdir(parents=True, exist_ok=True); rows = []; ok = bool(games); worst_all = 0.0; twins = {}
    for game, name in games:
        rake = RAKES[name]; tag = '%s-%s' % (game, name); row = {'game': game, 'rake': name, 'cash': {'model': 'cash-5.20-v1', 'rake': rake}}
        try:
            gseed = '1' if game == 'three' else seed   # games520.js three: privateSeed 1
            spec = work / (tag + '.json'); text = write_spec(js, game, rake, gseed, spec)
            row['spec'] = str(spec); row['specSha256'] = hashlib.sha256(text.encode()).hexdigest()
            other = games520_spec(js, game, rake, gseed, work / (tag + '.games520.json'))
            row['sameAsGames520'] = None if other is None else other == text
            if other is not None and other != text: raise RuntimeError('tools/games520.js writes a different spec for ' + tag)
            if check_only:
                twin = work / (game + '-plain.json'); tstate = work / (game + '-plain.state')
                if game not in twins:   # one plain twin a game, trained and checked once
                    write_spec(js, game, None, gseed, twin); sec = train(cli, twin, tstate, updates); rp, cp, sp = br48([cli, twin, tstate])
                    twins[game] = {'spec': str(twin), 'state': str(tstate), 'trainingSeconds': sec, 'updates': updates, 'exit': cp, 'agree': rp.get('agree'), 'conserved': rp['chipConservation']['conserved'], 'largestRelativeDifference': largest(rp), 'seconds': sp,
                                   'storedRowsUsed': rp.get('storedRowsUsed'), 'storedRows': rp.get('storedRows')}
                row['plainTwin'] = twins[game]; cp = twins[game]['exit']
                rr, cr, sr = br48(['-', spec, tstate]); c = rr['chipConservation']
                row['independent'] = {'exit': cr, 'deals': rr['deals'], 'expectedRake': c['expectedRake'], 'sumOfPolicyValues': c['sumOfPolicyValues'], 'pot0': c['pot0'], 'conserved': c['conserved'],
                                      'probabilityCapBinds': rr['cash']['probabilityCapBinds'], 'probabilityCapBindsWithASidePot': rr['cash']['probabilityCapBindsWithASidePot'],
                                      'seats': rr['seats'], 'seconds': sr, 'storedRowsUsed': rr.get('storedRowsUsed'), 'storedRows': rr.get('storedRows'),
                                      'note': 'raked spec evaluated with the plain twin\'s strategy, without the engine: a consistency check of independent_br48.py with itself (the native rake is not compared in --check-only)'}
                row['largestRelativeDifference'] = row['plainTwin']['largestRelativeDifference']
                used = row['independent']['storedRowsUsed']; row['independent']['usesTheTwinsRows'] = bool(used) and used == twins[game]['storedRowsUsed']   # else the uniform fallback would pass
                row['ok'] = cp == 0 and row['plainTwin']['largestRelativeDifference'] <= TOL and cr == 0 and c['conserved'] and side_ok(game, rr) and row['independent']['usesTheTwinsRows']
            else:
                state = work / (tag + '.state'); row['trainingSeconds'] = train(cli, spec, state, updates); row['updates'] = updates
                rep, code, sec = br48([cli, spec, state]); c = rep['chipConservation']; d = largest(rep)
                row.update({'state': str(state), 'exit': code, 'deals': rep['deals'], 'agree': rep['agree'], 'largestRelativeDifference': d, 'expectedRake': c['expectedRake'],
                            'sumOfPolicyValues': c['sumOfPolicyValues'], 'pot0': c['pot0'], 'conserved': c['conserved'], 'probabilityCapBinds': rep['cash']['probabilityCapBinds'],
                            'probabilityCapBindsWithASidePot': rep['cash']['probabilityCapBindsWithASidePot'], 'independentSeconds': sec, 'seats': rep['seats']})
                row['ok'] = code == 0 and rep['agree'] and c['conserved'] and d <= TOL and side_ok(game, rep)
            worst_all = max(worst_all, row['largestRelativeDifference'])
        except (RuntimeError, KeyError, subprocess.TimeoutExpired) as e:
            row['ok'] = False; row['error'] = str(e)
            if 'Unsupported native protocol version' in str(e): row['error'] += ' (this mwcli has no 5.20 cash rules; --check-only runs the independent side alone)'
        ok = ok and row['ok']; rows.append(row); print('%-14s %s  %s  largest relative difference %s' % (game, name, 'ok' if row['ok'] else 'FAILED', row.get('largestRelativeDifference')), file=sys.stderr)
    out = {'tool': 'c1a520', 'plan': 'C1(a)', 'mode': 'check-only (independent side alone: br48 consistent with itself on the raked specs; the native rake is not compared)' if check_only else 'mwcli --gain method exact against tools/independent_br48.py',
           'mwcli': cli, 'js': js, 'updates': updates, 'seed': seed, 'tolerance': TOL, 'largestRelativeDifference': worst_all, 'games': rows, 'ok': ok}
    (work / 'c1a520.json').write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1)); sys.exit(0 if ok else 1)

if __name__ == '__main__': main()
