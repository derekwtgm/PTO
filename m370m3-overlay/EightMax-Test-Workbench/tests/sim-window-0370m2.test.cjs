'use strict';
// EightMax Test Workbench 0.37.0 Milestone 2: the six-max / eight-max simulator WINDOW side (Linux part):
//   position labels on the table picture, the dealer's window protocol for both formats (operator buttons and autoplay), the frames
//   read back by the Workbench recognition (the same reader the controller uses), the --check-setup launcher path, the setup dialog
//   and the dashboard format selection. The Windows window itself (EightMaxTestTable.exe) is unchanged and runs in Windows CI.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const EM = require('../src/engine.js'), O = require('../src/vision-ocr.js'), SIM = require('../src/sim-display.js'), FD = require('../src/fixture-dealer.js'), ST = require('../src/sim-tournament.js');
const IC = require('../src/image-codec.js'), SC = require('../src/simulator-controls.js'), HS = require('../src/hand-state.js');
const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('position labels: one box per seat for 2 to 8 seats (v1 and v2 layouts), inside the table, overlapping nothing that is read', () => {
  for (const v2 of [false, true]) for (let n = 2; n <= 8; n++) {
    const L = SIM.layoutFor(n, v2), boxes = SIM.labelBoxes(L), read = O.layoutBoxes(L).map((b) => b[1]);
    assert.equal(boxes.length, n); assert.ok(boxes.every(Boolean), n + (v2 ? ' v2' : ' v1') + ': a seat has no label place');
    for (const b of boxes) { assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1 && b.y + b.h <= 1); for (const r of read) assert.ok(!ov(b, r), 'label overlaps a recognition region'); }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(!ov(boxes[i], boxes[j]), 'labels overlap each other');
  }
  for (const ch of 'BTNSUGHJCOMP+/1') assert.ok(SIM.LETTERS[ch], 'glyph ' + ch);
});

test('labelled frames are still read exactly (6 and 8 seats, every hero seat, several widths)', () => {
  for (const n of [6, 8]) {
    const { setup } = ST.setupFromOptions({ format: n === 6 ? 'tournament-6max' : 'tournament-8max', stack: 2500 }); const t = ST.newTable(1, 40 + n, setup, { audit: true }); t.startHand();
    for (const w of [800, 960, 1280]) { const reader = SC.tableReader(1, n, w); for (let hero = 0; hero < n; hero++) {
      const r = reader.observe(SIM.renderTable(t, w, { v2: true, heroSeat: hero, positions: t.audit.positions() }), { heroSeat: hero }); assert.equal(r.ok, true, n + '/' + w + '/' + hero + ' ' + JSON.stringify(r.reasons));
      assert.equal(r.observation.seats.length, n); assert.equal(r.observation.button, t.dealer); assert.equal(r.observation.actor, t.actor);
      assert.deepEqual(r.observation.seats.map((s) => s.stack), t.players.map((p) => p.stack)); assert.deepEqual(r.observation.seats.map((s) => s.bet), t.players.map((p) => p.bet));
    } }
  }
});

