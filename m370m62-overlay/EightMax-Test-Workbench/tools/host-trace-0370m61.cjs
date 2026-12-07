'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.1: desktop-host request trace (measurement and evidence only).
 *
 * Windows CI run 47435354153 (heavy workloads) and the five-table six-max tournament failed with intermittent "fetch failed" and host
 * refusals while the Workbench kept at most 6 + 1 priority + the emergency stop requests open against a host that accepts 8. Nothing
 * recorded how many requests were open when a request failed, what the host answered, or what the host's own log held at that moment.
 *
 * HostTrace wraps the fetch the harness gives to HostApi. Per request it records the start, the duration, the number of requests this
 * client had open at the start and at the end, the HTTP status and the host's error code (host-busy, ...), and for a thrown error its name
 * and the network cause (ECONNRESET, ECONNREFUSED, UND_ERR_SOCKET, ...). It keeps the time this client spent at each occupancy (0..N open)
 * and, at every real failure, a snapshot: the requests then open (with their age), the last completed requests, and - read once the
 * failure is recorded, at most every few seconds - the host's own request log and connection counters (GET /api/desktop/requests).
 * Injected failures (the host-outage fault) are counted apart and take no snapshot.
 *
 * It changes nothing that is sent and nothing that is answered: a refused or failed request still fails exactly as before, and the
 * Workbench's own rules apply to it (a rejected or uncertain press is never repeated automatically).
 */
const { performance } = require('node:perf_hooks');

const pathOf = (url) => String(url).replace(/^https?:\/\/[^/]+/, '');
function causeOf(e) {
  const c = e && e.cause; if (!c) return null;
  return { name: c.name || null, code: c.code || null, errno: c.errno === undefined ? null : c.errno, syscall: c.syscall || null, message: c.message ? String(c.message).slice(0, 200) : null };
}
function pct(sorted, p) { if (!sorted.length) return null; return sorted[Math.min(sorted.length - 1, Math.floor(p / 100 * sorted.length))]; }
function stats(list) { const s = list.slice().sort((a, b) => a - b); return { n: s.length, p50: pct(s, 50), p95: pct(s, 95), p99: pct(s, 99), max: s.length ? s[s.length - 1] : null }; }

