'use strict';
// 0.37.0 M6.6 package SP: a spawned input driver is ended by the tests' cleanup (tests/driver-close-0370m66.cjs), also after a
// request timed out and when the driver ignores stdin EOF. The driver tests used to leave the process running when an assertion
// failed before their close (CI round 3: tests/input-driver-035.test.cjs on Windows, first request timed out at 8 s, then the file
// hung 1800 s). These tests need no Mono and no Windows: the "driver" is a small Node child process started through the unchanged
// spawnTransport, so they run everywhere and do not depend on load. docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md.
const test = require('node:test'), assert = require('node:assert/strict');
const D = require('../src/windows-input-driver.js'), { closeDriver } = require('./driver-close-0370m66.cjs');

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// never answers and ignores stdin EOF: the worst case of a hung driver
const HUNG = "process.stdin.resume(); process.stdin.on('end', () => {}); setInterval(() => {}, 1000);";
// answers nothing, but ends on stdin EOF as the real driver does (Driver.cs reads lines until EOF)
const POLITE = "process.stdin.resume(); process.stdin.on('end', () => process.exit(0));";
const nodeDriver = (code) => D.spawnTransport({ exe: process.execPath, args: ['-e', code], parentPid: false });

test('a hung driver: the first request times out, the cleanup kills the process, nothing is left running', async () => {
  const t = nodeDriver(HUNG), s = new D.DriverSession(t, { timeoutMs: 300 }), pid = t.pid;
  try {
    const r = await s.request('status'); assert.equal(r.code, 'timeout');
    assert.ok(alive(pid), 'the hung driver is still running after the timeout (the state a failed assertion used to leave behind)');
    const c = await closeDriver(s, t, { graceMs: 300 });
    assert.equal(c.killed, true, 'it did not end on stdin EOF, so it was killed'); assert.equal(c.leftover, false);
    assert.ok(t.exited, 'the transport saw the exit'); assert.equal(alive(pid), false, 'process ' + pid + ' is gone');
  } finally { if (!t.exited) t.child.kill('SIGKILL'); }
});

test('a driver that ends on stdin EOF is not killed, and the cleanup is safe after the driver exited', async () => {
  const t = nodeDriver(POLITE), s = new D.DriverSession(t, { timeoutMs: 200 });
  try {
    assert.equal((await s.request('status')).code, 'timeout');
    const c = await closeDriver(s, t, { graceMs: 10000 }); assert.equal(c.killed, false); assert.equal(t.exited.code, 0);
    const again = await closeDriver(s, t, { graceMs: 10000 }); assert.equal(again.killed, false, 'a second cleanup finds the process gone at once');
    assert.equal((await s.request('status')).code, 'driver-exited');
  } finally { if (!t.exited) t.child.kill('SIGKILL'); }
});

