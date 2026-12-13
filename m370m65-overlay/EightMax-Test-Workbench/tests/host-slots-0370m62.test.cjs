'use strict';
// 0.37.0 Milestone 6.2: the desktop host's connection slots under load (the Milestone 6.1 host-contention repair, retested).
// Windows CI run 47769056464 (development round 3, twelve five- and eight-table workloads, 193,807 requests): 13 host-busy replies in two
// runs, while the harness had 1-4 requests waiting for their reply headers and the machine was 3-36 % busy. The host's own counters (one
// read succeeded) showed 8 in flight, 6 busy replies and 12 connections that waited and were then served. What held the slots was not
// recorded, and the host-log read made at the first refusal was refused itself and recorded as an empty log.
// Two places in the host keep a slot after the client has its reply headers: the reply body still being written, and the request-log line,
// which was written BEFORE the slot was released, under the log lock that appends to the log file every 20 lines and on every error.
// Repairs: the slot is released before the log line is written; every slot has a holder record (path, phase, age) and every busy reply
// logs the holders it saw; the log write is timed; the trace records a refused host-log read as refused and reads once more.
// Unchanged: 8 request slots, the busy pool of 8 with its 250 ms wait, a busy request is read but never routed, backlog 32.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const HT = require('../tools/host-trace-0370m61.cjs');
const ROOT = path.join(__dirname, '..'), TOKEN = 'b'.repeat(64);
const resp = (status, v) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
const host = () => fs.readFileSync(path.join(ROOT, 'desktop', 'DesktopHost.cs'), 'utf8');
const between = (src, start, end) => { const a = src.indexOf(start); assert.ok(a >= 0, 'found: ' + start); const b = src.indexOf(end, a); assert.ok(b > a, 'found after it: ' + end); return src.slice(a, b); };
const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('condition not reached'); await new Promise((r) => setTimeout(r, 2)); } };
const hasMcs = (() => { try { cp.execFileSync('mcs', ['--version'], { stdio: 'pipe' }); return true; } catch (e) { return false; } })();

test('M6.2 desktop host: the slot is released before the request-log line is written; one line per request, with the reply status and time', () => {
  const serve = between(host(), 'void Serve(TcpClient client,Action release){', 'int exitStarted;'), fin = serve.slice(serve.indexOf('finally{'));
  const logFn = between(fin, 'Action log=delegate{', 'NoteLogMs(logWatch.Elapsed.TotalMilliseconds);};');
  assert.equal((fin.match(/requests\.Add\(/g) || []).length, 1, 'one request-log write in the finally'); assert.ok(logFn.includes('requests.Add('), 'and it is inside log()');
  const calls = fin.split('log();').length - 1; assert.equal(calls, 2, 'log() is called in two places');
  assert.equal((fin.match(/release\(\);(client\.Client\.ReceiveTimeout=500;)?log\(\);/g) || []).length, 2, 'each log() call comes right after release()');
  assert.match(fin, /stream\.Flush\(\);client\.Client\.Shutdown\(SocketShutdown\.Send\);release\(\);client\.Client\.ReceiveTimeout=500;log\(\);/, 'reply sent: release, then the log line, then the drain');
  assert.match(fin, /\}catch\{\}\s*release\(\);log\(\);\s*\}\}/, 'no stream or a failed close: release, then the log line');
  assert.match(fin, /if\(logged\)return;logged=true;/, 'the line is written once');
  assert.match(fin, /double ms=watch\.Elapsed\.TotalMilliseconds;int status=lastStatus;string code=lastCode,reason=lastReason;/, 'status, code and time are taken when the reply is complete');
  assert.match(fin, /NoteLogMs\(logWatch\.Elapsed\.TotalMilliseconds\)/, 'the log write is timed');
  assert.equal((serve.match(/requests\.Add\(/g) || []).length, 1, 'Serve writes one request-log line');
});

