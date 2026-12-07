'use strict';
// 0.37.0 Milestone 6.2: the harness's own window changes never overlap a table's input.
//   * InputScheduler.exclusive(label, fn): waits for the running input job (never cancels it), runs before every queued input job, holds
//     the one lease while fn runs; an emergency stop refuses queued and new ones and never cancels a running one (it is not input); a
//     timeout releases the lease; its time is reported apart from table service (per-table metrics and fairness unchanged).
//   * test-table-035 answers move / minimize / restore / activate only when the window reports that it made the change ("applied").
//   * the gameplay harness runs every fault window change (minimise, restore, move, focus, close, reopen) inside the exclusive lease;
//     --overlapping-faults keeps the Milestone 6.1 behaviour for comparison.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), os = require('os'), fs = require('fs'), cp = require('child_process');
const SCH = require('../src/input-scheduler.js');
const ROOT = path.join(__dirname, '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('M6.2 exclusive: waits for the running press, goes before queued presses, and no input runs while the window changes', async () => {
  const cancels = [], s = new SCH.InputScheduler({ onCancel: (j) => cancels.push(j) }), log = []; let busy = 0, overlap = 0;
  const job = (table, ms) => ({ table, deadline: s.now() + 60000, estimateMs: 1, run: async () => { if (busy++) overlap++; log.push('in ' + table); await sleep(ms); log.push('out ' + table); busy--; return { table }; } });
  const p1 = s.submit(job(1, 60)); await sleep(5);   // table 1's press is running
  const p2 = s.submit(job(2, 10)), p3 = s.submit(job(3, 10));
  const px = s.exclusive('restore table 4', async () => { if (busy++) overlap++; log.push('in X'); await sleep(40); log.push('out X'); busy--; return 'restored'; });
  assert.equal(s.status().exclusiveQueued, 1);
  const [r1, r2, r3, rx] = await Promise.all([p1, p2, p3, px]);
  assert.equal(overlap, 0, 'never two at once: ' + log.join(', ')); assert.deepEqual(log, ['in 1', 'out 1', 'in X', 'out X', 'in 2', 'out 2', 'in 3', 'out 3']);
  assert.ok(r1.ok && r2.ok && r3.ok); assert.equal(rx.ok, true); assert.equal(rx.result, 'restored'); assert.ok(rx.waitedMs >= 40, 'waited for the running press'); assert.ok(rx.holdMs >= 35);
  assert.deepEqual(cancels, [], 'the running press was not cancelled');
  const m = s.metrics(); assert.equal(m.exclusive.completed, 1); assert.deepEqual(m.exclusive.byLabel, { 'restore table 4': 1 }); assert.equal(m.completed, 3, 'only input jobs count as table service');
  assert.equal(Object.keys(m.perTable).length, 3, 'no per-table entry for the window change');
});

test('M6.2 exclusive: an emergency stop refuses queued and new window changes, never cancels a running one; status shows it; a timeout releases the lease', async () => {
  const cancels = [], s = new SCH.InputScheduler({ onCancel: (j) => cancels.push(j) });
  let release; const gate = new Promise((r) => { release = r; });
  const running = s.exclusive('close table 2', () => gate); await sleep(5);
  assert.deepEqual(s.status().exclusive && s.status().exclusive.label, 'close table 2'); assert.equal(s.status().running, null, 'no input job is reported as running');
  const queued = s.exclusive('reopen table 2', async () => 'x'), press = s.submit({ table: 1, deadline: s.now() + 60000, estimateMs: 1, run: async () => 'pressed' });
  s.emergencyStop('test'); assert.deepEqual(cancels, [], 'onCancel (driver cancel) is not called for a window change');
  const q = await queued; assert.equal(q.ok, false); assert.equal(q.code, 'emergency-stop'); assert.equal((await press).code, 'emergency-stop');
  const late = await s.exclusive('move table 1', async () => 'x'); assert.equal(late.code, 'emergency-stop', 'refused while the stop is latched');
  release('closed'); const r = await running; assert.equal(r.ok, true, 'the running change completed'); assert.equal(r.result, 'closed');
  s.reset(); assert.equal(s.cancelCurrent(), false);
  const to = await s.exclusive('hung window', () => new Promise(() => {}), { timeoutMs: 60 }); assert.equal(to.ok, false); assert.equal(to.code, 'exclusive-timeout');
  const after = await s.submit({ table: 1, deadline: s.now() + 60000, estimateMs: 1, run: async () => 'pressed' }); assert.equal(after.ok, true, 'the lease was released after the timeout');
  const failed = await s.exclusive('failing change', async () => { throw Object.assign(new Error('window gone'), { code: 'window-gone' }); }); assert.equal(failed.ok, false); assert.equal(failed.code, 'window-gone');
  const m = s.metrics().exclusive; assert.equal(m.timeouts, 1); assert.equal(m.refused, 2); assert.equal(m.failed, 1); assert.equal(m.completed, 1);
  assert.equal((await s.exclusive('bad', null)).code, 'bad-request');
});

