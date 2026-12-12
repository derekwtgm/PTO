#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: RECORD SIMULATOR HANDS as full-information records (src/recorded-hand.js format
 * 'eightmax-workbench-recorded-hand' v1, one JSON line per hand) for OFFLINE replay and solver analysis. The unmodified simulator plays;
 * src/hand-recorder.js observes the table and every hand is replayed independently (src/hand-replay.js, hand-ledger.js rules engine) and
 * marked with replayCheck. Output is deterministic: the same arguments give a byte-identical file (no clock, fixed seeds).
 *
 * (a) Scripted play (port of the verified scratch record-hands2.cjs):
 *   node tools/record-hands-0370m64.cjs --mode tournament|cash [--format tournament-8max|tournament-6max|cash-8max|cash-6max]
 *        [--seed 7] [--hands 20] [--style mixed|passive|aggressive] [--independent] [--out FILE.jsonl]
 *        tournament: [--preset fixed-25bb|standard-time|turbo-hands|...] [--stack 2500] [--stacks a,b,...] [--sb 50 --bb 100 --ante 10]
 *                    [--ante-type individual|big-blind|none] [--dealer-seat N] [--payout top-3 --prize-pool 1000 (session: ICM context)]
 *        cash:       [--stack 10000] [--stacks a,b,...] [--sb 50 --bb 100 --ante 0] [--straddle 200] [--rake 5 --rake-cap 300]
 *                    [--no-flop-no-drop on|off] [--cash-events]
 *   --independent (tournament): every hand starts from the configured stacks (engine persistentStacks:false; at least 210 chips a seat).
 *   Without it a TournamentSession plays one tournament on a simulated clock (12 s per deal, 6 s per action).
 * (b) A scripted SPOT on the real simulator table:  --scenario SCRIPT [--out FILE.jsonl] [--show-decision]
 *   SCRIPT = a JSON object (inline, or a file holding it): { format, stackBB | stacks (chips per seat, 0 = empty) | stacksBB, sb, bb, ante,
 *   anteType, straddle (chips), rake: {percent, cap, noFlopNoDrop}, seed, button, fillFolds, then: 'passive'|'mixed'|'aggressive'|'checkdown'|'stop',
 *   tournamentContext: {payouts, playersLeft, otherStacks}, label,
 *   line: [{pos: 'CO' | seat: 7, type: 'fold'|'check'|'call'|'raise'|'bet'|'allin', toBB: 2.5 | to: 250 (chips), street?, decision?}] }
 *   sb / bb / ante / straddle / to / stacks are chips (100 = 1 BB by default); toBB / stackBB / stacksBB are big blinds.
 *   fillFolds: every seat that acts before the first step folds. Each step must be the table's player to act and a legal action, otherwise
 *   the tool refuses (exit 2) and says why. After the line the hand is finished by 'then' ('stop' leaves it unfinished: result null,
 *   pendingDecision = the decision of the player to act). source.scenario.heroActionIndex = the step marked decision:true, else the first
 *   action after the line (the pending decision with 'stop').
 * (c) Rebuild full hands (hole cards and board) from a fixture DEALER ORACLE (tools/test-table-035.cjs --oracle-dir; port of the verified
 *   scratch oracle-to-hands.cjs):  --from-oracle ORACLE.jsonl --table-seed N [setup options as in (a)] [--out FILE.jsonl]
 *   N = the dealer's seed: test-table-035 uses seed * 1000 + table + generation * 100003 (e.g. --seed 3, table 1 -> 3001). The setup options
 *   must be those the fixture ran with (defaults: the fixture's defaults). Every oracle state is compared with the rebuilt table.
 * Exit codes: 0 ok; 1 a replay check or an oracle comparison failed; 2 usage error or a scenario step / oracle event that cannot be played.
 * With --out the summary goes to stdout, otherwise the JSONL goes to stdout and the summary to stderr.
 */
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), src = (m) => require(path.join(ROOT, 'src', m));
const ST = src('sim-tournament.js'), SC = src('sim-cash.js'), TS = src('tournament-structure.js'), PM = src('position-map.js');
const RH = src('recorded-hand.js'), HR = src('hand-replay.js'), REC = src('hand-recorder.js');
const TOOL = 'tools/record-hands-0370m64.cjs';
const isInt = Number.isSafeInteger;

class UsageError extends Error { constructor(message) { super(message); this.name = 'UsageError'; this.exitCode = 2; } }
const usage = (m) => { throw new UsageError(m); };

