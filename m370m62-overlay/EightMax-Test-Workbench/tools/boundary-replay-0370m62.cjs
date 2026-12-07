#!/usr/bin/env node
'use strict';
/*
 * EightMax Test Workbench 0.37.0 Milestone 6.2 - REPLAY OF A HAND-BOUNDARY SEATING CONTRADICTION through rendering, capture, recognition and
 * tracking (measurement and evidence only; it starts no window, no input and no solver).
 *
 * The local acceptance of 6 December 2026 (one-table eight-max tournament, 3840 x 2160 at 125 %) refused the first reading of hand 23 as a
 * seating contradiction: the simulator had settled hand 22 with seat 3 at 1,170 chips and seat 5 at 350 (the tracker agreed), and opened
 * hand 23 at rendered revision 141 with seat 3 at 1,110 and seat 5 at 240 after the blinds and antes; the refused reading named hand 23 but
 * carried revision 140, with seat 3 at 0 and seat 5 at 1,110. The tracker then left hand 23 untracked, so the next, correct reading was
 * refused too ('untracked-hand').
 *
 * SYNTHETIC REPLAY (default): the published values are rebuilt with the bundled simulator dealer (src/fixture-dealer.js) - hand 22 played to
 * its settlement, hand 23 opened - every frame rendered exactly as the window shows it (table + status strip), then read through the
 * production status-strip reader, table reader and hand tracker. Seats 3 and 5 and the hand / revision numbers are the published ones; the
 * other seats are ASSUMPTIONS chosen to be consistent with them (the published account names only seats 3 and 5): seats 1 and 4 already
 * eliminated, button 0 in hand 22 (so the button moves to seat 2 and the blinds are seats 3 and 5 in hand 23), seats 6 and 0 contesting
 * hand 22 to the river (so the view of revision 140 is seat 0 and that of revision 141 is the first actor of hand 23, seat 6).
 * A captured image that combines two frames is modelled as a TEAR at row y: rows above y from the new frame (revision 141), rows from y
 * down - the status strip included - from the old one (revision 140), and the reverse. Every tear row is read; the report lists what each
 * produced and what the tracker did with that reading and with the next, correct reading.
 *
 * EXACT REPLAY (--trace FILE [--oracle FILE]): the boundary trace a run wrote (boundary-*.json, frames as PNG) and optionally the simulator's
 * event log (oracle-table-NN[-gK].jsonl). Every frame of the trace is read again through the same readers; the readings are compared with
 * the trace's own entries and, when the oracle is given, with the simulator's state at the strip's revision and at the neighbouring
 * revisions under every seat rotation - the first place where the hand, the revision or the seat values diverge is reported.
 *
 *   node tools/boundary-replay-0370m62.cjs [--out FILE] [--step 2] [--engine path/to/hand-state.js]
 *   node tools/boundary-replay-0370m62.cjs --trace boundary-....json [--oracle oracle-table-01-g5.jsonl] [--out FILE]
 * Exit code (synthetic): 0 when every reading that combines two frames is refused and the next correct reading is accepted.
 */
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..'), R = (m) => require(path.join(ROOT, 'src', m));
const FD = R('fixture-dealer.js'), ST = R('sim-tournament.js'), SC = R('simulator-controls.js'), STRIP = R('status-strip.js'), IC = R('image-codec.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };

/** The published transition: the hand-22 values before the forced bets, hand 22's actions, the revisions. */
const PUBLISHED = Object.freeze({
  hand: 22, settled: { 3: 1170, 5: 350 }, opened: { 3: 1110, 5: 240 }, oldRevision: 140, newRevision: 141, refused: { hand: 23, revision: 140, seat3: 0, seat5: 1110 },
  // assumptions (consistent with the published seats 3 and 5; see the header)
  pre22: [6000, 0, 4360, 1280, 0, 360, 5000, 3000], button22: 0,
  actions: [[5, 'fold'], [6, 'raise', 250], [7, 'fold'], [0, 'call'], [2, 'fold'], [3, 'fold'], [6, 'check'], [0, 'check'], [6, 'check'], [0, 'check'], [6, 'check'], [0, 'check']],
});
const WIDTH = 800, HEIGHT = 500;

/** Plays hand 22 and opens hand 23 with the bundled dealer; returns every frame (RGBA as the window shows it) with the dealer's truth. */
function buildTransition(P = PUBLISHED) {
  const { setup } = ST.setupFromOptions({ format: 'tournament-8max', stacks: P.pre22, sb: 50, bb: 100, ante: 10, dealerSeat: P.button22 });
  let clock = 0; const d = new FD.TableDealer({ table: 1, seed: 7, setup, send: () => {}, now: () => clock, handGapMs: 1e9 });
  d.w = WIDTH; d.h = HEIGHT; d.rev = P.oldRevision - P.actions.length - 1;   // so that hand 22 settles at the published revision
  d.start(); clearTimeout(d.timer); d.t.hand = P.hand;                      // the dealer's first hand carries the published hand number
  const frames = [], snap = (label) => { const img = d.frame(); frames.push({ label, rev: d.rev, view: d.view, hand: d.t.hand, status: d.t.status, street: d.t.street, button: d.t.dealer, actor: d.t.actor, stacks: d.t.players.map((p) => p.stack), bets: d.t.players.map((p) => p.bet), img }); };   // frame() sets the view seat it draws
  snap('hand ' + P.hand + ' opening');
  for (const [seat, control, wager] of P.actions) {
    if (d.t.actor !== seat) throw new Error('replay script: seat ' + seat + ' expected to act, the dealer says seat ' + d.t.actor);
    d.onWindow({ type: 'action', control, wager: wager === undefined ? '' : String(wager), rev: d.rev }); clock += 1000; snap('seat ' + seat + ' ' + control);
  }
  clearTimeout(d.timer); d.start(); clearTimeout(d.timer); snap('hand ' + (P.hand + 1) + ' opening'); d.dispose();
  return { frames, old: frames[frames.length - 2], next: frames[frames.length - 1] };
}
/** The opening frame of one hand, rendered by the same dealer from the given stacks before the forced bets. The regression tests use it for
 *  a GENUINE contradiction: a consistent frame (status strip and table from one state) whose seating disagrees with the settlement. */
function renderOpening({ stacks, button, hand, revision }) {
  const { setup } = ST.setupFromOptions({ format: 'tournament-8max', stacks, sb: 50, bb: 100, ante: 10, dealerSeat: button });
  const d = new FD.TableDealer({ table: 1, seed: 11, setup, send: () => {}, now: () => 0, handGapMs: 1e9 });
  d.w = WIDTH; d.h = HEIGHT; d.rev = revision - 1; d.start(); clearTimeout(d.timer); d.t.hand = hand;
  const img = d.frame(), f = { rev: d.rev, view: d.view, hand: d.t.hand, status: d.t.status, button: d.t.dealer, actor: d.t.actor, stacks: d.t.players.map((p) => p.stack), img }; d.dispose(); return f;
}
/** rows [0, y) from `top`, rows [y, h) from `bottom` */
function tear(top, bottom, y) { const out = { width: top.width, height: top.height, data: new Uint8ClampedArray(top.data) }; out.data.set(bottom.data.subarray(y * top.width * 4), y * top.width * 4); return out; }
/** The production reading of one image: status strip, then the table read with the strip's view seat (src/simulator-controls.js look()). */
function readImage(reader, img) {
  const st = STRIP.read(img); if (!st.ok) return { ok: false, stage: 'status strip', reason: st.reason };
  const r = reader.observe(img, { heroSeat: st.viewSeat, capturedAt: 0 }); if (!r.ok) return { ok: false, stage: 'recognition', reason: r.reasons.slice(0, 2).join('; '), strip: st };
  r.observation.simRevision = st.revision; r.observation.simPlaying = st.playing; return { ok: true, strip: st, observation: r.observation };
}
const engineFor = (HS) => new HS.HandStateEngine(1, { track: true, seats: 8, expectedLayout: 'eightmax-8max-v2', tournament: 'auto', sb: 50, bb: 100, ante: 10 });
const brief = (o) => ({ hand: o.hand, revision: o.simRevision, playingBit: o.simPlaying, status: o.status, street: o.street, button: o.button, actor: o.actor, stacks: o.seats.map((s) => s.stack) });

function synthetic(o = {}) {
  const HS = require(o.engine ? path.resolve(o.engine) : path.join(ROOT, 'src', 'hand-state.js'));
  const P = PUBLISHED, tr = buildTransition(P), reader = SC.tableReader(1, 8, WIDTH), step = Math.max(1, Number(o.step) || 2);
  const base = tr.frames.slice(0, -1).map((f) => ({ f, x: readImage(reader, f.img) })), nextRead = readImage(reader, tr.next.img);
  for (const b of base) if (!b.x.ok) throw new Error('the replay frame "' + b.f.label + '" is unreadable: ' + b.x.reason);
  if (!nextRead.ok) throw new Error('the hand ' + (P.hand + 1) + ' opening frame is unreadable: ' + nextRead.reason);
  let seq = 0; const feed = (e, obs) => e.ingest({ ...obs, seq: ++seq, seats: obs.seats.map((s) => ({ ...s })) });
  // the readings of hand 22 (all must be accepted: the tracker agrees with the simulator at the settlement)
  const e0 = engineFor(HS); for (const b of base) { const r = feed(e0, b.x.observation); if (!r.accepted) throw new Error('the replay reading of "' + b.f.label + '" was refused: ' + JSON.stringify(r.issues[0])); }
  const settled = e0.tour.lastSettled;
  const out = { format: 'eightmax-m62-boundary-replay', version: 1, tool: 'tools/boundary-replay-0370m62.cjs', engine: o.engine ? path.basename(path.dirname(path.dirname(path.resolve(o.engine)))) + '/src/hand-state.js' : 'src/hand-state.js', image: { width: WIDTH, height: HEIGHT },
    published: { settled: P.settled, opened: P.opened, refused: P.refused, oldRevision: P.oldRevision, newRevision: P.newRevision }, assumptions: { pre22: P.pre22, button22: P.button22, actions: P.actions, note: 'only seats 3 and 5, the hand numbers and the revisions are published; the other seats are chosen consistently with them' },
    simulator: { old: { revision: tr.old.rev, view: tr.old.view, hand: tr.old.hand, status: tr.old.status, stacks: tr.old.stacks }, next: { revision: tr.next.rev, view: tr.next.view, hand: tr.next.hand, button: tr.next.button, actor: tr.next.actor, stacks: tr.next.stacks, bets: tr.next.bets } },
    tracker: { settledHand: settled && settled.hand, settledStacks: settled && settled.stacks }, tears: [], groups: {}, verdict: null };
  const checks = { readable: 0, publishedReading: 0, tornAccepted: 0, nextRefused: 0, rowsPublished: [] };
  for (const dir of ['new-above', 'old-above']) for (let y = 0; y <= HEIGHT; y += step) {
    const img = dir === 'new-above' ? tear(tr.next.img, tr.old.img, y) : tear(tr.old.img, tr.next.img, y), x = readImage(reader, img);
    const row = { direction: dir, row: y };
    if (!x.ok) { row.reading = 'unreadable'; row.stage = x.stage; row.reason = x.reason.slice(0, 120); }
    else {
      const ob = x.observation, b = brief(ob), sameOld = JSON.stringify(b.stacks) === JSON.stringify(tr.old.stacks) && b.hand === tr.old.hand && b.revision === tr.old.rev, sameNew = JSON.stringify(b.stacks) === JSON.stringify(tr.next.stacks) && b.hand === tr.next.hand && b.revision === tr.next.rev;
      row.reading = sameOld ? 'the old frame (consistent)' : sameNew ? 'the new frame (consistent)' : 'COMBINED'; row.observation = b;
      if (row.reading === 'COMBINED') {
        checks.readable++;
        if (b.hand === P.refused.hand && b.revision === P.refused.revision && b.stacks[3] === P.refused.seat3 && b.stacks[5] === P.refused.seat5) { row.published = true; checks.publishedReading++; checks.rowsPublished.push(dir + ':' + y); }
        const e = engineFor(HS); seq = 0; for (const bb of base) feed(e, bb.x.observation);
        const r1 = feed(e, ob), r2 = feed(e, nextRead.observation);
        row.tracker = { accepted: r1.accepted, code: r1.accepted ? null : r1.issues[0].code, detail: r1.accepted ? null : r1.issues[0].detail.slice(0, 260) };
        row.next = { accepted: r2.accepted, code: r2.accepted ? null : r2.issues[0].code, hand: r2.accepted ? r2.state.hand : null };
        if (r1.accepted) checks.tornAccepted++; if (!r2.accepted) checks.nextRefused++;
      }
    }
    out.tears.push(row);
    const k = row.reading === 'COMBINED' ? 'combined -> tracker ' + (row.tracker.accepted ? 'ACCEPTED' : row.tracker.code) + ', next reading ' + (row.next.accepted ? 'accepted' : row.next.code) + (row.published ? ' [the published reading]' : '') : row.reading === 'unreadable' ? 'unreadable (' + row.stage + ')' : row.reading;
    (out.groups[dir + ': ' + k] || (out.groups[dir + ': ' + k] = [])).push(y);
  }
  for (const [k, ys] of Object.entries(out.groups)) out.groups[k] = { rows: ys.length, first: ys[0], last: ys[ys.length - 1] };
  out.checks = checks;
  out.verdict = { publishedReadingReproduced: checks.publishedReading > 0, combinedReadings: checks.readable, combinedAccepted: checks.tornAccepted, nextCorrectReadingRefused: checks.nextRefused,
    ok: checks.publishedReading > 0 && checks.tornAccepted === 0 && checks.nextRefused === 0,
    firstDivergence: 'capture: the image combines two rendered frames - the status strip (revision ' + tr.old.rev + ', view seat ' + tr.old.view + ', no hand in progress) and the rows below the tear from revision ' + tr.old.rev + ', the table above it from revision ' + tr.next.rev + ' (hand ' + tr.next.hand + ' drawn from view seat ' + tr.next.view + '). Recognition then reads the table with the strip\'s view seat ' + tr.old.view + ' instead of ' + tr.next.view + ': every seat moves ' + ((tr.old.view - tr.next.view + 8) % 8) + ' places round the table (observed seat s shows seat s - ' + ((tr.old.view - tr.next.view + 8) % 8) + '), so seat 3 reads the eliminated seat 1 (0 chips) and seat 5 reads seat 3 (1,110). The hand number (23, drawn at the top) comes from the new frame, the revision (140, in the strip) from the old one.' };
  return out;
}

/* ---------------- exact replay of a run's boundary trace ---------------- */
function exact(traceFile, oracleFile) {
  const doc = JSON.parse(fs.readFileSync(traceFile, 'utf8')), reader = SC.tableReader(doc.table || 1, 8, undefined), rep = { format: 'eightmax-m62-boundary-replay-exact', version: 1, trace: path.basename(traceFile), reason: doc.reason, hand: doc.hand, frames: [], entries: [], oracle: null, divergence: [] };
  const states = new Map();   // revision -> simulator state (after the event that produced it)
  let events = (doc.oracle && doc.oracle.events) || [];
  if (oracleFile) events = fs.readFileSync(oracleFile, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  for (const e of events) { const st = e.after || e.state; const rv = Number.isInteger(e.rev) ? e.rev : null; if (rv !== null && st && Array.isArray(st.stacks)) states.set(rv, { kind: e.kind, hand: st.hand, status: st.status, stacks: st.stacks, actor: st.actor, dealer: st.dealer }); }
  rep.oracle = { events: events.length, revisions: [...states.keys()].sort((a, b) => a - b).slice(-40) };
  for (const en of doc.entries || []) rep.entries.push({ seq: en.seq, kind: en.kind, frameId: en.frameId, accepted: en.accepted, issue: en.issues && en.issues[0] ? en.issues[0].code : null, hand: en.obs && en.obs.hand, revision: en.obs && en.obs.simRevision, stacks: en.obs && en.obs.seats ? en.obs.seats.map((s) => s && s[0]) : null });
  for (const f of doc.frames || []) {
    if (!f.png) { rep.frames.push({ seq: f.seq, frameId: f.frameId, note: 'no image in the trace' }); continue; }
    const img = IC.decodePng(Buffer.from(f.png, 'base64')), x = readImage(SC.tableReader(doc.table || 1, 8, img.width), img), fr = { seq: f.seq, frameId: f.frameId, width: img.width, height: img.height };
    if (!x.ok) { fr.reading = x.stage + ': ' + x.reason; rep.frames.push(fr); continue; }
    const b = brief(x.observation); fr.reading = b;
    // the simulator's state at the strip's revision and at the next ones: which state, under which rotation, explains the seats read?
    const cands = [];
    for (const [rv, s] of states) if (Math.abs(rv - b.revision) <= 3) for (let k = 0; k < s.stacks.length; k++) { const n = s.stacks.length, rot = s.stacks.map((_, i) => s.stacks[(i - k + n) % n]); let m = 0; for (let i = 0; i < n; i++) if (rot[i] === b.stacks[i]) m++; cands.push({ revision: rv, hand: s.hand, rotation: k, matchingSeats: m, of: n }); }
    cands.sort((a, c) => c.matchingSeats - a.matchingSeats || Math.abs(a.revision - b.revision) - Math.abs(c.revision - b.revision));
    fr.bestExplanations = cands.slice(0, 4);
    const atRev = states.get(b.revision);
    if (atRev && (atRev.hand !== b.hand || JSON.stringify(atRev.stacks) !== JSON.stringify(b.stacks))) {
      const best = cands[0], fields = [];
      if (atRev.hand !== b.hand) fields.push('hand: the strip revision ' + b.revision + ' is hand ' + atRev.hand + ' in the simulator, the table shows hand ' + b.hand);
      atRev.stacks.forEach((v, i) => { if (v !== b.stacks[i]) fields.push('seat ' + i + ': simulator ' + v + ' at revision ' + b.revision + ', read ' + b.stacks[i]); });
      rep.divergence.push({ frameSeq: f.seq, frameId: f.frameId, fields, explanation: best ? 'the seats read are the simulator\'s stacks of revision ' + best.revision + ' (hand ' + best.hand + ') moved ' + best.rotation + ' places (' + best.matchingSeats + ' of ' + best.of + ' seats match)' : null });
    }
    rep.frames.push(fr);
  }
  rep.verdict = rep.divergence.length ? 'first divergence at frame ' + rep.divergence[0].frameSeq + ': ' + rep.divergence[0].fields[0] + (rep.divergence[0].explanation ? '; ' + rep.divergence[0].explanation : '') : 'no frame of the trace diverges from the simulator state at its own revision' + (states.size ? '' : ' (no oracle states to compare with)');
  return rep;
}

function main() {
  const out = arg('out', null), trace = arg('trace', null);
  const rep = trace ? exact(trace, arg('oracle', null)) : synthetic({ step: arg('step', '2'), engine: arg('engine', null) });
  if (out) fs.writeFileSync(out, JSON.stringify(rep, null, 1) + '\n');
  if (trace) { console.log(JSON.stringify({ verdict: rep.verdict, divergence: rep.divergence.slice(0, 3) }, null, 1)); return; }
  console.log('simulator: hand ' + rep.simulator.old.hand + ' settled at revision ' + rep.simulator.old.revision + ' (view seat ' + rep.simulator.old.view + ') stacks ' + rep.simulator.old.stacks.join(',') + '; hand ' + rep.simulator.next.hand + ' opened at revision ' + rep.simulator.next.revision + ' (view seat ' + rep.simulator.next.view + ') stacks ' + rep.simulator.next.stacks.join(','));
  console.log('tracker settled hand ' + rep.tracker.settledHand + ': ' + (rep.tracker.settledStacks || []).join(','));
  for (const [k, g] of Object.entries(rep.groups)) console.log('  ' + k.padEnd(110) + ' rows ' + g.first + '..' + g.last + ' (' + g.rows + ')');
  console.log(JSON.stringify(rep.verdict, null, 1));
  process.exitCode = rep.verdict.ok ? 0 : 1;
}
if (require.main === module) main();
module.exports = { PUBLISHED, buildTransition, renderOpening, tear, readImage, synthetic, exact, engineFor };
