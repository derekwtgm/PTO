'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 (package P, design 8.4): tools/hu-cfg-export-0370m66.cjs - the exact heads-up cfg the
// analyzer sends for a coverage cell (default: the 16 hu-memory-refused cells of B0), for the solver CI job hu-memory-537 (cells).
//  - pure parts: row selection, file names (path length), the --hu-solve interception, the checks and the index;
//  - the committed evidence evidence/0.37.0-m66/hu-cfgs/ is self-consistent (every cfg hashes as the index and SHA256SUMS.txt say, the
//    B0 figures in the index are the fixture's) - this does NOT re-run anything;
//  - REAL 5.36 (EIGHTMAX_M65_MWCLI, Linux; SKIPPED with its reason when absent, a skip is not a pass): one cell exported again gives
//    the same cfg bytes as the evidence (reproducible).
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const X = require('../tools/hu-cfg-export-0370m66.cjs'), COV = require('../tools/solver-coverage-0370m65.cjs');

const ROOT = path.resolve(__dirname, '..'), FIXTURE = path.join(ROOT, X.DEFAULT_ROWS), EVID = path.join(ROOT, 'evidence', '0.37.0-m66', 'hu-cfgs');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const rows = () => X.readJsonl(FIXTURE);

test('M6.6 P hu-cfg-export: the fixture holds the 16 B0 hu-memory-refused rows; every refusal is at stage 1 (flop) with hu.memMiB 6000', () => {
  const all = rows(), sel = X.selectRows(all);
  assert.equal(all.length, 16); assert.equal(sel.length, 16); assert.equal(new Set(sel.map((r) => r.id)).size, 16);
  for (const r of sel) {
    assert.equal(r.route, 'hu-dcfr'); assert.equal(r.error, 'hu-memory-refused'); assert.equal(r.profile, 'm65-m2');
    assert.equal(r.huMemoryRefusal.stage, 1); assert.equal(r.huMemoryRefusal.street, 'flop'); assert.equal(r.huMemoryRefusal.memMiB, 6000);
    assert.match(r.stages[0].stateSha256, /^[0-9a-f]{64}$/);
  }
  assert.deepEqual(X.selectRows(all, { ids: ['B:c8:100bb:flop:3bet:facing-bet'] }).map((r) => r.id), ['B:c8:100bb:flop:3bet:facing-bet']);
  assert.equal(X.selectRows(all, { error: 'solver-timeout' }).length, 0); assert.equal(X.selectRows(all, { error: 'any' }).length, 16);
  assert.equal(X.selectRows([{ id: 'x', route: 'mw-mccfr-postflop', error: 'hu-memory-refused' }, { id: 'y', route: 'hu-dcfr', rowKind: 'hu-mw-fallback', error: 'hu-memory-refused' }]).length, 0);
  assert.doesNotMatch(fs.readFileSync(FIXTURE, 'utf8'), /\/home\/|\/tmp\/|\/root\/|[A-Z]:\\\\/, 'no local path in the fixture');
});

test('M6.6 P hu-cfg-export: file names are safe and unique; every evidence path stays within 100 characters', () => {
  const names = X.selectRows(rows()).map((r) => X.fileNameOf(r.id));
  assert.equal(new Set(names).size, 16);
  for (const n of names) { assert.match(n, /^[A-Za-z0-9._-]+\.json$/); assert.ok(('evidence/0.37.0-m66/hu-cfgs/cfgs/' + n).length <= 100, n); }
  assert.equal(X.fileNameOf('B:c8:100bb:flop:3bet:facing-bet'), 'B_c8_100bb_flop_3bet_facing-bet.json');
});

test('M6.6 P hu-cfg-export: the interception keeps the cfg text the analyzer passes and never starts the solve; other verbs pass through', async () => {
  let solved = 0, estimated = 0;
  const bridge = Object.freeze({ huSolve: async () => { solved++; return { ok: true }; }, huEstimate: async () => { estimated++; return { ok: true, output: { stats: { memMB: 1 } } }; }, cleanup: () => true });
  const engine = Object.freeze({ engineId: 'stub', build: '0123456789abcdef', has: () => true, bridge: () => bridge, recheck: async () => ({ ok: true, engine: null }) });
  const sink = [], w = X.interceptingEngine(engine, sink), b = w.bridge({});
  assert.equal((await b.huEstimate({ cfgText: '{}' })).ok, true); assert.equal(estimated, 1);
  const r = await b.huSolve({ cfgText: '{"board":"Ks8d5h"}' }, { maxIter: 1000, targetPct: 0.5, checkEvery: 10, core: 'auto', threads: 2, memMiB: 6000, timeoutMs: 5, signal: null });
  assert.equal(r.ok, false); assert.equal(r.code, X.EXPORT_CODE); assert.equal(solved, 0, 'the real solve is never started');
  assert.deepEqual(sink, [{ cfgText: '{"board":"Ks8d5h"}', options: { maxIter: 1000, targetPct: 0.5, checkEvery: 10, core: 'auto', threads: 2, memMiB: 6000, timeoutMs: 5 } }]);
  assert.equal((await w.recheck()).engine, w); assert.equal(w.build, engine.build); assert.equal(engine.bridge(), bridge, 'the original engine is unchanged');
});

