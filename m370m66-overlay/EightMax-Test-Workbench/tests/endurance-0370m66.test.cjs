'use strict';
// 0.37.0 Milestone 6.6 (package E, design sections 7 and 8.2): the Milestone 6.6 endurance suite of tools/endurance-0370m65.cjs
// (tools/endurance-kinds-0370m66.cjs: kinds, profiles, per-kind verdict table), its CI side (tools/endurance-ci-0370m66.cjs,
// ci-drafts/m66-endurance.yml) and the PC launcher RUN-ENDURANCE-0370M66.cmd. Pure parts on every platform; a REAL short run of the 9
// new kinds with the Linux mwcli (EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256; engine-switch also needs EIGHTMAX_M66_MWCLI_537 as the
// second engine, else that kind must be SKIPPED, never passed).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const cp = require('node:child_process');
const E = require('../tools/endurance-0370m65.cjs'), K = require('../tools/endurance-kinds-0370m66.cjs'), C = require('../tools/endurance-ci-0370m66.cjs');
const HR = require('../src/hand-replay.js'), MB = require('../analysis/mwcli-bridge.cjs');

const ROOT = path.join(__dirname, '..'), TOOL = path.join(ROOT, 'tools', 'endurance-0370m65.cjs'), CI = path.join(ROOT, 'tools', 'endurance-ci-0370m66.cjs');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p)), rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const M65 = process.env.EIGHTMAX_M65_MWCLI ? path.resolve(process.env.EIGHTMAX_M65_MWCLI) : null, M37 = process.env.EIGHTMAX_M66_MWCLI_537 ? path.resolve(process.env.EIGHTMAX_M66_MWCLI_537) : null;
const REAL = process.platform === 'linux' && M65 && fs.existsSync(M65) && /^[0-9a-f]{64}$/.test(process.env.EIGHTMAX_M65_MWCLI_SHA256 || '') && sha(M65) === process.env.EIGHTMAX_M65_MWCLI_SHA256;
const NO_REAL = REAL ? false : 'needs Linux and EIGHTMAX_M65_MWCLI with a matching EIGHTMAX_M65_MWCLI_SHA256 (a 5.36 or later Linux mwcli with capabilities.huSolver)';

test('M6.6 endurance: the suite m66 = the 6.5 cycle unchanged and in order, plus the 9 new kinds; profiles 1h / 4h (CI) and 8h (PC)', () => {
  assert.deepEqual([...K.KINDS], ['run-postflop-mccfr', 'run-hu-dcfr', 'run-3way', 'run-linked', 'run-cache', 'engine-switch', 'run-checkpoint', 'run-cancel', 'run-memory']);
  assert.deepEqual(K.CYCLE66.filter((k) => E.CYCLE.includes(k)), [...E.CYCLE], 'the 6.5 jobs keep their order');
  for (const k of K.KINDS) assert.equal(K.CYCLE66.filter((x) => x === k).length, 1, k + ' once per cycle');
  assert.equal(K.CYCLE66.length, E.CYCLE.length + K.KINDS.length);
  assert.deepEqual(Object.keys(K.PROFILES), ['1h', '4h', '8h']);
  assert.deepEqual(Object.values(K.PROFILES).map((p) => [E.parseDuration(p.duration), p.intervalS, p.suite]), [[3600000, 15, 'm66'], [14400000, 15, 'm66'], [28800000, 15, 'm66']]);
  assert.match(K.PROFILES['8h'].where, /PC only/); assert.match(K.PROFILES['8h'].where, /BLOCKED on CI/);
});

