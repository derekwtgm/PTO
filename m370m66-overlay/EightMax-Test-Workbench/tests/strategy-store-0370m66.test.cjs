'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package P, design 8.4): the strategy database. Additions to Milestone 6.5:
//  - training history (entry.history: deals and engine build per segment), the mixed-build rule (cache-mixed-builds,
//    run-engine-incompatible), state-load capability (engine-feature-missing), compare as API + CLI (show, compare);
//  - crash recovery at every step of the chunk commit order (a partial file is never trusted; run.json names the only checkpoint);
//  - FAKE engine (tests/fixtures/m65/fake-train-mwcli.cjs, a hash chain, not a solver) for the logic;
//  - REAL engines (each SKIPPED with its reason when absent; a skip is not a pass): EightMax 5.36 (EIGHTMAX_M65_MWCLI, Linux),
//    5.37 (EIGHTMAX_M66_MWCLI_537, Linux), and on Windows the bundled trusted engines 5.36 / 5.35 / 5.1 rollback through the engine
//    manager: saved state bytes of chunked, paused + resumed, killed + recovered and store-continued trainings == uninterrupted; 5.36 ->
//    5.37 continuation (5.37 lists 7f8469d8 in resultCompatibleWith) and the refused reverse. EIGHTMAX_M66_STORE_EVIDENCE=<file> writes
//    the measured hashes as JSON.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), cp = require('node:child_process');
const SS = require('../analysis/strategy-store.cjs'), TR = require('../analysis/training-runner.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), EM = require('../analysis/engine-manager.cjs');
const CLI = require('../tools/strategy-store-0370m65.cjs'), V = require('../src/solver-analysis-view-0370m66.js');

const ROOT = path.resolve(__dirname, '..'), FIX65 = path.join(__dirname, 'fixtures', 'm65'), FAKE = path.join(FIX65, 'fake-train-mwcli.cjs'), CHILD = path.join(FIX65, 'store-run-child.cjs');
const SPECFILE = { shared: path.join(FIX65, 'store', 'river-hu.spec.json'), philox: path.join(FIX65, 'store', 'river-hu-philox64.spec.json'), deal8: path.join(FIX65, 'store', 'deal-stream-b8.spec.json'),
  pre: path.join(__dirname, 'fixtures', 'm66', 'store', 'preflop-shared.spec.json') };
const SPEC = Object.fromEntries(Object.entries(SPECFILE).map(([k, f]) => [k, fs.readFileSync(f, 'utf8')]));
const BA = '536fa4e0000000aa', BB = '536fa4e0000000bb', BC = '536fa4e0000000cc';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), shaFile = (f) => sha(fs.readFileSync(f));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const zombie = (pid) => { try { return /^\S+ \(.*\) Z/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return false; } };
const alive = (pid) => { try { process.kill(pid, 0); return !zombie(pid); } catch (e) { return e.code === 'EPERM'; } };
const children = () => (process.platform === 'linux' ? MB.descendantsOf(process.pid).filter((p) => alive(p)) : []);
async function noChildren(ms) { const t0 = Date.now(); while (children().length && Date.now() - t0 < (ms || 5000)) await delay(50); return children(); }

function fakeEngine(build, rcw, extra) {
  const r = rcw || [];
  return Object.freeze(Object.assign({ engineId: 'fake-' + build.slice(-2), engineVersion: '5.3x-fake', build, identityVerified: true, label: 'trusted', programSha256: shaFile(FAKE), resultCompatibleWith: r,
    canReuse: (b) => b === build || r.includes(b),
    bridge: (o) => MB.create(Object.assign({}, o || {}, { program: FAKE, runner: process.execPath, programArgsPrefix: [FAKE], env: {} })) }, extra || {}));
}
function world() { const base = tmp('m66-store-'), dir = path.join(base, 'store'); return { base, dir, store: SS.createStore({ dir }), done: () => rm(base) }; }
async function train(w, engine, spec, deals, chunk, extra) {
  const h = await TR.createRunner({ store: w.store }).start(Object.assign({ engine, specText: spec, deals, chunkDeals: chunk || deals, threads: 1, memMiB: 512 }, extra || {}));
  assert.equal(h.ok, true, JSON.stringify(h));
  return h.done;
}
/** A paused run: chunk 1 done, then paused (status paused on disk). */
async function pausedRun(w, engine, spec, deals, chunk, runId, extra) {
  const rn = TR.createRunner({ store: w.store });
  const h = await rn.start(Object.assign({ engine, specText: spec, deals, chunkDeals: chunk, threads: 1, memMiB: 512, runId, onProgress: (p) => { if (p.event === 'chunk') h.pause(); } }, extra || {}));
  assert.equal(h.ok, true, JSON.stringify(h));
  const r = await h.done; assert.equal(r.status, 'paused', JSON.stringify(r));
  return r;
}
/** The pid of a process that has ended (an owner that crashed). */
function deadPid() { const c = cp.spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }); return Number(c.stdout); }

// ------------------------------------------------------------------------------------------------ training history
test('M6.6 P history: a fresh training records one segment (deals, build, chunks); a continued entry carries its parent segments first', async () => {
  const w = world();
  try {
    const A = fakeEngine(BA);
    const r1 = await train(w, A, SPEC.shared, 4000, 2000);
    const e1 = (await w.store.get(r1.key, { readOnly: true })).entry;
    assert.deepEqual(e1.history.map((g) => [g.index, g.fromDeals, g.toDeals, g.deals, g.engineBuild, g.how, g.chunks, g.compatibility]), [[0, 0, 4000, 4000, BA, 'trained', 2, 'same build']]);
    assert.equal(e1.mixedBuilds, false);
    const r2 = await train(w, A, SPEC.shared, 10000, 3000, { fromEntry: r1.key });
    const e2 = (await w.store.get(r2.key, { readOnly: true })).entry;
    assert.deepEqual(e2.history.map((g) => [g.fromDeals, g.toDeals, g.how, g.engineBuild]), [[0, 4000, 'trained', BA], [4000, 10000, 'continued', BA]]);
    assert.deepEqual(e2.resumed, { fromKey: r1.key, fromDeals: 4000 }); assert.equal(e2.parentStateSha256, e1.stateSha256);
    // the index summary names the segments and builds (list)
    const row = w.store.list().entries.find((x) => x.key === r2.key); assert.equal(row.segments, 2); assert.deepEqual(row.historyBuilds, [BA]);
    // equality kept: continued == uninterrupted
    const w2 = world(); try { const one = await train(w2, A, SPEC.shared, 10000); assert.equal(r2.stateSha256, one.stateSha256); } finally { w2.done(); }
  } finally { w.done(); }
});

test('M6.6 P history: the analyzer hook (put with resumedFrom) derives the history from the parent entry; a Milestone 6.5 parent is labelled', async () => {
  const w = world();
  try {
    const A = fakeEngine(BA), hook = SS.analysisHook(w.store);
    const r1 = await train(w, A, SPEC.shared, 3000);
    // make the parent look like a Milestone 6.5 entry (no history)
    const ef = path.join(w.dir, 'entries', r1.key, 'entry.json'), e = JSON.parse(fs.readFileSync(ef, 'utf8')); delete e.history; delete e.mixedBuilds; fs.writeFileSync(ef, JSON.stringify(e));
    const b = A.bridge({ workBase: path.join(w.base, 'wk') }); fs.mkdirSync(path.join(w.base, 'wk'));
    const t = await b.train({ specText: SPEC.shared }, { deals: 2000, threads: 1, memMiB: 512, resumeFrom: path.join(w.dir, 'entries', r1.key, 'state.bin'), keep: true });
    assert.equal(t.ok, true, JSON.stringify(t));
    const p = await hook.put({ specText: SPEC.shared, deals: 5000, engine: A, statePath: t.statePath, train: t, resumedFrom: { key: r1.key, deals: 3000 } });
    assert.equal(p.ok, true, JSON.stringify(p));
    const e2 = (await w.store.get(p.key, { readOnly: true })).entry;
    assert.deepEqual(e2.history.map((g) => [g.fromDeals, g.toDeals, g.how]), [[0, 3000, 'trained'], [3000, 5000, 'continued']]);
    assert.match(e2.history[0].note, /Milestone 6\.5 \(no history recorded\)/);
    assert.equal(e2.parentStateSha256, r1.stateSha256);
    b.cleanupAll();
  } finally { w.done(); }
});