test('M6.2 gameplay harness: every fault window change runs inside the exclusive lease; --overlapping-faults keeps the 6.1 behaviour', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8');
  for (const re of [/windowChange\('minimize table ' \+ tb, \(\) => fx\.minimize\(tb\)\)/, /windowChange\('restore table ' \+ tb, \(\) => fx\.restore\(tb\)\)/, /windowChange\('move table ' \+ tb, \(\) => fx\.move\(/,
    /windowChange\('focus table ' \+ other\.w\.table, \(\) => env\.session\.request\('focus'/, /windowChange\('close table ' \+ sl\.w\.table, \(\) => fx\.close\(sl\.w\.table\)\)/, /windowChange\('reopen table ' \+ sl\.w\.table, \(\) => fx\.reopen\(sl\.w\.table\)\)/]) assert.match(src, re);
  assert.ok(!/await fx\.(minimize|restore|move)\(/.test(src), 'no window change outside the lease');
  assert.match(src, /const OVERLAPPING_FAULTS = process\.argv\.includes\('--overlapping-faults'\)/); assert.match(src, /sched\.exclusive\(label,/);
  assert.match(src, /windowChanges: \{ serialized: !OVERLAPPING_FAULTS/, 'reported');
});

// A stand-in window for test-table-035 (Linux): answers like EightMaxTestTable 0.37.0-m6.2 - "applied" after APPLY_DELAY ms, or never.
const FAKE_WINDOW = `'use strict';
const id = Number(process.argv[process.argv.indexOf('--table') + 1]), out = (o) => process.stdout.write(JSON.stringify({ table: id, t: Date.now(), us: Date.now() * 1000, ...o }) + '\\n');
const box = { x: 40, y: 40, w: 960, h: 600 }, controls = { fold: { x: 616, y: 598, w: 96, h: 30 } };
out({ type: 'ready', hwnd: '0x' + (0x1000 + id).toString(16), pid: process.pid, client: box, dpi: 96, controls });
let buf = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\\n')) >= 0) { const line = buf.slice(0, k); buf = buf.slice(k + 1); let m; try { m = JSON.parse(line); } catch (e) { continue; }
  if (m.type === 'frame') out({ type: 'shown', rev: m.rev, w: 960, h: 600 });
  else if (['move', 'minimize', 'restore', 'activate'].includes(m.type) && !process.env.FAKE_NO_APPLY) setTimeout(() => out({ type: 'trace', what: 'applied', info: 'cmd=' + m.type + ' seq=' + m.seq, seq: m.seq, cmd: m.type, minimized: m.type === 'minimize', fg: true }), Number(process.env.FAKE_APPLY_DELAY || 40));
  else if (m.type === 'close') process.exit(0); } });
process.stdin.on('end', () => process.exit(0));
`;
async function fixture(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-fakewin-')), js = path.join(dir, 'fakewin.cjs'), sh = path.join(dir, 'fakewin.sh');
  fs.writeFileSync(js, FAKE_WINDOW); fs.writeFileSync(sh, '#!/bin/sh\nexec "' + process.execPath + '" "' + js + '" "$@"\n'); fs.chmodSync(sh, 0o755);
  const child = cp.spawn(process.execPath, [path.join(ROOT, 'tools', 'test-table-035.cjs'), '--exe', sh, '--tables', '1', '--oracle-dir', path.join(dir, 'oracle')], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const msgs = [], waiters = []; let buf = '';
  child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); try { const m = JSON.parse(l); msgs.push(m); for (const w of waiters.slice()) if (w.f(m)) { waiters.splice(waiters.indexOf(w), 1); w.r(m); } } catch (e) { /* not JSON */ } } });
  const wait = (f, ms) => new Promise((r, j) => { const hit = msgs.find(f); if (hit) return r(hit); const w = { f, r }; waiters.push(w); setTimeout(() => j(new Error('timeout waiting')), ms); });
  const send = (o) => child.stdin.write(JSON.stringify(o) + '\n');
  return { child, wait, send, dir, stop: () => { try { send({ cmd: 'stop' }); } catch (e) { /* gone */ } setTimeout(() => { try { child.kill(); } catch (e) { /* gone */ } }, 3000).unref(); } };
}
const skipWin = process.platform === 'win32' ? 'stand-in window is a shell script (Linux); the real window is exercised by the Windows targeted tests' : false;

test('M6.2 test-table-035: move / minimize / restore / activate are answered when the window reports the change; without a report: applied:false', { skip: skipWin, timeout: 30000 }, async () => {
  const f = await fixture({ FAKE_APPLY_DELAY: '120' }); try {
    await f.wait((m) => m.type === 'ready', 15000);
    const t0 = Date.now(); f.send({ id: 7, cmd: 'restore', table: 1 }); const d = await f.wait((m) => m.id === 7, 10000);
    assert.equal(d.type, 'done'); assert.equal(d.cmd, 'restore'); assert.equal(d.applied, true); assert.ok(Date.now() - t0 >= 110 && d.waitedMs >= 110, 'answered only after the window applied it: ' + JSON.stringify(d));
    f.send({ id: 8, cmd: 'minimize', table: 1 }); const d2 = await f.wait((m) => m.id === 8, 10000); assert.equal(d2.applied, true); assert.equal(d2.minimized, true);
    f.send({ id: 9, cmd: 'describe', table: 1 }); const d3 = await f.wait((m) => m.id === 9, 10000); assert.equal(d3.type, 'done'); assert.equal(d3.applied, undefined, 'describe is unchanged');
  } finally { f.stop(); }
  const g = await fixture({ FAKE_NO_APPLY: '1', EIGHTMAX_APPLY_WAIT_MS: '300' }); try {
    await g.wait((m) => m.type === 'ready', 15000);
    g.send({ id: 3, cmd: 'move', table: 1, x: 10, y: 10 }); const d = await g.wait((m) => m.id === 3, 10000);
    assert.equal(d.applied, false); assert.match(d.reason, /no applied report within 300 ms/); assert.ok(d.waitedMs >= 290);
  } finally { g.stop(); }
});

test('M6.2 simulator window source: WM_ACTIVATEAPP names the other thread and its process; the window acknowledges each change with its sequence number', () => {
  const cs = fs.readFileSync(path.join(ROOT, 'desktop', 'testtable', 'EightMaxTestTable.cs'), 'utf8');
  assert.match(cs, /else if \(m\.Msg == 0x001C\) ActivateAppTrace\(m\.WParam\.ToInt64\(\) != 0, unchecked\(\(uint\)m\.LParam\.ToInt64\(\)\)\);/);
  assert.match(cs, /OpenThread\(0x0800 \/\*THREAD_QUERY_LIMITED_INFORMATION\*\/, false, thread\)/); assert.match(cs, /GetProcessIdOfThread\(h\)/);
  assert.match(cs, /ThreadPool\.QueueUserWorkItem/, 'the lookup runs off the window thread');
  for (const c of ['move', 'minimize', 'restore', 'activate']) assert.ok(cs.includes('Applied(m, "' + c + '")'), c);
  assert.match(cs, /AssemblyInformationalVersion\("0\.37\.0-m6\.2"\)/);
  const drv = fs.readFileSync(path.join(ROOT, 'desktop', 'input', 'Driver.cs'), 'utf8');
  assert.ok(!/SetWinEventHook|SetWindowsHookEx|ReadProcessMemory|WriteProcessMemory/.test(drv + fs.readFileSync(path.join(ROOT, 'desktop', 'input', 'Platform.cs'), 'utf8')), 'no hooks and no process-memory access in the driver');
});
