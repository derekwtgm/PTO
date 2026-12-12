'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.4: the LOCAL ANALYSIS SERVICE (analysis/service.cjs).
//  - 127.0.0.1 only, its own port (48764 by default; tests use a free port); START.html is served with
//    window.EIGHTMAX_ANALYSIS_SERVICE={port, token} injected in memory, the file on disk unchanged;
//  - requests from anywhere else are refused: wrong Host (DNS rebinding), foreign Origin, cross-site fetch; POST needs the token and
//    JSON; bodies are bounded; no CORS headers; unknown paths and methods refused;
//  - one job at a time (409 busy), cancel, limits above the service maximum refused, a crashing solver ends the job with an error
//    result and the service keeps answering; with the real mwcli (EIGHTMAX_M64_MWCLI) a small native job runs end to end.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), crypto = require('node:crypto');
const S = require('../analysis/service.cjs'), A = require('../analysis/analyzer.cjs'), SI = require('../analysis/solver-identity.cjs'), R = require('../src/solver-analysis-result.js');

const ROOT = path.join(__dirname, '..'), FAKE = path.join(__dirname, 'fixtures', 'm64-fake-mwcli.cjs');
const HANDS = path.join(ROOT, 'examples', 'solver-analysis', 'hands');
const line = (f) => fs.readFileSync(path.join(HANDS, f), 'utf8').split('\n').filter(Boolean)[0];
const REC25 = line('first-integration-bb-vs-co-open-2.5.jsonl'), REC20 = line('first-integration-bb-vs-co-open-2.0.jsonl');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const rm = (d) => fs.rmSync(d, { recursive: true, force: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MW = process.env.EIGHTMAX_M64_MWCLI ? path.resolve(process.env.EIGHTMAX_M64_MWCLI) : null;
const REAL = !!(MW && fs.existsSync(MW) && sha(fs.readFileSync(MW)) === SI.PINNED.linuxMwcli.sha256);

// the token of each running test service: req() sends it with API GETs (as the page does) unless opt.noToken
const TOKENS = new Map();
function req(port, method, p, o) {
  const opt = Object.assign({}, o || {});
  if (method === 'GET' && String(p).startsWith('/api/analysis/') && !opt.noToken && TOKENS.has(port) && !(opt.headers && 'X-EightMax-Analysis' in opt.headers))
    opt.headers = Object.assign({ 'X-EightMax-Analysis': TOKENS.get(port) }, opt.headers || {});
  return new Promise((resolve, reject) => {
    const data = opt.body === undefined ? null : Buffer.isBuffer(opt.body) ? opt.body : Buffer.from(typeof opt.body === 'string' ? opt.body : JSON.stringify(opt.body));
    const headers = Object.assign({ Host: '127.0.0.1:' + port }, data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}, opt.headers || {});
    for (const k of Object.keys(headers)) if (headers[k] === null) delete headers[k];
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers, setHost: false }, (res) => {
      const ch = []; res.on('data', (c) => ch.push(c));
      res.on('end', () => { const b = Buffer.concat(ch); let json = null; try { json = JSON.parse(b.toString('utf8')); } catch (e) { /* html */ } resolve({ status: res.statusCode, headers: res.headers, body: b, json }); });
    });
    r.on('error', reject);
    if (data) r.write(data); r.end();
  });
}
const post = (port, token, p, body, headers) => req(port, 'POST', p, { body, headers: Object.assign({ 'X-EightMax-Analysis': token }, headers || {}) });
async function waitJob(port, id, ms) {
  const until = Date.now() + (ms || 60000);
  for (;;) { const r = await req(port, 'GET', '/api/analysis/jobs/' + id); if (r.json.state !== 'running' || Date.now() > until) return r; await sleep(100); }
}
async function withService(cfg, fn) {
  const wb = tmp('m64-svc-');
  const svc = S.createService(Object.assign({ port: 0, root: ROOT, analyzerConfig: { workBase: wb, cache: false, env: {}, platform: 'linux' } }, cfg || {}));
  const st = await svc.start(); assert.equal(st.ok, true, JSON.stringify(st));
  TOKENS.set(st.port, st.token);
  try { await fn(svc, st.port, st.token, wb); } finally { await svc.stop(); TOKENS.delete(st.port); rm(wb); }
}
const scriptDir = tmp('m64-svc-fake-');
function fakeProgram(name, trainMode) {
  const f = path.join(scriptDir, name);
  fs.writeFileSync(f, "'use strict';\nconst a = process.argv.slice(2);\nprocess.env.M64_FAKE_MODE = a[0] === '--build-id' ? 'ok-canned' : " + JSON.stringify(trainMode) + ';\nrequire(' + JSON.stringify(FAKE) + ');\n');
  return { program: f, runner: process.execPath, expectedSha256: sha(fs.readFileSync(f)), env: {} };
}
test.after(() => rm(scriptDir));

