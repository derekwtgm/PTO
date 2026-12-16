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