// ------------------------------------------------------------------ setups shared by the modes
function numberOpt(o, k) { if (o[k] === undefined || o[k] === null) return undefined; const v = Number(o[k]); if (!Number.isFinite(v)) usage('--' + k + ' needs a number (' + o[k] + ')'); return v; }
function stacksOpt(v) { if (v === undefined) return undefined; const a = Array.isArray(v) ? v : String(v).split(',').map(Number); if (!a.every((x) => isInt(x) && x >= 0)) usage('--stacks needs whole chip amounts (a,b,c,...)'); return a; }

/** A tournament setup (sim-tournament.js setupFromOptions) from tool options. */
function tournamentSetup(o) {
  const sOpt = { preset: o.preset || 'fixed-25bb' };
  if (o.anteType) sOpt.anteType = o.anteType; if (o.stack !== undefined) sOpt.startingStack = o.stack;
  let structure; try { structure = TS.structureFromOptions(sOpt); } catch (e) { usage('Structure: ' + e.message); }
  const so = { format: o.format || 'tournament-8max', structure };
  for (const k of ['sb', 'bb', 'ante', 'stack', 'stacks', 'dealerSeat']) if (o[k] !== undefined) so[k] = o[k];
  if (o.payout) { try { so.payouts = TS.payoutPreset(o.payout, o.prizePool === undefined ? 1000 : o.prizePool); } catch (e) { usage('Payouts: ' + e.message); } }
  try { return ST.setupFromOptions(so).setup; } catch (e) { usage('Setup refused (' + (e.code || 'error') + '): ' + e.message); }
}
/** A cash setup (sim-cash.js cashFromOptions) from tool options. */
function cashSetup(o) {
  const co = { format: o.format || 'cash-8max', sb: o.sb === undefined ? 50 : o.sb, bb: o.bb === undefined ? 100 : o.bb, ante: o.ante === undefined ? 0 : o.ante, rebuy: o.rebuy || 'automatic' };
  if (o.stacks) co.stacks = o.stacks; else co.stack = o.stack === undefined ? 100 * co.bb : o.stack;
  if (o.straddle) co.straddle = o.straddle;
  if (o.rake) { co.rakePercent = o.rake; co.rakeCap = o.rakeCap || 0; if (o.noFlopNoDrop === false) co.noFlopNoDrop = false; }
  if (o.dealerSeat !== undefined) co.dealerSeat = o.dealerSeat;
  if (o.sittingOut) co.sittingOut = o.sittingOut;
  try { return SC.cashFromOptions(co).setup; } catch (e) { usage('Setup refused (' + (e.code || 'error') + '): ' + e.message); }
}
function summaryOf(records) {
  const text = RH.toJsonl(records);
  return { text, sha256: crypto.createHash('sha256').update(text).digest('hex'), replayOk: records.filter((r) => r.replayCheck && r.replayCheck.ok).length };
}