test('loopback only, own port: constants; START.html served with the service object injected in memory, the file unchanged', async () => {
  assert.equal(S.HOST, '127.0.0.1'); assert.equal(S.DEFAULT_PORT, 48764); assert.equal(S.TOKEN_HEADER, 'x-eightmax-analysis'); assert.equal(S.MAX_BODY, 4 * 1024 * 1024);
  const file = path.join(ROOT, 'START.html'), before = sha(fs.readFileSync(file));
  await withService({}, async (svc, port, token) => {
    assert.match(token, /^[0-9a-f]{48}$/); assert.equal(svc.url(), 'http://127.0.0.1:' + port + '/');
    for (const p of ['/', '/START.html']) {
      const r = await req(port, 'GET', p);
      assert.equal(r.status, 200); assert.match(r.headers['content-type'], /^text\/html/);
      const html = r.body.toString('utf8'), tag = '<script>window.EIGHTMAX_ANALYSIS_SERVICE=Object.freeze({"port":' + port + ',"token":"' + token + '"});</script>';
      assert.ok(html.includes('<meta charset="utf-8">' + tag), 'injected right after the charset');
      assert.equal(html.replace(tag, ''), fs.readFileSync(file, 'utf8'), 'otherwise the page is START.html byte for byte');
      assert.equal(r.headers['access-control-allow-origin'], undefined); assert.equal(r.headers['x-frame-options'], 'DENY'); assert.equal(r.headers['cache-control'], 'no-store');
    }
    // localhost:<port> is the same origin
    assert.equal((await req(port, 'GET', '/api/analysis/status', { headers: { Host: 'localhost:' + port } })).status, 200);
  });
  assert.equal(sha(fs.readFileSync(file)), before, 'START.html on disk is unchanged');
});

test('refused: other Host (DNS rebinding), foreign Origin, cross-site fetch, POST without the token or JSON, big bodies, unknown paths and methods', async () => {
  await withService({}, async (svc, port, token) => {
    const st = '/api/analysis/status';
    for (const h of ['evil.example:' + port, '127.0.0.1:1', '127.0.0.1', 'localhost', '[::1]:' + port]) {
      const r = await req(port, 'GET', st, { headers: { Host: h } }); assert.equal(r.status, 403, h); assert.equal(r.json.code, 'host-refused');
    }
    assert.equal((await req(port, 'GET', '/', { headers: { Host: 'evil.example:' + port } })).status, 403, 'the page too');
    let r = await req(port, 'GET', st, { headers: { Origin: 'http://evil.example' } }); assert.equal(r.status, 403); assert.equal(r.json.code, 'origin-refused');
    r = await req(port, 'GET', st, { headers: { Origin: 'http://127.0.0.1:' + port } }); assert.equal(r.status, 200);
    r = await req(port, 'GET', st, { headers: { 'Sec-Fetch-Site': 'cross-site' } }); assert.equal(r.status, 403);
    r = await req(port, 'GET', st, { headers: { 'Sec-Fetch-Site': 'same-origin' } }); assert.equal(r.status, 200);
    const body = { record: REC20, actionIndex: 7 };
    r = await req(port, 'POST', '/api/analysis/analyze', { body }); assert.equal(r.status, 403); assert.equal(r.json.code, 'token-refused');
    r = await post(port, 'x'.repeat(48), '/api/analysis/analyze', body); assert.equal(r.status, 403); assert.equal(r.json.code, 'token-refused');
    r = await post(port, token, '/api/analysis/analyze', JSON.stringify(body), { 'Content-Type': 'text/plain' }); assert.equal(r.status, 415);
    r = await post(port, token, '/api/analysis/analyze', '{nope'); assert.equal(r.status, 400); assert.equal(r.json.code, 'invalid-json');
    r = await post(port, token, '/api/analysis/analyze', Buffer.alloc(S.MAX_BODY + 10, 0x20)); assert.equal(r.status, 413);
    r = await req(port, 'GET', '/api/analysis/nothing'); assert.equal(r.status, 404);
    r = await req(port, 'GET', '/dashboard.html'); assert.equal(r.status, 404, 'only the page and the API are served');
    r = await req(port, 'GET', '/../../etc/passwd'); assert.equal(r.status, 404);
    r = await req(port, 'PUT', st); assert.equal(r.status, 405);
    r = await req(port, 'OPTIONS', '/api/analysis/analyze', { headers: { Origin: 'http://evil.example' } }); assert.equal(r.status, 403);
    r = await req(port, 'OPTIONS', '/api/analysis/analyze'); assert.equal(r.status, 405); assert.equal(r.headers['access-control-allow-origin'], undefined);
    r = await req(port, 'GET', '/api/analysis/analyze'); assert.equal(r.status, 404);
    assert.equal(svc.busy(), false);
  });
});

