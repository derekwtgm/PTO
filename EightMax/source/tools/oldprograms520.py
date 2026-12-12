#!/usr/bin/env python3
"""EightMax 5.20: plan rule B1, the programs of 5.10 to 5.19 refuse every object of a cash study (DESIGN-5.20 section 3.6).

The objects are written by 5.20 (the mwcli and host of <release root>/build/linux, the JavaScript of
<release root>/source):
  specs      every protocol-5 spec of tools/cases520.js (bases 1, 3 and 4, raked and straddled);
  states     raked-emmc4 (heads-up river of tools/games48.js, 5% capped at 1 bb), straddled-emmc4 (four seats from
             preflop, external sampling, the 2 bb straddle), raked-emmc3 (three seats from preflop, full traversal, 25%
             capped at 3 bb), grouped-emmcg (six-seat flop, compact grouped keys, full traversal, 5% capped at 2 bb) and
             translated-emmc4 (the raked river state translated by `mwcli --translate ... blend` into the same game with
             a 100% bet added); each with its plain twin: the same cfg without cash, built by the 5.20 page code (its
             own studyId), and that spec with its studyId removed;
  page       the 5.20 JSON training checkpoint and the EMCP36 archives of both codecs (tables1, native) of a raked
             and of a straddled study (the page code, 30 iterations);
  host       an EM8SOL3 save of a raked heads-up river solve (the 5.20 host, /api/save).
For each program 5.10 to 5.19 (<release root>/validation/5.1x/linux-bin/mwcli, copied to the work dir and made
executable), every run in an empty directory of its own:
  a protocol-5 spec trained (`mwcli spec 10 1 out.state 512`) must be refused with "Unsupported native protocol
  version"; the cash state with its own (protocol-5) spec, for training and evaluation, likewise;
  each cash state with each plain twin, for training (`mwcli plain.json 100 1 out.state 512 cash.state`) and for
  evaluation (`mwcli --gain plain.json cash.state rq.json 512`, method exact): exit 1 (not 2 or 3), no output file,
  nothing on stdout, the message recorded ("refusedByTheMagicTest" when the message is that of the magic test). A
  control runs with the state 5.20 trains for that plain spec (with or without its studyId): the same
  training request, and for evaluation `mwcli --node plain.json plain.state {"path":[]} 512` (the loader of --gain,
  without the exact best response, which takes minutes on the four-seat preflop study). When the control is
  answered, the refusal comes from the cash state ("refusedForTheState"); when it is refused as well (5.10-5.19 load
  only external-sampling studies for --gain and --node, and never train a translated state; 5.10-5.17 do not know
  translated states), the refusal is recorded as not attributable to the state.
The 5.19 page code (node, the 5.19 web directory loaded as its tools/loadlib.js does) must refuse the cash JSON
checkpoint (validateCheckpointMetadata, decodeCheckpoint + restoreCheckpoint, loadStudyFile) and both archives
(readArchive, loadStudyFile); it must restore their plain twins (control). The 5.19 Linux host must refuse the EM8SOL3
save (/api/load: "Not an EightMax solution file") and load the plain EM8SOL2 save of the same spot (control).

usage: oldprograms520.py <release root> <work dir> [--old519 <5.19 tree, default /home/user/old519>]
prints a JSON report (also written to <work dir>/oldprograms520.json); exit 0 only if every object is refused by
every program (and the 5.19 page and host); 1 otherwise.
"""
import hashlib, json, os, pathlib, shutil, subprocess, sys, time

VERSIONS = ['5.10', '5.11', '5.12', '5.13', '5.14', '5.15', '5.16', '5.17', '5.18', '5.19']
STATES = ['raked-emmc4', 'straddled-emmc4', 'raked-emmc3', 'grouped-emmcg', 'translated-emmc4']
MAGIC = {'raked-emmc4': 'EMMC4', 'straddled-emmc4': 'EMMC4', 'raked-emmc3': 'EMMC3', 'grouped-emmcg': 'EMMCG', 'translated-emmc4': 'EMMC4'}
# what 5.10-5.19 say when the magic test refuses a state (DESIGN-5.20 section 3.6 names the messages of the readers;
# the command line and the streaming loader say "Invalid native magic" for an EMMC4 file)
MAGIC_MESSAGES = ['Invalid native magic', 'Not an EMMW4 external-sampling state', 'Not an EMMW1 state']
ENGINE_MESSAGE = 'This checkpoint was written by an incompatible EightMax engine (multiway-cash-5.20-v1'

