#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.35.0: run the CONTROLLED WINDOWS TEST TABLES (fixture) - one dealer process, N table windows.
 *
 *   node tools/test-table-035.cjs --tables 2 [--width 960] [--layout cascade|grid|stack] [--convention raise-to|raise-by]
 *        [--oracle-dir DIR] [--seed 7] [--hand-gap 600] [--turn-delay 0] [--exe desktop/bin/EightMaxTestTable.exe]
 *   --action-timeout MS (0.36.2 M3): the table's action clock; a player who does not act within MS is checked or folded by the table.
 *   --action-timeout-until-hand H, --stacks a,b,c,d,e,f,g,h (0 = eliminated seat) (0.36.2 M3); stdin {"cmd":"act","table":1,"control":"call"},
 *   {"cmd":"clock","table":1,"ms":400,"untilHand":1} (0.36.2 M3 test controls, recorded in the oracle).
 *   {"cmd":"drop-next-action","table":2,"count":1} (0.36.2 M3.2): the table's next button action is recorded but not applied.
 *   --turn-delay: after each action the table shows no controls for this long (the other players 'think'), so a table needs
 *   input only on its own turn - the realistic multi-table load. 0 = every frame needs an action (maximum load).
 *
 * Prints one JSON line {"type":"ready","tables":[{table,hwnd,pid,client,controls}]} when every window is up, then serves JSON
 * commands on stdin (one per line, replies on stdout):
 *   {"cmd":"move","table":1,"x":..,"y":..,"w":..}   {"cmd":"minimize"|"restore"|"activate"|"close"|"describe","table":1}
 *   {"cmd":"summary"}  -> oracle summaries of every table      {"cmd":"stop"} -> close all windows and exit
 *   0.36.2 M2: --keep-alive keeps this process running after every window closed; {"cmd":"reopen","table":1} -> starts a NEW window (new handle and process) for a closed table; replies
 *   {"type":"reopened","table":1,"hwnd":..,"pid":..,"client":..} once it is ready (a restarted simulator, for lifecycle tests)
 *   0.37.0 M2: --format tournament-6max|tournament-8max plays a table of that format, set up and validated by src/sim-tournament.js
 *   from --stack-chips / --sb-chips / --bb-chips / --ante-chips (or --stacks with one value per seat of the format, 0 = empty seat).
 *   Every hand is then checked by the independent audit (src/sim-audit.js; problems are written to the oracle as 'audit-problem').
 *   --autoplay: the dealer plays EVERY seat with the scripted test policy after --bot-think-ms (no input needed; complete tournaments).
 *   Without --format the table is the unchanged Milestone 4.0 eight-seat table.
 *   0.37.0 M3: --format cash-6max|cash-8max plays a CASH GAME (src/sim-cash.js), validated before any window opens:
 *     --stack-chips N (every seat, default 10000 = 100 BB) or --stacks a,b,... (0 = empty seat), --sb-chips / --bb-chips (default 50 / 100),
 *     --ante-chips (default 0 in cash), --min-buy-in / --max-buy-in (default 20 BB .. max(100 BB, largest stack)), --straddle-chips N (live
 *     UTG straddle, 0 = none), --rake-percent P (0 = no rake) --rake-cap N (0 = no cap) --no-flop-no-drop on|off (default on),
 *     --rebuy off|manual|automatic (default automatic) --rebuy-amount max|min|N, --top-up-below N --top-up-to N, --sitting-out 3,5 (seat
 *     numbers counted from 1), --cash-events (players join, leave, sit out and come back between hands; deterministic per seed).
 *   Oracle: 'hand-start' / 'hand-complete' states carry a 'cash' block (seats, straddle, rake, session accounting); 'session-complete'.
 *   0.37.0 M5: ADVANCED TOURNAMENTS (tournament formats). --structure PRESET (src/tournament-structure.js: fixed-25bb (default, the unchanged
 *     fixed-blind tournament), standard-time, turbo-time, hyper-turbo-time, deep-time, standard-hands, turbo-hands, hyper-turbo-hands) or
 *     --structure-file FILE (a saved preset), --ante-type none|individual|big-blind, --progression fixed|time|hands, --level-seconds N,
 *     --level-hands N, --break-every K --break-seconds S, --starting-stack N; --payout winner-takes-all|top-2|top-3|top-4 or
 *     --payout-percent 50,30,20 with --prize-pool N (SIMULATED units); --resume-from FILE (a saved tournament: table 1 continues it).
 *     stdin {"cmd":"pause"|"resume"|"restart","table":1} and {"cmd":"save","table":1,"file":"PATH"} (between hands; a save asked for
 *     during a hand is written when the hand ends). Replies {"type":"done",...}; the oracle records every one of them.
 *     A person can TYPE the same commands in the simulator's console window: pause, resume, restart, save [table] [file].
 * The oracle (oracle-table-NN.jsonl) is written continuously to --oracle-dir. This process is the "simulator": the Workbench
 * never reads its state; acceptance tools read the oracle only after actions, to grade them.
 * 0.37.0 M6.3: every dealer of this fixture keeps the records it lets go of its bounded lists (src/fixture-dealer.js keepDropped: the newest
 * 5,000 accepted actions and 2,000 clock actions stay in the dealer's own lists), so {"cmd":"summary","full":true} returns each window's WHOLE
 * record with acceptedDropped / acceptedKept; a window that plays for more than about 80 minutes accepts more than 5,000 actions.
 * --dealer-keep N (testing only, 20 to 4999): the dealers keep only their newest N accepted actions, so a short run lets records go as a
 * long one does.
 * 0.37.0 M6.3: a reopened table's dealer takes over the closed window's frame buffers (the 'reopened' reply says how many bytes: frameBuffersReused),
 * and each window's oracle file is closed when the window's process has closed. --exe FILE.cjs (tests only): a stand-in window program in
 * JavaScript, started with this Node (tests/stand-in-table-window-0370m63.cjs: the window's protocol without a window, so tests can run this process on any system).
 */
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const FD = require(path.join(ROOT, 'src', 'fixture-dealer.js')), ST = require(path.join(ROOT, 'src', 'sim-tournament.js')), SCASH = require(path.join(ROOT, 'src', 'sim-cash.js'));
if (process.argv.includes('--check-setup')) process.on('uncaughtException', (e) => { process.stdout.write(JSON.stringify({ type: 'setup-check', ok: false, error: e.message }) + '\n'); process.exit(2); });
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
const N = Math.max(1, Math.min(10, Number(arg('tables', '1')))), W = Number(arg('width', '960')), layout = arg('layout', 'cascade'), convention = arg('convention', 'raise-to');
const oracleDir = arg('oracle-dir', null), seed = Number(arg('seed', '7')), gap = Number(arg('hand-gap', '600')), exe = arg('exe', path.join(ROOT, 'desktop', 'bin', 'EightMaxTestTable.exe'));
const screenW = Number(arg('screen-width', '1920')), screenH = Number(arg('screen-height', '1080')), turnDelay = Number(arg('turn-delay', '0'));
// 0.36.2 M3: --action-timeout MS = the table's own action clock (a player who does not act in time is checked / folded by the table); 0 = off
const actionTimeout = Number(arg('action-timeout', '0')); if (!Number.isSafeInteger(actionTimeout) || actionTimeout < 0 || actionTimeout > 600000) throw Error('Invalid --action-timeout');
const clockUntilHand = Number(arg('action-timeout-until-hand', 'Infinity'));   // 0.36.2 M3: the clock only runs up to this hand number
// 0.36.2 M4.0: --hero-seats 0[,k...] = only these seats are played through the window; the dealer plays every other seat after --bot-think-ms
const heroSeats = arg('hero-seats', null) ? arg('hero-seats', null).split(',').map(Number) : null, botThinkMs = Number(arg('bot-think-ms', '800'));
const format = arg('format', null), autoplay = process.argv.includes('--autoplay');   // 0.37.0 M2
const dealerKeep = arg('dealer-keep', null) === null ? null : Number(arg('dealer-keep', null));   // 0.37.0 M6.3 (testing only)
if (dealerKeep !== null && !(Number.isInteger(dealerKeep) && dealerKeep >= 20 && dealerKeep <= 4999)) throw Error('Invalid --dealer-keep (a whole number from 20 to 4999)');
const ALL_FORMATS = ST.SIMULATOR_FORMATS.concat(SCASH.CASH_FORMATS), isCash = SCASH.CASH_FORMATS.includes(format);   // 0.37.0 M3
if (format !== null && !ALL_FORMATS.includes(format)) throw Error('Invalid --format (' + ALL_FORMATS.join(', ') + ')');
const SEATS = format === 'tournament-6max' || format === 'cash-6max' ? 6 : 8;
if (heroSeats && (!heroSeats.length || !heroSeats.every((x) => Number.isInteger(x) && x >= 0 && x < SEATS))) throw Error('Invalid --hero-seats'); if (!Number.isFinite(botThinkMs) || botThinkMs < 50 || botThinkMs > 60000) throw Error('Invalid --bot-think-ms');
// 0.36.2 M3: --stacks a,b,...  one starting stack per seat (0 = a seat already eliminated in this tournament; at least two funded seats)
const seatStacks = arg('stacks', null) ? arg('stacks', null).split(',').map(Number) : null;
if (seatStacks && (seatStacks.length !== SEATS || !seatStacks.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= (isCash ? 10000000 : 100000)) || seatStacks.filter((n) => n > 0).length < 2)) throw Error('Invalid --stacks (' + SEATS + ' whole numbers, at least two above 0)');
const stackChips=Number(arg('stack-chips',isCash?'10000':'2500')), blinds={sb:Number(arg('sb-chips','50')),bb:Number(arg('bb-chips','100')),ante:Number(arg('ante-chips',isCash?'0':'10'))};
if(!Number.isSafeInteger(stackChips)||stackChips<1||stackChips>(isCash?10000000:100000)||!Object.values(blinds).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000)||blinds.bb<1||blinds.sb>blinds.bb)throw Error('Invalid tournament chip configuration');
// 0.37.0 M2: a format = a validated game-format configuration (refused with the reason, before any window opens)
let setup = null;
const num = (k) => { const v = arg(k, null); if (v === null) return undefined; const n = Number(v); if (!Number.isFinite(n)) throw Error('Invalid --' + k); return n; };
if (isCash) {   // 0.37.0 M3: a cash game, validated by game-format.js through sim-cash.js (the reason is shown before any window opens)
  try {
    const so = arg('sitting-out', null), nfnd = arg('no-flop-no-drop', 'on'); if (!['on', 'off'].includes(nfnd)) throw Object.assign(Error('--no-flop-no-drop is on or off'), { code: 'invalid-rake' });
    const ra = arg('rebuy-amount', undefined);
    setup = SCASH.cashFromOptions({ format, ...(seatStacks ? { stacks: seatStacks } : { stack: stackChips }), sb: blinds.sb, bb: blinds.bb, ante: blinds.ante, minBuyIn: num('min-buy-in'), maxBuyIn: num('max-buy-in'),
      straddle: num('straddle-chips') || 0, straddleType: arg('straddle-type', undefined), rakePercent: num('rake-percent') || 0, rakeCap: num('rake-cap') || 0, noFlopNoDrop: nfnd === 'on', rebuy: arg('rebuy', 'automatic'), rebuyAmount: ra === undefined ? undefined : /^\d+$/.test(ra) ? Number(ra) : ra,
      topUpBelow: num('top-up-below'), topUpTo: num('top-up-to') || 0, sittingOut: so ? so.split(',').map((x) => Number(x) - 1) : [] }).setup;
  } catch (e) { throw Error('Invalid table setup (' + (e.code || 'error') + '): ' + e.message); }
}
const cashEvents = process.argv.includes('--cash-events');
// 0.37.0 M5: tournament structure, payouts and resume (see the header). Without any of these options: the unchanged fixed-blind tournament.
const TS = require(path.join(ROOT, 'src', 'tournament-structure.js'));
const tourOpts = ['structure', 'structure-file', 'ante-type', 'progression', 'level-seconds', 'level-hands', 'break-every', 'break-seconds', 'starting-stack', 'payout', 'payout-percent', 'prize-pool'].some((k) => arg(k, null) !== null);
let structure = null, payouts = null; const resumeFrom = arg('resume-from', null); let resumeState = null;
if (format !== null && !isCash) {
  try {
    if (tourOpts) {
      if (arg('structure-file', null)) { const pr = TS.loadPreset(fs.readFileSync(arg('structure-file'), 'utf8')); structure = pr.structure; payouts = pr.payouts; }
      else structure = TS.structureFromOptions({ preset: arg('structure', TS.DEFAULT_PRESET), anteType: arg('ante-type', undefined), progression: arg('progression', undefined), levelSeconds: num('level-seconds'), levelHands: num('level-hands'), breakEvery: num('break-every'), breakSeconds: num('break-seconds'), startingStack: num('starting-stack') });
      if (arg('payout', null)) payouts = TS.payoutPreset(arg('payout'), num('prize-pool') === undefined ? 1000 : num('prize-pool'));
      else if (arg('payout-percent', null)) payouts = TS.payoutsFromPercent(arg('payout-percent').split(',').map(Number), num('prize-pool') === undefined ? 1000 : num('prize-pool'));
      const explicitStack = arg('stack-chips', null) !== null;
      setup = ST.setupFromOptions({ format, ...(seatStacks ? { stacks: seatStacks } : explicitStack ? { stack: stackChips } : {}), structure, ...(payouts ? { payouts } : {}) }).setup;
    } else setup = ST.setupFromOptions({ format, ...(seatStacks ? { stacks: seatStacks } : { stack: stackChips }), sb: blinds.sb, bb: blinds.bb, ante: blinds.ante }).setup;
  } catch (e) { throw Error('Invalid table setup (' + (e.code || 'error') + '): ' + e.message); }
  if (resumeFrom) { resumeState = fs.readFileSync(resumeFrom, 'utf8'); try { const chk = ST.TournamentSession.load(resumeState, { audit: false }); setup = chk.setup; } catch (e) { throw Error('Cannot resume the saved tournament (' + (e.code || 'error') + '): ' + e.message); } }
}
// 0.37.0 M2: --check-setup validates the configuration, prints {"type":"setup-check","ok":...} and exits WITHOUT opening a window
// (the setup dialog, windows\Configure-Simulator.ps1, shows the reason before it closes)
if (process.argv.includes('--check-setup')) {
  if (!setup) setup = ST.setupFromOptions({ format: 'tournament-8max', ...(seatStacks ? { stacks: seatStacks } : { stack: stackChips }), sb: blinds.sb, bb: blinds.bb, ante: blinds.ante }).setup;
  process.stdout.write(JSON.stringify({ type: 'setup-check', ok: true, format: setup.formatId, seats: setup.seats, stacks: setup.stacks, blinds: setup.blinds, dealerSeat: setup.dealerSeat, startingPot: setup.startingPot, ...(setup.cash ? { cash: true, buyIn: setup.buyIn, straddle: setup.straddle, rake: setup.rake, rebuys: setup.rebuys, topUp: setup.topUp, sittingOut: setup.sittingOut, cashEvents } : {}), ...(setup.structure && !setup.cash ? { structure: { name: setup.structure.name, progression: setup.structure.progression, anteType: setup.structure.anteType, levels: setup.structure.levels.length, breaks: (setup.structure.breaks || []).length, startingStack: setup.structure.startingStack }, payouts: setup.payouts ? { prizePool: setup.payouts.prizePool, places: setup.payouts.places, amounts: TS.prizeAmounts(setup.payouts) } : null, resume: !!resumeState } : {}) }) + '\n'); process.exit(0);
}
if (oracleDir) fs.mkdirSync(oracleDir, { recursive: true });
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