test('every API request but ping needs the token, GET included (status, identity, jobs and results carry paths, records and state)', async () => {
  await withService({}, async (svc, port, token) => {
    const job = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7, request: { source: 'auto' } });
    assert.equal(job.status, 202); await waitJob(port, job.json.jobId);
    for (const p of ['/api/analysis/status', '/api/analysis/identity', '/api/analysis/jobs', '/api/analysis/jobs/' + job.json.jobId, '/api/analysis/nothing']) {
      let r = await req(port, 'GET', p, { noToken: true }); assert.equal(r.status, 403, p); assert.equal(r.json.code, 'token-refused', p);
      assert.equal(JSON.stringify(r.json).includes(ROOT), false, p + ': no path in the refusal');
      r = await req(port, 'GET', p, { headers: { 'X-EightMax-Analysis': 'f'.repeat(48) } }); assert.equal(r.status, 403, p + ' (wrong token)');
    }
    assert.equal((await req(port, 'GET', '/api/analysis/status')).status, 200, 'with the token');
    const ping = await req(port, 'GET', '/api/analysis/ping', { noToken: true });
    assert.equal(ping.status, 200); assert.deepEqual(Object.keys(ping.json).sort(), ['ok', 'service', 'version']); assert.equal(ping.json.service, S.SERVICE);
    assert.equal((await req(port, 'GET', '/api/analysis/ping', { noToken: true, headers: { Host: 'evil.example:' + port } })).status, 403, 'ping keeps the Host check');
    assert.equal((await req(port, 'GET', '/', { noToken: true })).status, 200, 'the page itself needs no token (it carries it)');
  });
});

test('a cancel that arrives after the analysis finished does not relabel the finished result as cancelled', async () => {
  const real = A.createAnalyzer({ root: ROOT, cache: false, env: {}, platform: 'linux' });
  // the analysis completes (an exact chart result), then waits for the cancel before it returns: the race of issue 24
  const late = { identity: (o) => real.identity(o), cache: null, close: () => real.close(),
    analyze: async (rec, k, o) => { const r = await real.analyze(rec, k, Object.assign({}, o, { signal: undefined })); await new Promise((res) => { if (o.signal.aborted) res(); else o.signal.addEventListener('abort', res, { once: true }); }); return r; } };
  await withService({ analyzer: late }, async (svc, port, token) => {
    const r = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7, request: { source: 'auto' } });
    assert.equal(r.status, 202);
    await sleep(200);
    assert.equal((await post(port, token, '/api/analysis/jobs/' + r.json.jobId + '/cancel', {})).status, 202);
    const j = await waitJob(port, r.json.jobId, 20000);
    assert.equal(j.json.state, 'done', 'the finished result is kept as done'); assert.equal(j.json.status, 'exact');
    assert.ok(j.json.progress.some((p) => /after the analysis had finished/.test(p.message || '')));
  });
});