test('M6.6 P history: an entry whose history is incomplete or not contiguous fails its check (verify removes it)', async () => {
  const w = world();
  try {
    const r = await train(w, fakeEngine(BA), SPEC.shared, 2000);
    const ef = path.join(w.dir, 'entries', r.key, 'entry.json'), e = JSON.parse(fs.readFileSync(ef, 'utf8'));
    e.history[0].toDeals = 1500; e.history[0].deals = 1500; fs.writeFileSync(ef, JSON.stringify(e));
    const g = await w.store.get(r.key, { readOnly: true }); assert.equal(g.code, SS.CODES.corrupt); assert.match(g.message, /history: the segments end at 1500 deals, the state has 2000/);
    const v = await w.store.verify({}); assert.equal(v.removed.length, 1); assert.equal(v.removed[0].code, SS.CODES.corrupt);
    // pure checks
    assert.deepEqual(SS.historyProblems([SS.segmentOf(0, 0, 10, { build: BA }), SS.segmentOf(1, 10, 20, { build: BB })], 20), []);
    assert.ok(SS.historyProblems([SS.segmentOf(0, 0, 10, { build: BA }), SS.segmentOf(1, 12, 20, { build: BB })], 20).some((p) => /do not continue at 10/.test(p)));
    assert.ok(SS.historyProblems([], 0).length > 0);
    assert.ok(SS.historyProblems([Object.assign(SS.segmentOf(0, 0, 10, { build: 'xyz' }))], 10).some((p) => /16 hex/.test(p)));
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ mixed builds
test('M6.6 P mixed builds: a run resumed by a build that lists the first one is stored with both segments; any build the engine cannot reuse is refused', async () => {
  const w = world();
  try {
    const A = fakeEngine(BA), B = fakeEngine(BB, [BA]), C = fakeEngine(BC, [BB]);
    await pausedRun(w, A, SPEC.shared, 6000, 2000, 'mix');
    const rB = await (await TR.createRunner({ store: w.store }).resume('mix', { engine: B })).done;
    assert.equal(rB.status, 'completed', JSON.stringify(rB));
    const e = (await w.store.get(rB.key, { readOnly: true })).entry;
    assert.equal(e.keyFields.engineBuild, BB); assert.equal(e.mixedBuilds, true);
    assert.deepEqual(e.history.map((g) => [g.fromDeals, g.toDeals, g.engineBuild, g.compatibility]), [[0, 2000, BA, 'listed in resultCompatibleWith of ' + BB], [2000, 6000, BB, 'same build']]);
    assert.deepEqual(rB.chunks.map((c) => c.engineBuild), [BA, BB, BB]);
    // C lists BB but not BA: the mixed entry is not reusable by C (every build of its history counts)
    const gC = await w.store.get(rB.key, { engine: C, removeIncompatible: false }); assert.equal(gC.code, SS.CODES.incompatible); assert.match(gC.message, /builds of its training history: 536fa4e0000000bb, 536fa4e0000000aa/);
    const lC = await w.store.lookup({ specText: SPEC.shared, deals: 6000, engine: C }); assert.equal(lC.code, SS.CODES.miss);
    assert.equal(lC.removed[0].removed, false, 'refused for C but kept: its key build is reusable by C, B can still reuse the entry');
    assert.equal((await w.store.compare(rB.key, rB.key, { engine: C })).a.reusableByEngine, false);
    assert.equal((await w.store.compare(rB.key, rB.key, { engine: B })).a.reusableByEngine, true);
    // review finding 10: the panel names the build that stored the mixed entry (allowed for that build, not for whatever engine is active)
    const mrow = V.storeCompareRows(await w.store.compare(rB.key, rB.key, { engine: C })).rows.find((r) => r[0] === 'Training history');
    assert.equal(mrow[3], 'A: mixed builds, allowed when stored by 536fa4e0000000bb (its resultCompatibleWith); B: mixed builds, allowed when stored by 536fa4e0000000bb (its resultCompatibleWith)');
    // a run started by A and continued by B, paused: D lists A's build but not B's, so it cannot continue the run (every chunk's build counts)
    const D = fakeEngine('536fa4e0000000dd', [BA]);
    await pausedRun(w, A, SPEC.philox, 8000, 2000, 'mix2');
    const hb = await TR.createRunner({ store: w.store }).resume('mix2', { engine: B, onProgress: (p) => { if (p.event === 'chunk') hb.pause(); } });
    assert.equal((await hb.done).status, 'paused');
    const rc = await TR.createRunner({ store: w.store }).resume('mix2', { engine: D });
    assert.equal(rc.ok, false); assert.equal(rc.code, TR.CODES.engine); assert.deepEqual(rc.builds, [BB]); assert.match(rc.message, /mixing engine builds only where resultCompatibleWith allows it/);
    assert.equal((await TR.createRunner({ store: w.store }).resume('mix2', { engine: C })).code, TR.CODES.engine, 'C cannot reuse the starting build either');
    // the store applies the same rule on put: nothing is written
    const st = path.join(w.base, 'x.state'); fs.writeFileSync(st, 'state');
    const before = fs.readdirSync(path.join(w.dir, 'entries')).length;
    const p = await w.store.put({ specText: SPEC.shared, deals: 4000, engine: C, statePath: st, history: [SS.segmentOf(0, 0, 2000, A), SS.segmentOf(1, 2000, 4000, C)] });
    assert.equal(p.ok, false); assert.equal(p.code, SS.CODES.mixedBuilds); assert.deepEqual(p.builds, [BA]);
    assert.equal(fs.readdirSync(path.join(w.dir, 'entries')).length, before, 'nothing stored'); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []);
    // an engine that does not list the training verb cannot continue a state
    const noLoad = fakeEngine(BA, [], { has: (n) => n !== 'train' });
    const s1 = await train(w, A, SPEC.deal8, 4000);
    const ref = await TR.createRunner({ store: w.store }).start({ engine: noLoad, specText: SPEC.deal8, deals: 8000, chunkDeals: 4000, threads: 1, memMiB: 512, fromEntry: s1.key });
    assert.equal(ref.ok, false); assert.equal(ref.code, 'engine-feature-missing');
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ crash windows
test('M6.6 P crash recovery: a crash at every step of the chunk commit order resumes from the checkpoint run.json names; every other file is removed; == uninterrupted', { timeout: 120000 }, async () => {
  const w = world();
  try {
    const A = fakeEngine(BA), ref = await (async () => { const w2 = world(); try { return (await train(w2, A, SPEC.deal8, 12000)).stateSha256; } finally { w2.done(); } })();
    // a second paused run gives a COMPLETE later checkpoint file to plant (the state after 8000 deals)
    const wl = world(); let later;
    try {
      await pausedRun(wl, A, SPEC.deal8, 12000, 8000, 'later');
      later = fs.readFileSync(path.join(wl.dir, 'runs', 'later', 'checkpoint-8000.state'));
    } finally { wl.done(); }
    const windows = {
      'mwcli output in work/ (before the move)': (d) => { fs.mkdirSync(path.join(d, 'work', 'job-x'), { recursive: true }); fs.writeFileSync(path.join(d, 'work', 'job-x', 'state.state'), later.subarray(0, 100)); },
      'moved to .tmp (before the rename)': (d) => fs.writeFileSync(path.join(d, 'checkpoint-8000.state.tmp'), later),
      'renamed, run.json not yet updated (a COMPLETE file run.json does not name)': (d) => fs.writeFileSync(path.join(d, 'checkpoint-8000.state'), later),
      'run.json updated, the older checkpoint not yet removed': null,   // built below
      'a torn temporary file of an atomic run.json write': (d) => fs.writeFileSync(path.join(d, 'run.json.tmp-1-abc'), '{"format":"eightmax-tra'),
    };
    for (const [name, plant] of Object.entries(windows)) {
      const id = 'w' + Object.keys(windows).indexOf(name);
      await pausedRun(w, A, SPEC.deal8, 12000, 4000, id);
      const d = path.join(w.dir, 'runs', id), rf = path.join(d, 'run.json'), run = JSON.parse(fs.readFileSync(rf, 'utf8'));
      if (plant) plant(d);
      else {   // run.json names checkpoint-8000 (complete, hashed), checkpoint-4000 still on disk
        fs.writeFileSync(path.join(d, 'checkpoint-8000.state'), later);
        run.checkpoint = { file: 'checkpoint-8000.state', deals: 8000, sha256: sha(later), bytes: later.length }; run.dealsDone = 8000;
        run.chunks.push(Object.assign({}, run.chunks[0], { index: 2, totalDeals: 8000, stateSha256: sha(later), stateBytes: later.length }));
      }
      run.status = 'running'; run.owner = { pid: deadPid(), start: null, token: 'crashed' }; fs.writeFileSync(rf, JSON.stringify(run));
      const rn = TR.createRunner({ store: w.store });
      assert.equal(rn.list().find((x) => x.runId === id).status, 'interrupted', name);
      const h = await rn.resume(id, { engine: A }); assert.equal(h.ok, true, name + ': ' + JSON.stringify(h));
      const r = await h.done;
      assert.equal(r.status, 'completed', name); assert.equal(r.stateSha256, ref, name + ': recovered == uninterrupted');
      // the recovery record lists what was swept (read before completion removed the run: from the stored entry's chunks)
      const e = (await w.store.get(r.key, { readOnly: true })).entry;
      assert.equal(e.history[e.history.length - 1].toDeals, 12000, name);
      SS.createStore({ dir: w.dir }).remove(r.key);
    }
    // a checkpoint that does not hash as run.json says is never trusted (refused; discard removes the run)
    await pausedRun(w, A, SPEC.deal8, 12000, 4000, 'bad');
    const cpf = path.join(w.dir, 'runs', 'bad', 'checkpoint-4000.state'), b = fs.readFileSync(cpf); b[b.length - 1] ^= 1; fs.writeFileSync(cpf, b);
    const rb = await TR.createRunner({ store: w.store }).resume('bad', { engine: A });
    assert.equal(rb.ok, false); assert.equal(rb.code, TR.CODES.checkpoint);
    assert.equal(TR.createRunner({ store: w.store }).discard('bad').ok, true);
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ compare, show (API + CLI)
test('M6.6 P compare: API and CLI (show, compare) are read-only; relation names a recorded intermediate state; the service and the panel rows use the same API', async () => {
  const w = world();
  try {
    const A = fakeEngine(BA), B = fakeEngine(BB, [BA]);
    const a = await train(w, A, SPEC.shared, 4000, 2000);
    const b = await train(w, A, SPEC.shared, 8000, 2000, { fromEntry: a.key });   // continued from a
    const c = await train(w, A, SPEC.shared, 6000, 2000);                         // its chunk states include 4000 = a
    const d = await train(w, B, SPEC.philox, 2000);
    const lu0 = JSON.stringify(w.store.list().entries.map((x) => [x.key, x.lastUsed, x.useSeq]));
    const ab = await w.store.compare(a.key, b.key); assert.equal(ab.ok, true); assert.equal(ab.relation, 'a-is-intermediate-of-b'); assert.deepEqual(ab.keyFieldsDiffering, ['deals']);
    assert.equal(ab.a.history.length, 1); assert.equal(ab.b.history.length, 2); assert.equal(ab.sameSpec, true); assert.equal(ab.statesIdentical, false);
    assert.equal((await w.store.compare(c.key, a.key)).relation, 'b-is-intermediate-of-a');
    assert.equal((await w.store.compare(a.key, a.key)).relation, 'same-state');
    const ad = await w.store.compare(a.key, d.key); assert.equal(ad.relation, 'unrelated'); assert.ok(ad.keyFieldsDiffering.includes('engineBuild'));
    assert.equal(JSON.stringify(w.store.list().entries.map((x) => [x.key, x.lastUsed, x.useSeq])), lu0, 'compare touches no entry');
    // a tampered side is reported and NOT removed (read-only)
    fs.appendFileSync(path.join(w.dir, 'entries', d.key, 'state.bin'), 'x');
    const bad = await w.store.compare(a.key, d.key); assert.equal(bad.b.ok, false); assert.equal(bad.b.code, SS.CODES.corrupt); assert.equal(bad.relation, null);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', d.key)), 'still on disk');
    // panel rows
    const rows = V.storeCompareRows(ab).rows, rel = rows.find((r) => r[0] === 'Relation'), hist = rows.find((r) => r[0] === 'Training history');
    assert.equal(rel[1], 'A is a recorded intermediate state of B'); assert.match(hist[2], /^0\.\.4000 trained by 536fa4e0000000aa; 4000\.\.8000 continued by 536fa4e0000000aa$/);
    // CLI
    const io = () => { const o = { out: '', err: '' }; return Object.assign(o, { io: { out: (t) => { o.out += t; }, err: (t) => { o.err += t; }, engine: A, appRoot: ROOT } }); };
    let x = io(); assert.equal(await CLI.main(['compare', a.key, b.key, '--store', w.dir], x.io), 0); assert.match(x.out, /relation: a-is-intermediate-of-b/); assert.match(x.out, /segment 1: 4000\.\.8000 \(4000 deals\) continued by build 536fa4e0000000aa/);
    x = io(); assert.equal(await CLI.main(['compare', a.key, d.key, '--store', w.dir], x.io), 1); assert.match(x.out, /FAILED its check: cache-corrupt/);
    x = io(); assert.equal(await CLI.main(['show', b.key, '--store', w.dir, '--json'], x.io), 0); const sj = JSON.parse(x.out); assert.equal(sj.history.length, 2); assert.equal(sj.resumed.fromKey, a.key);
    x = io(); assert.equal(await CLI.main(['show', '00'.repeat(32), '--store', w.dir], x.io), 1); assert.match(x.out, /cache-miss/);
    x = io(); assert.equal(await CLI.main(['compare', a.key, '--store', w.dir], x.io), 2);
    x = io(); assert.equal(await CLI.main(['list', '--store', w.dir], x.io), 0); assert.match(x.out, /2 segment\(s\), build\(s\) 536fa4e0000000aa/);
    // service: POST store/compare answers from the store API (relation and histories included)
    const SV = require('../analysis/service-0370m65.cjs');
    assert.match(fs.readFileSync(path.join(ROOT, 'analysis', 'service-0370m65.cjs'), 'utf8'), /const c = await S\.compare\(x\.a, x\.b, \{ engine: e \|\| undefined \}\);/);
    assert.equal(typeof SV.createJobs65, 'function');
  } finally { w.done(); }
});

test('M6.6 P review fix: verify keeps an intact entry whose key build is reusable (as get); a history that disagrees with entry.json is corrupt', async () => {
  const w = world();
  try {
    const A = fakeEngine(BA), B = fakeEngine(BB, [BA]), C = fakeEngine(BC, [BB]), Z = fakeEngine('536fa4e0000000ee');
    await pausedRun(w, A, SPEC.shared, 6000, 2000, 'v');
    const r = await (await TR.createRunner({ store: w.store }).resume('v', { engine: B })).done; assert.equal(r.status, 'completed', JSON.stringify(r));
    // finding 8: C reuses the key build BB but not the history build BA -> reported, KEPT (get does the same)
    const vC = await w.store.verify({ engine: C });
    assert.deepEqual(vC.removed, []); assert.equal(vC.kept.length, 1); assert.equal(vC.kept[0].key, r.key); assert.equal(vC.kept[0].code, SS.CODES.incompatible);
    assert.match(vC.kept[0].message, /key build is reusable: kept/); assert.ok(fs.existsSync(path.join(w.dir, 'entries', r.key)));
    assert.deepEqual((await w.store.verify({ engine: B })).good, [r.key]);
    // a key build the engine cannot reuse is removed, as in Milestone 6.5
    const vZ = await w.store.verify({ engine: Z }); assert.deepEqual(vZ.removed.map((x) => [x.key, x.code]), [[r.key, SS.CODES.incompatible]]);
    // finding 9: a structurally valid history that disagrees with entry.json makes the entry corrupt
    const r2 = await (await TR.createRunner({ store: w.store }).start({ engine: A, specText: SPEC.philox, deals: 6000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'v2' })).done;
    assert.equal(r2.status, 'completed', JSON.stringify(r2));
    const ef2 = path.join(w.dir, 'entries', r2.key, 'entry.json'), good = JSON.parse(fs.readFileSync(ef2, 'utf8'));
    assert.deepEqual((await w.store.verify({ keys: [r2.key] })).good, [r2.key], 'untampered entry is intact');
    const tamper = async (f, re) => {
      const e = JSON.parse(JSON.stringify(good)); f(e); fs.writeFileSync(ef2, JSON.stringify(e));
      const g = await w.store.get(r2.key, { readOnly: true }); assert.equal(g.code, SS.CODES.corrupt, re.source); assert.match(g.message, re);
      fs.writeFileSync(ef2, JSON.stringify(good));
    };
    await tamper((e) => { e.mixedBuilds = true; }, /mixedBuilds is true, the segments name 1 build/);
    await tamper((e) => { e.history[0].engineBuild = BB; e.history[0].compatibility = 'same build'; }, /the last segment was trained by 536fa4e0000000bb, the state is keyed to build 536fa4e0000000aa/);
    await tamper((e) => { e.chunks.chunks[1].engineBuild = BB; }, /chunk 2 \(4000 deals\) was trained by 536fa4e0000000bb, its segment names 536fa4e0000000aa/);
    // dropping a foreign build from a mixed entry's history (one segment of the key build) is caught by its chunks
    assert.deepEqual(SS.historyConsistency({ keyFields: { engineBuild: BB }, mixedBuilds: false, history: [SS.segmentOf(0, 0, 6000, { build: BB })],
      chunks: { chunks: [{ totalDeals: 2000, engineBuild: BA }, { totalDeals: 4000, engineBuild: BB }, { totalDeals: 6000, engineBuild: BB }] } }), ['chunk 1 (2000 deals) was trained by 536fa4e0000000aa, its segment names 536fa4e0000000bb']);
  } finally { w.done(); }
});

test('M6.6 P export / import keep the training history; prune --incompatible judges every build of an entry', async () => {
  const w = world(), w2 = world();
  try {
    const A = fakeEngine(BA), B = fakeEngine(BB, [BA]), C = fakeEngine(BC, [BB]);
    await pausedRun(w, A, SPEC.shared, 4000, 2000, 'm');
    const r = await (await TR.createRunner({ store: w.store }).resume('m', { engine: B })).done;
    const out = path.join(w.base, 'b.emstore'), ex = await w.store.exportBundle(out); assert.equal(ex.ok, true, JSON.stringify(ex));
    const im = await w2.store.importBundle(out, { engine: C }); assert.equal(im.ok, true); assert.deepEqual(im.imported, []); assert.equal(im.skipped[0].key, r.key, 'C cannot reuse BA: skipped');
    const im2 = await w2.store.importBundle(out, { engine: B }); assert.deepEqual(im2.imported, [r.key]);
    const e = (await w2.store.get(r.key, { readOnly: true })).entry; assert.equal(e.history.length, 2); assert.equal(e.mixedBuilds, true);
    const p = w2.store.prune({ incompatibleWith: [C] }); assert.deepEqual(p.removed.map((x) => x.key), [r.key]); assert.match(p.removed[0].reason, /536fa4e0000000bb, 536fa4e0000000aa/);
  } finally { w.done(); w2.done(); }
});

test('M6.6 P isolation: the store, the runner and the store CLI start no process; ASCII; no GTO claim', () => {
  for (const f of ['analysis/strategy-store.cjs', 'analysis/training-runner.cjs', 'tools/strategy-store-0370m65.cjs', 'tools/hu-cfg-export-0370m66.cjs']) {
    const c = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/child_process|worker_threads/.test(c), f + ' starts no process');
    assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(c), f + ' is ASCII');
    assert.ok(!/GTO[- ]accura|% GTO|optimal play guaranteed/i.test(c), f);
  }
});

// ------------------------------------------------------------------------------------------------ REAL engines
const absEnv = (k) => (process.env[k] && path.isAbsolute(process.env[k]) && fs.existsSync(process.env[k]) ? process.env[k] : null);
const M36 = absEnv('EIGHTMAX_M65_MWCLI'), M37 = absEnv('EIGHTMAX_M66_MWCLI_537');
const LINUX = process.platform === 'linux';
const NO36 = M36 && LINUX ? false : 'EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path)';
const NO37 = M37 && LINUX ? false : 'EIGHTMAX_M66_MWCLI_537 is not set to an EightMax 5.37 Linux mwcli (absolute path)';
const NOWIN = process.platform === 'win32' ? false : 'the bundled Windows engines (5.37, 5.36, 5.35, 5.1 rollback) run on Windows only (Windows CI)';
const EVIDENCE = { format: 'eightmax-store-resume-evidence', version: 1, tool: 'tests/strategy-store-0370m66.test.cjs', platform: process.platform + '-' + process.arch,
  note: 'cross: the 5.36 -> 5.37 continuation is ACCEPTED only because the 5.37 program claims 7f8469d8a33cab7f in resultCompatibleWith; that acceptance is provisional until the claim is proven (package T compatibility suite) and repeated with a committed 5.37 build. The equal state bytes are measured.',
  engines: [], cases: [], cross: [] };
function saveEvidence() { const f = process.env.EIGHTMAX_M66_STORE_EVIDENCE; if (f && path.isAbsolute(f)) fs.writeFileSync(f, JSON.stringify(EVIDENCE, null, 1) + '\n'); }
async function devEngine(program, base) {
  fs.mkdirSync(path.join(base, 'data'), { recursive: true }); fs.mkdirSync(path.join(base, 'mwork'), { recursive: true });
  const m = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: path.join(base, 'mwork'), env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: shaFile(program) }, buildIdTimeoutMs: 15000, capabilitiesTimeoutMs: 15000 });
  const c = await m.current({}); assert.equal(c.ok, true, JSON.stringify(c)); assert.equal(c.engine.identityVerified, true);
  return c.engine;
}
async function trustedEngine(id, base) {
  fs.mkdirSync(path.join(base, 'data'), { recursive: true }); fs.mkdirSync(path.join(base, 'mwork'), { recursive: true });
  const m = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: path.join(base, 'mwork'), env: {}, buildIdTimeoutMs: 30000, capabilitiesTimeoutMs: 30000 });
  const v = await m.verify(id); assert.equal(v.ok, true, id + ': ' + JSON.stringify(v).slice(0, 400));
  return v.engine;
}
/** The cases an engine can train (by its capabilities: deal streams, philox64 training streams, postflop roots). */
function casesFor(e) {
  const has = (n) => typeof e.has === 'function' && e.has(n), out = [{ spec: 'pre', deals: 30000, chunk: 10000, small: 10000 }];
  if (has('postflopRoot')) out.push({ spec: 'shared', deals: 30000, chunk: 10000, small: 10000 });
  if (has('postflopRoot') && has('philox64')) out.push({ spec: 'philox', deals: 30000, chunk: 10000, small: 10000 });
  if (has('dealStreams')) out.push({ spec: 'deal8', deals: 24000, chunk: 8000, small: 8000 });
  return out;
}
/** Every equality of one engine and case; returns the evidence row (asserted by the caller). */
async function proveCase(e, c, base) {
  const mem = 1024, st = (x) => SS.createStore({ dir: path.join(base, 's-' + c.spec + '-' + x) });
  const T = async (store, deals, chunk, extra) => { const h = await TR.createRunner({ store }).start(Object.assign({ engine: e, specText: SPEC[c.spec], deals, chunkDeals: chunk, threads: 1, memMiB: mem }, extra || {})); assert.equal(h.ok, true, JSON.stringify(h)); return h.done; };
  const row = { engine: e.engineId, build: e.build, case: c.spec, spec: path.basename(SPECFILE[c.spec]), specSha256: sha(SPEC[c.spec]), totalDeals: c.deals, chunkDeals: c.chunk, threads: 1, memMiB: mem };
  const one = await T(st('one'), c.deals, c.deals); assert.equal(one.status, 'completed', JSON.stringify(one)); row.uninterrupted = one.stateSha256; row.stateBytes = one.stateBytes;
  row.chunked = (await T(st('chunk'), c.deals, c.chunk)).stateSha256;
  const sp = st('pause'), rn = TR.createRunner({ store: sp });
  const h = await rn.start({ engine: e, specText: SPEC[c.spec], deals: c.deals, chunkDeals: c.chunk, threads: 1, memMiB: mem, runId: 'p', onProgress: (p) => { if (p.event === 'chunk') h.pause(); } });
  const pr = await h.done; assert.equal(pr.status, 'paused'); row.pausedAtDeals = pr.dealsDone;
  row.pausedResumed = (await (await TR.createRunner({ store: sp }).resume('p', { engine: e })).done).stateSha256;
  const ss = st('entry'), small = await T(ss, c.small, c.small); row.smallEntry = small.stateSha256;
  const cont = await T(ss, c.deals, c.chunk, { fromEntry: small.key }); row.storeContinued = cont.stateSha256;
  const ce = (await ss.get(cont.key, { readOnly: true })).entry; row.continuedHistory = ce.history.map((g) => [g.fromDeals, g.toDeals, g.how, g.engineBuild]);
  // review finding 12: paused after chunk 1 (1 thread) and resumed with 2 threads (at most 2 solver threads on this machine). As in 6.5
  // (P-5) the check is meaningful only where mwcli really used 2 threads (deal streams); a shared action stream trains on one thread
  const s2 = st('thr'), h2 = await TR.createRunner({ store: s2 }).start({ engine: e, specText: SPEC[c.spec], deals: c.deals, chunkDeals: c.chunk, threads: 1, memMiB: mem, runId: 't', onProgress: (p) => { if (p.event === 'chunk') h2.pause(); } });
  assert.equal((await h2.done).status, 'paused');
  const r2 = await (await TR.createRunner({ store: s2 }).resume('t', { engine: e, threads: 2 })).done;
  row.resumedWith2Threads = r2.stateSha256; row.threadsUsedAfterResume = r2.chunks[r2.chunks.length - 1].threadsUsed;
  row.threadCheck = row.threadsUsedAfterResume >= 2 ? 'meaningful: the resumed chunks used ' + row.threadsUsedAfterResume + ' threads' : 'trivial: mwcli used ' + row.threadsUsedAfterResume + ' thread (shared action stream)';
  for (const k of ['chunked', 'pausedResumed', 'storeContinued', 'resumedWith2Threads']) row[k + 'Identical'] = row[k] === row.uninterrupted;
  return row;
}
/** Kills a child Workbench process (the store-run-child fixture) mid-training and resumes the run here: == uninterrupted. */
async function proveCrash(e, base, spec, deals, chunk) {
  const dir = path.join(base, 'crash-' + spec), ref = await (async () => { const s = SS.createStore({ dir: path.join(base, 'crash-ref-' + spec) }); const h = await TR.createRunner({ store: s }).start({ engine: e, specText: SPEC[spec], deals, chunkDeals: deals, threads: 1, memMiB: 512 }); return (await h.done).stateSha256; })();
  const child = cp.spawn(process.execPath, [CHILD, dir, SPECFILE[spec], String(deals), String(chunk), 'crash', e.program], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; child.stdout.on('data', (b) => { out += b; }); child.stderr.on('data', (b) => { out += b; });
  for (let i = 0; i < 2400 && !/"event":"chunk","runId"/.test(out); i++) await delay(50);
  assert.match(out, /"event":"chunk"/, out.slice(0, 300));
  await delay(300);
  const k = await MB.killTree(child); await new Promise((r) => (child.exitCode !== null || child.signalCode !== null ? r() : child.on('exit', r)));
  const store = SS.createStore({ dir }), runner = TR.createRunner({ store }), l = runner.list();
  assert.equal(l[0].status, 'interrupted');
  const h = await runner.resume('crash', { engine: e }); assert.equal(h.ok, true, JSON.stringify(h)); const r = await h.done;
  return { spec, totalDeals: deals, chunkDeals: chunk, killedAfterDeals: l[0].dealsDone, leftoverPids: k.leftoverPids.length, uninterrupted: ref, recovered: r.stateSha256, identical: r.stateSha256 === ref };
}
async function proveEngine(t, e, base) {
  // review finding 5: where the program comes from is stated by the runner (EIGHTMAX_M66_PROVENANCE_<build>, free text; e.g. "local
  // uncommitted work-tree build" or "CI build of commit <sha>"), never measured here; resultCompatibleWith is the ENGINE'S CLAIM (its
  // capabilities), which this test uses but does not prove (design 8.1: package T's compatibility suite proves it)
  const prov = process.env['EIGHTMAX_M66_PROVENANCE_' + e.build];
  EVIDENCE.engines.push({ engineId: e.engineId, version: e.engineVersion, build: e.build, programSha256: e.programSha256, resultCompatibleWith: e.resultCompatibleWith.slice(),
    provenance: prov ? { statement: String(prov).slice(0, 300), source: 'stated by the runner (EIGHTMAX_M66_PROVENANCE_' + e.build + '), not measured' } : { statement: null, source: 'not stated by the runner: unknown' },
    resultCompatibleWithBasis: 'claimed by the engine (capabilities); used here, NOT proven by this test (design 8.1: the compatibility suite of package T proves it)' });
  for (const c of casesFor(e)) {
    const row = await proveCase(e, c, base); EVIDENCE.cases.push(row); saveEvidence();
    t.diagnostic(e.build + ' ' + c.spec + ': uninterrupted ' + row.uninterrupted.slice(0, 16) + ', chunked ' + row.chunkedIdentical + ', paused+resumed ' + row.pausedResumedIdentical + ', store-continued ' + row.storeContinuedIdentical + ', resumed with 2 threads ' + row.resumedWith2ThreadsIdentical + ' (' + row.threadCheck + ')');
    assert.equal(row.chunked, row.uninterrupted, c.spec + ' chunked'); assert.equal(row.pausedResumed, row.uninterrupted, c.spec + ' paused + resumed'); assert.equal(row.storeContinued, row.uninterrupted, c.spec + ' store-continued');
    assert.equal(row.resumedWith2Threads, row.uninterrupted, c.spec + ' resumed with 2 threads');
    if (c.spec === 'deal8' && os.cpus().length >= 2) assert.ok(row.threadsUsedAfterResume >= 2, 'deal streams: the resumed chunks really used 2 threads (' + row.threadsUsedAfterResume + ')');
    assert.deepEqual(row.continuedHistory, [[0, c.small, 'trained', e.build], [c.small, c.deals, 'continued', e.build]]);
  }
  const cr = await proveCrash(e, base, 'pre', 400000, 100000); cr.engine = e.engineId; cr.build = e.build; EVIDENCE.cases.push(Object.assign({ kind: 'crash' }, cr)); saveEvidence();
  t.diagnostic(e.build + ' crash: killed after ' + cr.killedAfterDeals + ' deals, recovered == uninterrupted: ' + cr.identical);
  assert.equal(cr.recovered, cr.uninterrupted, 'killed + recovered == uninterrupted');
}

test('M6.6 P REAL 5.36: chunked, paused + resumed, store-continued and killed + recovered == uninterrupted (state bytes)', { skip: NO36, timeout: 900000 }, async (t) => {
  const base = tmp('m66-real36-');
  try { await proveEngine(t, await devEngine(M36, base), base); } finally { rm(base); }
});
test('M6.6 P REAL 5.37: chunked, paused + resumed, store-continued and killed + recovered == uninterrupted (state bytes)', { skip: NO37, timeout: 900000 }, async (t) => {
  const base = tmp('m66-real37-');
  try { await proveEngine(t, await devEngine(M37, base), base); } finally { rm(base); }
});
test('M6.6 P REAL 5.36 + 5.37: a 5.36 run continued by 5.37 == 5.36 uninterrupted, stored with both builds; 5.36 cannot continue a 5.37 run (refused)', { skip: NO36 || NO37, timeout: 600000 }, async (t) => {
  const base = tmp('m66-real3637-');
  try {
    const e36 = await devEngine(M36, path.join(base, 'e36')), e37 = await devEngine(M37, path.join(base, 'e37'));
    assert.ok(e37.canReuse(e36.build), '5.37 lists the 5.36 build'); assert.equal(e36.canReuse(e37.build), false);
    for (const spec of ['pre', 'deal8']) {
      const s = SS.createStore({ dir: path.join(base, 'x-' + spec) }), ref = SS.createStore({ dir: path.join(base, 'r-' + spec) });
      const D = spec === 'deal8' ? 24000 : 30000, C = spec === 'deal8' ? 8000 : 10000;
      const u36 = await (await TR.createRunner({ store: ref }).start({ engine: e36, specText: SPEC[spec], deals: D, chunkDeals: D, threads: 1, memMiB: 1024 })).done;
      const u37 = await (await TR.createRunner({ store: ref }).start({ engine: e37, specText: SPEC[spec], deals: D, chunkDeals: D, threads: 1, memMiB: 1024 })).done;
      const rn = TR.createRunner({ store: s });
      const h = await rn.start({ engine: e36, specText: SPEC[spec], deals: D, chunkDeals: C, threads: 1, memMiB: 1024, runId: 'x', onProgress: (p) => { if (p.event === 'chunk') h.pause(); } });
      await h.done;
      const r = await (await TR.createRunner({ store: s }).resume('x', { engine: e37 })).done;
      const e = (await s.get(r.key, { readOnly: true })).entry;
      // the reverse: a run continued by 5.37 is not continued by 5.36
      const h2 = await TR.createRunner({ store: s }).start({ engine: e37, specText: SPEC[spec], deals: D, chunkDeals: C, threads: 1, memMiB: 1024, runId: 'y', onProgress: (p) => { if (p.event === 'chunk') h2.pause(); } });
      await h2.done;
      const rev = await TR.createRunner({ store: s }).resume('y', { engine: e36 });
      const row = { spec, totalDeals: D, chunkDeals: C, build536: e36.build, build537: e37.build, uninterrupted536: u36.stateSha256, uninterrupted537: u37.stateSha256, mixed536then537: r.stateSha256,
        history: e.history.map((g) => [g.fromDeals, g.toDeals, g.engineBuild, g.compatibility]), mixedBuilds: e.mixedBuilds, reverseRefused: rev.ok === false ? rev.code : 'NOT refused' };
      EVIDENCE.cross.push(row); saveEvidence();
      t.diagnostic(spec + ': 5.36 ' + u36.stateSha256.slice(0, 16) + ', 5.37 ' + u37.stateSha256.slice(0, 16) + ', 5.36->5.37 ' + r.stateSha256.slice(0, 16) + ', reverse ' + row.reverseRefused);
      assert.equal(u37.stateSha256, u36.stateSha256, spec + ': 5.37 uninterrupted == 5.36 uninterrupted (design 0.4)');
      assert.equal(r.stateSha256, u36.stateSha256, spec + ': 5.36 chunk + 5.37 chunks == 5.36 uninterrupted');
      assert.equal(e.mixedBuilds, true); assert.deepEqual(e.history.map((g) => g.engineBuild), [e36.build, e37.build]);
      assert.equal(rev.ok, false); assert.equal(rev.code, TR.CODES.engine);
    }
  } finally { rm(base); }
});
test('M6.6 P REAL Windows: the bundled 5.37, 5.36, 5.35 and 5.1 rollback engines - chunked, paused + resumed, store-continued, killed + recovered == uninterrupted', { skip: NOWIN, timeout: 1800000 }, async (t) => {
  const base = tmp('m66-realwin-');
  try {
    for (const id of ['eightmax-5.37', 'eightmax-5.36', 'eightmax-5.35', 'eightmax-5.1-rollback']) {   // package R-W1: 5.37 bundled
      const e = await trustedEngine(id, path.join(base, id));
      await t.test(id, async (tt) => { await proveEngine(tt, e, path.join(base, id)); });
    }
  } finally { rm(base); }
});

// ------------------------------------------------------------------------------------------------ Windows endurance round e4: failed removals
// Windows endurance round e4 (run 49940381417): one entry folder stayed under entries/ after a failed rename in get()'s corrupt removal,
// and its index record was dropped (238 findings of 'caches and the store within their limits'). These tests run the Windows path on any
// system through createStore({platform: 'win32', rename, removeRetryDelaysMs}) (docs/STRATEGY-STORE-0.37.0-M6.6.md).
const E4_DELAYS = [0, 0, 0];
/** A rename that throws `code` for the moves of an entry folder to trash/ while fail(key, nth try of that key) says so. */
function e4Rename(fail, code) {
  const tries = new Map(), calls = [];
  const fn = (from, to) => {
    const k = path.basename(from), toTrash = path.basename(path.dirname(from)) === 'entries' && path.basename(path.dirname(to)) === 'trash';
    calls.push({ key: k, toTrash });
    if (toTrash) { const n = (tries.get(k) || 0) + 1; tries.set(k, n); if (fail(k, n)) { const e = new Error((code || 'EPERM') + ': operation not permitted, rename'); e.code = code || 'EPERM'; throw e; } }
    return fs.renameSync(from, to);
  };
  return { fn, calls, tries };
}
function e4World(rename, extra) {
  const base = tmp('m66-store-e4-'), dir = path.join(base, 'store');
  const store = SS.createStore(Object.assign({ dir, platform: 'win32', rename, removeRetryDelaysMs: E4_DELAYS }, extra || {}));
  return { base, dir, store, done: () => rm(base) };
}
/** Puts a state of `deals` deals (random bytes) for engine A. */
let e4Seq = 0;
async function e4Put(w, deals, extra) {
  const f = path.join(w.base, 'state-' + (++e4Seq) + '.bin'); fs.writeFileSync(f, crypto.randomBytes(2048));
  const p = await w.store.put(Object.assign({ specText: SPEC.shared, deals, engine: fakeEngine(BA), statePath: f, move: false }, extra || {}));
  return p;
}
const e4Dirs = (w) => fs.readdirSync(path.join(w.dir, 'entries')).filter((n) => /^[0-9a-f]{64}$/.test(n)).sort();
const e4Listed = (w) => w.store.list().entries.map((e) => e.key).sort();
/** The invariant: every entry folder has an index record and every record a folder. */
function e4Invariant(w, what) { assert.deepEqual(e4Dirs(w), e4Listed(w), 'entry folders == index records (' + (what || '') + ')'); }
function e4Corrupt(w, key) { const f = path.join(w.dir, 'entries', key, 'state.bin'), fd = fs.openSync(f, 'r+'); try { fs.writeSync(fd, Buffer.alloc(64, 0x5a), 0, 64, 0); } finally { fs.closeSync(fd); } }

test('M6.6 P e4: get() of a corrupted entry whose folder rename always fails (win32 EPERM): removed false, removeCode, the record is KEPT', async () => {
  const R = e4Rename(() => true), w = e4World(R.fn);
  try {
    const p = await e4Put(w, 1000); assert.equal(p.ok, true, p.message);
    e4Corrupt(w, p.key);
    const g = await w.store.get(p.key, { engine: fakeEngine(BA) });
    assert.equal(g.ok, false); assert.equal(g.code, SS.CODES.corrupt); assert.equal(g.removed, false); assert.equal(g.removeCode, 'EPERM');
    assert.equal(g.removeRetries, E4_DELAYS.length, 'every retry was made'); assert.equal(R.tries.get(p.key), E4_DELAYS.length + 1);
    assert.match(g.message, /not removed: EPERM; a later get or Verify removes it/);
    assert.ok(e4Listed(w).includes(p.key), 'the entry keeps its index record'); e4Invariant(w, 'after the failed removal');
    // once the folder can be moved, a later get removes it (and its record)
    const w2 = SS.createStore({ dir: w.dir, platform: 'win32', removeRetryDelaysMs: E4_DELAYS });
    const g2 = await w2.get(p.key, { engine: fakeEngine(BA) }); assert.equal(g2.removed, true); assert.deepEqual(e4Dirs(w), []); e4Invariant(w, 'after the later get');
  } finally { w.done(); }
});

test('M6.6 P e4: a win32 sharing error that clears (EPERM twice, then the rename works) is retried: the entry is removed, retries 2', async () => {
  for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
    const R = e4Rename((k, n) => n <= 2, code), w = e4World(R.fn);
    try {
      const p = await e4Put(w, 1000); e4Corrupt(w, p.key);
      const g = await w.store.get(p.key, { engine: fakeEngine(BA) });
      assert.equal(g.removed, true, code + ': ' + g.message); assert.equal(g.removeRetries, 2); assert.equal(g.removeCode, undefined);
      assert.deepEqual(e4Dirs(w), []); e4Invariant(w, code);
    } finally { w.done(); }
  }
});

test('M6.6 P e4: the retry is for win32 sharing errors only - EPERM on linux and EINVAL on win32 fail at once; the record is kept', async () => {
  const cases = [['linux', 'EPERM'], ['win32', 'EINVAL'], ['darwin', 'EBUSY']];
  for (const [platform, code] of cases) {
    const R = e4Rename(() => true, code), w = e4World(R.fn, { platform });
    try {
      const p = await e4Put(w, 1000); e4Corrupt(w, p.key);
      const g = await w.store.get(p.key, { engine: fakeEngine(BA) });
      assert.equal(R.tries.get(p.key), 1, platform + ' ' + code + ': one try, no retry'); assert.equal(g.removed, false); assert.equal(g.removeCode, code); assert.equal(g.removeRetries, undefined);
      assert.ok(e4Listed(w).includes(p.key)); e4Invariant(w, platform + ' ' + code);
    } finally { w.done(); }
  }
});

test('M6.6 P e4: enforce at put - the LRU entry cannot be removed: it stays indexed (notRemoved), the next LRU entry is evicted, the folders stay within maxEntries', async () => {
  let lru = null; const R = e4Rename((k) => k === lru), w = e4World(R.fn);
  try {
    w.store.setLimits({ maxEntries: 4 });
    const k = []; for (const d of [1000, 2000, 3000, 4000]) { const p = await e4Put(w, d); assert.equal(p.ok, true); k.push(p.key); }
    lru = k[0];
    const p5 = await e4Put(w, 5000);
    assert.equal(p5.ok, true, p5.message);
    assert.deepEqual(p5.evicted.map((x) => x.key), [k[1]], 'the next least recently used entry is evicted instead');
    assert.deepEqual(p5.notRemoved.map((x) => [x.key, x.code, x.retries]), [[k[0], 'EPERM', E4_DELAYS.length]]);
    assert.equal(p5.overLimit, false);
    assert.equal(e4Dirs(w).length, 4, 'four entry folders'); assert.ok(e4Dirs(w).includes(k[0])); e4Invariant(w, 'after the put');
  } finally { w.done(); }
});

test('M6.6 P e4: enforce when no candidate can be removed - overLimit true, notRemoved lists every candidate, folders == index records', async () => {
  let failAll = false; const R = e4Rename(() => failAll), w = e4World(R.fn);
  try {
    w.store.setLimits({ maxEntries: 4 });
    const k = []; for (const d of [1000, 2000, 3000, 4000]) k.push((await e4Put(w, d)).key);
    failAll = true;
    const p5 = await e4Put(w, 5000);
    assert.equal(p5.ok, true); assert.deepEqual(p5.evicted, []); assert.equal(p5.overLimit, true, 'honestly over the limit');
    assert.deepEqual(p5.notRemoved.map((x) => x.key).sort(), k.slice().sort(), 'every candidate tried (the new entry is protected)');
    assert.equal(e4Dirs(w).length, 5); e4Invariant(w, 'over the limit');
    // prune reports the same honestly
    const pr = w.store.prune({ maxEntries: 4 }); assert.equal(pr.ok, true); assert.equal(pr.overLimit, true); assert.equal(pr.entries, 5); assert.equal(pr.notRemoved.length, 5);
    // once the folders can be moved, the next put evicts down to the limit
    failAll = false; const p6 = await e4Put(w, 6000); assert.equal(p6.overLimit, false); assert.equal(e4Dirs(w).length, 4); e4Invariant(w, 'after the injection is lifted');
  } finally { w.done(); }
});

test('M6.6 P e4: replay of the endurance cycle (train-interrupt put + train-corrupt get of the LRU entry) - one failed removal leaves no unindexed folder', async () => {
  // where: 'get' (the e4 trigger: train-corrupt's get fails once), 'evict' (an eviction of a train-interrupt put fails once), 'always'
  // (the victim's folder cannot be moved for two cycles: it stays indexed; the next get removes it once the folder can be moved)
  for (const where of ['get', 'evict', 'always']) {
    const st = { on: false, key: null, left: 0 }, max = where === 'evict' ? 3 : 4;
    const R = e4Rename((k) => st.on && (st.key === null || st.key === k) && st.left-- > 0), w = e4World(R.fn);
    try {
      w.store.setLimits({ maxEntries: max });
      for (const d of where === 'evict' ? [100, 200, 300] : [100, 200]) await e4Put(w, d);   // the run-cache style entries
      const seen = { evict: 0, get: [] };
      for (let c = 0; c < 6; c++) {
        if (where === 'evict' && !seen.evict) { st.on = true; st.key = null; st.left = E4_DELAYS.length + 1; }
        const p = await e4Put(w, 1000 * (c + 1)); assert.equal(p.ok, true, p.message);
        if (where === 'evict') { seen.evict += p.notRemoved.length; st.on = false; }
        assert.ok(e4Dirs(w).length <= max, where + ' cycle ' + c + ': folders within maxEntries after the put (' + e4Dirs(w).length + ')'); e4Invariant(w, where + ' cycle ' + c + ' put');
        const l = w.store.list(), victim = l.entries.filter((e) => !e.inUse).slice(-1)[0];
        e4Corrupt(w, victim.key);
        if (where === 'get' && c === 0) { st.on = true; st.key = victim.key; st.left = E4_DELAYS.length + 1; }
        if (where === 'always' && c === 0) { st.on = true; st.key = victim.key; st.left = Infinity; }
        if (where === 'always' && c === 2) st.on = false;   // the injection is lifted
        const g = await w.store.get(victim.key, { engine: fakeEngine(BA) });
        assert.equal(g.code, SS.CODES.corrupt);
        seen.get.push([victim.key, g.removed]);
        if (!g.removed) { assert.equal(g.removeCode, 'EPERM'); assert.ok(e4Listed(w).includes(victim.key), 'kept in the index'); }
        if (where === 'get') st.on = false;
        assert.ok(e4Dirs(w).length <= max, where + ' cycle ' + c + ': folders within maxEntries after the get'); e4Invariant(w, where + ' cycle ' + c + ' get');
        assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'trash')), []);
      }
      if (where === 'evict') { assert.equal(seen.evict, 1, 'one eviction failed'); assert.ok(seen.get.every((x) => x[1] === true)); }
      if (where === 'get') { assert.deepEqual(seen.get.map((x) => x[1]), [false, true, true, true, true, true]); assert.equal(seen.get[1][0], seen.get[0][0], 'the kept victim is removed by the next get'); }
      if (where === 'always') { assert.deepEqual(seen.get.map((x) => x[1]), [false, false, true, true, true, true]); assert.equal(new Set(seen.get.slice(0, 3).map((x) => x[0])).size, 1, 'the same victim until it could be removed'); }
    } finally { w.done(); }
  }
});