test('M6.6 P hu-cfg-export: the checks - PASS only when every check that ran passed; another build leaves the estimate NOT RUN; no cfg is a FAIL', () => {
  const row = X.selectRows(rows())[0], ref = row.huMemoryRefusal;
  const good = { recordKey: row.recordKey, actionIndex: row.actionIndex, cfgText: '{}', stage: 1, stageStreet: 'flop', stage0StateSha256: row.stages[0].stateSha256, estimateMiB: ref.estimateMiB };
  const j = X.judgeCell(row, good, X.B0.build);
  assert.equal(j.verdict, 'PASS'); assert.deepEqual(j.checks.map((c) => c.status), ['PASS', 'PASS', 'PASS', 'PASS']);
  const other = X.judgeCell(row, Object.assign({}, good, { estimateMiB: 1 }), 'ffffffffffffffff');
  assert.equal(other.verdict, 'PASS'); assert.equal(other.checks[3].status, 'NOT RUN'); assert.match(other.checks[3].detail, /is not the B0 build/);
  for (const [k, v] of [['stage', 2], ['stage0StateSha256', '0'.repeat(64)], ['estimateMiB', ref.estimateMiB + 1], ['recordKey', 'x']]) assert.equal(X.judgeCell(row, Object.assign({}, good, { [k]: v }), X.B0.build).verdict, 'FAIL', k);
  const none = X.judgeCell(row, Object.assign({}, good, { cfgText: null, error: 'no heads-up solve reached' }), X.B0.build);
  assert.equal(none.verdict, 'FAIL'); assert.match(none.checks[1].detail, /did not reach a heads-up solve/);
});

