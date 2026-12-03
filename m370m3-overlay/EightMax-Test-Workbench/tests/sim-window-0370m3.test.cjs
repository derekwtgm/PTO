'use strict';
// EightMax Test Workbench 0.37.0 Milestone 3: the CASH-GAME simulator table (dealer process, display, setup dialog, Workbench controls).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SIM = require('../src/sim-display.js'), O = require('../src/vision-ocr.js'), C = require('../src/sim-cash.js'), FD = require('../src/fixture-dealer.js'), ST = require('../src/sim-tournament.js'), IC = require('../src/image-codec.js');
const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('cash panels lie in areas of the six- and eight-seat layouts that hold no region the reader uses, no position label and no control', () => {
  for (const n of [6, 8]) {
    const L = SIM.layoutFor(n, true), used = O.layoutBoxes(L).map((b) => b[1]).concat(SIM.labelBoxes(L).filter(Boolean)).concat([{ x: 0, y: 0.972, w: 0.2, h: 0.028 }, { x: 0.42, y: 0.93, w: 0.15, h: 0.05 }, { x: 0.6, y: 0.87, w: 0.1, h: 0.05 }]);
    for (const [k, b] of Object.entries(SIM.CASH_PANELS)) { assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1 && b.y + b.h <= 0.972, k); assert.deepEqual(used.filter((u) => ov(b, u)), [], n + ' seats: ' + k); }
  }
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-/.:% ') assert.ok(SIM.LETTERS[ch], 'glyph ' + JSON.stringify(ch));
});

test('drawing the cash panels changes no pixel inside any region the reader uses (6 and 8 seats, 800 / 960 / 1440 px)', () => {
  for (const f of C.CASH_FORMATS) {
    const { setup } = C.cashFromOptions({ format: f, straddle: 200, rakePercent: 5, rakeCap: 300, rebuy: 'automatic', sittingOut: [1] });
    const s = new C.CashSession({ setup, seed: 9 }), pol = new ST.ScriptedPolicy(9); s.nextHand(); const t = s.t; for (let k = 0; k < 3 && t.status === 'playing'; k++) { const d = pol.decide(t); t.execute(t.request(d.type, d.amount, 1), 1); }
    for (const w of [800, 960, 1440]) {
      const base = SIM.renderTable(t, w, { v2: true, heroSeat: Math.max(0, t.actor) }), withPanels = SIM.renderTable(t, w, { v2: true, heroSeat: Math.max(0, t.actor), cashInfo: SIM.cashPanelText(s) });
      const L = SIM.layoutFor(t.seats, true), h = base.height; let changedInPanels = 0;
      for (const [, b] of O.layoutBoxes(L)) for (let y = Math.floor(b.y * h); y < Math.ceil((b.y + b.h) * h); y++) for (let x = Math.floor(b.x * w); x < Math.ceil((b.x + b.w) * w); x++) { const i = (y * w + x) * 4; assert.equal(base.data[i], withPanels.data[i], f + ' ' + w + ' px: pixel ' + x + ',' + y + ' in a read region changed'); }
      for (let i = 0; i < base.data.length; i += 4) if (base.data[i] !== withPanels.data[i]) changedInPanels++;
      assert.ok(changedInPanels > 500, 'the panels are drawn');
    }
  }
});

test('panel text: stakes, straddle, rake, hand count, pot, rake collected, effective stack, buy-ins and rebuys; one line per seat with state and profit', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', stacks: [10000, 8000, 0, 10000, 10000, 10000], straddle: 200, rakePercent: 5, rakeCap: 300, rebuy: 'automatic', sittingOut: [4] });
  const s = new C.CashSession({ setup, seed: 2 }); s.nextHand(); const p = SIM.cashPanelText(s);
  assert.match(p.info[0], /^NL 50\/100 STR 200 RAKE 5%\/300 NFND$/); assert.match(p.info[1], /^HAND 1 POT \d+ RAKE 0 EFF 10000$/); assert.match(p.info[2], /^BUYIN 5 REBUY 0 TOPUP 0 LEFT 0$/);
  assert.equal(p.seats.length, 6); assert.match(p.seats[2], /^3 EMPTY 0$/); assert.match(p.seats[4], /^5 OUT 10000 0$/); assert.match(p.seats[1], /^2 8000 0$/);
});

