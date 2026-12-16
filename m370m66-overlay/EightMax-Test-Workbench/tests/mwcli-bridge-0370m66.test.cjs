'use strict';
// 0.37.0 Milestone 6.6 (package W1, design 5.2): the bridge's kill of a process tree is awaited. After a timeout or a cancel,
// runProcess resolves only once every killed process has terminated (gone, or a zombie that only its parent can reap), and reports
// the ones still running in leftoverPids. The checks after the call are strict (no waiting): what the bridge answered must already
// hold. Fake engine: a /bin/sh script written at run time (Linux; skipped elsewhere).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const MB = require('../analysis/mwcli-bridge.cjs');

// the fake engine is written to a temporary folder at run time (no new script ships): it never answers; it starts two children, one
// that inherits the output pipes and one that does NOT hold them (stdio on /dev/null, like a helper process), and writes its own pid
// and both children's pids to $M66_FAKE_PIDFILE
const HANG_TREE = ['#!/bin/sh', '# EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, not a solver (written by tests/mwcli-bridge-0370m66.test.cjs)',
  'echo $$ >> "$M66_FAKE_PIDFILE"', 'sleep 300 &', 'echo $! >> "$M66_FAKE_PIDFILE"', 'sleep 301 </dev/null >/dev/null 2>&1 &', 'echo $! >> "$M66_FAKE_PIDFILE"', 'wait', ''].join('\n');
let FIX = null;
const fixture = () => { if (!FIX) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-fake-')); FIX = path.join(d, 'hang-tree.sh'); fs.writeFileSync(FIX, HANG_TREE, { mode: 0o755 }); } return FIX; };
test.after(() => { if (FIX) fs.rmSync(path.dirname(FIX), { recursive: true, force: true }); });
const NO_LINUX = process.platform !== 'linux' ? 'the fake engine is a /bin/sh script and the checks read /proc (Linux)' : false;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm66-bridge-'));
// strict: running = kill(pid, 0) succeeds and /proc shows neither a zombie nor a dead task; a vanished /proc entry (ENOENT) = gone
const running = (pid) => { try { process.kill(pid, 0); } catch (e) { return e.code === 'EPERM'; } try { return !/^\S+ \(.*\) [ZX]/.test(fs.readFileSync('/proc/' + pid + '/stat', 'utf8')); } catch (e) { return e.code !== 'ENOENT'; } };
const pidsOf = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(Number) : []);
async function untilPids(f, n) { const end = Date.now() + 5000; while (pidsOf(f).length < n && Date.now() < end) await new Promise((r) => setTimeout(r, 10)); return pidsOf(f); }
const run = (pidFile, o) => MB.runProcess(Object.assign({ program: '/bin/sh', args: [fixture()], env: Object.assign({}, process.env, { M66_FAKE_PIDFILE: pidFile }) }, o));