# the 5.20 page code: the cash specs of the states, their plain twins (own studyId, and without it), the JS checkpoints
NODE_WRITE = r'''
const [src, out] = process.argv.slice(1), fs = require('fs'), path = require('path');
const E = require(src + '/tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_archive']) require(src + '/web/' + l + '.js');
const g48 = require(src + '/tools/games48.js');
const none = { bets: '', raises: '', maxBets: 1 };
const game = key => ({ ...g48.base, ...g48.byKey[key][2], privateSeed: 1 });
const pf4 = { preflop: { mode: 'linked', opens: '5,a', raises: 'a', maxBets: 2, limps: true }, board: '', dealt: 4, common: 0, stacks: [40, 40, 40, 40], anteType: 'none',
  ranges: ['AA,KK,QQ,AKs,AKo,JTs,76s,A5s', 'KK,QQ,JJ,AQs,KQs,T9s,98s,A4s', 'AA,JJ,TT,AJs,KJs,QJs,87s,65s', 'QQ,TT,99,AKo,AQo,KQo,54s,A2s'],
  privateMode: 'sampled', abstraction: 'exact', traversal: 'external', evaluationDeals: 128, privateSeed: 1, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none } };
const pf3 = { preflop: { mode: 'linked', opens: '2.5,a', raises: 'a', maxBets: 2, limps: true }, board: '', dealt: 3, common: 0, stacks: [10, 10, 10], anteType: 'none',
  ranges: ['random', 'random', 'random'], privateMode: 'sampled', abstraction: 'exact', traversal: 'full', evaluationDeals: 128, privateSeed: 1, streets: { flop: { bets: 'a', raises: '', maxBets: 1 }, turn: none, river: none } };
const raked = { ...game('hu-river'), cash: { rake: { rate: 0.05, cap: 1 } } };
const C = {
  'raked-emmc4': raked,
  'straddled-emmc4': { ...pf4, cash: { straddle: { seat: 0, amount: 2 } } },
  'raked-emmc3': { ...pf3, cash: { rake: { rate: 0.25, cap: 3 } } },
  'grouped-emmcg': { ...game('flop6'), abstraction: 'compact', traversal: 'full', cash: { rake: { rate: 0.05, cap: 2 } } },
  'translated-emmc4': { ...raked, streets: { river: { ...raked.streets.river, bets: '50,100,a' } } },   // the target of the translation
  'translated-source': raked,
};
const objects = {};
for (const [k, cfg] of Object.entries(C)) {
  const { cash, ...plain } = cfg, s = E.MultiwayGame(cfg).nativeSpec(), p = E.MultiwayGame(plain).nativeSpec(), { studyId, ...noId } = p;
  fs.writeFileSync(path.join(out, k + '.cash.json'), JSON.stringify(s)); fs.writeFileSync(path.join(out, k + '.plain.json'), JSON.stringify(p)); fs.writeFileSync(path.join(out, k + '.plain-noid.json'), JSON.stringify(noId));
  objects[k] = { cash: s.cash, protocol: s.protocol, baseProtocol: s.baseProtocol, cashStudyId: s.studyId, plainStudyId: p.studyId, plainProtocol: p.protocol, groupKeys: !!s.groupKeys, traversal: cfg.traversal };
}
(async () => {
  const page = [];
  for (const [k, cfg] of [['raked', raked], ['straddled', C['straddled-emmc4']]]) for (const cash of [true, false]) {
    const { cash: c, ...plain } = cfg, use = cash ? cfg : plain, tag = k + (cash ? '' : '-plain-twin');
    const g = E.MultiwayGame(use); g.iterate(30);
    fs.writeFileSync(path.join(out, tag + '.emstudy'), await E.encodeCheckpoint(g.snapshot()));
    fs.writeFileSync(path.join(out, tag + '.tables.emcp'), Buffer.from(await (await E.archiveBlob(g.archiveState())).blob.arrayBuffer()));
    const n = E.MultiwayGame(use); n.iterate(30); n.importNative(n.exportNative());
    fs.writeFileSync(path.join(out, tag + '.native.emcp'), Buffer.from(await (await E.archiveBlob(n.archiveState())).blob.arrayBuffer()));
    page.push({ study: k, cash, engine: g.snapshot().engine, files: [tag + '.emstudy', tag + '.tables.emcp', tag + '.native.emcp'] });
  }
  process.stdout.write(JSON.stringify({ objects, page }));
})().catch(e => { console.error(e.stack || e); process.exit(1); });
'''

