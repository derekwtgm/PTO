'use strict';
// 0.37.0 Milestone 6.6 fix pass (adversarial review m6): with an engine manager and NO usable engine (here: the selected engine was
// rejected), the analyzer names no version (NO_ENGINE_SUMMARY, kind 'no-engine'; 6.5 named the pinned 5.35 that was not in use) in
//  - its identity value and in the solver block of an analyze refusal,
//  - the service status (GET /api/analysis/status after GET /api/analysis/identity), with the manager's code and message,
//  - the panel's "Active solver" row ('none usable (<code>)') and the identity row, which names the reason (the rejected engine).
// The engine manager is a stub that answers "selected engine rejected"; no engine runs. The browser test needs Playwright.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const A = require('../analysis/analyzer.cjs'), S = require('../analysis/service.cjs');
let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }

const ROOT = path.join(__dirname, '..');
const REC25 = fs.readFileSync(path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8').split('\n').filter(Boolean)[0];
const CODE = 'engine-selected-rejected', MSG = 'The selected engine fake-5.36-rejected was rejected: its program SHA-256 does not match its manifest';
const stubManager = () => ({ paths: {}, current: async () => ({ ok: false, code: CODE, message: MSG }) });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm66-noeng-'));
// the service only reads analyzer.identity for the status; engineManager null keeps the 6.5 jobs object out of this test
const wrap = (an) => ({ analyze: an.analyze, identity: an.identity, verifyResult: an.verifyResult, cache: an.cache, close: an.close, config: an.config, engineManager: null });
const get = (port, p, token) => new Promise((res, rej) => { http.get({ host: '127.0.0.1', port, path: p, headers: token ? { 'X-EightMax-Analysis': token } : {} }, (r) => { const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => res({ status: r.statusCode, json: JSON.parse(Buffer.concat(b).toString('utf8')) })); }).on('error', rej); });

test('M6.6 no usable engine: analyzer identity and an analyze refusal name no version (kind no-engine), with the manager code and message', async () => {
  const wb = tmp();
  try {
    const an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, engineManager: stubManager() });
    const v = await an.identity();
    assert.equal(v.ok, false); assert.equal(v.code, CODE); assert.equal(v.message, MSG);
    assert.deepEqual(Object.assign({}, v.summary), { name: 'EightMax', version: null, build: null, program: null, programSha256: null, kind: 'no-engine', identityVerified: false });
    const r = await an.analyze(REC25, 7, { source: 'native' });
    assert.equal(r.source.kind, 'none'); assert.equal(r.errors[0].code, CODE); assert.equal(r.errors[0].message, MSG);
    assert.equal(r.solver.kind, 'no-engine'); assert.equal(r.solver.version, null, 'no version named (6.5 named 5.35 here)'); assert.equal(r.solver.build, null);
    an.close();
  } finally { fs.rmSync(wb, { recursive: true, force: true }); }
});

test('M6.6 no usable engine: the service status carries the no-engine solver block, the code and the message', async () => {
  const wb = tmp(), an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, engineManager: stubManager() });
  const svc = S.createService({ port: 0, root: ROOT, analyzer: wrap(an) }), st = await svc.start();
  try {
    assert.equal(st.ok, true, JSON.stringify(st));
    const id = await get(st.port, '/api/analysis/identity', st.token); assert.equal(id.status, 200); assert.equal(id.json.ok, false);
    const s = (await get(st.port, '/api/analysis/status', st.token)).json.solver;
    assert.equal(s.connection, 'refused'); assert.equal(s.code, CODE); assert.equal(s.message, MSG);
    assert.equal(s.solver.kind, 'no-engine'); assert.equal(s.solver.version, null); assert.equal(s.solver.build, null);
  } finally { await svc.stop(); an.close(); fs.rmSync(wb, { recursive: true, force: true }); }
});

test('M6.6 no usable engine: the panel shows "none usable (code)" and the rejected engine as the reason, no version', { skip: chromium ? false : 'Playwright not installed', timeout: 120000 }, async () => {
  const wb = tmp(), an = A.createAnalyzer({ root: ROOT, workBase: wb, cache: false, engineManager: stubManager() });
  const svc = S.createService({ port: 0, root: ROOT, analyzer: wrap(an) }), st = await svc.start();
  let browser = null;
  try {
    assert.equal(st.ok, true, JSON.stringify(st));
    browser = await chromium.launch(); const page = await (await browser.newContext()).newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/^https?:\/\//, (route) => (new URL(route.request().url()).host === '127.0.0.1:' + st.port ? route.continue() : route.abort()));
    await page.goto(st.url); await page.click('#sa-nav');
    await page.waitForFunction(() => { const c = document.getElementById('sa-connection'); return c && c.dataset.state !== 'checking' && c.dataset.state !== 'offline-files-only'; }, null, { timeout: 30000 });
    await page.waitForFunction(() => /none usable/.test(document.getElementById('sa-solver').textContent), null, { timeout: 30000 });
    const t = await page.textContent('#sa-solver');
    assert.ok(t.includes('none usable (' + CODE + ')'), t);
    assert.ok(t.includes('no usable engine: ' + MSG), 'the reason names the rejected engine: ' + t);
    assert.ok(!/EightMax 5\.3[56]|5\.35, build/.test(t.split('Connection')[0]), 'no version named for the active solver: ' + t);
    assert.deepEqual(errors, []);
  } finally { if (browser) await browser.close(); await svc.stop(); an.close(); fs.rmSync(wb, { recursive: true, force: true }); }
});
