'use strict';
// 0.37.0 Milestone 6.3, priority 3: INTERRUPTED CAPTURES on the raw frame route (src/raw-capture.js rawFetch, over a real socket).
// A raw reply is the HTTP head, a 32-byte frame header, the metadata JSON and width x height x 4 pixel bytes, read straight into a frame
// taken from the frame pool. A capture can be cut anywhere: the host stopped (host outage), the connection reset, the client gave up
// (abort, timeout). Whatever the cut, the request must fail as "fetch failed" with the cause (the same shape as Node's fetch, so the
// harness's outage and trace handling is unchanged), the half-filled frame must go back to the pool (nothing is leaked by a cut), and a
// reply whose parts disagree (Content-Length, header sizes, magic, pixel format, metadata) is refused instead of being read as a frame.
// A frame that arrives in any chunking gives the same pixels as the PNG of the same capture.
const test = require('node:test'), assert = require('node:assert/strict'), net = require('node:net');
const RAW = require('../src/raw-capture.js'), FP = require('../src/frame-pool.js'), IC = require('../src/image-codec.js');

function image(w, h, seed) { const d = new Uint8ClampedArray(w * h * 4); let s = seed >>> 0; for (let k = 0; k < d.length; k += 4) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[k] = s >>> 24; d[k + 1] = (s >>> 16) & 255; d[k + 2] = (s >>> 8) & 255; d[k + 3] = 255; } return { width: w, height: h, data: d }; }
const head200 = (n) => Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: ' + n + '\r\nConnection: close\r\n\r\n', 'latin1');
const reply200 = (body) => Buffer.concat([head200(body.length), body]);
/**
 * A one-shot server: reads the request (head and Content-Length body), then writes `bytes` in pieces of `chunk` bytes. plan.cutAt: the
 * connection is destroyed after that many bytes (a reset); plan.stallAt: writing stops after that many bytes and the socket stays open.
 */
async function serve(bytes, plan = {}) {
  const seen = { requests: [] };
  const server = net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on('error', () => {});
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]); const e = buf.indexOf('\r\n\r\n'); if (e < 0) return;
      const len = Number((/content-length: *(\d+)/i.exec(buf.toString('latin1', 0, e)) || [])[1] || 0); if (buf.length < e + 4 + len) return;
      seen.requests.push({ head: buf.toString('latin1', 0, e), body: buf.toString('utf8', e + 4, e + 4 + len) }); sock.removeAllListeners('data');
      const end = plan.cutAt !== undefined ? plan.cutAt : plan.stallAt !== undefined ? plan.stallAt : bytes.length, step = plan.chunk || 65536;
      let at = 0;
      const pump = () => {
        while (at < end) { const n = Math.min(step, end - at); const ok = sock.write(bytes.subarray(at, at + n)); at += n; if (!ok) { sock.once('drain', pump); return; } if (plan.chunk && plan.chunk < 64) { setImmediate(pump); return; } }
        if (plan.cutAt !== undefined) sock.destroy(); else if (plan.stallAt === undefined) sock.end();
      };
      pump();
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  seen.url = 'http://127.0.0.1:' + server.address().port + '/api/capture/raw';
  seen.close = () => new Promise((r) => server.close(() => r()));
  return seen;
}
const post = (body = { target: { kind: 'window', hwnd: '0x1' } }) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-EightMax-Session': 'x'.repeat(64) }, body: JSON.stringify(body) });
const isFetchFailed = (re) => (e) => { assert.ok(e instanceof TypeError, 'a TypeError like fetch: ' + e); assert.equal(e.message, 'fetch failed'); assert.ok(e.cause instanceof Error, 'with a cause'); if (re) assert.match(e.cause.message, re); return true; };

test('M6.3 raw transport: a frame read whole or in any chunking (1, 7, 4093 bytes, 128 KB) gives the PNG pixels of the same capture; its memory goes back to the pool and is reused', async () => {
  const pool = new FP.FramePool({ name: 'test' });
  for (const [w, h, chunk] of [[48, 30, 1], [64, 40, 7], [800, 500, 4093], [800, 500, 131072], [1000, 625, undefined]]) {
    const img = image(w, h, w * 31 + h), meta = { ok: true, transport: 'raw', width: w, height: h, frameId: w, method: 'print-window', target: { kind: 'window', hwnd: '0x1' } };
    const srv = await serve(reply200(RAW.encodeRawFrame(meta, img)), { chunk });
    try {
      const before = pool.stats().outstanding, r = await RAW.rawFetch(srv.url, post(), { pool });
      assert.equal(r.ok, true); assert.equal(r.status, 200); assert.deepEqual(r.frame.meta, meta);
      const png = IC.decodePng(IC.encodePng(img));
      assert.equal(r.frame.image.width, w); assert.equal(r.frame.image.height, h); assert.ok(Buffer.from(r.frame.image.data.buffer, r.frame.image.data.byteOffset, r.frame.image.data.length).equals(Buffer.from(png.data.buffer, png.data.byteOffset, png.data.length)), 'raw pixels = PNG pixels, ' + w + 'x' + h + ' in pieces of ' + chunk);
      assert.equal(pool.stats().outstanding, before + 1, 'the caller holds the one reference');
      assert.equal(FP.unref(r.frame.image), true); assert.equal(pool.stats().outstanding, before);
      assert.equal(srv.requests.length, 1); assert.match(srv.requests[0].head, /^POST \/api\/capture\/raw HTTP\/1\.1/); assert.match(srv.requests[0].head, /Connection: close/);
    } finally { await srv.close(); }
  }
  const st = pool.stats(); assert.equal(st.outstanding, 0); assert.ok(st.reused >= 1, 'the second 800 x 500 frame reused the first one\'s memory: ' + JSON.stringify(st));
});

