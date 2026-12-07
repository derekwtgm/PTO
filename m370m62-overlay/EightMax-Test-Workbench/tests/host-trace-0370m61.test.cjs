'use strict';
// 0.37.0 Milestone 6.1: desktop-host request trace and the host's connection handling.
// Windows CI run 47435354153 (five- and eight-table workloads) and the five-table six-max tournament failed with intermittent "fetch failed"
// and host refusals while the Workbench kept at most 6 + 1 priority + the emergency stop requests open against a host with 8 slots.
// The trace records occupancy, timing, host answers and network causes; at a real failure it keeps the requests then open and reads the
// host's own log. It changes nothing that is sent or answered: a refused press still fails once and is not repeated.
// The host (desktop/DesktopHost.cs) now releases a connection slot as soon as the reply is sent (it was held through the 500 ms drain)
// and answers a busy connection after reading its request (closing a socket with unread data resets it: the client saw "fetch failed").
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const HT = require('../tools/host-trace-0370m61.cjs'), SC = require('../src/simulator-controls.js');
const ROOT = path.join(__dirname, '..'), TOKEN = 'a'.repeat(64);
const resp = (status, v) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
const defer = () => { let r; const p = new Promise((x) => { r = x; }); return { p, r }; };

test('M6.1 host trace: occupancy, peak, durations and outcomes; the response body still reaches the caller', async () => {
  let clock = 0; const t = new HT.HostTrace({ now: () => clock, wall: () => 1e12 + clock }); const gates = [defer(), defer(), defer()]; let i = 0;
  const f = t.wrap(async () => { const g = gates[i++]; await g.p; return resp(200, { ok: true }); }, { classify: (p, b) => b.cmd === 'move-click' ? 'input' : 'other' });
  const body = (cmd) => ({ method: 'POST', body: JSON.stringify({ cmd, target: { hwnd: '0x10' } }) });
  const a = f('http://127.0.0.1:48713/api/input/command', body('move-click')); clock = 10;
  const b = f('http://127.0.0.1:48713/api/input/command', body('status')); clock = 20;
  const c = f('http://127.0.0.1:48713/api/capture/frame', body(undefined)); clock = 50;
  gates[0].r(); const ra = await a; assert.deepEqual(await ra.json(), { ok: true }, 'the caller reads the body unchanged');
  clock = 80; gates[1].r(); gates[2].r(); await b; await c;
  const s = t.summary(); assert.equal(s.requests, 3); assert.equal(s.peakOpen, 3); assert.equal(s.outcomes.ok, 3); assert.equal(s.open, 0);
  assert.deepEqual(t.ring.map((e) => e.openAtStart), [1, 2, 3]); assert.equal(t.ring[0].kind, 'input'); assert.equal(t.ring[0].hwnd, '0x10');
  const occ = Object.fromEntries(s.occupancy.map((o) => [o.open, o.ms])); assert.equal(occ[1], 10); assert.equal(occ[2], 40, "10 ms before the third request and 30 ms after the first ended"); assert.equal(occ[3], 30);
  assert.equal(s.failures, 0, 'no failure, no snapshot');
});

test('M6.1 host trace: a host-busy refusal is classified, snapshotted with the open requests, and the host log is read once (rate limited)', async () => {
  let clock = 0; const t = new HT.HostTrace({ now: () => clock, hostLogEveryMs: 5000 }); const hostCalls = []; const hold = defer();
  const hostFetch = async (url, init) => { hostCalls.push({ url, init }); return resp(200, { format: 'eightmax-desktop-requests', version: 2, connections: { slots: 8, inFlight: 8, busyReplies: 1 }, entries: ['l1', 'l2'] }); };
  const inner = async (url) => { if (url.endsWith('/slow')) { await hold.p; return resp(200, {}); } return resp(503, { code: 'host-busy', error: 'Eight requests are already in progress; retry shortly.' }); };
  const f = t.wrap(inner, { hostFetch });
  const slow = f('http://127.0.0.1:48713/slow', { headers: { 'X-EightMax-Session': TOKEN } });
  const r = await f('http://127.0.0.1:48713/api/input/command', { method: 'POST', headers: { 'X-EightMax-Session': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ cmd: 'move-click' }) });
  assert.equal(r.status, 503); assert.equal((await r.json()).code, 'host-busy', 'the refusal reaches the caller unchanged');
  await new Promise((x) => setImmediate(x)); await new Promise((x) => setTimeout(x, 5));
  assert.equal(t.snapshots.length, 1); const snap = t.snapshots[0];
  assert.equal(snap.failure.outcome, 'host-busy'); assert.equal(snap.failure.code, 'host-busy'); assert.equal(snap.openNow.length, 1, 'the slow request was open'); assert.equal(snap.openNow[0].path, '/slow');
  assert.equal(hostCalls.length, 1); assert.equal(hostCalls[0].url, 'http://127.0.0.1:48713/api/desktop/requests'); assert.equal(hostCalls[0].init.headers['X-EightMax-Session'], TOKEN); assert.equal(hostCalls[0].init.method, 'GET');
  assert.deepEqual(snap.hostLog.connections, { slots: 8, inFlight: 8, busyReplies: 1 }); assert.deepEqual(t.hostLogs[0].entries, ['l1', 'l2']);
  clock = 1000; await f('http://127.0.0.1:48713/x', {}); await new Promise((x) => setTimeout(x, 5));
  assert.equal(t.snapshots.length, 2, 'every failure is snapshotted'); assert.equal(hostCalls.length, 1, 'the host log is read at most every 5 s');
  clock = 7000; await f('http://127.0.0.1:48713/x', {}); await new Promise((x) => setTimeout(x, 5)); assert.equal(hostCalls.length, 2);
  hold.r(); await slow; assert.equal(t.summary().outcomes['host-busy'], 3);
});