test('M6.6 P e4: put over a damaged entry whose folder cannot be removed - store-io-error, tmp/ empty, the old folder stays indexed', async () => {
  let on = false; const R = e4Rename(() => on), w = e4World(R.fn);
  try {
    const p = await e4Put(w, 1000); e4Corrupt(w, p.key); const before = shaFile(path.join(w.dir, 'entries', p.key, 'state.bin'));
    on = true;
    const p2 = await e4Put(w, 1000);
    assert.equal(p2.ok, false); assert.equal(p2.code, SS.CODES.io); assert.equal(p2.removeCode, 'EPERM'); assert.match(p2.message, /could not be replaced: EPERM/);
    assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), [], 'the stage is removed');
    assert.equal(shaFile(path.join(w.dir, 'entries', p.key, 'state.bin')), before, 'the old folder is untouched'); assert.ok(e4Listed(w).includes(p.key)); e4Invariant(w, 'put refused');
    on = false; const p3 = await e4Put(w, 1000); assert.equal(p3.ok, true, 'replaced once the folder can be moved'); e4Invariant(w, 'replaced');
  } finally { w.done(); }
});

test('M6.6 P e4: remove, prune {keys}, verify and import report a failed removal honestly and keep the index record', async () => {
  let on = false; const R = e4Rename(() => on), w = e4World(R.fn);
  try {
    const a = (await e4Put(w, 1000)).key, b = (await e4Put(w, 2000)).key, c = (await e4Put(w, 3000)).key;
    const out = path.join(w.base, 'e4.emstore'); const ex = await w.store.exportBundle(out, { keys: [c] }); assert.equal(ex.ok, true, ex.message);
    on = true;
    const r = w.store.remove(a);
    assert.equal(r.ok, false); assert.equal(r.code, SS.CODES.io); assert.equal(r.removeCode, 'EPERM'); assert.equal(r.key, a); assert.ok(e4Listed(w).includes(a)); e4Invariant(w, 'remove');
    const pr = w.store.prune({ keys: [b] });
    assert.equal(pr.ok, true); assert.deepEqual(pr.removed, []); assert.deepEqual(pr.skipped, [{ key: b, reason: 'not removed: EPERM', code: 'EPERM' }]); assert.ok(e4Listed(w).includes(b)); e4Invariant(w, 'prune');
    e4Corrupt(w, a);
    const v = await w.store.verify();
    assert.ok(!v.removed.some((x) => x.key === a), 'not reported as removed'); assert.deepEqual(v.kept.filter((x) => x.key === a).map((x) => [x.code, x.removeCode]), [[SS.CODES.corrupt, 'EPERM']]);
    assert.equal(v.ok, false); assert.ok(e4Listed(w).includes(a)); e4Invariant(w, 'verify');
    e4Corrupt(w, c); const damaged = shaFile(path.join(w.dir, 'entries', c, 'state.bin'));
    const im = await w.store.importBundle(out, {});
    assert.equal(im.ok, true, im.message); assert.deepEqual(im.imported, []);
    assert.deepEqual(im.skipped.map((x) => [x.key, x.code, x.removeCode]), [[c, SS.CODES.io, 'EPERM']]);
    assert.equal(shaFile(path.join(w.dir, 'entries', c, 'state.bin')), damaged, 'nothing overwritten'); e4Invariant(w, 'import');
    on = false;
    assert.equal(w.store.remove(a).ok, true); assert.ok(!e4Dirs(w).includes(a)); e4Invariant(w, 'remove after');
    const im2 = await w.store.importBundle(out, {}); assert.deepEqual(im2.imported, [c]); e4Invariant(w, 'import after');
  } finally { w.done(); }
});

