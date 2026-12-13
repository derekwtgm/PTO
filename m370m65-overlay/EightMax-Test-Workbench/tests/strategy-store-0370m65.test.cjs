'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package P): the persistent strategy store (analysis/strategy-store.cjs), the
// checkpointed training runner (analysis/training-runner.cjs), the linked-analyzer hook (opts.store) and the CLI
// (tools/strategy-store-0370m65.cjs). Design section 5 and the reuse rule 2.4.
//  - FAKE engine (tests/fixtures/m65/fake-train-mwcli.cjs, run by node through the bridge; a deterministic hash chain per deal, not a
//    solver): keys, layout, corruption, incompatible builds, LRU, bundles, chunking, pause / resume / cancel / interrupted recovery
//    (no child process and no partial file is left), the hook, the CLI, isolation;
//  - REAL engines (skipped when absent): EightMax 5.36 (EIGHTMAX_M65_MWCLI) and the pinned 5.35 (EIGHTMAX_M64_MWCLI): saved state BYTES
//    (SHA-256) of chunked, paused + resumed, interrupted + recovered and store-resumed runs equal the uninterrupted run at the same total
//    deals, for shared streams (default and philox64 training streams) and deal streams (batchDeals 8); cross-build reuse; the linked
//    analyzer reusing and resuming stage states. EIGHTMAX_M65_STORE_EVIDENCE=<file> writes the measured hashes as JSON.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), cp = require('node:child_process');
const SS = require('../analysis/strategy-store.cjs'), TR = require('../analysis/training-runner.cjs'), MB = require('../analysis/mwcli-bridge.cjs'), EM = require('../analysis/engine-manager.cjs');
const SI = require('../analysis/solver-identity.cjs'), CLI = require('../tools/strategy-store-0370m65.cjs');

const ROOT = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures', 'm65'), FAKE = path.join(FIX, 'fake-train-mwcli.cjs'), CHILD = path.join(FIX, 'store-run-child.cjs');
const SPEC = { shared: fs.readFileSync(path.join(FIX, 'store', 'river-hu.spec.json'), 'utf8'), philox: fs.readFileSync(path.join(FIX, 'store', 'river-hu-philox64.spec.json'), 'utf8'),
  deal8: fs.readFileSync(path.join(FIX, 'store', 'deal-stream-b8.spec.json'), 'utf8') };
const SPECFILE = { shared: path.join(FIX, 'store', 'river-hu.spec.json'), philox: path.join(FIX, 'store', 'river-hu-philox64.spec.json'), deal8: path.join(FIX, 'store', 'deal-stream-b8.spec.json') };
const BA = '536fa4e0000000aa', BB = '536fa4e0000000bb', BC = '536fa4e0000000cc';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), shaFile = (f) => sha(fs.readFileSync(f));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const zombie = (pid) => { try { return /^\S+ \(.*\) Z/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return false; } };
const alive = (pid) => { try { process.kill(pid, 0); return !zombie(pid); } catch (e) { return e.code === 'EPERM'; } };
const children = () => MB.descendantsOf(process.pid).filter((p) => alive(p));
const files = (d) => { const out = []; const w = (x) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name); if (e.isDirectory()) w(p); else out.push(path.relative(d, p).split(path.sep).join('/')); } }; if (fs.existsSync(d)) w(d); return out.sort(); };   // '/' on every OS (Windows CI round 1: the 'entries/' filter missed backslashes)
async function noChildren(ms) { const t0 = Date.now(); while (children().length && Date.now() - t0 < (ms || 5000)) await delay(50); return children(); }

/** A fake engine object (the shape the engine manager gives): build, canReuse, a bridge running the fake CLI with node. */
function fakeEngine(build, rcw, env, extra) {
  const r = rcw || [];
  return Object.freeze(Object.assign({ engineId: 'fake-' + build.slice(-2), engineVersion: '5.36', build, identityVerified: true, label: 'trusted', programSha256: shaFile(FAKE), resultCompatibleWith: r,
    canReuse: (b) => b === build || r.includes(b),
    bridge: (o) => MB.create(Object.assign({}, o || {}, { program: FAKE, runner: process.execPath, programArgsPrefix: [FAKE], env: Object.assign({}, env || {}) })) }, extra || {}));
}
function world() {
  const base = tmp('m65-store-'), dir = path.join(base, 'store');
  return { base, dir, store: SS.createStore({ dir }), done: () => rm(base) };
}
/** Trains with the runner in one chunk (or the given chunk) and returns the report. */
async function train(w, engine, spec, deals, chunk, extra) {
  const runner = TR.createRunner({ store: w.store });
  const h = await runner.start(Object.assign({ engine, specText: spec, deals, chunkDeals: chunk || deals, threads: 1, memMiB: 512 }, extra || {}));
  assert.equal(h.ok, true, JSON.stringify(h));
  return h.done;
}

// ------------------------------------------------------------------------------------------------ keys
test('M6.5 P store: key = SHA-256 of the canonical {specSha256, engineBuild, deals, actionStreams, batchDeals, trainingStreams, seeds}', () => {
  const f = SS.fieldsFromSpec(SPEC.shared, { engineBuild: BA, deals: 30000 });
  assert.equal(f.ok, true);
  assert.deepEqual(Object.keys(f.fields).sort(), [...SS.KEY_FIELDS].sort());
  assert.equal(f.fields.specSha256, sha(SS.canonicalJson(JSON.parse(SPEC.shared))));
  assert.deepEqual(f.fields.seeds, { actionSeed: 1899539349, rng: 1, actionRng: 1899539349, trainingSeed: null });
  assert.equal(f.fields.actionStreams, 'shared'); assert.equal(f.fields.batchDeals, 1); assert.equal(f.fields.trainingStreams, 'default');
  const k = SS.keyOf(f.fields); assert.equal(k.ok, true); assert.match(k.key, /^[0-9a-f]{64}$/);
  assert.equal(k.key, sha(SS.canonicalJson(f.fields)), 'the key hashes exactly the seven fields');
  // key order of the spec text does not matter; any value does
  const re = JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(SPEC.shared)).reverse()));
  assert.equal(SS.keyOf(SS.fieldsFromSpec(re, { engineBuild: BA, deals: 30000 }).fields).key, k.key);
  const other = (mut) => { const s = JSON.parse(SPEC.shared); mut(s); return SS.keyOf(SS.fieldsFromSpec(JSON.stringify(s), { engineBuild: BA, deals: 30000 }).fields).key; };
  assert.notEqual(other((s) => { s.actionSeed = 7; }), k.key, 'seed');
  assert.notEqual(other((s) => { s.state.rng = 2; }), k.key, 'state rng');
  assert.notEqual(other((s) => { s.rules.stacks[0] = 31; }), k.key, 'spec');
  assert.notEqual(SS.keyOf(SS.fieldsFromSpec(SPEC.shared, { engineBuild: BB, deals: 30000 }).fields).key, k.key, 'build');
  assert.notEqual(SS.keyOf(SS.fieldsFromSpec(SPEC.shared, { engineBuild: BA, deals: 30001 }).fields).key, k.key, 'deals');
  // philox64 and deal streams; deals rounded up to whole batches (the deals mwcli trains)
  const p = SS.fieldsFromSpec(SPEC.philox, { engineBuild: BA, deals: 1000 }).fields; assert.equal(p.trainingStreams, 'philox64'); assert.equal(p.seeds.trainingSeed, '00c0ffee12345678');
  const d = SS.fieldsFromSpec(SPEC.deal8, { engineBuild: BA, deals: 20001 }).fields; assert.equal(d.actionStreams, 'deal'); assert.equal(d.batchDeals, 8); assert.equal(d.deals, 20008);
  assert.equal(SS.keyOf(Object.assign({}, f.fields, { extra: 1 })).ok, false);
  assert.equal(SS.keyOf(Object.assign({}, d, { deals: 20001 })).ok, false, 'deals must be whole batches');
  assert.equal(SS.fieldsFromSpec('not json').ok, false);
  assert.deepEqual(TR.chunkPlan(0, 10000, 3000, 1, 1000), [3000, 3000, 3000, 1000]);
  assert.deepEqual(TR.chunkPlan(0, 9500, 3000, 1, 1000), [3000, 3000, 3500], 'a remainder below the bridge minimum joins the last chunk');
  assert.deepEqual(TR.chunkPlan(8000, 20000, 8000, 8, 1000), [8000, 4000]);
});

