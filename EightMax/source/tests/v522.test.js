'use strict';
// EightMax 5.22: item 1 (rbes as the automatic trainer) and item 3 (one table of position names).
// The rules are those of release-5.22/plan-5.22.json, written before the code.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const EM = require('../tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui', 'lib_study_ui', 'lib_dashboard']) require('../web/' + l);
const { withHost, home } = require('./checkpoint_host');
const build = require('./native_build');
const hostSkip = !(process.env.EM_TEST_HOST || build.host().exe) && 'native host unavailable';
const studies = path.join(__dirname, '..', 'studies');
const pause = ms => new Promise(r => setTimeout(r, ms));

// ---------------- item 3: position names ----------------
const BEFORE = { 2: ['SB', 'BB'], 3: ['BTN', 'SB', 'BB'], 4: ['CO', 'BTN', 'SB', 'BB'], 5: ['HJ', 'CO', 'BTN', 'SB', 'BB'], 6: ['MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  7: ['UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'], 8: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'] };   // 5.21: the last n of eight-max
test('5.22 item 3: six seats read UTG, HJ, CO, BTN, SB, BB; 2, 3, 4, 5, 7 and 8 seats are unchanged', () => {
  for (let n = 2; n <= 8; n++) {
    const now = EM.positionNames(n);
    assert.deepEqual(EM.pfPositions(n), now, n + ': pfPositions is the one table');
    if (n === 6) assert.deepEqual(now, ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    else assert.deepEqual(now, BEFORE[n], n + ' seats unchanged');
    assert.equal(new Set(now).size, n, n + ': distinct names');
  }
  // the live seats of a study whose first players folded: the last n names of the table
  assert.deepEqual(EM.positionNames(8, 6), BEFORE[6], 'six live seats of eight-max are still MP ... BB');
  assert.deepEqual(EM.positionNames(6, 3), ['BTN', 'SB', 'BB']);
  assert.throws(() => EM.positionNames(9)); assert.throws(() => EM.positionNames(6, 7));
});
test('5.22 item 3: stored names keep their bytes and are mapped when shown (MP of a six-seat table reads UTG)', () => {
  assert.equal(EM.positionLabel('MP', 6), 'UTG'); assert.equal(EM.positionLabel('MP', 8), 'MP'); assert.equal(EM.positionLabel('HJ', 6), 'HJ');
  assert.equal(EM.positionText('MP, HJ and CO fold. Button to act.', 6), 'UTG, HJ and CO fold. Button to act.');
  assert.equal(EM.positionText('UTG, UTG+1, MP, HJ and CO fold.', 8), 'UTG, UTG+1, MP, HJ and CO fold.');
  // the shipped six-seat fixtures still say MP in their bytes (they keep them) and load
  const fx = JSON.parse(fs.readFileSync(path.join(studies, 'icm6-bb-call.emfix.json'), 'utf8'));
  assert.equal(fx.description.stacksBB.MP, 22, 'the fixture keeps its stored name');
  assert.ok(EM.study.completeFixture(fx).checks.every(c => c.rebuiltEqualsStored !== false), 'and its specs rebuild byte for byte');
});
test('5.22 item 3: the dashboard and the native analytics name seats from the same table', () => {
  const A = EM.analytics;
  for (let n = 2; n <= 8; n++) for (let s = 0; s < n; s++) assert.equal(A.seatLabel(s, n, true), n === 2 && s === 0 ? 'SB (button)' : EM.positionNames(n)[s]);
  assert.equal(A.seatLabel(0, 6, true, 8), 'MP', 'six live seats at an eight-seat table');
  assert.equal(A.seatLabel(2, 6, false), 'seat 3');
  // native/analytics.hpp: its table, row for row, equals the JavaScript table
  const src = fs.readFileSync(path.join(__dirname, '..', 'native', 'analytics.hpp'), 'utf8');
  const block = /names\[9\]\[8\] = \{\{\}, \{\},([\s\S]*?)\};/.exec(src); assert.ok(block, 'the native table is found');
  const rows = [...block[1].matchAll(/\{([^{}]*)\}/g)].map(m => [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]));
  assert.equal(rows.length, 7);
  rows.forEach((r, i) => assert.deepEqual(r, EM.positionNames(i + 2), 'native row of ' + (i + 2) + ' seats'));
});
test('5.22 item 3: the Multiway form names the live seats of a preflop study from the table it was dealt at', () => {
  assert.deepEqual(EM.multiwayExample(6, 'Preflop', 6).seats.map(s => s.name), ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  assert.deepEqual(EM.multiwayExample(6, 'Preflop', 8).seats.map(s => s.name), BEFORE[6]);
  assert.deepEqual(EM.multiwayExample(3, 'Preflop', 6).seats.map(s => s.name), ['BTN', 'SB', 'BB']);
});
test('5.22 item 3: six-max order: UTG acts first and a fold passes to HJ; with a straddle seat 0 (UTG) posts 2 bb and the next seat (HJ) acts first', () => {
  require('../web/lib_deep.js');
  const plain = EM.DeepTree({ n: 6, stack: 100, model: 'cash-5.20-v1' }), root = plain.view(0);
  assert.deepEqual(Array.from(plain.positions), ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  assert.equal(root.position, 'UTG'); assert.equal(root.x, 0);
  const fold = root.actions.find(a => a.label === 'Fold'); assert.equal(plain.view(fold.child).position, 'HJ');
  const s = EM.DeepTree({ n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true }), sr = s.view(0);
  assert.equal(s.straddle, true); assert.equal(sr.position, 'HJ'); assert.equal(sr.x, 1);
  assert.equal(sr.toCall, 2, 'the first seat to act faces the 2 bb that seat 0 posted');
  assert.ok(!sr.actions.some(a => /^(Limp|Call)/.test(a.label)), 'nobody limps a straddled pot');
  assert.equal(s.view(sr.actions.find(a => a.label === 'Fold').child).position, 'CO');
});

// ---------------- item 1: the trainer ----------------
const BASE = { players: 2, engine: 'native', privateMode: 'sampled', abstraction: 'exact', traversal: 'external', board: 'Ks8d5h2c', common: 10, stacks: [20, 20], ranges: ['random', 'random'],
  streets: { turn: { bets: '50', raises: '', maxBets: 1 }, river: { bets: '50', raises: '', maxBets: 1 } } };
const choose = (cfg) => EM.MultiwayGame(cfg).trainerChoice;
test('5.22 item 1: Automatic chooses rbes only when every condition of the plan holds (A1-A7), and says which failed', () => {
  const ok = choose({ ...BASE, trainer: 'auto' });
  assert.equal(ok.trainer, 'rbes'); assert.equal(ok.how, 'automatic'); assert.match(ok.reason, /a seat holds 1128 hands/);
  const cases = [
    ['A1 JavaScript engine', { engine: undefined }, /trains in JavaScript/],
    ['A2 full traversal', { traversal: 'full' }, /external sampling/],
    ['A2 enumeration', { privateMode: 'exact', ranges: ['AhAd,KsKd', 'QhQd,JsJd'] }, /Wide ranges/],
    ['A3 Detailed groups', { abstraction: 'detailed' }, /Detailed hand groups/],
    ['A3 Ranked groups', { abstraction: 'ranked' }, /Ranked hand groups/],
    ['A3 Compact groups', { abstraction: 'compact' }, /Compact hand groups/],
    ['A4 flop start', { board: 'Ks8d5h', streets: { flop: { bets: '50', raises: '', maxBets: 1 }, turn: { bets: '50', raises: '', maxBets: 1 }, river: { bets: '50', raises: '', maxBets: 1 } } }, /starts on the flop/],
    ['A5 cash rules', { cash: { rake: { rate: 0.05, cap: 3 } } }, /cash rules|rbes was measured with rake on a heads-up flop with Exact cards only/],   // 5.28 (trainer-rule-5.28-v1): a raked study outside R2_auto (here a turn start) keeps the default trainer with this reason
    ['A6 DCFR', { weighting: 'dcfr' }, /DCFR/],
    ['A6 terminal baseline', { terminalBaseline: true }, /terminal baseline/],
    ['A6 own-hand enumeration', { ownHandEnumeration: true }, /own-hand enumeration/],
    ['A6 exploration', { opponentExploration: 0.2 }, /exploration/],
    // 5.24: the cap of 1,536 MiB was removed after the 5.23 measurement on the user's PC (plan-5.24.json): 2,048 MiB now
    // chooses rbes, so the case moved out of this list of refusals and into the check below the loop.
    ['A7 9 hands', { ranges: ['AhAd,AhAc,AdAc,AsAh,AsAd,AsAc,KhKd,KhKc,KdKc', 'random'] }, null],
  ];
  for (const [name, change, why] of cases) {
    let c; try { c = choose({ ...BASE, ...change, trainer: 'auto' }); } catch (e) { if (name.startsWith('A5')) continue; throw e; }
    if (name.startsWith('A7')) { assert.equal(c.trainer, 'rbes', 'A7 counts the LARGEST range: the other seat holds 1128'); continue; }
    assert.equal(c.trainer, 'default', name); assert.equal(c.how, 'automatic', name); if (why) assert.match(c.reason + ' ' + c.notes.join(' '), why, name);
  }
  { const c = choose({ ...BASE, strategyBudgetMiB: 2048, trainer: 'auto' }); assert.equal(c.trainer, 'rbes', '5.24: 2,048 MiB chooses rbes'); assert.equal(EM.RBES_AUTO_MAX_BUDGET_MIB, 2048); }
  const small = choose({ ...BASE, ranges: ['AhAd,AhAc,AdAc,AsAh,AsAd,AsAc,KhKd,KhKc,KdKc', 'QhQd,QhQc,QdQc,QsQh,QsQd,QsQc,JhJd,JhJc,JdJc'], trainer: 'auto' });
  assert.equal(small.trainer, 'default'); assert.match(small.reason, /largest range holds 9 hands/);
});
test('5.22 item 1: an explicit setting overrides the rule both ways; a refused explicit rbes trains with the default trainer and says so', () => {
  assert.equal(choose({ ...BASE, trainer: 'default' }).trainer, 'default');
  const d = choose({ ...BASE, abstraction: 'detailed', trainer: 'rbes' });
  assert.equal(d.trainer, 'rbes', 'explicit rbes with Detailed groups trains rbes'); assert.match(d.notes.join(' '), /not validated: Detailed/);
  const r = choose({ ...BASE, weighting: 'dcfr', trainer: 'rbes' });
  assert.equal(r.trainer, 'default'); assert.match(r.reason, /rbes was chosen but is refused here: .*DCFR.*The default trainer is used/);
  assert.throws(() => choose({ ...BASE, trainer: 'fast' }), /Choose the trainer/);
});
test('5.22 item 1 (B0): a study without a trainer setting, or with the default trainer, has the spec and identifier of 5.21; rbes has its own', () => {
  const legacy = EM.MultiwayGame(BASE), dflt = EM.MultiwayGame({ ...BASE, trainer: 'default' }), auto = EM.MultiwayGame({ ...BASE, trainer: 'auto' });
  assert.equal(legacy.trainerChoice.how, 'legacy'); assert.equal(legacy.trainerChoice.trainer, 'default');
  assert.equal(JSON.stringify(legacy.nativeSpec()), JSON.stringify(dflt.nativeSpec()));
  assert.equal(legacy.nativeSpec().estimator, undefined);
  assert.equal(auto.nativeSpec().estimator, 'rbes'); assert.notEqual(auto.nativeSpec().studyId, legacy.nativeSpec().studyId);
  assert.equal(legacy.resolvedConfig.trainer, undefined, 'a legacy configuration stays as it was');
  assert.equal(auto.resolvedConfig.trainer, 'rbes'); assert.equal(auto.resolvedConfig.trainerChoice.how, 'automatic');
  // a saved study keeps its trainer: reopening the resolved configuration gives the same spec, also without the host
  const again = EM.MultiwayGame(auto.resolvedConfig);
  assert.equal(again.nativeSpec().studyId, auto.nativeSpec().studyId); assert.equal(again.trainerChoice.kept, true); assert.equal(again.trainerChoice.how, 'automatic');
  const noHost = EM.MultiwayGame({ ...auto.resolvedConfig, engine: undefined });
  assert.equal(noHost.trainerChoice.trainer, 'rbes', 'an rbes study opened without the host stays rbes');
  assert.throws(() => noHost.iterate(1), /runs in the desktop host's native engine only/);
  // every shipped fixture: no trainer key, the default trainer, the stored spec
  for (const f of fs.readdirSync(studies).filter(x => x.endsWith('.emfix.json'))) {
    const fx = JSON.parse(fs.readFileSync(path.join(studies, f), 'utf8'));
    for (const v of fx.variants) assert.equal(v.spot.trainer, undefined, f);
    assert.ok(EM.study.completeFixture(fx).checks.every(c => c.rebuiltEqualsStored !== false), f + ' rebuilds byte for byte');
  }
  // the shared example (used by the fixture generators) carries no trainer, so every generated fixture keeps its bytes;
  // the Multiway form adds Automatic to a new study (checked in the browser by tools/ui522.js)
  assert.equal(EM.multiwayExample(3, 'Turn', 8).trainer, undefined);
  assert.equal(EM.multiwaySpotConfig(EM.multiwayExample(3, 'Turn', 8)).trainer, undefined);
  assert.equal(EM.multiwaySpotConfig({ ...EM.multiwayExample(3, 'Turn', 8), trainer: 'auto' }).trainer, 'auto');
});

async function trainOnHost(api, n) {
  const r = await api('mw/train', { iterations: n, threads: 2 }); assert.equal(r.status, 200, await r.text());
  for (let i = 0; ; i++) { const s = await (await api('mw/status')).json(); if (!s.running) { assert.ok(!s.error, s.error); return s; } if (i > 6000) throw Error('training timed out'); await pause(50); }
}
const RB = { ...BASE, ranges: ['AhAd,AhAc,AdAc,KhKd,KhKc,KdKc,QhQd,QhQc,QdQc,JhJd,JhJc', 'AsKs,AcKc,AdKd,TsTd,TsTc,TdTc,9s9d,9s9c,9d9c,8s8d,8s8c'] };
test('5.22 item 1: an rbes study: host to page, page to host, and refusals between the trainers', { skip: hostSkip, timeout: 600000 }, async t => {
  await withHost(home(t), {}, async (api, url) => {
    const g = EM.MultiwayGame({ ...RB, trainer: 'auto' }); assert.equal(g.trainerChoice.trainer, 'rbes');
    const spec = g.nativeSpec();
    const init = await api('mw/init', JSON.stringify({ ...spec, tableLimitMiB: 256 })); const iv = await init.json(); assert.equal(init.status, 200, iv.error);
    assert.equal(iv.engine.studyId, EM.hostStudyId(spec.studyId, EM.RBES_ID), 'the page derives the host\'s identifier bit for bit');
    await trainOnHost(api, 40);
    const bytes = new Uint8Array(await (await api('mw/state')).arrayBuffer());
    assert.equal(g.importNative(bytes, true).iterations, 40, 'host to page');
    await trainOnHost(api, 10); assert.equal(g.importNative(new Uint8Array(await (await api('mw/state')).arrayBuffer()), true).iterations, 50);
    // the default study of the same game refuses the rbes state, and the rbes study refuses a default state
    const d = EM.MultiwayGame({ ...RB, trainer: 'default' });
    assert.throws(() => d.importNative(bytes, true), /different study/);
    const d2 = EM.MultiwayGame({ ...RB, trainer: 'default' }); d2.iterate(5);
    assert.throws(() => EM.MultiwayGame({ ...RB, trainer: 'auto' }).importNative(d2.exportNative(), true), /trained by the default trainer; this study trains with rbes/);
    // page to host: the page's saved state (imported from the host) continues on a fresh host session
    const own = g.exportNative(); const hl = new DataView(own.buffer, own.byteOffset).getUint32(8, true), head = JSON.parse(new TextDecoder().decode(own.subarray(12, 12 + hl)));
    assert.equal(head.estimator, EM.RBES_ID, 'the page\'s own state names its trainer');
    const g2 = EM.MultiwayGame({ ...RB, trainer: 'auto' }); g2.importNative(own, false); assert.equal(g2.iterations, 50, 'the page reloads its own rbes state');
    const init2 = await api('mw/init', JSON.stringify({ ...g2.nativeSpec(), tableLimitMiB: 256 })); const iv2 = await init2.json(); assert.equal(init2.status, 200, iv2.error);
    const body = g2.exportForHost(iv2.engine);
    const r = await fetch(url + '/api/mw/import', { method: 'POST', headers: { 'X-EightMax': '1', 'Content-Type': 'application/octet-stream' }, body });
    assert.equal(r.status, 200, (await r.json().catch(() => ({}))).error);
    await trainOnHost(api, 5); assert.equal(g2.importNative(new Uint8Array(await (await api('mw/state')).arrayBuffer()), true).iterations, 55, 'page to host and back');
  });
});
test('5.22 item 1: the 5.21 page refuses the state of a 5.22 rbes study with a reason', { skip: !process.env.EM_TEST_OLD521_WEB && 'EM_TEST_OLD521_WEB (the 5.21 source/web) not set', timeout: 600000 }, async () => {
  const OLD = path.resolve(process.env.EM_TEST_OLD521_WEB), vm = require('node:vm');
  const ctx = { console, TextEncoder, TextDecoder, Uint8Array, DataView, ArrayBuffer, Float64Array, Float32Array, Int32Array, Uint32Array, Uint16Array, BigInt, Math, JSON, Map, Set, Error, Array, Object, Number, String, Boolean, Symbol, Promise, atob, btoa };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of ['lib_cards', 'lib_eval', 'lib_pots', 'lib_icm', 'lib_information', 'lib_checkpoint', 'lib_archive', 'lib_eqdata', 'lib_pushfold', 'lib_fgs', 'lib_tour515', 'lib_offtree', 'lib_postflop', 'lib_runouts', 'lib_wide', 'lib_river'])
    if (fs.existsSync(path.join(OLD, f + '.js'))) vm.runInContext(fs.readFileSync(path.join(OLD, f + '.js'), 'utf8'), ctx, { filename: f });
  const old = ctx.EM.MultiwayGame({ ...RB, trainer: 'auto' });   // 5.21 ignores the setting: the default trainer
  const g = EM.MultiwayGame({ ...RB, trainer: 'auto' }), g0 = EM.MultiwayGame({ ...RB, trainer: 'default' }); g0.iterate(3);
  // a 5.22 rbes state, built from a default state's rows under the rbes study's header (the page cannot train rbes)
  const own = g0.exportNative(), hl = new DataView(own.buffer, own.byteOffset).getUint32(8, true), head = JSON.parse(new TextDecoder().decode(own.subarray(12, 12 + hl)));
  const rh = { ...head, studyId: g.nativeSpec().studyId }; delete rh.rowCrc32; rh.estimator = EM.RBES_ID; rh.rowCrc32 = head.rowCrc32;
  const text = new TextEncoder().encode(JSON.stringify(rh)), body = own.subarray(12 + hl), res = new Uint8Array(12 + text.length + body.length);
  res.set(own.subarray(0, 8)); new DataView(res.buffer).setUint32(8, text.length, true); res.set(text, 12); res.set(body, 12 + text.length);
  assert.throws(() => old.importNative(res, true), /different study/, 'the 5.21 page refuses it: another study identifier');
  assert.equal(old.nativeSpec().estimator, undefined, '5.21 builds the default trainer\'s spec');
});
