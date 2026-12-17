// EightMax 5.36 (EightMax Solver API 1.0, SOLVER-API-1.0.md; design m65 2.1, 2.2, 2.5).
//   the version is 5.36; the growable tables of the multiway engine are reserved tables (source/native/es_reserved.hpp)
//   --capabilities: the API 1.0 document; its verbs are exactly the verbs main() dispatches
//   --hardware: the measured rule v2 of SOLVER-API-1.0.md 3.2 (threadsDeal min(L, 2)), from the numbers it reports
//   --ranges: one call gives every seat's reach at one node; every reach is --node's hands.items[i].reach, bit for bit
//            (preflop root, several seats, a postflop root, board-blocked hands, missing rows = uniform fallback)
//   reserved tables: EIGHTMAX_RESERVED_TABLES=0 (the 5.35 vectors), =fail (reservation refused) and the default give
//            the same state; where the 5.35 vectors stop at the memory limit the reserved tables complete, and the
//            stopped state is the state of an uninterrupted run of the same length
//   small budgets (review S-R1): never fewer deals than the 5.35 vectors, the same state wherever they complete, down
//            to the smallest budget they complete at; a reserved table charges at most the vector's bytes
//   relocation (S-R7, EIGHTMAX_RESERVED_TABLES=small): a table that outgrows its reservation moves to the heap, same state
//   vector mode at memory-limited stops (S-R2): every 5.35 counter, tableCapacityBytes included (EM_TEST_MWCLI_535)
//   the compatibility suite tests/compat (design 2.5, S-R5), with its --ranges checks
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.join(__dirname, '..'), root = path.join(src, '..'), native = path.join(src, 'native');
const { cli } = require('./native_build.js');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em536-'));
const C = cli(), skip = !C.cli && C.why;
function run(args, env = {}, cwd) {
  const r = cp.spawnSync(C.cli, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600000, env: { ...process.env, ...env } });
  return r;
}
function ok(args, env, cwd) { const r = run(args, env, cwd); assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-2000)); return r.stdout; }
const lastJson = (text) => JSON.parse(text.trim().split('\n').pop());
const fixture = (file) => JSON.parse(fs.readFileSync(path.join(root, 'studies', file), 'utf8')).variants[0].nativeSpec;