test('status, identity, a chart job end to end, request checks and service limits', async () => {
  await withService({ maxLimits: { deals: 100000 } }, async (svc, port, token) => {
    let r = await req(port, 'GET', '/api/analysis/status');
    assert.equal(r.status, 200); assert.equal(r.json.service, 'eightmax-workbench-analysis-service'); assert.equal(r.json.offlineOnly, true);
    assert.deepEqual(r.json.listening, { host: '127.0.0.1', port }); assert.equal(r.json.busy, false); assert.equal(r.json.gtoClaim, false); assert.equal(r.json.accuracyVerified, false);
    assert.equal(r.json.limits.maximum.deals, 100000); assert.deepEqual(r.json.sources, ['auto', 'native', 'precomputed']);
    r = await req(port, 'GET', '/api/analysis/identity'); assert.equal(r.status, 200); assert.equal(r.json.ok, false); assert.equal(r.json.connection, 'not-available');
    r = await post(port, token, '/api/analysis/identity', {}); assert.equal(r.json.code, 'solver-not-available');
    // a chart job (no solver needed)
    r = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7, request: { source: 'auto' } });
    assert.equal(r.status, 202); assert.match(r.json.jobId, /^job-1-[0-9a-f]{8}$/); assert.equal(r.json.job, 'api/analysis/jobs/' + r.json.jobId);
    const j = await waitJob(port, r.json.jobId);
    assert.equal(j.json.state, 'done'); assert.equal(j.json.status, 'exact'); assert.equal(R.validate(j.json.result).ok, true);
    assert.equal(j.json.result.source.kind, 'precomputed-strategy'); assert.equal(j.json.summary.mostFrequent.id, 'call');
    assert.ok(j.json.progress.some((p) => p.stage === 'lookup'));
    r = await req(port, 'GET', '/api/analysis/jobs'); assert.equal(r.json.jobs.length, 1); assert.equal(r.json.jobs[0].result, undefined, 'the list carries no results');
    // refusals of the request itself
    const bad = async (body, code) => { const x = await post(port, token, '/api/analysis/analyze', body); assert.equal(x.status, 400, JSON.stringify(body).slice(0, 80)); assert.equal(x.json.code, code); return x; };
    await bad([], 'invalid-request');
    await bad({ record: REC20 }, 'invalid-request');
    await bad({ record: 5, actionIndex: 7 }, 'invalid-request');
    await bad({ record: REC20, actionIndex: 7, request: { source: 'gto' } }, 'invalid-request');
    const lim = await bad({ record: REC20, actionIndex: 7, request: { limits: { deals: 200000 } } }, 'limits-refused');
    // a limit left out is the analyzer default lowered to the service maximum (500,000 deals -> 100,000 here)
    const dj = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7 });
    assert.equal(dj.status, 202); const dv = await waitJob(port, dj.json.jobId); assert.equal(dv.json.request.limits.deals, 100000); assert.equal(dv.json.result.request.limits.deals, 100000);
    assert.match(lim.json.message, /limits\.deals 200000 is above the service maximum 100000/);
    // an invalid record is a job that ends with an error result (the analyzer's reason), not a crash
    r = await post(port, token, '/api/analysis/analyze', { record: '{"format":"x"}', actionIndex: 7, request: { limits: { deals: 20000 } } });
    const e = await waitJob(port, r.json.jobId); assert.equal(e.json.state, 'done'); assert.equal(e.json.status, 'error'); assert.equal(e.json.result.errors[0].code, 'invalid-record');
    r = await req(port, 'GET', '/api/analysis/jobs/job-99-00000000'); assert.equal(r.status, 404);
    r = await req(port, 'POST', '/api/analysis/jobs/' + e.json.id + '/cancel', { body: {}, headers: { 'X-EightMax-Analysis': token } }); assert.equal(r.status, 409); assert.equal(r.json.code, 'job-finished');
  });
});

