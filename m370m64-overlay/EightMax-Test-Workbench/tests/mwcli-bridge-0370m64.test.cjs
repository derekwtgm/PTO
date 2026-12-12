'use strict';
// 0.37.0 Milestone 6.4: the mwcli process bridge (analysis/mwcli-bridge.cjs). Fault modes through the fake CLI
// (tests/fixtures/m64-fake-mwcli.cjs, run by process.execPath); real-engine checks with the EightMax 5.35 mwcli when
// analysis/solver-identity.cjs locate() finds one (bundled exe on Windows, EIGHTMAX_M64_MWCLI elsewhere), skipped otherwise.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs');

const ROOT = path.join(__dirname, '..'), FAKE = path.join(__dirname, 'fixtures', 'm64-fake-mwcli.cjs');
const SPEC_FILE = path.join(__dirname, 'fixtures', 'm64', 'akq-baseline.spec.json'), SPEC = JSON.parse(fs.readFileSync(SPEC_FILE, 'utf8'));
const REC = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'm64', 'bridge-akq-recorded.json'), 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const AKQ_STATE_SHA = '21a82c95d1f1d5b9abe467bc0e534f0e641d6ab27959c7d6d382d1758768411c';   // notes A 7, recorded in the fixture
const AKQ_EV_BITS = ['0000000000000000', '3fba6a244a0b3f68'];                                  // notes A 9.1
const TRAIN = { deals: 100000, threads: 1, memMiB: 64 };

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function tmp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }
function fakeBridge(extra) { return MB.create(Object.assign({ program: FAKE, runner: process.execPath, env: { M64_FAKE_MODE: 'ok-canned' } }, extra || {})); }
const files = (d) => (fs.existsSync(d) ? fs.readdirSync(d) : []);

// one fake state file, shared by the query verbs
const FIX = tmp('m64-bridge-fix-'), FAKE_STATE = path.join(FIX, 'fake.state');
fs.writeFileSync(FAKE_STATE, 'EIGHTMAX-M64-FAKE-STATE v1 spec=x total=100000\n');
test.after(() => fs.rmSync(FIX, { recursive: true, force: true }));

function call(b, verb, env, extra) {
  const o = Object.assign({ env }, extra || {});
  switch (verb) {
    case 'buildId': return b.buildId(o);
    case 'cudaInfo': return b.cudaInfo(o);
    case 'stateInfo': return b.stateInfo(FAKE_STATE, o);
    case 'train': return b.train(SPEC, Object.assign({}, TRAIN, o));
    case 'node': return b.node(SPEC, FAKE_STATE, { path: [1] }, Object.assign({ memMiB: 64 }, o));
    case 'ev': return b.ev(SPEC, FAKE_STATE, { path: [1], hands: [0], range: true, method: 'exact' }, Object.assign({ memMiB: 64 }, o));
    case 'gain': return b.gain(SPEC, FAKE_STATE, { method: 'exact' }, Object.assign({ memMiB: 64 }, o));
    default: throw new Error(verb);
  }
}

