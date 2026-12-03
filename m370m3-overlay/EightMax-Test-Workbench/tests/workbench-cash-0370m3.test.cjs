'use strict';
// EightMax Test Workbench 0.37.0 Milestone 3: the WORKBENCH on cash tables - its reader and hand tracker (the production code paths of
// SimulatorTable) read every frame the cash dealer draws, with the straddle and rake rules and cash seating (no eliminations, no end).
// The last tests run the production SimulatorTable against the fake desktop host (tools/gameplay-acceptance-0362m3.cjs --fake --suite cash):
// a logic self-check on Linux; the same tool runs with real windows, capture and input in Windows CI.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const C = require('../src/sim-cash.js'), SC = require('../src/simulator-controls.js'), HS = require('../src/hand-state.js'), FD = require('../src/fixture-dealer.js'), ST = require('../src/sim-tournament.js');

/** Play `hands` hands on a cash dealer; read every frame as the Workbench does. Returns counts and the engine. */
function readSession(format, opts, hands, seed) {
  const seats = format.endsWith('6max') ? 6 : 8, { setup } = C.cashFromOptions({ format, ...opts }), wr = C.workbenchRules(setup);
  const d = new FD.TableDealer({ table: 1, seed, setup, cashEvents: true, send: () => {} }); d.w = 800; d.h = 500;
  const reader = SC.tableReader(1, seats, 800), eng = new HS.HandStateEngine(1, { track: true, seats, expectedLayout: 'eightmax-' + seats + 'max-v2', tournament: 'off', cash: true, ...wr.stakes, straddle: wr.cash.straddle || undefined, rake: wr.cash.rake || undefined });
  const pol = new ST.ScriptedPolicy(seed), out = { frames: 0, accepted: 0, rejected: [], ocr: [] };
  const look = () => { const r = reader.observe(d.frame(), { heroSeat: d.view, capturedAt: Date.now() }); out.frames++; if (!r.ok) { out.ocr.push(r.reasons[0]); return; } const x = eng.ingest(r.observation); if (x.accepted) out.accepted++; else out.rejected.push({ hand: d.t.hand, issues: x.issues.map((i) => i.code + ': ' + i.detail) }); };
  d.start();
  while (d.t.hand <= hands && !d.session.stopped) { look(); if (d.t.status === 'playing') { const a = pol.decide(d.t); d.t.execute(d.t.request(a.type, a.amount, 1), 1); } else { look(); d.start(); } }
  d.dispose(); out.engine = eng; out.dealer = d; return out;
}

for (const format of C.CASH_FORMATS) {
  test(format + ': the Workbench reads and tracks every frame of a cash session (straddle, rake, rebuys, top-ups, players joining / leaving / sitting out)', () => {
    const r = readSession(format, C.ACCEPTANCE_PRESET, 60, format === 'cash-6max' ? 11 : 12);
    assert.deepEqual(r.ocr, [], 'every frame recognised'); assert.deepEqual(r.rejected.slice(0, 3), [], 'every reading accepted by the hand tracker');
    assert.ok(r.frames > 400); const ts = r.engine.trackingStatus(); assert.notEqual(ts.status, 'tournament-complete'); assert.equal(ts.untrackedHands, 0);
    const a = r.dealer.audit.summary(); assert.equal(a.problems, 0); assert.ok(a.stats.straddles > 10, 'straddled hands read'); assert.ok(a.stats.rakedHands > 10, 'raked hands read');
    const ev = r.engine.tour.events.map((e) => e.kind); assert.ok(!ev.includes('eliminated') && !ev.includes('tournament-complete'), 'no tournament seating on a cash table');
  });
}

test('heads-up cash: a player who loses every chip is not the end of a tournament; the Workbench keeps tracking after the rebuy', () => {
  const r = readSession('cash-6max', { stacks: [2000, 2000, 0, 0, 0, 0], minBuyIn: 2000, maxBuyIn: 2000, rebuy: 'automatic', rakePercent: 5, rakeCap: 50 }, 80, 21);
  assert.deepEqual(r.rejected.slice(0, 3), []); assert.ok(r.dealer.session.counts.rebuysAuto >= 1, 'somebody busted and rebought');
  assert.equal(r.engine.tour.complete, null); assert.notEqual(r.engine.trackingStatus().status, 'tournament-complete');
  assert.ok(r.engine.tour.events.some((e) => e.kind === 'busted'), 'the bust is recorded as busted (not eliminated)');
  // the same frames with tournament rules would have ended the "tournament" - the cash option is what keeps the table running
  assert.throws(() => new HS.HandStateEngine(1, { seats: 6, tournament: 'strict', cash: true }), /tournament rules off/);
});