// a hand-built flop-rooted heads-up spec with weighted ranges (as compat/make-specs.cjs builds flop-hu-weighted)
const combo = (a, b) => { if (a > b) [a, b] = [b, a]; let s = 0; for (let i = 0; i < a; i++) s += 51 - i; return s + (b - a - 1); };
function rng(seed) { let x = seed >>> 0; return () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function range(board, count, seed) {
  const r = rng(seed), dead = new Set(board), all = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) if (!dead.has(a) && !dead.has(b)) all.push([combo(a, b), a, b]);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, count).sort((p, q) => p[0] - q[0]).map(([id, a, b]) => [id, a, b, Math.round((0.1 + 0.9 * r()) * 100) / 100]);
}
function flopSpec() {
  const board = [47, 25, 14], n = 2, prior = [5.5, 5.5], folded = [1], common = 0.5;
  const sizes = { 3: { cap: 2, bets: [[2, 0.5]], raises: [[0, 0]] }, 4: { cap: 1, bets: [[2, 0.66]], raises: [] }, 5: { cap: 1, bets: [[2, 0.75]], raises: [] } };
  return { protocol: 4, algorithm: 'external', engine: 'EightMax multiway', n, board, anteOf: [0, 0], device: 'cpu', gpuMiB: 512,
    hands: [range(board, 60, 11), range(board, 60, 12)],
    rules: { stacks: [19.4, 19.4], prior, folded, common, pot0: common + 11 + 1, ownAnte: [0, 0], posted: [0, 0], open: [true, true], pre: false, shove: false, noLimp: false, sizes },
    batchDeals: 1, weighting: 'linear', regretMatching: 'standard', actionStreams: 'shared', actionSeed: 1899539349,
    state: { rng: 1, actionRng: 1899539349, iterations: 0, trainingDeals: 0, stateVisits: 0 } };
}
function train(dir, spec, deals, mib, env = {}, name = 'a.state') {
  fs.writeFileSync(path.join(dir, 'spec.json'), JSON.stringify(spec));
  const info = lastJson(ok(['spec.json', String(deals), '2', name, String(mib)], env, dir));
  return { info, sha: sha(fs.readFileSync(path.join(dir, name))) };
}
// --ranges against one --node call per seat: every reach bit for bit, usesUniform, blockedCount, mass, uniformMass, node object
function compareRanges(dir, request, mib, state = 'a.state') {
  fs.writeFileSync(path.join(dir, 'r.json'), JSON.stringify(request));
  const text = ok(['--ranges', 'spec.json', state, 'r.json', String(mib)], {}, dir), j = JSON.parse(text);
  assert.equal(j.format, 'eightmax-ranges');
  const sum = { hands: 0, uniform: 0, blocked: 0 };
  for (const s of j.seats) {
    const body = { path: request.path || [], rangeSeat: s.seat, offset: 0, limit: 1326 }; if (request.board) body.board = request.board;
    fs.writeFileSync(path.join(dir, 'n.json'), JSON.stringify(body));
    const nt = ok(['--node', 'spec.json', state, 'n.json', String(mib)], {}, dir), nj = JSON.parse(nt);
    assert.deepEqual(j.node, nj.node, 'node object of seat ' + s.seat);
    const items = nj.hands.items; assert.equal(items.length, s.total); assert.equal(s.reach.length, s.total);
    const uni = []; let blocked = 0, mass = 0, um = 0;
    for (const it of items) {
      assert.ok(Object.is(it.reach, s.reach[it.i]), 'seat ' + s.seat + ' hand ' + it.i + ': ' + it.reach + ' vs ' + s.reach[it.i]);
      if (it.reachUsesUniform) uni.push(it.i); if (it.blocked) { blocked++; assert.equal(s.reach[it.i], 0); }
    }
    for (let i = 0; i < s.total; i++) { mass += s.reach[i]; if (uni.includes(i)) um += s.reach[i]; }
    assert.deepEqual(s.usesUniform, uni); assert.equal(s.blockedCount, blocked); assert.ok(Object.is(s.mass, mass)); assert.ok(Object.is(s.uniformMass, um));
    sum.hands += s.total; sum.uniform += uni.length; sum.blocked += blocked;
  }
  return { j, ...sum };
}

test('5.36: the version is 5.36; the six growable tables of the multiway engine are reserved tables with the 5.35 vector as fallback', () => {
  assert.ok(['5.36', '5.37', '5.38'].includes(fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim()));   // 5.37: the version is 5.37
  const r = fs.readFileSync(path.join(native, 'es_reserved.hpp'), 'utf8'), mw = fs.readFileSync(path.join(native, 'mw.cpp'), 'utf8');
  for (const s of ['PROT_NONE', 'MAP_NORESERVE', 'mprotect', 'MEM_RESERVE', 'MEM_COMMIT', 'MEM_RELEASE', 'EIGHTMAX_RESERVED_TABLES', 'tryCharge', 'is_trivially_copyable'])
    assert.ok(r.includes(s), s);
  assert.match(mw, /ReservedTable<double> vals, delta;/); assert.match(mw, /ReservedTable<RowMeta> rows;/);
  assert.match(mw, /ReservedTable<int64_t> hkeys; ReservedTable<int32_t> hrow;/); assert.match(mw, /ReservedTable<int32_t> touched;/);
  assert.doesNotMatch(mw, /std::pmr::vector<(double|RowMeta|int64_t|int32_t)> (vals|rows|hkeys|hrow|touched|k2)\b/);
  const mem = fs.readFileSync(path.join(native, 'es_memory.hpp'), 'utf8');
  for (const s of ['limitBytes()', 'tryCharge(', 'refund(']) assert.ok(mem.includes(s), s);
});