// ------------------------------------------------------------------ (a) scripted play
/** Play and record hands. o: tool options (see the header). Returns { records, summary }. */
function recordHands(o) {
  const mode = o.mode || 'tournament', cash = mode === 'cash', format = o.format || (cash ? 'cash-8max' : 'tournament-8max');
  if (!['tournament', 'cash'].includes(mode)) usage('--mode is tournament or cash');
  if (cash !== format.startsWith('cash-')) usage('--format ' + format + ' does not match --mode ' + mode);
  const seed = o.seed === undefined ? 7 : o.seed, want = o.hands === undefined ? 20 : o.hands, style = o.style || 'mixed';
  if (!isInt(seed) || seed < 0) usage('--seed is a whole number'); if (!isInt(want) || want < 1 || want > 100000) usage('--hands is 1 to 100000');
  if (!['mixed', 'passive', 'aggressive'].includes(style)) usage('--style is mixed, passive or aggressive');
  let G;
  if (cash) {
    const setup = cashSetup({ ...o, format }), s = new SC.CashSession({ setup, seed, id: 1, events: !!o.cashEvents });
    G = { setup, ses: s, t: s.t, policy: new ST.ScriptedPolicy(seed, style), simulator: 'sim-cash.js CashSession/CashTable', next: () => (s.nextHand() ? 'started' : 'waiting'), act: () => {}, level: null, ctx: null };
  } else if (o.independent) {
    const setup = tournamentSetup({ ...o, format }), t = ST.newTable(1, seed, setup, { persistentStacks: false, audit: true, label: 'independent' });
    // sim-audit assumes stacks carry over; every reset of an independent hand is reported as stack-carry / eliminated-returned (expected).
    if (t.audit) { const a = t.audit, orig = a.problem.bind(a); a.resetNoise = 0; a.problem = (code, m) => { if (code === 'stack-carry' || code === 'eliminated-returned') a.resetNoise++; return orig(code, m); }; }
    G = { setup, ses: null, t, policy: new ST.ScriptedPolicy(seed, style), simulator: 'sim-tournament.js TournamentTable (persistentStacks:false)', next: () => (t.startHand() === false ? 'complete' : 'started'), act: () => {}, level: () => 1, ctx: null };
  } else {
    const setup = tournamentSetup({ ...o, format }), ses = new ST.TournamentSession({ setup, seed, policy: new ST.ScriptedPolicy(seed, style) });
    const prizes = setup.payouts ? TS.prizeAmounts(setup.payouts) : null;
    G = { setup, ses, t: ses.t, policy: ses.policy, simulator: 'sim-tournament.js TournamentSession/TournamentTable', next: () => { ses.advance(ST.SIM_TIME.dealMs); return ses.nextHand(); }, act: () => ses.advance(ST.SIM_TIME.actionMs),
      level: () => ses.levelIndex + 1,
      ctx: prizes ? (t) => { const left = t.players.filter((p) => p.cards.length === 2).length; return { payouts: prizes.slice(0, left), playersLeft: left, otherStacks: [] }; } : null };
  }
  const t = G.t;
  const R = REC.attach(t, { formatId: format, tool: TOOL + ' --mode ' + mode, simulator: G.simulator, tableSeed: seed, policy: 'ScriptedPolicy(' + seed + ',' + style + ')', level: G.level, tournamentContext: G.ctx });
  let guard = 0, actions = 0;
  while (R.hands < want && guard++ < 5000000) {
    if (t.status === 'playing') { const d = G.policy.decide(t); t.execute(t.request(d.type, d.amount, 1), 1); G.act(); actions++; continue; }
    const r = G.next();
    if (r === 'complete' || (!cash && G.ses && G.ses.complete)) break;
    if (r === 'break') { G.ses.advance(Math.max(1, G.ses.breakRemainingMs)); continue; }
    if (r === 'waiting') break;
  }
  R.detach();
  const records = R.records, s = summaryOf(records), audit = t.audit ? t.audit.summary() : null;
  return { records, text: s.text, summary: { mode, format, seed, style, independent: !!o.independent && !cash, hands: records.length, actions, replayOk: s.replayOk + '/' + records.length,
    recorderErrors: R.errors.length, auditProblems: audit ? audit.problems : null,
    ...(audit && t.audit.resetNoise !== undefined ? { auditResetNoise: t.audit.resetNoise, auditUnexpected: audit.problems - t.audit.resetNoise } : {}), sha256: s.sha256 } };
}

// ------------------------------------------------------------------ (b) scenario
const SCRIPT_KEYS = new Set(['format', 'stackBB', 'stacks', 'stacksBB', 'sb', 'bb', 'ante', 'anteType', 'straddle', 'rake', 'seed', 'button', 'line', 'fillFolds', 'then', 'tournamentContext', 'label']);
const STEP_KEYS = new Set(['pos', 'seat', 'type', 'toBB', 'to', 'street', 'decision']);
class ScenarioError extends Error { constructor(message) { super(message); this.name = 'ScenarioError'; this.exitCode = 2; } }