const TOOL = path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), env = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };
for (const format of C.CASH_FORMATS) {
  test('Workbench cash session on ' + format + ' tables (fake host): hands completed, no incorrect action, audit clean, accounting reconciles', { timeout: 330000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m3-wb-')), out = path.join(dir, 'r.json');
    try {
      const r = cp.spawnSync(process.execPath, [TOOL, '--fake', '--suite', 'cash', '--format', format, '--hands', '20', '--max-minutes', '4', '--out', out], { cwd: ROOT, encoding: 'utf8', env: env(), timeout: 320000 });
      assert.equal(r.status, 0, (r.stdout || '').slice(-2500) + (r.stderr || '').slice(-1500));
      const j = JSON.parse(fs.readFileSync(out, 'utf8')); assert.equal(j.overall, 'PASS'); assert.equal(j.tableFormat, format);
      const s = j.scenarios[0], c = s.checks; assert.ok(c.every((x) => x.pass || x.warning), JSON.stringify(c.filter((x) => !x.pass)));
      assert.ok(c.some((x) => /independent rules audit/.test(x.name) && x.pass)); assert.ok(c.some((x) => /accounting reconciles/.test(x.name) && x.pass));
      assert.ok(s.metrics.completedHands >= 20); assert.equal(s.metrics.incorrectActions, 0); assert.equal(s.metrics.tournamentsCompleted, 0);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}

test('--suite cash needs a cash format; cash formats are refused by the tournament suites (exit code 2, nothing played)', () => {
  for (const a of [['--suite', 'cash'], ['--suite', 'cash', '--format', 'tournament-6max'], ['--suite', 'campaign', '--format', 'cash-8max'], ['--suite', 'cash', '--format', 'cash-9max']]) {
    const r = cp.spawnSync(process.execPath, [TOOL, '--fake', ...a, '--out', path.join(os.tmpdir(), 'em-0370m3-never.json')], { cwd: ROOT, encoding: 'utf8', env: env(), timeout: 60000 });
    assert.equal(r.status, 2, a.join(' ') + ' ' + r.stderr); assert.match(r.stderr, /format|cash/);
  }
});

// 0.37.0 Milestone 3, found by Windows CI (run 47212488885): the acceptance tool registered every table with a 1-hour authorization, so a
// cash run with a 120-minute budget was emergency-stopped ('QA authorization expired') after about 60 minutes. The safety check itself
// was right; the tool now asks for an authorization that covers the run (at most 8 hours, still enforced by the executor and the driver).
test('acceptance tool: the authorization covers the run, 1 hour for runs of 45 minutes or less, never more than 8 hours', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'gameplay-acceptance-0362m3.cjs'), 'utf8');
  const m = src.match(/function authHoursFor\(seconds\) \{[^\n]*\}/); assert.ok(m, 'authHoursFor present');
  const authHoursFor = new Function(m[0] + '; return authHoursFor;')();
  assert.equal(authHoursFor(90), 1); assert.equal(authHoursFor(1800), 1); assert.equal(authHoursFor(45 * 60), 1);
  assert.equal(authHoursFor(40 * 60), 1); assert.equal(authHoursFor(120 * 60), 3); assert.equal(authHoursFor(100 * 3600), 8);
  assert.match(src, /M2\.register\(env, sl\.w, \{ authHours: authHoursFor\(o\.seconds\) \}\)/, 'the slots of the stability, campaign and cash suites use it');
  const M2 = require('../tools/lifecycle-acceptance-0362m2.cjs'), TE = require('../src/test-executor.js');
  const env = await M2.fakeEnv(), fx = env.fixture(1, { format: 'cash-6max' }), [w] = await fx.ready();
  try {
    for (const [hours, expectMin] of [[undefined, 59], [3, 179]]) {
      const r = await M2.register(env, w, hours ? { authHours: hours } : {}), left = (r.auth.qa.expiresAt - Date.now()) / 60000;
      assert.ok(left > expectMin - 1 && left <= expectMin + 0.1, 'expiry ' + left.toFixed(1) + ' min'); assert.equal(TE.validateAuthorization(r.auth.qa, Date.now()).valid, true);
      assert.equal(TE.validateAuthorization(r.auth.qa, r.auth.qa.expiresAt + 1).valid, false, 'still expires');
      assert.equal(r.auth.simulator.expiresAtUnixMs, r.auth.qa.expiresAt);
    }
  } finally { await fx.stop(); await env.stop(); }
});
