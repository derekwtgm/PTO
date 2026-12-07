'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.2: CAPTURE TEAR PROBE (Windows; one bundled test-table window; no input).
 *
 *   node tools/tear-probe-0370m62.cjs [--seconds 90] [--period-ms 20] [--methods print-window,screen-copy] [--width 800] --out probe.json --work DIR
 *
 * The question (seating contradiction of the local run of 6 December 2026, hands 22 -> 23): can ONE capture of a simulator window combine
 * two rendered frames? The replay (tools/boundary-replay-0370m62.cjs) showed that the refused reading is exactly the table of rendered
 * revision 141 read through the status strip of revision 140: as if the image held the upper part of one frame and the bottom rows (the
 * strip) of the previous one.
 *
 * The probe opens ONE bundled EightMaxTestTable.exe window, registers it with the desktop host exactly as the acceptance tools do and sends
 * it synthetic frames at a fixed rate (the same "frame" message the simulator sends). Every frame encodes its revision
 *   - in BANDS horizontal bands down the left of the client area (one colour per revision: red = revision mod 256, green = revision / 256),
 *   - under three of the window's child controls (fold, all-in and raise: they paint the frame pixels under them themselves), and
 *   - in the real status strip (bottom left; the same encoder the simulator uses).
 * Meanwhile it captures the window through the host's capture API as fast as the host answers and checks every capture: the bands, the
 * child-control points and the strip must all name the same revision. A capture where they do not combined frames; the probe records how
 * often, per capture method, which parts disagreed (rows of the window's own surface, a child control, the strip) and where.
 *
 * Nothing is clicked or typed (the input driver is never asked to act). Only the processes this run started are stopped: the window it
 * opened (asked to close, then ended if it does not) and the desktop host (authenticated shutdown).
 */
const path = require('path'), fs = require('fs'), cp = require('child_process');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : d; };
const M2 = require(path.join(__dirname, 'lifecycle-acceptance-0362m2.cjs'));
const ROOT = M2.ROOT, SC = require(path.join(ROOT, 'src', 'simulator-controls.js')), IC = require(path.join(ROOT, 'src', 'image-codec.js')), STRIP = require(path.join(ROOT, 'src', 'status-strip.js'));
const SECONDS = Math.max(5, Number(arg('seconds', 90))), PERIOD = Math.max(5, Number(arg('period-ms', 20))), WIDTH = Number(arg('width', 800)), OUT = arg('out', path.join(M2.WORK, 'tear-probe.json'));
const METHODS = String(arg('methods', 'print-window')).split(',').map((s) => s.trim()).filter(Boolean), BANDS = 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), mono = () => performance.now();

/** A synthetic frame for revision `rev`: bands (left), the child-control areas, the status strip. Pure; also used by the unit test. */
function makeFrame(w, h, rev) {
  const img = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }, R = rev & 255, G = (rev >> 8) & 255;
  for (let y = 0; y < h; y++) { const band = Math.min(BANDS - 1, Math.floor(y * BANDS / h)); for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; img.data[k] = R; img.data[k + 1] = G; img.data[k + 2] = 40 + band * 20; img.data[k + 3] = 255; } }
  STRIP.draw(img, { table: 1, viewSeat: rev % 8, playing: rev % 2 === 0, revision: rev });
  return img;
}
// sample points (fractions of the client area): one per band at the left (x 0.10; never under a child control or the strip) and the
// centres of three child controls (layout of desktop/testtable/EightMaxTestTable.cs: fold 0.60-0.70 x 0.93-0.98, all-in 0.60-0.70 x 0.87-0.92,
// raise 0.92-0.99 x 0.93-0.98)
const POINTS = [...Array.from({ length: BANDS }, (_, b) => ({ id: 'band' + b, kind: 'rows', x: 0.10, y: (b + 0.5) / BANDS })),
  { id: 'fold', kind: 'child', x: 0.65, y: 0.955 }, { id: 'allin', kind: 'child', x: 0.65, y: 0.895 }, { id: 'raise', kind: 'child', x: 0.955, y: 0.955 }];
