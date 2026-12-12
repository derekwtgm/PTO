'use strict';
// EightMax 5.20 (cash-5.20-v1): the independent checkers (DESIGN-5.20 section 7, plan C1(a)).
//   - tools/independent_br48.py settles the hand-written postflop rows of tests/v520-tables.json with its own
//     settlement (T, R, f, the unmerged layers before rake: amounts, returned flags, eligible seats; the merged layers
//     after rake; every seat's net) and writes the cashKey texts of the tables;
//   - its own E_sigma[R] and exit test sum_p policyValue_p = pot0 - E_sigma[R] on a raked spec (independent side alone);
//   - the checkers without the cash rules refuse a spec with cash; br48 refuses a straddle, preflop and bad cash objects;
//   - without cash the 5.19 scripts and these write the same bytes: against the 5.19 scripts in EM_TEST_OLD519 (a 5.19
//     source directory) when it is set, otherwise against SHA-256s of the reports recorded with the 5.19 scripts;
//   - with an mwcli that has the 5.20 rake: br48 agrees with method exact (tools/c1a520.py) and brhu517 with exact-hu;
//     skipped only while EM_TEST_MWCLI refuses protocol 5 with 'Unsupported native protocol version' (a 5.19 mwcli);
//     any other failure of the probe fails the test.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const E = require('../tools/loadlib');
for (const l of ['lib_runouts', 'lib_wide', 'lib_river']) require('../web/' + l);
const G48 = require('../tools/games48'), G517 = require('../tools/games517');
const build = require('./native_build');
const tool = () => process.env.EM_TEST_MWCLI || build.cli().cli;
const noCli = !tool() && (build.cli().why || 'no native CLI');
const py = (() => { for (const c of ['python3', 'python']) { try { cp.execFileSync(c, ['--version'], { stdio: 'ignore' }); return c; } catch {} } return null; })();
const noPy = !py && 'python unavailable';
const tools = path.join(__dirname, '..', 'tools'), tablesFile = path.join(__dirname, 'v520-tables.json');
const TABLES = JSON.parse(fs.readFileSync(tablesFile, 'utf8'));
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em520py-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const write = (dir, name, o) => { const f = path.join(dir, name); fs.writeFileSync(f, typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)); return f; };
const run = (script, args, opts = {}) => cp.spawnSync(py, ['-I', path.join(opts.dir || tools, script), ...args.map(String)], { encoding: 'utf8', timeout: opts.timeout || 1200000, maxBuffer: 1 << 28 });
const cli = args => cp.spawnSync(tool(), args.map(String), { encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 28 });
// the protocol-5 wrapper of DESIGN-5.20 section 3.1 around a protocol-4 spec of the page code (as tools/c1a520.py)
function cashSpec(spec, cash) {
  const { studyId, ...plain } = spec, out = {};
  for (const k of Object.keys(plain)) if (k === 'protocol') { out.protocol = 5; out.baseProtocol = plain.protocol; out.cash = { model: 'cash-5.20-v1', ...cash }; } else out[k] = plain[k];
  const { device, gpuMiB, state, ...id } = out, text = JSON.stringify(id); let hi = 0x811c9dc5, lo = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) { hi = Math.imul(hi ^ text.charCodeAt(i), 16777619); lo = Math.imul(lo ^ text.charCodeAt(i), 1597334677); }
  out.studyId = [hi, lo].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  return out;
}
// an EMMW4 file with no stored row: every row plays uniformly (the engine's fallback), for the independent side alone
function emptyState(dir, name, magic = 'EMMW4') {
  const h = Buffer.from('{}'), b = Buffer.alloc(12 + h.length + 8);
  b.write(magic, 0, 'latin1'); b.writeUInt32LE(h.length, 8); h.copy(b, 12); return write(dir, name, b);
}
// the raked probe: { skip } only when the mwcli refuses protocol 5 as 5.10-5.19 do; { failed } for any other failure
const probeProtocol5 = (() => {
  let cached;
  return () => {
    if (cached !== undefined) return cached;
    if (noCli) return cached = { skip: noCli };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em520py-probe-'));
    try {
      const f = write(dir, 's.json', cashSpec(G48.spec('hu-river', 5), { rake: { rate: 0.05, cap: 1 } })), st = path.join(dir, 'p.state'), r = cli([f, 10, 1, st, 64]);
      const last = (r.stderr || '').trim().split('\n').pop() || (r.error ? String(r.error) : 'exit ' + r.status + (r.signal ? ' signal ' + r.signal : ''));
      if (r.status === 0 && fs.existsSync(st)) cached = {};
      else if (r.status !== 0 && /Unsupported native protocol version/.test(r.stderr || '')) cached = { skip: 'EM_TEST_MWCLI refuses protocol 5 (' + last + '): an mwcli without the 5.20 rake (5.10-5.19)' };
      else cached = { failed: 'EM_TEST_MWCLI failed to train a raked protocol-5 spec (' + last + (r.status === 0 ? '; no state written' : '') + ')' };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    return cached;
  };
})();

test('5.20 br48: its own settlement reproduces T, R, f, the unmerged layers before rake (amounts, returned flags, eligible seats), the merged layers after rake and every net of the postflop rows of tests/v520-tables.json; the cashKey texts', { skip: noPy }, () => {
  const r = run('independent_br48.py', ['--tables', tablesFile]); assert.equal(r.status, 0, r.stdout.slice(0, 3000) + r.stderr);
  const rep = JSON.parse(r.stdout), postflop = TABLES.rake.filter(c => !c.preflopStart);
  assert.ok(postflop.length >= 12); assert.equal(rep.rakeRowsChecked, postflop.length); assert.equal(rep.rakeRowsNotChecked, TABLES.rake.length - postflop.length);
  for (const c of postflop) {
    const row = rep.rows.find(x => x.name === c.name); assert.ok(row && row.checked && row.ok, c.name + ': ' + JSON.stringify(row));
    assert.ok(Math.abs(row.T - c.T) <= 1e-12 * c.T && Math.abs(row.R - c.R) <= 1e-12 * Math.max(1, c.R), c.name);
    row.net.forEach((x, i) => assert.ok(Math.abs(x - c.net[i]) <= 1e-12 * Math.max(1, Math.abs(c.net[i])), c.name + ' seat ' + i + ': ' + x + ' vs ' + c.net[i]));
    if (c.before) assert.deepEqual(row.layersBeforeRake.map(l => [l.returned, l.eligible]), c.before.map(b => [!!b.returned, b.eligible]), c.name + ': the returned excess and the eligible seats');
    if (c.before) assert.equal(row.checks.layersBeforeRake, true, c.name);
    assert.equal(row.checks.layersAfterRake, true, c.name); assert.deepEqual(row.layersAfterRake.map(l => l.eligible), c.layers.map(l => l.eligible), c.name + ': the merged layers');
  }
  for (const c of TABLES.rake.filter(c => c.preflopStart)) assert.equal(rep.rows.find(x => x.name === c.name).checked, false, c.name + ' (preflop: not the checker\'s scope)');
  assert.deepEqual(rep.cashKeys.map(k => k.text), TABLES.cashKey.map(k => k.text));
  assert.ok(rep.cashKeys.every(k => /^[0-9a-f]{16}$/.test(k.cashKey)));
  // a broken row is detected (the test is not vacuous)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em520py-')); try {
    const bad = JSON.parse(JSON.stringify(TABLES)); bad.rake.find(c => c.name === 'cap-binds').R = 3.1;
    const b = run('independent_br48.py', ['--tables', write(dir, 'bad.json', bad)]); assert.equal(b.status, 1); assert.equal(JSON.parse(b.stdout).rows.find(x => x.name === 'cap-binds').ok, false);
    // a wrong eligible list before rake, and a wrong merged layer after rake
    const bad2 = JSON.parse(JSON.stringify(TABLES)); bad2.rake.find(c => c.name === 'three-way-side-pot-folded-contributor').before[2].eligible = [0, 2];
    bad2.rake.find(c => c.name === 'hu-uncalled-excess-showdown').layers = [{ amount: 53.7, eligible: [0, 1] }];
    const b2 = JSON.parse(run('independent_br48.py', ['--tables', write(dir, 'bad2.json', bad2)]).stdout).rows;
    assert.equal(b2.find(x => x.name === 'three-way-side-pot-folded-contributor').checks.layersBeforeRake, false);
    assert.equal(b2.find(x => x.name === 'hu-uncalled-excess-showdown').checks.layersAfterRake, false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('5.20 br48 alone on raked specs: its own E_sigma[R] and the exit test sum of policy values = pot0 - E_sigma[R] (a cap that binds at every terminal: E[R] = cap)', { skip: noPy, timeout: 600000 }, t => {
  const dir = tmp(t), plain = G48.spec('hu-river', 5), st = emptyState(dir, 'u.state');
  // every terminal of this river game has T >= pot0 = 10, so with rate 0.05 and cap 0.5 the rake is 0.5 at every terminal
  for (const [cash, expect] of [[{ rake: { rate: 0.05, cap: 0.5 } }, 0.5], [{ rake: { rate: 0.25, cap: 2 } }, 2], [{ rake: { rate: 0.05, cap: 1 } }, null], [{ rake: { rate: 0.1 } }, null]]) {
    const f = write(dir, 'r.json', cashSpec(plain, cash)), r = run('independent_br48.py', ['-', f, st]);
    assert.equal(r.status, 0, JSON.stringify(cash) + ': ' + r.stdout.slice(0, 2000) + r.stderr);
    const rep = JSON.parse(r.stdout), c = rep.chipConservation;
    assert.equal(rep.cash.model, 'cash-5.20-v1'); assert.equal(rep.cash.rate, cash.rake.rate); assert.equal(rep.cash.cap, cash.rake.cap ?? null);
    assert.equal(c.conserved, true); assert.ok(Math.abs(c.sumOfPolicyValues - (plain.rules.pot0 - c.expectedRake)) <= 1e-9 * plain.rules.pot0);
    if (expect !== null) assert.ok(Math.abs(c.expectedRake - expect) <= 1e-12, JSON.stringify(cash) + ': E[R] ' + c.expectedRake);
    else assert.ok(c.expectedRake >= cash.rake.rate * plain.rules.pot0 - 1e-12 && c.expectedRake <= (cash.rake.cap ?? cash.rake.rate * (plain.rules.pot0 + 40)) + 1e-12, 'E[R] ' + c.expectedRake);
    for (const s of rep.seats) assert.ok(s.independentBestResponse >= s.independentPolicyValue - 1e-12);
  }
  // the same game without rake: the policy values sum to pot0 (the 5.19 identity), with the same uniform policy
  const r0 = run('independent_br48.py', ['-', write(dir, 'p.json', plain), st]); assert.equal(r0.status, 0, r0.stderr);
  assert.ok(Math.abs(JSON.parse(r0.stdout).chipConservation.sumOfPolicyValues - plain.rules.pot0) <= 1e-9 * plain.rules.pot0);
});

test('5.20 refusals: the checkers without the cash rules refuse a spec with cash; br48 refuses a straddle, preflop and invalid cash objects', { skip: noPy, timeout: 300000 }, t => {
  const dir = tmp(t), plain = G48.spec('hu-river', 5), raked = write(dir, 'raked.json', cashSpec(plain, { rake: { rate: 0.05, cap: 1 } }));
  const st = emptyState(dir, 'p.state'), dump = write(dir, 'dump.json', { rows: [] });
  const refused = (r, re, what) => { assert.notEqual(r.status, 0, what + ': ' + r.stdout.slice(0, 500)); assert.match(r.stderr, re, what); assert.equal(r.stdout, '', what + ' writes no report'); };
  const notImplemented = name => new RegExp(name.replace('.', '\\.') + ': the spec has cash rules of 5\\.20 \\(cash-5\\.20-v1: rake or straddle, protocol 5\\); this checker does not implement them and refuses it');
  refused(run('independent_br47.py', ['mwcli-not-run', raked, st]), notImplemented('independent_br47.py'), 'br47');
  refused(run('independent_cfr56.py', [raked, dump]), notImplemented('independent_cfr56.py'), 'cfr56');
  refused(run('independent_rbes510.py', [raked, dump]), notImplemented('independent_rbes510.py'), 'rbes510');
  refused(run('independent_response58.py', ['mwcli-not-run', raked, st, path.join(dir, 'work58')]), notImplemented('independent_response58.py'), 'response58');
  assert.equal(fs.existsSync(path.join(dir, 'work58')), false, 'response58 refuses before it creates its work directory');
  // a tool that imports br48's Game without implementing the cash rules
  const imp = cp.spawnSync(py, ['-I', '-c', 'import sys, json; sys.path.insert(0, sys.argv[1]); import independent_br48 as b; b.Game(json.load(open(sys.argv[2])))', tools, raked], { encoding: 'utf8' });
  refused(imp, /independent checker built on independent_br48\.py: the spec has cash rules/, 'Game() without cash=True');
  // br48 itself
  const br = (spec, state = st, cliArg = '-') => run('independent_br48.py', [cliArg, write(dir, 'x.json', spec), state]);
  const pre = cashSpec(E.MultiwayGame({ ...G48.base, preflop: { mode: 'linked' }, dealt: 3, common: 0, board: '', stacks: [50, 50, 50], ranges: ['AsAh', 'KsKh', 'QsQh'], privateSeed: 1 }).nativeSpec(), { straddle: { seat: 0, amount: 2 } });
  refused(br(pre), /independent_br48\.py: a straddle \(cash\.straddle\) is a preflop rule; this checker supports postflop studies only/, 'straddle');
  const preRaked = cashSpec(E.MultiwayGame({ ...G48.base, preflop: { mode: 'linked' }, dealt: 3, common: 0, board: '', stacks: [50, 50, 50], ranges: ['AsAh', 'KsKh', 'QsQh'], privateSeed: 1 }).nativeSpec(), { rake: { rate: 0.05 } });
  refused(br(preRaked), /only postflop chip-EV studies are supported/, 'preflop rake (as 5.19 refuses preflop)');
  refused(br({ ...plain, cash: { model: 'cash-5.20-v1', rake: { rate: 0.05 } } }), /independent_br48\.py: cash rules need protocol 5/, 'cash on protocol 4');
  refused(br({ ...plain, protocol: 5, baseProtocol: 4 }), /independent_br48\.py: a protocol-5 spec needs a cash object/, 'protocol 5 without cash');
  refused(br(cashSpec(plain, { rake: { rate: 0.3 } })), /cash\.rake needs a rate above 0 and at most 0\.25/, 'rate above 0.25');
  refused(br(cashSpec(plain, { rake: { rate: 0.05, cap: 0 } })), /cash\.rake\.cap must be a number of bb above 0/, 'cap 0');
  refused(br(cashSpec(plain, { rake: { rate: 0.05, cap: null } })), /cash\.rake\.cap must be a number of bb above 0/, 'cap null');
  refused(br({ ...cashSpec(plain, { rake: { rate: 0.05 } }), cash: { model: 'cash-5.19', rake: { rate: 0.05 } } }), /needs a cash object \{"model": "cash-5\.20-v1"/, 'unknown model');
  // states: a raked spec needs an EMMC4 state of its cash rules (the plain twin's EMMW4 only for the independent side alone); a plain spec refuses EMMC4
  refused(br(cashSpec(plain, { rake: { rate: 0.05 } }), st, 'mwcli-not-run'), /the spec has cash rules and the state is not an EMMC4 state/, 'raked spec, EMMW4 state, with the engine');
  refused(br(plain, emptyState(dir, 'c.state', 'EMMC4'), 'mwcli-not-run'), /the state has cash rules \(EMMC4\) and the spec has none/, 'plain spec, EMMC4 state');
  refused(br(cashSpec(plain, { rake: { rate: 0.1 } }), emptyState(dir, 'c2.state', 'EMMC4'), 'mwcli-not-run'), /the state header names payoffModel None and payoffKey None; the spec needs cash-5\.20-v1 and 4fcc045bcaeb279b/, 'EMMC4 without the payoff fields');
});

// SHA-256 of what the 5.19 scripts write without cash rules (recorded with the 5.19 scripts, the 5.19 mwcli and the 5.19
// JavaScript; the same with the 5.20 ones): the states the test trains, each report (paths relative to the work
// directory; response58's "engineBuild" written as "-"), and the inputs of the dump checkers.
const UNRAKED519 = {
  'hu-turn': { state: '6f16ba94bf73cef5f3015dfa61417d259ee29cdd04810de02ceae7f2d62cceb5', 'independent_br48.py': '25aa2af6faba391745a18e62d552920518f6cc91e795ce386e5e76bde3a91de9', 'independent_brhu517.py': 'c9f3dde4db776a9532bace5547c9a5918bc80e1d9aee72e9e6d251bf414c6a08' },
  'river3-chip': { state: '2916871e84c33f444169a505fa5e51a25f967f045420ba0084ff2bf927b0f1f8', 'independent_br48.py': '60d27fd25f9776e953c12c15b43fc9e199de9ca23f14b73a1bdb77a207eab09e' },
  'hu-river': { state: '46a505e0bfd38d6fd487ff9482b5af5733a69ad74569f08f7bbb0ae456ed368c', 'independent_br47.py': '63c4cfb5f8c4a1978dd6450f3ff1e85763ceb456621c592a77744edfe4b7f04d', 'independent_response58.py': '18a1d61e38101aafed10e6340b2c9dbeaab58a724496a73cd01680c590709943' },
  cfr56: { dumps: ['hu-river.dump.none.json', 'hu-river.dump.river-cross.json', 'hu-river.dump.river-shared.json', 'hu-river.dump.river.json'], 'independent_cfr56.py': '0ddbea6bbd492570d9389440217d84c25496ec72b98ebe27a38e222719443f94' },
  rbes510: { spec: '91803cb76e975da6ecbde8c20910d03d2096f2ee526963ad4cb1981fe0395c55', 'independent_rbes510.py': 'a7d3626c2d4b1e88ea37bda07137ce3ba7e833d01dea75ec5bcc183b7d4ccd3a' },
};
const sha256 = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
const OLD519 = process.env.EM_TEST_OLD519 && path.join(process.env.EM_TEST_OLD519, 'tools');
const against = OLD519 ? 'against the 5.19 scripts in EM_TEST_OLD519' : 'against the SHA-256s recorded with the 5.19 scripts (set EM_TEST_OLD519 to a 5.19 source directory to run the 5.19 scripts)';
// one script run in the work directory (relative paths): the same bytes as the 5.19 script, or as the recorded SHA-256
function sameAs519(dir, script, args, recorded, what, clean) {
  const go = d => { if (clean) fs.rmSync(path.join(dir, clean), { recursive: true, force: true }); return cp.spawnSync(py, ['-I', path.join(d, script), ...args.map(String)], { cwd: dir, encoding: 'utf8', timeout: 1200000, maxBuffer: 1 << 28 }); };
  const b = go(tools); assert.equal(b.status, 0, what + ' ' + script + ': ' + b.stdout.slice(0, 1500) + b.stderr);
  if (OLD519) { const a = go(OLD519); assert.equal(b.status, a.status, what + ' ' + script); assert.equal(b.stdout, a.stdout, what + ' ' + script + ': the same report bytes'); assert.equal(b.stderr, a.stderr); }
  else {   // (Python's text-mode stdout writes CRLF on Windows; the recording has LF)
    const text = b.stdout.replace(/\r\n/g, '\n');
    assert.equal(b.stderr, '', what + ' ' + script); assert.equal(sha256(script === 'independent_response58.py' ? text.replace(/"engineBuild": "[0-9a-f]+"/, '"engineBuild": "-"') : text), recorded, what + ' ' + script + ': the report bytes of 5.19 (recorded SHA-256)');
  }
  return JSON.parse(b.stdout);
}

test('5.20 without cash rules the checkers write the bytes of 5.19 (independent_br48, brhu517, br47, response58 on states trained by EM_TEST_MWCLI), ' + against, { skip: noCli || noPy, timeout: 1800000 }, t => {
  const dir = tmp(t), mw = path.resolve(tool());
  for (const [key, updates, threads, mem] of [['hu-turn', 20000, 2, 512], ['river3-chip', 20000, 2, 512], ['hu-river', 3000, 1, 256]]) {
    write(dir, key + '.json', G48.spec(key, 5)); const tr = cp.spawnSync(mw, [key + '.json', updates, threads, key + '.state', mem], { cwd: dir, encoding: 'utf8', timeout: 900000 }); assert.equal(tr.status, 0, tr.stderr);
    // the recorded report SHA-256s presuppose the states of 5.19 (plan B0(a)); against the 5.19 scripts any state will do
    if (!OLD519) assert.equal(sha256(fs.readFileSync(path.join(dir, key + '.state'))), UNRAKED519[key].state, key + ': EM_TEST_MWCLI trains the state bytes of 5.19');
    for (const script of { 'hu-turn': ['independent_br48.py', 'independent_brhu517.py'], 'river3-chip': ['independent_br48.py'], 'hu-river': ['independent_br47.py'] }[key]) {
      const rep = sameAs519(dir, script, [mw, key + '.json', key + '.state'], UNRAKED519[key][script], key); assert.equal(rep.agree, true, key + ' ' + script);
    }
  }
  const r58 = sameAs519(dir, 'independent_response58.py', [mw, 'hu-river.json', 'hu-river.state', 'w58', 100000, 20480, 58], UNRAKED519['hu-river']['independent_response58.py'], 'hu-river', 'w58'); assert.equal(r58.ok, true);
});

const recorded56 = path.join(__dirname, '..', '..', 'validation', '5.6', 'unbiasedness'), recorded510 = path.join(__dirname, '..', '..', 'validation', '5.10', 'estimator', 'total', 'hu-river.exact.json.gz');
const noDumps = !(fs.existsSync(path.join(recorded56, 'hu-river.spec.json')) && fs.existsSync(recorded510)) && 'needs the dumps recorded with 5.6 and 5.10 (validation/5.6/unbiasedness, validation/5.10/estimator/total next to source/)';
test('5.20 without cash rules the dump checkers write the bytes of 5.19 (independent_cfr56 on the 5.6 hu-river dumps, independent_rbes510 on the 5.10 exact hu-river dump), ' + against, { skip: noPy || noDumps, timeout: 300000 }, t => {
  const dir = tmp(t);
  for (const f of ['hu-river.spec.json', ...UNRAKED519.cfr56.dumps]) fs.copyFileSync(path.join(recorded56, f), path.join(dir, f));
  assert.equal(sameAs519(dir, 'independent_cfr56.py', ['hu-river.spec.json', ...UNRAKED519.cfr56.dumps], UNRAKED519.cfr56['independent_cfr56.py'], 'cfr56').allPassed, true);
  const g = cp.spawnSync('node', [path.join(tools, 'games510.js'), 'spec', 'hu-river', path.join(dir, 'rb.json'), 510, '{"estimator":"rbes"}'], { encoding: 'utf8' }); assert.equal(g.status, 0, g.stderr);
  if (!OLD519) assert.equal(sha256(fs.readFileSync(path.join(dir, 'rb.json'))), UNRAKED519.rbes510.spec, 'tools/games510.js writes the spec of 5.19');
  fs.writeFileSync(path.join(dir, 'rb.exact.json'), require('node:zlib').gunzipSync(fs.readFileSync(recorded510)));
  assert.equal(sameAs519(dir, 'independent_rbes510.py', ['rb.json', 'rb.exact.json'], UNRAKED519.rbes510['independent_rbes510.py'], 'rbes510').allPassed, true);
});

test('5.20 tools/c1a520.py --check-only: the plain twins agree with method exact; on every raked C1(a) game br48 alone, with the twin\'s stored rows, passes its exit test (a consistency check of br48 with itself)', { skip: noCli || noPy, timeout: 3600000 }, t => {
  const dir = tmp(t), r = run('c1a520.py', [tool(), dir, '--check-only', '--updates', 20000], { timeout: 3500000 });
  const rep = JSON.parse(fs.readFileSync(path.join(dir, 'c1a520.json'), 'utf8'));
  assert.equal(r.status, 0, JSON.stringify(rep.games.map(g => [g.game, g.rake, g.ok, g.error, g.largestRelativeDifference])));
  assert.deepEqual(rep.games.map(g => g.game + ':' + g.rake), ['rg-hu-river:A', 'rg-hu-river:B', 'rg-hu-turn:A', 'rg-hu-turn:B', 'three:A']);
  for (const g of rep.games) {
    assert.ok(g.ok && g.plainTwin.agree && g.plainTwin.largestRelativeDifference <= 1e-9 && g.independent.conserved, g.game + ' ' + g.rake);
    assert.ok(g.independent.expectedRake > 0 && Math.abs(g.independent.sumOfPolicyValues - (g.independent.pot0 - g.independent.expectedRake)) <= 1e-9 * g.independent.pot0);
    assert.ok(g.independent.storedRowsUsed > 0 && g.independent.storedRowsUsed === g.plainTwin.storedRowsUsed && g.independent.usesTheTwinsRows, g.game + ' ' + g.rake + ': the twin\'s rows are used');
  }
  assert.deepEqual(rep.games.filter(g => g.game === 'rg-hu-river' || g.game === 'rg-hu-turn').map(g => g.independent.deals), [2923, 2923, 913, 913]);
});

test('5.20 C1(a): br48 with its own rake agrees with method exact within 1e-9 on rg-hu-river, rg-hu-turn (rake A and B) and three (tools/c1a520.py); brhu517 with exact-hu', { skip: noCli || noPy || probeProtocol5().skip, timeout: 3600000 }, t => {
  assert.equal(probeProtocol5().failed, undefined, 'the raked probe');
  const dir = tmp(t), r = run('c1a520.py', [tool(), dir, '--updates', 20000], { timeout: 3500000 });
  const rep = JSON.parse(fs.readFileSync(path.join(dir, 'c1a520.json'), 'utf8'));
  assert.equal(r.status, 0, JSON.stringify(rep.games.map(g => [g.game, g.rake, g.ok, g.error, g.largestRelativeDifference])));
  assert.ok(rep.largestRelativeDifference <= 1e-9); assert.equal(rep.games.length, 5);
  for (const g of rep.games) assert.ok(g.ok && g.agree && g.conserved && g.expectedRake > 0 && g.sameAsGames520 !== false, g.game + ' ' + g.rake);
  for (const g of rep.games.filter(g => g.game !== 'three')) {
    const h = run('independent_brhu517.py', [tool(), g.spec, g.state]); assert.equal(h.status, 0, g.game + ' ' + g.rake + ': ' + h.stdout.slice(0, 2000) + h.stderr);
    const x = JSON.parse(h.stdout); assert.equal(x.agree, true); assert.equal(x.chipConservation.conserved, true); assert.equal(x.cash.model, 'cash-5.20-v1');
  }
});