async function autoplay(format, seed, stack) {
  const { setup } = ST.setupFromOptions({ format, stack, sb: 50, bb: 100, ante: 10 }), recs = [], reads = { ok: 0, bad: [] }; let frames = 0;
  const reader = SC.tableReader(1, setup.seats, 800), eng = new HS.HandStateEngine(1, { seats: setup.seats, expectedLayout: 'eightmax-' + setup.seats + 'max-v2' });
  const d = new FD.TableDealer({ table: 1, seed, setup, autoplay: true, botThinkMs: 50, handGapMs: 1, record: (e) => recs.push(e), send: (m) => {
    if (m.type !== 'frame') return; frames++; if (frames % 3) return;
    const r = reader.observe(IC.decodePng(Buffer.from(m.png, 'base64')), { heroSeat: d.view });
    if (!r.ok) { reads.bad.push(r.reasons); return; }
    const o = r.observation, same = JSON.stringify(o.seats.map((s) => s.stack)) === JSON.stringify(d.t.players.map((p) => p.stack)) && o.button === d.t.dealer && JSON.stringify(o.board) === JSON.stringify(d.t.board);
    if (same) reads.ok++; else reads.bad.push({ read: o.seats.map((s) => s.stack), table: d.t.players.map((p) => p.stack) });
  } });
  d.onWindow({ type: 'ready', client: { x: 0, y: 0, w: 800, h: 500 }, hwnd: '0x10' });
  const t0 = Date.now(); while (!d.t.tournamentComplete && Date.now() - t0 < 120000) await sleep(20);
  d.closed = true; clearTimeout(d.timer); clearTimeout(d.botTimer); clearTimeout(d.holdTimer); clearTimeout(d.actTimer);
  return { d, recs, reads, frames, s: d.summary(), eng };
}
for (const [format, n] of [['tournament-6max', 6], ['tournament-8max', 8]]) {
  test(format + ': autoplay window protocol plays a complete tournament; the audit finds nothing; every frame read back matches the table', { timeout: 180000 }, async () => {
    const { d, recs, reads, frames, s } = await autoplay(format, 7 + n, 1500);
    assert.equal(d.t.tournamentComplete, true); assert.ok(d.t.hand >= 3); assert.ok(frames > 20);
    assert.equal(s.format, format); assert.equal(s.seats, n); assert.equal(s.autoplay, true); assert.equal(s.audit.problems, 0, JSON.stringify(s.audit.firstProblems));
    assert.equal(recs.filter((r) => r.kind === 'audit-problem').length, 0); assert.ok(recs.some((r) => r.kind === 'tournament-complete'));
    const tc = recs.find((r) => r.kind === 'tournament-complete'); assert.ok(tc.audit && tc.audit.ok, 'the oracle records the audit with the tournament result');
    assert.equal(d.t.players.filter((p) => p.stack > 0).length, 1); assert.equal(d.t.players.reduce((a, p) => a + p.stack, 0), 1500 * n);
    assert.equal(s.state.positions.length, n);
    assert.equal(reads.bad.length, 0, JSON.stringify(reads.bad.slice(0, 2))); assert.ok(reads.ok > 5);
  });
}

test('six-max: actions sent by the window buttons are applied for the player to act and audited (operator play, no autoplay)', async () => {
  const { setup } = ST.setupFromOptions({ format: 'tournament-6max', stack: 2000 }), recs = [];
  const d = new FD.TableDealer({ table: 2, seed: 3, setup, handGapMs: 1, record: (e) => recs.push(e), send: () => {} });
  d.onWindow({ type: 'ready', client: { x: 0, y: 0, w: 800, h: 500 }, hwnd: '0x20' });
  let k = 0; const start = d.t.hand;
  while (k < 400 && d.t.hand < start + 4) {
    if (d.t.status !== 'playing') { await sleep(5); k++; continue; }
    const l = d.t.legal(), seat = d.t.actor, before = d.counts.accepted;
    d.onWindow({ type: 'action', control: l.canCheck ? 'check' : 'call', wager: '', rev: d.rev }); assert.equal(d.counts.accepted, before + 1, 'action of seat ' + seat + ' accepted'); k++;
  }
  d.closed = true; clearTimeout(d.timer); clearTimeout(d.botTimer);
  assert.ok(d.t.hand >= start + 3, 'several hands played through the window buttons'); assert.equal(d.audit.problemCount, 0, JSON.stringify(d.audit.problems.slice(0, 2)));
  assert.equal(recs.filter((r) => r.kind === 'audit-problem').length, 0);
});

test('the eight-max dealer without a setup is unchanged (eight seats, legacy stacks option, no autoplay)', () => {
  const d = new FD.TableDealer({ table: 3, seed: 5, stacks: [600, 600, 600, 600, 600, 600, 600, 600], blinds: { sb: 50, bb: 100, ante: 10 }, send: () => {} });
  assert.equal(d.seats, 8); assert.equal(d.autoplay, false); assert.equal(d.t.players.length, 8); assert.equal(d.isHero(3), true);
});