function position(i) {
  const h = Math.round(W / 1.6);
  if (layout === 'grid') { const cols = Math.max(1, Math.floor(screenW / (W + 16))), rows = Math.max(1, Math.floor((screenH - 40) / (h + 40))); const k = i % (cols * rows); return { x: 8 + (k % cols) * (W + 16), y: 8 + Math.floor(k / cols) * (h + 40) }; }
  if (layout === 'stack') return { x: 40, y: 40 };
  return { x: 20 + i * 36, y: 10 + i * 28 };   // cascade: every title bar stays visible
}
const tables = [];
function spawnTable(i, generation, onReady) {
  const id = i + 1, pos = position(i), oracleFile = oracleDir ? path.join(oracleDir, 'oracle-table-' + String(id).padStart(2, '0') + (generation ? '-g' + generation : '') + '.jsonl') : null;
  let oracle = oracleFile ? fs.openSync(oracleFile, 'w') : null;   // 0.37.0 M6.3: closed when the window's process has closed (below)
  const winArgs = ['--table', String(id), '--x', String(pos.x), '--y', String(pos.y), '--width', String(W)];
  // 0.37.0 M6.3 (tests): a window program that is a .cjs file (tests/stand-in-table-window-0370m63.cjs, no window) is started with this Node
  const child = /\.cjs$/i.test(exe) ? cp.spawn(process.execPath, [exe, ...winArgs], { stdio: ['pipe', 'pipe', 'inherit'] }) : cp.spawn(exe, winArgs, { stdio: ['pipe', 'pipe', 'inherit'] });
  const rec = { id, child, ready: null, dealer: null, buf: '', awaiting: new Map() };
  // 0.36.2 M3: a window that has already exited makes a later write to its stdin fail ASYNCHRONOUSLY (EPIPE); without a listener that
  // error crashed this fixture with exit code 1 at the end of the Windows CI run (run 45203097931). The window is gone either way.
  child.stdin.on('error', () => { /* window gone */ });
  // 0.36.2 M3: a reopened table (a new tournament in the campaign and stability runs) gets its own deal: seed + generation * 100003
  // (with one seed for every generation each replacement tournament replayed the first one hand for hand)
  rec.dealer = new FD.TableDealer({ table: id, seed: seed * 1000 + id + (generation || 0) * 100003, ...(setup ? { setup, autoplay, cashEvents, ...(resumeState && id === 1 && !generation ? { resumeState } : {}) } : { stacks:seatStacks ? seatStacks.slice() : Array(8).fill(stackChips),blinds }), convention, handGapMs: gap, turnDelayMs: turnDelay, keepDropped: true, ...(dealerKeep !== null ? { acceptedKeep: dealerKeep } : {}), actionTimeoutMs: actionTimeout, actionTimeoutUntilHand: clockUntilHand, ...(heroSeats ? { heroSeats, botThinkMs } : {}), ...(setup && autoplay ? { botThinkMs } : {}), send: (m) => { try { child.stdin.write(JSON.stringify(m) + '\n'); } catch (e) { /* window gone */ } },
    record: (e) => { if (oracleFile === null) return; const line = JSON.stringify({ t: Date.now(), table: id, ...e }) + '\n'; if (oracle !== null) fs.writeSync(oracle, line); else fs.appendFileSync(oracleFile, line); } });
  // 0.37.0 M6.3 (PC run L): a reopened table's dealer takes over the closed window's frame buffers (src/fixture-dealer.js adoptFrameBuffers), so a
  // new window no longer allocates about 3 MB that the closed one's buffers kept until the next full garbage collection. Reported in 'reopened'.
  const prev = generation ? tables[i] : null; rec.frameBuffersReused = prev && prev.exited !== undefined && prev.dealer ? rec.dealer.adoptFrameBuffers(prev.dealer) : 0;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => { rec.buf += d; let k; while ((k = rec.buf.indexOf('\n')) >= 0) { const line = rec.buf.slice(0, k); rec.buf = rec.buf.slice(k + 1); let m; try { m = JSON.parse(line); } catch (e) { continue; }
    if (m.type === 'ready') { rec.ready = m; if (rec.onReady) { const f = rec.onReady; rec.onReady = null; f(rec); } else checkReady(); } if (m.type === 'describe') out({ type: 'describe', table: id, ...m });
    if (m.type === 'trace' && m.what === 'applied') applied(rec, m);
    rec.dealer.onWindow(m); } });
  child.on('exit', (code) => { rec.exited = code; rec.dealer.closed = true; for (const seq of [...rec.awaiting.keys()]) settleApplied(rec, seq, { applied: false, reason: 'window exited' }); out({ type: 'exited', table: id, code, hwnd: rec.ready && rec.ready.hwnd }); if (!keepAlive && !reopening && tables.every((t) => t.exited !== undefined)) process.exit(0); });
  // 0.37.0 M6.3: the window's oracle file is closed once its process has ended AND its output has been read ('close' comes after 'exit' and the
  // last stdout data); a record made after that (a test control sent to the closed table) is appended to the file. Before, every reopened window
  // left its oracle file open until the fixture ended (one open file per tournament of a long run).
  child.on('close', () => { if (oracle !== null) { const fd = oracle; oracle = null; try { fs.closeSync(fd); } catch (e) { /* already closed */ } } });
  rec.onReady = onReady || null; return rec;
}
// 0.37.0 M6.2: move / minimize / restore / activate are answered when the WINDOW reports that it has made the change (an "applied" trace
// with the command's sequence number; EightMaxTestTable 0.37.0-m6.2), at most APPLY_WAIT_MS later ({applied:false} then). Before, the
// answer went out as soon as the command was written to the window, so a test could not know when a restore - and the activation it
// takes - had happened (Milestone 6.1: a restored table activated itself during another table's press). close and describe are unchanged.
const APPLY_WAIT_MS = Math.min(5000, Math.max(100, Number(process.env.EIGHTMAX_APPLY_WAIT_MS) || 5000)); let applySeq = 0;   // the variable only shortens the wait (tests)
function applied(rec, m) { if (rec.awaiting.has(m.seq)) settleApplied(rec, m.seq, { applied: true, minimized: m.minimized, us: m.us }); }
function settleApplied(rec, seq, extra) { const a = rec.awaiting.get(seq); if (!a) return; rec.awaiting.delete(seq); clearTimeout(a.timer); out({ type: 'done', id: a.id, cmd: a.cmd, table: a.table, ...extra, waitedMs: Date.now() - a.at }); }
let reopening = 0; const keepAlive = process.argv.includes('--keep-alive');   // 0.36.2 M2: stay up after every window closed (reopen)
for (let i = 0; i < N; i++) tables.push(spawnTable(i, 0));
let announced = false;
function checkReady() { if (announced || !tables.every((t) => t.ready)) return; announced = true; if (process.stdin.isTTY && setup && !setup.cash) process.stderr.write('Tournament controls: type pause, resume, restart or save [table] [file] here and press Enter.\n'); out({ type: 'ready', exe, convention, format: setup ? setup.formatId : 'tournament-8max (legacy table)', seats: SEATS, ...(setup && setup.cash ? { cash: { straddle: setup.straddle, rake: setup.rake, blinds: setup.blinds, buyIn: setup.buyIn, cashEvents } } : {}), autoplay: !!(setup && autoplay), tables: tables.map((t) => ({ table: t.id, hwnd: t.ready.hwnd, pid: t.ready.pid, client: t.ready.client, controls: t.ready.controls, dpi: t.ready.dpi })) }); }
setTimeout(() => { if (!announced) { out({ type: 'error', error: 'windows not ready within 30 s', ready: tables.filter((t) => t.ready).length }); } }, 30000);