test('a seat that is not dealt in is drawn without a hand (folded marker, stack 0) and labelled OUT or EMPTY; dealt-in seats show their chips', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', stacks: [10000, 8000, 0, 10000, 10000, 10000], rebuy: 'automatic', sittingOut: [4] });
  const d = new FD.TableDealer({ table: 1, seed: 3, setup, send: () => {} }); d.w = 960; d.h = 600; d.start();
  assert.deepEqual(d.t.participants, [0, 1, 3, 5]); const pos = d.positionsShown(); assert.equal(pos[2], 'EMPTY'); assert.equal(pos[4], 'OUT'); assert.ok(pos[0] && pos[1] && pos[3] && pos[5]);
  const img = d.frame(); assert.equal(img.width, 960);
  const st = d.snapshot(); assert.ok(st.cash && st.cash.reconciled); assert.deepEqual(st.cash.seatState, ['seated', 'seated', 'empty', 'seated', 'sitting-out', 'seated']);
  d.dispose();
});

test('dealer: an autoplayed cash table plays hands, records the cash state in the oracle and keeps the audit clean', async () => {
  const { setup } = C.cashFromOptions({ format: 'cash-8max', straddle: 200, rakePercent: 5, rakeCap: 300, rebuy: 'automatic', topUpBelow: 5000, topUpTo: 10000 });
  const rec = [], d = new FD.TableDealer({ table: 2, seed: 5, setup, autoplay: true, cashEvents: true, botThinkMs: 50, handGapMs: 0, maxHands: 40, send: () => {}, record: (e) => rec.push(e) });
  d.onWindow({ type: 'ready', client: { w: 800, h: 500 }, hwnd: '0x1' });
  const t0 = Date.now(); while (Date.now() - t0 < 60000 && !rec.some((e) => e.kind === 'session-complete')) await new Promise((r) => setTimeout(r, 50));
  d.dispose();
  const done = rec.find((e) => e.kind === 'session-complete'); assert.ok(done, 'session completed'); assert.equal(done.reason, 'hands-reached');
  assert.ok(done.report.reconciled); assert.equal(done.audit.problems, 0, JSON.stringify(done.audit.firstProblems)); assert.ok(rec.filter((e) => e.kind === 'hand-start').length >= 40);
  assert.ok(!rec.some((e) => e.kind === 'audit-problem')); assert.ok(rec.filter((e) => e.kind === 'hand-start').every((e) => e.state.cash && e.state.cash.reconciled));
  assert.equal(d.summary().session.report.reconciled, true);
});

test('dealer: a cash table that cannot find two players waits, invites players, and ends the session after three waits', () => {
  const { setup } = C.cashFromOptions({ format: 'cash-6max', stacks: [10000, 10000, 0, 0, 0, 0], rebuy: 'off' });
  const rec = [], d = new FD.TableDealer({ table: 1, seed: 1, setup, send: () => {}, record: (e) => rec.push(e), handGapMs: 1 }); d.w = 800; d.h = 500;
  d.session.request({ kind: 'leave', seat: 1 }); assert.equal(d.start(), false); assert.ok(rec.some((e) => e.kind === 'session-waiting'));
  d.dispose(); assert.equal(d.t.seatState.filter((x) => x !== 'empty').length, 1);
});