test('M6.6 bridge: a timeout resolves only after the whole tree terminated; leftoverPids is empty; no process is left', { skip: NO_LINUX }, async () => {
  const d = tmp();
  try {
    const pf = path.join(d, 'pids'), r = await run(pf, { timeoutMs: 1000 });
    assert.equal(r.ok, false); assert.equal(r.code, MB.CODES.timeout); assert.equal(r.killedFor, 'timeout');
    assert.deepEqual(r.leftoverPids, []);
    const pids = pidsOf(pf); assert.equal(pids.length, 3, 'sh and its two children');
    for (const p of pids) assert.equal(running(p), false, 'pid ' + p + ' has terminated when the bridge answers');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 bridge: a cancel (AbortSignal) resolves only after the whole tree terminated', { skip: NO_LINUX }, async () => {
  const d = tmp();
  try {
    const pf = path.join(d, 'pids'), ac = new AbortController(), p = run(pf, { timeoutMs: 60000, signal: ac.signal });
    const pids = await untilPids(pf, 3); assert.equal(pids.length, 3, 'the tree started');
    ac.abort(); const r = await p;
    assert.equal(r.code, MB.CODES.cancelled); assert.equal(r.killedFor, 'cancel'); assert.deepEqual(r.leftoverPids, []);
    for (const q of pids) assert.equal(running(q), false, 'pid ' + q + ' has terminated when the bridge answers');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 bridge: a process that ends by itself is not killed; leftoverPids is [] and killTree of an ended child resolves at once', { skip: NO_LINUX }, async () => {
  const r = await MB.runProcess({ program: '/bin/sh', args: ['-c', 'exit 0'], timeoutMs: 10000 });
  assert.equal(r.ok, true); assert.equal(r.killedFor, null); assert.deepEqual(r.leftoverPids, []);
  const c = cp.spawn('/bin/sh', ['-c', 'exit 0'], { stdio: 'ignore' }); await new Promise((res) => c.on('exit', res));
  assert.deepEqual(await MB.killTree(c), { leftoverPids: [] });
  assert.deepEqual(await MB.killTree(null), { leftoverPids: [] });
});

test('M6.6 bridge: terminated() - this process is running; a reaped pid is gone; a zombie counts as terminated', { skip: NO_LINUX }, async () => {
  assert.equal(MB.terminated(process.pid), false);
  const c = cp.spawn('/bin/sh', ['-c', 'exit 0'], { stdio: 'ignore' }); const pid = c.pid; await new Promise((res) => c.on('exit', res));
  assert.equal(MB.terminated(pid), true, 'reaped by node: no such process');
  // a zombie: a child of a shell that does not wait for it (sh -c 'sleep 1 & exec sleep 30'): the sleep 1 child stays Z until sh exits
  // (fix pass: it was 'sleep 0 & ... exec sleep 3': in 8 of 360 stress runs, 24-way, the child was gone within 100 ms instead of a zombie,
  // most likely reaped by the shell before its exec;
  // now the child outlives the exec, and the wait for its Z state is up to 5 s)
  const pf = path.join(tmp(), 'z');
  const z = cp.spawn('/bin/sh', ['-c', 'sleep 1 & echo $! > ' + pf + '; exec sleep 30'], { stdio: 'ignore' });
  try {
    const zp = (await untilPids(pf, 1))[0]; assert.ok(zp > 0);
    const end = Date.now() + 5000; let st = '';
    while (Date.now() < end) { try { st = fs.readFileSync('/proc/' + zp + '/stat', 'utf8'); } catch (e) { st = 'gone'; } if (/\) Z/.test(st) || st === 'gone') break; await new Promise((r) => setTimeout(r, 10)); }
    assert.match(st, /\) Z/, 'the child became a zombie');
    assert.equal(MB.terminated(zp), true, 'a zombie has terminated');
  } finally { try { z.kill('SIGKILL'); } catch (e) { /* gone */ } fs.rmSync(path.dirname(pf), { recursive: true, force: true }); }
});

// ---- 0.37.0 Milestone 6.6 fix pass (adversarial review m1, m2) ----
// m1: a fake engine written in JavaScript (run with process.execPath), so the same test runs on Linux AND on Windows CI, where it
// exercises the Windows branch of killTree (process list first, taskkill /T /F, then every listed pid polled). It starts two node
// children (one inherits the output pipes, one does not) and writes its own pid and theirs to the pid file.
const NODE_TREE = ["'use strict';", '// EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, not a solver (written by tests/mwcli-bridge-0370m66.test.cjs)',
  "const cp = require('child_process'), fs = require('fs'), f = process.env.M66_FAKE_PIDFILE;",
  "const a = cp.spawn(process.execPath, ['-e', 'setTimeout(()=>{},300000)'], { stdio: 'inherit' });",
  "const b = cp.spawn(process.execPath, ['-e', 'setTimeout(()=>{},301000)'], { stdio: 'ignore' });",
  "fs.appendFileSync(f, process.pid + '\\n' + a.pid + '\\n' + b.pid + '\\n');", 'setTimeout(() => {}, 300000);', ''].join('\n');