test('M6.6 P e4: orphan recovery - entry folders without an index record are indexed by enforce as least recently used and evicted first; a corrupt orphan is never served', async () => {
  const src = world(), w = e4World(undefined, { platform: 'linux' });
  try {
    // two entries made in another store, copied into entries/ without index records (the e4 leftover); the second one corrupted
    const o = [];
    for (const d of [7000, 8000]) { const f = path.join(src.base, 's' + d); fs.writeFileSync(f, crypto.randomBytes(1024)); const p = await src.store.put({ specText: SPEC.shared, deals: d, engine: fakeEngine(BA), statePath: f }); assert.equal(p.ok, true); o.push(p.key); }
    w.store.ensure(); w.store.setLimits({ maxEntries: 3 });
    for (const k of o) fs.cpSync(path.join(src.dir, 'entries', k), path.join(w.dir, 'entries', k), { recursive: true });
    e4Corrupt(w, o[1]);
    const p1 = await e4Put(w, 1000);
    assert.equal(p1.ok, true); e4Invariant(w, 'the first put indexes the orphans');
    const rows = w.store.list().entries; assert.deepEqual(rows.filter((x) => o.includes(x.key)).map((x) => x.useSeq), [0, 0], 'indexed as least recently used');
    const g = await w.store.get(o[1], { engine: fakeEngine(BA) }); assert.equal(g.ok, false); assert.equal(g.code, SS.CODES.corrupt); assert.equal(g.removed, true, 'the corrupt orphan is never served');
    // copy it back as an orphan again: the puts over the limit evict the orphans first
    fs.cpSync(path.join(src.dir, 'entries', o[1]), path.join(w.dir, 'entries', o[1]), { recursive: true }); e4Corrupt(w, o[1]);
    const p2 = await e4Put(w, 2000), p3 = await e4Put(w, 3000);
    assert.deepEqual([].concat(p2.evicted, p3.evicted).map((x) => x.key).sort(), o.slice().sort(), 'the orphans are evicted first');
    assert.deepEqual(e4Dirs(w), [p1.key, p2.key, p3.key].sort()); e4Invariant(w, 'after the evictions');
  } finally { src.done(); w.done(); }
});