/** Parse a scenario script: a JSON object (text) or an already-parsed object. Throws ScenarioError. */
function parseScenario(input) {
  let s = input;
  if (typeof input === 'string') { try { s = JSON.parse(input.trim().split('\n').filter((l) => l.trim())[0] || ''); } catch (e) { throw new ScenarioError('The scenario is not one JSON object: ' + e.message); } }
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new ScenarioError('The scenario is a JSON object');
  for (const k of Object.keys(s)) if (!SCRIPT_KEYS.has(k)) throw new ScenarioError('Unknown scenario field "' + k + '" (' + [...SCRIPT_KEYS].join(', ') + ')');
  const format = s.format || 'tournament-8max', cash = String(format).startsWith('cash-');
  if (!RH.FORMATS[format]) throw new ScenarioError('Unknown format "' + format + '" (' + Object.keys(RH.FORMATS).join(', ') + ')');
  const n = RH.FORMATS[format].maxSeats, bb = s.bb === undefined ? 100 : s.bb, sb = s.sb === undefined ? Math.floor(bb / 2) : s.sb;
  const chipsOk = (x) => isInt(x) && x >= 0;
  if (!chipsOk(bb) || bb <= 0 || !chipsOk(sb) || sb <= 0) throw new ScenarioError('sb and bb are whole chips above 0');
  const anteType = s.anteType || (cash ? 'none' : 'individual');
  if (!['individual', 'big-blind', 'none'].includes(anteType)) throw new ScenarioError('anteType is individual, big-blind or none');
  const ante = anteType === 'none' ? 0 : s.ante === undefined ? (cash ? 0 : anteType === 'big-blind' ? bb : Math.max(1, Math.round(bb / 10))) : s.ante;
  if (!chipsOk(ante)) throw new ScenarioError('ante is whole chips');
  const toChips = (x, what) => { const c = Math.round(x * bb); if (typeof x !== 'number' || !Number.isFinite(x) || Math.abs(c - x * bb) > 1e-6) throw new ScenarioError(what + ' ' + x + ' BB is not a whole number of chips (1 BB = ' + bb + ' chips)'); return c; };
  let stacks;
  if (s.stacks !== undefined) { if (!Array.isArray(s.stacks) || s.stacks.length !== n || !s.stacks.every(chipsOk)) throw new ScenarioError('stacks: ' + n + ' whole chip amounts (one per seat, 0 = empty)'); stacks = s.stacks.slice(); }
  else if (s.stacksBB !== undefined) { if (!Array.isArray(s.stacksBB) || s.stacksBB.length !== n) throw new ScenarioError('stacksBB: ' + n + ' amounts in BB'); stacks = s.stacksBB.map((x) => toChips(x, 'stack')); }
  else stacks = new Array(n).fill(toChips(s.stackBB === undefined ? (cash ? 100 : 25) : s.stackBB, 'stackBB'));
  const then = s.then === undefined ? 'passive' : s.then;
  if (!['passive', 'mixed', 'aggressive', 'checkdown', 'stop'].includes(then)) throw new ScenarioError('then is passive, mixed, aggressive, checkdown or stop');
  if (!Array.isArray(s.line)) throw new ScenarioError('line is a list of steps');
  const line = s.line.map((st, i) => {
    if (!st || typeof st !== 'object') throw new ScenarioError('Step ' + i + ' is not an object');
    for (const k of Object.keys(st)) if (!STEP_KEYS.has(k)) throw new ScenarioError('Step ' + i + ': unknown field "' + k + '"');
    if ((st.pos === undefined) === (st.seat === undefined)) throw new ScenarioError('Step ' + i + ' names either pos or seat');
    const type = st.type === 'bet' ? 'raise' : st.type;
    if (!['fold', 'check', 'call', 'raise', 'allin'].includes(type)) throw new ScenarioError('Step ' + i + ': type is fold, check, call, raise, bet or allin');
    if (type === 'raise' && (st.toBB === undefined) === (st.to === undefined)) throw new ScenarioError('Step ' + i + ': a raise gives toBB (big blinds) or to (chips)');
    if (type !== 'raise' && (st.toBB !== undefined || st.to !== undefined)) throw new ScenarioError('Step ' + i + ': only a raise has an amount');
    const to = type !== 'raise' ? null : st.to !== undefined ? st.to : toChips(st.toBB, 'Step ' + i + ': toBB');
    if (to !== null && !(isInt(to) && to > 0)) throw new ScenarioError('Step ' + i + ': to is whole chips');
    if (st.street !== undefined && !RH.STREETS.includes(st.street)) throw new ScenarioError('Step ' + i + ': street is preflop, flop, turn or river');
    return { ...(st.pos !== undefined ? { pos: String(st.pos) } : { seat: st.seat }), type, ...(to !== null ? { to } : {}), ...(st.street ? { street: st.street } : {}), ...(st.decision ? { decision: true } : {}) };
  });
  if (line.filter((x) => x.decision).length > 1) throw new ScenarioError('At most one step is the decision');
  const seed = s.seed === undefined ? 1 : s.seed, button = s.button === undefined ? 0 : s.button;
  if (!isInt(seed) || seed < 0) throw new ScenarioError('seed is a whole number'); if (!isInt(button) || button < 0 || button >= n) throw new ScenarioError('button is a seat 0..' + (n - 1));
  const out = { format, stacks, sb, bb, ante, anteType, seed, button, fillFolds: !!s.fillFolds, then, line };
  if (s.straddle !== undefined && s.straddle !== null && s.straddle !== 0) { if (!cash) throw new ScenarioError('A straddle is a cash-game setting'); out.straddle = s.straddle; }
  if (s.rake !== undefined && s.rake !== null) { if (!cash) throw new ScenarioError('A rake is a cash-game setting'); const r = s.rake; if (!r || typeof r !== 'object' || !(r.percent > 0)) throw new ScenarioError('rake is {percent, cap, noFlopNoDrop}'); out.rake = { percent: r.percent, cap: r.cap || 0, noFlopNoDrop: r.noFlopNoDrop !== false }; }
  if (s.tournamentContext !== undefined) { if (cash) throw new ScenarioError('A tournament context belongs to a tournament'); out.tournamentContext = s.tournamentContext; }
  if (s.label !== undefined) out.label = String(s.label);
  return out;
}