// ------------------------------------------------------------------------------------------------ layout, data dir, put / get
test('M6.5 P store: data dir, layout, put / lookup / get, unverified engines refused, a dir inside the application refused', async () => {
  const w = world();
  try {
    const dd = SS.createStore({ env: { EIGHTMAX_WB_DATA: path.join(w.base, 'data') }, appRoot: ROOT });
    assert.equal(dd.dir, path.join(w.base, 'data', SS.STORE_DIR_NAME));
    assert.equal(SS.createStore({ dataDir: path.join(w.base, 'd2'), appRoot: ROOT }).dir, path.join(w.base, 'd2', 'strategy-store'));
    const inside = SS.createStore({ dir: path.join(ROOT, 'strategy-store-test'), appRoot: ROOT }).ensure();
    assert.equal(inside.ok, false); assert.equal(inside.code, SS.CODES.dataDir); assert.ok(!fs.existsSync(path.join(ROOT, 'strategy-store-test')));
    const e = fakeEngine(BA), r = await train(w, e, SPEC.shared, 3000);
    assert.equal(r.status, 'completed'); assert.match(r.key, /^[0-9a-f]{64}$/);
    assert.deepEqual(fs.readdirSync(w.dir).sort(), ['STORE.json', 'entries', 'index.json', 'leases', 'runs', 'tmp', 'trash']);
    assert.deepEqual(files(path.join(w.dir, 'entries', r.key)), ['entry.json', 'spec.json', 'state.bin']);
    assert.deepEqual(fs.readdirSync(path.join(w.dir, 'runs')), [], 'the completed run folder is removed');
    const ent = JSON.parse(fs.readFileSync(path.join(w.dir, 'entries', r.key, 'entry.json'), 'utf8'));
    for (const k of ['key', 'keyFields', 'stateSha256', 'stateBytes', 'created', 'engine', 'resultCompatibleWith', 'upstream', 'resumed', 'chunks', 'train']) assert.ok(k in ent, k);
    assert.equal(ent.stateSha256, shaFile(path.join(w.dir, 'entries', r.key, 'state.bin'))); assert.equal(ent.keyFields.deals, 3000); assert.equal(ent.engine.build, BA);
    assert.equal(fs.readFileSync(path.join(w.dir, 'entries', r.key, 'spec.json'), 'utf8'), SPEC.shared, 'spec.json is the text trained');
    const g = await w.store.lookup({ specText: SPEC.shared, deals: 3000, engine: e });
    assert.equal(g.ok, true); assert.equal(g.hit, 'exact'); assert.equal(g.key, r.key); assert.ok(w.store.inUse(r.key)); g.release(); assert.equal(w.store.inUse(r.key), false);
    assert.equal((await w.store.lookup({ specText: SPEC.shared, deals: 4000, engine: e })).code, SS.CODES.miss);
    // an engine without a verified identity never fills the store; a job dir state is copied (hook) and stays where it was
    const un = fakeEngine(BA, [], {}, { identityVerified: false });
    const p0 = path.join(w.base, 'x.state'); fs.writeFileSync(p0, 'x');
    assert.equal((await w.store.put({ specText: SPEC.shared, deals: 1000, engine: un, statePath: p0 })).code, SS.CODES.unverified);
    assert.equal((await TR.createRunner({ store: w.store }).start({ engine: un, specText: SPEC.shared, deals: 1000, chunkDeals: 1000, threads: 1, memMiB: 512 })).code, SS.CODES.unverified);
    const p1 = await w.store.put({ specText: SPEC.shared, deals: 1000, engine: e, statePath: p0 });
    assert.equal(p1.ok, true); assert.ok(fs.existsSync(p0), 'copied, not moved');
    assert.equal((await w.store.put({ specText: SPEC.shared, deals: 1000, engine: e, statePath: p0 })).existed, true, 'the same bytes again: one entry');
    const p0b = path.join(w.base, 'y.state'); fs.writeFileSync(p0b, 'y');
    const cf = await w.store.put({ specText: SPEC.shared, deals: 1000, engine: e, statePath: p0b });
    assert.equal(cf.code, SS.CODES.conflict, 'other bytes for the same key are refused (a determinism failure), the stored entry is kept');
    assert.equal((await w.store.put({ specText: SPEC.deal8, deals: 1001, engine: e, statePath: p0 })).code, SS.CODES.dealsMismatch);
    assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), [], 'no staging left');
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ corruption
test('M6.5 P store: a corrupted entry is detected on load, reported cache-corrupt and removed (state, entry.json, spec.json, size); verify sweeps; the index is rebuilt', async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), base = await train(w, e, SPEC.shared, 2000);
    const mk = async (deals) => (await train(w, e, SPEC.shared, deals)).key;
    const cases = {
      'flipped state byte': (d) => { const f = path.join(d, 'state.bin'), b = fs.readFileSync(f); b[100] ^= 0xff; fs.writeFileSync(f, b); },
      'truncated state': (d) => { const f = path.join(d, 'state.bin'); fs.truncateSync(f, 50); },
      'missing state': (d) => fs.rmSync(path.join(d, 'state.bin')),
      'entry.json not JSON': (d) => fs.writeFileSync(path.join(d, 'entry.json'), '{'),
      'entry.json stateSha256 edited': (d) => { const f = path.join(d, 'entry.json'), v = JSON.parse(fs.readFileSync(f, 'utf8')); v.stateSha256 = '0'.repeat(64); fs.writeFileSync(f, JSON.stringify(v)); },
      'entry.json deals edited': (d) => { const f = path.join(d, 'entry.json'), v = JSON.parse(fs.readFileSync(f, 'utf8')); v.keyFields.deals += 1; fs.writeFileSync(f, JSON.stringify(v)); },
      'spec.json edited': (d) => { const f = path.join(d, 'spec.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"actionSeed":1899539349', '"actionSeed":1899539348')); },
    };
    let deals = 3000;
    for (const [name, damage] of Object.entries(cases)) {
      const k = await mk(deals); damage(path.join(w.dir, 'entries', k));
      const g = await w.store.get(k, { engine: e });
      assert.equal(g.ok, false, name); assert.equal(g.code, SS.CODES.corrupt, name); assert.equal(g.removed, true, name);
      assert.ok(!fs.existsSync(path.join(w.dir, 'entries', k)), name + ': removed');
      assert.ok(!(k in JSON.parse(fs.readFileSync(path.join(w.dir, 'index.json'), 'utf8')).entries), name + ': not in the index');
      // a lookup after the removal trains again (miss)
      assert.equal((await w.store.lookup({ specText: SPEC.shared, deals, engine: e })).code, SS.CODES.miss);
      deals += 1000;
    }
    // a lookup that meets a corrupt entry removes it and reports a miss (the analysis then trains)
    const k2 = await mk(20000); fs.appendFileSync(path.join(w.dir, 'entries', k2, 'state.bin'), 'x');
    const lk = await w.store.lookup({ specText: SPEC.shared, deals: 20000, engine: e });
    assert.equal(lk.code, SS.CODES.miss); assert.equal(lk.removed[0].code, SS.CODES.corrupt);
    // verify: checks every entry, removes failures, sweeps stray staging; the good entry stays
    const k3 = await mk(21000); fs.writeFileSync(path.join(w.dir, 'entries', k3, 'state.bin'), 'garbage');
    fs.mkdirSync(path.join(w.dir, 'tmp', 'put-999999999-abc')); fs.mkdirSync(path.join(w.dir, 'entries', 'not-a-key'));
    const v = await w.store.verify();
    assert.equal(v.ok, false); assert.deepEqual(v.removed.map((x) => x.key), [k3]); assert.deepEqual(v.good, [base.key]);
    assert.ok(v.swept.includes('tmp/put-999999999-abc') && v.swept.includes('entries/not-a-key'));
    assert.equal((await w.store.verify()).ok, true);
    // the index: garbage -> rebuilt from entries/ (never lost entries), never evicted
    fs.writeFileSync(path.join(w.dir, 'index.json'), 'garbage');
    const l = w.store.list(); assert.equal(l.indexRebuilt, true); assert.deepEqual(l.entries.map((x) => x.key), [base.key]);
    assert.equal(w.store.list().indexRebuilt, false);
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ compatibility (2.4)
test('M6.5 P store: incompatible build refused (cache-incompatible, removed); a build listed in resultCompatibleWith is reused; prune of incompatible entries', async () => {
  const w = world();
  try {
    const eA = fakeEngine(BA), eB = fakeEngine(BB), eC = fakeEngine(BC, [BA]);
    const a = await train(w, eA, SPEC.shared, 2000), a2 = await train(w, eA, SPEC.shared, 3000);
    // lookups try only reusable builds: B neither finds nor deletes A's entry
    assert.equal((await w.store.lookup({ specText: SPEC.shared, deals: 2000, engine: eB })).code, SS.CODES.miss);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', a.key)));
    // C lists A in resultCompatibleWith: reused (design 2.4)
    const gc = await w.store.lookup({ specText: SPEC.shared, deals: 2000, engine: eC });
    assert.equal(gc.ok, true); assert.equal(gc.key, a.key); assert.equal(gc.entry.keyFields.engineBuild, BA); gc.release();
    // loading A's entry by key with engine B: refused and removed (design 5: a failed check deletes the entry)
    const gb = await w.store.get(a.key, { engine: eB });
    assert.equal(gb.ok, false); assert.equal(gb.code, SS.CODES.incompatible); assert.equal(gb.removed, true); assert.ok(!fs.existsSync(path.join(w.dir, 'entries', a.key)));
    // the runner refuses to continue a stored entry the engine cannot reuse
    const st = await TR.createRunner({ store: w.store }).start({ engine: eB, specText: SPEC.shared, deals: 6000, chunkDeals: 1000, threads: 1, memMiB: 512, fromEntry: a2.key });
    assert.equal(st.ok, false); assert.equal(st.code, SS.CODES.incompatible);
    // an entry of another store version is incompatible
    const a3 = await train(w, eA, SPEC.shared, 4000), ef = path.join(w.dir, 'entries', a3.key, 'entry.json'), v = JSON.parse(fs.readFileSync(ef, 'utf8')); v.version = 2; fs.writeFileSync(ef, JSON.stringify(v));
    assert.equal((await w.store.get(a3.key, { engine: eA })).code, SS.CODES.incompatible);
    // prune --incompatible: entries no listed engine can reuse
    const b = await train(w, eB, SPEC.shared, 2000), a4 = await train(w, eA, SPEC.shared, 5000);
    const pr = w.store.prune({ incompatibleWith: [eB] });
    assert.equal(pr.ok, true); assert.deepEqual(pr.removed.map((x) => x.key), [a4.key]);
    assert.deepEqual(w.store.list().entries.map((x) => x.key), [b.key]);
    const pr2 = w.store.prune({ incompatibleWith: [eC] }); assert.deepEqual(pr2.removed.map((x) => x.key), [b.key], 'C reuses A only');
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ limits and LRU
test('M6.5 P store: size and entry limits (configurable) with LRU eviction that never deletes the index or an entry in use', async () => {
  const w = world();
  try {
    const e = fakeEngine(BA);
    assert.deepEqual(w.store.limits(), { maxBytes: SS.DEFAULTS.maxBytes, maxEntries: SS.DEFAULTS.maxEntries });
    assert.equal(SS.DEFAULTS.maxBytes, 8 * 1024 * 1024 * 1024, 'default 8 GiB');
    assert.equal(w.store.setLimits({ maxEntries: 3 }).ok, true); assert.equal(w.store.limits().maxEntries, 3);
    assert.equal(w.store.setLimits({ maxEntries: -1 }).ok, false);
    const k = [];
    for (const d of [1000, 2000, 3000]) k.push((await train(w, e, SPEC.shared, d)).key);
    const g0 = await w.store.get(k[0], { engine: e }); g0.release();   // k0 is now the most recently used
    const r4 = await train(w, e, SPEC.shared, 4000); k.push(r4.key);
    let keys = w.store.list().entries.map((x) => x.key).sort();
    assert.deepEqual(keys, [k[0], k[2], k[3]].sort(), 'the least recently used (k1) is evicted');
    assert.ok(fs.existsSync(path.join(w.dir, 'index.json')));
    // an entry in use (a lease of this process here; another live process: the P-8/P-9 test) is never evicted, even when it is the oldest
    const hold = await w.store.get(k[2], { engine: e });   // k2 most recent now, then release order: make k2 the oldest
    const g3 = await w.store.get(k[3], { engine: e }); g3.release(); const g0b = await w.store.get(k[0], { engine: e }); g0b.release();
    // LRU order now: k2 (held), k3, k0
    const r5 = await train(w, e, SPEC.shared, 5000);
    keys = w.store.list().entries.map((x) => x.key).sort();
    assert.ok(keys.includes(k[2]), 'the held entry stays'); assert.ok(!keys.includes(k[3]), 'the oldest entry not in use goes'); assert.ok(keys.includes(r5.key), 'the new entry stays');
    hold.release();
    // a lease of a process that ended does not hold the entry
    const dead = cp.spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }); const deadPid = Number(dead.stdout.trim()); assert.ok(!alive(deadPid));
    fs.mkdirSync(path.join(w.dir, 'leases', k[2]), { recursive: true }); fs.writeFileSync(path.join(w.dir, 'leases', k[2], deadPid + '-1-aaaa'), 'x');
    assert.equal(w.store.inUse(k[2]), false);
    // byte limit: everything over it is evicted except what is in use; overLimit reported when only held entries remain
    const all = w.store.list().entries, held = await w.store.get(all[all.length - 1].key, { engine: e });
    const pr = w.store.setLimits({ maxBytes: 1 });
    assert.equal(pr.ok, true); assert.equal(pr.entries, 1); assert.equal(pr.overLimit, true);
    assert.deepEqual(w.store.list().entries.map((x) => x.key), [held.key]); held.release();
    assert.ok(fs.existsSync(path.join(w.dir, 'index.json')), 'the index is never evicted');
    // limits from createStore options override the stored ones
    const s2 = SS.createStore({ dir: w.dir, maxEntries: 7, maxBytes: 99999999 }); assert.deepEqual(s2.limits(), { maxBytes: 99999999, maxEntries: 7 });
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ bundles
test('M6.5 P store: export / import of a .emstore bundle; import verifies everything (tampering, extra or missing files, links) before copying', async () => {
  const w = world();
  try {
    const eA = fakeEngine(BA), eB = fakeEngine(BB);
    const r1 = await train(w, eA, SPEC.shared, 2000), r2 = await train(w, eA, SPEC.deal8, 1600), r3 = await train(w, eB, SPEC.shared, 2000);
    const out = path.join(w.base, 'all.emstore');
    assert.equal((await w.store.exportBundle(path.join(w.base, 'x.zip'))).code, SS.CODES.badRequest);
    const ex = await w.store.exportBundle(out); assert.equal(ex.ok, true, ex.message); assert.equal(ex.entries.length, 3);
    assert.equal((await w.store.exportBundle(out)).code, SS.CODES.bundleExists);
    assert.deepEqual(files(out).filter((f) => !f.startsWith('entries/')), ['MANIFEST.json', 'MANIFEST.json.sha256', 'index.json']);
    const man = JSON.parse(fs.readFileSync(path.join(out, 'MANIFEST.json'), 'utf8'));
    assert.equal(man.format, 'eightmax-strategy-store-bundle'); assert.equal(man.files.length, 10);
    assert.equal(fs.readFileSync(path.join(out, 'MANIFEST.json.sha256'), 'utf8'), shaFile(path.join(out, 'MANIFEST.json')) + '  MANIFEST.json\n');
    // import into a fresh store: identical bytes; the engine filter skips entries it cannot reuse
    const w2 = world();
    try {
      const im = await w2.store.importBundle(out, { engine: eA });
      assert.equal(im.ok, true, im.message); assert.deepEqual(im.imported.sort(), [r1.key, r2.key].sort()); assert.deepEqual(im.skipped.map((s) => [s.key, s.code]), [[r3.key, SS.CODES.incompatible]]);
      for (const k of [r1.key, r2.key]) assert.equal(shaFile(path.join(w2.dir, 'entries', k, 'state.bin')), shaFile(path.join(w.dir, 'entries', k, 'state.bin')));
      const again = await w2.store.importBundle(out, { all: true }); assert.deepEqual(again.existed.sort(), [r1.key, r2.key].sort()); assert.deepEqual(again.imported, [r3.key]);
      assert.equal((await w2.store.verify()).ok, true);
    } finally { w2.done(); }
    // tampering: each refused as bundle-invalid; nothing imported
    const copy = (name) => { const d = path.join(w.base, name + '.emstore'); fs.cpSync(out, d, { recursive: true }); return d; };
    const e1 = path.join('entries', r1.key);
    const tamper = {
      'state byte flipped': (d) => { const f = path.join(d, e1, 'state.bin'), b = fs.readFileSync(f); b[5] ^= 1; fs.writeFileSync(f, b); },
      'extra file': (d) => fs.writeFileSync(path.join(d, 'entries', 'evil.txt'), 'x'),
      'extra file in an entry': (d) => fs.writeFileSync(path.join(d, e1, 'run.cmd'), 'x'),
      'missing file': (d) => fs.rmSync(path.join(d, e1, 'spec.json')),
      'manifest edited (hash file not updated)': (d) => { const f = path.join(d, 'MANIFEST.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"version": 1', '"version": 1, "x": 1')); },
      'manifest hash missing': (d) => fs.rmSync(path.join(d, 'MANIFEST.json.sha256')),
      'entry.json and manifest edited consistently (key check)': (d) => {
        const ef = path.join(d, e1, 'entry.json'), v = JSON.parse(fs.readFileSync(ef, 'utf8')); v.keyFields.deals = 4000; fs.writeFileSync(ef, JSON.stringify(v));
        const mf = path.join(d, 'MANIFEST.json'), m = JSON.parse(fs.readFileSync(mf, 'utf8')); const it = m.files.find((x) => x.path === e1.replace(/\\/g, '/') + '/entry.json'); it.sha256 = shaFile(ef); it.bytes = fs.statSync(ef).size;
        const t = JSON.stringify(m, null, 1) + '\n'; fs.writeFileSync(mf, t); fs.writeFileSync(path.join(d, 'MANIFEST.json.sha256'), sha(t) + '  MANIFEST.json\n'); },
      'symbolic link': (d) => { if (process.platform === 'win32') throw new Error('skip'); fs.rmSync(path.join(d, e1, 'spec.json')); fs.symlinkSync(SPECFILE.shared, path.join(d, e1, 'spec.json')); },
    };
    for (const [name, fn] of Object.entries(tamper)) {
      const d = copy(name.replace(/[^a-z]+/g, '-'));
      try { fn(d); } catch (e) { if (e.message === 'skip') continue; throw e; }
      const w3 = world();
      try {
        const im = await w3.store.importBundle(d, {});
        assert.equal(im.ok, false, name); assert.equal(im.code, SS.CODES.bundleInvalid, name + ': ' + im.message); assert.ok(im.problems.length > 0);
        assert.deepEqual(fs.readdirSync(path.join(w3.dir, 'entries')), [], name + ': nothing imported');
      } finally { w3.done(); }
    }
    // a corrupt entry is not exported
    fs.appendFileSync(path.join(w.dir, 'entries', r2.key, 'state.bin'), 'x');
    const bad = await w.store.exportBundle(path.join(w.base, 'bad.emstore')); assert.equal(bad.ok, false); assert.equal(bad.code, SS.CODES.corrupt); assert.ok(!fs.existsSync(path.join(w.base, 'bad.emstore')));
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ runner (fake engine)
test('M6.5 P runner: chunked == uninterrupted (fake engine); progress events carry deals, time, memory, threads requested / used', async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), one = await train(w, e, SPEC.deal8, 20000);
    w.store.remove(one.key);
    const ev = [], r = await train(w, e, SPEC.deal8, 20000, 6000, { threads: 3, onProgress: (p) => ev.push(p) });
    assert.equal(r.status, 'completed'); assert.equal(r.stateSha256, one.stateSha256); assert.equal(r.key, one.key);
    assert.deepEqual(r.chunks.map((c) => [c.deals, c.totalDeals]), [[6000, 6000], [6000, 12000], [6000, 18000], [2000, 20000]]);
    const ch = ev.filter((p) => p.event === 'chunk');
    assert.deepEqual(ch.map((p) => p.dealsDone), [6000, 12000, 18000, 20000]);
    for (const p of ch) {
      assert.equal(p.dealsTarget, 20000); assert.equal(p.threadsRequested, 3); assert.equal(p.threadsUsed, 2, 'the threads mwcli reports using'); assert.equal(p.memMiB, 512);
      assert.equal(p.peakRssMiB, 12.5); assert.ok(p.elapsedMs >= 0 && p.sessionMs >= 0); assert.match(p.stateSha256, /^[0-9a-f]{64}$/); assert.equal(p.chunkCount, 4);
    }
    assert.deepEqual(ev.map((p) => p.event).filter((x) => x !== 'heartbeat'), ['start', 'chunk-start', 'chunk', 'chunk-start', 'chunk', 'chunk-start', 'chunk', 'chunk-start', 'chunk', 'completed']);
    const ent = JSON.parse(fs.readFileSync(path.join(w.dir, 'entries', r.key, 'entry.json'), 'utf8'));
    assert.equal(ent.chunks.count, 4); assert.equal(ent.chunks.size, 6000); assert.equal(ent.train.threadsRequested, 3);
    assert.equal((await TR.createRunner({ store: w.store }).start({ engine: e, specText: SPEC.deal8, deals: 20000, chunkDeals: 6001, threads: 1, memMiB: 512 })).code, TR.CODES.badRequest, 'chunks are whole batches');
    assert.deepEqual(files(path.join(w.dir, 'runs')), []); assert.deepEqual(fs.readdirSync(path.join(w.dir, 'tmp')), []);
  } finally { w.done(); }
});

test('M6.5 P runner: pause stops at the next chunk boundary and keeps the checkpoint (no child, no partial file); resume == uninterrupted', async () => {
  const w = world();
  try {
    const slow = fakeEngine(BA, [], { FAKE_TRAIN_MS_PER_K: '150', FAKE_TRAIN_HELPER: '1' });
    const ref = await train(w, fakeEngine(BA), SPEC.shared, 9000); w.store.remove(ref.key);
    const runner = TR.createRunner({ store: w.store }), ev = [];
    const h = await runner.start({ engine: slow, specText: SPEC.shared, deals: 9000, chunkDeals: 3000, threads: 1, memMiB: 512, runId: 'pause-1', onProgress: (p) => { ev.push(p); if (p.event === 'chunk-start' && p.dealsDone === 0) h.pause(); } });
    const r = await h.done;
    assert.equal(r.status, 'paused'); assert.equal(r.dealsDone, 3000, 'the running chunk finished, the next did not start');
    assert.deepEqual(await noChildren(), [], 'no child process after the pause');
    assert.deepEqual(files(path.join(w.dir, 'runs', 'pause-1')), ['checkpoint-3000.state', 'run.json', 'spec.json'], 'the checkpoint, nothing partial');
    const run = runner.read('pause-1'); assert.equal(run.status, 'paused'); assert.equal(run.checkpoint.sha256, shaFile(path.join(w.dir, 'runs', 'pause-1', 'checkpoint-3000.state')));
    assert.deepEqual(runner.list().map((x) => [x.runId, x.status, x.dealsDone]), [['pause-1', 'paused', 3000]]);
    // a new runner (another session) resumes it
    const h2 = await TR.createRunner({ store: w.store }).resume('pause-1', { engine: fakeEngine(BA) });
    assert.equal(h2.ok, true, JSON.stringify(h2));
    const r2 = await h2.done;
    assert.equal(r2.status, 'completed'); assert.equal(r2.stateSha256, ref.stateSha256, 'paused + resumed == uninterrupted'); assert.equal(r2.key, ref.key);
    assert.ok(!fs.existsSync(path.join(w.dir, 'runs', 'pause-1')));
    assert.equal((await runner.resume('pause-1', { engine: fakeEngine(BA) })).code, TR.CODES.unknown);
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

test('M6.5 P runner: cancel kills the child process tree at once and removes the run with every partial file; nothing is stored', async () => {
  const w = world();
  try {
    const pids = path.join(w.base, 'pids');
    const slow = fakeEngine(BA, [], { FAKE_TRAIN_MS_PER_K: '2000', FAKE_TRAIN_HELPER: '1', FAKE_TRAIN_PIDS: pids });
    const runner = TR.createRunner({ store: w.store, heartbeatMs: 100 }), ev = [];
    const h = await runner.start({ engine: slow, specText: SPEC.shared, deals: 4000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'cancel-1', onProgress: (p) => ev.push(p) });
    // wait until chunk 1 is in progress (the fake has written half of its state file and sleeps)
    for (let i = 0; i < 100 && !(fs.existsSync(pids) && fs.readFileSync(pids, 'utf8').trim().split('\n').length >= 2); i++) await delay(50);
    await delay(300);
    const started = fs.readFileSync(pids, 'utf8').trim().split('\n').map(Number);
    assert.equal(started.length, 2, 'the fake and its helper run'); assert.ok(started.every(alive));
    const partial = files(path.join(w.dir, 'runs', 'cancel-1', 'work')); assert.ok(partial.some((f) => /state\.state$/.test(f)), 'a partial state file exists while the chunk runs: ' + partial);
    const t0 = Date.now(); h.cancel(); const r = await h.done;
    assert.equal(r.status, 'cancelled'); assert.ok(Date.now() - t0 < 3500, 'stopped at once, not at the chunk end (' + (Date.now() - t0) + ' ms)');
    for (let i = 0; i < 60 && started.some(alive); i++) await delay(50);
    assert.deepEqual(started.filter(alive), [], 'the fake and its helper are gone');
    assert.deepEqual(await noChildren(), []);
    assert.ok(!fs.existsSync(path.join(w.dir, 'runs', 'cancel-1')), 'the run folder with the partial file is removed');
    assert.deepEqual(w.store.list().entries, []); assert.ok(ev.some((p) => p.event === 'heartbeat')); assert.equal(ev[ev.length - 1].event, 'cancelled');
    // cancel of a paused run = discard
    const h2 = await runner.start({ engine: fakeEngine(BA), specText: SPEC.shared, deals: 4000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'cancel-2', onProgress: (p) => { if (p.event === 'chunk-start') h2.pause(); } });
    assert.equal((await h2.done).status, 'paused'); assert.equal(runner.discard('cancel-2').ok, true); assert.ok(!fs.existsSync(path.join(w.dir, 'runs', 'cancel-2')));
  } finally { w.done(); }
});

test('M6.5 P runner: interrupted recovery - the training process is killed mid-chunk; resume continues from the last complete chunk == uninterrupted', { skip: process.platform === 'win32' ? 'kills the process tree through /proc (Linux)' : false, timeout: 60000 }, async () => {
  const w = world();
  try {
    const ref = await train(w, fakeEngine(BA), SPEC.deal8, 24000); w.store.remove(ref.key);
    const pids = path.join(w.base, 'pids');
    const child = cp.spawn(process.execPath, [CHILD, w.dir, SPECFILE.deal8, '24000', '8000', 'crash-1'], { stdio: ['ignore', 'pipe', 'pipe'],
      env: Object.assign({}, process.env, { FAKE_TRAIN_MS_PER_K: '300', FAKE_TRAIN_HELPER: '1', FAKE_TRAIN_PIDS: pids }) });
    let outText = ''; child.stdout.on('data', (b) => { outText += b; }); child.stderr.on('data', (b) => { outText += b; });
    for (let i = 0; i < 300 && !/"event":"chunk","runId"/.test(outText); i++) await delay(50);
    assert.match(outText, /"event":"chunk"/, 'chunk 1 completed in the child: ' + outText.slice(0, 400));
    await delay(600);   // chunk 2 is running (2.4 s)
    const tree = MB.descendantsOf(child.pid); assert.ok(tree.length >= 1, 'the child runs mwcli (fake)');
    process.kill(child.pid, 'SIGKILL'); for (const p of tree) { try { process.kill(p, 'SIGKILL'); } catch (e) { /* gone */ } }
    await new Promise((r) => (child.exitCode !== null || child.signalCode !== null ? r() : child.on('exit', r)));
    for (let i = 0; i < 60 && tree.some(alive); i++) await delay(50);
    assert.deepEqual(tree.filter(alive), []);
    const runner = TR.createRunner({ store: w.store });
    assert.deepEqual(runner.list().map((x) => [x.runId, x.status, x.dealsDone]), [['crash-1', 'interrupted', 8000]]);
    const before = files(path.join(w.dir, 'runs', 'crash-1'));
    assert.ok(before.includes('checkpoint-8000.state') && before.some((f) => f.startsWith('work')), 'the killed chunk left its work dir: ' + before);
    const h = await runner.resume('crash-1', { engine: fakeEngine(BA) });
    assert.equal(h.ok, true, JSON.stringify(h));
    assert.deepEqual(files(path.join(w.dir, 'runs', 'crash-1')).filter((f) => !f.startsWith('work')), ['checkpoint-8000.state', 'run.json', 'spec.json'], 'only the named checkpoint is kept');
    const r = await h.done;
    assert.equal(r.status, 'completed'); assert.equal(r.stateSha256, ref.stateSha256, 'interrupted + recovered == uninterrupted'); assert.equal(r.key, ref.key);
    const ent = JSON.parse(fs.readFileSync(path.join(w.dir, 'entries', r.key, 'entry.json'), 'utf8')); assert.equal(ent.chunks.sessions, 2);
    assert.ok(!fs.existsSync(path.join(w.dir, 'runs', 'crash-1')));
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

test('M6.5 P runner: a failed chunk keeps the last checkpoint and the run can be resumed; a running run is not resumed twice', async () => {
  const w = world();
  try {
    const ref = await train(w, fakeEngine(BA), SPEC.shared, 6000); w.store.remove(ref.key);
    const runner = TR.createRunner({ store: w.store }), ev = [];
    const h = await runner.start({ engine: fakeEngine(BA, [], { FAKE_TRAIN_FAIL_AT: '4000' }), specText: SPEC.shared, deals: 6000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'fail-1', onProgress: (p) => ev.push(p.event) });
    const r = await h.done;
    assert.equal(r.status, 'failed'); assert.equal(r.code, 'solver-save-failed'); assert.equal(r.dealsDone, 2000); assert.ok(ev.includes('failed'));
    assert.deepEqual(files(path.join(w.dir, 'runs', 'fail-1')), ['checkpoint-2000.state', 'run.json', 'spec.json']);
    const h2 = await runner.resume('fail-1', { engine: fakeEngine(BA) });
    assert.equal((await runner.resume('fail-1', { engine: fakeEngine(BA) })).code, TR.CODES.active, 'running: not resumed twice');
    assert.equal(runner.discard('fail-1').code, TR.CODES.active);
    const r2 = await h2.done; assert.equal(r2.status, 'completed'); assert.equal(r2.stateSha256, ref.stateSha256);
    // a corrupt checkpoint is refused (not silently restarted)
    const h3 = await runner.start({ engine: fakeEngine(BA), specText: SPEC.shared, deals: 8000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'bad-ck', onProgress: (p) => { if (p.event === 'chunk-start') h3.pause(); } });
    await h3.done; fs.appendFileSync(path.join(w.dir, 'runs', 'bad-ck', 'checkpoint-2000.state'), 'x');
    assert.equal((await runner.resume('bad-ck', { engine: fakeEngine(BA) })).code, TR.CODES.checkpoint);
    assert.equal((await runner.resume('bad-ck', { engine: fakeEngine(BB) })).code, TR.CODES.engine, 'another build that does not list the run build cannot continue it');
  } finally { w.done(); }
});

test('M6.5 P store: resume to a larger budget (fromEntry key / auto); recorded as resumed and keyed by the total; == uninterrupted', async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), ref = await train(w, e, SPEC.deal8, 16000); w.store.remove(ref.key);
    const small = await train(w, e, SPEC.deal8, 8000);
    const r = await train(w, e, SPEC.deal8, 16000, 4000, { fromEntry: small.key });
    assert.equal(r.status, 'completed'); assert.equal(r.stateSha256, ref.stateSha256); assert.equal(r.key, ref.key);
    assert.deepEqual(r.chunks.map((c) => c.totalDeals), [12000, 16000]);
    const ent = JSON.parse(fs.readFileSync(path.join(w.dir, 'entries', r.key, 'entry.json'), 'utf8'));
    assert.deepEqual(ent.resumed, { fromKey: small.key, fromDeals: 8000 }); assert.equal(ent.keyFields.deals, 16000);
    assert.ok(fs.existsSync(path.join(w.dir, 'entries', small.key)), 'the smaller entry stays');
    // auto: the largest stored state below the target
    const r2 = await train(w, e, SPEC.deal8, 24000, 8000, { fromEntry: 'auto' });
    assert.equal(JSON.parse(fs.readFileSync(path.join(w.dir, 'entries', r2.key, 'entry.json'), 'utf8')).resumed.fromDeals, 16000);
    const ref24 = await train(world2(), e, SPEC.deal8, 24000); assert.equal(r2.stateSha256, ref24.stateSha256);
    assert.equal((await TR.createRunner({ store: w.store }).start({ engine: e, specText: SPEC.deal8, deals: 8000, chunkDeals: 8000, threads: 1, memMiB: 512, fromEntry: r.key })).code, TR.CODES.badRequest, 'not fewer deals');
    assert.equal((await TR.createRunner({ store: w.store }).start({ engine: e, specText: SPEC.shared, deals: 30000, chunkDeals: 8000, threads: 1, memMiB: 512, fromEntry: r.key })).code, TR.CODES.badRequest, 'another spec');
  } finally { w.done(); for (const d of W2) rm(d); }
});
const W2 = [];
function world2() { const x = world(); W2.push(x.base); return x; }

test('M6.5 P hook: analysisHook get / put by key fields (exact, resumable, miss) - the linked analyzer interface', async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), hk = SS.analysisHook(w.store);
    assert.equal((await hk.get({ specText: SPEC.shared, deals: 2000, engine: e })).code, SS.CODES.miss);
    const bridge = e.bridge({ workBase: path.join(w.base, 'wb') });
    const t = await bridge.train({ specText: SPEC.shared }, { deals: 2000, threads: 1, memMiB: 512, keep: true });
    assert.equal(t.ok, true);
    const p = await hk.put({ specText: SPEC.shared, deals: 2000, engine: e, statePath: t.statePath, train: t, threads: 1, memMiB: 512 });
    assert.equal(p.ok, true); assert.ok(fs.existsSync(t.statePath), 'copied: the analyzer keeps its file');
    const g = await hk.get({ specText: SPEC.shared, deals: 2000, engine: e });
    assert.equal(g.hit, 'exact'); assert.equal(g.train.stateSha256, t.stateSha256); assert.equal(g.train.totalDeals, 2000); assert.equal(g.train.info.rows, 100); g.release();
    const gr = await hk.get({ specText: SPEC.shared, deals: 5000, engine: e });
    assert.equal(gr.hit, 'resumable'); assert.equal(gr.deals, 2000); gr.release();
    assert.equal((await hk.get({ specText: SPEC.shared, deals: 2500, engine: e })).code, SS.CODES.miss, 'a remainder below 1000 deals is not resumed');
    assert.equal((await SS.analysisHook(w.store, { resume: false }).get({ specText: SPEC.shared, deals: 5000, engine: e })).code, SS.CODES.miss);
    const bad = await hk.put({ specText: SPEC.shared, deals: 5000, engine: e, statePath: t.statePath, train: t, resumedFrom: gr });
    assert.equal(bad.ok, false); assert.equal(bad.code, SS.CODES.dealsMismatch); assert.equal(bad.fatal, true, 'a resumed stage that did not reach its deals stops the analysis');
    bridge.cleanupAll();
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ CLI
test('M6.5 P CLI: tools/strategy-store-0370m65.cjs list, verify, export, import, prune, limits, runs, resume, discard; exit codes', async () => {
  const w = world();
  try {
    const e = fakeEngine(BA);
    const run = async (args, x) => { let out = '', err = ''; const code = await CLI.main(args, Object.assign({ out: (s) => { out += s; }, err: (s) => { err += s; }, env: {}, engine: e, noSignals: true }, x || {})); return { code, out, err }; };
    assert.equal((await run([])).code, 2); assert.equal((await run(['list', '--bogus'])).code, 2); assert.equal((await run(['list', '--store', 'rel'])).code, 2);
    const S = ['--store', w.dir];
    const a = await train(w, e, SPEC.shared, 2000), b = await train(w, e, SPEC.deal8, 1600);
    let r = await run(['list', '--json'].concat(S)); assert.equal(r.code, 0); assert.equal(JSON.parse(r.out).entries.length, 2);
    r = await run(['list'].concat(S)); assert.match(r.out, new RegExp(a.key)); assert.match(r.out, /limits: 8192\.0 MiB, 1000 entries/);
    r = await run(['verify'].concat(S)); assert.equal(r.code, 0); assert.match(r.out, /checked 2: 2 good, 0 removed/);
    fs.appendFileSync(path.join(w.dir, 'entries', b.key, 'state.bin'), 'x');
    r = await run(['verify', '--json'].concat(S)); assert.equal(r.code, 1); assert.deepEqual(JSON.parse(r.out).removed.map((x) => [x.key, x.code]), [[b.key, 'cache-corrupt']]);
    const bun = path.join(w.base, 'one.emstore');
    r = await run(['export', bun].concat(S)); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /exported 1 entries/);
    const w2 = world();
    try {
      r = await run(['import', bun, '--store', w2.dir]); assert.equal(r.code, 0, r.out); assert.match(r.out, /imported 1/);
      r = await run(['import', path.join(w.base, 'none.emstore'), '--store', w2.dir]); assert.equal(r.code, 1);
    } finally { w2.done(); }
    r = await run(['limits', '--json'].concat(S)); assert.equal(JSON.parse(r.out).limits.maxEntries, 1000);
    r = await run(['limits', '--max-entries', '5', '--max-bytes', '100000000'].concat(S)); assert.equal(r.code, 0); assert.deepEqual(w.store.limits(), { maxBytes: 100000000, maxEntries: 5 });
    r = await run(['limits', '--max-entries', '0'].concat(S)); assert.equal(r.code, 2);
    // runs: a paused run is listed and resumed by the CLI to completion; resume by entry to a larger budget
    const runner = TR.createRunner({ store: w.store });
    const h = await runner.start({ engine: e, specText: SPEC.shared, deals: 4000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'cli-1', onProgress: (p) => { if (p.event === 'chunk-start') h.pause(); } });
    await h.done;
    r = await run(['runs'].concat(S)); assert.match(r.out, /cli-1 {2}paused {2}2000\/4000 deals/);
    r = await run(['resume', 'cli-1'].concat(S)); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /completed: 4000\/4000 deals, stored as [0-9a-f]{64}/); assert.match(r.out, /chunk 4000\/4000 deals, \d+ ms, peak RSS 12\.5 MiB, threads 1\/1/);
    r = await run(['resume', '--entry', a.key, '--deals', '6000', '--chunk', '2000', '--json'].concat(S)); assert.equal(r.code, 0, r.out + r.err); const rj = JSON.parse(r.out); assert.equal(rj.status, 'completed'); assert.equal(rj.dealsDone, 6000);
    r = await run(['resume', 'nope'].concat(S)); assert.equal(r.code, 1);
    r = await run(['resume', 'x'].concat(S), { engine: null, manager: { current: async () => ({ ok: false, code: 'engine-none-usable', message: 'none' }) } }); assert.equal(r.code, 3);
    r = await run(['discard', 'nope'].concat(S)); assert.equal(r.code, 1);
    r = await run(['prune', '--key', a.key].concat(S)); assert.equal(r.code, 0); assert.ok(!fs.existsSync(path.join(w.dir, 'entries', a.key)));
    r = await run(['prune', '--incompatible', '--json'].concat(S), { engine: fakeEngine(BB) }); assert.equal(r.code, 0); assert.equal(JSON.parse(r.out).entries, 0, 'no entry is reusable by B');
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ isolation
test('M6.5 P isolation: store, runner and CLI start no process (the bridge does); no 6.4 application file names them; ASCII; no GTO claim', () => {
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  for (const f of ['analysis/strategy-store.cjs', 'analysis/training-runner.cjs', 'tools/strategy-store-0370m65.cjs']) {
    const raw = fs.readFileSync(path.join(ROOT, f)), c = code(raw.toString('utf8'));
    assert.ok([...raw].every((b) => b < 0x80), f + ' is ASCII');
    assert.ok(!/child_process|worker_threads|\bprocess\.binding\b|\bprocess\.dlopen\b/.test(c), f + ' starts no process');
    assert.doesNotMatch(c, /\b(spawn|spawnSync|execFile|execFileSync|fork|execSync)\s*\(|\b(cp|child_process|childProcess|proc)\.exec\s*\(/, f + ' calls no process function');
    assert.doesNotMatch(c, /gtoClaim\s*:\s*true|accuracyVerified\s*:\s*true|NATIVE_DECISION_EXECUTION\s*=\s*true/);
    for (const w of ['48713', '/api/input', '/api/native', '/api/simulator', '/api/desktop', '/api/capture', 'listen(', 'createServer']) assert.ok(!c.includes(w), f + ' must not contain ' + w);
  }
  assert.match(code(fs.readFileSync(path.join(ROOT, 'analysis/training-runner.cjs'), 'utf8')), /\.bridge\(\{/, 'the runner trains through the engine bridge');
  // the 6.4 application (gameplay, capture, input, simulator, host, earlier tools) never names the store
  const old = fs.readFileSync(path.join(ROOT, 'evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.slice(66));
  const marks = /strategy-store\.cjs|strategy-store-0370m65|training-runner|STRATEGY-STORE|\.emstore|analysisHook/;   // src/strategy-store.js is an older, unrelated browser module
  const users = old.filter((f) => /\.(js|cjs|cs|ps1|cmd|py|html)$/.test(f) && !f.startsWith('tests/') && !f.startsWith('evidence/') && f !== 'analysis/linked-analyzer.cjs' && fs.existsSync(path.join(ROOT, f)) && marks.test(code(fs.readFileSync(path.join(ROOT, f), 'utf8'))));
  assert.deepEqual(users, []);
  // the linked analyzer only names the hook (opts.store), not the store module
  const la = code(fs.readFileSync(path.join(ROOT, 'analysis/linked-analyzer.cjs'), 'utf8'));
  assert.ok(!/require\([^)]*strategy-store/.test(la), 'the linked analyzer does not require the store: the hook is passed in');
});

// ------------------------------------------------------------------------------------------------ fix pass (review findings P-1 .. P-9)
const CLICHILD = path.join(FIX, 'store-cli-child.cjs');
const pidsOf = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(Number) : []);
/** Starts the CLI in a NEW process group (as a shell starts a foreground job) with the fake engine; returns {child, text(), exit}. */
function cliChild(args, env, wrapTimeout) {
  const TO = '/usr/bin/timeout', useTo = wrapTimeout && fs.existsSync(TO);
  const argv = (useTo ? [TO, '60', process.execPath] : [process.execPath]).concat([CLICHILD], args);
  const child = cp.spawn(argv[0], argv.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: Object.assign({}, process.env, env) });
  let out = '', err = ''; child.stdout.on('data', (b) => { out += b; }); child.stderr.on('data', (b) => { err += b; });
  const exit = new Promise((r) => child.on('exit', (code, signal) => r({ code, signal })));
  return { child, out: () => out, err: () => err, exit, usedTimeout: useTo };
}
// GNU coreutils timeout passes the child's exit code on after a forwarded SIGINT; uutils (Ubuntu 26.04) does not (see the Ctrl+C test)
const GNU_TIMEOUT = (() => { try { return /GNU coreutils/.test(cp.execFileSync('/usr/bin/timeout', ['--version'], { encoding: 'utf8' })); } catch (e) { return false; } })();
async function waitFor(fn, ms) { const t0 = Date.now(); while (!fn() && Date.now() - t0 < (ms || 20000)) await delay(25); return fn(); }

test('M6.5 P CLI (P-1): a real Ctrl+C (SIGINT to the whole process group, also under timeout) pauses at the next chunk boundary: the running chunk finishes, no child, no partial file; resume == uninterrupted', { skip: process.platform === 'win32' ? 'POSIX process groups (Windows: NOT RUN)' : false, timeout: 90000 }, async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), ref = await train(w, e, SPEC.shared, 8000); w.store.remove(ref.key);
    const a = await train(w, e, SPEC.shared, 2000);
    for (const wrap of [false, true]) {
      const pids = path.join(w.base, 'pids-' + wrap); rm(pids);
      const exitFile = path.join(w.base, 'cli-exit-' + wrap); rm(exitFile);
      const c = cliChild(['resume', '--entry', a.key, '--deals', '8000', '--chunk', '2000', '--store', w.dir], { FAKE_TRAIN_MS_PER_K: '800', FAKE_TRAIN_PIDS: pids, STORE_CLI_EXIT_FILE: exitFile }, wrap);
      assert.ok(await waitFor(() => /chunk 4000\/8000/.test(c.out())), 'chunk 1 done: ' + c.out() + c.err());
      assert.ok(await waitFor(() => pidsOf(pids).length >= 2), 'chunk 2 runs');
      await delay(300);
      const mw = pidsOf(pids)[1]; assert.ok(alive(mw), 'the fake mwcli of chunk 2 runs');
      process.kill(-c.child.pid, 'SIGINT');   // what a terminal sends on Ctrl+C: the whole foreground process group
      const x = await c.exit;
      // the CLI's own exit code: 0 (paused), always. The wrapper's: GNU timeout passes the child's code on (0); another timeout (Ubuntu 26.04's
      // uutils) is itself ended by the terminal's SIGINT (130 / SIGINT) while the CLI under it goes on to pause - the CLI is what is tested
      assert.ok(await waitFor(() => fs.existsSync(exitFile), 30000), 'the CLI ended: ' + c.out() + c.err());
      assert.equal(fs.readFileSync(exitFile, 'utf8'), '0', 'the CLI exits 0 (paused); timeout wrapper ' + c.usedTimeout + '; ' + c.out() + c.err());
      if (!c.usedTimeout || GNU_TIMEOUT) assert.equal(x.code, 0, 'exit 0 (paused); timeout wrapper ' + c.usedTimeout + '; ' + c.out() + c.err());
      else assert.ok(x.code === 0 || x.code === 130 || x.signal === 'SIGINT', 'a non-GNU timeout: 0, or ended by the SIGINT itself: ' + JSON.stringify(x));
      assert.match(c.out(), /paused: 6000\/8000 deals \(resume run-/, 'the running chunk FINISHED (6000), the next did not start: ' + c.out());
      assert.doesNotMatch(c.out(), /discarded/); assert.match(c.err(), /pausing at the next chunk boundary/);
      assert.equal(pidsOf(pids).length, 2, 'no further chunk started'); assert.deepEqual(pidsOf(pids).filter(alive), [], 'no mwcli left');
      const runner = TR.createRunner({ store: w.store }), l = runner.list();
      assert.equal(l.length, 1); assert.equal(l[0].status, 'paused'); assert.equal(l[0].dealsDone, 6000);
      assert.deepEqual(fs.readdirSync(path.join(w.dir, 'runs', l[0].runId)).sort(), ['checkpoint-6000.state', 'run.json', 'spec.json'], 'nothing partial (no work dir either)');
      const h = await runner.resume(l[0].runId, { engine: e }); const r = await h.done;
      assert.equal(r.status, 'completed'); assert.equal(r.stateSha256, ref.stateSha256, 'Ctrl+C paused + resumed == uninterrupted');
      w.store.remove(r.key);
    }
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

test('M6.5 P CLI (P-1): Ctrl+C twice (more than 1 s apart) or SIGTERM stops NOW: the chunk is discarded, the last checkpoint kept (paused), no child, no partial file', { skip: process.platform === 'win32' ? 'POSIX process groups (Windows: NOT RUN)' : false, timeout: 90000 }, async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), ref = await train(w, e, SPEC.shared, 6000); w.store.remove(ref.key);
    const a = await train(w, e, SPEC.shared, 2000);
    for (const how of ['double-sigint', 'sigterm']) {
      const pids = path.join(w.base, 'pids-' + how);
      const c = cliChild(['resume', '--entry', a.key, '--deals', '6000', '--chunk', '4000', '--store', w.dir], { FAKE_TRAIN_MS_PER_K: '2500', FAKE_TRAIN_PIDS: pids, FAKE_TRAIN_HELPER: '1' });
      assert.ok(await waitFor(() => pidsOf(pids).length >= 2), 'the chunk runs (fake + helper)');
      await delay(300);
      const t0 = Date.now();
      if (how === 'double-sigint') { process.kill(-c.child.pid, 'SIGINT'); await delay(1300); process.kill(-c.child.pid, 'SIGINT'); } else process.kill(c.child.pid, 'SIGTERM');
      const x = await c.exit;
      assert.ok(Date.now() - t0 < 6000, how + ': stopped before the 10 s chunk ended (' + (Date.now() - t0) + ' ms)');
      assert.equal(x.code, 0, how + ': ' + c.out() + c.err()); assert.match(c.out(), /paused: 2000\/6000 deals \(the running chunk of 4000 deals was discarded/, c.out());
      assert.ok(await waitFor(() => pidsOf(pids).every((p) => !alive(p)), 3000), how + ': the fake and its helper are gone');
      const runner = TR.createRunner({ store: w.store }), l = runner.list(), rr = runner.read(l[0].runId);
      assert.equal(l[0].status, 'paused'); assert.equal(rr.lostChunks.length, 1); assert.equal(rr.lostChunks[0].deals, 4000); assert.equal(rr.lostChunks[0].by, 'stop');
      assert.deepEqual(fs.readdirSync(path.join(w.dir, 'runs', l[0].runId)).sort(), ['checkpoint-2000.state', 'run.json', 'spec.json'], how + ': the partial chunk output is removed');
      const h = await runner.resume(l[0].runId, { engine: e }); const r = await h.done;
      assert.equal(r.stateSha256, ref.stateSha256, how + ': stopped + resumed == uninterrupted'); w.store.remove(r.key);
    }
    // stop() of the runner API directly
    const runner = TR.createRunner({ store: w.store });
    const h = await runner.start({ engine: fakeEngine(BA, [], { FAKE_TRAIN_MS_PER_K: '2000' }), specText: SPEC.shared, deals: 4000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'stop-api',
      onProgress: (p) => { if (p.event === 'chunk-start' && p.dealsDone === 2000) setTimeout(() => h.stop(), 300); } });
    const r = await h.done; assert.equal(r.status, 'paused'); assert.equal(r.dealsDone, 2000); assert.equal(r.chunkLost.deals, 2000);
    assert.deepEqual(files(path.join(w.dir, 'runs', 'stop-api')), ['checkpoint-2000.state', 'run.json', 'spec.json']);
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

test('M6.5 P store (P-2): the index lock - a lock being written is not taken over, a live holder is never taken over (store-locked), an ended holder is; parallel writers lose no index update', { timeout: 120000 }, async () => {
  const w = world();
  try {
    assert.equal(w.store.ensure().ok, true);
    const lockF = path.join(w.dir, 'index.lock'), quick = SS.createStore({ dir: w.dir, lockWaitMs: 300 });
    fs.writeFileSync(lockF, '');   // created with 'wx' by another process, not written yet
    let l = quick.list(); assert.equal(l.ok, false); assert.equal(l.code, SS.CODES.locked, 'an empty fresh lock counts as held'); assert.ok(fs.existsSync(lockF));
    const old = (Date.now() - SS.DEFAULTS.lockStaleMs - 5000) / 1000; fs.utimesSync(lockF, old, old);
    l = quick.list(); assert.equal(l.ok, true, 'an unreadable lock older than the stale age is taken over'); assert.ok(!fs.existsSync(lockF), 'and released');
    const sleeper = cp.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
    try {
      await delay(100);
      fs.writeFileSync(lockF, JSON.stringify({ pid: sleeper.pid, start: SS.procIdentity(sleeper.pid), nonce: 'x' })); fs.utimesSync(lockF, old, old);
      l = quick.list(); assert.equal(l.code, SS.CODES.locked, 'a live holder is never taken over, even after the stale age');
      if (SS.procIdentity(sleeper.pid)) {
        fs.writeFileSync(lockF, JSON.stringify({ pid: sleeper.pid, start: 'another-boot:1', nonce: 'x' }));
        assert.equal(quick.list().ok, true, 'a lock whose pid now belongs to another process (start identity differs) is taken over');
      }
    } finally { sleeper.kill('SIGKILL'); }
    const dead = Number(cp.spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).stdout.trim());
    fs.writeFileSync(lockF, JSON.stringify({ pid: dead, nonce: 'x' })); assert.equal(quick.list().ok, true, 'an ended holder is taken over'); assert.ok(!fs.existsSync(lockF));
    // two processes put 20 entries each at the same time: every one is in the index without a verify()
    const prog = 'const SS=require(' + JSON.stringify(path.join(ROOT, 'analysis/strategy-store.cjs')) + '),fs=require("fs"),path=require("path");'
      + 'const [dir,spec,tag]=process.argv.slice(1),s=SS.createStore({dir}),e={engineId:"p",build:"536fa4e0000000aa",identityVerified:true,resultCompatibleWith:[]};'
      + '(async()=>{for(let i=0;i<20;i++){const f=path.join(dir,"..","st-"+tag+"-"+i);fs.writeFileSync(f,tag+i);const r=await s.put({specText:fs.readFileSync(spec,"utf8"),deals:1000*(tag==="a"?i+1:i+101),engine:e,statePath:f});if(!r.ok){console.log(JSON.stringify(r));process.exit(1);}}})();';
    const ps = ['a', 'b'].map((tag) => new Promise((res) => { const c = cp.spawn(process.execPath, ['-e', prog, w.dir, SPECFILE.shared, tag], { stdio: ['ignore', 'pipe', 'inherit'] }); let o = ''; c.stdout.on('data', (b) => { o += b; }); c.on('exit', (code) => res({ code, o })); }));
    const rs = await Promise.all(ps); for (const r of rs) assert.equal(r.code, 0, r.o);
    const idx = JSON.parse(fs.readFileSync(path.join(w.dir, 'index.json'), 'utf8'));
    assert.equal(Object.keys(idx.entries).length, 40, 'no lost index update'); assert.equal(fs.readdirSync(path.join(w.dir, 'entries')).length, 40);
    assert.ok(!fs.existsSync(lockF)); assert.deepEqual(fs.readdirSync(w.dir).filter((n) => n.startsWith('index.lock')), [], 'no lock temp file left');
  } finally { w.done(); }
});

test('M6.5 P store (P-6): import provenance is durable (imported.json bound to entry.json, survives an index rebuild, checked on load) and the hook reports origin and the producing build', async () => {
  const w = world(), w2 = world();
  try {
    const e = fakeEngine(BA), r = await train(w, e, SPEC.shared, 2000), bun = path.join(w.base, 'p6.emstore');
    assert.equal((await w.store.exportBundle(bun)).ok, true);
    const ejBefore = fs.readFileSync(path.join(w.dir, 'entries', r.key, 'entry.json'));
    const im = await w2.store.importBundle(bun, { engine: e }); assert.equal(im.ok, true, im.message); assert.deepEqual(im.imported, [r.key]);
    const d = path.join(w2.dir, 'entries', r.key);
    assert.deepEqual(files(d), ['entry.json', 'imported.json', 'spec.json', 'state.bin']);
    assert.deepEqual(fs.readFileSync(path.join(d, 'entry.json')), ejBefore, 'entry.json is kept as the producing machine wrote it');
    const ij = JSON.parse(fs.readFileSync(path.join(d, 'imported.json'), 'utf8'));
    assert.equal(ij.format, SS.FORMATS.imported); assert.equal(ij.entryJsonSha256, sha(ejBefore)); assert.equal(ij.identityVerifiedHere, false); assert.equal(ij.sourceOrigin, 'trained'); assert.equal(ij.bundleManifestSha256, im.manifestSha256);
    const g = await w2.store.get(r.key, { engine: e }); assert.equal(g.ok, true); assert.equal(g.origin, 'imported'); g.release();
    assert.equal(w2.store.list().entries[0].origin, 'imported');
    fs.rmSync(path.join(w2.dir, 'index.json'));
    const l = w2.store.list(); assert.equal(l.indexRebuilt, true); assert.equal(l.entries[0].origin, 'imported', 'the origin survives an index rebuild');
    const hk = await SS.analysisHook(w2.store).get({ specText: SPEC.shared, deals: 2000, engine: e });
    assert.equal(hk.hit, 'exact'); assert.equal(hk.origin, 'imported'); assert.equal(hk.entryBuild, BA); assert.equal(hk.stored.threadsRequested, 1); assert.equal(hk.stored.importedAt, ij.importedAt); hk.release();
    const hk1 = await SS.analysisHook(w.store).get({ specText: SPEC.shared, deals: 2000, engine: e }); assert.equal(hk1.origin, 'trained'); hk1.release();
    // a resumable hit names its origin too
    const hr = await SS.analysisHook(w2.store).get({ specText: SPEC.shared, deals: 4000, engine: e }); assert.equal(hr.hit, 'resumable'); assert.equal(hr.origin, 'imported'); assert.equal(hr.entryBuild, BA); hr.release();
    // an edited imported.json fails the check (cache-corrupt, removed)
    ij.entryJsonSha256 = '0'.repeat(64); fs.writeFileSync(path.join(d, 'imported.json'), JSON.stringify(ij));
    const gb = await w2.store.get(r.key, { engine: e }); assert.equal(gb.code, SS.CODES.corrupt); assert.equal(gb.removed, true);
  } finally { w.done(); w2.done(); }
});

test('M6.5 P store (P-8, P-9): leases and run owners are judged by pid AND start identity; a lease of ANOTHER live process blocks eviction, removal and replacement; this process never deletes an entry it holds', { timeout: 60000 }, async () => {
  const w = world();
  try {
    const e = fakeEngine(BA), k = [];
    for (const dd of [1000, 2000, 3000]) k.push((await train(w, e, SPEC.shared, dd)).key);
    // another live process holds k0 (the least recently used entry)
    const prog = 'const SS=require(' + JSON.stringify(path.join(ROOT, 'analysis/strategy-store.cjs')) + ');const s=SS.createStore({dir:process.argv[1]});'
      + 'const rel=s.acquire(process.argv[2]);process.stdout.write("held\\n");process.stdin.on("data",()=>{rel();process.stdout.write("released\\n");});process.stdin.on("end",()=>process.exit(0));';
    const holder = cp.spawn(process.execPath, ['-e', prog, w.dir, k[0]], { stdio: ['pipe', 'pipe', 'inherit'] });
    let ho = ''; holder.stdout.on('data', (b) => { ho += b; });
    try {
      assert.ok(await waitFor(() => /held/.test(ho), 10000), 'the other process holds k0');
      assert.equal(w.store.inUse(k[0]), true, 'a lease of another live process');
      const pr = w.store.setLimits({ maxEntries: 1 });
      assert.equal(pr.ok, true); assert.ok(w.store.list().entries.some((x) => x.key === k[0]), 'the entry held by the other process is not evicted although it is the oldest');
      assert.equal(w.store.remove(k[0]).code, SS.CODES.inUse);
      // corrupt it: get / verify report it but do not delete it; put over it is refused (cache-in-use) and the folder stays
      const sb = path.join(w.dir, 'entries', k[0], 'state.bin'); fs.appendFileSync(sb, 'x');
      const g = await w.store.get(k[0], { engine: e }); assert.equal(g.code, SS.CODES.corrupt); assert.equal(g.removed, false);
      const v = await w.store.verify({ keys: [k[0]] }); assert.equal(v.kept.length, 1); assert.ok(fs.existsSync(sb));
      const st0 = path.join(w.base, 'p8.state'); fs.writeFileSync(st0, 'new');
      const pp = await w.store.put({ specText: SPEC.shared, deals: 1000, engine: e, statePath: st0 }); assert.equal(pp.code, SS.CODES.inUse); assert.ok(fs.existsSync(sb), 'not replaced while held');
      holder.stdin.write('x\n'); assert.ok(await waitFor(() => /released/.test(ho), 10000));
      assert.equal(w.store.inUse(k[0]), false);
      const g2 = await w.store.get(k[0], { engine: e }); assert.equal(g2.code, SS.CODES.corrupt); assert.equal(g2.removed, true, 'removed once nobody holds it');
    } finally { holder.stdin.end(); holder.kill('SIGKILL'); }
    // this process holds an entry and a second load finds it corrupt: it is NOT deleted under the holder
    assert.equal(w.store.setLimits({ maxEntries: 1000 }).ok, true);
    const k5 = (await train(w, e, SPEC.shared, 5000)).key, mine = await w.store.get(k5, { engine: e });
    fs.appendFileSync(path.join(w.dir, 'entries', k5, 'state.bin'), 'x');
    const g3 = await w.store.get(k5, { engine: e }); assert.equal(g3.code, SS.CODES.corrupt); assert.equal(g3.removed, false); assert.ok(fs.existsSync(mine.statePath), 'the holder keeps its file');
    mine.release(); assert.equal((await w.store.get(k5, { engine: e })).removed, true);
    // pid reuse: a lease / run owner naming a LIVE pid with another start identity is ignored (Linux /proc; elsewhere pid only)
    if (SS.procIdentity(process.pid)) {
      const sleeper = cp.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });
      try {
        await delay(100);
        const kk = (await train(w, e, SPEC.shared, 6000)).key;
        fs.mkdirSync(path.join(w.dir, 'leases', kk), { recursive: true });
        fs.writeFileSync(path.join(w.dir, 'leases', kk, sleeper.pid + '-1-aaaa'), JSON.stringify({ pid: sleeper.pid, start: 'another-boot:1' }));
        assert.equal(w.store.inUse(kk), false, 'a stale lease whose pid was reused does not pin the entry');
        fs.writeFileSync(path.join(w.dir, 'leases', kk, sleeper.pid + '-2-bbbb'), JSON.stringify({ pid: sleeper.pid, start: SS.procIdentity(sleeper.pid) }));
        assert.equal(w.store.inUse(kk), true, 'the same pid with its own start identity holds it');
        fs.rmSync(path.join(w.dir, 'leases', kk), { recursive: true, force: true });
        // a run whose owner pid now belongs to another process reads interrupted (resumable, discardable), not running
        const runner = TR.createRunner({ store: w.store });
        const h = await runner.start({ engine: e, specText: SPEC.shared, deals: 4000, chunkDeals: 2000, threads: 1, memMiB: 512, runId: 'reuse', onProgress: (p) => { if (p.event === 'chunk-start') h.pause(); } });
        await h.done;
        const rf = path.join(w.dir, 'runs', 'reuse', 'run.json'), run = JSON.parse(fs.readFileSync(rf, 'utf8'));
        run.status = 'running'; run.owner = { pid: sleeper.pid, start: 'another-boot:1', token: 'other' }; fs.writeFileSync(rf, JSON.stringify(run));
        assert.equal(TR.createRunner({ store: w.store }).list()[0].status, 'interrupted');
        run.owner.start = SS.procIdentity(sleeper.pid); fs.writeFileSync(rf, JSON.stringify(run));
        assert.equal(TR.createRunner({ store: w.store }).list()[0].status, 'running', 'the real owner (pid + start) is running');
        assert.equal(TR.createRunner({ store: w.store }).discard('reuse').code, TR.CODES.active);
      } finally { sleeper.kill('SIGKILL'); }
    }
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); }
});

// ------------------------------------------------------------------------------------------------ REAL engines
const M36 = process.env.EIGHTMAX_M65_MWCLI && path.isAbsolute(process.env.EIGHTMAX_M65_MWCLI) && fs.existsSync(process.env.EIGHTMAX_M65_MWCLI) ? process.env.EIGHTMAX_M65_MWCLI : null;
const REAL36 = !!(M36 && process.platform === 'linux' && (!process.env.EIGHTMAX_M65_MWCLI_SHA256 || process.env.EIGHTMAX_M65_MWCLI_SHA256 === shaFile(M36)));
const M35 = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL35 = !!(M35 && fs.existsSync(M35) && process.platform === 'linux' && shaFile(M35) === SI.PINNED.linuxMwcli.sha256);
const NO36 = REAL36 ? false : 'EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path)';
const NO35 = REAL35 ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35';
const EVIDENCE = { format: 'eightmax-store-equality-evidence', version: 1, cases: [] };
function saveEvidence() { const f = process.env.EIGHTMAX_M65_STORE_EVIDENCE; if (f && path.isAbsolute(f)) fs.writeFileSync(f, JSON.stringify(EVIDENCE, null, 1) + '\n'); }
/** A real engine through the engine manager (dev override with its SHA-256: identity verified). */
async function realEngine(program, base) {
  const m = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: path.join(base, 'mwork'), env: { EIGHTMAX_M65_MWCLI: program, EIGHTMAX_M65_MWCLI_SHA256: shaFile(program) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
  fs.mkdirSync(path.join(base, 'data'), { recursive: true }); fs.mkdirSync(path.join(base, 'mwork'), { recursive: true });
  const c = await m.current({}); assert.equal(c.ok, true, JSON.stringify(c)); assert.equal(c.engine.identityVerified, true);
  return c.engine;
}
const CASES = [
  { name: 'shared streams, default 32-bit training stream (river HU)', spec: 'shared', deals: 30000, chunk: 10000, small: 10000, mem: 512 },
  { name: 'shared streams, philox64 training streams (river HU)', spec: 'philox', deals: 30000, chunk: 10000, small: 10000, mem: 512 },
  { name: 'deal streams, batchDeals 8 (4-seat preflop)', spec: 'deal8', deals: 24000, chunk: 8000, small: 8000, mem: 1024 },
];
test('M6.5 P REAL 5.36: saved state bytes of chunked, paused + resumed, store-resumed and 2-thread-resumed runs == uninterrupted (shared and deal streams)', { skip: NO36, timeout: 900000 }, async (t) => {
  const w = world();
  try {
    const e = await realEngine(M36, w.base);
    EVIDENCE.engine = { build: e.build, programSha256: e.programSha256, program: M36 }; EVIDENCE.at = new Date().toISOString();
    for (const c of CASES) {
      const spec = SPEC[c.spec], row = { case: c.name, spec: path.basename(SPECFILE[c.spec]), specSha256: sha(spec), totalDeals: c.deals, chunkDeals: c.chunk, threads: 1, memMiB: c.mem };
      const st = (x) => { const s = SS.createStore({ dir: path.join(w.base, 's-' + c.spec + '-' + x) }); return { dir: s.dir, store: s }; };
      const one = await train(st('one'), e, spec, c.deals, c.deals, { memMiB: c.mem });
      assert.equal(one.status, 'completed', JSON.stringify(one)); row.uninterrupted = one.stateSha256; row.stateBytes = one.stateBytes; row.key = one.key;
      const ch = await train(st('chunk'), e, spec, c.deals, c.chunk, { memMiB: c.mem }); row.chunked = ch.stateSha256; row.chunks = ch.chunks.map((x) => x.deals);
      // pause after chunk 1, resume in a new runner
      const sp = st('pause'), rn = TR.createRunner({ store: sp.store });
      const h = await rn.start({ engine: e, specText: spec, deals: c.deals, chunkDeals: c.chunk, threads: 1, memMiB: c.mem, runId: 'p', onProgress: (p) => { if (p.event === 'chunk-start' && p.dealsDone === 0) h.pause(); } });
      const pr = await h.done; assert.equal(pr.status, 'paused'); assert.deepEqual(children(), [], 'no mwcli after the pause');
      row.pausedAtDeals = pr.dealsDone; row.pausedCheckpoint = pr.checkpoint.sha256;
      const h2 = await TR.createRunner({ store: sp.store }).resume('p', { engine: e }); const rr = await h2.done; row.pausedResumed = rr.stateSha256;
      // store resume: an entry of `small` deals continued to the total
      const ss = st('entry'), small = await train(ss, e, spec, c.small, c.small, { memMiB: c.mem }); row.smallEntry = small.stateSha256;
      const sr = await train(ss, e, spec, c.deals, c.chunk, { memMiB: c.mem, fromEntry: small.key }); row.storeResumed = sr.stateSha256;
      // a chunk with 2 threads in the middle (short labelled thread check: training is thread-count independent)
      const s2 = st('thr'), r2a = TR.createRunner({ store: s2.store });
      const ha = await r2a.start({ engine: e, specText: spec, deals: c.deals, chunkDeals: c.chunk, threads: 1, memMiB: c.mem, runId: 't', onProgress: (p) => { if (p.event === 'chunk-start' && p.dealsDone === 0) ha.pause(); } });
      await ha.done; const hb = await TR.createRunner({ store: s2.store }).resume('t', { engine: e, threads: 2 }); const rb = await hb.done; row.resumedWith2Threads = rb.stateSha256; row.threadsUsedAfterResume = rb.chunks[rb.chunks.length - 1].threadsUsed;
      // P-5: the 2-thread check is a real check only where mwcli used 2 threads (deal streams); shared streams train on one thread
      row.threadCheck = row.threadsUsedAfterResume >= 2 ? 'meaningful: the resumed chunks used ' + row.threadsUsedAfterResume + ' threads' : 'trivial: mwcli used ' + row.threadsUsedAfterResume + ' thread (shared action stream)';
      if (c.spec === 'deal8' && os.cpus().length >= 2) assert.ok(row.threadsUsedAfterResume >= 2, 'deal streams: the resumed chunks really used 2 threads (' + row.threadsUsedAfterResume + ')');
      const same = ['chunked', 'pausedResumed', 'storeResumed', 'resumedWith2Threads'].filter((k) => row[k] === row.uninterrupted), diff = ['chunked', 'pausedResumed', 'storeResumed', 'resumedWith2Threads'].filter((k) => row[k] !== row.uninterrupted);
      row.identical = same; row.notIdentical = diff;
      EVIDENCE.cases.push(row); saveEvidence();
      t.diagnostic(c.name + ': uninterrupted ' + row.uninterrupted.slice(0, 16) + ' (' + row.stateBytes + ' bytes); identical: ' + same.join(', ') + (diff.length ? '; NOT identical: ' + diff.join(', ') : ''));
      assert.deepEqual(diff, [], c.name + ': every variant equals the uninterrupted state bytes');
      for (const s of fs.readdirSync(w.base).filter((n) => n.startsWith('s-' + c.spec))) rm(path.join(w.base, s));   // states are small here; removed anyway
    }
  } finally { w.done(); }
});

test('M6.5 P REAL 5.36: interrupted recovery with the real mwcli (training process killed mid-chunk) == uninterrupted', { skip: NO36, timeout: 300000 }, async () => {
  const w = world();
  try {
    const e = await realEngine(M36, w.base);
    const ref = await train(world2(), e, SPEC.deal8, 160000, 160000, { memMiB: 1024 });
    const child = cp.spawn(process.execPath, [CHILD, w.dir, SPECFILE.deal8, '160000', '40000', 'crash-real', M36], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; child.stdout.on('data', (b) => { out += b; }); child.stderr.on('data', (b) => { out += b; });
    for (let i = 0; i < 1200 && !/"event":"chunk","runId"/.test(out); i++) await delay(50);
    assert.match(out, /"event":"chunk"/, out.slice(0, 300));
    await delay(400);
    const tree = MB.descendantsOf(child.pid); process.kill(child.pid, 'SIGKILL'); for (const p of tree) { try { process.kill(p, 'SIGKILL'); } catch (x) { /* gone */ } }
    await new Promise((r) => (child.exitCode !== null || child.signalCode !== null ? r() : child.on('exit', r)));
    const runner = TR.createRunner({ store: w.store }), l = runner.list();
    assert.equal(l[0].status, 'interrupted'); assert.ok(l[0].dealsDone >= 40000 && l[0].dealsDone < 160000);
    const h = await runner.resume('crash-real', { engine: e }); const r = await h.done;
    assert.equal(r.status, 'completed'); assert.equal(r.stateSha256, ref.stateSha256, 'interrupted + recovered == uninterrupted (real 5.36, deal streams)');
    EVIDENCE.interrupted = { spec: 'deal-stream-b8.spec.json', totalDeals: 160000, chunkDeals: 40000, killedAfterDeals: l[0].dealsDone, uninterrupted: ref.stateSha256, recovered: r.stateSha256, identical: r.stateSha256 === ref.stateSha256 }; saveEvidence();
    assert.deepEqual(await noChildren(), []);
  } finally { w.done(); for (const d of W2.splice(0)) rm(d); }
});

test('M6.5 P REAL 5.36: cancel kills mwcli mid-chunk and removes the partial state', { skip: NO36, timeout: 120000 }, async () => {
  const w = world();
  try {
    const e = await realEngine(M36, w.base), runner = TR.createRunner({ store: w.store });
    const h = await runner.start({ engine: e, specText: SPEC.deal8, deals: 2000000, chunkDeals: 1000000, threads: 1, memMiB: 1024, runId: 'c' });
    let seen = []; for (let i = 0; i < 100 && !seen.length; i++) { await delay(50); seen = children(); }
    assert.ok(seen.length >= 1, 'mwcli runs'); await delay(500);
    const t0 = Date.now(); h.cancel(); const r = await h.done; assert.equal(r.status, 'cancelled'); assert.ok(Date.now() - t0 < 4000);
    assert.deepEqual(await noChildren(), [], 'no mwcli left'); assert.ok(!fs.existsSync(path.join(w.dir, 'runs', 'c')));
    assert.deepEqual(w.store.list().entries, []);
  } finally { w.done(); }
});

test('M6.5 P REAL 5.35 + 5.36: a 5.35 state is reused by 5.36 (resultCompatibleWith); a 5.36 entry is refused by 5.35 (incompatible build); 5.36 continues a 5.35 checkpoint == 5.35 uninterrupted', { skip: NO35 || NO36, timeout: 300000 }, async () => {
  const w = world();
  try {
    const e35 = await realEngine(M35, path.join(w.base, 'e35')), e36 = await realEngine(M36, path.join(w.base, 'e36'));
    assert.ok(e36.canReuse(e35.build), '5.36 lists the 5.35 build'); assert.equal(e35.canReuse(e36.build), false);
    const a = await train(w, e35, SPEC.shared, 20000), g = await w.store.lookup({ specText: SPEC.shared, deals: 20000, engine: e36 });
    assert.equal(g.ok, true); assert.equal(g.key, a.key); assert.equal(g.entry.keyFields.engineBuild, e35.build); g.release();
    const b = await train(w, e36, SPEC.philox, 20000);
    assert.equal((await w.store.lookup({ specText: SPEC.philox, deals: 20000, engine: e35 })).code, SS.CODES.miss);
    const gb = await w.store.get(b.key, { engine: e35 }); assert.equal(gb.code, SS.CODES.incompatible);
    // a 5.35 paused run continued by 5.36, compared with 5.35 in one run
    const ref = await train(world2(), e35, SPEC.deal8, 24000, 24000, { memMiB: 1024 });
    const rn = TR.createRunner({ store: w.store });
    const h = await rn.start({ engine: e35, specText: SPEC.deal8, deals: 24000, chunkDeals: 8000, threads: 1, memMiB: 1024, runId: 'x', onProgress: (p) => { if (p.event === 'chunk-start' && p.dealsDone === 0) h.pause(); } });
    await h.done; const h2 = await rn.resume('x', { engine: e36 }); const r = await h2.done;
    assert.equal(r.stateSha256, ref.stateSha256, '5.35 chunk + 5.36 chunks == 5.35 uninterrupted');
    EVIDENCE.crossBuild = { build535: e35.build, build536: e36.build, reused535By536: true, refused536By535: gb.code, deal8_24000_535: ref.stateSha256, mixed535then536: r.stateSha256, identical: r.stateSha256 === ref.stateSha256 }; saveEvidence();
  } finally { w.done(); for (const d of W2.splice(0)) rm(d); }
});

test('M6.5 P REAL 5.36: linked analysis with opts.store - stages stored, reused (stable result identical) and resumed to a larger budget (== fresh training)', { skip: NO36, timeout: 1800000 }, async () => {
  const L = require('../analysis/linked-analyzer.cjs'), R = require('../src/solver-analysis-result.js'), REC = require('../tools/record-hands-0370m64.cjs');
  const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios, s = SCEN.find((x) => x.name === 'first-in-CO');
  const rec = REC.runScenario(Object.assign({ label: s.name }, s.script)).record;
  const w = world();
  try {
    const work = path.join(w.base, 'work'); fs.mkdirSync(work);
    const m = EM.createManager({ root: ROOT, dataDir: path.join(w.base, 'data'), workBase: work, env: { EIGHTMAX_M65_MWCLI: M36, EIGHTMAX_M65_MWCLI_SHA256: shaFile(M36) }, buildIdTimeoutMs: 8000, capabilitiesTimeoutMs: 8000 });
    const hook = SS.analysisHook(w.store), small = { budgets: { preflop: 20000, flop: 20000 }, limits: { threads: 1, memMiB: 2048, evSamples: 2000 }, qualityGate: 'record' }; // store mechanics; at 20k deals the enforced gate (tests/linked-quality-0370m65) refuses ev-ci95
    const run = (o, withStore) => L.analyzeLinked(rec, 8, Object.assign({}, small, o || {}, withStore ? { store: hook } : {}), { engineManager: m, root: ROOT, workBase: work });
    const r1 = await run({}, true);
    assert.equal(r1.resultClass, 'approximate', JSON.stringify(r1.errors)); assert.deepEqual(r1.linked.stages.map((x) => x.measurements.store.hit), ['trained', 'trained']);
    assert.equal(w.store.list().entries.length, 2);
    const k0 = r1.linked.stages[0].measurements.store.key, ent1 = JSON.parse(fs.readFileSync(path.join(w.dir, 'entries', r1.linked.stages[1].measurements.store.key, 'entry.json'), 'utf8'));
    assert.deepEqual(ent1.upstream, [k0], 'the flop stage records the preflop stage key');
    // P-7: the stored training's own run figures (here edited to 2 threads, as if another request trained it) never enter the stable result
    for (const st of r1.linked.stages) { const f = path.join(w.dir, 'entries', st.measurements.store.key, 'entry.json'), v = JSON.parse(fs.readFileSync(f, 'utf8')); v.train.threadsUsed = 2; v.train.threadsRequested = 2; fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); }
    const r2 = await run({}, true);
    assert.deepEqual(r2.linked.stages.map((x) => x.measurements.store.hit), ['exact', 'exact']);
    assert.equal(R.canonical(r2, { stable: true }), R.canonical(r1, { stable: true }), 'a stored stage gives the identical stable result (stored with other thread figures)');
    for (const st of r2.linked.stages) {
      assert.ok(!('threadsUsed' in st), 'the thread count is a measurement, not part of the stage record');
      assert.equal(st.measurements.threadsUsed, null, 'no training ran for a stored stage'); assert.equal(st.measurements.threadsRequested, 1); assert.equal(st.measurements.wallSeconds, null);
      assert.equal(st.measurements.store.origin, 'trained'); assert.match(String(r1.solver.build), /^[0-9a-f]{16}$/); assert.equal(st.measurements.store.entryBuild, r1.solver.build); assert.equal(st.measurements.store.stored.threadsUsed, 2);
    }
    for (const st of r1.linked.stages) assert.equal(st.measurements.threadsUsed, 1);
    // an imported store: the same stable result, origin imported in the stage measurements
    const bun = path.join(w.base, 'linked.emstore'), wi = world();
    try {
      assert.equal((await w.store.exportBundle(bun)).ok, true); assert.equal((await wi.store.importBundle(bun, {})).ok, true);
      const ri = await L.analyzeLinked(rec, 8, Object.assign({}, small, { store: SS.analysisHook(wi.store) }), { engineManager: m, root: ROOT, workBase: work });
      assert.deepEqual(ri.linked.stages.map((x) => [x.measurements.store.hit, x.measurements.store.origin]), [['exact', 'imported'], ['exact', 'imported']]);
      assert.equal(R.canonical(ri, { stable: true }), R.canonical(r1, { stable: true }));
    } finally { wi.done(); }
    // larger flop budget: stage 1 resumed from the stored 20000-deal state; equals a fresh run without the store
    const r3 = await run({ budgets: { preflop: 20000, flop: 40000 } }, true);
    assert.deepEqual(r3.linked.stages.map((x) => x.measurements.store.hit), ['exact', 'resumed']); assert.equal(r3.linked.stages[1].measurements.store.fromDeals, 20000);
    const r4 = await run({ budgets: { preflop: 20000, flop: 40000 } }, false);
    assert.equal(r3.linked.stages[1].stateSha256, r4.linked.stages[1].stateSha256, 'resumed stage state == fresh stage state');
    assert.equal(R.canonical(r3, { stable: true }), R.canonical(r4, { stable: true }), 'and the whole stable result');
    EVIDENCE.linked = { record: 'first-in-CO', k: 8, stage0State: r1.linked.stages[0].stateSha256, stage1State20k: r1.linked.stages[1].stateSha256, stage1State40kResumed: r3.linked.stages[1].stateSha256,
      stage1State40kFresh: r4.linked.stages[1].stateSha256, reuseStableIdentical: true, resumeStableIdentical: true }; saveEvidence();
    assert.deepEqual(files(work).filter((f) => /\.state$/.test(f)), [], 'no state file left in the work dir');
    assert.equal(w.store.inUse(k0), false, 'the leases are released after the analysis');
  } finally { w.done(); }
});