test('5.36 --capabilities: the API 1.0 document; its build is --build-id; its verbs are exactly the verbs main() dispatches', { skip }, () => {
  const text = ok(['--capabilities']); assert.equal(text.split('\n').filter(Boolean).length, 1);
  const c = JSON.parse(text), build = ok(['--build-id']).trim().replace('EightMaxBuild=', '');
  assert.equal(c.format, 'eightmax-solver-capabilities'); assert.ok(['1.0.0', '1.1.0', '1.2.0'].includes(c.apiVersion)); assert.equal(c.engine, 'EightMax');
  // 5.37 S2: apiVersion 1.1.0 (TEST-EXPECTATION-CHANGES-5.37.md section 7)
  assert.equal(c.build, build); assert.equal(c.platform, process.platform === 'win32' ? 'windows-x64' : 'linux-x64');
  // 5.37 T (TEST-EXPECTATION-CHANGES-5.37.md section 9): the 5.36 release build is listed first, then 5.35
  assert.deepEqual(c.resultCompatibleWith, ['7f8469d8a33cab7f', '2e68f567199245a4']); assert.deepEqual(c.protocols, { spec: [1, 3, 4, 5] });
  assert.deepEqual(c.features, { preflopRoot: true, postflopRoot: true, weightedRanges: true, maxSeats: 8, actionStreams: ['shared', 'deal'],
    trainingStreams: ['default', 'philox64'], abstractions: ['exact', 'compact', 'detailed', 'ranked'], gainMethods: ['exact', 'sampled', 'restricted', 'exact-hu'],
    // 5.37 S2 (TEST-EXPECTATION-CHANGES-5.37.md section 7): two new feature fields of --ev, evPolicies and evMaxSamples
    evMethods: ['auto', 'exact', 'sampled'], evPolicies: ['average', 'current', 'averageThenCurrent'], evMaxSamples: 64000000, reservedTables: true, rangesVerb: true, hardwareVerb: true, icmMaxPlayers: 16,
    cash: { model: 'cash-5.20-v1', straddleBB: [2] }, gpu: { cuda: 'equity-and-best-response', opencl: 'equity-and-best-response', training: false } });
  assert.deepEqual(c.limits, { maxSizesPerList: 5, maxCap: 8, maxActionsPerNode: 8, maxDealsDefaultStream: 10000000, memoryMiBMax: 65536 });
  assert.deepEqual(c.verbs.slice(0, 8), ['train', '--node', '--ev', '--gain', '--ranges', '--hardware', '--capabilities', '--build-id']);
  const cpp = fs.readFileSync(path.join(native, 'mwcli.cpp'), 'utf8');
  const dispatched = [...new Set([...cpp.matchAll(/strcmp\(argv\[1\], *"(--[a-z0-9-]+)"\)/g)].map(m => m[1]))].sort();
  assert.deepEqual(c.verbs.filter(v => v !== 'train').sort(), dispatched); assert.equal(new Set(c.verbs).size, c.verbs.length);
  // the usage text names the new verbs
  const u = run([]); assert.equal(u.status, 2); assert.match(u.stderr, /--ranges/); assert.match(u.stderr, /--capabilities \| --hardware/);
  assert.match(cpp.slice(0, 6000), /--ranges spec\.json state request\.json/);
});