# the 5.19 page code: each file through the readers of lib_checkpoint and lib_archive
NODE_PAGE519 = r'''
const [old, ...files] = process.argv.slice(1), fs = require('fs');
require(old + '/tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_archive']) require(old + '/web/' + l + '.js');
const EM = globalThis.EM;
const attempt = async f => { try { const r = await f(); return { accepted: true, iterations: r && r.game ? r.game.iterations : null }; } catch (e) { return { accepted: false, message: String(e && e.message || e).slice(0, 300) }; } };
(async () => {
  const out = [];
  for (const file of files) {
    const bytes = fs.readFileSync(file), r = { file: require('path').basename(file), readers: {} };
    if (file.endsWith('.emstudy')) {
      const text = bytes.toString('utf8');
      r.readers.validateCheckpointMetadata = await attempt(async () => { EM.validateCheckpointMetadata(JSON.parse(text).payload); return null; });   // the payload of the file
      r.readers.decodeCheckpoint = await attempt(async () => { await EM.decodeCheckpoint(text); return null; });
      r.readers['decodeCheckpoint+restoreCheckpoint'] = await attempt(async () => EM.restoreCheckpoint(await EM.decodeCheckpoint(text)));
    } else r.readers.readArchive = await attempt(async () => EM.readArchive(new Blob([bytes]).stream()));
    r.readers.loadStudyFile = await attempt(async () => EM.loadStudyFile(new Blob([bytes])));
    out.push(r);
  }
  process.stdout.write(JSON.stringify(out));
})().catch(e => { console.error(e.stack || e); process.exit(1); });
'''

# the hosts: 5.20 solves and saves a raked and a plain river spot (EM8SOL3, EM8SOL2); 5.19 loads both
NODE_HOST = r'''
const [src, newHost, oldHost, home] = process.argv.slice(1), fs = require('fs');
const { withHost } = require(src + '/tests/checkpoint_host.js');
const R = '23456789TJQKA', S = 'cdhs', card = t => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
function handId(t) { let a = card(t.slice(0, 2)), b = card(t.slice(2, 4)); if (a > b) [a, b] = [b, a]; return a * (103 - a) / 2 + b - a - 1; }
const weights = hs => { const w = Array(1326).fill(0); for (const h of hs) w[handId(h)] = 1; return w; };
const spot = rake => ({ board: ['2c', '4d', '7h', '9s', 'Jc'].map(card), pot: 10, stack: 10, ranges: [weights(['QhQd']), weights(['AsAd', 'KsTh'])],
  sizes: { bet: [['', ''], ['', ''], ['', '100']], raise: [['', ''], ['', ''], ['', '']] }, compress: 0, iso: 0, gpu: 0, forceAllin: 0, maxBets: 1, ...(rake ? { rake } : {}) });
const call = async (api, route, body) => { const r = await api(route, body), t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, j, t: t.slice(0, 300) }; };
(async () => {
  const out = { saves: {} };
  process.env.EM_TEST_HOST = newHost;
  await withHost(home, { EIGHTMAX_THREADS: '1' }, async api => {
    for (const [name, rake] of [['raked', { rate: 0.05, cap: 1 }], ['plain', null]]) {
      let r = await call(api, 'build', spot(rake)); if (r.status !== 200) throw Error('build ' + name + ': ' + r.t);
      r = await call(api, 'solve', { maxIter: 60, target: 0, power: 0 }); if (r.status !== 200) throw Error('solve ' + name + ': ' + r.t);
      let st; do { await new Promise(res => setTimeout(res, 40)); st = (await call(api, 'status')).j; } while (!(st.done && !st.running));
      r = await call(api, 'save', { name }); if (r.status !== 200) throw Error('save ' + name + ': ' + r.t);
      const b = fs.readFileSync(r.j.file);
      out.saves[name] = { file: require('path').basename(r.j.file), magic: b.subarray(0, 7).toString('latin1'), bytes: b.length, sha256: require('crypto').createHash('sha256').update(b).digest('hex'), iterations: st.it };
    }
  });
  process.env.EM_TEST_HOST = oldHost;
  await withHost(home, {}, async api => {
    out.oldHost = {};
    for (const name of ['raked', 'plain']) { const r = await call(api, 'load', { name }); out.oldHost[name] = { status: r.status, message: r.status === 200 ? null : r.t }; }
  });
  process.stdout.write(JSON.stringify(out));
})().catch(e => { console.error(e.stack || e); process.exit(1); });
'''

