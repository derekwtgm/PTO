// EightMax 5.28 (release-5.28/plan-5.28.json):
//   item 2   trainer-rule-5.28-v1: Automatic chooses rbes for a raked heads-up flop study with Exact cards (R2_auto), the
//            default trainer with a reason elsewhere (R2_default); an explicit setting overrides both ways and an explicit
//            rbes is accepted with a rake (R2_explicit); a study saved by 5.27 keeps its trainer (R2_kept); the native spec
//            of a page-made raked flop rbes study trains in mwcli and its state imports into the page.
//   EM_TEST_OLD527_SRC=<the source folder of release 5.27> enables the comparisons with 5.27.
//   EM_TEST_MWCLI=<a Linux mwcli of this build> enables the native training check.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..');
const EM = require('../tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const old527 = process.env.EM_TEST_OLD527_SRC, oldSkip = !(old527 && fs.existsSync(path.join(old527, 'web/lib_wide.js'))) && 'EM_TEST_OLD527_SRC (the 5.27 source folder) is not set';
const mwcli = process.env.EM_TEST_MWCLI, mwSkip = !(mwcli && fs.existsSync(mwcli)) && 'EM_TEST_MWCLI is not set';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em528-'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---------------- item 2 ----------------
const STREETS = { flop: { bets: '50', raises: '', maxBets: 1 }, turn: { bets: '50', raises: '', maxBets: 1 }, river: { bets: '50', raises: '', maxBets: 1 } };
const RAKED = { players: 2, engine: 'native', privateMode: 'sampled', abstraction: 'exact', traversal: 'external', board: 'Ks8d5h', common: 10, stacks: [20, 20],
  ranges: ['AA,KK,QQ,JJ,TT,AK,AQ', '99,88,77,AJ,KQ,QJ,JT'], cash: { rake: { rate: 0.05, cap: 1 } }, streets: STREETS };
const choose = (cfg) => EM.MultiwayGame(cfg).trainerChoice;
const CASES = [
  ['R2_auto', {}], ['3 players', { players: 3, common: 15, stacks: [20, 20, 20], ranges: ['AA,KK,QQ,JJ,TT,AK,AQ', '99,88,77,AJ,KQ,QJ,JT', '66,55,44,A5s,A4s,KJ,QT'] }],
  ['turn start', { board: 'Ks8d5h2c', streets: { turn: STREETS.turn, river: STREETS.river } }], ['Detailed groups', { abstraction: 'detailed' }], ['Compact groups', { abstraction: 'compact' }],
  ['9 hands', { ranges: ['AhAd,AhAc,AdAc,AsAh,AsAd,AsAc,KhKd,KhKc,KdKc', 'QhQd,QhQc,QdQc,QsQh,QsQd,QsQc,JhJd,JhJc,JdJc'] }],
  ['JavaScript engine', { engine: undefined }], ['full traversal', { traversal: 'full' }], ['DCFR', { weighting: 'dcfr' }]];

test('5.28 item 2 R2_auto: Automatic chooses rbes for a raked heads-up flop study with Exact cards, names the rule and the measurement; its spec names estimator rbes', () => {
  const g = EM.MultiwayGame({ ...RAKED, trainer: 'auto' }), c = g.trainerChoice;
  assert.equal(EM.TRAINER_RULE, 'trainer-rule-5.28-v1');
  assert.equal(c.trainer, 'rbes'); assert.equal(c.how, 'automatic'); assert.equal(c.rule, 'trainer-rule-5.28-v1');
  assert.match(c.reason, /raked heads-up flop study, Exact cards/); assert.match(c.reason, /5\.27 item 14/); assert.match(c.reason, /every equal time and every equal number of deals/);
  assert.match(EM.trainerText(c), /chosen automatically by trainer-rule-5\.28-v1/);
  const spec = g.nativeSpec(); assert.equal(spec.estimator, 'rbes'); assert.equal(spec.protocol, 5); assert.deepEqual(spec.cash.rake, { rate: 0.05, cap: 1 });
  // the saved configuration stores the resolved trainer and the rule
  assert.equal(g.resolvedConfig.trainer, 'rbes'); assert.equal(g.resolvedConfig.trainerChoice.rule, 'trainer-rule-5.28-v1');
});

test('5.28 item 2 R2_default: outside R2_auto a raked study gets the default trainer automatically, with the reason', () => {
  const why = { '3 players': /3 players: rbes was measured with rake on a heads-up flop with Exact cards only/, 'turn start': /starts on the turn: rbes was measured with rake/,
    'Detailed groups': /Detailed hand groups: rbes was measured with rake/, 'Compact groups': /Compact hand groups/, '9 hands': /largest range holds 9 hands/,
    'JavaScript engine': /trains in JavaScript/, 'full traversal': /external sampling/, DCFR: /DCFR/ };
  for (const [name, change] of CASES.slice(1)) {
    const cfg = { ...RAKED, ...change, trainer: 'auto' }; if (change.engine === undefined && 'engine' in change) delete cfg.engine;
    const c = choose(cfg); assert.equal(c.trainer, 'default', name); assert.equal(c.how, 'automatic', name); assert.match(c.reason, why[name], name);
  }
  // a budget above 2,048 MiB (the page refuses it; a tool could ask for it)
  const c = EM.chooseTrainer({ trainer: 'auto' }, { native: true, sampled: true, external: true, abstraction: 'exact', boardLength: 3, cash: true, rake: true, straddle: false, players: 2, maxHands: 20, budgetMiB: 4096 });
  assert.equal(c.trainer, 'default'); assert.match(c.reason, /above 2048 MiB/);
});

test('5.28 item 2 R2_explicit: the Trainer setting overrides both ways; an explicit rbes is accepted with a rake (not validated outside R2_auto); a straddle still refuses it', () => {
  const d = choose({ ...RAKED, trainer: 'default' }); assert.equal(d.trainer, 'default'); assert.equal(d.how, 'explicit');
  const r = choose({ ...RAKED, ...CASES[2][1], trainer: 'rbes' }); assert.equal(r.trainer, 'rbes'); assert.equal(r.how, 'explicit'); assert.match(r.notes.join(' '), /not validated: the study starts on the turn/);
  const r3 = choose({ ...RAKED, ...CASES[1][1], trainer: 'rbes' }); assert.equal(r3.trainer, 'rbes'); assert.match(r3.notes.join(' '), /not validated: the study has 3 players/);
  // a straddle (5.20: by the first seat to act, preflop studies of 3 or more players) refuses rbes, explicit or automatic
  const f = { native: true, sampled: true, external: true, abstraction: 'exact', boardLength: 3, cash: true, rake: true, straddle: true, players: 2, maxHands: 20, budgetMiB: 112 };
  for (const t of ['auto', 'rbes']) { const c = EM.chooseTrainer({ trainer: t }, f); assert.equal(c.trainer, 'default', t); assert.match(c.how === 'explicit' ? c.reason : c.reason, /never run with a straddle/, t); }
  // a legacy study (no trainer key) keeps the default trainer and no rule
  const l = choose({ ...RAKED }); assert.equal(l.trainer, 'default'); assert.equal(l.how, 'legacy'); assert.equal(l.rule, undefined);
});

test('5.28 item 2: a study without cash rules gets exactly the choice record of 5.27 (no rule key; plan amendment 1)', () => {
  const plain = { ...RAKED, board: 'Ks8d5h2c', streets: { turn: STREETS.turn, river: STREETS.river } }; delete plain.cash;
  for (const t of ['auto', 'rbes', 'default']) { const g = EM.MultiwayGame({ ...plain, trainer: t }); assert.equal(g.trainerChoice.rule, undefined, t); assert.equal(g.resolvedConfig.trainerChoice.rule, undefined, t); }
});

// the choices, saved configurations and specs of a set of configurations under the source folder given (5.27 or this one)
const MATRIX = `
const path = require('path'), crypto = require('crypto'), src = process.argv[1], input = JSON.parse(process.argv[2]);
const EM = require(path.join(src, 'tools/loadlib.js')); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require(path.join(src, 'web', l));
const out = {};
for (const [name, change] of input.cases) for (const t of input.trainers) for (const raked of [true, false]) {
  const cfg = { ...input.base, ...change, ...(t === null ? {} : { trainer: t }) }; if (!raked) delete cfg.cash; if ('engine' in change && change.engine === null) delete cfg.engine;
  let r; try { const g = EM.MultiwayGame(cfg), c = g.trainerChoice; let spec = null; try { spec = JSON.stringify(g.nativeSpec()); } catch (e) { spec = 'none: ' + e.message; }
    r = { trainer: c.trainer, how: c.how, reason: c.reason, notes: c.notes, spec: crypto.createHash('sha256').update(spec).digest('hex'), resolved: g.resolvedConfig ? JSON.stringify(g.resolvedConfig) : null };
  } catch (e) { r = { error: e.message }; }
  out[name + ' | ' + t + ' | ' + (raked ? 'raked' : 'plain')] = r;
}
process.stdout.write(JSON.stringify(out));`;
const matrix = (dir) => { const cases = CASES.map(([n, c]) => [n, 'engine' in c && c.engine === undefined ? { ...c, engine: null } : c]);
  const r = cp.spawnSync(process.execPath, ['-e', MATRIX, dir, JSON.stringify({ base: RAKED, cases, trainers: ['auto', 'rbes', 'default', null] })], { encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };

test('5.28 item 2 against 5.27: only raked studies with Automatic or an explicit rbes change; every plain study and every explicit default trainer keeps its choice, saved bytes and spec', { skip: oldSkip }, () => {
  const a = matrix(old527), b = matrix(src); assert.deepEqual(Object.keys(b), Object.keys(a));
  let same = 0; const changed = [];
  for (const k of Object.keys(a)) {
    const [, t, kind] = k.split(' | '), x = a[k], y = b[k];
    if (kind === 'plain' || t === 'null') { assert.deepEqual(y, x, k); same++; continue; }
    // raked: 5.27 refused rbes ('never run with cash rules'); 5.28 decides by trainer-rule-5.28-v1. The trainer of an
    // explicit default and the spec of every study that keeps the default trainer are those of 5.27.
    if (x.error || y.error) { assert.deepEqual(y, x, k); same++; continue; }
    assert.equal(x.trainer, 'default', k);
    if (y.trainer === 'default') { assert.equal(y.spec, x.spec, k + ': the spec of 5.27'); same++; } else changed.push(k);
  }
  // rbes in 5.28 where 5.27 had the default: Automatic on R2_auto, and an explicit rbes wherever nothing refuses it
  assert.ok(changed.includes('R2_auto | auto | raked'), changed.join('; '));
  for (const k of changed) assert.ok(/ \| (auto|rbes) \| raked$/.test(k), k);
  assert.equal(changed.filter(k => / \| auto \| /.test(k)).length, 1, 'Automatic changes on R2_auto only: ' + changed.join('; '));
});

test('5.28 item 2 R2_kept: a raked flop study saved by 5.27 with Automatic (the default trainer) keeps the default trainer, its spec and so its states', { skip: oldSkip }, () => {
  const a = matrix(old527), saved = JSON.parse(a['R2_auto | auto | raked'].resolved);
  assert.equal(saved.trainer, 'default'); assert.equal(saved.trainerChoice.how, 'automatic'); assert.match(saved.trainerChoice.reason, /never run with cash rules/);
  const g = EM.MultiwayGame(saved); assert.equal(g.trainerChoice.trainer, 'default'); assert.equal(g.trainerChoice.kept, true);
  assert.equal(sha(JSON.stringify(g.nativeSpec())), a['R2_auto | auto | raked'].spec);
});

test('5.28 item 2: the native spec of a page-made raked heads-up flop rbes study trains in mwcli; the state imports into the page and the default-trainer study refuses it', { skip: mwSkip }, () => {
  const d = tmp(), g = EM.MultiwayGame({ ...RAKED, trainer: 'auto' }), spec = path.join(d, 's.json'), state = path.join(d, 's.state');
  assert.equal(g.trainerChoice.trainer, 'rbes');
  fs.writeFileSync(spec, JSON.stringify(g.nativeSpec()));
  const r = cp.spawnSync(mwcli, [spec, '20000', '1', state, '512'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split('\n').pop()); assert.equal(out.iterations, 20000); assert.equal(out.limitReached, false);
  const u8 = new Uint8Array(fs.readFileSync(state)); assert.equal(String.fromCharCode(...u8.subarray(0, 5)), 'EMMC4');
  g.importNative(u8); assert.equal(g.iterations, 20000);
  assert.throws(() => EM.MultiwayGame({ ...RAKED, trainer: 'default' }).importNative(u8), /different study/);
  fs.rmSync(d, { recursive: true, force: true });
});

// ---------------- item 3 ----------------
// the libraries of earlier releases keep their bytes (the hashes 5.27's validation script checks)
const OLD_LIBS = { 'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383', 'lib_deeplib6.js': '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65', 'lib_deeplib519.js': '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582', 'lib_deeplib520.js': '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce' };
for (const l of ['lib_deep', 'lib_deeplib520', 'lib_deeplib528']) require('../web/' + l);
const E3 = EM;

test('5.28 item 3: the chart libraries of 5.18, 5.19 and 5.20 keep their bytes', () => {
  for (const [f, h] of Object.entries(OLD_LIBS)) assert.equal(sha(fs.readFileSync(path.join(src, 'web', f))), h, f);
});

test('5.28 item 3 G3a: cash-5.28-pt-v1 with every factor 2.4 trains to the bytes of cash-5.20-v1 (6 and 8 seats, 100 bb, 100 iterations)', () => {
  for (const n of [6, 8]) {
    const a = E3.DeepTree({ n, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3, growth: 2.4 } });
    const b = E3.DeepTree({ n, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3, growth: { limped: 2.4, raised: 2.4, threeBet: 2.4, fourBet: 2.4 } } });
    a.iterate(100); b.iterate(100); assert.equal(sha(b.pack()), sha(a.pack()), n + ' seats');
  }
});

test('5.28 item 3: cash-5.28-pt-v1 rakes each pot with the factor of its type, refuses a straddle and malformed factors; cash-5.20-v1 is unchanged', () => {
  assert.equal(E3.DEEP_MODEL28PT, 'cash-5.28-pt-v1'); assert.deepEqual({ ...E3.DEEP_PT28_GROWTH }, { limped: 2.4, raised: 2.4, threeBet: 1.856, fourBet: 2.4 });
  assert.equal(E3.isCashChartModel('cash-5.28-pt-v1'), true); assert.equal(E3.isCashChartModel('cash-5.20-v1'), true); assert.equal(E3.isCashChartModel('pf-5.19-v1'), false);
  const m = E3.DeepTree({ n: 6, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3 } });
  assert.equal(m.model, 'cash-5.28-pt-v1'); assert.deepEqual(m.growth, { limped: 2.4, raised: 2.4, threeBet: 1.856, fourBet: 2.4 });
  const text = (nd) => nd.line.filter(e => e.kind !== 0).map(e => m.positions[e.x] + ' ' + e.label).join(', ');
  const pot = (t) => m.nodes.find(nd => nd.type === 2 && !nd.allIn && text(nd) === t);
  const tb = pot('BTN Raise 2.5, SB 3-bet 10, BTN Call 7.5'), sr = pot('BTN Raise 2.5, BB Call 1.5'), lp = pot('SB Limp, BB Check');
  assert.ok(Math.abs(tb.rake - 0.05 * 21 * 1.856) < 1e-12, '3-bet pot: 5% of 21 bb times 1.856: ' + tb.rake);
  assert.ok(Math.abs(sr.rake - 0.05 * sr.pot * 2.4) < 1e-12, 'single-raised: 2.4'); assert.ok(Math.abs(lp.rake - 0.05 * lp.pot * 2.4) < 1e-12, 'limped: 2.4 (unresolved, kept)');
  const m20 = E3.DeepTree({ n: 6, stack: 100, model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3, growth: 2.4 } });
  const tb20 = m20.nodes.find(nd => nd.type === 2 && !nd.allIn && nd.line.filter(e => e.kind !== 0).map(e => m20.positions[e.x] + ' ' + e.label).join(', ') === 'BTN Raise 2.5, SB 3-bet 10, BTN Call 7.5');
  assert.ok(Math.abs(tb20.rake - 0.05 * 21 * 2.4) < 1e-12, 'cash-5.20-v1 keeps 2.4 in the 3-bet pot');
  assert.throws(() => E3.DeepTree({ n: 6, stack: 100, model: 'cash-5.28-pt-v1', straddle: true, rake: { rate: 0.05, cap: 3 } }), /has no straddle: straddled charts stay cash-5\.20-v1/);
  assert.throws(() => E3.DeepTree({ n: 6, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3, growth: 2.4 } }), /a rake growth for each pot type/);
  assert.throws(() => E3.DeepTree({ n: 6, stack: 100, model: 'cash-5.28-pt-v1', rake: { rate: 0.05, cap: 3, growth: { limped: 2.4, raised: 2.4, threeBet: 0.5, fourBet: 2.4 } } }), /growth/);
});