test('5.36 --hardware: the measured rule v2 of SOLVER-API-1.0.md from the numbers it reports; advice only', { skip }, () => {
  const h = JSON.parse(ok(['--hardware']));
  assert.equal(h.format, 'eightmax-hardware'); assert.deepEqual(Object.keys(h), ['format', 'logicalProcessors', 'physicalMemoryMiB', 'availableMemoryMiB', 'recommended', 'basis']);
  assert.ok(Number.isInteger(h.logicalProcessors) && h.logicalProcessors >= 1);
  if (process.platform === 'linux') assert.equal(h.logicalProcessors, os.cpus().length);
  assert.ok(h.physicalMemoryMiB >= h.availableMemoryMiB && h.availableMemoryMiB >= 0);
  assert.ok(Math.abs(h.physicalMemoryMiB - os.totalmem() / 1048576) <= 1);
  // 5.36 S3 (review finding S-R4; TEST-EXPECTATION-CHANGES-5.36.md): expectation changed from the provisional heuristic
  // threadsDeal = min(L, 8) with the basis "Heuristic only, ..." to the measured rule v2 of the Workbench's package M:
  // threadsDeal = min(L, 2) (2 threads is the only measured useful count), every other recommended number unchanged.
  assert.deepEqual(h.recommended, { threadsShared: 1, threadsDeal: Math.min(h.logicalProcessors, 2), batchDeals: 8, memoryMiB: Math.floor(Math.min(h.availableMemoryMiB * 0.5, 16384)) });
  assert.deepEqual(Object.keys(h.recommended), ['threadsShared', 'threadsDeal', 'batchDeals', 'memoryMiB']);
  assert.match(h.basis, /^Measured rule v2 \(EightMax Test Workbench 0\.37\.0 M6\.5 package M\), advice only, never applied by the engine: /);
  assert.match(h.basis, /threadsShared 1 \(actionStreams shared trains on one traversal thread/);
  // the measured points: machine, engine, deals, runs, load evidence
  assert.match(h.basis, /2 threads 1\.641x \(i7-13700F PC \(24 logical\), Windows, EightMax 5\.35, 500,000 deals, 1 run\(s\) per count, load evidence: none /);
  assert.match(h.basis, /2 threads 1\.523x \(Xeon development machine \(4 logical\), Linux, EightMax 5\.36, 200,000 deals, 2 run\(s\) per count, load evidence: clean /);
  assert.match(h.basis, /-> threadsDeal = min\(2, logicalProcessors\); batchDeals 8; memoryMiB min\(availableMemoryMiB \* 0\.5, 16384\)\. /);
  assert.match(h.basis, /Provisional until the PC thread sweep \(RUN-0370-MILESTONE6\.5-TESTS\.cmd choice T: /);
  assert.match(h.basis, /The Workbench decides the budgets it uses\.$/);
  assert.doesNotMatch(h.basis, /Heuristic only/);
});

test('5.36 --ranges: preflop roots with several seats, every seat and every hand, equal --node reach bit for bit (AKQ, ICM, btn25)', { skip, timeout: 900000 }, () => {
  const d1 = tmp(); train(d1, fixture('known-akq-river.emfix.json'), 20000, 64);
  for (const p of [[], [1]]) { const r = compareRanges(d1, { path: p }, 64); assert.equal(r.j.seats.length, 2); }
  const d2 = tmp(); train(d2, fixture('icm8-bb-call-small.emfix.json'), 50000, 256);
  for (const p of [[], [1], [1, 0]]) { const r = compareRanges(d2, { path: p }, 256); assert.ok(r.j.seats.length >= 2); }
  const d3 = tmp(), b = fixture('btn25-open.emfix.json'); train(d3, b, 20000, 512);
  for (const p of [[], [1], [1, 0]]) { const r = compareRanges(d3, { path: p }, 512); assert.equal(r.j.seats.length, b.n); assert.equal(r.hands, b.hands.reduce((s, x) => s + x.length, 0)); }
  // a seat list in its own order; one state load gives the same numbers as one call per seat
  const all = compareRanges(d3, { path: [1, 0] }, 512).j, some = compareRanges(d3, { path: [1, 0], seats: [2, 0] }, 512).j;
  assert.deepEqual(some.seats.map(s => s.seat), [2, 0]); assert.deepEqual(some.seats[0], all.seats[2]); assert.deepEqual(some.seats[1], all.seats[0]);
  for (const d of [d1, d2, d3]) fs.rmSync(d, { recursive: true, force: true });
});

test('5.36 --ranges: a postflop root, board-blocked hands and missing rows (uniform fallback), equal --node reach bit for bit', { skip, timeout: 900000 }, () => {
  const d = tmp(), spec = flopSpec(), blockTurn = spec.hands[0][0][1]; train(d, spec, 3000, 256);
  const root = compareRanges(d, { path: [] }, 256); assert.equal(root.j.node.street, 'flop'); assert.equal(root.hands, 120);
  compareRanges(d, { path: [0, 1] }, 256);
  const blocked = compareRanges(d, { path: [0, 0], board: [blockTurn] }, 256); assert.ok(blocked.blocked > 0, 'blocked hands');
  const missing = compareRanges(d, { path: [0, 0, 0], board: [blockTurn] }, 256); assert.ok(missing.uniform > 0, 'hands with missing rows'); assert.ok(missing.blocked > 0);
  for (const s of missing.j.seats) assert.ok(s.uniformMass <= s.mass);
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.36 --ranges: refused requests (400) and the exit codes of SOLVER-API-1.0.md', { skip, timeout: 300000 }, () => {
  const d = tmp(); train(d, fixture('known-akq-river.emfix.json'), 2000, 64);
  for (const [body, re] of [[{ path: [1], seats: [] }, /at least one seat/], [{ path: [1], seats: [0, 0] }, /twice/], [{ path: [1], seats: [2] }, /seats/],
    [{ path: [1], other: 1 }, /other/], [{ path: [9] }, /./], [{ path: [1], seats: [-1] }, /seats/]]) {
    fs.writeFileSync(path.join(d, 'q.json'), JSON.stringify(body));
    const r = run(['--ranges', 'spec.json', 'a.state', 'q.json', '64'], {}, d);
    assert.equal(r.status, 1, JSON.stringify(body)); assert.match(r.stderr, /^error 4\d\d: /); assert.match(r.stderr, re); assert.equal(r.stdout, '');
  }
  fs.writeFileSync(path.join(d, 'q.json'), '{"path":[1]}');
  let r = run(['--ranges', 'spec.json', 'missing.state', 'q.json', '64'], {}, d); assert.equal(r.status, 1); assert.match(r.stderr, /^error: /);
  r = run(['--ranges', 'spec.json', 'a.state', 'q.json', 'x'], {}, d); assert.equal(r.status, 2); assert.match(r.stderr, /bad memoryMiB/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.36 reserved tables: EIGHTMAX_RESERVED_TABLES=0, =fail and the default train the same state; mw_info reports the mode', { skip, timeout: 900000 }, () => {
  for (const [file, deals, mib] of [['known-akq-river.emfix.json', 20000, 64], ['icm8-bb-call-small.emfix.json', 50000, 256], ['btn25-open.emfix.json', 30000, 512]]) {
    const d = tmp(), spec = fixture(file);
    const a = train(d, spec, deals, mib, {}, 'r.state'), b = train(d, spec, deals, mib, { EIGHTMAX_RESERVED_TABLES: '0' }, 'h.state'), c = train(d, spec, deals, mib, { EIGHTMAX_RESERVED_TABLES: 'fail' }, 'f.state');
    assert.equal(a.sha, b.sha, file); assert.equal(a.sha, c.sha, file);
    assert.equal(a.info.reservedTables.mode, 'reserved'); assert.equal(a.info.reservedTables.fallback, 0); assert.equal(a.info.reservedTables.processFallbacks, 0);
    assert.equal(b.info.reservedTables.mode, 'fallback'); assert.equal(b.info.reservedTables.reserved, 0); assert.equal(b.info.reservedTables.processFallbacks, 0);
    assert.equal(c.info.reservedTables.mode, 'fallback'); assert.ok(c.info.reservedTables.processFallbacks > 0);
    // every counter of the training line but the measured ones (timings, peaks) and reservedTables is the 5.35 number:
    // tableCapacityBytes reports the capacity the 5.35 vectors would have (the committed pages are committedBytes)
    for (const k of ['iterations', 'trainingDeals', 'rows', 'states', 'tableMiB', 'stateVisits', 'tableCapacityBytes', 'scratchBudgetBytes', 'transientLimitPerDealBytes', 'limitReached']) { assert.equal(a.info[k], b.info[k], k); assert.equal(a.info[k], c.info[k], k); }
    assert.ok(a.info.reservedTables.committedBytes > 0 && a.info.reservedTables.reservedBytes >= a.info.reservedTables.committedBytes);
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('5.36 reserved tables: btn25 100,000 deals at 64 MiB: the 5.35 vectors stop at the limit, the reserved tables complete; the stopped state is an uninterrupted run of its length', { skip, timeout: 900000 }, () => {
  const d = tmp(), spec = fixture('btn25-open.emfix.json');
  const heap = train(d, spec, 100000, 64, { EIGHTMAX_RESERVED_TABLES: '0' }, 'h.state');
  assert.equal(heap.info.limitReached, true); assert.ok(heap.info.iterations > 0 && heap.info.iterations < 100000, String(heap.info.iterations));
  const full = train(d, spec, 100000, 64, {}, 'r.state'); assert.equal(full.info.limitReached, false); assert.equal(full.info.iterations, 100000);
  assert.ok(full.info.tablePeakBytes < 64 * 1048576);
  const same = train(d, spec, heap.info.iterations, 64, {}, 's.state'); assert.equal(same.info.limitReached, false); assert.equal(same.sha, heap.sha);
  // the same with a large budget: both complete with one state
  const big = train(d, spec, 100000, 1024, { EIGHTMAX_RESERVED_TABLES: '0' }, 'b.state'); assert.equal(big.info.limitReached, false); assert.equal(big.sha, full.sha);
  fs.rmSync(d, { recursive: true, force: true });
});

// 5.36 fix S-R1: a reserved table never charges the budget more than the 5.35 vector would hold after the same calls,
// so a training the vectors complete also completes with reserved tables, with the same state, at every budget.
// The 5.35 reference is EIGHTMAX_RESERVED_TABLES=0 (the vector code path); with EM_TEST_MWCLI_535 (a 5.35 mwcli,
// build 2e68f567199245a4) the vector mode is also compared with 5.35 itself, including tableCapacityBytes at the stops.
const M535 = process.env.EM_TEST_MWCLI_535 || '';
function trainWith(bin, dir, deals, mib, env, name) {
  const r = cp.spawnSync(bin, ['spec.json', String(deals), '1', name, mib.toFixed(9)], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 600000, env: { ...process.env, ...env } });
  if (r.status === 1 && /budget is too small/.test(r.stderr)) return { refused: r.stderr, info: { limitReached: true } };   // a study too small to open
  assert.equal(r.status, 0, (r.stderr || '') + (r.stdout || '').slice(-2000));
  const info = lastJson(r.stdout), file = path.join(dir, name), s = sha(fs.readFileSync(file)); fs.rmSync(file, { force: true });
  return { info, sha: s };
}
function budgetPoint(dir, deals, mib, label) {
  const v = trainWith(C.cli, dir, deals, mib, { EIGHTMAX_RESERVED_TABLES: '0' }, 'v.state'), r = trainWith(C.cli, dir, deals, mib, {}, 'r.state');
  const at = label + ' at ' + mib.toFixed(9) + ' MiB';
  if (v.refused || r.refused) {   // refused before training: only together and with the same reason
    assert.equal(r.refused, v.refused, at);
    if (M535) assert.equal(trainWith(M535, dir, deals, mib, {}, 'o.state').refused, v.refused, at + ': 5.35');
    return { v, r };
  }
  assert.ok(r.info.iterations >= v.info.iterations, at + ': reserved ' + r.info.iterations + ' < vector ' + v.info.iterations);
  if (!v.info.limitReached) { assert.equal(r.info.limitReached, false, at + ': the vectors complete, the reserved tables stop'); assert.equal(r.sha, v.sha, at); assert.equal(r.info.tableCapacityBytes, v.info.tableCapacityBytes, at); }
  if (r.info.limitReached && r.info.iterations === v.info.iterations) assert.equal(r.sha, v.sha, at);
  if (r.info.reservedTables.mode === 'reserved') assert.ok(r.info.reservedTables.chargedBytes <= r.info.tableCapacityBytes, at + ': charged bytes above the vector capacity');
  if (M535) {
    const o = trainWith(M535, dir, deals, mib, {}, 'o.state');
    for (const k of ['iterations', 'limitReached', 'tableCapacityBytes', 'rows', 'tableMiB']) assert.equal(v.info[k], o.info[k], at + ': vector mode vs 5.35: ' + k);
    assert.equal(v.sha, o.sha, at + ': vector mode vs 5.35 state');
  }
  return { v, r };
}
test('5.36 reserved tables at small budgets: never fewer deals than the 5.35 vectors; the same state wherever the vectors complete, down to the smallest budget they complete at', { skip, timeout: 1800000 }, () => {
  for (const [label, spec, deals, grid] of [['akq10', fixture('known-akq-river.emfix.json'), 10, [0.2, 0.25, 0.3, 0.35]], ['akq', fixture('known-akq-river.emfix.json'), 2000, [0.2, 0.25, 0.28, 0.3, 0.31, 0.35, 0.5]],
    ['flop', flopSpec(), 3000, [0.5, 1, 1.5, 2, 3, 4]], ['btn25', fixture('btn25-open.emfix.json'), 20000, [2, 3, 4, 6, 8, 12, 16, 24, 32]]]) {
    const d = tmp(); fs.writeFileSync(path.join(d, 'spec.json'), JSON.stringify(spec));
    let stoppedSomewhere = false;
    for (const mib of grid) { const p = budgetPoint(d, deals, mib, label); if (p.v.info.limitReached && !p.v.refused) stoppedSomewhere = true; }
    assert.ok(stoppedSomewhere, label + ': the grid reaches a budget where the vectors stop');
    // the smallest budget (16-byte resolution) at which the vectors complete, found by bisection, and just around it
    const big = trainWith(C.cli, d, deals, 4096, { EIGHTMAX_RESERVED_TABLES: '0' }, 'b.state'); assert.equal(big.info.limitReached, false);
    const stops = (bytes) => trainWith(C.cli, d, deals, bytes / 1048576, { EIGHTMAX_RESERVED_TABLES: '0' }, 'v.state').info.limitReached;
    let lo = 0, hi = big.info.tablePeakBytes; while (stops(hi)) hi = Math.ceil(hi * 1.25);
    while (hi - lo > 16) { const mid = Math.floor((lo + hi) / 2); if (stops(mid)) lo = mid; else hi = mid; }
    for (const add of [-16, 0, 16, 4096]) budgetPoint(d, deals, (hi + add) / 1048576, label + ' threshold' + add);
    const at = budgetPoint(d, deals, hi / 1048576, label + ' threshold'); assert.equal(at.r.info.limitReached, false); assert.equal(at.r.sha, big.sha);
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('5.36 reserved tables: a table that outgrows its reservation relocates to the 5.35 heap block (EIGHTMAX_RESERVED_TABLES=small, tests only) with the same state', { skip, timeout: 900000 }, () => {
  for (const [file, deals, mib] of [['known-akq-river.emfix.json', 20000, 64], ['btn25-open.emfix.json', 30000, 512]]) {
    const d = tmp(), spec = fixture(file);
    const a = train(d, spec, deals, mib, {}, 'r.state'), s = train(d, spec, deals, mib, { EIGHTMAX_RESERVED_TABLES: 'small' }, 's.state');
    assert.equal(s.sha, a.sha, file);
    for (const k of ['iterations', 'rows', 'states', 'tableMiB', 'tableCapacityBytes', 'limitReached']) assert.equal(s.info[k], a.info[k], k);
    if (file.startsWith('btn25')) { assert.ok(s.info.reservedTables.processRelocations > 0, JSON.stringify(s.info.reservedTables)); assert.ok(s.info.reservedTables.fallback > 0); }
    assert.equal(a.info.reservedTables.processRelocations, 0);
    fs.rmSync(d, { recursive: true, force: true });
  }
  // a memory-limited run with relocation: no more deals than the default and never fewer than the vectors
  const d = tmp(), spec = fixture('btn25-open.emfix.json');
  const v = train(d, spec, 100000, 64, { EIGHTMAX_RESERVED_TABLES: '0' }, 'v.state'), s = train(d, spec, 100000, 64, { EIGHTMAX_RESERVED_TABLES: 'small' }, 's.state');
  assert.equal(v.info.limitReached, true); assert.ok(s.info.iterations >= v.info.iterations, s.info.iterations + ' < ' + v.info.iterations);
  const same = train(d, spec, s.info.iterations, 1024, {}, 'u.state'); assert.equal(same.sha, s.sha, 'the stopped state is an unstopped run of its length');
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.36 vector mode (EIGHTMAX_RESERVED_TABLES=0) at memory-limited stops: the 5.35 counters, tableCapacityBytes included (needs EM_TEST_MWCLI_535)', { skip: skip || (!M535 && 'EM_TEST_MWCLI_535 (a 5.35 Linux mwcli) not set'), timeout: 900000 }, () => {
  const d = tmp(), spec = fixture('btn25-open.emfix.json'); fs.writeFileSync(path.join(d, 'spec.json'), JSON.stringify(spec));
  let stops = 0;
  for (const mib of [8, 12, 16]) {
    const v = trainWith(C.cli, d, 20000, mib, { EIGHTMAX_RESERVED_TABLES: '0' }, 'v.state'), o = trainWith(M535, d, 20000, mib, {}, 'o.state');
    if (o.info.limitReached) stops++;
    for (const k of ['iterations', 'trainingDeals', 'rows', 'states', 'tableMiB', 'stateVisits', 'tableCapacityBytes', 'limitReached']) assert.equal(v.info[k], o.info[k], mib + ' MiB: ' + k);
    assert.equal(v.sha, o.sha, mib + ' MiB');
  }
  assert.ok(stops > 0, 'at least one budget stops 5.35');
  fs.rmSync(d, { recursive: true, force: true });
});

test('5.36 compatibility suite (tests/compat, design m65 2.5): every 5.35 state, node output, EV and gain byte for byte, and every --ranges check', { skip, timeout: 1800000 }, () => {
  const d = tmp(), out = path.join(d, 'compat.json');
  const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'compat', 'run-compat.cjs'), C.cli, '--ranges', '--out', out, '--work', path.join(d, 'w')], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 1700000 });
  assert.equal(r.status, 0, (r.stdout || '').slice(-3000) + (r.stderr || ''));
  const j = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(j.summary.failed, 0); assert.equal(j.summary.notRun, 0); assert.equal(j.summary.allPass, true);
  assert.equal(j.checks.length, 70); assert.equal(j.cases.length, 10);
  for (const c of j.cases) { assert.equal(c.state.limitReached, false, c.id); assert.equal(c.trainExit, 0, c.id); }
  fs.rmSync(d, { recursive: true, force: true });
});