/** Drive the real simulator table through a scenario. Returns { record, summary }. Throws ScenarioError (exit 2) for an illegal step. */
function runScenario(input) {
  const sc = parseScenario(input), cash = sc.format.startsWith('cash-'), n = RH.FORMATS[sc.format].maxSeats, bb = sc.bb;
  let t;
  try {
    if (cash) {
      const setup = SC.cashFromOptions({ format: sc.format, stacks: sc.stacks, sb: sc.sb, bb: sc.bb, ante: sc.ante, dealerSeat: sc.button, minBuyIn: Math.min(sc.bb, ...sc.stacks.filter((x) => x > 0)),
        ...(sc.straddle ? { straddle: sc.straddle } : {}), ...(sc.rake ? { rakePercent: sc.rake.percent, rakeCap: sc.rake.cap, noFlopNoDrop: sc.rake.noFlopNoDrop } : {}) }).setup;
      t = SC.newCashTable(1, sc.seed, setup, { audit: true, label: 'scenario' });
    } else {
      const structure = TS.structureFromOptions({ preset: 'fixed-25bb', anteType: sc.anteType });
      const setup = ST.setupFromOptions({ format: sc.format, stacks: sc.stacks, sb: sc.sb, bb: sc.bb, ante: sc.ante, dealerSeat: sc.button, structure }).setup;
      t = ST.newTable(1, sc.seed, setup, { audit: true, label: 'scenario' });
    }
  } catch (e) { throw new ScenarioError('The simulator refuses the setup (' + (e.code || 'error') + '): ' + e.message); }
  const thenDesc = sc.then === 'stop' ? 'stop (unfinished hand)' : sc.then === 'checkdown' ? 'check / call down' : 'ScriptedPolicy(' + sc.seed + ',' + sc.then + ')';
  const R = REC.attach(t, { formatId: sc.format, tool: TOOL + ' --scenario', simulator: cash ? 'sim-cash.js CashTable' : 'sim-tournament.js TournamentTable', tableSeed: sc.seed,
    policy: 'scenario: scripted line' + (sc.fillFolds ? ' (folds filled before the first step)' : '') + '; then ' + thenDesc, level: cash ? null : () => 1,
    tournamentContext: sc.tournamentContext ? () => sc.tournamentContext : null });
  const fail = (m) => { R.detach(); throw new ScenarioError(m); };
  if (t.startHand() === false) fail('The simulator could not start a hand');
  if (t.dealer !== sc.button) fail('The button is on seat ' + t.dealer + ', not ' + sc.button + ' (the button rests only on a seat that is dealt in)');
  const asg = PM.assign(t.players.map((p, i) => ({ seatId: i, status: p.cards.length === 2 ? 'active' : 'eliminated' })), t.dealer);
  const name = (s) => (asg.positionOf[s] || 'seat ' + s) + ' (seat ' + s + ')', chipsBB = (x) => (x / bb) + ' BB';
  const act = (type, amount, what) => { try { t.execute(t.request(type, amount || 0, 1), 1); } catch (e) { fail(what + ': the simulator refused it: ' + e.message); } };
  let decisionIndex = null;
  sc.line.forEach((st, i) => {
    const what = 'Step ' + i + ' (' + (st.pos || 'seat ' + st.seat) + ' ' + st.type + (st.to ? ' to ' + chipsBB(st.to) : '') + ')';
    const seat = st.pos !== undefined ? asg.seatOf[st.pos] : st.seat;
    if (seat === undefined || !(seat >= 0 && seat < n) || t.players[seat].cards.length !== 2) fail(what + ': no such player at this table (positions: ' + asg.preflopOrder.map((s) => asg.positionOf[s]).join(' ') + ')');
    if (i === 0 && sc.fillFolds) {
      while (t.status === 'playing' && t.actor !== seat) {
        if (t.street !== 'preflop') fail(what + ': fillFolds reached the ' + t.street);
        if (t.legal().canCheck) fail(what + ': fillFolds would fold ' + name(t.actor) + ', who can check');
        act('fold', 0, 'fillFolds (' + name(t.actor) + ')');
      }
    }
    if (t.status !== 'playing') fail(what + ': the hand is already over');
    if (t.actor !== seat) fail(what + ': ' + name(t.actor) + ' is to act, not ' + name(seat));
    if (st.street && st.street !== t.street) fail(what + ': the ' + t.street + ' is being played, not the ' + st.street);
    const l = t.legal(); let type = st.type, amount = st.to || 0;
    if (type === 'allin') { if (l.canRaise) { type = 'raise'; amount = l.maxRaiseTo; } else if (l.toCall > 0) type = 'call'; else fail(what + ': no all-in is possible (nothing to call and raising is not open)'); }
    if (type === 'fold' && l.canCheck) fail(what + ': folding when checking is free is not a recorded action');
    if (type === 'check' && !l.canCheck) fail(what + ': cannot check facing ' + chipsBB(l.toCall) + ' to call');
    if (type === 'call' && l.toCall === 0) fail(what + ': there is nothing to call');
    if (type === 'raise') {
      if (!l.canRaise) fail(what + ': raising is not open to ' + name(seat) + ' (not reopened, or nobody can respond)');
      const lo = Math.min(l.minRaiseTo, l.maxRaiseTo);
      if (!(amount > t.currentBet && amount <= l.maxRaiseTo && (amount >= l.minRaiseTo || amount === l.maxRaiseTo))) fail(what + ': a raise is to ' + chipsBB(lo) + ' .. ' + chipsBB(l.maxRaiseTo) + (l.minRaiseTo > l.maxRaiseTo ? ' (all-in only)' : '') + ' (' + lo + '..' + l.maxRaiseTo + ' chips)');
    }
    if (st.decision) decisionIndex = R.current ? R.current.actions.length : null;
    act(type, type === 'raise' ? amount : 0, what);
  });
  const scripted = R.current ? R.current.actions.length : null;
  let record;
  if (sc.then === 'stop') {
    if (t.status !== 'playing') record = R.records[0];
    else { record = R.snapshotUnfinished(); }
  } else {
    const pol = sc.then === 'checkdown' ? null : new ST.ScriptedPolicy(sc.seed, sc.then);
    for (let guard = 0; t.status === 'playing' && guard < 1000; guard++) {
      const l = t.legal(), d = pol ? pol.decide(t) : { type: l.canCheck ? 'check' : 'call', amount: 0 };
      act(d.type, d.amount, 'then (' + sc.then + ')');
    }
    record = R.records[0];
  }
  R.detach();
  if (!record) throw new ScenarioError('The scenario produced no record');
  const heroActionIndex = decisionIndex !== null ? decisionIndex : scripted !== null ? scripted : record.actions.length;
  record.source.scenario = { script: sc, heroActionIndex, scriptedActions: scripted === null ? record.actions.length : scripted };
  // the replay check covers the whole record (source.scenario does not change it); re-run it so the record is checked as written
  const c = HR.replayHand(record); record.replayCheck = { ok: c.ok, problems: c.problems };
  const audit = t.audit ? t.audit.summary() : null;
  return { record, text: RH.toJsonl([record]), summary: { scenario: sc.label || null, format: sc.format, seed: sc.seed, hands: 1, actions: record.actions.length, heroActionIndex, finished: record.result !== null,
    replayOk: record.replayCheck.ok, replayProblems: record.replayCheck.problems.slice(0, 5), auditProblems: audit ? audit.problems : null, recordKey: RH.recordKey(record), sha256: crypto.createHash('sha256').update(RH.toJsonl([record])).digest('hex') } };
}