class HostTrace {
  constructor(o = {}) {
    this.opt = { ring: 400, context: 40, maxSnapshots: 40, hostLogEveryMs: 5000, maxHostLogs: 20, hostLogLines: 80, hostLogRetryMs: 1500, ...o };
    this.now = o.now || (() => performance.now()); this.wall = o.wall || (() => Date.now());
    this.seq = 0; this.open = new Map(); this.bodyOpen = new Map(); this.peakWithBodies = 0; this.ring = []; this.snapshots = []; this.hostLogs = []; this.lastHostLogAt = -Infinity; this.hostLogsPending = 0;
    this.occMs = []; this.occAt = this.now(); this.peak = 0; this.byKind = {}; this.outcomes = {}; this.causes = {}; this.injected = 0; this.slowest = [];
  }
  _occ() { const t = this.now(), n = this.open.size; this.occMs[n] = (this.occMs[n] || 0) + (t - this.occAt); this.occAt = t; }
  /** classify: 'capture' | 'input' | 'driver' | 'other' (same split as the harness's request counting) */
  begin(url, body, kind) {
    this._occ(); const e = { id: ++this.seq, path: pathOf(url), cmd: body && body.cmd || null, kind: kind || 'other', table: body && body.table || null, hwnd: (body && body.target && body.target.hwnd) || (body && body.hwnd) || null,
      startWall: this.wall(), start: this.now(), openAtStart: this.open.size + 1, bodyPendingAtStart: this._bodies() };
    this.open.set(e.id, e); if (this.open.size > this.peak) this.peak = this.open.size; if (this.open.size + this.bodyOpen.size > this.peakWithBodies) this.peakWithBodies = this.open.size + this.bodyOpen.size; return e;
  }
  end(e, { status = null, code = null, error = null, injected = false } = {}) {
    this._occ(); this.open.delete(e.id); e.ms = Math.round((this.now() - e.start) * 10) / 10; e.openAtEnd = this.open.size; e.status = status; e.code = code;
    if (error) { e.error = { name: error.name || 'Error', message: String(error.message || error).slice(0, 200), cause: causeOf(error) }; }
    e.outcome = injected ? 'injected-failure' : error ? (error.name === 'AbortError' ? 'aborted' : 'fetch-failed') : status >= 200 && status < 300 ? 'ok' : code === 'host-busy' ? 'host-busy' : 'http-' + status;
    this.outcomes[e.outcome] = (this.outcomes[e.outcome] || 0) + 1; if (injected) this.injected++;
    if (e.error && e.error.cause) { const k = e.error.cause.code || e.error.cause.name || 'unknown'; this.causes[k] = (this.causes[k] || 0) + 1; }
    (this.byKind[e.kind] = this.byKind[e.kind] || []).push(e.ms); if (this.byKind[e.kind].length > 20000) this.byKind[e.kind].splice(0, 5000);
    this.ring.push(e); if (this.ring.length > this.opt.ring) this.ring.shift();
    if (this.slowest.length < 10 || e.ms > this.slowest[this.slowest.length - 1].ms) { this.slowest.push(e); this.slowest.sort((a, b) => b.ms - a.ms); this.slowest.length = Math.min(10, this.slowest.length); }
    return e;
  }
  // 0.37.0 M6.2: a request counts as open (above) until its reply headers arrive, but its caller reads the body afterwards and the host keeps
  // the connection slot until the whole body is written. Replies whose body the caller has not finished reading are counted apart
  // (bodyPending), so a snapshot shows every request the host may still be serving. Entries older than 60 s are dropped (never read).
  _bodies() { const t = this.now(); for (const [id, b] of this.bodyOpen) if (t - b.headersAt > 60000) this.bodyOpen.delete(id); return this.bodyOpen.size; }
  _trackBody(e, res) {
    if (!res || typeof res.text !== 'function') return res;
    const b = { id: e.id, path: e.path, cmd: e.cmd, kind: e.kind, headersAt: this.now() }; this.bodyOpen.set(e.id, b);
    if (this.open.size + this.bodyOpen.size > this.peakWithBodies) this.peakWithBodies = this.open.size + this.bodyOpen.size;
    const done = () => { if (this.bodyOpen.delete(e.id)) e.bodyMs = Math.round((this.now() - b.headersAt) * 10) / 10; };
    for (const m of ['text', 'json', 'arrayBuffer', 'blob']) {
      if (typeof res[m] !== 'function') continue; const orig = res[m].bind(res);
      try { Object.defineProperty(res, m, { configurable: true, value: async () => { try { return await orig(); } finally { done(); } } }); } catch (x) { done(); return res; }
    }
    return res;
  }
  /** A real failure: snapshot the client's side now; the host's side is read by the caller (readHostLog) when allowed. */
  failure(e) {
    if (this.snapshots.length >= this.opt.maxSnapshots) { this.snapshotsDropped = (this.snapshotsDropped || 0) + 1; return null; }
    const t = this.now(), s = { failure: { ...e }, at: new Date(e.startWall).toISOString(), openNow: [...this.open.values()].map((o) => ({ id: o.id, path: o.path, cmd: o.cmd, kind: o.kind, ageMs: Math.round(t - o.start) })),
      bodyPendingNow: [...this.bodyOpen.values()].map((b) => ({ id: b.id, path: b.path, cmd: b.cmd, kind: b.kind, sinceHeadersMs: Math.round(t - b.headersAt) })),
      recent: this.ring.slice(-this.opt.context - 1, -1).map((r) => ({ id: r.id, path: r.path, cmd: r.cmd, kind: r.kind, startWall: r.startWall, ms: r.ms, bodyMs: r.bodyMs === undefined ? null : r.bodyMs, openAtStart: r.openAtStart, bodyPendingAtStart: r.bodyPendingAtStart, outcome: r.outcome, code: r.code })), hostLog: null };
    this.snapshots.push(s); return s;
  }
  hostLogDue() { return this.hostLogs.length < this.opt.maxHostLogs && this.now() - this.lastHostLogAt >= this.opt.hostLogEveryMs; }
  attachHostLog(s, doc, error, read = null) {
    const entry = error ? { at: new Date(this.wall()).toISOString(), error: String(error.message || error).slice(0, 200), cause: causeOf(error) }
      : read && read.status >= 400 ? { at: new Date(this.wall()).toISOString(), refused: { status: read.status, code: doc && doc.code || null }, connections: null, entries: [] }
        : { at: new Date(this.wall()).toISOString(), connections: doc && doc.connections || null, appVersion: doc && doc.appVersion || null, entries: (doc && doc.entries || []).slice(-this.opt.hostLogLines) };
    if (read && read.retry) entry.retry = true;
    this.hostLogs.push(entry); if (s) s.hostLog = { index: this.hostLogs.length - 1, connections: entry.connections || null, error: entry.error || null, refused: entry.refused || null }; return entry;
  }
  /** fetch wrapper. hostFetch: the un-wrapped fetch, used for the host-log read (that read is not traced and not counted by the harness). */
  wrap(inner, { hostFetch = null, classify = null } = {}) {
    return async (url, init) => {
      let body = null; try { body = init && init.body ? JSON.parse(init.body) : null; } catch (x) { body = null; }
      const e = this.begin(url, body, classify ? classify(pathOf(url), body || {}) : 'other');
      let res;
      try { res = await inner(url, init); }
      catch (err) {
        const injected = !!(err && err.injectedFailure); this.end(e, { error: err, injected });
        if (!injected && err && err.name !== 'AbortError') this._onFailure(e, url, init, hostFetch);
        throw err;
      }
      let code = null;
      if (res && !res.ok && typeof res.clone === 'function') { try { const v = JSON.parse(await res.clone().text()); code = v && v.code || null; } catch (x) { code = null; } }
      this.end(e, { status: res ? res.status : null, code });
      if (res && res.status >= 500) this._onFailure(e, url, init, hostFetch);
      return this._trackBody(e, res);
    };
  }
  _onFailure(e, url, init, hostFetch) {
    const s = this.failure(e); if (!s || !hostFetch || !this.hostLogDue()) return;
    this.lastHostLogAt = this.now(); this.hostLogsPending++;
    const origin = String(url).match(/^https?:\/\/[^/]+/); const headers = { ...((init && init.headers) || {}) }; delete headers['Content-Type'];
    // 0.37.0 M6.2 (CI run 47769056464): the read is made while the host is refusing requests, so it can be refused itself (503 host-busy). It
    // was then recorded as an empty log. A refused read is now recorded as refused (status, code) and made once more after hostLogRetryMs.
    const read = (retry) => Promise.resolve().then(() => hostFetch((origin ? origin[0] : '') + '/api/desktop/requests', { method: 'GET', headers, cache: 'no-store' }))
      .then(async (r) => {
        let doc = null; try { doc = JSON.parse(await r.text()); } catch (x) { doc = null; }
        this.attachHostLog(s, doc, null, { status: r.status, retry });
        if (r.status >= 400 && !retry && this.hostLogs.length < this.opt.maxHostLogs) return new Promise((res) => setTimeout(res, this.opt.hostLogRetryMs)).then(() => read(true));
        return null;
      })
      .catch((err) => { this.attachHostLog(s, null, err); });
    read(false).finally(() => { this.hostLogsPending--; });
  }
  /** The run's summary (JSON). */
  summary() {
    this._occ(); const total = this.occMs.reduce((a, x) => a + (x || 0), 0) || 1;
    const occupancy = this.occMs.map((ms, n) => ({ open: n, ms: Math.round(ms || 0), share: Math.round((ms || 0) / total * 1000) / 1000 }));
    const kinds = {}; for (const k of Object.keys(this.byKind)) kinds[k] = stats(this.byKind[k]);
    return { format: 'eightmax-m61-host-trace', version: 1, requests: this.seq, open: this.open.size, peakOpen: this.peak, peakOpenWithBodies: this.peakWithBodies, bodyPending: this.bodyOpen.size, outcomes: { ...this.outcomes }, networkCauses: { ...this.causes }, injectedFailures: this.injected,
      occupancy, durationsMs: kinds, slowest: this.slowest.map((e) => ({ id: e.id, path: e.path, cmd: e.cmd, ms: e.ms, openAtStart: e.openAtStart, outcome: e.outcome })), failures: this.snapshots.length, snapshotsDropped: this.snapshotsDropped || 0, hostLogsRead: this.hostLogs.length };
  }
  /** Full evidence (summary + every failure snapshot + every host-log read). */
  evidence() { return { ...this.summary(), snapshots: this.snapshots, hostLogs: this.hostLogs }; }
}

