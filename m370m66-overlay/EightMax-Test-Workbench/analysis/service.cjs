'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: the LOCAL ANALYSIS SERVICE (Node only, OFFLINE replay analysis).
 *
 * An HTTP server on the loopback address 127.0.0.1, port 48764 by default (configurable; never the desktop host's port). It serves
 * START.html with  <script>window.EIGHTMAX_ANALYSIS_SERVICE=Object.freeze({"port":P,"token":"T"})</script>  injected in memory (the
 * file on disk is not changed), so the page's Solver Analysis section can reach the API below; any other page cannot:
 *   - every request: the Host header must be 127.0.0.1:<port> or localhost:<port> (DNS rebinding); an Origin header, when present,
 *     must be http://127.0.0.1:<port> or http://localhost:<port>; Sec-Fetch-Site, when present, must be same-origin or none;
 *     no CORS headers are ever sent and OPTIONS is refused;
 *   - every API request but ping, GET included (status, identity, jobs and results carry paths, records and job state; a GET of
 *     identity may start the solver program): header X-EightMax-Analysis: <token> (a random token per service start, given only
 *     to the served page); POST also Content-Type application/json; body <= 4 MiB.
 * API (JSON; paths relative to the page: api/analysis/...):
 *   GET  /api/analysis/ping              {ok, service, version} only, no token (tools/solver-analysis-0370m64.cjs wait-ready)
 *   GET  /api/analysis/status            service, solver identity and connection state, busy, current job, limits, cache
 *   GET  /api/analysis/identity          the last solver identity check;  POST /api/analysis/identity  checks again
 *   POST /api/analysis/analyze           {record (object or one JSON line), actionIndex, request:{source, allowApproximation, limits:{deals,
 *                                         threads, memMiB, timeoutMs, evSamples, evSeed}, evMethod, ev, seed, menus, payoff}}
 *                                         -> 202 {ok, jobId, state, job, cancel}; 409 busy (one job at a time); 400 invalid / limits refused
 *   GET  /api/analysis/jobs              the kept jobs (newest first, without results)
 *   GET  /api/analysis/jobs/<id>         {id, state: running|done|cancelled, stage, progress[], request, summary, result}
 *   POST /api/analysis/jobs/<id>/cancel  stops the running job (the solver process is killed by the bridge)
 * One job at a time; every job is bounded by the configured maximum limits (deals, threads, memory, time); a solver failure ends the
 * job with an error result and the service keeps running. Results are analysis results (src/solver-analysis-result.js): offline,
 * gtoClaim false, accuracyVerified false; nothing is sent to a table.
 *
 *   createService(cfg) -> {start() -> Promise<{ok, url, port, token}>, stop() -> Promise, url(), port(), token, analyzer, jobs()}
 *   cfg: {port (48764; 0 = any free port), root, token, analyzer | analyzerConfig, maxLimits, startHtml, jobsKept (20), log,
 *        hardwareLimits {maxThreads, memCapMiB} (6.5 package M: limits of the hardware recommendation, at most maxLimits)}
 *
 * Milestone 6.5 (additive; nothing changes without an engine manager): with cfg.engineManager (or an analyzer made by createAnalyzer65)
 * the service also answers (token required like every API path but ping):
 *   GET  /api/analysis/engines           the engine list of analysis/engine-manager.cjs: usable and rejected engines with codes, the
 *                                         selection (outside the package), the engine in effect, the development override label
 *   POST /api/analysis/engines/select    {engineId} -> selects a usable engine (refused while a job runs: 409); the identity is checked again
 *   POST /api/analysis/engines/rollback  selects the previous engine
 *   createService65(cfg) = createService with an analyzer from createAnalyzer65 (cfg.engineManager, or one made from cfg.root/env/dataDir).
 * Milestone 6.5 package U (with an engine manager): engines/compatibility, hardware, runs (budgets, mode, threads; progress; pause /
 * resume / cancel through analysis/training-runner.cjs), store (analysis/strategy-store.cjs; saved results), compare and report, all
 * answered by analysis/service-0370m65.cjs (same token and origin rules). A 6.5 run and a 6.4 analyze job never run together (409 busy),
 * and the engine is not changed while either runs. */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const A = require('./analyzer.cjs'), MB = require('./mwcli-bridge.cjs'), R = require('../src/solver-analysis-result.js');
const EM = require('./engine-manager.cjs');   // 0.37.0 Milestone 6.5
const J65 = require('./service-0370m65.cjs');   // 0.37.0 Milestone 6.5 package U

const HOST = '127.0.0.1';
const DEFAULT_PORT = 48764;
const TOKEN_HEADER = 'x-eightmax-analysis';
const MAX_BODY = 4 * 1024 * 1024;
const SERVICE = 'eightmax-workbench-analysis-service', SERVICE_VERSION = 1;
const DEFAULT_MAX_LIMITS = Object.freeze({ deals: 2000000, threads: Math.min(2, MB.LIMITS.threads.max), memMiB: 2048, timeoutMs: 1800000, evSamples: 200000 });

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isSafeInteger(v);
const sameToken = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };

function createService(cfg) {
  const c = isObj(cfg) ? cfg : {};
  const root = path.resolve(c.root || A.APP_ROOT);
  const token = typeof c.token === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(c.token) ? c.token : crypto.randomBytes(24).toString('hex');
  const maxLimits = Object.assign({}, DEFAULT_MAX_LIMITS, isObj(c.maxLimits) ? c.maxLimits : {});
  const analyzer = c.analyzer || (c.engineManager ? A.createAnalyzer65(Object.assign({ root }, c.analyzerConfig || {}, { engineManager: c.engineManager })) : A.createAnalyzer(Object.assign({ root }, c.analyzerConfig || {})));
  const engineManager = c.engineManager || analyzer.engineManager || null;   // Milestone 6.5: null on the 6.4 path
  const log = typeof c.log === 'function' ? c.log : () => {};
  const jobsKept = isInt(c.jobsKept) && c.jobsKept > 0 ? c.jobsKept : 20;
  // Milestone 6.5 package U: the 6.5 runs, store, compare and report endpoints (only with an engine manager)
  const jobs65 = engineManager ? J65.createJobs65({ root, engineManager, maxLimits, log, dataDir: c.dataDir, workBase: (c.analyzerConfig && c.analyzerConfig.workBase) || c.workBase, hardwareCacheMs: c.hardwareCacheMs, hardwareLimits: c.hardwareLimits, busy64: () => !!current }) : null;
  const startHtml = path.resolve(c.startHtml || path.join(root, 'START.html'));
  const wantPort = c.port === undefined || c.port === null ? DEFAULT_PORT : c.port;
  let server = null, port = null, page = null, current = null, seq = 0, lastIdentity = null, identityPending = null;
  const jobs = new Map();

  // --------------------------------------------------------------------------------------------------------- identity
  function checkIdentity(refresh) {
    if (identityPending && !refresh) return identityPending;
    identityPending = analyzer.identity({ refresh: !!refresh }).then((v) => { lastIdentity = v; identityPending = null; return v; },
      (e) => { lastIdentity = { ok: false, code: 'solver-identity-error', message: String(e && e.message || e) }; identityPending = null; return lastIdentity; });
    return identityPending;
  }
  function identityView() {
    const v = lastIdentity;
    if (!v) return { connection: identityPending ? 'checking' : 'not-checked' };
    return { connection: v.ok ? (v.verify && v.verify.identityVerified ? 'verified' : 'test-program') : (v.code === 'solver-not-available' ? 'not-available' : 'refused'),
      code: v.code || null, message: v.message || null, solver: v.summary || null, checks: v.verify ? v.verify.checks || null : null, ms: v.ms === undefined ? null : v.ms,
      buildIdLine: v.verify ? v.verify.buildIdLine || null : null };
  }

  // --------------------------------------------------------------------------------------------------------- page
  function pageBytes() {
    if (page) return page;
    const html = fs.readFileSync(startHtml, 'utf8');
    const tag = '<script>window.EIGHTMAX_ANALYSIS_SERVICE=Object.freeze(' + JSON.stringify({ port, token }) + ');</script>';
    const m = /<meta charset="utf-8">/i.exec(html) || /<head[^>]*>/i.exec(html);
    const out = m ? html.slice(0, m.index + m[0].length) + tag + html.slice(m.index + m[0].length) : tag + html;
    page = Buffer.from(out, 'utf8');
    return page;
  }

  // --------------------------------------------------------------------------------------------------------- jobs
  function jobView(j, withResult) {
    return { id: j.id, state: j.state, stage: j.stage, createdAt: j.createdAt, finishedAt: j.finishedAt, seconds: j.finishedAt ? (j.t1 - j.t0) / 1000 : (Date.now() - j.t0) / 1000,
      request: j.requestView, progress: j.progress.slice(-30), summary: j.result ? R.summary(j.result) : null, status: j.result ? j.result.coverage.status : null,
      ...(withResult ? { result: j.result } : {}) };
  }
  function keepJobs() { const ids = [...jobs.keys()]; while (ids.length > jobsKept) { const id = ids.shift(); if (!current || current.id !== id) jobs.delete(id); } }
  function startJob(record, k, request) {
    const id = 'job-' + (++seq) + '-' + crypto.randomBytes(4).toString('hex'), ac = new AbortController();
    const j = { id, state: 'running', stage: 'queued', createdAt: new Date().toISOString(), finishedAt: null, t0: Date.now(), t1: null, progress: [], result: null, ac,
      requestView: { actionIndex: k, source: request.source, allowApproximation: request.allowApproximation, limits: request.limits, evMethod: request.evMethod, ev: request.ev, menus: request.menus, payoff: request.payoff } };
    jobs.set(id, j); current = j; keepJobs();
    log('job ' + id + ' started (action ' + k + ', source ' + request.source + ')');
    Promise.resolve().then(() => analyzer.analyze(record, k, Object.assign({}, request, { signal: ac.signal, tool: 'analysis/service.cjs',
      onProgress: (p) => { j.stage = p.stage; j.progress.push(p); if (j.progress.length > 200) j.progress.shift(); } })))
      .catch((e) => R.make({ source: { kind: 'none', label: 'Error: service-error', detail: {} }, coverage: { status: 'error', quality: null, warnings: [] },
        errors: [{ code: 'service-error', message: String(e && e.message || e) }], validation: { ok: false, problems: [{ code: 'service-error', message: 'the analysis did not finish' }] } }))
      .then((res) => {
        j.result = res; j.t1 = Date.now(); j.finishedAt = new Date().toISOString();
        // the state follows the outcome: a cancel that arrives after the analysis finished does not relabel a finished result
        const cancelled = !!(res && Array.isArray(res.errors) && res.errors.some((e) => e && e.code === 'analysis-cancelled'));
        j.state = cancelled ? 'cancelled' : 'done'; j.stage = 'done';
        if (ac.signal.aborted && !cancelled) j.progress.push({ stage: 'cancel', message: 'the cancel came after the analysis had finished: the result is kept', atMs: Date.now() - j.t0 });
        if (current === j) current = null;
        log('job ' + id + ' ' + j.state + ' (' + (res.coverage ? res.coverage.status : '?') + ', ' + ((j.t1 - j.t0) / 1000).toFixed(1) + ' s)');
        if (res.errors && res.errors.some((e) => /^solver-/.test(e.code))) checkIdentity(true);
      });
    return j;
  }

  // --------------------------------------------------------------------------------------------------------- HTTP
  function send(res, status, body, headers) {
    const data = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body), 'utf8');
    res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' }, headers || {}));
    res.end(data);
  }
  const err = (res, status, code, message, extra) => send(res, status, Object.assign({ ok: false, code, message }, extra || {}));
  function hostOk(h) { const v = String(h || '').toLowerCase(); return v === HOST + ':' + port || v === 'localhost:' + port; }
  function originOk(o) { return o === undefined || o === 'http://' + HOST + ':' + port || o === 'http://localhost:' + port; }
  function readBody(req) {
    return new Promise((resolve) => {
      const chunks = []; let n = 0, over = false;
      req.on('data', (b) => { if (over) return; n += b.length; if (n > MAX_BODY) { over = true; chunks.length = 0; return; } chunks.push(b); });
      req.on('end', () => resolve(over ? { ok: false, tooLarge: true } : { ok: true, text: Buffer.concat(chunks).toString('utf8') }));
      req.on('error', () => resolve({ ok: false, error: true }));
    });
  }
  function checkLimits(request) {
    const p = [], L = request.limits;
    for (const k of ['deals', 'threads', 'memMiB', 'timeoutMs', 'evSamples']) if (isInt(maxLimits[k]) && L[k] > maxLimits[k]) p.push('limits.' + k + ' ' + L[k] + ' is above the service maximum ' + maxLimits[k]);
    return p;
  }
  function status() {
    const ent = analyzer.cache ? analyzer.cache.list() : [];
    return { ok: true, service: SERVICE, version: SERVICE_VERSION, workbench: R.WORKBENCH_CURRENT, offlineOnly: true,   // 0.37.0 Milestone 6.6: the running Workbench (was R.WORKBENCH, the version 1 result format's '0.37.0-m6.4')
      listening: { host: HOST, port }, root,
      solver: identityView(), busy: !!current, currentJob: current ? { id: current.id, stage: current.stage, seconds: (Date.now() - current.t0) / 1000 } : null, jobsKept: jobs.size,
      limits: { maximum: maxLimits, defaults: A.DEFAULTS.limits, bounds: A.BOUNDS }, sources: R.REQUEST_SOURCES, defaults: { source: A.DEFAULTS.source, evMethod: A.DEFAULTS.evMethod, menus: A.DEFAULTS.menus, payoff: A.DEFAULTS.payoff },
      cache: analyzer.cache ? { dir: analyzer.cache.dir, entries: ent.length, bytes: ent.reduce((s, x) => s + x.bytes, 0), maxBytes: analyzer.cache.maxBytes, maxEntries: analyzer.cache.maxEntries } : null,
      gtoClaim: false, accuracyVerified: false, ...(engineManager ? { engines: { configured: true, api: 'api/analysis/engines' } } : {}),
      ...(jobs65 ? { runs65: { api: 'api/analysis/runs', busy: jobs65.busy(), current: jobs65.currentId() } } : {}) };
  }

  async function handle(req, res) {
    const url = String(req.url || '/'), q = url.indexOf('?'), p = q >= 0 ? url.slice(0, q) : url;
    if (!hostOk(req.headers.host)) return err(res, 403, 'host-refused', 'This service answers only http://127.0.0.1:' + port + '/ and http://localhost:' + port + '/');
    if (!originOk(req.headers.origin)) return err(res, 403, 'origin-refused', 'Requests from other origins are refused');
    const sfs = req.headers['sec-fetch-site'];
    if (sfs !== undefined && sfs !== 'same-origin' && sfs !== 'none') return err(res, 403, 'origin-refused', 'Cross-site requests are refused');
    if (req.method === 'GET' && (p === '/' || p === '/START.html')) {
      let b; try { b = pageBytes(); } catch (e) { return err(res, 500, 'page-missing', 'START.html cannot be read: ' + e.message); }
      return send(res, 200, b, { 'Content-Type': 'text/html; charset=utf-8' });
    }
    if (!p.startsWith('/api/analysis/')) return err(res, 404, 'not-found', 'Not found');
    const rest = p.slice('/api/analysis/'.length);
    if (req.method !== 'GET' && req.method !== 'POST') return err(res, 405, 'method-not-allowed', req.method + ' is not allowed', null);
    if (rest === 'ping' && req.method === 'GET') return send(res, 200, { ok: true, service: SERVICE, version: SERVICE_VERSION });
    if (!sameToken(req.headers[TOKEN_HEADER], token)) return err(res, 403, 'token-refused', 'The X-EightMax-Analysis header is missing or wrong');
    let body = null;
    if (req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return err(res, 415, 'content-type', 'POST bodies are application/json');
      const b = await readBody(req);
      if (!b.ok) return b.tooLarge ? err(res, 413, 'body-too-large', 'The body is larger than ' + MAX_BODY + ' bytes') : err(res, 400, 'body-unreadable', 'The body could not be read');
      if (b.text.trim()) { try { body = JSON.parse(b.text); } catch (e) { return err(res, 400, 'invalid-json', 'The body is not JSON: ' + e.message); } }
      else body = {};
    }
    if (rest === 'status' && req.method === 'GET') return send(res, 200, status());
    if (rest === 'identity') {
      if (req.method === 'POST') await checkIdentity(true); else if (!lastIdentity) await checkIdentity(false);
      return send(res, 200, Object.assign({ ok: !!(lastIdentity && lastIdentity.ok) }, identityView(), { verify: lastIdentity ? lastIdentity.verify || null : null }));
    }
    if (rest === 'analyze' && req.method === 'POST') {
      if (!isObj(body)) return err(res, 400, 'invalid-request', 'The body must be a JSON object');
      if (current) return err(res, 409, 'busy', 'Another analysis is running (one job at a time)', { jobId: current.id });
      if (jobs65 && jobs65.busy()) return err(res, 409, 'busy', 'A Milestone 6.5 run, hardware probe or strategy database change is in progress (one engine run at a time)', { runId: jobs65.currentId() });
      const k = body.actionIndex;
      if (!isInt(k) || k < 0) return err(res, 400, 'invalid-request', 'actionIndex must be a whole number >= 0');
      if (!(isObj(body.record) || typeof body.record === 'string')) return err(res, 400, 'invalid-request', 'record must be a recorded hand object or one JSON line');
      const raw = isObj(body.request) ? body.request : isObj(body.options) ? body.options : {};
      // a limit the request leaves out is the analyzer default, lowered to the service maximum when that is smaller
      let asked = raw;
      if (raw.limits === undefined || raw.limits === null || isObj(raw.limits)) {
        const lim = Object.assign({}, raw.limits || {});
        for (const [key, def] of Object.entries(A.DEFAULTS.limits)) if ((lim[key] === undefined || lim[key] === null) && isInt(maxLimits[key]) && def > maxLimits[key]) lim[key] = maxLimits[key];
        asked = Object.assign({}, raw, { limits: lim });
      }
      const nr = A.normaliseRequest(asked);
      if (!nr.ok) return err(res, 400, 'invalid-request', nr.problems.join('; '), { problems: nr.problems });
      const lp = checkLimits(nr.request);
      if (lp.length) return err(res, 400, 'limits-refused', lp.join('; '), { problems: lp, maximum: maxLimits });
      const j = startJob(body.record, k, nr.request);
      return send(res, 202, { ok: true, jobId: j.id, state: j.state, job: 'api/analysis/jobs/' + j.id, cancel: 'api/analysis/jobs/' + j.id + '/cancel' });
    }
    if (rest === 'jobs' && req.method === 'GET') return send(res, 200, { ok: true, jobs: [...jobs.values()].reverse().map((j) => jobView(j, false)) });
    // Milestone 6.5: engines (only with an engine manager)
    if (rest === 'engines' || rest.startsWith('engines/')) {
      if (!engineManager) return err(res, 404, 'engines-not-configured', 'This service runs without the engine manager (Milestone 6.4 mode)');
      if (rest === 'engines' && req.method === 'GET') { const l = await engineManager.list(); return send(res, l.ok ? 200 : 500, l); }
      if (rest === 'engines/compatibility') { const r = await jobs65.handle(rest, req.method, body, null); return send(res, r.status, r.body); }
      if ((rest === 'engines/select' || rest === 'engines/rollback') && req.method === 'POST') {
        if (current) return err(res, 409, 'busy', 'An analysis is running; the engine can be changed when it has ended', { jobId: current.id });
        if (jobs65 && jobs65.busy()) return err(res, 409, 'busy', 'A Milestone 6.5 run, hardware probe or strategy database change is in progress; the engine can be changed when it has ended', { runId: jobs65.currentId() });
        if (rest === 'engines/select' && !(isObj(body) && typeof body.engineId === 'string')) return err(res, 400, 'invalid-request', 'engineId must be a string');
        const r = rest === 'engines/select' ? await engineManager.select(body.engineId) : await engineManager.rollback();
        if (!r.ok) return err(res, 409, r.code, r.message, { rejection: r.rejection || null });
        await checkIdentity(true);
        return send(res, 200, { ok: true, action: r.action, selected: r.selected, previous: r.previous, engine: r.engine.summary(), identity: identityView() });
      }
      return err(res, 405, 'method-not-allowed', 'engines: GET engines, POST engines/select, POST engines/rollback');
    }
    const m = /^jobs\/([A-Za-z0-9-]{1,64})(\/cancel)?$/.exec(rest);
    if (m) {
      const j = jobs.get(m[1]);
      if (!j) return err(res, 404, 'unknown-job', 'No job ' + m[1]);
      if (m[2]) {
        if (req.method !== 'POST') return err(res, 405, 'method-not-allowed', 'cancel is a POST');
        if (j.state !== 'running') return err(res, 409, 'job-finished', 'The job has already ended (' + j.state + ')', { state: j.state });
        j.ac.abort(); j.progress.push({ stage: 'cancel', message: 'cancel requested', atMs: Date.now() - j.t0 });
        return send(res, 202, { ok: true, jobId: j.id, state: 'cancelling' });
      }
      if (req.method !== 'GET') return err(res, 405, 'method-not-allowed', 'jobs/<id> is a GET');
      return send(res, 200, Object.assign({ ok: true }, jobView(j, true)));
    }
    if (jobs65) { const r = await jobs65.handle(rest, req.method, body, new URLSearchParams(q >= 0 ? url.slice(q + 1) : '')); if (r) return send(res, r.status, r.body); }
    return err(res, 404, 'not-found', 'Unknown API path ' + rest);
  }

  function start() {
    return new Promise((resolve) => {
      if (server) { resolve({ ok: true, url: url(), port, token }); return; }
      if (!(isInt(wantPort) && wantPort >= 0 && wantPort <= 65535)) { resolve({ ok: false, code: 'invalid-port', message: 'Invalid port ' + wantPort }); return; }
      const s = http.createServer((req, res) => {
        handle(req, res).catch((e) => { try { if (!res.headersSent) err(res, 500, 'service-error', String(e && e.message || e)); else res.end(); } catch (e2) { /* closed */ } });
      });
      s.requestTimeout = 60000; s.headersTimeout = 30000;
      s.once('error', (e) => { resolve({ ok: false, code: e.code === 'EADDRINUSE' ? 'port-in-use' : 'listen-failed', message: 'Cannot listen on ' + HOST + ':' + wantPort + ': ' + e.message }); });
      s.listen(wantPort, HOST, () => {
        server = s; port = s.address().port; page = null;
        log('EightMax solver analysis service on ' + url());
        checkIdentity(false);
        resolve({ ok: true, url: url(), port, token });
      });
    });
  }
  function stop() {
    return new Promise((resolve) => {
      if (current) current.ac.abort();
      if (jobs65) jobs65.close();
      const s = server; server = null;
      if (!s) { analyzer.close && analyzer.close(); resolve(); return; }
      s.close(() => { resolve(); });
      if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
      const wait = () => { if (!current && !(jobs65 && jobs65.busy())) { if (analyzer.close) analyzer.close(); } else setTimeout(wait, 50); }; wait();
    });
  }
  function url() { return port ? 'http://' + HOST + ':' + port + '/' : null; }

  return Object.freeze({ start, stop, url, port: () => port, token, analyzer, jobs: () => [...jobs.values()].map((j) => jobView(j, false)), status, busy: () => !!current || !!(jobs65 && jobs65.busy()), identity: checkIdentity, jobs65 });
}

/** Milestone 6.5 entry point: the service with an engine-manager analyzer (cfg.engineManager, or a manager from cfg.root/env/dataDir/platform). */
function createService65(cfg) {
  const c = isObj(cfg) ? Object.assign({}, cfg) : {};
  if (!c.analyzer && !c.engineManager) c.engineManager = EM.createManager({ root: c.root, env: c.env, dataDir: c.dataDir, platform: c.platform, childEnv: c.engineChildEnv });
  return createService(c);
}

module.exports = Object.freeze({ HOST, DEFAULT_PORT, TOKEN_HEADER, MAX_BODY, SERVICE, SERVICE_VERSION, DEFAULT_MAX_LIMITS, createService, createService65 });