// ------------------------------------------------------------------ (c) dealer oracle -> full hands
/** Rebuild full hands from dealer-oracle JSONL text. o: { tableSeed (required), file (label), setup options as in (a) }. Returns { records, summary }. */
function fromOracle(text, o) {
  if (!isInt(o.tableSeed) || o.tableSeed < 0) usage('--table-seed N is required (the dealer seed: seed * 1000 + table + generation * 100003)');
  const lines = String(text).split('\n'), events = []; let unreadable = 0;
  for (const l of lines) { if (!l.trim()) continue; try { events.push(JSON.parse(l)); } catch (e) { unreadable++; } }
  const firstState = events.find((e) => e && e.kind === 'hand-start' && e.state);
  const format = o.format || (firstState && firstState.state.format) || 'tournament-8max', cash = String(format).startsWith('cash-');
  if (!RH.FORMATS[format]) usage('Unknown format ' + format);
  const tableId = (events.find((e) => e && isInt(e.table)) || { table: 1 }).table;
  let t, level = 1;
  try {
    if (cash) t = SC.newCashTable(tableId, o.tableSeed, cashSetup({ ...o, format }), { audit: true, label: 'oracle' });
    else t = ST.newTable(tableId, o.tableSeed, tournamentSetup({ ...o, format }), { audit: true, label: 'oracle' });
  } catch (e) { if (e instanceof UsageError) throw e; usage('Setup refused: ' + e.message); }
  const R = REC.attach(t, { formatId: format, tool: TOOL + ' --from-oracle', simulator: (cash ? 'sim-cash.js CashTable' : 'sim-tournament.js TournamentTable') + ' rebuilt from a dealer oracle', tableSeed: o.tableSeed,
    policy: 'dealer oracle actions (fixture-dealer.js)', level: cash ? null : () => level });
  const counts = { events: events.length, unreadable, handStarts: 0, actions: 0, statesChecked: 0, mismatches: 0 }, firstMismatches = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const compare = (what, st) => {
    counts.statesChecked++;
    const mine = { stacks: t.players.map((p) => p.stack), pot: t.status === 'playing' ? t.pot() : st.pot, actor: t.status === 'playing' ? t.actor : st.actor };
    if (!same(mine.stacks, st.stacks) || mine.pot !== st.pot || mine.actor !== st.actor) { counts.mismatches++; if (firstMismatches.length < 5) firstMismatches.push({ what, rebuilt: mine, oracle: { stacks: st.stacks, pot: st.pot, actor: st.actor } }); }
  };
  const busted = new Set();
  const cashEvent = (ev) => {
    const s = ev.seat, k = ev.kind;
    if (k === 'join') t.sitDown(s, ev.chips); else if (k === 'leave') t.leave(s);
    else if (k === 'rebuy-auto' || k === 'rebuy-manual') { t.addChips(s, ev.chips); if (t.seatState[s] === SC.SEAT.SITTING_OUT && busted.has(s)) { t.sitIn(s); busted.delete(s); } }
    else if (k === 'top-up') t.addChips(s, ev.chips);
    else if (k === 'sit-out') t.sitOut(s); else if (k === 'busted-waiting') { t.sitOut(s); busted.add(s); }
    else if (k === 'sit-in') { t.sitIn(s); busted.delete(s); }
  };
  try {
    for (const e of events) {
      if (!e || typeof e !== 'object') continue;
      const kind = e.kind;
      if (kind === 'restarted' || kind === 'session-error') usage('Oracle event "' + kind + '" cannot be rebuilt (a restarted or failed session)');
      if (kind === 'level-change' && !cash) { t.setStakes({ sb: e.stakes.sb, bb: e.stakes.bb, ante: e.stakes.ante, anteType: e.stakes.anteType }); level = e.to; continue; }
      if (kind === 'cash-events' && cash) { for (const ev of e.events || []) cashEvent(ev); continue; }
      if (kind === 'hand-start') {
        counts.handStarts++;
        if (t.startHand() === false) usage('The rebuilt table cannot start hand ' + (e.state && e.state.hand));
        if (e.state && e.state.hand !== t.hand) usage('Oracle hand ' + e.state.hand + ' but the rebuilt table plays hand ' + t.hand);
        compare('hand-start ' + t.hand, e.state); continue;
      }
      const applied = (kind === 'bot-action' || kind === 'timeout-action') && e.result === 'applied' ? e : e.applied && e.after ? { ...e, ...e.applied } : null;
      if (applied) {
        if (t.status !== 'playing' || t.actor !== applied.seat) usage('Oracle action by seat ' + applied.seat + ' in hand ' + applied.hand + ', but the rebuilt table expects seat ' + t.actor + ' (status ' + t.status + '); wrong --table-seed or setup options?');
        try { t.execute(t.request(applied.type, applied.type === 'raise' ? applied.amount : 0, 1), 1); } catch (err) { usage('The rebuilt table refuses oracle action ' + JSON.stringify({ hand: applied.hand, seat: applied.seat, type: applied.type, amount: applied.amount }) + ': ' + err.message); }
        counts.actions++; compare('hand ' + applied.hand + ' action', e.after); continue;
      }
      if (kind === 'hand-complete' && e.state) compare('hand-complete ' + e.hand, e.state);
    }
  } finally { R.detach(); }
  const records = R.records.map((r) => { r.source.oracle = { file: o.file || null, table: tableId, events: events.length }; return r; });
  const s = summaryOf(records), audit = t.audit ? t.audit.summary() : null;
  return { records, text: s.text, summary: { fromOracle: o.file || null, format, tableSeed: o.tableSeed, ...counts, hands: records.length, unfinishedHandDropped: R.current ? 1 : 0, replayOk: s.replayOk + '/' + records.length,
    firstMismatches, auditProblems: audit ? audit.problems : null, sha256: s.sha256 } };
}