/** The revisions a captured image names: every sample point and the strip. Pure; also used by the unit test. */
function classify(img) {
  const at = (p) => { const x = Math.min(img.width - 1, Math.floor(p.x * img.width)), y = Math.min(img.height - 1, Math.floor(p.y * img.height)), k = (y * img.width + x) * 4; return img.data[k] + 256 * img.data[k + 1]; };
  const pts = POINTS.map((p) => ({ id: p.id, kind: p.kind, rev: at(p) })), st = STRIP.read(img);
  const strip = st.ok ? st.revision : null, revs = new Set(pts.map((p) => p.rev)); if (strip !== null) revs.add(strip);
  const rows = pts.filter((p) => p.kind === 'rows'), firstChange = rows.findIndex((p, i) => i > 0 && p.rev !== rows[i - 1].rev);
  const parts = []; if (new Set(rows.map((p) => p.rev)).size > 1) parts.push('rows');
  for (const p of pts.filter((q) => q.kind === 'child')) if (p.rev !== rows[BANDS - 1].rev) parts.push('child:' + p.id);
  if (strip === null) parts.push('strip-unreadable'); else if (strip !== (rows[BANDS - 1].rev & 0xffff)) parts.push('strip');
  return { consistent: revs.size === 1 && strip !== null, revisions: [...revs].sort((a, b) => a - b), parts, firstChangedBand: firstChange >= 0 ? firstChange : null, topRev: rows[0].rev, bottomRev: rows[BANDS - 1].rev, strip, points: pts };
}