test('M6.1 host trace: "fetch failed" keeps its network cause and is rethrown unchanged; an injected outage is counted apart without a snapshot', async () => {
  const t = new HT.HostTrace(); const real = new TypeError('fetch failed', { cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET', errno: -4077, syscall: 'read' }) });
  const injected = Object.assign(new TypeError('fetch failed'), { injectedFailure: true }); let next = real;
  const f = t.wrap(async () => { throw next; }, {});
  await assert.rejects(f('http://h/api/input/command', { body: JSON.stringify({ cmd: 'move-click' }) }), (e) => e === real);
  next = injected; await assert.rejects(f('http://h/api/input/command', {}), (e) => e === injected);
  const s = t.summary(); assert.equal(s.outcomes['fetch-failed'], 1); assert.equal(s.outcomes['injected-failure'], 1); assert.equal(s.injectedFailures, 1);
  assert.deepEqual(s.networkCauses, { ECONNRESET: 1 }); assert.equal(t.snapshots.length, 1, 'only the real failure is snapshotted');
  assert.deepEqual(t.snapshots[0].failure.error.cause, { name: 'Error', code: 'ECONNRESET', errno: -4077, syscall: 'read', message: 'read ECONNRESET' });
});

test('M6.1 host trace: a real reset connection is recorded with the cause Node reports', async () => {
  const server = http.createServer((req, res) => { req.socket.destroy(); }); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const t = new HT.HostTrace(), f = t.wrap(fetch, {});
    await assert.rejects(f('http://127.0.0.1:' + server.address().port + '/api/desktop/health', {}), /fetch failed/);
    const e = t.ring[0]; assert.equal(e.outcome, 'fetch-failed'); assert.ok(e.error.cause && (e.error.cause.code || e.error.cause.name), 'the network cause is kept: ' + JSON.stringify(e.error));
  } finally { server.close(); }
});

test('M6.1 host trace: HostApi sees a host-busy press exactly once (no automatic repeat) through the trace', async () => {
  let calls = 0; const t = new HT.HostTrace();
  const api = new SC.HostApi({ token: TOKEN, fetch: t.wrap(async () => { calls++; return resp(503, { code: 'host-busy', error: 'busy' }); }, {}) });
  const s = SC.hostSession(api); const r = await api.request('/api/input/command', { cmd: 'move-click', x: 1, y: 1 }).catch((e) => e);
  assert.equal(r.code, 'host-busy'); assert.equal(r.status, 503); assert.equal(calls, 1, 'the refused press was sent once and not repeated'); assert.ok(s);
});

test('M6.1 host trace: reconciliation with the window\'s own record for a failed press', () => {
  const t = new HT.HostTrace(); const e = t.begin('http://h/api/input/command', { cmd: 'move-click', target: { hwnd: '0x00AB' } }, 'input'); e.startWall = 1000; t.end(e, { status: 503, code: 'host-busy' }); t.failure(e);
  const o = t.begin('http://h/api/capture/frame', {}, 'capture'); o.startWall = 1000; t.end(o, { error: new TypeError('fetch failed') }); t.failure(o);
  const windows = [{ hwnd: '0xab', lines: [{ t: 900, kind: 'mouse-down' }, { t: 1100, kind: 'mouse-down', control: 'call' }, { t: 1150, kind: 'action', action: 'call' }, { t: 9000, kind: 'action' }] }];
  const r = HT.reconcile(t, windows, (h) => '0x' + parseInt(String(h), 16).toString(16));
  assert.equal(r.length, 1, 'only input failures are reconciled'); assert.equal(r[0].windowFound, true); assert.equal(r[0].reachedWindow, true);
  assert.deepEqual(r[0].simulatorReceived.map((x) => x.kind), ['mouse-down', 'action']);
  const none = HT.reconcile(t, [], (h) => h); assert.equal(none[0].windowFound, false); assert.equal(none[0].reachedWindow, null, 'unknown is not reported as "not received"');
});

test('M6.1 host trace: wired into both harness environments, outside the request counting; injected outages are marked', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'lifecycle-acceptance-0362m2.cjs'), 'utf8');
  assert.match(src, /f = traced\(counting\(fetch, log, hooks\), fetch\)/); assert.match(src, /traced\(counting\(\(u, i\) => host\.fetch\(u, i\), log, hooks\), \(u, i\) => host\.fetch\(u, i\)\)/);
  assert.match(src, /err\.injectedFailure = true; throw err;/);
  const g = fs.readFileSync(path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8');
  assert.match(g, /'host-trace-' \+ runTag \+ '\.json'/); assert.match(g, /hostTrace: res\.hostTrace \|\| null/);
});