test('M6.4 bridge: limits (deals 1e3..1e7, threads 1..cpus, memMiB 64..16384, timeout 1 s..2 h) are refused before anything starts', async () => {
  const cpus = os.cpus().length;
  assert.deepEqual([MB.LIMITS.deals.min, MB.LIMITS.deals.max, MB.LIMITS.threads.min, MB.LIMITS.threads.max, MB.LIMITS.memMiB.min, MB.LIMITS.memMiB.max, MB.LIMITS.timeoutMs.min, MB.LIMITS.timeoutMs.max],
    [1000, 10000000, 1, cpus, 64, 16384, 1000, 7200000]);
  for (const ok of [{ deals: 1000 }, { deals: 10000000 }, { threads: 1 }, { threads: cpus }, { memMiB: 64 }, { memMiB: 16384 }, { timeoutMs: 1000 }, { timeoutMs: 7200000 }]) assert.equal(MB.validateLimits(ok).ok, true, JSON.stringify(ok));
  for (const bad of [{ deals: 999 }, { deals: 10000001 }, { deals: 1500.5 }, { deals: '100000' }, { threads: 0 }, { threads: cpus + 1 }, { memMiB: 63 }, { memMiB: 16385 }, { memMiB: NaN },
    { timeoutMs: 999 }, { timeoutMs: 7200001 }, { timeoutMs: Infinity }]) assert.equal(MB.validateLimits(bad).ok, false, JSON.stringify(bad));
  assert.deepEqual(MB.validateLimits({}, ['deals', 'threads', 'memMiB']).problems, ['deals is required', 'threads is required', 'memMiB is required']);
  const dir = tmp('m64-bridge-lim-'), argsFile = path.join(dir, 'args.json'), base = path.join(dir, 'work');
  try {
    const b = fakeBridge({ workBase: base, env: { M64_FAKE_MODE: 'ok-canned', M64_FAKE_ARGSFILE: argsFile } });
    for (const o of [{ deals: 999, threads: 1, memMiB: 64 }, { deals: 1000, threads: cpus + 1, memMiB: 64 }, { deals: 1000, threads: 1, memMiB: 32 }, { deals: 1000, threads: 1, memMiB: 64, timeoutMs: 500 }, { threads: 1, memMiB: 64 }]) {
      const r = await b.train(SPEC, o);
      assert.equal(r.ok, false); assert.equal(r.code, 'solver-limits-refused', JSON.stringify(o)); assert.equal(typeof r.message, 'string');
    }
    for (const r of [await b.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 20000 }), await b.ev(SPEC, FAKE_STATE, { path: [1] }, { threads: 0 }), await b.buildId({ timeoutMs: 10 })]) assert.equal(r.code, 'solver-limits-refused');
    assert.equal(fs.existsSync(argsFile), false, 'nothing was started'); assert.deepEqual(files(base), [], 'no work dir was created');
    const ok = await b.train(SPEC, { deals: 1000, threads: 1, memMiB: 64 }); assert.equal(ok.ok, true, ok.message);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: every fault mode of the fake CLI maps to its code, the work dirs are removed, and the same bridge works on the next call', async () => {
  const base = tmp('m64-bridge-faults-');
  const b = fakeBridge({ workBase: base, maxStdoutBytes: 2 * 1024 * 1024 });
  const ALL = ['buildId', 'train', 'node', 'ev', 'gain', 'cudaInfo', 'stateInfo'];
  const cases = [
    ['crash-signal', ['train', 'node', 'buildId'], 'solver-crashed'],
    ['exit-1', ['train', 'node', 'ev', 'gain'], 'solver-refused'],
    ['exit-2', ['train', 'node'], 'solver-usage-error'],
    ['exit-3', ['train'], 'solver-checkpoint-unreadable'],
    ['exit-4', ['train'], 'solver-save-failed'],
    ['corrupt-json', ALL, 'solver-output-corrupt'],
    ['truncated-json', ALL, 'solver-output-corrupt'],
    ['wrong-schema', ALL, 'solver-output-corrupt'],
    ['nan-frequencies', ['train', 'node', 'ev'], 'solver-output-corrupt'],
    ['huge-output', ['node', 'train', 'ev'], 'solver-output-too-large'],
  ];
  let n = 0;
  try {
    for (const [mode, verbs, code] of cases) for (const verb of verbs) {
      const r = await call(b, verb, { M64_FAKE_MODE: mode });
      assert.equal(r.ok, false, mode + ' ' + verb); assert.equal(r.code, code, mode + ' ' + verb + ': ' + r.message);
      assert.equal(typeof r.message, 'string'); assert.ok(Number.isFinite(r.ms) && r.ms > 0, 'spawn-to-exit time is measured');
      assert.equal(r.stdout, undefined, 'raw stdout is not handed out');
      if (mode === 'crash-signal' && process.platform !== 'win32') assert.equal(r.signal, 'SIGSEGV');
      if (/^exit-/.test(mode)) assert.equal(r.exitCode, Number(mode.slice(5)));
      if (code === 'solver-output-corrupt') assert.ok(Array.isArray(r.problems) && r.problems.length > 0, mode + ' ' + verb + ' names its problems');
      if (r.pid) assert.equal(alive(r.pid), false, 'no process left');
      assert.deepEqual(files(base), [], mode + ' ' + verb + ': the work dir is removed');
      const ok = await call(b, verb, { M64_FAKE_MODE: 'ok-canned' });
      assert.equal(ok.ok, true, 'after ' + mode + ' ' + verb + ': ' + ok.message);
      n++;
    }
    // the three non-finite styles of the node output, each caught (raw nan is not JSON; null and sum fail the schema)
    for (const style of ['raw', 'null', 'sum']) {
      const r = await call(b, 'node', { M64_FAKE_MODE: 'nan-frequencies', M64_FAKE_NAN_STYLE: style });
      assert.equal(r.code, 'solver-output-corrupt', style);
      assert.match(r.problems.join(' '), style === 'raw' ? /invalid JSON/ : style === 'null' ? /not a finite frequency/ : /sums to/);
    }
    const wb = await call(b, 'buildId', { M64_FAKE_MODE: 'wrong-build' });
    assert.equal(wb.ok, true); assert.equal(wb.build, '7d08acc7eb4577ee', 'the bridge reports the build; solver-identity refuses it');
    assert.equal(b.busy(), false); assert.equal(b.queued(), 0); assert.ok(b.jobsDone() >= 2 * n);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('M6.4 bridge: a timeout kills the hanging solver (SIGTERM ignored) and no process is left', async () => {
  const dir = tmp('m64-bridge-hang-'), pidFile = path.join(dir, 'pid'), base = path.join(dir, 'work');
  try {
    const b = fakeBridge({ workBase: base });
    for (const verb of ['train', 'node']) {
      fs.rmSync(pidFile, { force: true });
      const r = await call(b, verb, { M64_FAKE_MODE: 'hang', M64_FAKE_PIDFILE: pidFile }, { timeoutMs: 1000 });
      assert.equal(r.code, 'solver-timeout'); assert.equal(r.killedFor, 'timeout');
      assert.ok(r.ms >= 950 && r.ms < 6000, 'stopped at the timeout, not later: ' + r.ms);
      const pid = Number(fs.readFileSync(pidFile, 'utf8'));
      assert.equal(pid, r.pid); assert.equal(alive(pid), false, 'the hung process is gone');
      assert.deepEqual(files(base), []);
    }
    const ok = await b.train(SPEC, TRAIN); assert.equal(ok.ok, true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: the timeout kills the process TREE - a helper process the solver started is gone too (Linux /proc)', { skip: process.platform !== 'linux' ? 'the descendants are read from /proc (Linux); Windows uses taskkill /T' : false }, async () => {
  const dir = tmp('m64-bridge-tree-'), pidFile = path.join(dir, 'pid'), helperFile = path.join(dir, 'helper'), base = path.join(dir, 'work');
  try {
    const b = fakeBridge({ workBase: base });
    const r = await call(b, 'train', { M64_FAKE_MODE: 'hang-with-helper', M64_FAKE_PIDFILE: pidFile, M64_FAKE_HELPERFILE: helperFile }, { timeoutMs: 1500 });
    assert.equal(r.code, 'solver-timeout');
    const pid = Number(fs.readFileSync(pidFile, 'utf8')), helper = Number(fs.readFileSync(helperFile, 'utf8'));
    for (let i = 0; i < 40 && (alive(pid) || alive(helper)); i++) await sleep(50);
    assert.equal(alive(pid), false, 'the solver is gone'); assert.equal(alive(helper), false, 'its helper process is gone too');
    assert.deepEqual(files(base), []);
    assert.deepEqual(MB.descendantsOf(process.pid).filter((p) => p === helper), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: the work base is private (POSIX): created 0700; refused when writable by group / others or owned by another user', { skip: process.platform === 'win32' ? 'POSIX permissions' : false }, async () => {
  const dir = tmp('m64-bridge-priv-'), base = path.join(dir, 'work');
  try {
    const b = fakeBridge({ workBase: base });
    assert.equal((await b.buildId()).ok, true);
    const t = await b.train(SPEC, TRAIN); assert.equal(t.ok, true, t.message);
    assert.equal(fs.statSync(base).mode & 0o777, 0o700, 'created with mode 0700');
    fs.chmodSync(base, 0o777);
    const r = await b.train(SPEC, TRAIN); assert.equal(r.ok, false); assert.equal(r.code, 'solver-workdir-refused'); assert.match(r.message, /writable by group or others \(mode 777\)/);
    fs.chmodSync(base, 0o755); assert.equal((await b.train(SPEC, TRAIN)).ok, true, 'not writable by others: accepted');
    if (process.getuid() === 0) {
      fs.chownSync(base, 65534, 65534);
      const o = await b.train(SPEC, TRAIN); assert.equal(o.code, 'solver-workdir-refused'); assert.match(o.message, /belongs to another user \(uid 65534/);
      fs.chownSync(base, 0, 0);
    }
    assert.equal(MB.privateDirProblem(base), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: AbortSignal cancels a running job (process stopped, work dir removed); an aborted signal starts nothing', async () => {
  const dir = tmp('m64-bridge-cancel-'), pidFile = path.join(dir, 'pid'), base = path.join(dir, 'work');
  try {
    const b = fakeBridge({ workBase: base });
    const ac = new AbortController(), t0 = Date.now();
    setTimeout(() => ac.abort(), 300);
    const r = await b.train(SPEC, Object.assign({}, TRAIN, { signal: ac.signal, env: { M64_FAKE_MODE: 'slow-output', M64_FAKE_DELAY_MS: '5000', M64_FAKE_PIDFILE: pidFile } }));
    assert.equal(r.code, 'solver-cancelled'); assert.equal(r.killedFor, 'cancel');
    assert.ok(Date.now() - t0 < 3000, 'cancelled long before the 5 s output ended');
    assert.equal(alive(Number(fs.readFileSync(pidFile, 'utf8'))), false);
    assert.deepEqual(files(base), [], 'the partial state and the spec are removed');
    fs.rmSync(pidFile, { force: true });
    const pre = new AbortController(); pre.abort();
    const r2 = await b.node(SPEC, FAKE_STATE, { path: [1] }, { signal: pre.signal, env: { M64_FAKE_MODE: 'ok-canned', M64_FAKE_PIDFILE: pidFile } });
    assert.equal(r2.code, 'solver-cancelled'); assert.equal(r2.spawned, false); assert.equal(fs.existsSync(pidFile), false, 'never started');
    const ok = await b.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64 }); assert.equal(ok.ok, true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: slow output is assembled; canned AKQ outputs give the recorded hashes and EV bits', async () => {
  const b = fakeBridge();
  const slow = await b.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64, env: { M64_FAKE_MODE: 'slow-output', M64_FAKE_DELAY_MS: '400' } });
  assert.equal(slow.ok, true, slow.message); assert.equal(slow.outputSha256, sha(REC.stdout.node));
  const ev = await call(b, 'ev', { M64_FAKE_MODE: 'ok-canned' });
  assert.equal(ev.ok, true); assert.deepEqual(ev.evBits, [AKQ_EV_BITS]); assert.equal(ev.status, 'completed'); assert.equal(ev.outputSha256, sha(REC.stdout.ev));
  assert.equal(ev.request.threads, 1, 'ev/gain requests get threads 1 unless given');
  const g = await call(b, 'gain', { M64_FAKE_MODE: 'ok-canned' });
  assert.equal(g.ok, true); assert.equal(g.nashConv, 0.08670738807357559); assert.deepEqual(g.gainBits, ['3fa8cbb6f58d2680', '3fa3993232a4d080']);
  const c = await call(b, 'cudaInfo', {}); assert.equal(c.ok, true); assert.equal(c.info.available, false);
  const s = await call(b, 'stateInfo', {}); assert.equal(s.ok, true); assert.equal(s.info.state.sha256, sha(fs.readFileSync(FAKE_STATE)));
  const miss = await b.stateInfo(path.join(FIX, 'missing.state')); assert.equal(miss.ok, false); assert.equal(miss.code, 'solver-refused'); assert.equal(miss.info.state.exists, false);
});

test('M6.4 bridge: one job at a time per bridge - refuse (solver-busy) or queue in order; a queued job can be cancelled before it starts', async () => {
  const slowEnv = { M64_FAKE_MODE: 'slow-output', M64_FAKE_DELAY_MS: '600' };
  const r = fakeBridge({ whenBusy: 'refuse' });
  const first = r.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64, env: slowEnv });
  await sleep(50); assert.equal(r.busy(), true);
  const second = await r.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64 });
  assert.equal(second.code, 'solver-busy');
  assert.equal((await first).ok, true);
  assert.equal((await r.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64 })).ok, true, 'free again');

  const q = fakeBridge(), order = [];
  const a = q.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64, env: slowEnv }).then((x) => { order.push('a'); return x; });
  const ac = new AbortController();
  const c = q.ev(SPEC, FAKE_STATE, { path: [1], hands: [0] }, { memMiB: 64, signal: ac.signal }).then((x) => { order.push('c'); return x; });
  const d = q.gain(SPEC, FAKE_STATE, { method: 'exact' }, { memMiB: 64 }).then((x) => { order.push('d'); return x; });
  await sleep(50); assert.equal(q.busy(), true); assert.equal(q.queued(), 2);
  ac.abort();
  const rc = await c; assert.equal(rc.code, 'solver-cancelled'); assert.equal(rc.spawned, false);
  const [ra, rd] = await Promise.all([a, d]);
  assert.equal(ra.ok, true); assert.equal(rd.ok, true); assert.deepEqual(order, ['c', 'a', 'd']);
  const full = fakeBridge({ maxQueue: 0 });
  const p = full.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64, env: slowEnv }); await sleep(20);
  assert.equal((await full.cudaInfo()).code, 'solver-busy'); assert.equal((await p).ok, true);
});