def sha(p): return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
def last_line(t): return (t.strip().splitlines() or [''])[-1][-300:]

def main():
    a = sys.argv[1:]
    if len(a) < 2 or a[0].startswith('-'): print(__doc__, file=sys.stderr); sys.exit(2)
    root, work = pathlib.Path(a[0]).resolve(), pathlib.Path(a[1]).resolve(); opts = a[2:]
    old519 = pathlib.Path(opts[opts.index('--old519') + 1] if '--old519' in opts else '/home/user/old519').resolve()
    src, new, host = root / 'source', root / 'build/linux/mwcli', root / 'build/linux/eightmax'
    old_web, old_host = old519 / 'source', old519 / 'build/linux/eightmax'
    for p in (src / 'tools/cases520.js', new, host, old_web / 'tools/loadlib.js', old_host):
        if not p.exists(): raise SystemExit('oldprograms520.py: missing ' + str(p))
    (_ for _ in ()).throw(SystemExit('the work directory must be new or empty (it is a scratch directory this tool fills): ' + str(work))) if work.exists() and any(work.iterdir()) else None; t0 = time.time(); obj = work / 'objects'; (obj / 'cases').mkdir(parents=True)
    def run(args, cwd=None, timeout=600):
        return subprocess.run([str(x) for x in args], capture_output=True, text=True, cwd=cwd, timeout=timeout)
    def must(r, what):
        if r.returncode: raise SystemExit('oldprograms520.py: %s failed (exit %d): %s' % (what, r.returncode, (r.stderr or r.stdout)[-600:]))
        return r
    log = lambda m: print(m, file=sys.stderr, flush=True)
    # ---- the objects, written by 5.20
    must(run(['node', src / 'tools/cases520.js', obj / 'cases']), 'tools/cases520.js')
    specs = sorted(p for p in (obj / 'cases/specs').glob('*.json') if not p.name.endswith('.case.json'))
    w = json.loads(must(run(['node', '-e', NODE_WRITE, src, obj]), 'the 5.20 page code').stdout)
    rq = obj / 'rq.json'; rq.write_text(json.dumps({'method': 'exact', 'maxVisits': 2000000000})); nq = obj / 'node.json'; nq.write_text(json.dumps({'path': []}))
    def train(spec, out, updates, prior=None):
        r = must(run([new, spec, updates, 1, out, 512] + ([prior] if prior else [])), 'training ' + pathlib.Path(spec).name); return out
    for k in STATES[:4]:
        train(obj / (k + '.cash.json'), obj / (k + '.state'), 300)
        for sp in ('plain', 'plain-noid'): train(obj / ('%s.%s.json' % (k, sp)), obj / ('%s.%s.state' % (k, sp)), 300)   # the controls
    train(obj / 'translated-source.cash.json', obj / 'translated-source.state', 2000)
    tr = must(run([new, '--translate', obj / 'translated-source.cash.json', obj / 'translated-source.state', obj / 'translated-emmc4.cash.json', obj / 'translated-emmc4.state', 'blend']), 'mwcli --translate (cash)')
    for sp in ('plain', 'plain-noid'):
        train(obj / ('translated-source.%s.json' % sp), obj / ('translated-source.%s.state' % sp), 2000)
        must(run([new, '--translate', obj / ('translated-source.%s.json' % sp), obj / ('translated-source.%s.state' % sp), obj / ('translated-emmc4.%s.json' % sp), obj / ('translated-emmc4.%s.state' % sp), 'blend']), 'mwcli --translate (%s)' % sp)
    objects = {'newMwcli': str(new), 'newBuild': run([new, '--build-id']).stdout.strip(), 'specs': [p.name for p in specs], 'states': {}, 'page': w['page'], 'translation': json.loads(tr.stdout)}
    for k in STATES:
        st = obj / (k + '.state'); hdr = st.read_bytes()
        objects['states'][k] = {**w['objects'][k], 'magic': hdr[:5].decode('latin1'), 'sha256': sha(st), 'plainStateMagic': (obj / (k + '.plain.state')).read_bytes()[:5].decode('latin1')}
        if objects['states'][k]['magic'] != MAGIC[k]: raise SystemExit('oldprograms520.py: %s has magic %s, not %s' % (k, objects['states'][k]['magic'], MAGIC[k]))
    # ---- each earlier program
    bins = work / 'bin'; bins.mkdir(); rows = []; ok = True; counts = {'runs': 0, 'refused': 0, 'refusedForTheState': 0, 'refusedByTheMagicTest': 0, 'controlsAnswered': 0}
    n = [0]
    def attempt(cli, args, what):
        n[0] += 1; d = work / 'runs' / ('%04d' % n[0]); d.mkdir(parents=True)
        try: r = run([cli] + [x if x is not None else d / 'out.state' for x in args], cwd=d, timeout=300); code, out, err = r.returncode, r.stdout, r.stderr
        except subprocess.TimeoutExpired: code, out, err = None, '', 'timeout'
        left = sorted(p.name for p in d.iterdir()); shutil.rmtree(d)
        return {'request': what, 'exit': code, 'message': last_line(err), 'stdoutBytes': len(out.encode()), 'filesWritten': left}
    refused = lambda x: x['exit'] == 1 and x['stdoutBytes'] == 0 and not x['filesWritten']
    for v in VERSIONS:
        b = root / 'validation' / v / 'linux-bin' / 'mwcli'
        if not b.exists(): rows.append({'program': v, 'error': 'no binary at ' + str(b), 'ok': False}); ok = False; continue
        cli = pathlib.Path(shutil.copy(b, bins / ('mwcli-' + v))); os.chmod(cli, 0o755)
        row = {'program': v, 'binary': str(b), 'binarySha256': sha(cli), 'build': run([cli, '--build-id']).stdout.strip(), 'specs': [], 'states': []}
        for s in specs:   # protocol-5 specs
            x = attempt(cli, [s, 10, 1, None, 512], 'train ' + s.name); x['ok'] = refused(x) and 'Unsupported native protocol version' in x['message']; row['specs'].append(x)
        for k in STATES:
            st = obj / (k + '.state')
            for what, args in (('train (own protocol-5 spec)', [obj / (k + '.cash.json'), 10, 1, None, 512, st]), ('evaluate --gain (own protocol-5 spec)', ['--gain', obj / (k + '.cash.json'), st, rq, 512])):
                x = attempt(cli, args, what); x.update({'object': k, 'spec': 'cash', 'ok': refused(x) and 'Unsupported native protocol version' in x['message']}); row['states'].append(x)
            for sp in ('plain', 'plain-noid'):
                spec, plain_st = obj / ('%s.%s.json' % (k, sp)), obj / ('%s.%s.state' % (k, sp))   # the control: the state 5.20 trains for this spec
                for what, args, ctrl in (('train', [spec, 100, 1, None, 512, st], [spec, 100, 1, None, 512, plain_st]), ('evaluate --gain', ['--gain', spec, st, rq, 512], ['--node', spec, plain_st, nq, 512])):
                    x = attempt(cli, args, what); c = attempt(cli, ctrl, ('train' if what == 'train' else 'evaluate --node') + ' (control: the plain twin\'s state)')
                    x.update({'object': k, 'spec': 'plain twin, own studyId' if sp == 'plain' else 'plain twin, studyId removed', 'ok': refused(x),
                              'control': {'exit': c['exit'], 'message': c['message'] if c['exit'] else None, 'answered': c['exit'] == 0}, 'refusedForTheState': refused(x) and c['exit'] == 0,
                              'refusedByTheMagicTest': refused(x) and any(m in x['message'] for m in MAGIC_MESSAGES)})
                    counts['controlsAnswered'] += c['exit'] == 0; row['states'].append(x)
        allx = row['specs'] + row['states']; row['runs'] = len(allx); row['refused'] = sum(x['ok'] for x in allx); row['ok'] = row['refused'] == row['runs']
        row['refusedForTheState'] = sum(1 for x in row['states'] if x.get('refusedForTheState')); row['refusedByTheMagicTest'] = sum(1 for x in row['states'] if x.get('refusedByTheMagicTest'))
        counts['refusedByTheMagicTest'] += row['refusedByTheMagicTest']
        row['messages'] = sorted(set(x['message'] for x in allx)); ok &= row['ok']
        counts['runs'] += row['runs']; counts['refused'] += row['refused']; counts['refusedForTheState'] += row['refusedForTheState']; rows.append(row)
        log('%s  %d of %d refused (%d by the magic test of the state, %d with the control answered)%s' % (v, row['refused'], row['runs'], row['refusedByTheMagicTest'], row['refusedForTheState'], '' if row['ok'] else '  FAILED'))
    # ---- the 5.19 page code
    files = [obj / f for p in w['page'] for f in p['files']]
    page = json.loads(must(run(['node', '-e', NODE_PAGE519, old_web] + files), 'the 5.19 page code').stdout); page_ok = True
    for p in w['page']:
        for f in p['files']:
            r = next(x for x in page if x['file'] == f)
            if p['cash']: r['ok'] = all(not y['accepted'] and y['message'].startswith(ENGINE_MESSAGE) for y in r['readers'].values())
            else: r['ok'] = all(y['accepted'] for y in r['readers'].values()); r['control'] = True   # the plain twin: restored as before
            r['cash'] = p['cash']; page_ok &= r['ok']
    log('5.19 page code  %s' % ('ok' if page_ok else 'FAILED'))
    # ---- the hosts
    home = work / 'home'; home.mkdir()
    h = json.loads(must(run(['node', '-e', NODE_HOST, src, host, old_host, home], timeout=600), 'the hosts').stdout)
    host_ok = (h['saves']['raked']['magic'] == 'EM8SOL3' and h['saves']['plain']['magic'] == 'EM8SOL2' and h['oldHost']['raked']['status'] == 400
               and 'Not an EightMax solution file' in (h['oldHost']['raked']['message'] or '') and h['oldHost']['plain']['status'] == 200)
    h.update({'newHost': str(host), 'oldHostBinary': str(old_host), 'ok': host_ok}); log('5.19 host  %s' % ('ok' if host_ok else 'FAILED'))
    ok = ok and page_ok and host_ok
    out = {'tool': 'oldprograms520', 'plan': 'B1', 'design': 'DESIGN-5.20 section 3.6', 'releaseRoot': str(root), 'old519': str(old519), 'objects': objects, 'programs': rows,
           'counts': counts, 'page519': {'ok': page_ok, 'files': page}, 'host519': h, 'seconds': round(time.time() - t0, 1), 'ok': ok}
    text = json.dumps(out, indent=1); (work / 'oldprograms520.json').write_text(text); print(text); sys.exit(0 if ok else 1)

if __name__ == '__main__': main()