/**
 * Reconciliation with the simulator's own record: for each failed INPUT request (fetch failed, host-busy, 5xx), did the target window
 * receive a press, or record an action, from the start of the request to 3 s after its end? (A failed request that nevertheless reached
 * the window is exactly the uncertain press the Workbench must never repeat.) windows: [{hwnd, lines:[{t, kind, ...}]}] (oracle files).
 */
function reconcile(trace, windows, norm = (h) => String(h).toLowerCase()) {
  const out = [];
  for (const s of trace.snapshots) {
    const f = s.failure; if (f.kind !== 'input' || !f.hwnd) continue;
    const w = (windows || []).find((x) => x.hwnd && norm(x.hwnd) === norm(f.hwnd)), from = f.startWall, to = f.startWall + (f.ms || 0) + 3000;
    const seen = w ? w.lines.filter((e) => e.t >= from && e.t <= to && ['mouse-down', 'mouse-up', 'action', 'release-without-action'].includes(e.kind)).map((e) => ({ t: e.t, kind: e.kind, control: e.control || e.action || null })) : null;
    out.push({ id: f.id, cmd: f.cmd, hwnd: f.hwnd, outcome: f.outcome, code: f.code, cause: f.error && f.error.cause && (f.error.cause.code || f.error.cause.name), windowFound: !!w, simulatorReceived: seen, reachedWindow: seen ? seen.some((e) => e.kind === 'mouse-down' || e.kind === 'action') : null });
  }
  return out;
}

module.exports = { HostTrace, reconcile, causeOf, stats };