test('M6.1 desktop host: slot released when the reply is sent; busy connections read before the reply, logged, counted; backlog 32', () => {
  const cs = fs.readFileSync(path.join(ROOT, 'desktop', 'DesktopHost.cs'), 'utf8');
  assert.match(cs, /void Serve\(TcpClient client,Action release\)/);
  assert.match(cs, /stream\.Flush\(\);client\.Client\.Shutdown\(SocketShutdown\.Send\);release\(\);client\.Client\.ReceiveTimeout=500;/, 'the slot is released before the drain');
  const busy = cs.slice(cs.indexOf('void ServeBusy('), cs.indexOf('void Serve(TcpClient client,Action release)'));
  assert.match(busy, /r=ReadRequest\(stream\)/, 'the busy reply reads the request first'); assert.doesNotMatch(busy, /Route\(/, 'a busy request is never routed (nothing executes)');
  assert.match(busy, /requests\.Add\(id,.*503,"host-busy"/, 'every busy reply is in the request log'); assert.match(busy, /Shutdown\(SocketShutdown\.Send\)/, 'graceful close');
  assert.match(cs, /readonly Semaphore connectionSlots=new Semaphore\(8,8\);/, 'still eight request slots'); assert.match(cs, /readonly Semaphore busySlots=new Semaphore\(8,8\);/);
  assert.match(cs, /listener\.Start\(32\)/); assert.match(cs, /connections=ConnectionStats\(\)/);
  // 0.37.0 Milestone 6.2 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.2.md): the host of a later 0.37.0
  // milestone carries its own informational version (0.37.0-m6.2); the host connection policy checked above is unchanged
  assert.match(cs, /AssemblyInformationalVersion\("0\.37\.0-m6\.[1-9]"\)/);
  assert.equal(/[^\x00-\x7F]/.test(cs.replace(/^﻿/, '')), false, 'ASCII source');
});

test('M6.1 HostApi client limits are unchanged (6 normal + 1 priority + the emergency stop without a slot)', () => {
  const api = new SC.HostApi({ token: TOKEN, fetch: async () => resp(200, {}) }); assert.equal(api.slots, 6); assert.equal(api.reserved, 1);
});

test('M6.1 contention probe: per-level counts of completed, host-busy and failed requests against a running host', async () => {
  let n = 0; const server = http.createServer((req, res) => {
    if (req.url === '/api/desktop/requests') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ version: 2, connections: { slots: 8, busyReplies: 3 }, entries: ['x code=host-busy'] })); return; }
    if (++n % 3 === 0) { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code: 'host-busy' })); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const P = require('../tools/host-contention-probe-0370m61.cjs'); const l = await P.level('http://127.0.0.1:' + server.address().port, TOKEN, 3, 0.3);
    assert.equal(l.clients, 3); assert.ok(l.requests > 3); assert.ok(l.outcomes['host-busy'] > 0 && l.outcomes.ok > 0); assert.equal(l.outcomes['host-busy'] + l.outcomes.ok, l.requests);
    assert.ok(l.peakOpen <= 3); assert.deepEqual(l.host.connections, { slots: 8, busyReplies: 3 }); assert.equal(l.host.busyLines, 1);
  } finally { server.close(); }
});