test('M6.6 endurance: arguments - the default is the 6.5 suite unchanged; --profile / --suite / --kinds / --engine-b', () => {
  const d = E.parseArgs(['--duration', '2m', '--out', 'x']);
  assert.equal(d.suite, 'm65'); assert.deepEqual(d.cycle, [...E.CYCLE]); assert.equal(d.kinds, null);
  const p = E.parseArgs(['--profile', '4h', '--out', 'x']);
  assert.deepEqual([p.ok, p.suite, p.durationMs, p.intervalMs, p.profile], [true, 'm66', 14400000, 15000, '4h']); assert.deepEqual(p.cycle, [...K.CYCLE66]);
  assert.equal(E.parseArgs(['--profile', '1h', '--duration', '10m', '--out', 'x']).durationMs, 600000, 'an explicit --duration wins');
  const k = E.parseArgs(['--suite', 'm66', '--kinds', 'run-cancel,calc-ref', '--duration', '2m', '--out', 'x']);
  assert.deepEqual(k.cycle, ['calc-ref', 'run-cancel'], 'the cycle order is kept');
  for (const bad of [['--profile', '2h'], ['--suite', 'm64'], ['--kinds', 'run-cancel'], ['--suite', 'm66', '--kinds', 'nope'], ['--profile', '1h', '--suite', 'm65'], ['--suite', 'm66', '--engine-b', 'rel/mwcli'], ['--profile', '1h', '--kinds', 'run-cancel']]) {
    assert.equal(E.parseArgs(bad.concat(['--duration', '2m', '--out', 'x'])).ok, false, bad.join(' '));
  }
  const r = cp.spawnSync(process.execPath, [TOOL, '--profile', '9h', '--out', 'x'], { encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 2); assert.match(r.stderr, /--profile must be 1h, 4h, 8h/);
});

test('M6.6 endurance: the recorded decisions replay to the documented street and live seats', () => {
  const recs = K.recordsOf(ROOT);
  for (const [n, d] of Object.entries(K.DECISIONS)) {
    const dp = HR.decisionPoint(recs[n].record, d.k);
    assert.equal(dp.ok, true, n); assert.equal(dp.street, d.street, n); assert.equal(dp.seats.filter((s) => s.status !== 'folded').length, d.live, n);
    assert.equal(JSON.parse(recs[n].line).actions.length, recs[n].record.actions.length, n + ': the JSON line is the record');
  }
  // the request of every kind names a decision; every run kind of EXPECT is a content kind with its stages
  for (const [k, q] of Object.entries(K.REQUESTS)) assert.ok(K.DECISIONS[q.decision], k);
  assert.equal(K.REQUESTS['run-memory'].body.memMiB, 64); assert.equal(K.REQUESTS.CK.body.chunkDeals, 5000);
});

test('M6.6 endurance: digestOf - equal views give equal digests; a stage state, a training or a figure changes it; no result -> null', () => {
  const v = () => ({ trainings: [{ how: 'trained', stateSha256: 'a'.repeat(64) }], result: { resultClass: 'approximate', route: 'mw-mccfr-postflop', actions: [{ label: 'check', frequency: 0.5, ev: 1.25, evStdErr: 0.01 }],
    linked: { stages: [{ street: 'preflop', route: 'preflop-mccfr', stateSha256: 'b'.repeat(64), deals: 20000 }] }, source: { kind: 'native-calculation', detail: {} } } });
  assert.equal(K.digestOf(v()), K.digestOf(v())); assert.match(K.digestOf(v()), /^[0-9a-f]{64}$/);
  const a = v(); a.result.linked.stages[0].stateSha256 = 'c'.repeat(64); assert.notEqual(K.digestOf(a), K.digestOf(v()));
  const b = v(); b.trainings[0].stateSha256 = 'd'.repeat(64); assert.notEqual(K.digestOf(b), K.digestOf(v()));
  const c = v(); c.result.actions[0].ev = 1.2500001; assert.notEqual(K.digestOf(c), K.digestOf(v()));
  const w = v(); w.result.actions = []; w.result.source = { kind: 'none', detail: { withheld: { actions: [{ label: 'check', frequency: 0.5, ev: 1.25, evStdErr: 0.01 }] } } };
  assert.equal(K.digestOf(w), K.digestOf(v()), 'withheld figures of an insufficiently-trained result count like shown ones');
  assert.equal(K.digestOf({ trainings: [] }), null); assert.equal(K.digestOf(null), null);
});

// a synthetic run of the kinds table: idle post-job samples, one per job
function synthKinds(jobs, o) {
  const x = o || {}, samples = [];
  jobs.forEach((j, i) => samples.push({ kind: 'post-job', t: j.startT + 1000, idle: true, job: j.seq, jobKind: j.kind, host: { rssMB: 100 + (x.rss ? x.rss(i) : 0), fds: 22 + (x.fd ? x.fd(i) : 0) },
    temp: { leftovers: x.temp && x.temp(i) ? ['tmp/EightMax-Workbench-Analysis/m65-jobs/run-1-abc'] : [] }, orphans: { orphans: x.orphan && x.orphan(i) ? [{ pid: 9 }] : [], lingering: [] } }));
  return samples;
}
const J = (seq, kind, ok, extra) => Object.assign({ seq, kind, ok, outcome: ok ? 'done' : 'failed', startT: seq * 10000, ms: 1000 + seq }, extra || {});

test('M6.6 endurance: the per-kind verdict table - PASS, FAIL (outcome, orphan, temp), SKIPPED (never a pass), NOT RUN; fd and RSS change per job', () => {
  const jobs = [J(1, 'run-cancel', true), J(2, 'run-cache', true), J(3, 'engine-switch', null, { skipped: true }), J(4, 'run-cancel', true), J(5, 'run-cache', false, { problem: 'outcome x' }), J(6, 'run-3way', true), J(7, 'run-linked', true)];
  const rows = K.kindTable(['run-cancel', 'run-cache', 'engine-switch', 'run-3way', 'run-linked', 'run-memory', 'run-hu-dcfr'], jobs, synthKinds(jobs, { fd: (i) => (i === 3 ? 3 : 0), orphan: (i) => i === 5, temp: (i) => i === 6 }), 80000, 0);
  const by = Object.fromEntries(rows.map((r) => [r.kind, r]));
  assert.equal(by['run-cancel'].verdict, 'PASS'); assert.equal(by['run-cancel'].jobs, 2); assert.equal(by['run-cancel'].fdOrHandleDeltaMax, 3, 'job 4: 22 -> 25 fds');
  assert.equal(by['run-cache'].verdict, 'FAIL'); assert.deepEqual(by['run-cache'].problems, ['outcome x']);
  assert.equal(by['engine-switch'].verdict, 'SKIPPED'); assert.equal(by['engine-switch'].skipped, 1);
  assert.equal(by['run-3way'].verdict, 'FAIL', 'an orphan after its job'); assert.equal(by['run-3way'].orphanFindings, 1);
  assert.equal(by['run-linked'].verdict, 'FAIL', 'a temp leftover after its job'); assert.equal(by['run-linked'].tempFindings, 1);
  assert.equal(by['run-memory'].verdict, 'NOT RUN'); assert.equal(by['run-hu-dcfr'].verdict, 'NOT RUN');
  const md = K.kindTableMd(rows); assert.match(md, /\| run-cancel \| PASS \| 2 \| 2 \|/); assert.match(md, /\| engine-switch \| SKIPPED \|/);
});

test('M6.6 endurance: judge - suite m66 adds the rule "every job kind of the cycle ran" (not judged when one is missing); suite m65 judged as before plus the table', () => {
  const samples = [{ kind: 'periodic', t: 0, idle: true, host: { rssMB: 100, privateMB: 60 } }, { kind: 'periodic', t: 60000, idle: true, host: { rssMB: 100, privateMB: 60 } }];
  const jobs = [J(1, 'run-cancel', true, { startT: 1000 })];
  const events = [{ event: 'start' }, { event: 'end' }], end = { kind: 'end', t: 61000, idle: true, temp: { leftovers: [] }, orphans: { orphans: [], lingering: [] } };
  const j66 = E.judge({ platform: 'linux', intervalMs: 10000, suite: 'm66', cycle: ['run-cancel', 'run-memory'] }, samples.concat(synthKinds(jobs), [end]), jobs, events);
  const r = j66.rules.find((x) => x.rule.startsWith('every job kind of the cycle ran'));
  assert.equal(r.judged, false); assert.match(r.detail, /not run: run-memory/); assert.equal(j66.verdict, 'NOT JUDGED'); assert.equal(E.exitOf(j66), 5);
  assert.deepEqual(j66.kinds.map((k) => [k.kind, k.verdict]), [['run-cancel', 'PASS'], ['run-memory', 'NOT RUN']]); assert.equal(j66.suite, 'm66');
  assert.match(E.summaryMd(j66, { engine: null }), /## Per-kind verdicts \(suite m66\)/);
  assert.equal(j66.kindsOnly, null); assert.ok(!j66.rules.some((x) => /no --kinds limit/.test(x.rule)));
  // a run limited by --kinds: recorded in judgement.json and summary.md, and never PASS (the whole-cycle rule is only recorded)
  const jk = E.judge({ platform: 'linux', intervalMs: 10000, suite: 'm66', cycle: ['run-cancel'], kindsOnly: ['run-cancel'] }, samples.concat(synthKinds(jobs), [end]), jobs, events);
  assert.deepEqual(jk.kindsOnly, ['run-cancel']); assert.notEqual(jk.verdict, 'PASS');
  const kr = jk.rules.find((x) => /no --kinds limit/.test(x.rule)); assert.equal(kr.judged, false); assert.match(kr.detail, /limited by --kinds to run-cancel/);
  assert.match(E.summaryMd(jk, { engine: null }), /LIMITED by --kinds to run-cancel/);
  const j65 = E.judge({ platform: 'linux', intervalMs: 10000 }, samples.concat([end]), [], events);
  assert.ok(!j65.rules.some((x) => /every job kind/.test(x.rule)), 'the 6.5 suite has no new rule'); assert.equal(j65.suite, 'm65');
  assert.deepEqual(j65.jobs.kindsMissing, [...new Set(E.CYCLE)], 'the 6.5 kinds are expected when run.json has no cycle');
});

test('M6.6 endurance: temp scan - the empty m65-jobs base folder is not a leftover, a run folder in it is', () => {
  const d = tmp('m66-endur-t-');
  try {
    const L = { tmp: path.join(d, 'tmp'), data: path.join(d, 'data') }, w = path.join(L.tmp, MB.WORK_DIR_NAME);
    fs.mkdirSync(path.join(w, 'm65-jobs'), { recursive: true }); fs.mkdirSync(path.join(w, 'state-cache')); fs.mkdirSync(L.data);
    assert.deepEqual(E.tempScan(L).leftovers, []);
    fs.mkdirSync(path.join(w, 'm65-jobs', 'run-3-abcd'));
    assert.deepEqual(E.tempScan(L).leftovers, ['tmp/' + MB.WORK_DIR_NAME + '/m65-jobs/run-3-abcd']);
    // the engine-switch data dir: engines/<switch id>/{mwcli, manifest}, the user trust store and the selection file only
    const EM = require('../analysis/engine-manager.cjs'), sw = path.join(d, 'switch-data'), eA = path.join(sw, EM.USER_ENGINES_DIR, K.SWITCH_IDS.a);
    fs.rmSync(path.join(w, 'm65-jobs', 'run-3-abcd'), { recursive: true });
    fs.mkdirSync(eA, { recursive: true }); for (const f of ['mwcli', EM.MANIFEST_FILE]) fs.writeFileSync(path.join(eA, f), 'x');
    for (const f of [EM.USER_TRUST_FILE, EM.SELECTION_FILE]) fs.writeFileSync(path.join(sw, f), '{}');
    const L2 = Object.assign({}, L, { switch: sw });
    assert.deepEqual(E.tempScan(L2).leftovers, []);
    fs.writeFileSync(path.join(sw, 'engine-selection.json.tmp-1'), '{}'); fs.writeFileSync(path.join(eA, 'core.123'), 'x'); fs.mkdirSync(path.join(sw, EM.USER_ENGINES_DIR, 'other'));
    assert.deepEqual(E.tempScan(L2).leftovers.sort(), ['switch-data/' + EM.USER_ENGINES_DIR + '/' + K.SWITCH_IDS.a + '/core.123', 'switch-data/' + EM.USER_ENGINES_DIR + '/other', 'switch-data/engine-selection.json.tmp-1'].sort());
    assert.deepEqual(E.tempScan(Object.assign({}, L, { switch: path.join(d, 'absent') })).leftovers, [], 'suite m65: no switch dir');
  } finally { rm(d); }
});

test('M6.6 endurance CI: the request plan - 1h / 4h per OS as a matrix under the hosted 6 h, 8h BLOCKED, placeholders refused', () => {
  const ok = { format: 'm66-endurance-request', version: 1, round: 'e1', tree: { file: 'm66-endurance/tree.tar.gz', sha256: 'a'.repeat(64) },
    runs: [{ os: 'linux', profile: '1h' }, { os: 'linux', profile: '4h' }, { os: 'windows', profile: '1h' }, { os: 'windows', profile: '4h' }, { os: 'windows', profile: '8h' }],
    linux: { engine: { select: 'build-537', commit: 'b'.repeat(40) }, engineB: { file: 'm66-endurance/bin/mwcli536', sha256: 'c'.repeat(64) } } };
  const c = C.checkRequest(ok);
  assert.equal(c.ok, true, c.problems.join('; '));
  assert.deepEqual(c.matrix.map((m) => [m.id, m.runner]), [['linux-1h', 'ubuntu-latest'], ['linux-4h', 'ubuntu-latest'], ['windows-1h', 'windows-latest'], ['windows-4h', 'windows-latest']]);
  assert.ok(c.matrix.every((m) => m.timeoutMinutes < C.HOSTED_LIMIT_MIN)); assert.deepEqual(c.matrix.map((m) => m.timeoutMinutes), [118, 298, 118, 298]);
  assert.deepEqual(c.blocked.map((b) => b.id), ['windows-8h']); assert.match(c.blocked[0].why, /stop at 6 h/);
  const tpl = JSON.parse(read('ci-drafts/m66-endurance-request.json'));
  const t = C.checkRequest(tpl); assert.equal(t.ok, false, 'the template placeholders are refused');
  assert.ok(t.problems.some((p) => /tree/.test(p)) && t.problems.some((p) => /commit/.test(p)), t.problems.join('; '));
  assert.equal(C.checkRequest(Object.assign({}, ok, { runs: [{ os: 'linux', profile: '1h' }, { os: 'linux', profile: '1h' }] })).ok, false, 'a run twice');
  assert.equal(C.checkRequest(Object.assign({}, ok, { threads: 8 })).ok, false);
  // Linux items need engine B (without it engine-switch is SKIPPED and the run can never PASS); Windows-only requests do not
  const noB = C.checkRequest(Object.assign({}, ok, { linux: { engine: ok.linux.engine } })); assert.equal(noB.ok, false); assert.ok(noB.problems.some((p) => /engineB .*required/.test(p)), noB.problems.join('; '));
  assert.equal(C.checkRequest(Object.assign({}, ok, { linux: { engine: ok.linux.engine, engineB: null } })).ok, false);
  assert.equal(C.checkRequest(Object.assign({}, ok, { runs: [{ os: 'windows', profile: '1h' }], linux: undefined })).ok, true);
  // plan output: Linux and Windows matrices apart (a failed Linux engine job must not take the Windows runs with it)
  const po = tmp('m66-endur-p-');
  try {
    fs.writeFileSync(path.join(po, 'req.json'), JSON.stringify(ok));
    const r = cp.spawnSync(process.execPath, [CI, 'plan', '--request', path.join(po, 'req.json')], { encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 0, r.stderr);
    const out = Object.fromEntries(r.stdout.trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    assert.deepEqual(JSON.parse(out.matrixLinux).include.map((m) => m.id), ['linux-1h', 'linux-4h']); assert.deepEqual(JSON.parse(out.matrixWindows).include.map((m) => m.id), ['windows-1h', 'windows-4h']);
    assert.equal(out.items, 'linux-1h linux-4h windows-1h windows-4h windows-8h'); assert.equal(out.windows, 'true'); assert.equal(out.linux, 'true');
  } finally { rm(po); }
  const rl = cp.spawnSync(process.execPath, [CI, 'run', '--os', 'linux', '--profile', '1h', '--out', path.join(os.tmpdir(), 'never-made-m66')], { encoding: 'utf8', timeout: 30000 });
  assert.equal(rl.status, 2); assert.match(rl.stderr, /--engine-b ABS is required on Linux/);
});

test('M6.6 endurance CI: verdict classes - PASS only for PASS; FAIL, BLOCKED, NOT JUDGED / SKIPPED (exit 5), TIMED OUT, CANCELLED, smoke failure, failed engine job, 8h BLOCKED', () => {
  const d = tmp('m66-endur-v-');
  try {
    const req = { format: 'm66-endurance-request', version: 1, round: 'e1', tree: { file: 'm66-endurance/tree.tar.gz', sha256: 'a'.repeat(64) },
      runs: ['linux-1h', 'linux-4h', 'windows-1h', 'windows-4h'].map((x) => ({ os: x.split('-')[0], profile: x.split('-')[1] })).concat([{ os: 'windows', profile: '8h' }]),
      linux: { engine: { select: 'build-537', commit: 'b'.repeat(40) }, engineB: { file: 'm66-endurance/bin/mwcli536', sha256: 'c'.repeat(64) } } };
    fs.writeFileSync(path.join(d, 'req.json'), JSON.stringify(req));
    const put = (id, started, exit, judgement) => { const p = path.join(d, 'in', 'm66-endurance-' + id); fs.mkdirSync(path.join(p, 'run'), { recursive: true });
      if (started) fs.writeFileSync(path.join(p, 'STARTED.json'), '{}'); if (exit) fs.writeFileSync(path.join(p, 'EXIT.json'), JSON.stringify(exit)); if (judgement) fs.writeFileSync(path.join(p, 'run', 'judgement.json'), JSON.stringify(judgement)); };
    const smoke = { ok: true, exitCode: 5 };
    put('linux-1h', true, { smoke, run: { exitCode: 0 } }, { verdict: 'PASS', failing: [], notJudged: [], kinds: [{ kind: 'run-cancel', verdict: 'PASS', jobs: 3, ok: 3, unexpected: 0, skipped: 0 }] });
    put('linux-4h', true, { smoke, run: { exitCode: null, timedOut: true, limitMinutes: 260 } }, null);
    put('windows-1h', true, { smoke, run: { exitCode: 5, wallSeconds: 3600 } }, { verdict: 'NOT JUDGED', failing: [], notJudged: ['no skipped job: 2 skipped'], jobs: { skippedCount: 2 } });
    put('windows-4h', true, null, null);
    const r = cp.spawnSync(process.execPath, [CI, 'verdict', '--request', path.join(d, 'req.json'), '--in', path.join(d, 'in'), '--out', path.join(d, 'out')], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 1, 'not every item is PASS');
    const v = JSON.parse(fs.readFileSync(path.join(d, 'out', 'VERDICT.json'), 'utf8'));
    assert.deepEqual(v.rows.map((x) => [x.id, x.cls]), [['endurance-windows-8h', 'BLOCKED'], ['endurance-linux-1h', 'PASS'], ['endurance-linux-4h', 'TIMED OUT'], ['endurance-windows-1h', 'SKIPPED'], ['endurance-windows-4h', 'CANCELLED']]);
    assert.match(v.rows[3].why, /NOT JUDGED \(the run ran 60 min\): no skipped job/); assert.equal(v.allPass, false);
    // a failed Linux engine job: the Linux items without files are BLOCKED with the engine job named; Windows items are unaffected
    fs.rmSync(path.join(d, 'in', 'm66-endurance-linux-1h'), { recursive: true }); fs.rmSync(path.join(d, 'in', 'm66-endurance-linux-4h'), { recursive: true });
    const r2 = cp.spawnSync(process.execPath, [CI, 'verdict', '--request', path.join(d, 'req.json'), '--in', path.join(d, 'in'), '--out', path.join(d, 'out2'), '--engine-result', 'failure'], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r2.status, 1); const v2 = JSON.parse(fs.readFileSync(path.join(d, 'out2', 'VERDICT.json'), 'utf8'));
    assert.deepEqual(v2.rows.map((x) => x.cls), ['BLOCKED', 'BLOCKED', 'BLOCKED', 'SKIPPED', 'CANCELLED']); assert.match(v2.rows[1].why, /engine job ended failure/);
    assert.match(fs.readFileSync(path.join(d, 'out', 'VERDICT.md'), 'utf8'), /Only PASS is a pass/);
    // classify alone: exit 1 FAIL, exit 3 BLOCKED, smoke failure FAIL with the profile run NOT RUN, nothing at all NOT RUN
    const one = (exit) => { const p = tmp('m66-endur-c-'); try { fs.writeFileSync(path.join(p, 'STARTED.json'), '{}'); fs.writeFileSync(path.join(p, 'EXIT.json'), JSON.stringify(exit)); return C.classify(p); } finally { rm(p); } };
    assert.equal(one({ smoke, run: { exitCode: 1 } }).cls, 'FAIL'); assert.equal(one({ smoke, run: { exitCode: 3 } }).cls, 'BLOCKED');
    const nj = one({ smoke, run: { exitCode: 5 } }); assert.equal(nj.cls, 'NOT JUDGED', 'a finished run with only recorded rules is NOT JUDGED, not NOT RUN');
    assert.ok(!C.CLASSES.slice(1).includes('PASS'));
    const sf = one({ smoke: { ok: false, exitCode: 1, verdict: 'FAIL' }, run: { notRun: true } }); assert.equal(sf.cls, 'FAIL'); assert.match(sf.why, /smoke not passed.*NOT RUN/);
    assert.equal(C.classify(path.join(d, 'nothing')).cls, 'NOT RUN');
    assert.equal(C.smokeOk({ exitCode: 5, timedOut: false }, { verdict: 'NOT JUDGED', failing: [], jobs: { unexpected: [] } }), true);
    assert.equal(C.smokeOk({ exitCode: 5, timedOut: false }, { verdict: 'NOT JUDGED', failing: [], jobs: { unexpected: [{ seq: 1 }] } }), false);
  } finally { rm(d); }
});

test('M6.6 endurance CI draft and PC launcher: Linux + Windows, 1h + 4h, 8h BLOCKED on CI, result branches; launcher ASCII CRLF, bundled runtime', () => {
  const y = read('ci-drafts/m66-endurance.yml');
  assert.match(y, /m66-0370-results\/\$\{GITHUB_RUN_ID\}-endurance-\$\{item\}/); assert.match(y, /tools\/endurance-ci-0370m66\.cjs" plan/); assert.match(y, /endurance-ci-0370m66\.cjs run/);
  assert.match(y, /windows-latest|matrix\.runner/); assert.match(y, /8h entries are BLOCKED/);
  const Y = y.split(/\n(?=  [a-z-]+:\n)/), job = (n) => Y.find((b) => b.startsWith('  ' + n + ':\n')) || '';
  assert.match(job('endurance-windows'), /needs: plan\n/, 'the Windows runs do not wait for the Linux engine job'); assert.ok(!/engine/.test(job('endurance-windows').split('\n').find((l) => /needs:/.test(l))));
  assert.match(job('endurance-linux'), /needs: \[plan, engine\]/); assert.match(job('endurance-linux'), /setup-node@v4\n\s+with:\n\s+node-version: 22/, 'Linux leg on Node 22');
  assert.match(job('endurance-linux'), /sha256sum -c/); assert.match(job('publish'), /--engine-result/); assert.match(job('publish'), /one failed push does not stop the others/); assert.match(y, /fail the run unless every item is PASS/); assert.match(y, /runtime\/node\/node\.exe/);
  assert.ok(!/\$\{\{\s*secrets\./.test(y), 'no secrets');
  const t = fs.readFileSync(path.join(ROOT, 'RUN-ENDURANCE-0370M66.cmd'), 'latin1');
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(t), 'ASCII'); assert.equal((t.match(/\n/g) || []).length, (t.match(/\r\n/g) || []).length, 'CRLF only');
  assert.match(t, /tools\\endurance-0370m65\.cjs" --profile %EM_PROFILE% --threads 2 --mem-mib 1024 --out "%EM_OUT%"/); assert.match(t, /runtime\\node\\node\.exe/);
  // the launcher starts only the bundled Node.js with the endurance tool: no other program, no shell, PowerShell or second script
  const code = t.replace(/^\s*rem .*$/gim, '').replace(/\becho\b.*$/gim, '');   // what it runs (comments and printed texts removed)
  assert.deepEqual([...code.matchAll(/[A-Za-z0-9_\\.%~-]+\.(exe|cmd|bat|ps1|vbs|js|cjs)\b/gi)].map((m) => m[0]).filter((x, i, l) => l.indexOf(x) === i).sort(), ['%~dp0runtime\\node\\node.exe', '%~dp0tools\\endurance-0370m65.cjs']);
  assert.ok(!/powershell|\bstart\b|\bcall\b|cmd \/c/i.test(code), 'no other way to start a program');
  assert.match(t, /RESULT: NOT JUDGED - the run ran/); assert.match(t, /RESULT: FAIL - unexpected exit %EM_EXIT%/); assert.match(t, /8 h is BLOCKED on CI/);
  const doc = read('docs/ENDURANCE-0.37.0-M6.6.md');
  for (const w of ['run-postflop-mccfr', 'run-hu-dcfr', 'run-3way', 'run-linked', 'run-cache', 'engine-switch', 'run-checkpoint', 'run-cancel', 'run-memory', 'RUN-ENDURANCE-0370M66.cmd', 'ci-drafts/m66-endurance.yml', 'NOT RUN']) assert.ok(doc.includes(w), 'the doc names ' + w);
});

// a fake service for the run flow of the harness kinds (no engine): POST runs -> 202, GET runs/ID -> the views given, cancel recorded
function fakeCtx(views, o) {
  const calls = []; let i = 0, cancelled = false;
  const api = async (m, u) => { calls.push(m + ' ' + u);
    if (m === 'POST' && u === '/api/analysis/runs') return { status: 202, json: { runId: 'r1' } };
    if (m === 'POST' && /\/cancel$/.test(u)) { cancelled = true; return { status: 202, json: {} }; }
    if (cancelled) return { status: 200, json: { state: 'cancelled' } };
    const v = views[Math.min(i++, views.length - 1)]; return { status: 200, json: v }; };
  return Object.assign({ api, calls, recs: K.recordsOf(ROOT), threads: 2, memMiB: 1024, timeoutMs: 200, cycle: 0, state: {}, R: require('../src/solver-analysis-result.js') }, o || {});
}
test('M6.6 endurance: run-memory - a completed result passes only with a measured peak RSS within 64 MiB + the stated tolerance; a refusal passes', async () => {
  const HKs = K.harnessKinds(), lim = 64 + K.MEM_TOLERANCE_MIB;
  const done = (peak) => ({ state: 'done', progress: { peakRssMiB: peak }, result: { resultClass: 'approximate', source: { kind: 'native-calculation' }, errors: [] } });
  const big = await HKs['run-memory'](fakeCtx([done(lim + 1)])); assert.equal(big.ok, false, 'an engine that ignores the memory argument'); assert.equal(big.r.peakRssMiB, lim + 1); assert.equal(big.r.peakLimitMiB, lim);
  assert.equal((await HKs['run-memory'](fakeCtx([done(null)]))).ok, false, 'no measured peak RSS: not verifiable');
  const fit = await HKs['run-memory'](fakeCtx([done(lim)])); assert.equal(fit.ok, true); assert.match(fit.r.outcome, /peakRssMiB=96/);
  const ref = await HKs['run-memory'](fakeCtx([{ state: 'failed', error: { code: 'solver-training-incomplete' }, progress: { peakRssMiB: 40 }, result: null }])); assert.equal(ref.ok, true); assert.equal(ref.r.refused, true);
});
test('M6.6 endurance: a run still running at the poll deadline is cancelled (recorded) and the job is not ok', async () => {
  const ctx = fakeCtx([{ state: 'running', phase: 'train' }], { pollGraceMs: 0, cancelWaitMs: 2000 });
  const x = await K.harnessKinds()['run-postflop-mccfr'](ctx);
  assert.equal(x.ok, false); assert.match(x.r.outcome, /^deadline-exceeded:running>cancelled/);
  assert.ok(ctx.calls.includes('POST /api/analysis/runs/r1/cancel'), 'the cancel was sent');
});

test('M6.6 endurance REAL: the 9 new kinds, one after another, with their expected outcomes; no orphan, no temp file; engine-switch SKIPPED without a second engine', { skip: NO_REAL, timeout: 900000 }, () => {
  const d = tmp('m66-endur-r-');
  try {
    const args = [TOOL, '--suite', 'm66', '--kinds', K.KINDS.join(','), '--duration', '75s', '--threads', '2', '--mem-mib', '1024', '--engine', M65, '--engine-sha256', process.env.EIGHTMAX_M65_MWCLI_SHA256, '--out', path.join(d, 'out'), '--quiet'];
    if (M37 && fs.existsSync(M37)) args.push('--engine-b', M37);
    const r = cp.spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 840000, env: Object.assign({}, process.env) });
    const j = JSON.parse(fs.readFileSync(path.join(d, 'out', 'judgement.json'), 'utf8'));
    assert.equal(r.status, 5, 'a short run is NOT JUDGED: ' + r.stdout + r.stderr); assert.deepEqual(j.failing, []);
    const by = Object.fromEntries(j.kinds.map((k) => [k.kind, k]));
    for (const k of K.KINDS) {
      if (k === 'engine-switch' && !(M37 && fs.existsSync(M37))) { assert.equal(by[k].verdict, 'SKIPPED', 'one engine: skipped, never passed'); continue; }
      assert.equal(by[k].verdict, 'PASS', k + ': ' + JSON.stringify(by[k]));
    }
    assert.equal(j.orphans.count, 0); assert.equal(j.temp.count, 0);
    assert.ok(!fs.readdirSync(os.tmpdir()).some((n) => n === 'em-endurance-' + JSON.parse(fs.readFileSync(path.join(d, 'out', 'run.json'), 'utf8')).runId), 'the temp root is removed');
  } finally { rm(d); }
});

test('M6.6 endurance (Windows CI round e4): diagnostics only - the temp scan names index records and unindexed entry folders; put and removal details; no rule reads them', () => {
  const d = tmp('m66-endur-e4-');
  try {
    const L = { tmp: path.join(d, 'tmp'), data: path.join(d, 'data') }, st = path.join(L.data, 'strategy-store'), k1 = 'a'.repeat(64), k2 = 'b'.repeat(64);
    fs.mkdirSync(path.join(L.tmp, MB.WORK_DIR_NAME, 'state-cache'), { recursive: true });
    for (const k of [k1, k2]) { fs.mkdirSync(path.join(st, 'entries', k), { recursive: true }); fs.writeFileSync(path.join(st, 'entries', k, 'state.bin'), 'x'); }
    let s = E.tempScan(L);
    assert.equal(s.store.entries, 2); assert.equal(s.store.indexEntries, null, 'no index file: unknown'); assert.equal(s.store.unindexed, null);
    fs.writeFileSync(path.join(st, 'index.json'), JSON.stringify({ format: 'eightmax-strategy-store-index', version: 1, seq: 1, entries: { [k1]: { bytes: 1 } } }));
    s = E.tempScan(L);
    assert.equal(s.store.entries, 2, 'the judged count is unchanged (folders under entries/)'); assert.equal(s.store.indexEntries, 1); assert.deepEqual(s.store.unindexed, [k2]);
    assert.deepEqual(s.leftovers, [], 'an unindexed folder is no leftover (the limits rule judges the folder count as before)');
    assert.deepEqual(E.putDiag({ evicted: [{ key: k1, retries: 2 }], notRemoved: [{ key: k2, code: 'EPERM', retries: 6 }], overLimit: false }),
      { evicted: 1, notRemoved: [{ key: k2.slice(0, 16), code: 'EPERM', retries: 6 }], overLimit: false, evictRetries: 2 });
    assert.deepEqual(E.putDiag({}), { evicted: null, notRemoved: null, overLimit: null, evictRetries: null });
    assert.deepEqual(E.removalDiag({ ok: false, removed: false, removeCode: 'EPERM', removeRetries: 6 }), { removed: false, removeCode: 'EPERM', retries: 6 });
    assert.deepEqual(E.removalDiag({ ok: false, removed: true }), { removed: true, removeCode: null, retries: 0 });
    // the rule and the expected outcomes are unchanged
    const src = read('tools/endurance-0370m65.cjs');
    assert.ok(src.includes("bounded.push({ t: s.t, what: 'store entries ' + s.temp.store.entries + ' > '"), 'the limits rule still counts the entry folders');
    assert.ok(src.includes("ok = /^checkpoint:run-checkpoint-corrupt,discard:removed,entry:(cache-corrupt|no-entry)$/.test(r.o"), 'train-corrupt stays strict (+kept fails the job)');
    assert.ok(src.includes("expected = 'paused>completed>stored'"), 'train-interrupt expected outcome unchanged');
    assert.ok(!/unindexed|indexEntries/.test(src.slice(src.indexOf('function judge('), src.indexOf('function judgeDir('))), 'judge reads no diagnostic');
  } finally { rm(d); }
});