let NFIX = null;
const nodeFixture = () => { if (!NFIX) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm66-nfake-')); NFIX = path.join(d, 'hang-tree.cjs'); fs.writeFileSync(NFIX, NODE_TREE); } return NFIX; };
test.after(() => { if (NFIX) fs.rmSync(path.dirname(NFIX), { recursive: true, force: true }); });
// portable "still running": Linux as above (zombie = terminated); elsewhere kill(pid, 0) only
const runningAny = (pid) => (process.platform === 'linux' ? running(pid) : (() => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } })());
const NOT_POSIX_OR_WIN = process.platform !== 'linux' && process.platform !== 'win32' ? 'Linux and Windows only' : false;

test('M6.6 bridge (review m1): a node fake engine with two children - timeout and cancel leave no process (Linux; Windows on CI)', { skip: NOT_POSIX_OR_WIN }, async () => {
  for (const how of ['timeout', 'cancel']) {
    const d = tmp();
    try {
      const pf = path.join(d, 'pids'), ac = new AbortController();
      const p = MB.runProcess({ program: nodeFixture(), runner: process.execPath, args: [], timeoutMs: how === 'timeout' ? 3000 : 60000, signal: ac.signal,
        env: Object.assign({}, process.env, { M66_FAKE_PIDFILE: pf }) });
      const pids = await untilPids(pf, 3); assert.equal(pids.length, 3, how + ': the tree started');
      if (how === 'cancel') ac.abort();
      const r = await p;
      assert.equal(r.killedFor, how); assert.deepEqual(r.leftoverPids, [], how + ': no leftover');
      for (const q of pids) assert.equal(runningAny(q), false, how + ': pid ' + q + ' has terminated when the bridge answers');
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
});

test('M6.6 bridge (review m1): descendantsFromTable reads a "pid ppid" process list (the Windows listing) children first', () => {
  const t = ['100 4', '200 100', '201 100', '300 200', '400 999', '', 'junk', '500 500', '301 201\r'].join('\r\n');
  assert.deepEqual(MB.descendantsFromTable(t, 100), [200, 201, 300, 301]);
  assert.deepEqual(MB.descendantsFromTable(t, 400), []);
  assert.deepEqual(MB.descendantsFromTable('', 1), []);
});

test('M6.6 bridge (review m2): engine exits but a grandchild still holds its output; a timeout then kills the holder and the answer waits for it', { skip: NO_LINUX }, async () => {
  const d = tmp();
  try {
    const pf = path.join(d, 'gc');
    const r = await MB.runProcess({ program: '/bin/sh', args: ['-c', 'sleep 300 & echo $! > "$1"; exit 0', 'sh', pf], timeoutMs: 1000 });
    const gc = pidsOf(pf); assert.equal(gc.length, 1, 'the grandchild started');
    assert.equal(r.ok, true, 'the engine itself ended with 0: its result stands'); assert.equal(r.killedFor, null, 'the engine was not killed');
    assert.deepEqual(r.leftoverPids, []);
    assert.ok(r.ms < MB.DEFAULTS.killGraceMs, 'answered after the timeout, before the ' + MB.DEFAULTS.killGraceMs + ' ms grace (ms ' + r.ms + ')');
    assert.equal(running(gc[0]), false, 'the grandchild that held the pipe has terminated when the bridge answers');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.6 bridge (review m2): taggedProcesses finds the processes carrying a run tag, and only those', { skip: NO_LINUX }, async () => {
  assert.deepEqual(MB.taggedProcesses(''), []); assert.deepEqual(MB.taggedProcesses(undefined), []);
  const tag = 'm66-test-' + process.pid + '-' + Date.now();
  const c = cp.spawn('/bin/sh', ['-c', 'exec sleep 5'], { stdio: 'ignore', env: Object.assign({}, process.env, { [MB.RUN_TAG_VAR]: tag }) });
  const o = cp.spawn('/bin/sh', ['-c', 'exec sleep 5'], { stdio: 'ignore', env: Object.assign({}, process.env, { [MB.RUN_TAG_VAR]: tag + 'x' }) });
  try {
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(MB.taggedProcesses(tag), [c.pid], 'the tagged process, not the one with a longer tag');
  } finally { c.kill('SIGKILL'); o.kill('SIGKILL'); await Promise.all([c, o].map((x) => (x.exitCode !== null || x.signalCode !== null ? null : new Promise((r) => x.on('exit', r))))); }
});