const node = (args) => cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'test-table-035.cjs'), ...args], { encoding: 'utf8', timeout: 30000 });
test('launcher --check-setup: validates both formats and refuses bad setups with a reason, without opening a window', () => {
  for (const [f, n] of [['tournament-6max', 6], ['tournament-8max', 8]]) {
    const r = node(['--check-setup', '--format', f, '--stack-chips', '3000', '--sb-chips', '100', '--bb-chips', '200', '--ante-chips', '20']); assert.equal(r.status, 0, r.stdout + r.stderr);
    const j = JSON.parse(r.stdout); assert.equal(j.ok, true); assert.equal(j.seats, n); assert.deepEqual(j.blinds, { sb: 100, bb: 200, ante: 20 }); assert.equal(j.stacks.length, n);
  }
  // 0.37.0 Milestone 3 (justified expectation change): cash-6max is now a playable format (tests/sim-window-0370m3.test.cjs checks its
  // --check-setup); an unknown format takes its place as the refused case.
  for (const bad of [['--format', 'cash-9max'], ['--format', 'tournament-6max', '--stacks', '100,100,100,100,100,100,100,100'], ['--format', 'tournament-6max', '--sb-chips', '300', '--bb-chips', '200'], ['--format', 'tournament-6max', '--hero-seats', '7']]) {
    const r = node(['--check-setup', ...bad]); assert.equal(r.status, 2, bad.join(' ')); const j = JSON.parse(r.stdout); assert.equal(j.ok, false); assert.ok(j.error.length > 5);
  }
});

test('setup dialog (Configure-Simulator.ps1): ASCII, format choice for six-max and eight-max, validated before launch, passes --format', () => {
  const t = fs.readFileSync(path.join(ROOT, 'windows', 'Configure-Simulator.ps1'), 'latin1');
  assert.ok(/^[\x00-\x7f]*$/.test(t)); assert.ok(t.includes("'tournament-8max','Eight-max tournament (8 seats)'") && t.includes("'tournament-6max','Six-max tournament (6 seats)'"));
  assert.ok(t.includes("'--check-setup'") && t.includes('--format $fmt') && t.includes('tools\\test-table-035.cjs')); assert.ok(t.includes("Starting stack (BB)") && t.includes('Individual ante (BB)') && t.includes('Small blind (BB)'));
  assert.ok(t.includes("$extra+='--autoplay'"), 'autoplay only when chosen');
  for (const k of ['Tables', 'Starting stack (BB)', 'Small blind (BB)', 'Big blind (BB)', 'Individual ante (BB)']) assert.ok(t.includes("@('" + k + "'"), k);
});

test('dashboard: table-format selection in Simulator Controls and the simulator modules load before the dealer (source and START.html)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8'), ui = fs.readFileSync(path.join(ROOT, 'src', 'simulator-controls-ui.js'), 'utf8');
  assert.ok(html.includes('id="simc-format"') && html.includes('value="tournament-6max"') && html.includes('value="tournament-8max"'));
  const at = (s) => html.indexOf('<script src="src/' + s + '"></script>'); for (const m of ['position-map.js', 'game-format.js', 'hand-ledger.js', 'engine.js', 'sim-audit.js', 'sim-tournament.js']) assert.ok(at(m) >= 0 && at(m) < at('fixture-dealer.js'), m);
  assert.ok(at('sim-audit.js') < at('sim-tournament.js'));
  assert.match(ui, /seats: tableSeats\(\)/); assert.match(ui, /function tableSeats\(\)/);
  const start = fs.readFileSync(path.join(ROOT, 'START.html'), 'utf8'); assert.ok(start.includes('root.WorkbenchSimTournament = factory') && start.includes('root.WorkbenchSimAudit = factory') && start.includes('id="simc-format"'));
});

test('the Workbench table controller reads six seats when told so, eight by default', () => {
  assert.equal(SC.tableReader(1, 6, 960).seats, 6); assert.equal(SC.tableReader(1, undefined, 960).seats, 8);
  const e = new HS.HandStateEngine(1, { seats: 6, expectedLayout: 'eightmax-6max-v2', sb: 100, bb: 200, ante: 20 }); assert.equal(e.seats, 6);
});
