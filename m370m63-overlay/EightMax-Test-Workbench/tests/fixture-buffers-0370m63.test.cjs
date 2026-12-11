'use strict';
// 0.37.0 Milestone 6.3: the simulator fixture's memory when its table windows are replaced.
// PC run L of 10 December 2026 (launcher option L, one eight-max tournament table for 10 minutes, ZIP 6 on the target computer) failed the
// memory check of the simulator fixture (tools/test-table-035.cjs): +14.6 MB, 3.893 MB/min over the second half (limit 2 MB/min). The
// fixture's working set rose by about 3 MB with every new table window - each tournament ends, the harness closes the window and opens a new
// one - and fell only at the next full garbage collection: every new window's dealer allocated its own render and PNG buffers (about 3.2 MB at
// 800 px) and the closed window's buffers waited for that collection. Five new windows in the second half of the run and no full collection
// in it gave the slope. A reopened window's dealer now takes over the closed dealer's frame buffers (src/fixture-dealer.js adoptFrameBuffers),
// so a new window allocates nothing of that size. The memory limits are unchanged. The fixture also closes each window's oracle file once the
// window's process has closed (before, every reopened window left one file open until the fixture ended).
const test = require('node:test'), assert = require('node:assert/strict'), cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const FD = require('../src/fixture-dealer.js'), ST = require('../src/sim-tournament.js');
const ROOT = path.join(__dirname, '..'), FIXTURE = path.join(ROOT, 'tools', 'test-table-035.cjs'), STAND_IN = path.join(__dirname, 'stand-in-table-window-0370m63.cjs');
const SETUP = ST.setupFromOptions({ format: 'tournament-8max', stack: 1500, sb: 10, bb: 20, ante: 0 }).setup;

/** A dealer as the fixture makes one (one hero seat, the others played by the dealer); the clock is fixed and its bots never act during a test. */
function dealer(seed, frames) {
  return new FD.TableDealer({ table: 1, seed, setup: SETUP, convention: 'raise-to', handGapMs: 1e9, heroSeats: [0], botThinkMs: 60000, now: () => 0, keepDropped: true,
    send: (m) => { if (m.type === 'frame' && frames) frames.push(m.png); }, record: () => {} });
}
/** Every dealer a test makes is disposed when the test ends, passed or failed (a dealer left running keeps its timers and the test process). */
function maker(t) { const made = []; t.after(() => { for (const d of made) d.dispose(); }); return (seed, frames) => { const d = dealer(seed, frames); made.push(d); return d; }; }
const ready = (d, w) => d.onWindow({ type: 'ready', hwnd: '0x10', client: { x: 0, y: 0, w, h: Math.round(w / 1.6) }, dpi: 120 });
const bytesAt = (w) => { const h = Math.round(w / 1.6); return w * h * 4 + (w * 4 + 1) * h; };   // render buffer + PNG scratch (no padding: w / 1.6 is whole)

test('M6.3: a dealer that replaces a CLOSED one takes over its frame buffers, and its frames are byte for byte those of a new dealer', (t) => {
  const dealer = maker(t); const a = dealer(5, []); ready(a, 800); for (let i = 0; i < 3; i++) { a.rev++; a.push(); }
  const render = a._renderBuf.data, raw = a._pngScratch.raw; assert.equal(a._padBuf, undefined, 'no padding at 800 x 500');
  const early = dealer(7); assert.equal(early.adoptFrameBuffers(a), 0, 'an OPEN dealer gives nothing up'); assert.equal(a._renderBuf.data, render); assert.equal(early._renderBuf, undefined);
  a.onWindow({ type: 'closed' }); assert.equal(a.closed, true);
  const fb = [], b = dealer(7, fb); assert.equal(b.adoptFrameBuffers(a), bytesAt(800), 'the render buffer and the PNG scratch (3,200,500 bytes at 800 px)');
  assert.equal(a._renderBuf, null); assert.equal(a._pngScratch, null); assert.equal(a._padBuf, null); assert.equal(b.adoptFrameBuffers(a), 0, 'given up once'); assert.equal(b.adoptFrameBuffers(b), 0, 'not from itself');
  assert.equal(b.adoptFrameBuffers(null), 0);
  const fc = [], c = dealer(7, fc); ready(b, 800); ready(c, 800);
  for (let i = 0; i < 3; i++) { b.rev++; b.push(); c.rev++; c.push(); }
  assert.equal(fb.length, 4); assert.deepEqual(fb, fc, 'every frame is identical to a new dealer\'s (nothing of the closed window\'s picture is left)');
  assert.equal(b._renderBuf.data, render, 'the render buffer was reused, not reallocated'); assert.equal(b._pngScratch.raw, raw, 'the PNG scratch was reused');
});