async function main() {
  if (process.platform !== 'win32') throw new Error('The tear probe needs Windows (real windows and the desktop host).');
  const env = await M2.windowsEnv(), BIN = path.join(ROOT, 'desktop', 'bin'), report = { format: 'eightmax-0370m62-tear-probe', version: 1, at: new Date().toISOString(), seconds: SECONDS, periodMs: PERIOD, bands: BANDS, methods: {}, facts: env.facts };
  let child = null;
  try {
    child = cp.spawn(path.join(BIN, 'EightMaxTestTable.exe'), ['--table', '1', '--x', '60', '--y', '60', '--width', String(WIDTH)], { stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdin.on('error', () => { /* window gone */ });
    const msgs = []; let buf = ''; const shown = new Map();
    child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, k); buf = buf.slice(k + 1); try { const m = JSON.parse(l); if (m.type === 'shown') shown.set(m.rev, mono()); else msgs.push(m); } catch (e) { /* not JSON */ } } });
    const t0 = mono(); while (!msgs.find((m) => m.type === 'ready') && mono() - t0 < 30000) await sleep(50);
    const ready = msgs.find((m) => m.type === 'ready'); if (!ready) throw new Error('the test-table window did not report ready');
    const w = { table: 1, hwnd: ready.hwnd, pid: ready.pid, client: ready.client }, cw = ready.client.w, ch = ready.client.h; report.window = { client: ready.client, dpi: ready.dpi };
    const send = (rev) => { const img = makeFrame(cw, ch, rev); child.stdin.write(JSON.stringify({ type: 'frame', rev, w: cw, h: ch, png: Buffer.from(IC.encodePng(img)).toString('base64'), legal: { fold: true, check: true, call: true, raise: true, allin: true } }) + '\n'); };
    let rev = 1; send(rev); const t1 = mono(); while (!shown.has(rev) && mono() - t1 < 10000) await sleep(20);
    const r = await M2.register(env, w); report.registration = { ok: !!(r && r.reg && r.reg.ok) };
    for (const method of METHODS) {
      const cap = new SC.HostWindowCapture(env.api, { hwnd: w.hwnd, pid: w.pid, title: 'EightMax Test Table 01' }, { method }), op = await cap.open();
      const res = { method, opened: !!(op && op.ok), captures: 0, failures: {}, consistent: 0, combined: 0, byParts: {}, firstChangedBand: {}, newerOnTop: 0, olderOnTop: 0, framesSent: 0, framesShown: 0, examples: [], methodsReported: {}, captureMs: [] };
      if (!res.opened) { res.error = op && (op.reason || op.code); report.methods[method] = res; continue; }
      let stop = false;
      const pusher = (async () => { while (!stop) { const due = mono() + PERIOD; rev = (rev + 1) & 0xffff || 1; send(rev); res.framesSent++; while (!stop && mono() < due) await sleep(Math.max(1, Math.min(5, due - mono()))); if (shown.has(rev)) res.framesShown++; } })();
      const end = mono() + SECONDS * 1000;
      while (mono() < end) {
        const g = await cap.grab(); res.captures++;
        if (!g.ok) { res.failures[g.code] = (res.failures[g.code] || 0) + 1; await sleep(5); continue; }
        res.methodsReported[g.method] = (res.methodsReported[g.method] || 0) + 1; if (res.captureMs.length < 20000) res.captureMs.push(+g.captureMs.toFixed(1));
        const c = classify(g.image);
        if (c.consistent) { res.consistent++; continue; }
        res.combined++; const key = c.parts.join('+') || 'other'; res.byParts[key] = (res.byParts[key] || 0) + 1;
        if (c.firstChangedBand !== null) res.firstChangedBand[c.firstChangedBand] = (res.firstChangedBand[c.firstChangedBand] || 0) + 1;
        if (c.topRev !== c.bottomRev) { if (((c.topRev - c.bottomRev) & 0xffff) < 0x8000) res.newerOnTop++; else res.olderOnTop++; }
        if (res.examples.length < 25) { const ex = { atS: +((mono() - (end - SECONDS * 1000)) / 1000).toFixed(2), frameId: g.frameId, ...c, points: c.points.map((p) => p.id + '=' + p.rev).join(' ') }; res.examples.push(ex);
          if (res.examples.length <= 3) { try { fs.writeFileSync(path.join(M2.WORK, 'tear-' + method + '-' + res.examples.length + '.png'), Buffer.from(IC.encodePng(g.image))); ex.png = 'tear-' + method + '-' + res.examples.length + '.png'; } catch (e) { /* best effort */ } } }
      }
      stop = true; await pusher; try { await cap.close(); } catch (e) { /* closed */ }
      const q = (p) => { const v = res.captureMs.slice().sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : null; };
      res.captureMsStats = { n: res.captureMs.length, p50: q(0.5), p95: q(0.95), max: res.captureMs.length ? Math.max(...res.captureMs) : null }; delete res.captureMs;
      res.combinedRate = res.captures ? +(res.combined / res.captures).toFixed(6) : null;
      report.methods[method] = res;
      console.log(method + ': ' + res.captures + ' captures, ' + res.combined + ' combined frames (' + JSON.stringify(res.byParts) + '), frames sent ' + res.framesSent + ', shown ' + res.framesShown);
    }
    try { await env.session.request('unregister-target', { hwnd: w.hwnd }); } catch (e) { /* gone */ }
  } finally {
    if (child) { try { child.stdin.write(JSON.stringify({ type: 'close' }) + '\n'); child.stdin.end(); } catch (e) { /* gone */ } const t = mono(); while (child.exitCode === null && mono() - t < 5000) await sleep(50); if (child.exitCode === null) { try { child.kill(); } catch (e) { /* gone */ } } report.windowExit = child.exitCode; }
    try { await env.stop(); } catch (e) { report.hostStopError = String(e && e.message || e); }
  }
  report.anyCombined = Object.values(report.methods).some((m) => m.combined > 0);
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  console.log('Tear probe: ' + (report.anyCombined ? 'COMBINED FRAMES CAPTURED' : 'no combined frame') + ' -> ' + OUT);
}
module.exports = { makeFrame, classify, POINTS, BANDS };
if (require.main === module) main().then(() => process.exit(0), (e) => { console.error('Tear probe failed: ' + (e && e.stack || e)); process.exit(2); });