test('5.28 item 3 G3b: every chart of lib_deeplib528.js loads to its recorded exploitability, at most 0.002 bb (the stop rule of library 5.20)', () => {
  const L = E3.DEEP_LIB528; assert.ok(L, 'EM.DEEP_LIB528'); assert.equal(L.model, 'cash-5.28-pt-v1'); assert.deepEqual(L.seats, [8, 6]); assert.deepEqual(L.depths, [100, 150, 200, 250]);
  assert.deepEqual(L.rake, { rate: 0.05, cap: 3 }); assert.deepEqual(L.growth, { limped: 2.4, raised: 2.4, threeBet: 1.856, fourBet: 2.4 });
  const unrle = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(L.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
  for (const n of L.seats) for (const S of L.depths) {
    const c = L.charts[n][S], m = E3.DeepTree({ ...L.base, n, stack: S }); m.load(unrle(c.data));
    const ex = m.exploitability(); assert.equal(ex, c.meta.ex, n + 'x' + S); assert.ok(ex <= 0.002, n + 'x' + S + ': ' + ex); assert.equal(c.meta.model, 'cash-5.28-pt-v1');
  }
});

test('5.28 items 3 and 4: the page offers both cash libraries; a straddled custom chart takes cash-5.20-v1; the 5.20 browser checks choose the 5.20 library', () => {
  const app = fs.readFileSync(path.join(src, 'web/app.js'), 'utf8'), build = fs.readFileSync(path.join(src, 'tools/build.js'), 'utf8');
  assert.ok(build.includes("'lib_deeplib520','lib_deeplib528',"));
  assert.ok(app.includes("const CASH_LIBS = Object.fromEntries([['528', EM.DEEP_LIB528], ['520', EM.DEEP_LIB520]].filter(([, L]) => L));"));
  assert.match(app, /const CASH_SHOWN_FIRST = '(528|520)';/);
  assert.ok(app.includes("const L = c.straddle ? DL520 : CDL(), cfg = { n: c.n, stack: c.stack, model: L && L.model === EM.DEEP_MODEL28PT ? EM.DEEP_MODEL28PT : EM.DEEP_MODEL20 };"));
  assert.ok(app.includes("if (d.cpLib) { if (CASH_LIBS[d.cpLib]) { CP.lib = d.cpLib; store.set('cp.lib', CP.lib);"));
  for (const t of ['pf_ui520.js', 'cash_ui520.js']) assert.ok(fs.readFileSync(path.join(src, 'tools', t), 'utf8').includes(`if (await p.$('[data-cp-lib="520"]')) { await p.click('[data-cp-lib="520"]');`), t);
});

// ---------------- item 5 ----------------
const ROOT_BAT = (name) => fs.readFileSync(path.join(root, name)).toString('latin1');
test('5.28 item 5: the thread limit (default half of the logical processors) is read from -Threads, EIGHTMAX_THREADS, threads.txt; the kits take it', () => {
  const lib = fs.readFileSync(path.join(src, 'tools/threadlimit-lib.ps1'), 'utf8'), tl = fs.readFileSync(path.join(src, 'tools/threadlimit.ps1'), 'utf8');
  assert.ok(!/^\s*param\s*\(/m.test(lib), 'the library has no param block (dot-sourcing changes no variable of the caller)');
  assert.ok(lib.includes("if (-not $text) { $n = [math]::Max(1, [math]::Floor($total / 2)) }") && lib.includes("elseif ($text -ieq 'all') { $n = $total }") && lib.includes("give a whole number from 1 to"));
  const order = [...lib.matchAll(/\$source = '([^']+)'/g)].map(m => m[1]); assert.deepEqual(order.slice(1, 4), ['the command line (-Threads)', 'the environment variable EIGHTMAX_THREADS', 'threads.txt']);
  assert.ok(lib.includes('$p.ProcessorAffinity = [IntPtr]$mask') && lib.includes('$env:EIGHTMAX_THREADS = [string]$t.Limit'));
  assert.ok(tl.includes("Write-Output ('EMLIMIT ' + $mask.ToString('x')") && tl.includes('$jobs = [math]::Max(1, [math]::Min(6, [math]::Floor($t.Limit / 4)))'));
  for (const k of ['kit523/rbes1024.ps1', 'kit523/memory.ps1', 'kit525/uniform.ps1', 'kit525/group256.ps1', 'kit526/run.ps1', 'kit527/run.ps1']) {
    const s = fs.readFileSync(path.join(src, 'tools', k), 'utf8');
    assert.ok(/param\([^)]*\[string\]\$Threads = ''\)/.test(s), k + ': -Threads'); assert.ok(s.includes(". (Join-Path $PSScriptRoot '..\\threadlimit-lib.ps1')") && s.includes('$limit = Set-EightMaxThreadLimit $Threads'), k);
    assert.ok([...s].every(c => c.charCodeAt(0) < 128), k + ' ASCII');
  }
  assert.ok(fs.readFileSync(path.join(src, 'tools/pf526.js'), 'utf8').includes("cores = +process.env.EIGHTMAX_THREADS || require('os').cpus().length"));
});

test('5.28 item 5: every long launcher names the limit; the eqtime.exe launchers start eqtime.exe inside it with --jobs; the validation launcher starts itself inside it', () => {
  for (const b of ['Run 5.23 rbes 1024 s comparison.bat', 'Run 5.23 memory measurement.bat', 'Run 5.25 grouped rbes comparison.bat', 'Run 5.25 rbes uniform check.bat', 'Run 5.26 preflop fit on this PC.bat', 'Run 5.27 cash checks on this PC.bat'])
    assert.ok(ROOT_BAT(b).includes('echo   Thread limit: by default half of the logical processors.'), b);
  for (const [b, run] of [['Run 5.14 equal-time comparison.bat', 'eqtime.exe all --jobs %EM_JOBS% %*'], ['Run 5.22 rbes long comparison.bat', 'eqtime.exe rbes-long --jobs %EM_JOBS% %*'], ['Run 5.22 rbes long comparison 64 s only.bat', 'eqtime.exe rbes-long --only64 --jobs %EM_JOBS% %*']]) {
    const t = ROOT_BAT(b); assert.ok(t.includes('start "" /b /wait /affinity %EM_MASK% ' + run), b); assert.ok(t.includes('source\\tools\\threadlimit.ps1') && t.includes(':em_tl_bad'), b);
    assert.ok(!/\r?\neqtime\.exe /.test(t), b + ': eqtime.exe is no longer started without the limit'); assert.ok(!t.replace(/\r\n/g, '').includes('\n'), b + ': CRLF');
  }
  const v = ROOT_BAT('Run 5.11 to 5.28 validation.bat');
  assert.ok(v.includes('if defined EM_TL_INSIDE goto :em_tl_inside') && v.includes('start "" /b /wait /affinity %EM_MASK% cmd /c ""%~f0" %*"') && v.indexOf(':em_tl_inside') < v.indexOf('mwcli.exe --selftest'));
});

test('5.28 item 5: the 5.27 kit runs at most the limit at once (seeds of item 14 plus solves of item 12), the 5 and 6 of 5.27 from 12; the limped pot shows each flop in the window', () => {
  const pc = fs.readFileSync(path.join(src, 'tools/pc527.js'), 'utf8');
  assert.ok(pc.includes("const LANES = Math.min(5, Math.max(1, Math.floor(LIMIT / 2))), SOLVES = Math.min(6, Math.max(1, LIMIT - LANES));"));
  for (let N = 1; N <= 32; N++) { const lanes = Math.min(5, Math.max(1, Math.floor(N / 2))), solves = Math.min(6, Math.max(1, N - lanes)); assert.ok(lanes + solves <= Math.max(2, N), N); if (N >= 12) assert.deepEqual([lanes, solves], [5, 6], N); }
  assert.ok(pc.includes("pool(seeds, LANES, s => rungs(s, 'rbes', list))") && pc.includes("log('item 11 limped pot, flop ' + l.trim()"));
});

test('5.28 items 2, 3 and 4: the page in Chromium (tools/cash_ui528.js): the cash Library choice, 5.28 shown first, 5.20 one click away, straddled custom charts on cash-5.20-v1, the shipped trainer rule', { timeout: 1800000 }, (t) => {
  try { require.resolve('playwright'); } catch (e) { t.skip('Playwright is not installed'); return; }
  const dir = tmp(), b = cp.spawnSync(process.execPath, [path.join(src, 'tools/build.js'), dir], { encoding: 'utf8' });
  assert.equal(b.status, 0, b.stderr);
  const r = cp.spawnSync(process.execPath, [path.join(src, 'tools/cash_ui528.js'), path.join(dir, 'EightMax-Offline.html'), path.join(dir, 'ui528.json')], { encoding: 'utf8', timeout: 1700000 });
  assert.equal(r.status, 0, r.stdout.slice(-3000) + r.stderr.slice(-2000));
  const rep = JSON.parse(fs.readFileSync(path.join(dir, 'ui528.json'), 'utf8'));
  assert.equal(rep.passed, true); assert.equal(rep.checks.length, 10); assert.deepEqual(rep.errors, []);
  fs.rmSync(dir, { recursive: true, force: true });
});
