/* EightMax Test Workbench 0.37.0 Milestone 6.3: RAW FRAME TRANSPORT - a captured window as pixels instead of PNG -> base64 -> JSON.
 *
 * Route POST /api/capture/raw of the desktop host (desktop/CaptureService.cs GrabRaw). The request body is the /api/capture/frame body
 * ({target, region?}) plus an optional waitChange {x, y, width, height, checksum, maxWaitMs, pollMs}: the host then captures the window
 * every pollMs until the pixels of that client rectangle (the status strip) no longer have the given checksum, and returns that frame
 * whole - one request instead of strip polls followed by a second full capture (Milestone 6.2 report 5.3: a press that ended a hand
 * could not be confirmed before the next hand appeared, because the full capture came one round trip after the strip changed).
 *
 * Reply (application/octet-stream), little-endian:
 *   0  'EMR1'             4  header bytes (32)   8  meta bytes (UTF-8 JSON)   12 width   16 height   20 pixel bytes   24 format (1)   28 0
 *   32 meta JSON - the same fields /api/capture/frame returns, without "png"; ok:false replies carry no pixels
 *   32 + meta: pixels, width x height x 4 bytes, RGBA, top-down, alpha 255 (what decodePng returns for the PNG of the same capture)
 * A refusal of the request itself (400, 403, 404, 503) is the host's usual JSON error.
 *
 * rawFetch(url, init) is fetch-shaped so the harness can wrap it exactly as it wraps fetch (request counting, injected outages, the host
 * request trace): it resolves to {ok, status, frame: {meta, image}} where image is taken from the frame pool (frame-pool.js; the
 * caller owns one reference), or, for a refusal, to {ok:false, status, text(), json(), clone()}. A connection that fails rejects with
 * TypeError('fetch failed') and a cause, as Node's fetch does. The socket reads into one reusable 64 KB buffer (net onread), so reading
 * a frame allocates nothing per chunk. One connection per request, as the host closes every connection after its reply.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./frame-pool.js'));
  else root.WorkbenchRawCapture = factory(root.WorkbenchFramePool);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (FP) {
  'use strict';
  let net = null; try { net = typeof require === 'function' ? require('net') : null; } catch (e) { net = null; }
  const MAGIC = 'EMR1', HEADER = 32, FORMAT_RGBA = 1, MAX_META = 1 << 20, MAX_HEAD = 16384;
  const FNV_OFFSET = 2166136261, FNV_PRIME = 16777619;
  /**
   * FNV-1a (32 bit) over the R, G and B bytes of every pixel of rect {x, y, width, height} of an RGBA image, row by row - alpha is not
   * hashed, so a frame decoded from PNG and one read raw give the same value. The host computes the same over its BGRA capture.
   */
  function regionChecksum(img, rect) {
    if (!img || !img.data || !rect) throw new Error('image and rectangle required');
    const { x, y, width: w, height: h } = rect; if (!(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= img.width && y + h <= img.height)) throw new Error('rectangle outside the image');
    const d = img.data, W = img.width; let hsh = FNV_OFFSET;
    for (let r = y; r < y + h; r++) { let k = (r * W + x) * 4; for (let c = 0; c < w; c++, k += 4) { hsh = Math.imul(hsh ^ d[k], FNV_PRIME) >>> 0; hsh = Math.imul(hsh ^ d[k + 1], FNV_PRIME) >>> 0; hsh = Math.imul(hsh ^ d[k + 2], FNV_PRIME) >>> 0; } }
    return hsh >>> 0;
  }
  /** The reply body for a frame (tests and the simulated host): meta object, optional RGBA image. */
  function encodeRawFrame(meta, image) {
    const m = Buffer.from(JSON.stringify(meta), 'utf8'), px = image ? image.data.length : 0, out = Buffer.alloc(HEADER + m.length + px);
    out.write(MAGIC, 0, 'latin1'); out.writeUInt32LE(HEADER, 4); out.writeUInt32LE(m.length, 8); out.writeUInt32LE(image ? image.width : 0, 12); out.writeUInt32LE(image ? image.height : 0, 16); out.writeUInt32LE(px, 20); out.writeUInt32LE(FORMAT_RGBA, 24); out.writeUInt32LE(0, 28);
    m.copy(out, HEADER); if (image) Buffer.from(image.data.buffer, image.data.byteOffset, px).copy(out, HEADER + m.length);
    return out;
  }
  /** Parses a whole reply body held in memory (a Buffer or any Uint8Array): {meta, image} with the image taken from `pool`. */
  function decodeRawFrame(buf, pool = FP.shared) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), h = parseHeader(u8.subarray(0, HEADER)); if (u8.length !== HEADER + h.metaBytes + h.pixelBytes) throw new Error('raw frame length ' + u8.length + ' does not match its header');
    const meta = JSON.parse(utf8(u8.subarray(HEADER, HEADER + h.metaBytes))); let image = null;
    if (h.pixelBytes) { image = pool.acquire(h.width, h.height); image.data.set(u8.subarray(HEADER + h.metaBytes)); }
    return { meta, image };
  }
  const utf8 = (u8) => (typeof TextDecoder === 'function' ? new TextDecoder('utf-8').decode(u8) : Buffer.from(u8.buffer, u8.byteOffset, u8.length).toString('utf8'));
  function parseHeader(b) {
    const u8 = b instanceof Uint8Array ? b : new Uint8Array(b); if (u8.length < HEADER || String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== MAGIC) throw new Error('not a raw frame (magic)');
    const dv = new DataView(u8.buffer, u8.byteOffset, HEADER), u32 = (k) => dv.getUint32(k, true);
    const hs = u32(4), metaBytes = u32(8), width = u32(12), height = u32(16), pixelBytes = u32(20), format = u32(24);
    if (hs !== HEADER) throw new Error('raw frame header size ' + hs); if (format !== FORMAT_RGBA) throw new Error('raw frame pixel format ' + format);
    if (metaBytes > MAX_META) throw new Error('raw frame metadata too large');
    if (pixelBytes !== 0 && pixelBytes !== width * height * 4) throw new Error('raw frame pixel bytes ' + pixelBytes + ' for ' + width + 'x' + height);
    return { metaBytes, width, height, pixelBytes };
  }
  /** A response the HostApi reads: frame for a raw reply, text() for a refusal. A raw reply deliberately has no text(). */
  class RawResponse {
    constructor(status, headers, frame, text) {
      this.status = status; this.ok = status >= 200 && status < 300 && !!frame; this.headers = headers; this.frame = frame || null;
      if (text !== null && text !== undefined) { const t = String(text); this.text = async () => t; this.json = async () => JSON.parse(t); this.clone = () => new RawResponse(status, headers, null, t); }
    }
  }
  const READ_BUFFERS = []; const takeReadBuffer = () => READ_BUFFERS.pop() || Buffer.allocUnsafeSlow(65536); const giveReadBuffer = (b) => { if (READ_BUFFERS.length < 16) READ_BUFFERS.push(b); };
  function fetchFailed(cause) { const e = new TypeError('fetch failed'); e.cause = cause instanceof Error ? cause : new Error(String(cause)); return e; }
  function abortError() { const e = new Error('This operation was aborted'); e.name = 'AbortError'; e.code = 20; return e; }
  /**
   * fetch-shaped raw request (Node only). init: {method, headers, body (string), signal}; o: {pool, timeoutMs}. The connection's own
   * timeout is a safety net (default 60 s); the HostApi aborts through the signal as it does for fetch.
   */
  function rawFetch(url, init = {}, o = {}) {
    if (!net) return Promise.reject(fetchFailed(new Error('raw transport needs Node')));
    const pool = o.pool || FP.shared, u = new URL(url), body = Buffer.from(init.body === undefined || init.body === null ? '' : String(init.body), 'utf8');
    const hdrs = { ...(init.headers || {}) }; delete hdrs['Content-Length']; delete hdrs['content-length']; delete hdrs.Connection; delete hdrs.Host;
    let head = (init.method || (body.length ? 'POST' : 'GET')) + ' ' + u.pathname + ' HTTP/1.1\r\nHost: ' + u.host + '\r\n';
    for (const [k, v] of Object.entries(hdrs)) { if (/[\r\n]/.test(k + v)) return Promise.reject(new TypeError('invalid header')); head += k + ': ' + v + '\r\n'; }
    head += 'Content-Length: ' + body.length + '\r\nConnection: close\r\n\r\n';
    return new Promise((resolve, reject) => {
      const rb = takeReadBuffer(); let settled = false, sock = null, state = 'head', headBuf = Buffer.alloc(0), status = 0, headers = {}, clen = -1, got = 0;
      let textChunks = null, hdr = null, hdrGot = 0, frameHead = null, meta = null, metaGot = 0, image = null, pxGot = 0;
      const finish = (err, res) => {
        if (settled) return; settled = true; if (o.signalCleanup) o.signalCleanup();
        try { if (sock) sock.destroy(); } catch (e) { /* closed */ }
        giveReadBuffer(rb); if (init.signal && onAbort) init.signal.removeEventListener('abort', onAbort);
        if (err) { if (image) { FP.unref(image); image = null; } reject(err); } else resolve(res);
      };
      const onAbort = () => finish(abortError());
      if (init.signal) { if (init.signal.aborted) { finish(abortError()); return; } init.signal.addEventListener('abort', onAbort); }
      const consume = (chunk) => {   // chunk: a view of the read buffer, valid only during this call
        let i = 0;
        if (state === 'head') {
          headBuf = Buffer.concat([headBuf, chunk]); const end = headBuf.indexOf('\r\n\r\n');
          if (end < 0) { if (headBuf.length > MAX_HEAD) throw new Error('reply headers too large'); return; }
          const lines = headBuf.toString('latin1', 0, end).split('\r\n'), m = /^HTTP\/1\.[01] (\d{3})/.exec(lines[0]); if (!m) throw new Error('bad status line');
          status = Number(m[1]); for (const l of lines.slice(1)) { const c = l.indexOf(':'); if (c > 0) headers[l.slice(0, c).trim().toLowerCase()] = l.slice(c + 1).trim(); }
          clen = headers['content-length'] !== undefined ? Number(headers['content-length']) : -1; if (!(clen >= 0)) throw new Error('reply without Content-Length');
          const rest = headBuf.subarray(end + 4); headBuf = null;
          state = status === 200 && /^application\/octet-stream/i.test(headers['content-type'] || '') ? 'frame' : 'text'; if (state === 'text') textChunks = [];
          if (clen === 0) return;
          chunk = rest; i = 0;
        }
        while (i < chunk.length && got < clen) {
          const take = Math.min(chunk.length - i, clen - got);
          if (state === 'text') { if (got < MAX_META) textChunks.push(Buffer.from(chunk.subarray(i, i + Math.min(take, MAX_META - got)))); got += take; i += take; continue; }
          if (hdrGot < HEADER) { if (!hdr) hdr = Buffer.alloc(HEADER); const n = Math.min(take, HEADER - hdrGot); chunk.copy(hdr, hdrGot, i, i + n); hdrGot += n; got += n; i += n;
            if (hdrGot === HEADER) { frameHead = parseHeader(hdr); if (HEADER + frameHead.metaBytes + frameHead.pixelBytes !== clen) throw new Error('raw frame length does not match Content-Length'); meta = Buffer.allocUnsafe(frameHead.metaBytes); if (frameHead.pixelBytes) image = pool.acquire(frameHead.width, frameHead.height); }
            continue; }
          if (metaGot < frameHead.metaBytes) { const n = Math.min(take, frameHead.metaBytes - metaGot); chunk.copy(meta, metaGot, i, i + n); metaGot += n; got += n; i += n; continue; }
          const n = Math.min(take, frameHead.pixelBytes - pxGot); image.data.set(chunk.subarray(i, i + n), pxGot); pxGot += n; got += n; i += n;
        }
      };
      const complete = () => {
        if (state === 'text') return finish(null, new RawResponse(status, headers, null, Buffer.concat(textChunks).toString('utf8')));
        if (!frameHead) throw new Error('raw frame header missing');
        let m; try { m = JSON.parse(meta.toString('utf8')); } catch (e) { throw new Error('raw frame metadata is not JSON'); }
        const img = image; image = null; finish(null, new RawResponse(status, headers, { meta: m, image: img }, null));
      };
      try {
        sock = net.connect({ host: u.hostname, port: Number(u.port || 80), noDelay: true, onread: { buffer: rb, callback: (n, buf) => {
          if (settled) return false;
          try { consume(buf.subarray(0, n)); if (clen >= 0 && got >= clen && state !== 'head') complete(); } catch (e) { finish(fetchFailed(e)); return false; }
          return true;
        } } });
      } catch (e) { finish(fetchFailed(e)); return; }
      sock.setTimeout(o.timeoutMs || 60000, () => finish(fetchFailed(new Error('raw frame request timed out'))));
      sock.on('error', (e) => finish(fetchFailed(e)));
      sock.on('close', () => { if (!settled) { if (state !== 'head' && clen === 0) { try { complete(); } catch (e) { finish(fetchFailed(e)); } return; } finish(fetchFailed(new Error('connection closed after ' + got + ' of ' + (clen < 0 ? '?' : clen) + ' reply bytes'))); } });
      sock.on('connect', () => { sock.write(head); if (body.length) sock.write(body); });
    });
  }
  /**
   * fetch-shaped raw requests over an ordinary fetch (a browser page, or a test's fake host): the reply is read whole (arrayBuffer) and
   * its pixels are copied into a pooled frame; a refusal keeps its text. Same results as rawFetch.
   */
  function viaFetch(f) {
    return async (url, init) => {
      const r = await f(url, init), ct = (r.headers && typeof r.headers.get === 'function' ? r.headers.get('content-type') : '') || '';
      if (!(r.status === 200 && /^application\/octet-stream/i.test(ct))) return new RawResponse(r.status, {}, null, await r.text());
      let fr; try { fr = decodeRawFrame(new Uint8Array(await r.arrayBuffer())); } catch (e) { throw fetchFailed(e); }
      return new RawResponse(200, { 'content-type': ct }, fr, null);
    };
  }
  return { rawFetch, viaFetch, regionChecksum, encodeRawFrame, decodeRawFrame, parseHeader, RawResponse, available: !!net, HEADER, MAGIC };
});
