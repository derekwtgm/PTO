'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package R): the lock that lets one test file at a time bind the desktop host port 48713
// (tests/host-port-lock-0370m65.cjs; the cause of the intermittent Mono host failure of tests/host-slots-0370m62.test.cjs). Proven here
// with a private lock file: holders in separate processes never overlap, a lock whose holder has gone is taken over, the wait is bounded,
// and a holder that ends releases it. No port is opened.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const PL = require('./host-port-lock-0370m65.cjs');
const HELPER = path.join(__dirname, 'host-port-lock-0370m65.cjs');

test('M6.5 R: the port lock file is in the temporary folder and names the desktop host port', () => {
  assert.equal(PL.PORT, 48713); assert.equal(path.dirname(PL.FILE), os.tmpdir()); assert.match(path.basename(PL.FILE), /48713/);
});

test('M6.5 R: holders in four processes never overlap (each holds the lock 300 ms)', { timeout: 60000 }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em65-lock-')), file = path.join(d, 'port.lock'), log = path.join(d, 'log.txt');
  const child = "const PL=require(process.argv[1]),fs=require('fs');(async()=>{const l=await PL.acquire({file:process.argv[2],waitMs:30000});if(!l)process.exit(3);" +
    "fs.appendFileSync(process.argv[3],'in '+process.pid+' '+Date.now()+'\\n');await new Promise(r=>setTimeout(r,300));fs.appendFileSync(process.argv[3],'out '+process.pid+' '+Date.now()+'\\n');l.release();})()";
  try {
    const kids = [0, 1, 2, 3].map(() => cp.spawn(process.execPath, ['-e', child, HELPER, file, log], { stdio: 'ignore' }));
    const codes = await Promise.all(kids.map((k) => new Promise((r) => k.on('exit', r))));
    assert.deepEqual(codes, [0, 0, 0, 0]);
    const rows = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => l.split(' '));
    assert.equal(rows.length, 8);
    for (let i = 0; i < rows.length; i += 2) { assert.equal(rows[i][0], 'in'); assert.equal(rows[i + 1][0], 'out'); assert.equal(rows[i][1], rows[i + 1][1], 'in and out of the same holder follow each other'); }
    assert.equal(fs.existsSync(file), false, 'released');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.5 R: a lock whose holder has gone is taken over; a live holder is waited for, and the wait is bounded', { timeout: 60000 }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em65-lock-')), file = path.join(d, 'port.lock');
  try {
    const gone = cp.spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
    const deadPid = Number(gone.stdout); assert.ok(deadPid > 0); assert.equal(PL.alive(deadPid), false);
    fs.writeFileSync(file, JSON.stringify({ pid: deadPid, token: 'x', at: '2026-12-12T00:00:00Z' }));
    const l = await PL.acquire({ file, waitMs: 5000 }); assert.ok(l, 'taken over'); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).pid, process.pid);
    // a live holder (this process): another acquisition waits and gives up after its bound
    const t0 = Date.now(), none = PL.acquireSync({ file, waitMs: 400 }); assert.equal(none, null); assert.ok(Date.now() - t0 >= 380, 'waited ' + (Date.now() - t0) + ' ms');
    const kid = cp.spawnSync(process.execPath, ['-e', "const PL=require(process.argv[1]);process.exit(PL.acquireSync({file:process.argv[2],waitMs:300})?0:3)", HELPER, file]);
    assert.equal(kid.status, 3, 'a second process does not get a lock held by a live process');
    l.release(); assert.equal(fs.existsSync(file), false);
    // a holder that ends without release() frees the lock at exit
    const k2 = cp.spawnSync(process.execPath, ['-e', "const PL=require(process.argv[1]);PL.acquireSync({file:process.argv[2],waitMs:1000});", HELPER, file]); assert.equal(k2.status, 0);
    assert.equal(fs.existsSync(file), false, 'released at process exit');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('M6.5 R: every test file that binds port 48713 under Mono takes the lock first', () => {
  const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  for (const f of ['host-slots-0370m62.test.cjs', 'windows-repairs-028.test.cjs', 'http-029.test.cjs']) assert.match(rd(f), /require\('\.\/host-port-lock-0370m65\.cjs'\)/, f);
  const hs = rd('host-slots-0370m62.test.cjs');
  assert.match(hs, /await PL\.acquire\(\{ waitMs: HS\.lockMs \}\)/); assert.match(hs, /lock\.release\(\)/);
  assert.match(hs, /until\(\(\) => fs\.existsSync\(ready\) \|\| code !== null, HS\.readyMs\)/, 'the ready file or the host exit, bounded');
  // review finding R-4: the test timeout is derived from every bound (lock, free-port waits, Xvfb, each start, the rest), so the worst case
  // ends with the test's own reason and not with a generic node:test timeout
  const hsb = /const HS = Object\.freeze\(\{ lockMs: (\d+), freeMs: (\d+), xvfbMs: (\d+), readyMs: (\d+), starts: (\d+), restMs: (\d+) \}\)/.exec(hs);
  assert.ok(hsb, 'the bounds are named in one place'); const [lockMs, freeMs, xvfbMs, readyMs, starts, restMs] = hsb.slice(1).map(Number);
  assert.deepEqual([lockMs, readyMs, starts], [150000, 60000, 3]);
  assert.match(hs, /const HS_TIMEOUT_MS = HS\.lockMs \+ HS\.freeMs \+ HS\.xvfbMs \+ HS\.starts \* HS\.readyMs \+ \(HS\.starts - 1\) \* HS\.freeMs \+ HS\.restMs;/);
  assert.match(hs, /timeout: HS_TIMEOUT_MS \+ 10000 \}/, 'the test timeout covers the worst case');
  assert.ok(lockMs + freeMs + xvfbMs + starts * readyMs + (starts - 1) * freeMs + restMs >= 600000);
  assert.match(hs, /waitFree = async \(\) => \{ const end = Date\.now\(\) \+ HS\.freeMs;/, 'the free-port wait is bounded by time');
  assert.match(hs, /ctx\.diagnostic\('host start '/, 'the start outcome and its time are reported (port race or slow start)');
  assert.match(hs, /assert\.ok\(busyMs >= 240 && busyMs < 2000,/, 'the timing assertion is unchanged');
  const wr = rd('windows-repairs-028.test.cjs'); assert.equal((wr.match(/PL\.acquire(Sync)?\(/g) || []).length, 3, 'the protocol harness and both host tests');
  assert.equal((rd('http-029.test.cjs').match(/PL\.acquireSync\(/g) || []).length, 1);
  // the Mono sources that bind 48713 are the ones covered (no other test binds it)
  const binders = fs.readdirSync(path.join(__dirname, 'mono')).filter((f) => /48713/.test(fs.readFileSync(path.join(__dirname, 'mono', f), 'utf8')));
  assert.deepEqual(binders.sort(), ['DesktopProtocolHarness.cs', 'HttpCorpusReplay.cs']);
});