test('one job at a time; cancel stops a hanging solver; a crashing solver ends its job with an error and the service keeps working', async () => {
  const wb = tmp('m64-svc-an-');
  const hang = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, testProgram: fakeProgram('hang-in-training.cjs', 'hang') });
  await withService({ analyzer: hang }, async (svc, port, token) => {
    let r = await post(port, token, '/api/analysis/analyze', { record: REC25, actionIndex: 7, request: { source: 'native', limits: { deals: 1000 } } });
    assert.equal(r.status, 202); const id = r.json.jobId;
    for (let i = 0; i < 100 && (await req(port, 'GET', '/api/analysis/jobs/' + id)).json.stage !== 'train'; i++) await sleep(50);
    r = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7 }); assert.equal(r.status, 409); assert.equal(r.json.code, 'busy'); assert.equal(r.json.jobId, id);
    assert.equal((await req(port, 'GET', '/api/analysis/status')).json.currentJob.id, id);
    r = await req(port, 'GET', '/api/analysis/jobs/' + id + '/cancel'); assert.equal(r.status, 405, 'cancel is a POST');
    r = await req(port, 'POST', '/api/analysis/jobs/' + id + '/cancel', { body: {} }); assert.equal(r.status, 403, 'cancel needs the token');
    const t0 = Date.now();
    r = await post(port, token, '/api/analysis/jobs/' + id + '/cancel', {}); assert.equal(r.status, 202); assert.equal(r.json.state, 'cancelling');
    const j = await waitJob(port, id, 20000);
    assert.equal(j.json.state, 'cancelled'); assert.equal(j.json.result.errors[0].code, 'analysis-cancelled'); assert.deepEqual(j.json.result.actions, []); assert.ok(Date.now() - t0 < 15000);
    r = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7 }); assert.equal(r.status, 202, 'free again');
    assert.equal((await waitJob(port, r.json.jobId)).json.status, 'exact');
  });
  hang.close(); rm(wb);
  const wb2 = tmp('m64-svc-an-');
  const crash = A.createAnalyzer({ root: ROOT, workBase: wb2, cache: false, testProgram: fakeProgram('crash-in-training.cjs', 'crash-signal') });
  await withService({ analyzer: crash }, async (svc, port, token) => {
    const r = await post(port, token, '/api/analysis/analyze', { record: REC25, actionIndex: 7, request: { source: 'native', limits: { deals: 1000 } } });
    const j = await waitJob(port, r.json.jobId);
    assert.equal(j.json.state, 'done'); assert.equal(j.json.status, 'error'); assert.equal(j.json.result.errors[0].code, 'solver-crashed'); assert.deepEqual(j.json.result.actions, []);
    const s = await req(port, 'GET', '/api/analysis/status'); assert.equal(s.status, 200); assert.equal(s.json.busy, false);
    const p = await post(port, token, '/api/analysis/analyze', { record: REC20, actionIndex: 7 }); assert.equal((await waitJob(port, p.json.jobId)).json.status, 'exact', 'the service still works');
  });
  crash.close(); rm(wb2);
});

test('the port: a busy port is reported (not taken over); an invalid port is refused; stop() closes the service', async () => {
  await withService({}, async (svc, port) => {
    const b = S.createService({ port, root: ROOT, analyzerConfig: { cache: false, env: {}, platform: 'linux' } });
    const st = await b.start(); assert.equal(st.ok, false); assert.equal(st.code, 'port-in-use'); await b.stop();
    assert.equal((await req(port, 'GET', '/api/analysis/status')).status, 200, 'the first service still answers');
  });
  const bad = S.createService({ port: 70000, root: ROOT, analyzerConfig: { cache: false, env: {}, platform: 'linux' } });
  assert.equal((await bad.start()).code, 'invalid-port'); await bad.stop();
  const s = S.createService({ port: 0, root: ROOT, analyzerConfig: { cache: false, env: {}, platform: 'linux' } }); const st = await s.start(); await s.stop();
  await assert.rejects(req(st.port, 'GET', '/api/analysis/status'));
});

test('real mwcli: a small native job through the service', { skip: REAL ? false : 'EIGHTMAX_M64_MWCLI is not set to the pinned Linux mwcli build of EightMax 5.35' }, async () => {
  const wb = tmp('m64-svc-real-');
  await withService({ analyzerConfig: { workBase: wb, cache: false } }, async (svc, port, token) => {
    const r = await post(port, token, '/api/analysis/analyze', { record: REC25, actionIndex: 7, request: { source: 'native', limits: { deals: 20000, threads: 2, memMiB: 2048 } } });
    assert.equal(r.status, 202);
    const j = await waitJob(port, r.json.jobId, 120000);
    assert.equal(j.json.state, 'done'); assert.equal(j.json.status, 'exact'); assert.equal(j.json.result.source.kind, 'native-calculation');
    assert.equal(j.json.result.reproducibility.stateSha256, '7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a');
    assert.equal((await req(port, 'GET', '/api/analysis/status')).json.solver.connection, 'verified');
  });
  rm(wb);
});