test('M6.3: a taken-over buffer of another size is replaced, never drawn into; a buffer the dealer already has is kept', (t) => {
  const dealer = maker(t); const a = dealer(5, []); ready(a, 800); a.onWindow({ type: 'closed' });
  const render = a._renderBuf.data, fb = [], b = dealer(9, fb); assert.equal(b.adoptFrameBuffers(a), bytesAt(800));
  const fc = [], c = dealer(9, fc); ready(b, 960); ready(c, 960); b.rev++; b.push(); c.rev++; c.push();
  assert.deepEqual(fb, fc, 'the 960 px frames are those of a new dealer'); assert.notEqual(b._renderBuf.data, render, 'the 800 px buffer was replaced');
  assert.equal(b._renderBuf.width, 960); assert.equal(b._pngScratch.raw.length, (960 * 4 + 1) * 600);
  // a dealer that has drawn already keeps its own buffers (the closed one's are let go)
  const d = dealer(11, []); ready(d, 800); d.onWindow({ type: 'closed' }); const own = c._renderBuf.data; c.onWindow({ type: 'closed' });
  const e = dealer(13, []); ready(e, 960); const mine = e._renderBuf.data; assert.equal(e.adoptFrameBuffers(d), 0, 'nothing taken over'); assert.equal(e._renderBuf.data, mine); assert.equal(d._renderBuf, null, 'the closed dealer keeps nothing');
  assert.ok(own);
});

test('M6.3: eight windows one after another draw into the SAME buffers (the fixture allocates no frame buffers per new window)', (t) => {
  const dealer = maker(t); let prev = dealer(100, []); ready(prev, 800); prev.rev++; prev.push(); const render = prev._renderBuf.data, raw = prev._pngScratch.raw;
  for (let g = 1; g <= 8; g++) {
    prev.onWindow({ type: 'closed' }); const d = dealer(100 + g * 100003, []); assert.equal(d.adoptFrameBuffers(prev), bytesAt(800), 'generation ' + g);
    ready(d, 800); d.rev++; d.push(); assert.equal(d._renderBuf.data, render, 'generation ' + g + ' render buffer'); assert.equal(d._pngScratch.raw, raw, 'generation ' + g + ' PNG scratch'); prev = d;
  }
});

