'use strict';
// 0.37.0 Milestone 6.2: the host contention probe (tools/host-contention-probe-0370m61.cjs) retests the 6.1 fix beside a workload. The desktop
// host is single-instance, so the probe first asks whether a host already answers on its fixed port and does not start a second one; its
// result file is written whatever happens (with the error); each level records the machine's CPU use. Windows CI run 47751370319 ran the
// 6.1 probe beside a five-table workload: the host could not start and the probe wrote nothing.
const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const P = require('../tools/host-contention-probe-0370m61.cjs');
const TOOL = path.join(__dirname, '..', 'tools', 'host-contention-probe-0370m61.cjs');

test('M6.2 probe: a host that answers on the port - even with a refusal - counts as running; a closed port does not', async () => {
  const server = http.createServer((q, s) => { s.writeHead(401, { 'content-type': 'application/json' }); s.end('{"error":"session"}'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
  try { const a = await P.hostListening(port); assert.equal(a.listening, true); assert.equal(a.status, 401); } finally { await new Promise((r) => server.close(r)); }
  const b = await P.hostListening(port); assert.equal(b.listening, false, 'nothing listens after close'); assert.ok(b.error);
});

test('M6.2 probe: machine CPU use is computed from two os.cpus() readings (idle share subtracted)', () => {
  assert.equal(P.cpuPct({ idle: 100, total: 200 }, { idle: 150, total: 400 }), 75);
  assert.equal(P.cpuPct({ idle: 0, total: 0 }, { idle: 0, total: 0 }), null, 'no elapsed CPU time: unknown, not 0');
});

test('M6.2 probe: the result file is written when the probe cannot run (error recorded, non-zero exit), and a level records CPU', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-probe-test-')), out = path.join(dir, 'probe.json');
  try {
    if (process.platform !== 'win32') {   // elsewhere the probe cannot start the packaged host: the failure itself must leave a result
      const r = cp.spawnSync(process.execPath, [TOOL, '--out', out, '--load', 'test'], { encoding: 'utf8', timeout: 30000 });
      assert.equal(r.status, 1); const j = JSON.parse(fs.readFileSync(out, 'utf8'));
      assert.equal(j.error, 'probe-failed'); assert.match(j.errorDetail, /Windows/); assert.equal(j.load, 'test'); assert.equal(j.version, 2); assert.deepEqual(j.levels, []);
    }
    const TOKEN = 'ab'.repeat(16), server = http.createServer((q, s) => { if (q.headers['x-eightmax-session'] !== TOKEN) { s.writeHead(401); s.end(); return; }
      s.writeHead(200, { 'content-type': 'application/json' }); s.end(q.url.startsWith('/api/desktop/requests') ? '{"version":"test","entries":[]}' : '{"ok":true}'); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    try { const l = await P.level('http://127.0.0.1:' + server.address().port, TOKEN, 2, 0.3);
      assert.ok(l.requests > 0); assert.ok(l.machineCpuPct === null || (l.machineCpuPct >= 0 && l.machineCpuPct <= 100), String(l.machineCpuPct)); assert.ok(l.probeCpuS >= 0); }
    finally { await new Promise((r) => server.close(r)); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.2 probe: the host it starts is stopped when it never becomes ready, and a running host is never started twice (source)', () => {
  const src = fs.readFileSync(TOOL, 'utf8');
  assert.match(src, /hostListening\(48713\)/); assert.match(src, /another-host-running/);
  assert.match(src, /if \(exited === null\) \{ try \{ child\.kill\(\); result\.host\.terminated = true;/, 'a host that never became ready is stopped by the handle the probe holds');
  assert.doesNotMatch(src, /taskkill|Stop-Process|process\.kill\(/, 'the probe stops only the child it spawned, by its handle');
});