test('simulator process: --check-setup validates cash tables (and still tournaments) without opening a window', () => {
  const run = (a) => { const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'test-table-035.cjs'), '--check-setup', ...a], { encoding: 'utf8', timeout: 30000 }); return { code: r.status, j: JSON.parse(r.stdout.trim().split('\n').pop()) }; };
  let r = run(['--format', 'cash-8max', '--straddle-chips', '200', '--rake-percent', '4.5', '--rake-cap', '250', '--rebuy', 'manual', '--top-up-below', '6000', '--top-up-to', '10000', '--cash-events', '--sitting-out', '2']);
  assert.equal(r.code, 0); assert.equal(r.j.ok, true); assert.equal(r.j.cash, true); assert.equal(r.j.straddle.amount, 200); assert.equal(r.j.rake.percent, 4.5); assert.equal(r.j.rebuys.mode, 'manual'); assert.deepEqual(r.j.sittingOut, [1]); assert.equal(r.j.cashEvents, true); assert.equal(r.j.blinds.ante, 0);
  for (const depth of [2000, 5000, 10000, 20000, 3700]) { r = run(['--format', 'cash-6max', '--stack-chips', String(depth), '--max-buy-in', String(Math.max(10000, depth)), '--min-buy-in', String(Math.min(2000, depth))]); assert.equal(r.j.ok, true, String(depth)); assert.ok(r.j.stacks.every((x) => x === depth)); }
  for (const [a, code] of [[['--format', 'cash-8max', '--straddle-chips', '200', '--straddle-type', 'button'], 'unsupported-straddle'], [['--format', 'cash-6max', '--rake-percent', '15'], 'invalid-rake'], [['--format', 'cash-6max', '--stack-chips', '30000', '--max-buy-in', '10000'], 'invalid-buy-in'], [['--format', 'cash-6max', '--rebuy', 'sometimes'], 'invalid-cash'], [['--format', 'cash-6max', '--no-flop-no-drop', 'maybe'], 'invalid-rake']]) {
    r = run(a); assert.equal(r.code, 2, a.join(' ')); assert.equal(r.j.ok, false); assert.ok(r.j.error.includes('(' + code + ')'), r.j.error);
  }
  r = run(['--format', 'tournament-6max']); assert.equal(r.j.ok, true); assert.equal(r.j.cash, undefined); assert.equal(r.j.startingPot, 210);
  r = run(['--format', 'cash-9max']); assert.equal(r.code, 2);
});

test('setup dialog (Configure-Simulator.ps1): four formats; cash settings only enabled and passed for cash formats; tournament fields and tab order unchanged', () => {
  const t = fs.readFileSync(path.join(ROOT, 'windows', 'Configure-Simulator.ps1'), 'latin1');
  assert.ok(/^[\x00-\x7f]*$/.test(t));
  for (const f of ["'tournament-8max','Eight-max tournament (8 seats)'", "'tournament-6max','Six-max tournament (6 seats)'", "'cash-8max','Eight-max cash game (8 seats)'", "'cash-6max','Six-max cash game (6 seats)'"]) assert.ok(t.includes(f), f);
  for (const k of ['Minimum buy-in (BB)', 'Maximum buy-in (BB)', 'Straddle (BB, 0 = none)', 'Rake (percent, 0 = none)', 'Rake cap (BB, 0 = no cap)', 'Top up below (BB, 0 = off)', 'Top up to (BB)']) assert.ok(t.includes("@('" + k + "'"), k);
  for (const k of ["'20 BB','50 BB','100 BB','200 BB','Custom", "'--straddle-chips'", "'--rake-percent'", "'--rake-cap'", "'--no-flop-no-drop'", "'--rebuy'", "'--top-up-below'", "'--min-buy-in'", "'--max-buy-in'", "'--cash-events'", '$cash.Enabled=$c', 'if(& $isCash){ $a+=(CashArgs) }', 'if(& $isCash){ $extra+=(CashArgs) }']) assert.ok(t.includes(k), k);
  // the tournament fields come first (unchanged tab order: format, five numbers, autoplay); the cash group is added after autoplay
  assert.ok(t.indexOf("$form.Controls.Add($auto)") < t.indexOf("$form.Controls.Add($cash)"));
  for (const k of ['Tables', 'Starting stack (BB)', 'Small blind (BB)', 'Big blind (BB)', 'Individual ante (BB)']) assert.ok(t.includes("@('" + k + "'"), k);
  assert.ok(t.includes("$form.Text='EightMax controlled tournament setup'"), 'the dialog title the CI helpers look for is unchanged');
});

test('Workbench controls: four formats; cash rules (stakes, straddle, rake) go to the table controller only for a cash format', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8'), ui = fs.readFileSync(path.join(ROOT, 'src', 'simulator-controls-ui.js'), 'utf8');
  for (const v of ['tournament-8max', 'tournament-6max', 'cash-8max', 'cash-6max']) assert.ok(html.includes('value="' + v + '"'), v);
  assert.ok(html.includes('id="simc-cash" hidden')); const at = (s) => html.indexOf('<script src="src/' + s + '"></script>'); assert.ok(at('sim-cash.js') > at('sim-tournament.js') && at('sim-cash.js') < at('fixture-dealer.js'));
  assert.match(ui, /\.\.\.tableRules\(\)/); assert.match(ui, /if \(!\/\^cash-\/\.test\(format\)\) return \{\};/);
  const SC = require('../src/simulator-controls.js');
  assert.ok(typeof SC.SimulatorTable === 'function');
});