test('M6.3: the fixture hands a reopened window the closed window\'s buffers and closes each window\'s oracle file when the window has closed', () => {
  const fx = fs.readFileSync(FIXTURE, 'utf8');
  assert.match(fx, /const prev = generation \? tables\[i\] : null; rec\.frameBuffersReused = prev && prev\.exited !== undefined && prev\.dealer \? rec\.dealer\.adoptFrameBuffers\(prev\.dealer\) : 0;/, 'a reopened table takes over the closed window\'s buffers');
  assert.match(fx, /child\.on\('close', \(\) => \{ if \(oracle !== null\) \{ const fd = oracle; oracle = null; try \{ fs\.closeSync\(fd\); \}/, 'the oracle file is closed on the window process\'s close event');
  assert.match(fx, /else fs\.appendFileSync\(oracleFile, line\);/, 'a record made after that is appended, not lost');
  assert.match(fx, /type: 'reopened'[^\n]*frameBuffersReused: r\.frameBuffersReused/, 'the reopened reply says how much was reused');
});

// The real fixture process with stand-in windows (tests/stand-in-table-window-0370m63.cjs: no window is opened). Which files the process has
// open is read from /proc (Linux); elsewhere those two checks are left out and the rest runs.
test('M6.3: the fixture process: close and reopen a table - the new window reuses 3.2 MB of frame buffers, the closed window\'s oracle file is closed and a later record is appended', { timeout: 90000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eightmax-m63-fx-')), oracleDir = path.join(dir, 'oracle'), exe = STAND_IN;
  const child = cp.spawn(process.execPath, [FIXTURE, '--tables', '1', '--width', '800', '--layout', 'grid', '--oracle-dir', oracleDir, '--keep-alive', '--format', 'tournament-8max', '--autoplay', '--bot-think-ms', '200', '--hand-gap', '400', '--seed', '3', '--exe', exe], { stdio: ['pipe', 'pipe', 'pipe'] });
  const msgs = [], waiters = []; let buf = '', err = ''; child.stdin.on('error', () => { /* the fixture has gone */ });
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); let m; try { m = JSON.parse(l); } catch (e) { continue; } const w = waiters.find((x) => x.f(m)); if (w) { waiters.splice(waiters.indexOf(w), 1); w.r(m); } else msgs.push(m); } });
  const wait = (f, what) => { const hit = msgs.find(f); if (hit) { msgs.splice(msgs.indexOf(hit), 1); return Promise.resolve(hit); } return new Promise((r, j) => { const t = setTimeout(() => j(new Error('timeout waiting for ' + what + '; stderr: ' + err.slice(-400))), 20000); waiters.push({ f, r: (m) => { clearTimeout(t); r(m); } }); }); };
  const cmd = (c) => child.stdin.write(JSON.stringify(c) + '\n');
  const g0 = path.join(oracleDir, 'oracle-table-01.jsonl'), g1 = path.join(oracleDir, 'oracle-table-01-g1.jsonl');
  const openFiles = () => { if (process.platform !== 'linux') return null; try { return fs.readdirSync('/proc/' + child.pid + '/fd').map((f) => { try { return fs.readlinkSync('/proc/' + child.pid + '/fd/' + f); } catch (e) { return ''; } }); } catch (e) { return null; } };
  const settle = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 50)); } return f(); };
  try {
    const rd = await wait((m) => m.type === 'ready', 'ready'); assert.equal(rd.tables.length, 1); assert.deepEqual(rd.tables[0].client, { x: 8, y: 8, w: 800, h: 500 });
    // the window shows frames (the dealer has drawn into its buffers), then the harness closes it
    assert.ok(await settle(() => fs.existsSync(g0) && /"kind":"shown"/.test(fs.readFileSync(g0, 'utf8')), 10000), 'the stand-in window reported frames shown');
    if (openFiles()) assert.ok(openFiles().includes(g0), 'the open window\'s oracle file is open');
    cmd({ id: 1, cmd: 'close', table: 1 }); await wait((m) => m.type === 'exited' && m.table === 1, 'exited');
    if (openFiles()) assert.ok(await settle(() => !openFiles().includes(g0), 5000), 'the closed window\'s oracle file is closed once the window\'s process has closed');
    cmd({ id: 2, cmd: 'drop-next-action', table: 1, count: 1 }); await wait((m) => m.id === 2, 'drop-next-action reply');
    const last = fs.readFileSync(g0, 'utf8').trim().split('\n').pop(); assert.match(last, /"kind":"test-control","control":"drop-next-action"/, 'a record made after the window closed is appended to its oracle file');
    cmd({ id: 3, cmd: 'reopen', table: 1 }); const ro = await wait((m) => m.id === 3 && m.type === 'reopened', 'reopened');
    assert.equal(ro.generation, 1); assert.equal(ro.frameBuffersReused, bytesAt(800), 'the new window\'s dealer took over the closed window\'s render buffer and PNG scratch');
    assert.ok(await settle(() => fs.existsSync(g1) && /"kind":"shown"/.test(fs.readFileSync(g1, 'utf8')), 10000), 'the new window shows frames');
    if (openFiles()) { assert.ok(openFiles().includes(g1), 'the new window\'s oracle file is open'); assert.ok(!openFiles().includes(g0), 'the old one stays closed'); }
    const sm = (cmd({ id: 4, cmd: 'summary' }), await wait((m) => m.id === 4, 'summary')); assert.equal(sm.tables.length, 1); assert.equal(sm.tables[0].closed, false);
  } finally {
    cmd({ cmd: 'stop' }); child.stdin.end();
    const done = await new Promise((r) => { if (child.exitCode !== null) return r(true); const t = setTimeout(() => r(false), 10000); child.on('exit', () => { clearTimeout(t); r(true); }); });
    if (!done) child.kill();
    if (path.basename(dir).startsWith('eightmax-m63-fx-') && path.dirname(dir) === path.resolve(os.tmpdir())) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