test('M6.6 P hu-cfg-export: the index lists duplicates, counts verdicts and holds no absolute path; usage errors exit 2', async () => {
  const rs = X.selectRows(rows()).slice(0, 3);
  const mk = (r, cfg, verdict) => ({ row: r, file: X.fileNameOf(r.id), got: { cfgText: cfg, stage: 1, stageStreet: 'flop' }, judged: { checks: [], verdict }, estimates: [] });
  const idx = X.buildIndex([mk(rs[0], '{"a":1}', 'PASS'), mk(rs[1], '{"a":1}', 'PASS'), mk(rs[2], null, 'FAIL')], { workbench: '0.37.0-m6.6', rowsLabel: X.DEFAULT_ROWS });
  assert.equal(idx.format, X.FORMAT); assert.deepEqual(idx.summary, { cells: 3, pass: 2, notPass: 1, distinctCfgs: 1 });
  assert.deepEqual(idx.duplicates, [{ cfgSha256: sha('{"a":1}'), ids: [rs[0].id, rs[1].id] }]);
  assert.equal(idx.cells[2].file, null); assert.match(idx.cells[0].file, /^cfgs\//);
  assert.doesNotMatch(JSON.stringify(idx), /\/home\/|\/tmp\/|\/root\//);
  for (const a of [[], ['--out'], ['--out', 'x', '--bogus'], ['--out', 'x', '--estimate-with', 'relative=prog']]) {
    let e = ''; assert.equal(await X.main(a, { out: () => {}, err: (t) => { e += t; } }), 2, a.join(' ')); assert.match(e, /^usage: /);
  }
});

test('M6.6 P hu-cfg-export: the coverage tool builds the analyze options in ONE function (analyzeOptionsOf), which the export uses', () => {
  const prof = COV.PROFILES['m65-m2'], tap = () => {};
  const o = COV.analyzeOptionsOf(prof, { payoff: { kind: 'x' } }, 'defaults', { hu: { memMiB: 6000 } }, {}, tap);
  assert.equal(o.limits.memMiB, 2048); assert.equal(o.limits.evSamples, undefined); assert.equal(o.budgetStepDown, true); assert.equal(o.budgets, undefined);
  assert.deepEqual(o.hu, { memMiB: 6000 }); assert.equal(o.evTwoStage, false); assert.equal(o.evPolicy, 'average'); assert.equal(o.qualityGate, 'record'); assert.equal(o.onEngineOutputs, tap);
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'solver-coverage-0370m65.cjs'), 'utf8');
  assert.match(src, /aopts = analyzeOptionsOf\(prof, cell, step, o, kd\.opts, tap\);/, 'runCells uses the same function');
  assert.match(fs.readFileSync(path.join(ROOT, 'tools', 'hu-cfg-export-0370m66.cjs'), 'utf8'), /COV\.analyzeOptionsOf\(prof, cell, 'defaults'/);
});

test('M6.6 P hu-cfg-export evidence: 16 cfgs, each hashing as index.json and SHA256SUMS.txt say; B0 figures as the fixture; no local path', () => {
  const idxText = fs.readFileSync(path.join(EVID, 'index.json'), 'utf8'), idx = JSON.parse(idxText);
  assert.equal(idx.format, X.FORMAT); assert.equal(idx.cells.length, 16); assert.equal(idx.source.rows, X.DEFAULT_ROWS); assert.equal(idx.source.rowsSha256, sha(fs.readFileSync(FIXTURE)));
  assert.doesNotMatch(idxText, /\/home\/|\/tmp\/|\/root\/|[A-Z]:\\\\/);
  const sums = new Map(fs.readFileSync(path.join(EVID, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').map((l) => { const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(l); return [m[2], m[1]]; }));
  assert.equal(sums.get('index.json'), sha(idxText));
  const byId = new Map(rows().map((r) => [r.id, r]));
  let pass = 0;
  for (const c of idx.cells) {
    const r = byId.get(c.id); assert.ok(r, c.id);
    assert.equal(c.b0.estimateMiB, r.huMemoryRefusal.estimateMiB); assert.equal(c.b0.stage0StateSha256, r.stages[0].stateSha256);
    if (c.verdict === 'PASS') pass++;
    if (!c.file) continue;
    const b = fs.readFileSync(path.join(EVID, c.file)); assert.equal(sha(b), c.cfgSha256, c.file); assert.equal(sums.get(c.file), c.cfgSha256); assert.equal(b.length, c.cfgBytes);
    const cfg = JSON.parse(b.toString('utf8'));
    for (const k of ['board', 'pot', 'stack', 'ranges', 'sizes']) assert.ok(k in cfg, c.file + ' has ' + k);
    assert.equal(cfg.ranges.length, 2); assert.equal(cfg.ranges[0].length, 1326);
    assert.ok(b.length < 5 * 1024 * 1024);
  }
  assert.equal(idx.summary.pass, pass); assert.equal(idx.summary.cells, 16);
  assert.deepEqual(fs.readdirSync(path.join(EVID, 'cfgs')).sort(), idx.cells.filter((c) => c.file).map((c) => c.file.slice(5)).sort(), 'cfgs/ holds exactly the indexed cfgs (rss-537 --cfgdir reads every *.json)');
});

const M36 = process.env.EIGHTMAX_M65_MWCLI && path.isAbsolute(process.env.EIGHTMAX_M65_MWCLI) && fs.existsSync(process.env.EIGHTMAX_M65_MWCLI) ? process.env.EIGHTMAX_M65_MWCLI : null;
const NO36 = M36 && process.platform === 'linux' ? false : 'EIGHTMAX_M65_MWCLI is not set to an EightMax 5.36 Linux mwcli (absolute path)';
test('M6.6 P hu-cfg-export REAL 5.36: one cell exported again gives the same cfg bytes as the evidence and passes every check', { skip: NO36, timeout: 600000 }, async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-hucfg-')), dir = path.join(out, 'x');
  try {
    let so = '', se = '';
    // the engine as the store REAL tests build it: EIGHTMAX_M65_MWCLI_SHA256 computed from the program here (review finding 4: with
    // only EIGHTMAX_M65_MWCLI set the identity was not verified and the test FAILED instead of running); no --quiet, so a failing cell's
    // checks are in the assertion message
    const env = Object.assign({}, process.env, { EIGHTMAX_M65_MWCLI: M36, EIGHTMAX_M65_MWCLI_SHA256: sha(fs.readFileSync(M36)) });
    const code = await X.main(['--out', dir, '--ids', 'B:c8:100bb:flop:3bet:facing-bet'], { out: (t) => { so += t; }, err: (t) => { se += t; }, env });
    assert.equal(code, 0, so + se);
    const idx = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')), ev = JSON.parse(fs.readFileSync(path.join(EVID, 'index.json'), 'utf8'));
    const c = idx.cells[0], e = ev.cells.find((x) => x.id === c.id);
    assert.equal(c.verdict, 'PASS'); assert.equal(c.cfgSha256, e.cfgSha256, 'the same cfg bytes as the committed evidence');
    assert.deepEqual(fs.readFileSync(path.join(dir, c.file)), fs.readFileSync(path.join(EVID, e.file)));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