// ------------------------------------------------------------------ command line
function parseArgs(argv) {
  const o = {}, flags = new Set(['independent', 'show-decision', 'cash-events', 'help']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; if (!a.startsWith('--')) usage('Unexpected argument "' + a + '"');
    const k = a.slice(2); if (flags.has(k)) { o[k] = true; continue; }
    if (i + 1 >= argv.length) usage('--' + k + ' needs a value'); o[k] = argv[++i];
  }
  return o;
}
function toolOptions(a) {
  const o = { mode: a.mode, format: a.format, preset: a.preset, anteType: a['ante-type'], style: a.style, independent: !!a.independent, cashEvents: !!a['cash-events'], payout: a.payout };
  for (const [k, key] of [['seed', 'seed'], ['hands', 'hands'], ['stack', 'stack'], ['sb', 'sb'], ['bb', 'bb'], ['ante', 'ante'], ['dealerSeat', 'dealer-seat'], ['straddle', 'straddle'], ['rake', 'rake'], ['rakeCap', 'rake-cap'], ['prizePool', 'prize-pool']]) {
    const v = numberOpt(a, key); if (v !== undefined) o[k] = v;
  }
  if (a.stacks !== undefined) o.stacks = stacksOpt(a.stacks);
  if (a['no-flop-no-drop'] !== undefined) { if (!['on', 'off'].includes(a['no-flop-no-drop'])) usage('--no-flop-no-drop is on or off'); o.noFlopNoDrop = a['no-flop-no-drop'] === 'on'; }
  if (a['table-seed'] !== undefined) o.tableSeed = numberOpt(a, 'table-seed');
  return o;
}
function main(argv) {
  const out = { code: 0, stdout: '', stderr: '' };
  try {
    const a = parseArgs(argv);
    if (a.help || !argv.length) { out.stdout = fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 30).join('\n') + '\n'; return out; }
    let r;
    if (a.scenario !== undefined) {
      const text = String(a.scenario).trim().startsWith('{') ? a.scenario : fs.readFileSync(path.resolve(a.scenario), 'utf8');
      r = runScenario(text);
      if (a['show-decision']) r.summary.decisionPoint = HR.decisionPoint(r.record, r.summary.heroActionIndex);
      out.code = r.record.replayCheck.ok ? 0 : 1;
    } else if (a['from-oracle'] !== undefined) {
      const file = path.resolve(a['from-oracle']);
      r = fromOracle(fs.readFileSync(file, 'utf8'), { ...toolOptions(a), file: path.basename(file) });
      out.code = r.summary.mismatches === 0 && r.summary.replayOk === r.records.length + '/' + r.records.length ? 0 : 1;
    } else {
      r = recordHands(toolOptions(a));
      out.code = r.summary.replayOk === r.records.length + '/' + r.records.length && r.summary.recorderErrors === 0 ? 0 : 1;
    }
    if (a.out) { fs.writeFileSync(path.resolve(a.out), r.text); r.summary.out = a.out; out.stdout = JSON.stringify(r.summary, null, a['show-decision'] ? 1 : 0) + '\n'; }
    else { out.stdout = r.text; out.stderr = JSON.stringify(r.summary, null, a['show-decision'] ? 1 : 0) + '\n'; }
  } catch (e) {
    if (e instanceof UsageError || e instanceof ScenarioError) { out.code = 2; out.stderr = JSON.stringify({ ok: false, error: e.name === 'ScenarioError' ? 'scenario-refused' : 'usage', message: e.message }) + '\n'; }
    else { out.code = 1; out.stderr = JSON.stringify({ ok: false, error: 'internal', message: e.message }) + '\n'; }
  }
  return out;
}

if (require.main === module) {
  const r = main(process.argv.slice(2));
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  process.exitCode = r.code;
}
module.exports = { recordHands, runScenario, parseScenario, fromOracle, main, ScenarioError, UsageError, tournamentSetup, cashSetup };