test('M6.3 raw transport: a connection cut inside the HTTP head, the frame header, the metadata or the pixels fails as "fetch failed" with the byte count; nothing is leaked', async () => {
  const pool = new FP.FramePool({ name: 'test' }), img = image(320, 200, 9), meta = { ok: true, transport: 'raw', width: 320, height: 200, frameId: 1 };
  const body = RAW.encodeRawFrame(meta, img), bytes = reply200(body), h = head200(body.length).length, metaLen = Buffer.byteLength(JSON.stringify(meta));
  const cuts = { 'no reply at all': 0, 'inside the HTTP head': 9, 'after the HTTP head': h, 'inside the frame header': h + 10, 'inside the metadata': h + 32 + Math.floor(metaLen / 2), 'inside the pixels': h + 32 + metaLen + 1000, 'one byte short': bytes.length - 1 };
  for (const [where, cutAt] of Object.entries(cuts)) {
    const srv = await serve(bytes, { cutAt });
    try { await assert.rejects(RAW.rawFetch(srv.url, post(), { pool }), isFetchFailed(/connection closed after \d+ of (\d+|\?) reply bytes|ECONNRESET|socket hang up/), where); }
    finally { await srv.close(); }
    const st = pool.stats(); assert.equal(st.outstanding, 0, 'no frame left outstanding after a cut ' + where + ': ' + JSON.stringify(st));
  }
  const st = pool.stats(); assert.equal(st.acquired, st.released, 'every frame taken for a cut reply was given back'); assert.equal(st.extraUnref, 0);
});