test('M6.2 desktop host: every slot has a holder (path, phase, age); every busy reply logs the holders it saw when it was refused', () => {
  const src = host();
  const loop = between(src, 'void ServerLoop(){', 'void ServeHoldingSlot(');
  assert.match(loop, /TcpClient accepted=client;SlotHolder holder;long key=Hold\(out holder\);ThreadPool\.QueueUserWorkItem\(delegate\{ServeHoldingSlot\(accepted,key,holder\);\}\);/, 'the holder exists from the moment the slot is taken');
  assert.match(loop, /closed unread: "\+occupied\+" requests and 8 busy replies in progress; holders="\+HolderSummary\(\)/);
  const holding = between(src, 'void ServeHoldingSlot(', 'int waitedThenServed;');
  assert.match(holding, /Interlocked\.Decrement\(ref inFlight\);Unhold\(key\);connectionSlots\.Release\(\);/, 'the holder goes with the slot');
  assert.match(holding, /holder\.Phase="read";currentHolder=holder;try\{Serve\(client,release\);\}finally\{currentHolder=null;release\(\);\}/);
  const busy = between(src, 'void ServeBusy(', 'void Serve(TcpClient client,Action release)');
  assert.match(busy, /if\(connectionSlots\.WaitOne\(250\)\)\{Interlocked\.Increment\(ref waitedThenServed\);releaseBusy\(\);SlotHolder holder;long key=Hold\(out holder\);ServeHoldingSlot\(client,key,holder\);return;\}\s*string held=HolderSummary\(\);/, 'the holders are read when the 250 ms wait ends without a slot');
  assert.match(busy, /\(request read, not executed\); waited "\+Math\.Round\(queued\)\.ToString\(CultureInfo\.InvariantCulture\)\+" ms for a pool thread, pool busy "\+PoolBusy\(\)\+"; holders="\+held/, 'the busy line says how long the busy handler waited for a thread; the holders come last');
  assert.doesNotMatch(busy, /Route\(/, 'a busy request is never routed');
  assert.match(busy, /^void ServeBusy\(TcpClient client,int occupied,long acceptedAt,Action releaseBusy\)\{\s*double queued=MsSince\(acceptedAt\);NoteQueueMs\(queued\);/, 'the busy handler measures its wait for a thread from the accept');
  assert.match(loop, /long acceptedAt=Stopwatch\.GetTimestamp\(\);ThreadPool\.QueueUserWorkItem\(delegate\{[^}]*\};try\{ServeBusy\(b,occupied,acceptedAt,releaseBusy\);\}/, 'stamped at the accept, before the work item is queued');
  assert.match(holding, /^void ServeHoldingSlot\(TcpClient client,long key,SlotHolder holder\)\{\s*NoteQueueMs\(MsSince\(holder\.Since\)\);/, 'each handler records how long it waited for a thread (from the accept)');
  assert.match(between(src, 'void Serve(TcpClient client,Action release){', 'int exitStarted;'), /h\.Path=r\.Path;h\.Phase="route";\}Route\(stream,r\);/);
  assert.match(between(src, 'void Reply(NetworkStream stream,', 'void Fail('), /SlotHolder holder=currentHolder;if\(holder!=null\)holder\.Phase="write";/, 'the body write is a phase of its own');
  assert.match(src, /\[ThreadStatic\] static SlotHolder currentHolder;/);
  assert.match(src, /void Unhold\(long key\)\{lock\(holders\)holders\.Remove\(key\);\}/);
  const stats = between(src, 'object ConnectionStats(){', '\n');
  for (const k of ['holdersNow=HolderSummary()', 'requestLogMsMax=', 'requestLogWritesOver100Ms=slowLog', 'slots=8', 'busyWaitMs=250', 'backlog=32', 'poolMinThreads=poolMinWorker', 'poolMinIoThreads=poolMinIo', 'poolBusyThreads=PoolBusy()', 'handlerQueueMsMax=Math.Round(qMax,1)', 'handlersQueuedOver100Ms=qSlow']) assert.ok(stats.includes(k), 'ConnectionStats: ' + k);
  const summary = between(src, 'string HolderSummary(){', 'void NoteLogMs(');
  assert.match(summary, /lock\(holders\)/); assert.match(summary, /text\.Length>600\?text\.Substring\(0,600\):text/, 'bounded');
});

test('M6.2 desktop host: the connection policy is unchanged (8 slots, busy pool of 8, 250 ms wait, backlog 32); ASCII source', () => {
  const src = host();
  assert.match(src, /readonly Semaphore connectionSlots=new Semaphore\(8,8\);/); assert.match(src, /readonly Semaphore busySlots=new Semaphore\(8,8\);/);
  assert.match(src, /connectionSlots\.WaitOne\(250\)/); assert.match(src, /listener\.Start\(32\)/);
  // 0.37.0 M6.2: the thread pool's minimum covers the 8 slots, the 8 busy handlers and the timers (raised, never lowered), set before the
  // server thread starts accepting; the result is written to the request log
  assert.match(src, /const int PoolMin=32;/);
  assert.match(src, /ThreadPool\.GetMinThreads\(out w,out io\);bool ok=ThreadPool\.SetMinThreads\(Math\.Max\(w,PoolMin\),Math\.Max\(io,PoolMin\)\);ThreadPool\.GetMinThreads\(out poolMinWorker,out poolMinIo\);/);
  assert.match(src, /requests\.Note\("thread-pool",/);
  assert.match(src, /ConfigurePool\(\);batchTimer=new System\.Threading\.Timer\(BackgroundTick,null,200,200\);serverThread=new Thread\(ServerLoop\);/);
  assert.equal((src.match(/SetMinThreads\(/g) || []).length, 1); assert.equal(/SetMaxThreads\(/.test(src), false, 'the maximum is left alone');
  assert.equal(/[^\x00-\x7F]/.test(src.replace(/^\uFEFF/, '')), false, 'ASCII source');
});

test('M6.2 desktop host: the sources compile with Mono at C# 5 (cross-compilation only: NOT Windows execution)', { skip: hasMcs ? false : 'Mono mcs not installed' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em62h-')), A = '/usr/lib/mono/4.8-api';
  const refs = ['-nostdlib', ...['mscorlib', 'System', 'System.Core', 'System.Web.Extensions', 'System.Windows.Forms', 'System.Drawing'].map((n) => '-r:' + A + '/' + n + '.dll')];
  try {
    cp.execFileSync('mcs', ['-langversion:5', '-main:EightMax.Workbench.DesktopHost', '-platform:x64', '-target:winexe', '-optimize+', ...refs, '-out:' + path.join(tmp, 'EightMaxWorkbench.exe'),
      path.join(ROOT, 'desktop/DesktopHost.cs'), path.join(ROOT, 'desktop/CaptureService.cs'), path.join(ROOT, 'desktop/InputBroker.cs')], { stdio: 'pipe' });
    assert.ok(fs.statSync(path.join(tmp, 'EightMaxWorkbench.exe')).size > 10000);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('M6.2 host trace: a refused host-log read is recorded as refused, not as an empty log, and the log is read once more', async () => {
  let clock = 0; const t = new HT.HostTrace({ now: () => clock, hostLogEveryMs: 5000, hostLogRetryMs: 5 }); const calls = [];
  const replies = [resp(503, { error: 'Eight requests are already in progress; retry shortly.', code: 'host-busy', status: 503, appVersion: '0.37.0' }),
    resp(200, { format: 'eightmax-desktop-requests', version: 2, appVersion: '0.37.0', connections: { slots: 8, inFlight: 1, peakInFlight: 8, busyReplies: 2, holdersNow: '' }, entries: ['r9 POST /api/capture/frame status=503 code=host-busy reason=in-flight=8 (request read, not executed); holders=capture/frame:write:812'] })];
  const hostFetch = async (url, init) => { calls.push({ url, init }); return replies.shift(); };
  const f = t.wrap(async () => resp(503, { code: 'host-busy', error: 'busy' }), { hostFetch });
  const r = await f('http://127.0.0.1:48713/api/capture/frame', { method: 'POST', headers: { 'X-EightMax-Session': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ target: { kind: 'window', hwnd: '0x10' } }) });
  assert.equal(r.status, 503); assert.equal((await r.json()).code, 'host-busy', 'the refusal reaches the caller unchanged');
  await until(() => t.hostLogsPending === 0);
  assert.equal(calls.length, 2, 'read once more after the refusal'); assert.equal(calls[1].init.headers['X-EightMax-Session'], TOKEN); assert.equal(calls[1].init.headers['Content-Type'], undefined);
  assert.deepEqual(t.hostLogs[0].refused, { status: 503, code: 'host-busy' }); assert.deepEqual(t.hostLogs[0].entries, []); assert.equal(t.hostLogs[0].connections, null);
  assert.equal(t.hostLogs[1].retry, true); assert.equal(t.hostLogs[1].refused, undefined); assert.equal(t.hostLogs[1].connections.peakInFlight, 8); assert.match(t.hostLogs[1].entries[0], /holders=capture\/frame:write:812/);
  assert.equal(t.snapshots[0].hostLog.index, 1, 'the snapshot points to the read that succeeded'); assert.equal(t.snapshots[0].hostLog.refused, null);
  assert.equal(t.summary().hostLogsRead, 2); assert.equal(t.summary().outcomes['host-busy'], 1, 'the host-log reads are not traced requests');
});

test('M6.2 host trace: a retry that is refused again is recorded and not repeated; a read that fails outright is recorded as before', async () => {
  let clock = 0; const t = new HT.HostTrace({ now: () => clock, hostLogEveryMs: 5000, hostLogRetryMs: 5 }); let calls = 0;
  const hostFetch = async () => { calls++; return resp(503, { code: 'host-busy', error: 'busy', appVersion: '0.37.0' }); };
  const f = t.wrap(async () => resp(503, { code: 'host-busy' }), { hostFetch });
  await f('http://127.0.0.1:48713/api/capture/frame', { method: 'POST', body: '{}' }); await until(() => t.hostLogsPending === 0);
  assert.equal(calls, 2, 'one retry, no more'); assert.equal(t.hostLogs.length, 2); assert.ok(t.hostLogs.every((h) => h.refused && h.refused.status === 503)); assert.equal(t.hostLogs[1].retry, true);
  assert.deepEqual(t.snapshots[0].hostLog.refused, { status: 503, code: 'host-busy' });
  const t2 = new HT.HostTrace({ now: () => 0, hostLogRetryMs: 5 }); let calls2 = 0;
  const f2 = t2.wrap(async () => resp(500, { code: 'internal-error' }), { hostFetch: async () => { calls2++; throw new TypeError('fetch failed'); } });
  await f2('http://127.0.0.1:48713/api/capture/frame', { method: 'POST', body: '{}' }); await until(() => t2.hostLogsPending === 0);
  assert.equal(calls2, 1, 'no retry after a network error'); assert.equal(t2.hostLogs[0].error, 'fetch failed'); assert.equal(t2.snapshots[0].hostLog.error, 'fetch failed');
});

test('M6.2 host trace: at most maxHostLogs reads in a run, retries included', async () => {
  let clock = 0; const t = new HT.HostTrace({ now: () => clock, hostLogEveryMs: 1, hostLogRetryMs: 1, maxHostLogs: 3 }); let calls = 0;
  const f = t.wrap(async () => resp(503, { code: 'host-busy' }), { hostFetch: async () => { calls++; return resp(503, { code: 'host-busy' }); } });
  for (let i = 0; i < 4; i++) { clock += 10; await f('http://127.0.0.1:48713/api/capture/frame', { method: 'POST', body: '{}' }); await until(() => t.hostLogsPending === 0); }
  assert.ok(t.hostLogs.length <= 3, 'bounded: ' + t.hostLogs.length); assert.equal(calls, t.hostLogs.length);
});

test('M6.2 host trace: a reply whose body the caller has not read yet is counted apart (the host still serves it); the body reaches the caller unchanged', async () => {
  let clock = 0; const t = new HT.HostTrace({ now: () => clock, wall: () => 1e12 + clock, hostLogEveryMs: 1e9 });
  let n = 0; const f = t.wrap(async (url) => (url.endsWith('/busy') ? resp(503, { code: 'host-busy' }) : resp(200, { n: ++n })), {});
  const a = await f('http://127.0.0.1:48713/api/capture/frame', { method: 'POST', body: '{}' }); clock = 10;
  const b = await f('http://127.0.0.1:48713/api/capture/frame', { method: 'POST', body: '{}' }); clock = 30;
  assert.equal(t.open.size, 0, 'both have their headers'); assert.equal(t.bodyOpen.size, 2, 'neither body has been read');
  assert.deepEqual(await a.json(), { n: 1 }, 'json() through the trace'); clock = 50;
  await f('http://127.0.0.1:48713/busy', { method: 'POST', body: '{}' });
  const snap = t.snapshots[0]; assert.equal(snap.openNow.length, 0); assert.deepEqual(snap.bodyPendingNow.map((x) => [x.id, x.sinceHeadersMs]), [[2, 40]], 'the unread body is listed with its age');
  assert.equal(snap.failure.bodyPendingAtStart, 1);
  assert.equal(await b.text(), JSON.stringify({ n: 2 }), 'text() through the trace'); assert.equal(t.bodyOpen.size, 1, 'the refused reply itself is the only unread body');
  assert.equal(t.ring[0].bodyMs, 30); assert.equal(t.ring[1].bodyMs, 40);
  const s = t.summary(); assert.equal(s.peakOpen, 1, 'headers-open peak unchanged (one at a time)'); assert.equal(s.peakOpenWithBodies, 2, 'with unread bodies: 2 (the third request while the second body was unread)');
  clock = 70000; t.begin('http://127.0.0.1:48713/x', {}, 'other'); assert.equal(t.bodyOpen.size, 0, 'a body never read is dropped after 60 s');
});

// The real desktop host process (Mono runtime, headless message loop, X virtual frame buffer): eight idle connections hold the eight slots,
// a ninth request is answered 503 host-busy after its wait, and that busy reply's log line names the eight holders and their phase.
const hasMono = (() => { try { cp.execFileSync('mono', ['--version'], { stdio: 'pipe' }); return true; } catch (e) { return false; } })();
const hasXvfb = (() => { try { cp.execFileSync('which', ['Xvfb'], { stdio: 'pipe' }); return true; } catch (e) { return false; } })();
const monoSkip = process.platform === 'win32' ? 'Mono host run is a Linux check (Windows runs the built host in the probe and workloads)' : !(hasMcs && hasMono) ? 'Mono not installed' : !hasXvfb ? 'Xvfb not installed' : false;
// 0.37.0 Milestone 6.5: the intermittent failure under the parallel complete suite ("condition not reached" after 21 s: no ready file
// within 20 s; Milestone 6.2 RC1, 6.3 and 6.4 release run 5; alone 3 of 3 pass, 2.8 s for the whole test). Its cause was NEVER OBSERVED:
// the old test started the host with stdio 'ignore', so the host's own message was not kept. HYPOTHESIS (not proven): the FIXED port
// 48713, which windows-repairs-028 and http-029 bind too - a host of another file took the port between this test's free-port check and
// its own start, and this host stopped at once ("Port 48713 ... already in use", exit 1). The other candidate is a slow start under load.
// Repairs (test set-up only; every assertion about the busy reply, its timing, the holders and the counters is unchanged):
//  - the three files that bind 48713 run one at a time (tests/host-port-lock-0370m65.cjs, an exclusive lock file);
//  - the host's stderr is kept and its exit watched: a host that stops before it is ready fails at once WITH its reason, and a port taken
//    by a process outside the lock is waited for again (at most HS.starts starts);
//  - the time until the ready file and the start count are reported as a test diagnostic, so a CI log tells the two hypotheses apart;
//  - Xvfb picks a free display itself (-displayfd) and the test waits until it has answered, instead of a random number and a fixed 800 ms;
//  - every wait is bounded and the test timeout is DERIVED from the bounds (review finding R-4), so the worst case ends with the test's
//    own NOT RUN or failure reason, never a generic node:test timeout.
const PL = require('./host-port-lock-0370m65.cjs');   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
const HS = Object.freeze({ lockMs: 150000, freeMs: 60000, xvfbMs: 20000, readyMs: 60000, starts: 3, restMs: 90000 });   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
// worst case: the lock, the first free-port wait, Xvfb, every start's ready wait, a free-port wait before each later start, and the rest
// (compile, the eight slots, the busy request, the shutdown wait of 15 s)
const HS_TIMEOUT_MS = HS.lockMs + HS.freeMs + HS.xvfbMs + HS.starts * HS.readyMs + (HS.starts - 1) * HS.freeMs + HS.restMs;   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
test('M6.2 desktop host (Mono): with all eight slots held, a request is refused host-busy and the refusal logs the eight holders; the counters are reported', { skip: monoSkip, timeout: HS_TIMEOUT_MS + 10000 }, async (ctx) => {   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const net = require('node:net');
  const portFree = () => new Promise((res) => { const k = net.connect(48713, '127.0.0.1'); k.on('connect', () => { k.destroy(); res(false); }); k.on('error', () => res(true)); });
  const waitFree = async () => { const end = Date.now() + HS.freeMs; let free = await portFree(); while (!free && Date.now() < end) { await new Promise((r) => setTimeout(r, 1000)); free = await portFree(); } return free; };   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  const t00 = Date.now(), lock = await PL.acquire({ waitMs: HS.lockMs });   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
  if (!lock) { ctx.skip('another test file held the desktop host port lock for ' + HS.lockMs / 1000 + ' s: NOT RUN'); return; }
  let d = null, xvfb = null, host = null; const socks = [];
  try {
  if (!(await waitFree())) { ctx.skip('port 48713 stayed in use for ' + HS.freeMs / 1000 + ' s (another desktop host is running): NOT RUN'); return; }
  d = fs.mkdtempSync(path.join(os.tmpdir(), 'em62hs-')); const exe = path.join(d, 'EightMaxWorkbench.exe');
  cp.execFileSync('mcs', ['-langversion:5', '-main:EightMax.Workbench.DesktopHost', '-target:winexe', '-r:System.Web.Extensions', '-r:System.Windows.Forms', '-r:System.Drawing', '-out:' + exe,
    ...['desktop/DesktopHost.cs', 'desktop/CaptureService.cs', 'desktop/InputBroker.cs'].map((f) => path.join(ROOT, f))], { stdio: 'pipe', timeout: 60000 });
  // Xvfb chooses a free display and writes its number to stdout once it accepts clients
  xvfb = cp.spawn('Xvfb', ['-displayfd', '1', '-screen', '0', '1280x800x24'], { stdio: ['ignore', 'pipe', 'ignore'] }); let xout = '', xexit = null;
  xvfb.stdout.on('data', (b) => { xout += b; }); xvfb.on('exit', (c) => { xexit = c; });
  await until(() => /^\d+\n/.test(xout) || xexit !== null, HS.xvfbMs);
  assert.ok(/^\d+\n/.test(xout), 'Xvfb answered with its display (exit ' + xexit + ')');
  const display = ':' + xout.trim();
  {
    const ready = path.join(d, 'session.json');
    let exited = null, code = null, errFile = null;
    for (let attempt = 1; ; attempt++) {
      errFile = path.join(d, 'host-stderr-' + attempt + '.txt'); const efd = fs.openSync(errFile, 'w');
      host = cp.spawn('mono', [exe, '--root', ROOT, '--ready', ready, '--headless'], { env: { ...process.env, DISPLAY: display, XDG_DATA_HOME: path.join(d, 'data') }, stdio: ['ignore', 'ignore', efd] });
      fs.closeSync(efd); code = null; exited = new Promise((res) => host.on('exit', (c) => { code = c; res(c); }));
      const t1 = Date.now(); let reached = true;
      try { await until(() => fs.existsSync(ready) || code !== null, HS.readyMs); } catch (e) { reached = false; }
      const why = fs.readFileSync(errFile, 'utf8').trim();
      ctx.diagnostic('host start ' + attempt + ': ' + (fs.existsSync(ready) ? 'ready' : code !== null ? 'exited ' + code : 'not ready') + ' after ' + (Date.now() - t1) + ' ms (lock waited ' + lock.waitedMs + ' ms)' + (why ? '; stderr: ' + why.slice(0, 300) : ''));   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
      if (fs.existsSync(ready)) break;
      if (!reached) assert.fail('the desktop host wrote no ready file within ' + HS.readyMs / 1000 + ' s and is still running (start ' + attempt + '): a slow start, not a taken port' + (why ? '; stderr: ' + why : ''));
      host = null;
      // a port taken by a process outside the lock between the check and the start: wait for it again (bounded), otherwise fail with the reason
      if (attempt < HS.starts && /already in use/.test(why) && (await waitFree())) continue;
      assert.fail('the desktop host stopped before it was ready (exit ' + code + ', start ' + attempt + '): ' + (why || 'no message'));
    }
    ctx.diagnostic('set-up took ' + (Date.now() - t00) + ' ms of the ' + HS_TIMEOUT_MS + ' ms bound');
    const s = JSON.parse(fs.readFileSync(ready, 'utf8')), H = { 'X-EightMax-Session': s.token };
    assert.equal((await fetch(s.origin + '/api/desktop/health', { headers: H })).status, 200);
    for (let i = 0; i < 8; i++) { const k = net.connect(48713, '127.0.0.1'); await new Promise((r, j) => { k.on('connect', r); k.on('error', j); }); socks.push(k); }
    await new Promise((r) => setTimeout(r, 300));
    const t0 = Date.now(), r = await fetch(s.origin + '/api/desktop/health', { headers: H }), v = await r.json();
    const busyMs = Date.now() - t0; assert.equal(r.status, 503); assert.equal(v.code, 'host-busy');
    // before the pool minimum was raised, this reply came after 2.9 s on a 4-processor machine (the busy handler waited for a thread)
    assert.ok(busyMs >= 240 && busyMs < 2000, 'answered after the 250 ms wait, not after a wait for a thread: ' + busyMs + ' ms');
    for (const k of socks) k.destroy();
    // the closed connections finish (read ends, 400 written, slot released) on their own threads; read the log once only the reader holds a slot
    let doc = null; for (let i = 0; i < 100; i++) { const q = await fetch(s.origin + '/api/desktop/requests', { headers: H }); if (q.status === 200) { doc = await q.json(); if (!doc.connections.holdersNow.includes(',')) break; } await new Promise((x) => setTimeout(x, 100)); }
    assert.ok(doc, 'the request log is readable once the slots are free');
    const busy = doc.entries.filter((l) => / GET \/api\/desktop\/health .*code=host-busy/.test(l)); assert.equal(busy.length, 1, 'one busy reply, logged');
    const held = (busy[0].match(/holders=(.*)$/) || [])[1] || ''; assert.equal(held.split(',').length, 8, 'eight holders: ' + held);
    const waited = Number((busy[0].match(/waited (\d+) ms for a pool thread/) || [])[1]); assert.ok(waited < 200, 'the busy handler got a thread at once: ' + busy[0]);
    assert.ok(held.split(',').every((h) => /^-:(queued|read):\d+$/.test(h)), 'each idle connection is a holder waiting for its request: ' + held);
    const c = doc.connections; assert.equal(c.slots, 8); assert.ok(c.busyReplies >= 1); assert.equal(c.peakInFlight, 8);
    assert.match(c.holdersNow, /^desktop\/requests:(route|write):\d+$/, 'the closed connections released their slots; the read itself holds one: ' + c.holdersNow);
    assert.ok(c.poolMinThreads >= 32 && c.poolMinIoThreads >= 32, 'thread pool minimum ' + c.poolMinThreads + ' / ' + c.poolMinIoThreads); assert.equal(c.handlersQueuedOver100Ms, 0, 'no handler waited over 100 ms for a thread');
    assert.ok(doc.entries.some((l) => / code=thread-pool .*reason=minimum \d+ worker \/ \d+ I\/O threads/.test(l)), 'the pool minimum is in the request log');
    assert.equal(typeof c.requestLogMsMax, 'number'); assert.equal(typeof c.requestLogWritesOver100Ms, 'number');
    assert.equal((await fetch(s.origin + '/api/desktop/shutdown', { method: 'POST', headers: H })).status, 200);
    assert.equal(await Promise.race([exited, new Promise((x) => setTimeout(() => x('timeout'), 15000))]), 0, 'the host exits by itself');
    host = null;
  }
  } finally { for (const k of socks) k.destroy(); if (host) try { host.kill(); } catch (e) {} if (xvfb) try { xvfb.kill(); } catch (e) {} if (d) fs.rmSync(d, { recursive: true, force: true }); lock.release(); }   // 0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)
});