test('M6.6 P e4: hashFile resolves only after its file is closed (Windows: no handle stays open in a folder about to be renamed)', async () => {
  const d = tmp('m66-hash-'), f = path.join(d, 'x.bin'), real = fs.createReadStream; let s = null;
  try {
    fs.writeFileSync(f, crypto.randomBytes(9 * 1024 * 1024));
    fs.createReadStream = function () { s = real.apply(this, arguments); return s; };
    const h = await SS.hashFile(f);
    const closed = s.closed, fd = s.fd;
    fs.createReadStream = real;
    assert.equal(h.ok, true); assert.equal(h.sha256, shaFile(f)); assert.equal(h.bytes, 9 * 1024 * 1024);
    assert.equal(closed, true, 'the read stream is closed when hashFile resolves'); assert.ok(typeof fd !== 'number', 'no file descriptor left');
    const miss = await SS.hashFile(path.join(d, 'missing.bin')); assert.equal(miss.ok, false); assert.match(miss.message, /ENOENT/);
    const dirErr = await SS.hashFile(d); assert.equal(dirErr.ok, false, 'a folder cannot be read: an error, resolved once');
  } finally { fs.createReadStream = real; rm(d); }
});

test('M6.6 P e4: the training runner passes on the put\'s failed evictions and limit state (notRemoved, overLimit; endurance records them)', async () => {
  let on = false; const R = e4Rename(() => on), w = e4World(R.fn);
  try {
    w.store.setLimits({ maxEntries: 1 });
    const r1 = await train(w, fakeEngine(BA), SPEC.shared, 1000);
    assert.equal(r1.status, 'completed'); assert.deepEqual(r1.notRemoved, []); assert.equal(r1.overLimit, false);
    on = true;
    const r2 = await train(w, fakeEngine(BA), SPEC.shared, 2000);
    assert.equal(r2.status, 'completed'); assert.deepEqual(r2.evicted, []); assert.deepEqual(r2.notRemoved.map((x) => [x.key, x.code]), [[r1.key, 'EPERM']]); assert.equal(r2.overLimit, true);
    e4Invariant(w, 'runner');
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ e4 review: lock budget, races, junk folders, CLI
/** A rename like e4Rename, plus `onStage(from, to, nth)`: called for the moves of a tmp/ stage into entries/ (it may throw). */
function e4StageRename(onStage) {
  let n = 0; const calls = [];
  const fn = (from, to) => {
    const st = path.basename(path.dirname(from)) === 'tmp' && path.basename(path.dirname(to)) === 'entries';
    calls.push({ from: path.basename(from), stage: st });
    if (st) onStage(from, to, ++n);
    return fs.renameSync(from, to);
  };
  return { fn, calls };
}
const e4Eperm = () => { const e = new Error('EPERM: operation not permitted, rename'); e.code = 'EPERM'; return e; };

test('M6.6 P e4 review: one lock hold retries one folder only - every further folder that cannot be removed gets one try (bounded rename calls)', async () => {
  let on = false; const R = e4Rename(() => on), w = e4World(R.fn);
  try {
    const k = []; for (let d = 1; d <= 10; d++) k.push((await e4Put(w, d * 1000)).key);
    on = true; R.calls.length = 0;
    const pr = w.store.prune({ maxEntries: 1 });
    assert.equal(pr.ok, true); assert.equal(pr.overLimit, true); assert.equal(pr.notRemoved.length, 10);
    const tries = R.calls.filter((c) => c.toTrash).length;
    assert.ok(tries <= (E4_DELAYS.length + 1) + 9, 'at most (retries + 1) + 9 renames for 10 folders, got ' + tries);
    assert.deepEqual(pr.notRemoved.map((x) => x.retries), [E4_DELAYS.length].concat(Array(9).fill(0)), 'the first folder is retried, the others tried once');
    e4Invariant(w, 'prune');
    // the next lock hold starts with a fresh budget
    R.calls.length = 0; const pr2 = w.store.prune({ maxEntries: 1 }); assert.equal(pr2.notRemoved[0].retries, E4_DELAYS.length);
    // outside the lock (get) the single folder gets its full retries
    e4Corrupt(w, k[0]); const g = await w.store.get(k[0], { engine: fakeEngine(BA) }); assert.equal(g.removed, false); assert.equal(g.removeRetries, E4_DELAYS.length);
    e4Invariant(w, 'get');
  } finally { w.done(); }
});

test('M6.6 P e4 review: the retries of one lock hold stop at a quarter of lockWaitMs - a put or prune never holds the lock long enough to lock out another process', async () => {
  // delays of 100 ms x 30 (3 s for one folder) and lockWaitMs 2000: the hold's retry budget is 500 ms
  const R = e4Rename(() => true), base = tmp('m66-store-e4l-'), dir = path.join(base, 'store');
  const store = SS.createStore({ dir, platform: 'win32', rename: R.fn, removeRetryDelaysMs: Array(30).fill(100), lockWaitMs: 2000 });
  const plain = SS.createStore({ dir });
  let child = null;
  try {
    for (let d = 1; d <= 6; d++) { const f = path.join(base, 's' + d); fs.writeFileSync(f, crypto.randomBytes(512)); assert.equal((await plain.put({ specText: SPEC.shared, deals: d * 1000, engine: fakeEngine(BA), statePath: f })).ok, true); }
    // a second process lists the store while this one prunes (all removals fail): it waits for the lock at most 1500 ms
    const code = 'const SS = require(' + JSON.stringify(path.join(ROOT, 'analysis', 'strategy-store.cjs')) + '); const s = SS.createStore({ dir: ' + JSON.stringify(dir) + ', lockWaitMs: 1500 });'
      + 'process.stdout.write("ready\\n"); process.stdin.once("data", () => { setTimeout(() => { const t0 = Date.now(), l = s.list(); process.stdout.write(JSON.stringify({ ok: l.ok, code: l.code, ms: Date.now() - t0 }) + "\\n"); process.exit(0); }, 30); });';
    child = cp.spawn(process.execPath, ['-e', code], { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = ''; child.stdout.on('data', (b) => { out += b; });
    const t0 = Date.now(); while (!/ready/.test(out) && Date.now() - t0 < 10000) await delay(10);
    assert.match(out, /ready/);
    child.stdin.write('go\n'); await delay(5);
    const t1 = Date.now(), pr = store.prune({ maxEntries: 1 }), held = Date.now() - t1;
    assert.equal(pr.ok, true); assert.equal(pr.overLimit, true); assert.equal(pr.notRemoved.length, 6);
    assert.ok(held < 1500, 'the prune held the lock ' + held + ' ms (budget 500 ms + one try per folder)');
    const t2 = Date.now(); while (!/\{.*\}/.test(out) && Date.now() - t2 < 10000) await delay(10);
    const r = JSON.parse(out.split('\n').find((l) => l.startsWith('{')));
    assert.equal(r.ok, true, 'the other process got the lock: ' + JSON.stringify(r));
  } finally { if (child && child.exitCode === null) child.kill(); rm(base); }
});

test('M6.6 P e4 review: the stage renames of put and import are retried on win32 sharing errors (renameRetries)', async () => {
  const R = e4StageRename((from, to, n) => { if (n <= 2) throw e4Eperm(); }), w = e4World(R.fn);
  const src = world();
  try {
    const p = await e4Put(w, 1000);
    assert.equal(p.ok, true, p.message); assert.equal(p.renameRetries, 2); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []); e4Invariant(w, 'put');
    const f = path.join(src.base, 's'); fs.writeFileSync(f, crypto.randomBytes(512));
    const q = await src.store.put({ specText: SPEC.shared, deals: 2000, engine: fakeEngine(BA), statePath: f }); assert.equal(q.ok, true);
    const out = path.join(src.base, 'b.emstore'); assert.equal((await src.store.exportBundle(out, { keys: [q.key] })).ok, true);
    R.calls.length = 0; let m = 0; const R2 = e4StageRename((from, to, n) => { m = n; if (n <= 2) throw e4Eperm(); });
    const w2 = { base: w.base, dir: w.dir, store: SS.createStore({ dir: w.dir, platform: 'win32', rename: R2.fn, removeRetryDelaysMs: E4_DELAYS }) };
    const im = await w2.store.importBundle(out, {});
    assert.equal(im.ok, true, im.message); assert.deepEqual(im.imported, [q.key]); assert.equal(m, 3, 'the import stage rename was tried 3 times (2 retries)'); e4Invariant(w, 'import');
  } finally { src.done(); w.done(); }
});

test('M6.6 P e4 review: a folder that disappears during the rename (ENOENT) counts as removed; its record is dropped', async () => {
  const fn = (from, to) => {
    if (path.basename(path.dirname(to)) === 'trash') { fs.rmSync(from, { recursive: true, force: true }); const e = new Error('ENOENT: no such file or directory, rename'); e.code = 'ENOENT'; throw e; }
    return fs.renameSync(from, to);
  };
  const w = e4World(fn);
  try {
    const p = await e4Put(w, 1000); e4Corrupt(w, p.key);
    const g = await w.store.get(p.key, { engine: fakeEngine(BA) });
    assert.equal(g.ok, false); assert.equal(g.removed, true); assert.equal(g.removeCode, undefined); assert.deepEqual(e4Dirs(w), []); e4Invariant(w, 'ENOENT');
  } finally { w.done(); }
});

test('M6.6 P e4 review: a removal outside the lock keeps the record of a new folder another process placed meanwhile; remove() of an unindexed folder that stays indexes it', async () => {
  let fresh = null, on = false;
  const fn = (from, to) => {
    const toTrash = path.basename(path.dirname(to)) === 'trash';
    if (toTrash && on) { const e = new Error('EPERM: operation not permitted, rename'); e.code = 'EPERM'; throw e; }
    fs.renameSync(from, to);
    if (toTrash && fresh) { fs.cpSync(fresh, from, { recursive: true }); fresh = null; }   // "another process" places a valid entry of the same key
  };
  const w = e4World(fn);
  try {
    const p = await e4Put(w, 1000);
    const copy = path.join(w.base, 'copy'); fs.cpSync(path.join(w.dir, 'entries', p.key), copy, { recursive: true });
    e4Corrupt(w, p.key); fresh = copy;
    const g = await w.store.get(p.key, { engine: fakeEngine(BA) });
    assert.equal(g.removed, true, 'the damaged folder was moved away');
    assert.deepEqual(e4Dirs(w), [p.key]); assert.ok(e4Listed(w).includes(p.key), 'the new folder keeps its record'); e4Invariant(w, 'after the race');
    const g2 = await w.store.get(p.key, { engine: fakeEngine(BA) }); assert.equal(g2.ok, true, 'the new entry is served'); g2.release();
    // an unindexed folder whose removal fails gets a record (remove: no lock held during the removal)
    const src = world();
    try {
      const f = path.join(src.base, 's'); fs.writeFileSync(f, crypto.randomBytes(512));
      const q = await src.store.put({ specText: SPEC.shared, deals: 9000, engine: fakeEngine(BA), statePath: f });
      fs.cpSync(path.join(src.dir, 'entries', q.key), path.join(w.dir, 'entries', q.key), { recursive: true });
      on = true;
      const r = w.store.remove(q.key);
      assert.equal(r.ok, false); assert.equal(r.removeCode, 'EPERM'); assert.ok(e4Listed(w).includes(q.key), 'indexed'); e4Invariant(w, 'remove of an unindexed folder');
    } finally { src.done(); }
  } finally { w.done(); }
});

test('M6.6 P e4 review: an entry folder placed by another process after put\'s or import\'s check is not renamed onto - put reports existed, import lists it as existed', async () => {
  const w = e4World(e4Rename(() => false).fn), src = world(), realExists = fs.existsSync;
  const hideOnce = (p) => { let hidden = false; fs.existsSync = function (q) { if (!hidden && q === p) { hidden = true; return false; } return realExists.apply(this, arguments); }; };
  try {
    const f = path.join(w.base, 'same.bin'); fs.writeFileSync(f, crypto.randomBytes(1024));
    const p = await w.store.put({ specText: SPEC.shared, deals: 1000, engine: fakeEngine(BA), statePath: f, move: false }); assert.equal(p.ok, true);
    hideOnce(path.join(w.dir, 'entries', p.key));   // the first check does not see the folder (it "appears" before the lock is taken)
    const p2 = await w.store.put({ specText: SPEC.shared, deals: 1000, engine: fakeEngine(BA), statePath: f, move: false });
    fs.existsSync = realExists;
    assert.equal(p2.ok, true, p2.message); assert.equal(p2.existed, true); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []); e4Invariant(w, 'put');
    const g = await src.store.ensure(); assert.equal(g.ok, true);
    const fs2 = path.join(src.base, 's'); fs.writeFileSync(fs2, crypto.randomBytes(512));
    const q = await src.store.put({ specText: SPEC.shared, deals: 2000, engine: fakeEngine(BA), statePath: fs2 });
    const out = path.join(src.base, 'b.emstore'); assert.equal((await src.store.exportBundle(out, { keys: [q.key] })).ok, true);
    fs.cpSync(path.join(src.dir, 'entries', q.key), path.join(w.dir, 'entries', q.key), { recursive: true });
    assert.equal(w.store.prune({}).ok, true);   // indexes the copy (enforce)
    hideOnce(path.join(w.dir, 'entries', q.key));
    const im = await w.store.importBundle(out, {});
    fs.existsSync = realExists;
    assert.equal(im.ok, true, im.message); assert.deepEqual(im.imported, []); assert.deepEqual(im.existed, [q.key]); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []); e4Invariant(w, 'import');
  } finally { fs.existsSync = realExists; src.done(); w.done(); }
});

test('M6.6 P e4 review: an unindexed entry folder without a valid entry.json is removed by enforce (discarded); one that cannot be removed counts in the limits', async () => {
  let junkFail = null; const R = e4Rename((k) => k === junkFail), w = e4World(R.fn);
  try {
    w.store.ensure(); w.store.setLimits({ maxEntries: 3 });
    const J1 = 'a'.repeat(64), J2 = 'b'.repeat(64), J3 = 'c'.repeat(64);
    fs.mkdirSync(path.join(w.dir, 'entries', J1)); fs.writeFileSync(path.join(w.dir, 'entries', J1, 'entry.json'), '{not json');
    fs.mkdirSync(path.join(w.dir, 'entries', J2)); fs.writeFileSync(path.join(w.dir, 'entries', J2, 'state.bin'), 'x');   // no entry.json
    const a = await e4Put(w, 1000);
    assert.deepEqual(a.discarded.map((x) => x.key).sort(), [J1, J2]); assert.deepEqual(e4Dirs(w), [a.key]); e4Invariant(w, 'discarded');
    const b = await e4Put(w, 2000);
    assert.equal(b.discarded, undefined);
    fs.mkdirSync(path.join(w.dir, 'entries', J3)); fs.writeFileSync(path.join(w.dir, 'entries', J3, 'entry.json'), JSON.stringify({ key: 'd'.repeat(64) }));   // names another key
    junkFail = J3;
    const c = await e4Put(w, 3000);
    assert.equal(c.ok, true); assert.deepEqual(c.notRemoved.map((x) => [x.key, x.unindexed]), [[J3, true]]); assert.deepEqual(c.evicted.map((x) => x.key), [a.key], 'one more LRU entry is evicted for the folder that stays');
    assert.equal(c.overLimit, false); assert.ok(e4Dirs(w).length <= 3, 'the entry folders stay within maxEntries');
    assert.deepEqual(e4Dirs(w), e4Listed(w).concat([J3]).sort(), 'only the junk folder is unindexed');
    const gj = await w.store.get(J3, { engine: fakeEngine(BA) }); assert.equal(gj.ok, false, 'never served');
    junkFail = null; const pr = w.store.prune({});
    assert.ok(pr.removed.some((x) => x.key === J3 && /unindexed/.test(x.reason))); e4Invariant(w, 'after the junk is gone');
  } finally { w.done(); }
});

test('M6.6 P e4 review: the store CLI prints entries that could not be removed (prune, verify) and the over-limit note on the totals line', async () => {
  let on = false; const R = e4Rename(() => on), w = e4World(R.fn);
  const io = () => { const o = { out: '', err: '' }; return Object.assign(o, { io: { out: (t) => { o.out += t; }, err: (t) => { o.err += t; }, engine: fakeEngine(BA), appRoot: ROOT, storeOptions: { platform: 'win32', rename: R.fn, removeRetryDelaysMs: E4_DELAYS } } }); };
  try {
    const k = []; for (const d of [1000, 2000]) k.push((await e4Put(w, d)).key);
    on = true;
    let x = io(); assert.equal(await CLI.main(['prune', '--store', w.dir, '--max-entries', '1'], x.io), 0);
    const lines = x.out.trim().split('\n');
    assert.match(lines.find((l) => l.startsWith('now ')), /in 2 entries \(still over the limits: entries in use or not removable\)$/);
    assert.match(lines.find((l) => l.startsWith('not removed')), /\(EPERM\)$/); assert.ok(k.every((key) => x.out.includes(key + ' (EPERM)')));
    e4Corrupt(w, k[0]);
    x = io(); assert.equal(await CLI.main(['verify', '--store', w.dir], x.io), 1);
    assert.match(x.out, /1 failed but kept \(in use, not removable now, or reusable by another engine\)/); assert.match(x.out, new RegExp('kept ' + k[0] + ': cache-corrupt: .*\\(not removed: EPERM\\)'));
    e4Invariant(w, 'cli');
  } finally { w.done(); }
});

test('M6.6 P e4 review: outside the index lock (get) the retry waits asynchronously - the event loop keeps running', async () => {
  const R = e4Rename(() => true), w = e4World(R.fn, { removeRetryDelaysMs: [60, 60, 60, 60, 60] });
  try {
    const p = await e4Put(w, 1000); e4Corrupt(w, p.key);
    let ticks = 0; const iv = setInterval(() => { ticks++; }, 10);
    const g = await w.store.get(p.key, { engine: fakeEngine(BA) });
    clearInterval(iv);
    assert.equal(g.removed, false); assert.equal(g.removeRetries, 5);
    assert.ok(ticks >= 5, 'timers ran during the 300 ms of retries (' + ticks + ' ticks)'); e4Invariant(w, 'async get');
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ e4 final review: a lease taken during the removal retry
/** A rename like e4Rename: the first move of entry `key` to trash/ fails (EPERM) and runs onFail() first (a reader takes a lease). */
function e4LeaseRename(onFail) {
  const st = { key: null, tries: 0 };
  const fn = (from, to) => {
    if (st.key && path.basename(from) === st.key && path.basename(path.dirname(to)) === 'trash' && ++st.tries === 1) { onFail(st.key); throw e4Eperm(); }
    return fs.renameSync(from, to);
  };
  return { fn, st };
}

test('M6.6 P e4 final review: get - a reader of another store instance that leases the entry during the asynchronous retry wait keeps it (EINUSE, not removed, record kept)', async () => {
  let other = null, pending = null;
  const R = e4LeaseRename((k) => { pending = other.get(k, { engine: fakeEngine(BA) }); }), w = e4World(R.fn, { removeRetryDelaysMs: [500] });
  other = SS.createStore({ dir: w.dir });
  try {
    const p = await e4Put(w, 1000); assert.equal(p.ok, true, p.message);
    R.st.key = p.key;
    // engine B cannot reuse build aa: the get removes the entry as incompatible; meanwhile the reader of engine A leases it
    const g = await w.store.get(p.key, { engine: fakeEngine(BB) });
    const o = await pending;
    assert.equal(o.ok, true, o.message); assert.equal(R.st.tries, 1, 'the rename was not retried once the entry was leased');
    assert.equal(g.ok, false); assert.equal(g.code, SS.CODES.incompatible); assert.equal(g.removed, false); assert.equal(g.removeCode, 'EINUSE'); assert.equal(g.removeRetries, undefined);
    assert.match(g.message, /not removed: EINUSE \(a reader started using the entry while the removal was being retried\)/);
    assert.ok(fs.existsSync(o.statePath), 'the lease holder\'s state is still there'); assert.ok(e4Listed(w).includes(p.key), 'the record is kept'); e4Invariant(w, 'get');
    assert.deepEqual(fs.readdirSync(path.join(w.dir, 'trash')), []);
    o.release();
    // once nobody holds it, the next get of engine B removes it
    const g2 = await w.store.get(p.key, { engine: fakeEngine(BB) }); assert.equal(g2.removed, true); assert.deepEqual(e4Dirs(w), []); e4Invariant(w, 'after the release');
  } finally { w.done(); }
});

test('M6.6 P e4 final review: under the index lock (prune / enforce) and in remove() a lease taken during the retry stops the removal (EINUSE); the folder and its record stay', async () => {
  let other = null; const leases = [];
  const R = e4LeaseRename((k) => { leases.push(other.acquire(k)); }), w = e4World(R.fn, { removeRetryDelaysMs: [50, 50, 50] });
  other = SS.createStore({ dir: w.dir });
  try {
    const a = (await e4Put(w, 1000)).key, b = (await e4Put(w, 2000)).key;
    // prune to 1 entry: the least recently used (a) fails once and is leased by the second store instance inside the rename
    R.st.key = a;
    const pr = w.store.prune({ maxEntries: 1 });
    assert.equal(pr.ok, true); assert.equal(R.st.tries, 1, 'no retry of a leased entry');
    assert.deepEqual(pr.notRemoved.map((x) => [x.key, x.code, x.retries]), [[a, 'EINUSE', 0]]);
    assert.deepEqual(pr.removed.map((x) => [x.key, x.reason]), [[b, 'least recently used (limits)']], 'the next least recently used entry is evicted instead');
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', a, 'state.bin')), 'the leased folder stays'); assert.deepEqual(e4Dirs(w), [a]); e4Invariant(w, 'prune');
    leases.splice(0).forEach((f) => f());
    // remove(): the same store leases the entry (held) during the retry
    const c = (await e4Put(w, 3000)).key; let mine = null;
    const R2 = e4LeaseRename((k) => { mine = w2.acquire(k); }), w2 = SS.createStore({ dir: w.dir, platform: 'win32', rename: R2.fn, removeRetryDelaysMs: [50, 50] });
    R2.st.key = c;
    const r = w2.remove(c);
    assert.equal(r.ok, false); assert.equal(r.code, SS.CODES.io); assert.equal(r.removeCode, 'EINUSE'); assert.equal(R2.st.tries, 1);
    assert.match(r.message, /could not be removed: EINUSE \(a reader started using the entry while the removal was being retried\) \(kept in the index\)/);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', c, 'state.bin'))); assert.ok(e4Listed(w).includes(c)); e4Invariant(w, 'remove');
    mine();
    // the CLI prints EINUSE in plain words
    R.st.key = a; R.st.tries = 0;   // a is the least recently used of a and c
    const o = { out: '', err: '' };
    const io = { out: (t) => { o.out += t; }, err: (t) => { o.err += t; }, engine: fakeEngine(BA), appRoot: ROOT, storeOptions: { platform: 'win32', rename: R.fn, removeRetryDelaysMs: [50] } };
    assert.equal(await CLI.main(['prune', '--store', w.dir, '--max-entries', '1'], io), 0, o.out + o.err);
    assert.ok(o.out.includes('\nnot removed (kept in the index; a later prune or put tries again): ' + a + ' (EINUSE: a reader started using it while the removal was being retried)'), o.out);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', a, 'state.bin'))); assert.deepEqual(e4Dirs(w), [a]); e4Invariant(w, 'cli');
  } finally { leases.forEach((f) => f()); w.done(); }
});

test('M6.6 P e4 final review: put replacing a damaged entry waits asynchronously for the removal retry - the event loop keeps running', async () => {
  let on = false; const R = e4Rename(() => on), w = e4World(R.fn, { removeRetryDelaysMs: [60, 60, 60, 60, 60] });
  try {
    const p = await e4Put(w, 1000); e4Corrupt(w, p.key); on = true;
    let ticks = 0; const iv = setInterval(() => { ticks++; }, 10);
    const p2 = await e4Put(w, 1000);
    clearInterval(iv);
    assert.equal(p2.ok, false); assert.equal(p2.code, SS.CODES.io); assert.equal(p2.removeCode, 'EPERM'); assert.equal(p2.removeRetries, 5);
    assert.ok(ticks >= 5, 'timers ran during the 300 ms of retries (' + ticks + ' ticks)'); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []); e4Invariant(w, 'async put');
    on = false; const p3 = await e4Put(w, 1000); assert.equal(p3.ok, true, p3.message); e4Invariant(w, 'replaced');
  } finally { w.done(); }
});

test('M6.6 P e4 final review: a reader of ANOTHER PROCESS that leases the entry during the synchronous retry wait (remove, prune) keeps it (EINUSE, folder and record kept)', { timeout: 60000 }, async () => {
  // The guard before the wait cannot see this lease (the child takes it after the first failed rename); only the guard after the
  // synchronous wait can: in one process nothing runs during sleepSync. The child polls for a go-N file (written by the failing rename),
  // leases the key it names, writes leased-N and holds the lease until rel-N appears.
  const R = e4LeaseRename(() => { fs.writeFileSync(path.join(sig, 'go-' + n), R.st.key); }), w = e4World(R.fn, { removeRetryDelaysMs: [800] });
  const sig = path.join(w.base, 'sig'); fs.mkdirSync(sig); let n = 0, child = null;
  const has = (f) => fs.existsSync(path.join(sig, f));
  async function until(f, ms) { const t0 = Date.now(); while (!has(f) && Date.now() - t0 < (ms || 10000)) await delay(5); assert.ok(has(f), 'the child wrote ' + f); }
  try {
    const a = (await e4Put(w, 1000)).key, b = (await e4Put(w, 2000)).key;
    const code = 'const fs = require("fs"), path = require("path"); const SS = require(' + JSON.stringify(path.join(ROOT, 'analysis', 'strategy-store.cjs')) + ');'
      + 'const s = SS.createStore({ dir: ' + JSON.stringify(w.dir) + ' }), sig = ' + JSON.stringify(sig) + '; let n = 1, rel = null; const t0 = Date.now();'
      + 'const f = (x) => path.join(sig, x + "-" + n); fs.writeFileSync(path.join(sig, "ready"), "");'
      + 'const iv = setInterval(() => { if (Date.now() - t0 > 30000 || fs.existsSync(path.join(sig, "quit"))) { if (rel) rel(); clearInterval(iv); return; }'
      + ' if (!rel && fs.existsSync(f("go"))) { rel = s.acquire(fs.readFileSync(f("go"), "utf8")); fs.writeFileSync(f("leased"), ""); }'
      + ' else if (rel && fs.existsSync(f("rel"))) { rel(); rel = null; fs.writeFileSync(f("done"), ""); n++; } }, 2);';
    child = cp.spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'inherit', 'inherit'] });
    await until('ready');
    // remove(a): the rename fails once, the child leases a during the 800 ms wait -> EINUSE, no retried rename
    n = 1; R.st.key = a;
    const r = w.store.remove(a);
    assert.ok(has('leased-1'), 'the child leased the entry during the wait');
    assert.equal(r.ok, false, JSON.stringify(r)); assert.equal(r.code, SS.CODES.io); assert.equal(r.removeCode, 'EINUSE'); assert.equal(r.removeRetries, 0); assert.equal(R.st.tries, 1);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', a, 'state.bin')), 'the leased folder stays'); assert.ok(e4Listed(w).includes(a), 'the record is kept'); e4Invariant(w, 'remove');
    assert.deepEqual(fs.readdirSync(path.join(w.dir, 'trash')), []);
    fs.writeFileSync(path.join(sig, 'rel-1'), ''); await until('done-1');
    // prune to 1 entry (enforce under the index lock): a is the least recently used; leased during the wait -> notRemoved EINUSE, b evicted
    n = 2; R.st.key = a; R.st.tries = 0;
    const pr = w.store.prune({ maxEntries: 1 });
    assert.ok(has('leased-2'), 'the child leased the entry during the wait');
    assert.equal(pr.ok, true); assert.equal(R.st.tries, 1, 'no retry of a leased entry');
    assert.deepEqual(pr.notRemoved.map((x) => [x.key, x.code, x.retries]), [[a, 'EINUSE', 0]]);
    assert.deepEqual(pr.removed.map((x) => [x.key, x.reason]), [[b, 'least recently used (limits)']]);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', a, 'state.bin')), 'the leased folder stays'); assert.deepEqual(e4Dirs(w), [a]); e4Invariant(w, 'prune');
    fs.writeFileSync(path.join(sig, 'rel-2'), ''); await until('done-2');
  } finally {
    try { fs.writeFileSync(path.join(sig, 'quit'), ''); } catch (e) { /* gone */ }
    if (child && child.exitCode === null) await new Promise((res) => { const t = setTimeout(() => { child.kill(); res(); }, 5000); child.once('exit', () => { clearTimeout(t); res(); }); });
    w.done();
  }
});

test('M6.6 P e4 final review: get - an entry folder removed or replaced by another process between its check and the lease is a miss (lease released, no statePath that is gone)', async () => {
  const w = world(), realMkdir = fs.mkdirSync;
  /** Runs fn once, just before the get takes its lease on key (acquire creates leases/<key>): the window another process may hit. */
  const beforeLease = (key, fn) => { let done = false; fs.mkdirSync = function (p) { if (!done && p === path.join(w.dir, 'leases', key)) { done = true; fn(); } return realMkdir.apply(this, arguments); }; };
  try {
    const f1 = path.join(w.base, 's1'); fs.writeFileSync(f1, crypto.randomBytes(1024));
    const k = (await w.store.put({ specText: SPEC.shared, deals: 1000, engine: fakeEngine(BA), statePath: f1, move: false })).key, d = path.join(w.dir, 'entries', k);
    // removed: the folder goes to trash/ (as another process's remover does) after the check
    beforeLease(k, () => fs.renameSync(d, path.join(w.dir, 'trash', k + '-other')));
    const g = await w.store.get(k, { engine: fakeEngine(BA) });
    fs.mkdirSync = realMkdir;
    assert.equal(g.ok, false, 'no hit on a folder that is gone'); assert.equal(g.code, SS.CODES.miss); assert.equal(g.statePath, undefined);
    assert.equal(fs.existsSync(path.join(w.dir, 'leases', k)), false, 'the lease is released');
    assert.equal(w.store.list().entries.length, 0, 'the record of the gone folder is dropped (as for an absent entry)');
    // replaced: another entry folder of the same key (a later put) is placed meanwhile; it is not served by this get, and kept
    const f2 = path.join(w.base, 's2'); fs.writeFileSync(f2, crypto.randomBytes(1024));
    assert.equal((await w.store.put({ specText: SPEC.shared, deals: 1000, engine: fakeEngine(BA), statePath: f2, move: false })).ok, true);
    beforeLease(k, () => { const e = JSON.parse(fs.readFileSync(path.join(d, 'entry.json'), 'utf8')); e.created = new Date(Date.parse(e.created) + 1000).toISOString(); fs.writeFileSync(path.join(d, 'entry.json'), JSON.stringify(e)); });
    const g2 = await w.store.get(k, { engine: fakeEngine(BA) });
    fs.mkdirSync = realMkdir;
    assert.equal(g2.ok, false); assert.equal(g2.code, SS.CODES.miss); assert.equal(fs.existsSync(path.join(w.dir, 'leases', k)), false, 'the lease is released');
    assert.ok(fs.existsSync(path.join(d, 'state.bin')), 'the new folder stays'); assert.equal(w.store.list().entries.length, 1, 'its record stays');
    // without a race the get is a hit as before
    const g3 = await w.store.get(k, { engine: fakeEngine(BA) }); assert.equal(g3.ok, true, g3.message); assert.ok(fs.existsSync(g3.statePath)); g3.release();
  } finally { fs.mkdirSync = realMkdir; w.done(); }
});