test('M6.3 raw transport: a reply whose parts disagree is refused, not read as a frame (Content-Length, magic, pixel bytes, pixel format, metadata, no length)', async () => {
  const pool = new FP.FramePool({ name: 'test' }), img = image(64, 40, 3), good = RAW.encodeRawFrame({ ok: true, width: 64, height: 40 }, img);
  const mutate = (f) => { const b = Buffer.from(good); f(b); return b; };
  const cases = {
    'Content-Length larger than the frame': [Buffer.concat([head200(good.length + 10), good, Buffer.alloc(10)]), /does not match Content-Length/],
    'Content-Length smaller than the frame': [Buffer.concat([head200(good.length - 10), good.subarray(0, good.length - 10)]), /does not match Content-Length/],
    'wrong magic': [reply200(mutate((b) => b.write('XXXX', 0, 'latin1'))), /magic/],
    'pixel bytes that are not width x height x 4': [reply200(mutate((b) => b.writeUInt32LE(64 * 40 * 4 - 4, 20))), /pixel bytes/],
    'unknown pixel format': [reply200(mutate((b) => b.writeUInt32LE(7, 24))), /pixel format/],
    'header size other than 32': [reply200(mutate((b) => b.writeUInt32LE(40, 4))), /header size/],
    'metadata that is not JSON': [reply200(mutate((b) => b.write('!', 32, 'latin1'))), /not JSON/],
    'a reply without Content-Length': [Buffer.concat([Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nConnection: close\r\n\r\n', 'latin1'), good]), /without Content-Length/],
    'not an HTTP reply': [Buffer.from('EMR1 hello\r\n\r\n', 'latin1'), /bad status line/] };
  for (const [what, [bytes, re]] of Object.entries(cases)) {
    const srv = await serve(bytes);
    try { await assert.rejects(RAW.rawFetch(srv.url, post(), { pool }), isFetchFailed(re), what); } finally { await srv.close(); }
    assert.equal(pool.stats().outstanding, 0, 'nothing outstanding after: ' + what);
  }
});

test('M6.3 raw transport: a refusal is the host\'s JSON error (503 host-busy, 400 capture-request-invalid): readable, no frame, nothing taken from the pool', async () => {
  const pool = new FP.FramePool({ name: 'test' });
  for (const [status, code] of [[503, 'host-busy'], [400, 'capture-request-invalid'], [404, 'unknown-route']]) {
    const json = JSON.stringify({ ok: false, code, error: 'refused for the test' }), srv = await serve(Buffer.from('HTTP/1.1 ' + status + ' X\r\nContent-Type: application/json\r\nContent-Length: ' + Buffer.byteLength(json) + '\r\nConnection: close\r\n\r\n' + json, 'latin1'));
    try {
      const r = await RAW.rawFetch(srv.url, post(), { pool }); assert.equal(r.ok, false); assert.equal(r.status, status); assert.equal(r.frame, null);
      assert.equal((await r.json()).code, code); assert.equal(await r.clone().text(), json);
    } finally { await srv.close(); }
  }
  // a capture the host could not make is a 200 raw reply with ok:false metadata and no pixels
  const srv = await serve(reply200(RAW.encodeRawFrame({ ok: false, code: 'target-occluded', reason: 'covered' }, null)));
  try { const r = await RAW.rawFetch(srv.url, post(), { pool }); assert.equal(r.ok, true); assert.equal(r.frame.image, null); assert.equal(r.frame.meta.code, 'target-occluded'); } finally { await srv.close(); }
  assert.deepEqual([pool.stats().acquired, pool.stats().outstanding], [0, 0]);
});

test('M6.3 raw transport: abort and timeout while the pixels arrive end the request (AbortError / timed out); the half-filled frame goes back to the pool', async () => {
  const pool = new FP.FramePool({ name: 'test' }), img = image(800, 500, 5), bytes = reply200(RAW.encodeRawFrame({ ok: true, width: 800, height: 500 }, img));
  let srv = await serve(bytes, { stallAt: Math.floor(bytes.length / 2) });
  try {
    const ac = new AbortController(), p = RAW.rawFetch(srv.url, { ...post(), signal: ac.signal }, { pool });
    const until = Date.now() + 5000; while (pool.stats().outstanding === 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 5));
    assert.equal(pool.stats().outstanding, 1, 'the frame is being filled'); ac.abort();
    await assert.rejects(p, (e) => e.name === 'AbortError');
    assert.equal(pool.stats().outstanding, 0, 'an aborted frame is returned');
    const ac2 = new AbortController(); ac2.abort(); await assert.rejects(RAW.rawFetch(srv.url, { ...post(), signal: ac2.signal }, { pool }), (e) => e.name === 'AbortError', 'an already aborted signal sends nothing');
  } finally { await srv.close(); }
  srv = await serve(bytes, { stallAt: Math.floor(bytes.length / 3) });
  try { await assert.rejects(RAW.rawFetch(srv.url, post(), { pool, timeoutMs: 300 }), isFetchFailed(/timed out/)); } finally { await srv.close(); }
  assert.equal(pool.stats().outstanding, 0, 'a timed-out frame is returned');
  // nothing listening: the connection itself fails, the same "fetch failed" the harness counts as a host outage
  const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const port = s.address().port; await new Promise((r) => s.close(r));
  await assert.rejects(RAW.rawFetch('http://127.0.0.1:' + port + '/api/capture/raw', post(), { pool }), isFetchFailed(/ECONNREFUSED/));
});

test('M6.3 raw transport: a released frame reads as nothing (its memory moved back to the pool), so a reference kept without ref() can never show the next capture\'s pixels', async () => {
  if (!FP.CAN_DETACH) return;   // a runtime without ArrayBuffer.prototype.transfer never reuses a buffer (the pool then only counts)
  const pool = new FP.FramePool({ name: 'test' }), a = image(200, 125, 1), b = image(200, 125, 2);
  let srv = await serve(reply200(RAW.encodeRawFrame({ ok: true }, a))); let first;
  try { first = (await RAW.rawFetch(srv.url, post(), { pool })).frame.image; } finally { await srv.close(); }
  const kept = first, view = first.data.subarray(0, 16);   // a reference and a view kept WITHOUT ref()
  FP.unref(first); assert.equal(kept.data.length, 0, 'the kept reference reads nothing'); assert.equal(view.length, 0, 'and so does a view made from it'); assert.equal(FP.live(kept), false);
  srv = await serve(reply200(RAW.encodeRawFrame({ ok: true }, b))); let second;
  try { second = (await RAW.rawFetch(srv.url, post(), { pool })).frame.image; } finally { await srv.close(); }
  assert.equal(pool.stats().reused, 1, 'the second capture reused the first one\'s memory'); assert.equal(kept.data.length, 0, 'the old reference still reads nothing');
  assert.equal(second.data[0], b.data[0]); assert.equal(FP.refsOf(second), 1); FP.ref(second); FP.unref(second); assert.equal(FP.live(second), true, 'a second reference keeps it'); FP.unref(second);
  assert.equal(FP.unref(second), false, 'one unref too many is counted, not applied'); assert.equal(pool.stats().extraUnref, 1);
});