let ibuf = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { ibuf += d; let k; while ((k = ibuf.indexOf('\n')) >= 0) { const line = ibuf.slice(0, k); ibuf = ibuf.slice(k + 1); let m; try { m = JSON.parse(line); } catch (e) { m = typed(line); if (!m) continue; } handle(m); } });
// 0.37.0 M5: TYPED console commands for a person running the simulator (START-POKER-SIMULATOR.cmd keeps this console open):
//   pause [table] | resume [table] | restart [table] | save [table] [file]   (table defaults to 1; save defaults to a file in the oracle folder)
function typed(line) {
  const w = line.trim().split(/\s+/), cmd = (w[0] || '').toLowerCase(); if (!['pause', 'resume', 'restart', 'save'].includes(cmd)) { if (line.trim()) process.stderr.write('Commands: pause, resume, restart, save [table] [file]\n'); return null; }
  const table = /^\d+$/.test(w[1] || '') ? Number(w[1]) : 1, rest = w.slice(/^\d+$/.test(w[1] || '') ? 2 : 1).join(' ').replace(/^"|"$/g, '');
  const file = cmd === 'save' ? (rest || path.join(oracleDir || process.cwd(), 'tournament-save-table-' + table + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json')) : undefined;
  return { cmd, table, id: 'typed', ...(file ? { file } : {}) };
}
process.stdin.on('end', stop);
function handle(m) {
  if (m.cmd === 'summary') return out({ type: 'summary', id: m.id, tables: tables.map((t) => ({ ...t.dealer.summary(!!m.full), closed: t.exited !== undefined, hwnd: t.ready ? t.ready.hwnd : null })) });
  if (m.cmd === 'stop') return stop();
  if (m.cmd === 'reopen') {
    const k = tables.findIndex((x) => x.id === m.table); if (k < 0) return out({ type: 'error', id: m.id, error: 'no table ' + m.table });
    if (tables[k].exited === undefined) return out({ type: 'error', id: m.id, error: 'table ' + m.table + ' is still open; close it first' });
    reopening++; const gen = (tables[k].generation || 0) + 1;
    const rec = spawnTable(k, gen, (r) => { reopening--; out({ type: 'reopened', id: m.id, table: r.id, hwnd: r.ready.hwnd, pid: r.ready.pid, client: r.ready.client, generation: gen, frameBuffersReused: r.frameBuffersReused }); });
    rec.generation = gen; tables[k] = rec; return;
  }
  const t = tables.find((x) => x.id === m.table); if (!t) return out({ type: 'error', id: m.id, error: 'no table ' + m.table });
  if (['move', 'minimize', 'restore', 'activate'].includes(m.cmd)) {
    const seq = ++applySeq, a = { id: m.id, cmd: m.cmd, table: m.table, at: Date.now() };
    a.timer = setTimeout(() => settleApplied(t, seq, { applied: false, reason: 'no applied report within ' + APPLY_WAIT_MS + ' ms' }), APPLY_WAIT_MS); t.awaiting.set(seq, a);
    t.dealer.send({ type: m.cmd, x: m.x, y: m.y, w: m.w, seq }); return;
  }
  if (['close', 'describe'].includes(m.cmd)) { t.dealer.send({ type: m.cmd, x: m.x, y: m.y, w: m.w }); return out({ type: 'done', id: m.id, cmd: m.cmd, table: m.table }); }
  // 0.36.2 M3 test controls: 'act' = an action by the player to act that the Workbench did not make (a human, before automation starts);
  // 'clock' = the table's own action clock (ms, 0 = off) for hands up to untilHand. Both are recorded in the oracle like any other event.
  if (m.cmd === 'act') { const before = t.dealer.counts.accepted; t.dealer.onWindow({ type: 'action', control: m.control, wager: m.wager || '', rev: t.dealer.rev }); return out({ type: 'done', id: m.id, cmd: 'act', table: m.table, accepted: t.dealer.counts.accepted > before, hand: t.dealer.t.hand }); }
  if (m.cmd === 'clock') { t.dealer.actionTimeout = Number(m.ms) || 0; t.dealer.actionTimeoutUntilHand = m.untilHand === undefined ? Infinity : Number(m.untilHand); t.dealer.armClock(); return out({ type: 'done', id: m.id, cmd: 'clock', table: m.table }); }
  // 0.37.0 M5 tournament controls
  if (m.cmd === 'pause') return out({ type: 'done', id: m.id, cmd: 'pause', table: m.table, ...t.dealer.pauseTournament() });
  if (m.cmd === 'resume') return out({ type: 'done', id: m.id, cmd: 'resume', table: m.table, ...t.dealer.resumeTournament() });
  if (m.cmd === 'restart') return out({ type: 'done', id: m.id, cmd: 'restart', table: m.table, ...t.dealer.restartTournament() });
  if (m.cmd === 'save') {
    const write = (text) => { try { fs.writeFileSync(m.file, text); out({ type: 'saved', id: m.id, table: m.table, file: m.file, bytes: text.length, hand: t.dealer.t.hand }); } catch (e) { out({ type: 'error', id: m.id, error: 'save failed: ' + e.message }); } };
    if (typeof m.file !== 'string' || !m.file) return out({ type: 'error', id: m.id, error: 'save needs a file' });
    const r = t.dealer.saveTournament(write); if (!r.ok) return out({ type: 'error', id: m.id, error: r.error });
    return out({ type: 'done', id: m.id, cmd: 'save', table: m.table, deferred: r.deferred, hand: r.hand });
  }
  // 0.36.2 M3.2 test control: the next N button actions of this table are received and recorded but NOT applied (a click the table ignores)
  if (m.cmd === 'drop-next-action') { const r = t.dealer.dropNextAction(m.count === undefined ? 1 : m.count); return out({ type: 'done', id: m.id, cmd: 'drop-next-action', table: m.table, pending: r.pending }); }
  out({ type: 'error', id: m.id, error: 'unknown command' });
}
function stop() { for (const t of tables) { try { t.dealer.send({ type: 'close' }); t.child.stdin.end(); } catch (e) { /* gone */ } } setTimeout(() => { for (const t of tables) { try { t.child.kill(); } catch (e) { /* gone */ } } process.exit(0); }, 3000).unref(); }