test('M6.4 bridge: work dirs live under os.tmpdir()/EightMax-Workbench-Analysis, never inside the application folder, removed unless keep', async () => {
  assert.equal(MB.defaultWorkBase(), path.join(os.tmpdir(), 'EightMax-Workbench-Analysis'));
  assert.equal(MB.isInside(MB.defaultWorkBase(), ROOT), false);
  const dir = tmp('m64-bridge-wd-'), argsFile = path.join(dir, 'args.json');
  try {
    const b = fakeBridge({ env: { M64_FAKE_MODE: 'ok-canned', M64_FAKE_ARGSFILE: argsFile } });
    const k = await b.train(SPEC, Object.assign({ keep: true }, TRAIN));
    assert.equal(k.ok, true); assert.equal(k.kept, true);
    assert.equal(path.dirname(k.jobDir), MB.defaultWorkBase()); assert.equal(MB.isInside(k.jobDir, ROOT), false);
    assert.deepEqual(fs.readdirSync(k.jobDir).sort(), ['spec.json', 'state.state']);
    assert.equal(k.specSha256, sha(fs.readFileSync(k.specPath))); assert.equal(k.stateSha256, sha(fs.readFileSync(k.statePath)));
    assert.deepEqual(b.keptDirs(), [k.jobDir]);
    assert.equal(b.cleanup(k.jobDir), true); assert.equal(fs.existsSync(k.jobDir), false); assert.deepEqual(b.keptDirs(), []);
    const g = await b.train(SPEC, TRAIN);
    assert.equal(g.ok, true); assert.equal(g.jobDir, null); assert.equal(g.statePath, null); assert.match(g.stateSha256, /^[0-9a-f]{64}$/);
    const used = JSON.parse(fs.readFileSync(argsFile, 'utf8')).cwd;
    assert.equal(path.dirname(used), MB.defaultWorkBase()); assert.equal(fs.existsSync(used), false, 'removed after the call');
    // a work base inside the application folder is refused and nothing is created
    const inside = path.join(ROOT, 'm64-bridge-should-not-exist');
    const bad = fakeBridge({ workBase: inside });
    for (const r of [await bad.train(SPEC, TRAIN), await bad.node(SPEC, FAKE_STATE, { path: [1] }, { memMiB: 64 })]) assert.equal(r.code, 'solver-workdir-refused');
    assert.equal(fs.existsSync(inside), false);
    const viaLink = path.join(dir, 'link-to-app'); let linked = true;
    try { fs.symlinkSync(ROOT, viaLink, 'junction'); } catch (e) { linked = false; }   // may need privileges on Windows
    if (linked) assert.equal((await fakeBridge({ workBase: path.join(viaLink, 'work') }).train(SPEC, TRAIN)).code, 'solver-workdir-refused', 'a link into the application folder is refused');
    // cleanup never touches anything outside the work base
    const outside = path.join(dir, 'keep-me'); fs.mkdirSync(outside);
    assert.equal(MB.removeJobDir(outside), false); assert.equal(MB.removeJobDir(ROOT), false); assert.equal(MB.removeJobDir(MB.defaultWorkBase()), false);
    assert.equal(fs.existsSync(outside), true); assert.equal(fs.existsSync(ROOT), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: arguments are an array (no shell): paths with spaces and shell characters arrive unchanged; resume passes the input state', async () => {
  const dir = tmp('m64-bridge-args-'), argsFile = path.join(dir, 'args.json'), base = path.join(dir, "work dir; $(touch PWNED) & 'x' %OS% ^");
  try {
    const b = fakeBridge({ workBase: base, env: { M64_FAKE_MODE: 'ok-canned', M64_FAKE_ARGSFILE: argsFile } });
    const t = await b.train(SPEC, { deals: 100000, threads: 1, memMiB: 64, keep: true });
    assert.equal(t.ok, true, t.message);
    let a = JSON.parse(fs.readFileSync(argsFile, 'utf8'));
    assert.deepEqual(a.argv, [t.specPath, '100000', '1', t.statePath, '64']); assert.equal(a.cwd, t.jobDir);
    assert.ok(t.jobDir.startsWith(base));
    const r = await b.train(SPEC, { deals: 50000, threads: 1, memMiB: 64, resumeFrom: t.statePath });
    assert.equal(r.ok, true); assert.equal(r.totalDeals, 150000, 'on resume DEALS are additional deals (mwcli 5.35)'); assert.equal(r.resumedFrom, t.statePath);
    a = JSON.parse(fs.readFileSync(argsFile, 'utf8')); assert.equal(a.argv.length, 6); assert.equal(a.argv[5], t.statePath);
    const n = await b.node({ specPath: t.specPath }, t.statePath, { path: [1] });
    assert.equal(n.ok, true); a = JSON.parse(fs.readFileSync(argsFile, 'utf8'));
    assert.deepEqual(a.argv.slice(0, 3), ['--node', t.specPath, t.statePath]); assert.equal(a.argv[4], '2048', 'default state-load budget 2048 MiB');
    assert.equal(fs.existsSync(path.join(process.cwd(), 'PWNED')), false); assert.equal(fs.existsSync(path.join(t.jobDir, 'PWNED')), false);
    b.cleanupAll();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: streams "deal" with batchDeals B passes ITER = ceil(deals / B) and reports trainingDeals = ITER * B (fake mwcli)', async () => {
  const dir = tmp('m64-bridge-batch-'), argsFile = path.join(dir, 'args.json'), base = path.join(dir, 'work');
  try {
    const b = fakeBridge({ workBase: base, env: { M64_FAKE_MODE: 'ok-canned', M64_FAKE_ARGSFILE: argsFile } });
    const deal8 = Object.assign({}, SPEC, { actionStreams: 'deal', batchDeals: 8 });
    for (const [deals, iter, total] of [[10000, 1250, 10000], [10001, 1251, 10008], [1000, 125, 1000], [1003, 126, 1008]]) {
      const r = await b.train(deal8, { deals, threads: 2, memMiB: 64 });
      assert.equal(r.ok, true, r.message);
      const a = JSON.parse(fs.readFileSync(argsFile, 'utf8'));
      assert.equal(a.argv[1], String(iter), 'ITER argument for ' + deals + ' deals in batches of 8');
      assert.deepEqual([r.iterationsArgument, r.totalIterations, r.totalDeals, r.actionStreams, r.batchDeals, r.deals], [iter, iter, total, 'deal', 8, deals]);
    }
    const sh = await b.train(SPEC, { deals: 10000, threads: 2, memMiB: 64 });
    assert.equal(sh.ok, true); assert.equal(JSON.parse(fs.readFileSync(argsFile, 'utf8')).argv[1], '10000', 'shared stream: ITER = deals');
    assert.deepEqual([sh.totalDeals, sh.totalIterations, sh.actionStreams, sh.batchDeals], [10000, 10000, 'shared', 1]);
    fs.rmSync(argsFile);
    for (const bad of [Object.assign({}, SPEC, { batchDeals: 8 }), Object.assign({}, SPEC, { actionStreams: 'deal', batchDeals: 65 }), Object.assign({}, SPEC, { actionStreams: 'deal', batchDeals: 0 })]) {
      const r = await b.train(bad, { deals: 10000, threads: 1, memMiB: 64 });
      assert.equal(r.ok, false); assert.equal(r.code, 'solver-bad-request', r.message);
    }
    assert.equal(fs.existsSync(argsFile), false, 'refused batch settings start nothing');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.4 bridge: bad programs, specs and requests are refused with codes and never throw', async () => {
  const miss = await MB.create({ program: path.join(os.tmpdir(), 'm64-no-such-dir', 'mwcli') }).buildId();
  assert.equal(miss.code, 'solver-spawn-failed');
  assert.equal((await MB.create({ program: 'mwcli' }).buildId()).code, 'solver-program-invalid', 'relative programs are not looked up on PATH');
  assert.equal((await MB.create({}).cudaInfo()).code, 'solver-program-invalid');
  const b = fakeBridge();
  const bad = [
    await b.train({ n: 2 }, TRAIN), await b.train('spec.json', TRAIN), await b.train({ specPath: 'relative.json' }, TRAIN), await b.train({ specText: '{oops' }, TRAIN),
    await b.train(SPEC, Object.assign({ resumeFrom: 'rel.state' }, TRAIN)),
    await b.node(SPEC, 'relative.state', { path: [1] }), await b.node(SPEC, FAKE_STATE, { path: [9] }), await b.node(SPEC, FAKE_STATE, 'x'), await b.gain(SPEC, FAKE_STATE, [1]),
    await b.ev(SPEC, FAKE_STATE, { path: [1], hands: new Array(65).fill(0) }), await b.ev(SPEC, FAKE_STATE, { path: [1], threads: 99 }),
    await b.stateInfo('relative.state'),
  ];
  for (const r of bad) { assert.equal(r.ok, false); assert.equal(r.code, 'solver-bad-request', r.message); }
  // design section 6: the fake is also reachable through EIGHTMAX_M64_TEST_CLI (tests only; solver-identity locate() never reads it)
  assert.equal(MB.testProgramFromEnv({}), null); assert.equal(MB.testProgramFromEnv({ EIGHTMAX_M64_TEST_CLI: 'rel/fake.cjs' }), null);
  const tp = MB.testProgramFromEnv({ EIGHTMAX_M64_TEST_CLI: FAKE });
  assert.deepEqual([tp.program, tp.runner, tp.programArgsPrefix], [FAKE, process.execPath, [FAKE]]);
  assert.equal((await MB.create(tp).buildId()).build, '2e68f567199245a4');
  const raw = await b.run(['--build-id'], { timeoutMs: 5000 }); assert.equal(raw.ok, true); assert.equal(raw.stdout.trim(), 'EightMaxBuild=2e68f567199245a4');
  assert.equal((await b.run(['--build-id'], {})).code, 'solver-limits-refused', 'raw runs need a timeout');
});

test('M6.4 bridge: strict parsing and schema checks', () => {
  assert.equal(MB.parseStrict('{"a":1} trailing').ok, false); assert.equal(MB.parseStrict('[1]').ok, false); assert.equal(MB.parseStrict('').ok, false);
  assert.equal(MB.parseStrict('\ufeff{"a":1}').ok, false); assert.equal(MB.parseStrict(' {"a":1}\n').ok, true);
  for (const v of ['train', 'node', 'ev', 'gain', 'cudaInfo', 'stateInfo']) assert.deepEqual(MB.checkSchema(v, JSON.parse(REC.stdout[v])), [], v + ' recorded output passes');
  const ev = JSON.parse(REC.stdout.ev); ev.hands[0].evBits[1] = '3fba6a244a0b3f69';
  assert.match(MB.checkSchema('ev', ev).join(), /does not match ev\[1\]/);
  const ev2 = JSON.parse(REC.stdout.ev); ev2.status = 'partial'; assert.deepEqual(MB.checkSchema('ev', ev2), [], 'partial is a valid output (the analyzer refuses it)');
  const node = JSON.parse(REC.stdout.node); node.actions.push({ slot: 2, name: 'Raise', to: 20 });
  assert.match(MB.checkSchema('node', node).join(), /must be an array of 3/);
  const g = JSON.parse(REC.stdout.gain); g.seats[0].gainBits = '0000000000000000'; assert.match(MB.checkSchema('gain', g).join(), /does not match gain/);
  assert.equal(MB.bitsOf(0.10318209464753425), '3fba6a244a0b3f68'); assert.equal(MB.bitsOf(0), '0000000000000000');
});

// ------------------------------------------------------------------------------------------------ real EightMax 5.35 mwcli
const LOC = SI.locate();
const REAL_SKIP = LOC.ok ? false : 'no runnable EightMax 5.35 mwcli here (' + LOC.message + ')';

async function realBridge() {
  const v = await SI.verify(LOC.program);
  assert.equal(v.ok, true, 'identity: ' + v.message); assert.equal(v.identityVerified, true);
  return MB.create({ program: LOC.program });
}
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

test('M6.4 bridge (real mwcli): build id, AKQ river 100k deals, node (KhKd facing all-in ~ 1/2 call), exact EV bits, exact gain', { skip: REAL_SKIP }, async (t) => {
  const b = await realBridge(), times = { buildId: [], train: [], node: [], ev: [] };
  for (let i = 0; i < 3; i++) { const r = await b.buildId(); assert.equal(r.ok, true); assert.equal(r.buildIdLine, 'EightMaxBuild=2e68f567199245a4'); times.buildId.push(r.ms); }
  const tr = await b.train(SPEC, Object.assign({ keep: true }, TRAIN));
  try {
    assert.equal(tr.ok, true, tr.message); times.train.push(tr.ms);
    assert.equal(tr.stateSha256, AKQ_STATE_SHA, 'the AKQ state is bit-identical to the notes A / recorded run');
    assert.equal(tr.totalDeals, 100000); assert.equal(tr.info.rows, 6); assert.equal(tr.info.cancelled, false);
    assert.ok(tr.wallSeconds >= 0 && tr.peakRssMiB > 0, 'wall time and peak RSS come from mwcli');
    for (let i = 0; i < 3; i++) {
      const n = await b.node(SPEC, tr.statePath, { path: [1] }, { memMiB: 64 });
      assert.equal(n.ok, true, n.message); times.node.push(n.ms);
      const it = n.output.hands.items[0];
      assert.deepEqual(it.cards, [45, 46], 'KhKd'); assert.equal(n.output.node.actor, 1); assert.equal(n.output.node.facing, true);
      assert.deepEqual(n.output.actions.map((a) => [a.slot, a.name, a.to]), [[0, 'Fold', 0], [1, 'Call', 10]]);
      assert.deepEqual(n.output.history.map((h) => [h.seat, h.slot, h.action, h.to]), [[0, 1, 'All-in', 10]]);
      assert.ok(Math.abs(it.average[0] - 0.5) < 0.05 && Math.abs(it.average[1] - 0.5) < 0.05, 'close to the closed form 1/2: ' + it.average);
      if (LOC.kind === 'linux-reproducible-build') assert.equal(n.outputSha256, sha(REC.stdout.node), 'node output byte-identical to the recorded Linux run');
      const e = await b.ev(SPEC, tr.statePath, { path: [1], hands: [0], range: true, method: 'exact' }, { memMiB: 64 });
      assert.equal(e.ok, true, e.message); times.ev.push(e.ms);
      assert.equal(e.status, 'completed'); assert.deepEqual(e.evBits, [AKQ_EV_BITS]); assert.deepEqual(e.output.hands[0].ev, [0, 0.10318209464753425]);
    }
    const g = await b.gain(SPEC, tr.statePath, { method: 'exact' }, { memMiB: 64 });
    assert.equal(g.ok, true, g.message); assert.equal(g.nashConv, 0.08670738807357559); assert.equal(g.output.exploitability, 0.04335369403678779);
    const si = await b.stateInfo(tr.statePath); assert.equal(si.ok, true); assert.equal(si.info.state.sha256, AKQ_STATE_SHA); assert.equal(si.info.state.header.iterations, 100000);
    const cu = await b.cudaInfo(); assert.equal(cu.ok, true); assert.equal(typeof cu.info.available, 'boolean');
  } finally { b.cleanupAll(); }
  assert.equal(fs.existsSync(tr.jobDir), false);
  t.diagnostic('machine ' + os.platform() + ' ' + os.cpus().length + ' cpu; program ' + LOC.kind + '; median ms: build-id ' + median(times.buildId) + ', train 100k AKQ deals ' + median(times.train) +
    ' (mwcli wallSeconds ' + tr.wallSeconds + ', peak RSS ' + tr.peakRssMiB + ' MiB), node ' + median(times.node) + ', exact ev ' + median(times.ev));
});

test('M6.4 bridge (real mwcli): thread-count invariance (1 vs 2) and resume equality (50k + 50k == 100k)', { skip: REAL_SKIP || (os.cpus().length < 2 ? 'fewer than 2 CPUs' : false) }, async () => {
  const b = await realBridge();
  const t1 = await b.train(SPEC, TRAIN), t2 = await b.train(SPEC, Object.assign({}, TRAIN, { threads: 2 }));
  assert.equal(t1.ok && t2.ok, true); assert.equal(t1.stateSha256, AKQ_STATE_SHA); assert.equal(t2.stateSha256, t1.stateSha256);
  assert.ok(t2.threadsUsed >= 1 && t2.threadsUsed <= 2, 'mwcli reports the threads it used (<= requested): ' + t2.threadsUsed);
  const h = await b.train(SPEC, { deals: 50000, threads: 1, memMiB: 64, keep: true });
  try {
    assert.equal(h.ok, true); assert.notEqual(h.stateSha256, AKQ_STATE_SHA);
    const r = await b.train(SPEC, { deals: 50000, threads: 2, memMiB: 64, resumeFrom: h.statePath });
    assert.equal(r.ok, true, r.message); assert.equal(r.totalDeals, 100000); assert.equal(r.info.attemptedDealsThisSession, 50000);
    assert.equal(r.stateSha256, AKQ_STATE_SHA, 'resumed state == single 100k run');
  } finally { b.cleanupAll(); }
});

test('M6.4 bridge (real mwcli): streams "deal" batches of 8 - ITER = deals / 8, the state is identical with 1 and 2 threads (16000 deals)', { skip: REAL_SKIP || (os.cpus().length < 2 ? 'fewer than 2 CPUs' : false) }, async (t) => {
  const b = await realBridge(), deal8 = Object.assign({}, SPEC, { actionStreams: 'deal', batchDeals: 8 });
  const t1 = await b.train(deal8, { deals: 16000, threads: 1, memMiB: 64 }), t2 = await b.train(deal8, { deals: 16000, threads: 2, memMiB: 64 });
  assert.equal(t1.ok, true, t1.message); assert.equal(t2.ok, true, t2.message);
  assert.deepEqual([t1.totalIterations, t1.totalDeals, t1.info.attemptedDealsThisSession], [2000, 16000, 16000]);
  assert.equal(t2.stateSha256, t1.stateSha256, 'deal streams: thread-count invariant state');
  assert.notEqual(t1.stateSha256, AKQ_STATE_SHA);
  assert.ok(t2.threadsUsed >= 1 && t2.threadsUsed <= 2);
  t.diagnostic('deal/8 16000 AKQ deals: state ' + t1.stateSha256 + ', threads used ' + t1.threadsUsed + ' / ' + t2.threadsUsed + ' (requested 1 / 2), threadChoice ' + JSON.stringify(t2.info.threadChoice || null));
});

test('M6.4 bridge (real mwcli): cancellation and timeout stop a long training (10M deals) - no state, no process, no work dir', { skip: REAL_SKIP }, async () => {
  const base = tmp('m64-bridge-real-');
  try {
    const b = MB.create({ program: LOC.program, workBase: base });
    const ac = new AbortController(); setTimeout(() => ac.abort(), 300);
    const c = await b.train(SPEC, { deals: 10000000, threads: 1, memMiB: 64, signal: ac.signal });
    assert.equal(c.code, 'solver-cancelled'); assert.ok(c.ms < 2500, 'stopped promptly: ' + c.ms); assert.equal(alive(c.pid), false); assert.deepEqual(files(base), []);
    const to = await b.train(SPEC, { deals: 10000000, threads: 1, memMiB: 64, timeoutMs: 1000 });
    assert.equal(to.code, 'solver-timeout'); assert.ok(to.ms >= 950 && to.ms < 4000, String(to.ms)); assert.equal(alive(to.pid), false); assert.deepEqual(files(base), []);
    const ok = await b.train(SPEC, { deals: 1000, threads: 1, memMiB: 64 }); assert.equal(ok.ok, true, 'usable afterwards');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('M6.4 bridge (real mwcli): engine refusals map to codes (path not in the tree, missing input checkpoint, missing state)', { skip: REAL_SKIP }, async () => {
  const b = MB.create({ program: LOC.program });
  const tr = await b.train(SPEC, Object.assign({ keep: true }, TRAIN));
  try {
    const n = await b.node(SPEC, tr.statePath, { path: [7] }, { memMiB: 64 });
    assert.equal(n.code, 'solver-refused'); assert.equal(n.exitCode, 1); assert.match(n.message, /not in the solved abstraction/);
    const missing = path.join(tr.jobDir, 'missing.state');
    const r = await b.train(SPEC, Object.assign({ resumeFrom: missing }, TRAIN)); assert.equal(r.code, 'solver-checkpoint-unreadable'); assert.equal(r.exitCode, 3);
    const s = await b.stateInfo(missing); assert.equal(s.ok, false); assert.equal(s.info.state.exists, false);
    const q = await b.node(SPEC, missing, { path: [1] }, { memMiB: 64 }); assert.equal(q.code, 'solver-refused');
  } finally { b.cleanupAll(); }
});
