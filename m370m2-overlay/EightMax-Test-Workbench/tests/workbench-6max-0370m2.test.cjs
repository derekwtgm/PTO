'use strict';
// EightMax Test Workbench 0.37.0 Milestone 2: the WORKBENCH plays six-max tournament tables - the production SimulatorTable (recognition,
// hand tracking, decisions, input scheduling) against the fake desktop host with six-seat dealer frames (tools/gameplay-acceptance-0362m3.cjs
// --fake --format tournament-6max). A logic self-check on Linux; the same tool runs with real windows, capture and input in Windows CI.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), TOOL = path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs');
const env = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };

for (const format of ['tournament-6max', 'tournament-8max']) {
  test('Workbench campaign on ' + format + ' tables (fake host): tournaments to the end, no incorrect action, independent audit clean', { timeout: 300000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m2-wb-')), out = path.join(dir, 'r.json');
    try {
      const r = cp.spawnSync(process.execPath, [TOOL, '--fake', '--suite', 'campaign', '--format', format, '--hands', '15', '--max-minutes', '4', '--out', out], { cwd: ROOT, encoding: 'utf8', env: env(), timeout: 290000 });
      assert.equal(r.status, 0, (r.stdout || '').slice(-2500) + (r.stderr || '').slice(-1500));
      const j = JSON.parse(fs.readFileSync(out, 'utf8')); assert.equal(j.overall, 'PASS'); assert.equal(j.tableFormat, format); assert.equal(j.seats, format === 'tournament-6max' ? 6 : 8);
      const c = j.scenarios[0].checks; assert.ok(c.some((x) => /independent rules audit/.test(x.name) && x.pass), 'audit check present and passing');
      assert.ok(c.every((x) => x.pass || x.warning)); const m = j.scenarios[0].metrics; assert.ok(m.completedHands >= 15); assert.ok(m.tournamentsCompleted >= 1); assert.equal(m.incorrectActions, 0);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}

test('--format is refused for the eight-seat acceptance scenarios and for unknown formats (exit code 2, nothing played)', () => {
  for (const a of [['--suite', 'acceptance', '--format', 'tournament-6max'], ['--suite', 'campaign', '--format', 'cash-6max']]) {
    const r = cp.spawnSync(process.execPath, [TOOL, '--fake', ...a, '--out', path.join(os.tmpdir(), 'em-0370m2-never.json')], { cwd: ROOT, encoding: 'utf8', env: env(), timeout: 60000 });
    assert.equal(r.status, 2, a.join(' ') + ' ' + r.stderr); assert.match(r.stderr, /--format|Invalid/);
  }
});
