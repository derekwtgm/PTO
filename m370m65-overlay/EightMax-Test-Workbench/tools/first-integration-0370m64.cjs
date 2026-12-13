'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: FIRST INTEGRATION TEST - one recorded 8-max tournament decision (25 bb, BB facing a CO
 * open to 2.5 bb, hero 5d5h; examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl, hand 1, action 7) analysed
 *   (a) by the Workbench: analysis/analyzer.cjs, native calculation, fixed seed and deal budget;
 *   (b) by the STANDALONE path: tools/standalone-run-0370m64.cjs (Python reference spec + mwcli started directly; no Workbench module)
 *       with the same deals, seeds, threads, memory and identical --node / --ev requests;
 * and (c) compared: the reconstructed facts (hole cards, positions, button, stacks, blinds/antes, pot, history, effective stack, legal
 * actions, raise range) against values written down by hand from the scenario; canonical spec, node request, state SHA-256, node output
 * (bytes, stateId, path, history, actions and amounts), EV request, frequencies and EV bits, bet sizes. Every difference is listed.
 * Precomputed path: the 2.0 bb open (the same table, examples/.../first-integration-bb-vs-co-open-2.0.jsonl) through the Workbench chart
 * lookup against the independent scratch lookup (bb_vs_open.js: --scratch-script FILE runs it, otherwise its stored output
 * tests/fixtures/m64/charts/scratch-bb-vs-open-8max-25bb-518.json, sha256 pinned there) for the hero class and all 169 classes; the 2.5 bb
 * open must be refused by the charts with the reason.
 *
 *   node tools/first-integration-0370m64.cjs --out DIR [--deals 500000] [--threads 2] [--mem-mib 2048] [--ev-samples 20000] [--ev-seed 7]
 *        [--ev-method auto] [--timeout-s 1800] [--python CMD] [--scratch-script FILE] [--update-expected]
 * DIR receives first-integration.json {ok, summary, differences, ...}, first-integration.md, workbench-result.json, precomputed-2.0-result.json,
 * chart-refusal-2.5-result.json, approximation-2.5-result.json and standalone/ (raw mwcli outputs). Trained states live in temporary folders that are deleted.
 * --update-expected also writes the committed expectations to examples/solver-analysis/first-integration/ (spec, requests, expected node
 * and EV outputs, hashes, the comparison; never the state file). The solver program: EIGHTMAX_M64_MWCLI, else the bundled mwcli.exe
 * (Windows). Exit codes: 0 identical, 1 a difference or a failure, 2 usage. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), cp = require('node:child_process');
const A = require('../analysis/analyzer.cjs'), CS = require('../analysis/chart-source.cjs'), MB = require('../analysis/mwcli-bridge.cjs');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), DV = require('../src/decision-validator.js'), T = require('../src/solver-translate-535.js'), R = require('../src/solver-analysis-result.js');

const APP = path.resolve(__dirname, '..');
const HANDS = path.join(APP, 'examples', 'solver-analysis', 'hands');
const COMMITTED = path.join(APP, 'examples', 'solver-analysis', 'first-integration');
const REC25 = 'first-integration-bb-vs-co-open-2.5.jsonl', REC20 = 'first-integration-bb-vs-co-open-2.0.jsonl', HAND = 1, ACTION = 7;
const SCRATCH_FIXTURE = 'tests/fixtures/m64/charts/scratch-bb-vs-open-8max-25bb-518.json', SCRATCH_FIXTURE_SHA = 'ca3d45c20e73d33cdd0089f65faa563b36d0b976638751a031a318455c560dfd';
const SCRATCH_SCRIPT_SHA = '27dfb80c8e0e69b671e7f0ad52c1a319f16d8b840d6056e966b26be4e732ada5';

// The facts of the decision, written down by hand from the scenario (8 players, 2,500 chips each = 25 bb, button seat 0, SB 50 / BB 100,
// individual ante 10; UTG..HJ fold, CO raises to 250, BTN and SB fold; hero BB 5d5h) - NOT computed by any Workbench module.
const EXPECTED = Object.freeze({
  heroSeat: 2, heroPosition: 'BB', heroCards: ['5d', '5h'], button: 0, sbSeat: 1, bbSeat: 2,
  positions: { 3: 'UTG', 4: 'UTG+1', 5: 'MP', 6: 'HJ', 7: 'CO', 0: 'BTN', 1: 'SB', 2: 'BB' },
  startStacks: [2500, 2500, 2500, 2500, 2500, 2500, 2500, 2500], blinds: { sb: 50, bb: 100, ante: 10, anteType: 'individual' }, openingPot: 230,
  history: [['UTG', 'fold', null], ['UTG+1', 'fold', null], ['MP', 'fold', null], ['HJ', 'fold', null], ['CO', 'raise', 250], ['BTN', 'fold', null], ['SB', 'fold', null]],
  pot: 480, currentBet: 250, toCall: 150, heroStack: 2390, heroStreetBet: 100, effectiveStack: 2490, minRaiseTo: 400, maxRaiseTo: 2490,
  legal: ['fold', 'call', 'raise', 'all-in'], recordedAction: { type: 'call', to: 250 },
  // the same decision in the engine's 4-player study (live: CO, BTN, SB, BB; the folded players' antes are dead money), in big blinds
  engine: { actor: 3, pot: 4.8, price: 2.5, behind: [22.4, 24.9, 24.4, 23.9], committed: [2.5, 0, 0.5, 1], history: [[0, 'Raise to', 2.5], [1, 'Fold', 0], [2, 'Fold', 0.5]] },
});

class UsageError extends Error {}
function args(argv) {
  const o = { out: null, deals: 500000, threads: 2, memMiB: 2048, evSamples: 20000, evSeed: 7, evMethod: 'auto', timeoutS: 1800, python: null, scratchScript: null, updateExpected: false };
  const num = (k, v) => { if (!/^\d+$/.test(String(v))) throw new UsageError(k + ' needs a whole number'); return Number(v); };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => { if (i + 1 >= argv.length) throw new UsageError(k + ' needs a value'); return argv[++i]; };
    if (k === '--out') o.out = path.resolve(v()); else if (k === '--deals') o.deals = num(k, v()); else if (k === '--threads') o.threads = num(k, v());
    else if (k === '--mem-mib') o.memMiB = num(k, v()); else if (k === '--ev-samples') o.evSamples = num(k, v()); else if (k === '--ev-seed') o.evSeed = num(k, v());
    else if (k === '--ev-method') o.evMethod = v(); else if (k === '--timeout-s') o.timeoutS = num(k, v()); else if (k === '--python') o.python = v();
    else if (k === '--scratch-script') o.scratchScript = path.resolve(v()); else if (k === '--update-expected') o.updateExpected = true;
    else throw new UsageError('unknown option ' + k);
  }
  if (!o.out) o.out = path.join(MB.defaultWorkBase(), 'first-integration-' + new Date().toISOString().replace(/[:.]/g, '-'));
  if (MB.isInside(o.out, APP)) throw new UsageError('refused: --out must be outside the application folder');
  // threads 2 is the requested value of the committed run; the default shared action stream trains on ONE thread (mwcli reports
  // threadsUsed 1); the threads also go to the --ev request
  if (o.threads > 2 || o.memMiB > 2048) process.stderr.write('note: threads ' + o.threads + ', memory ' + o.memMiB + ' MiB (the committed run requested threads 2 - the shared stream trains on one thread - and 2048 MiB)\n');
  return o;
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const rd = (f) => fs.readFileSync(f);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const bits = (x) => (typeof x === 'number' ? MB.bitsOf(x) : null);
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const ms2 = (x) => Math.round(x * 100) / 100;
// an independent decoding of the engine's card numbers (rank 2..A = 0..12, suit c d h s): 4 * rank + suit
const cardOf = (i) => '23456789TJQKA'[Math.floor(i / 4)] + 'cdhs'[i % 4];
const record = (f) => RH.parseJsonl(fs.readFileSync(path.join(HANDS, f), 'utf8')).records.find((r) => r.hand === HAND);

async function main() {
  const o = args(process.argv.slice(2)), t0 = nowMs();
  fs.mkdirSync(o.out, { recursive: true });
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'eightmax-first-integration-'));
  const R0 = { format: 'eightmax-workbench-first-integration', version: 1, ok: false, summary: '', createdAt: new Date().toISOString(), workbench: R.WORKBENCH,
    decision: { record: 'examples/solver-analysis/hands/' + REC25, hand: HAND, actionIndex: ACTION },
    settings: { deals: o.deals, threads: o.threads, memMiB: o.memMiB, evSamples: o.evSamples, evSeed: o.evSeed, evMethod: o.evMethod, seed: T.DEFAULTS.seed, menus: 'default', payoff: 'chip' },
    solver: null, facts: [], comparisons: [], differences: [], explainedDifferences: [], hero: null, quality: null, timings: {}, resources: {}, precomputed: null, committed: null, problems: [],
    gtoClaim: false, accuracyVerified: false };
  const fact = (name, expected, workbench, extra) => { const ok = same(expected, workbench); R0.facts.push(Object.assign({ name, expected, workbench, ok }, extra || {})); if (!ok) R0.differences.push({ what: 'fact: ' + name, expected, workbench, cause: 'the Workbench replay does not reconstruct the hand-written value' }); return ok; };
  const cmp = (name, workbench, standalone, cause) => { const ok = same(workbench, standalone); R0.comparisons.push({ name, workbench, standalone, ok }); if (!ok) R0.differences.push({ what: name, workbench, standalone, cause: cause || 'not identical' }); return ok; };
  const explain = (what, workbench, standalone, cause) => R0.explainedDifferences.push({ what, workbench, standalone, cause });
  let an = null;
  try {
    // ------------------------------------------------------------------------------------------------ 1. facts (Workbench replay)
    const rec25 = record(REC25), rec20 = record(REC20);
    const dp = HR.decisionPoint(rec25, ACTION);
    if (!dp.ok) { R0.problems.push('the decision point cannot be reconstructed: ' + dp.problems.map((p) => p.code).join(', ')); return finish(R0, o, work, t0); }
    fact('hero seat and position', [EXPECTED.heroSeat, EXPECTED.heroPosition], [dp.hero.seat, dp.hero.position]);
    fact('hero hole cards', EXPECTED.heroCards, dp.hero.cards);
    fact('button, small blind, big blind seats', [EXPECTED.button, EXPECTED.sbSeat, EXPECTED.bbSeat], [dp.button, dp.sbSeat, dp.bbSeat]);
    fact('positions by seat', EXPECTED.positions, Object.fromEntries(dp.seats.map((s) => [s.seat, s.position])));
    fact('starting stacks (seats 0..7)', EXPECTED.startStacks, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (dp.seats.find((s) => s.seat === i) || {}).startStack));
    fact('blinds and antes', EXPECTED.blinds, { sb: dp.format.sb, bb: dp.format.bb, ante: dp.format.ante, anteType: dp.format.anteType });
    fact('opening pot (antes + blinds)', EXPECTED.openingPot, rec25.openingPot);
    fact('betting history before the decision', EXPECTED.history, dp.history.map((h) => [h.position, h.type, h.to]));
    fact('pot / current bet / to call', [EXPECTED.pot, EXPECTED.currentBet, EXPECTED.toCall], [dp.pot, dp.currentBet, dp.legal.toCall]);
    fact('hero stack and street bet', [EXPECTED.heroStack, EXPECTED.heroStreetBet], [dp.hero.stack, dp.hero.streetBet]);
    fact('effective stack (chips, street bets included)', EXPECTED.effectiveStack, dp.effectiveStack);
    fact('legal action kinds', EXPECTED.legal, DV.legalActionsFromDecisionPoint(dp).map((a) => a.kind));
    fact('raise range (to)', [EXPECTED.minRaiseTo, EXPECTED.maxRaiseTo], [dp.legal.minRaiseTo, dp.legal.maxRaiseTo]);
    fact('recorded hero action', EXPECTED.recordedAction, dp.recordedAction);

    // ------------------------------------------------------------------------------------------------ 2. Workbench native analysis
    an = A.createAnalyzer({ root: APP, workBase: path.join(work, 'workbench'), cache: false });
    const id = await an.identity();
    R0.solver = { ok: id.ok, code: id.code, program: id.summary ? id.summary.program : null, programSha256: id.summary ? id.summary.programSha256 : null, kind: id.summary ? id.summary.kind : null,
      identityVerified: !!(id.verify && id.verify.identityVerified), build: id.verify ? id.verify.build : null, identityMs: id.ms };
    R0.timings.identityMs = id.ms;
    // R0.solver.program is the app-relative display path (it goes into the reports); the standalone run gets the verified absolute path
    if (!id.ok) { R0.problems.push('no verified EightMax 5.35 program: ' + id.message); return finish(R0, o, work, t0); }
    process.stdout.write('Workbench: native analysis, ' + o.deals + ' deals, threads ' + o.threads + ' ...\n');
    const req = { source: 'native', limits: { deals: o.deals, threads: o.threads, memMiB: o.memMiB, timeoutMs: o.timeoutS * 1000, evSamples: o.evSamples, evSeed: o.evSeed }, evMethod: o.evMethod, tool: 'tools/first-integration-0370m64.cjs' };
    const wb = await an.analyze(rec25, ACTION, req);
    writeJson(path.join(o.out, 'workbench-result.json'), wb);
    if (wb.source.kind !== 'native-calculation' || wb.coverage.status !== 'exact') { R0.problems.push('the Workbench analysis did not give a native calculation: ' + wb.errors.map((e) => e.code + ' ' + e.message).join('; ')); return finish(R0, o, work, t0); }
    const rp = wb.reproducibility;
    R0.timings.workbench = wb.timing; R0.resources.workbench = wb.resources;

    // ------------------------------------------------------------------------------------------------ 3. standalone path
    process.stdout.write('Standalone: Python reference spec + mwcli started directly ...\n');
    const sdir = path.join(o.out, 'standalone'); fs.rmSync(sdir, { recursive: true, force: true });
    const sargv = [path.join(APP, 'tools', 'standalone-run-0370m64.cjs'), '--record', path.join(HANDS, REC25), '--hand', String(HAND), '--action', String(ACTION), '--out', sdir,
      '--mwcli', id.verify.program, '--deals', String(o.deals), '--threads', String(o.threads), '--mem-mib', String(o.memMiB), '--ev-samples', String(o.evSamples), '--ev-seed', String(o.evSeed),
      '--ev-method', o.evMethod, '--timeout-s', String(o.timeoutS), ...(o.python ? ['--python', o.python] : [])];
    const ts = nowMs(), sr = cp.spawnSync(process.execPath, sargv, { shell: false, windowsHide: true, timeout: (o.timeoutS + 120) * 1000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    R0.timings.standaloneProcessMs = ms2(nowMs() - ts);
    fs.writeFileSync(path.join(o.out, 'standalone.log'), String(sr.stdout || '') + String(sr.stderr || ''));
    let S = null; try { S = readJson(path.join(sdir, 'summary.json')); } catch (e) { /* below */ }
    if (!S || !S.ok) { R0.problems.push('the standalone run failed (exit ' + sr.status + '): ' + (S ? S.problems.join('; ') : String(sr.stderr || sr.error || '').slice(0, 400))); return finish(R0, o, work, t0); }
    R0.timings.standalone = S.timings; R0.resources.standalone = S.train; R0.standaloneSpecFrom = S.input.specFrom;
    if (S.input.specFrom === 'committed') explain('standalone spec', 'Workbench translation', 'committed Python reference output', (S.pythonMissing || 'Python 3 was not found') + ': the standalone run used the committed output of tools/standalone-spec-0370m64.py for this decision (bundled), compared below with the Workbench JavaScript translation');   // 0.37.0 Milestone 6.5: Python not installed is reported as such
    const nodeOut = rd(path.join(sdir, 'node.json')), node = JSON.parse(nodeOut.toString('utf8')), evOut = readJson(path.join(sdir, 'ev.json'));
    const item = node.hands.items.find((h) => h.i === S.nodeRequest.offset), evh = evOut.hands.find((h) => h.i === S.nodeRequest.offset);

    // ------------------------------------------------------------------------------------------------ 4. comparisons
    // the reconstructed facts in the engine study: Python's expectation, the standalone node, the Workbench node
    const py = S.pythonSummary || {};
    fact('engine study: actor, pot, price (Python reference)', [EXPECTED.engine.actor, EXPECTED.engine.pot, EXPECTED.engine.price], py.expected ? [py.expected.actor, py.expected.pot, py.expected.price] : null);
    fact('engine study: chips behind and committed (Python reference)', [EXPECTED.engine.behind, EXPECTED.engine.committed], py.expected ? [py.expected.behind, py.expected.committed] : null);
    fact('engine study: chips behind and committed (standalone node)', [EXPECTED.engine.behind, EXPECTED.engine.committed], [node.node.behind, node.node.committed]);
    fact('engine history (standalone node)', EXPECTED.engine.history, node.history.map((h) => [h.seat, h.action, h.to]));
    fact('engine hero hand (standalone node, card numbers decoded here)', EXPECTED.heroCards, item ? item.cards.map(cardOf) : null);
    cmp('engine actor / pot / price (Workbench node vs standalone node)', [wb.node.actor, wb.node.pot, wb.node.price], [node.node.actor, node.node.pot, node.node.price]);
    cmp('engine effective stack (Workbench node vs standalone node)', wb.node.engineEffectiveStack, node.node.effectiveStack);
    explain('effective stack', wb.node.effectiveStack + ' bb (Workbench: smaller of hero and largest live opponent, street bets included)', node.node.effectiveStack + ' bb (engine node: chips behind)',
      'two definitions: the Workbench counts the chips already bet this street (CO 22.4 behind + 2.5 bet = hero 23.9 + 1 = 24.9 bb); the engine node reports the smallest stack still behind among the live players (CO 22.4 bb). Both are shown, neither is altered');
    cmp('canonical spec SHA-256 (Workbench translation vs Python reference)', rp.specCanonicalSha256, py.canonicalSha256);
    cmp('canonical spec SHA-256 (Python spec bytes re-canonicalised)', rp.specCanonicalSha256, sha(T.canonicalJSON(readJson(path.join(sdir, 'spec.json')))));
    explain('spec file bytes', rp.specSha256 + ' (' + rp.specBytes + ' bytes, JavaScript JSON.stringify)', S.specSha256 + ' (' + S.specBytes + ' bytes, Python json.dumps)',
      'number formatting only (Python writes 1.0 and 0.0 where JavaScript writes 1 and 0); the canonical form above, the trained state and every output are identical');
    cmp('node request SHA-256', rp.nodeRequestSha256, S.nodeRequestSha256);
    cmp('node request', rp.nodeRequest, S.nodeRequest);
    cmp('trained state SHA-256', rp.stateSha256, S.stateSha256);
    cmp('trained state bytes', rp.stateBytes, S.stateBytes);
    cmp('node output SHA-256 (raw mwcli stdout)', rp.nodeOutputSha256, sha(nodeOut));
    cmp('node stateId / path', [wb.node.stateId, wb.node.path], [node.node.stateId, S.nodeRequest.path]);
    cmp('node history (seat, slot, action, to)', wb.node.history.map((h) => [h.seat, h.slot, h.action, h.to]), node.history.map((h) => [h.seat, h.slot, h.action, h.to]));
    cmp('node actions (slot, engine name, to)', wb.actions.map((a) => [a.slot, a.engineName, a.engineToBB]), node.actions.map((a) => [a.slot, a.name, a.to]));
    cmp('bet sizes (raise / all-in, bb)', wb.actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in').map((a) => a.engineToBB), node.actions.filter((a) => /raise|all-in/i.test(a.name)).map((a) => a.to));
    cmp('hero row and key', [wb.coverage.quality.rowFound, wb.coverage.quality.keyFound, wb.hero.rangeIndex], item ? [item.row, item.key.found, item.i] : null);
    cmp('hero frequencies (IEEE-754 bits)', wb.actions.map((a) => bits(a.frequency)), wb.actions.map((a) => bits(item.average[a.slot])));
    cmp('EV request SHA-256', rp.evRequestSha256, S.evRequestSha256);
    cmp('EV request', rp.evRequest, S.evRequest);
    cmp('EV status / method', [wb.coverage.quality.evStatus, rp.evMethodUsed], [evOut.status, evh.method]);
    cmp('EV bits', rp.evBits, wb.actions.map((a) => evh.evBits[a.slot]));
    cmp('EV values (bits of evBB)', wb.actions.map((a) => bits(a.evBB)), wb.actions.map((a) => bits(evh.ev[a.slot])));
    cmp('EV standard errors (bits)', wb.actions.map((a) => bits(a.evStdErr)), wb.actions.map((a) => bits(evh.stdErr[a.slot])));
    cmp('EV fallback shares and influence', [wb.actions.map((a) => bits(a.fallbackShare)), wb.coverage.quality.influence], [wb.actions.map((a) => bits(evh.fallbackShare[a.slot])), evOut.coverage.influence]);
    cmp('training: deals, rows, states', [wb.source.detail.deals, wb.resources.rows, wb.resources.states], [S.train.iterations, S.train.rows, S.train.states]);
    explain('EV output bytes', rp.evOutputSha256, sha(rd(path.join(sdir, 'ev.json'))), 'the --ev output carries run times (elapsedMs, deadline, execution) and work counters (work.treeVisits and the others vary with the thread scheduling); every EV number is compared bit for bit above');
    if (wb.resources.threadsUsed !== o.threads) explain('threads used', wb.resources.threadsUsed, S.train.threadsUsed, 'mwcli reports ' + S.train.threadsUsed + ' training thread(s) for this study although ' + o.threads + ' were requested (its own choice; same on both paths)');

    R0.hero = { cards: dp.hero.cards, position: dp.hero.position, rangeIndex: wb.hero.rangeIndex, class169: wb.hero.class169,
      actions: wb.actions.map((a) => ({ id: a.id, label: a.label, engine: a.engineName + ' ' + a.engineToBB, frequency: a.frequency, evBB: a.evBB, evStdErr: a.evStdErr, fallbackShare: a.fallbackShare, evBits: bits(a.evBB) })),
      betSizesBB: wb.betSizes, aggregate: wb.aggregate ? wb.aggregate.frequencies : null };
    R0.quality = { visited: wb.coverage.quality.visited, rowFound: wb.coverage.quality.rowFound, keyFound: wb.coverage.quality.keyFound, evStatus: wb.coverage.quality.evStatus, evMethod: wb.coverage.quality.evMethod,
      influence: wb.coverage.quality.influence, maxFallbackShare: wb.coverage.quality.maxFallbackShare, sampleFallbackShare: wb.coverage.quality.sampleFallbackShare, warnings: wb.coverage.warnings.map((w) => w.code) };
    R0.hashes = { specSha256Workbench: rp.specSha256, specSha256Python: S.specSha256, specCanonicalSha256: rp.specCanonicalSha256, nodeRequestSha256: rp.nodeRequestSha256, stateSha256: rp.stateSha256, stateBytes: rp.stateBytes,
      nodeOutputSha256: rp.nodeOutputSha256, evRequestSha256: rp.evRequestSha256, evBits: rp.evBits, programSha256: R0.solver.programSha256, build: rp.build };

    // ------------------------------------------------------------------------------------------------ 5. precomputed path
    process.stdout.write('Precomputed: 2.0 bb open (chart vs independent scratch lookup), 2.5 bb open refused ...\n');
    R0.precomputed = await precomputed(an, rec20, rec25, o, work);
    for (const d of R0.precomputed.differences) R0.differences.push(d);
    writeJson(path.join(o.out, 'precomputed-2.0-result.json'), R0.precomputed.result20); writeJson(path.join(o.out, 'chart-refusal-2.5-result.json'), R0.precomputed.result25);
    if (R0.precomputed.result25a) writeJson(path.join(o.out, 'approximation-2.5-result.json'), R0.precomputed.result25a);
    delete R0.precomputed.result20; delete R0.precomputed.result25; delete R0.precomputed.result25a;

    // ------------------------------------------------------------------------------------------------ 6. committed expectations
    R0.committed = committedCheck(o, R0, S, sdir, nodeOut);
    for (const d of R0.committed.blocking) R0.differences.push(d);
    if (o.updateExpected) writeExpected(o, R0, S, sdir, wb);
  } catch (e) {
    R0.problems.push('error: ' + (e && e.stack || e));
  } finally {
    if (an) an.close();
  }
  return finish(R0, o, work, t0);
}

async function precomputed(an, rec20, rec25, o, work) {
  const P = { ok: false, scratchSource: null, checks: [], differences: [] };
  const chk = (name, ok, detail) => { P.checks.push({ name, ok: !!ok, detail: detail || '' }); if (!ok) P.differences.push({ what: 'precomputed: ' + name, cause: detail || 'not identical' }); return !!ok; };
  const dp20 = HR.decisionPoint(rec20, ACTION);
  const r20 = await an.analyze(rec20, ACTION, { source: 'precomputed', tool: 'tools/first-integration-0370m64.cjs' });
  P.result20 = r20;
  chk('2.0 bb open: Workbench result is an exact precomputed strategy', r20.source.kind === 'precomputed-strategy' && r20.coverage.status === 'exact', r20.source.label);
  const L = CS.lookup(dp20, { includeRange: true });
  if (!chk('2.0 bb open: chart lookup with range', L.ok, L.ok ? '' : (L.reasons || []).join('; '))) return P;
  let sc = null;
  if (o.scratchScript) {
    // the independent lookup itself (bb_vs_open.js writes its JSON next to itself: it runs from a temporary copy)
    const d = fs.mkdtempSync(path.join(work, 'scratch-')), f = path.join(d, 'bb_vs_open.js'); fs.copyFileSync(o.scratchScript, f);
    const scriptSha = sha(rd(f));
    const r = cp.spawnSync(process.execPath, [f, '--web', path.join(APP, 'solvers', 'eightmax-5.35', 'web'), '--n', '8', '--stack', '25', '--src', '518', '--json', '--pushfold'],
      { shell: false, windowsHide: true, cwd: d, timeout: 120000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    const jf = path.join(d, 'bb_vs_open_8max_25bb_518.json');
    if (chk('independent scratch lookup ran', r.status === 0 && fs.existsSync(jf), 'exit ' + r.status + ' ' + String(r.stderr || '').slice(0, 300))) {
      const b = rd(jf); sc = JSON.parse(b.toString('utf8'));
      P.scratchSource = { kind: 'script run now', scriptSha256: scriptSha, scriptPinned: scriptSha === SCRATCH_SCRIPT_SHA, outputSha256: sha(b), outputEqualsStoredFixture: sha(b) === SCRATCH_FIXTURE_SHA };
    }
  } else {
    const b = rd(path.join(APP, SCRATCH_FIXTURE)); sc = JSON.parse(b.toString('utf8'));
    P.scratchSource = { kind: 'stored output of the scratch script (' + SCRATCH_FIXTURE + ')', outputSha256: sha(b), outputEqualsStoredFixture: sha(b) === SCRATCH_FIXTURE_SHA };
    chk('stored scratch output has its pinned SHA-256', sha(b) === SCRATCH_FIXTURE_SHA, sha(b));
  }
  if (!sc) return P;
  const s = sc.find((x) => x.opener === 'CO');
  if (!chk('scratch lookup has BB vs CO', !!s, '')) return P;
  chk('action labels', same(L.actions.map((a) => a.label), s.totals.map((t) => t.label)), JSON.stringify(L.actions.map((a) => a.label)) + ' vs ' + JSON.stringify(s.totals.map((t) => t.label)));
  chk('bet sizes (to, bb)', same(L.actions.map((a) => (a.kind === 'fold' ? 1 : a.toBB)), s.totals.map((t) => t.to)), JSON.stringify(s.totals.map((t) => t.to)));
  const tot = L.aggregate.frequencies.map((a, i) => Math.abs(a.frequency * 100 - s.totals[i].pct));
  chk('range totals (|difference| < 1e-6 percentage points)', tot.every((x) => x < 1e-6), 'max ' + Math.max(...tot));
  let worstF = 0, worstE = 0, classes = 0, bad = [];
  L.range.classes.forEach((name, k) => {
    const h = s.hands[name]; if (!h) { bad.push(name + ' missing'); return; }
    for (let a = 0; a < L.actions.length; a++) {
      const df = Math.abs(L.range.frequency[a][k] - h.freq[a]), de = Math.abs(L.range.evBB[a][k] - h.ev[a]); worstF = Math.max(worstF, df); worstE = Math.max(worstE, de);
      if (df > 5e-7 || de > 5.1e-7) bad.push(name + ' action ' + a);
    }
    classes++;
  });
  chk('all 169 classes: frequencies and EVs equal (the scratch output is rounded to 6 decimals)', classes === 169 && bad.length === 0, 'classes ' + classes + ', max |freq diff| ' + worstF + ', max |EV diff| ' + worstE + (bad.length ? ', differing: ' + bad.slice(0, 5).join(', ') : ''));
  const hc = s.hands['55'];
  chk('hero class 55 (Workbench result vs scratch)', L.heroClass.name === '55' && r20.hero.class169 === '55' && r20.actions.every((a, i) => Math.abs(a.frequency - hc.freq[i]) <= 5e-7 && Math.abs(a.evBB - hc.ev[i]) <= 5.1e-7),
    JSON.stringify(r20.actions.map((a) => [a.frequency, a.evBB])) + ' vs ' + JSON.stringify([hc.freq, hc.ev]));
  P.heroClass = { name: '55', workbench: r20.actions.map((a) => ({ id: a.id, label: a.label, chartLabel: a.chartLabel, frequency: a.frequency, evBB: a.evBB })), scratch: hc };
  P.rangeTotals = { workbench: L.aggregate.frequencies.map((a) => ({ label: a.label, pct: a.frequency * 100 })), scratch: s.totals.map((t) => ({ label: t.label, pct: t.pct })) };
  P.chart = { file: L.source.file, sha256: L.source.sha256, chartId: L.source.chartId, label: L.source.label, maxClassDifference: { frequency: worstF, evBB: worstE } };
  // the 2.5 bb open is not in any chart: refused with the reason
  const r25 = await an.analyze(rec25, ACTION, { source: 'precomputed', tool: 'tools/first-integration-0370m64.cjs' });
  P.result25 = r25;
  const reason = r25.errors.map((e) => e.message).join(' ');
  chk('2.5 bb open: refused by the charts (unsupported, no actions)', r25.coverage.status === 'unsupported' && r25.source.kind === 'none' && r25.actions.length === 0, r25.coverage.status);
  chk('2.5 bb open: the reason names the open size', /2\.5 BB not in chart/.test(reason) && /chart opens 2\.0 BB/.test(reason), reason);
  P.refusal25 = { status: r25.coverage.status, codes: r25.errors.map((e) => e.code), reason };
  // only when asked (allowApproximation): the nearest chart situation, labelled as an approximation, mapped to legal Workbench actions
  const r25a = await an.analyze(rec25, ACTION, { source: 'precomputed', allowApproximation: true, tool: 'tools/first-integration-0370m64.cjs' });
  P.result25a = r25a;
  // the approximation's node is the chart's 2.0 bb situation, so only its actions are checked against the real decision (as the analyzer does)
  const dv0 = DV.validate(HR.decisionPoint(rec25, ACTION), Object.assign({}, r25a, { node: undefined })), dv = { ok: dv0.problems.every((x) => x.code === 'node-missing'), problems: dv0.problems.filter((x) => x.code !== 'node-missing') };
  chk('2.5 bb open with allowApproximation: labelled approximation, every action legal', r25a.coverage.status === 'approximate' && r25a.source.kind === 'approximation' && /^APPROXIMATION/.test(r25a.source.label) && dv.ok && r25a.actions.length > 0,
    r25a.coverage.status + ' ' + r25a.source.label + (dv.ok ? '' : ' ' + dv.problems.map((x) => x.code).join(',')));
  P.approximation25 = { status: r25a.coverage.status, label: r25a.source.label, actions: r25a.actions.map((x) => ({ id: x.id, label: x.label, frequency: x.frequency })), mapping: r25a.source.detail.mapping };
  P.ok = P.checks.every((c) => c.ok);
  return P;
}

const EXPECTED_FILES = ['standalone-spec.json', 'standalone-node-request.json', 'standalone-ev-request.json', 'standalone-python-summary.json', 'expected-node-output.json', 'expected-ev-output.json', 'expected-sha256.txt'];
/** The --node output against the committed SHA-256 (LF bytes): 'byte-identical', 'identical apart from the line ending (CRLF)' (the
 *  same text with CRLF line ends, as mwcli.exe writes it on Windows) or 'different'. */
function nodeOutputMatch(committedSha256, out) {
  const b = Buffer.isBuffer(out) ? out : Buffer.from(String(out), 'utf8'), raw = sha(b), le = MB.lineEndHashes(b.toString('utf8'));
  return raw === committedSha256 ? 'byte-identical' : le.lf === committedSha256 && raw === le.crlf ? 'identical apart from the line ending (CRLF)' : 'different';
}
function committedCheck(o, R0, S, sdir, nodeOut) {
  const C = { present: false, sameSettings: false, sameProgram: false, compared: [], blocking: [] };
  const f = path.join(COMMITTED, 'expected.json'); if (!fs.existsSync(f)) return C;
  const E = readJson(f); C.present = true;
  C.sameSettings = same(E.settings, R0.settings); C.sameProgram = E.programSha256 === R0.solver.programSha256;
  const c = (name, a, b) => { const ok = same(a, b); C.compared.push({ name, ok, committed: a, now: b }); return ok; };
  c('standalone spec bytes (Python reference, same record)', E.specSha256Python, S.specSha256);
  c('canonical spec SHA-256', E.specCanonicalSha256, R0.hashes.specCanonicalSha256);
  c('node request SHA-256', E.nodeRequestSha256, S.nodeRequestSha256);
  if (C.sameSettings) {
    c('EV request SHA-256', E.evRequestSha256, S.evRequestSha256);
    c('trained state SHA-256', E.stateSha256, S.stateSha256);
    // the committed bytes have LF line ends; mwcli.exe on Windows writes the same JSON with CRLF: accepted, and said so
    const raw = sha(nodeOut), nodeSame = nodeOutputMatch(E.nodeOutputSha256, nodeOut);
    C.compared.push({ name: 'node output SHA-256', ok: nodeSame !== 'different', committed: E.nodeOutputSha256, now: raw, note: nodeSame });
    C.nodeOutput = nodeSame;
    c('EV bits', E.evBits, S.evBits);
    // the EV output without its run-to-run fields (MB.EV_VOLATILE_FIELDS: elapsedMs, deadline, execution, work). Every EV, EV bit,
    // strategy, count and text must be identical; only the inference statistics (MB.EV_LIBM_FIELDS, computed through the C library's
    // erfc/pow/log/sin/cos) may differ in the last places on another CPU or C library, up to MB.EV_LIBM_REL_TOLERANCE, and each such
    // value is listed (Milestone 6.4 round 7)
    const evC = path.join(COMMITTED, 'expected-ev-output.json');
    if (fs.existsSync(evC)) {
      const ec = readJson(evC), en = readJson(path.join(sdir, 'ev.json')), cmp = MB.evOutputCompare(ec, en);
      const note = cmp.identical ? 'identical' : cmp.withinRounding ? 'identical apart from the last places of ' + cmp.rounding.length + ' inference statistic(s) computed through the C library (' + cmp.rounding.map((r) => r.path).join(', ') + '; largest relative difference ' + cmp.maxRel.toExponential(2) + ', at most ' + MB.EV_LIBM_REL_TOLERANCE + ' accepted); every EV, EV bit and strategy identical' : cmp.differences.length + ' value(s) differ: ' + cmp.differences.slice(0, 6).map((d) => d.path).join(', ');
      const entry = { name: 'EV output without ' + MB.EV_VOLATILE_FIELDS.join(', '), ok: cmp.withinRounding, note, rounding: cmp.rounding, differences: cmp.differences.slice(0, 20) };
      if (!cmp.withinRounding) { entry.committed = MB.evOutputStable(ec); entry.now = MB.evOutputStable(en); }
      C.compared.push(entry);
      if (cmp.rounding.length) C.rounding = (C.rounding || []).concat(cmp.rounding.map((r) => Object.assign({ output: 'ev' }, r)));
    }
  }
  // with the very same program and settings, the outputs must be the committed ones (determinism); another build of 5.35 (the Windows
  // release against the Linux build) is reported, not failed: the Workbench-vs-standalone comparison above is the test
  for (const x of C.compared.filter((y) => !y.ok)) {
    const block = x.name.startsWith('standalone spec') || x.name.startsWith('canonical') || x.name.startsWith('node request') || (C.sameProgram && C.sameSettings);
    if (block) C.blocking.push({ what: 'committed expectation: ' + x.name, committed: x.committed, now: x.now, cause: 'not reproduced' });
  }
  C.identical = C.compared.every((x) => x.ok);
  return C;
}

function writeExpected(o, R0, S, sdir, wb) {
  if (R0.differences.length || R0.problems.length) { R0.problems.push('--update-expected: not written (the run has differences)'); return; }
  fs.mkdirSync(COMMITTED, { recursive: true });
  fs.copyFileSync(path.join(sdir, 'spec.json'), path.join(COMMITTED, 'standalone-spec.json'));
  fs.copyFileSync(path.join(sdir, 'node-request.json'), path.join(COMMITTED, 'standalone-node-request.json'));
  fs.copyFileSync(path.join(sdir, 'ev-request.json'), path.join(COMMITTED, 'standalone-ev-request.json'));
  fs.copyFileSync(path.join(sdir, 'node.json'), path.join(COMMITTED, 'expected-node-output.json'));
  fs.copyFileSync(path.join(sdir, 'ev.json'), path.join(COMMITTED, 'expected-ev-output.json'));
  const ps = Object.assign({}, S.pythonSummary); delete ps.run; writeJson(path.join(COMMITTED, 'standalone-python-summary.json'), ps);
  const hx = (k, v) => k + ' ' + v + '\r\n';
  // node = the committed (LF) bytes; nodecrlf = the same text with CRLF line ends, as mwcli.exe writes it on Windows
  const le = MB.lineEndHashes(rd(path.join(COMMITTED, 'expected-node-output.json')).toString('utf8'));
  fs.writeFileSync(path.join(COMMITTED, 'expected-sha256.txt'), hx('deals', R0.settings.deals) + hx('state', S.stateSha256) + hx('node', S.nodeOutputSha256) + hx('nodecrlf', le.crlf) + hx('evbits', S.evBits.join(',')) + hx('program', S.programSha256));
  const E = { format: 'eightmax-workbench-first-integration-expected', version: 1, decision: R0.decision, settings: R0.settings,
    program: S.programKind, programSha256: S.programSha256, build: S.build,
    specSha256Python: S.specSha256, specBytesPython: S.specBytes, specCanonicalSha256: R0.hashes.specCanonicalSha256, specSha256Workbench: R0.hashes.specSha256Workbench,
    nodeRequestSha256: S.nodeRequestSha256, evRequestSha256: S.evRequestSha256, stateSha256: S.stateSha256, stateBytes: S.stateBytes, nodeOutputSha256: S.nodeOutputSha256,
    nodeOutputSha256Crlf: le.crlf, nodeOutputNote: 'nodeOutputSha256: the LF bytes of the Linux build; nodeOutputSha256Crlf: the same text with CRLF line ends, as mwcli.exe writes it on Windows',
    evOutputSha256: sha(rd(path.join(sdir, 'ev.json'))), evOutputNote: 'the EV output holds run times and work counters (' + MB.EV_VOLATILE_FIELDS.join(', ') + '): its bytes differ from run to run; the EV numbers (evBits) do not',
    evBits: S.evBits, frequencies: S.node.heroItem.average, frequencyBits: S.node.heroItem.average.map(bits), betSizesBB: S.node.actions.filter((a) => /raise|all-in/i.test(a.name)).map((a) => a.to),
    hero: R0.hero, quality: R0.quality, training: S.train, files: {} };
  for (const f of EXPECTED_FILES) E.files[f] = { sha256: sha(rd(path.join(COMMITTED, f))), bytes: fs.statSync(path.join(COMMITTED, f)).size };
  writeJson(path.join(COMMITTED, 'expected.json'), E);
  const clean = (r) => { const x = JSON.parse(JSON.stringify(r)); if (x.solver && x.solver.program) x.solver.program = path.basename(x.solver.program); return x; };
  writeJson(path.join(COMMITTED, 'workbench-result.json'), clean(wb));
  writeJson(path.join(COMMITTED, 'precomputed-2.0-result.json'), clean(readJson(path.join(o.out, 'precomputed-2.0-result.json'))));
  writeJson(path.join(COMMITTED, 'chart-refusal-2.5-result.json'), clean(readJson(path.join(o.out, 'chart-refusal-2.5-result.json'))));
  writeJson(path.join(COMMITTED, 'approximation-2.5-result.json'), clean(readJson(path.join(o.out, 'approximation-2.5-result.json'))));
  R0.expectedWritten = path.relative(APP, COMMITTED).split(path.sep).join('/');
}

function markdown(R0) {
  const L = [], yes = (b) => (b ? 'identical' : 'DIFFERENT'), j = (v) => '`' + JSON.stringify(v) + '`';
  L.push('# First integration test - EightMax 5.35 (Workbench 0.37.0 Milestone 6.4)', '');
  L.push('Result: **' + (R0.ok ? 'PASS' : 'FAIL') + '** - ' + R0.summary, '');
  L.push('Decision: ' + R0.decision.record + ', hand ' + R0.decision.hand + ', action ' + R0.decision.actionIndex + ' (8-max tournament, 25 bb, BB 5d5h facing a CO open to 2.5 bb). Offline replay analysis; no GTO claim, accuracy not verified.', '');
  L.push('Settings: ' + j(R0.settings), '');
  if (R0.solver) L.push('Solver: EightMax 5.35 build ' + R0.solver.build + ', program SHA-256 ' + R0.solver.programSha256 + ' (' + R0.solver.kind + '), identity verified: ' + R0.solver.identityVerified, '');
  L.push('## Reconstructed facts (written down by hand vs Workbench replay / engine)', '', '| fact | expected | reconstructed | |', '|---|---|---|---|');
  for (const f of R0.facts) L.push('| ' + f.name + ' | ' + j(f.expected) + ' | ' + j(f.workbench) + ' | ' + (f.ok ? 'ok' : 'DIFFERENT') + ' |');
  L.push('', '## Workbench vs standalone', '', '| compared | Workbench | standalone | |', '|---|---|---|---|');
  for (const c of R0.comparisons) L.push('| ' + c.name + ' | ' + j(c.workbench) + ' | ' + j(c.standalone) + ' | ' + yes(c.ok) + ' |');
  if (R0.hero) {
    L.push('', '## Hero decision (native calculation, ' + R0.settings.deals.toLocaleString('en-US') + ' deals)', '', '| action | engine | frequency | EV (bb) | std err | fallback share | EV bits |', '|---|---|---|---|---|---|---|');
    for (const a of R0.hero.actions) L.push('| ' + a.label + ' | ' + a.engine + ' | ' + (a.frequency * 100).toFixed(2) + ' % | ' + (a.evBB === null ? '-' : a.evBB.toFixed(4)) + ' | ' + (a.evStdErr === null ? '-' : a.evStdErr.toFixed(4)) + ' | ' + (a.fallbackShare === null ? '-' : (a.fallbackShare * 100).toFixed(1) + ' %') + ' | ' + a.evBits + ' |');
    L.push('', 'Quality: ' + j(R0.quality), '');
    // the answer is one sample of the engine's model at this budget (review issue 10): most frequent and EV-best action are named
    const acts = R0.hero.actions.filter((a) => typeof a.evBB === 'number'), top = R0.hero.actions.slice().sort((a, b) => b.frequency - a.frequency)[0], best = acts.slice().sort((a, b) => b.evBB - a.evBB)[0];
    if (top && best) L.push('This is a budget-dependent sample of the engine\'s own model (' + R0.settings.deals.toLocaleString('en-US') + ' deals, not converged), not a recommendation: the most frequent action is ' + top.label + ' (' + (top.frequency * 100).toFixed(2) + ' %), the action with the best EV is ' + best.label + ' (' + best.evBB.toFixed(4) + ' +- ' + (best.evStdErr === null ? '?' : best.evStdErr.toFixed(4)) + ' bb' + (best.fallbackShare === null ? '' : ', fallback share ' + (best.fallbackShare * 100).toFixed(1) + ' %') + ')' + (top.label === best.label ? '' : (() => { const d = Math.abs(best.evBB - top.evBB), se = Math.hypot(best.evStdErr || 0, top.evStdErr || 0); return '; their EV difference ' + d.toFixed(4) + ' bb is ' + (d <= se ? 'within' : 'larger than') + ' the combined standard error ' + se.toFixed(4) + ' bb'; })()) + '. Fallback influence: ' + R0.quality.influence + '. Other budgets give other samples; no claim of game-theory-optimal play.', '');
  }
  if (R0.hashes) { L.push('## Hashes', ''); for (const [k, v] of Object.entries(R0.hashes)) L.push('- ' + k + ': ' + j(v)); L.push(''); }
  L.push('## Timings and resources', '', '- Workbench: ' + j(R0.timings.workbench || null), '- standalone: ' + j(R0.timings.standalone || null), '- Workbench resources: ' + j(R0.resources.workbench || null), '- standalone training: ' + j(R0.resources.standalone || null), '- identity check: ' + R0.timings.identityMs + ' ms; whole test: ' + R0.timings.totalMs + ' ms', '');
  if (R0.precomputed) {
    L.push('## Precomputed path (2.0 bb open) and chart refusal (2.5 bb open)', '', 'Independent lookup: ' + j(R0.precomputed.scratchSource), '');
    for (const c of R0.precomputed.checks) L.push('- ' + (c.ok ? 'ok' : 'DIFFERENT') + ' - ' + c.name + (c.detail ? ': ' + c.detail : ''));
    L.push('');
  }
  if (R0.committed && R0.committed.present) {
    L.push('## Committed expectations (examples/solver-analysis/first-integration)', '', 'same settings: ' + R0.committed.sameSettings + ', same program: ' + R0.committed.sameProgram, '');
    for (const c of R0.committed.compared) L.push('- ' + (c.ok ? 'ok' : 'DIFFERENT') + ' - ' + c.name + (c.note ? ' (' + c.note + ')' : ''));
    L.push('');
  }
  L.push('## Differences', '');
  if (!R0.differences.length) L.push('None.');
  for (const d of R0.differences) L.push('- ' + d.what + ': ' + d.cause);
  L.push('', '## Explained (expected) differences', '');
  for (const d of R0.explainedDifferences) L.push('- ' + d.what + ': ' + d.cause + ' (Workbench ' + j(d.workbench) + ', standalone ' + j(d.standalone) + ')');
  if (R0.problems.length) { L.push('', '## Problems', ''); for (const p of R0.problems) L.push('- ' + p); }
  return L.join('\n') + '\n';
}

function finish(R0, o, work, t0) {
  try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { R0.problems.push('temporary folder not removed: ' + e.message); }
  R0.temporaryFolderRemoved = !fs.existsSync(work);
  R0.timings.totalMs = ms2(nowMs() - t0);
  const facts = R0.facts.filter((f) => f.ok).length, comps = R0.comparisons.filter((c) => c.ok).length;
  R0.ok = R0.problems.length === 0 && R0.differences.length === 0 && R0.facts.length > 0 && R0.comparisons.length > 0 && !!(R0.precomputed && R0.precomputed.ok);
  R0.summary = R0.problems.length ? R0.problems[0].split('\n')[0]
    : (R0.ok ? 'identical' : R0.differences.length + ' difference(s)') + ': ' + facts + '/' + R0.facts.length + ' facts, ' + comps + '/' + R0.comparisons.length + ' Workbench-vs-standalone comparisons'
      + (R0.precomputed ? ', precomputed ' + R0.precomputed.checks.filter((c) => c.ok).length + '/' + R0.precomputed.checks.length : '')
      + (R0.committed && R0.committed.present ? ', committed expectations ' + (R0.committed.identical ? 'reproduced' + (R0.committed.rounding && R0.committed.rounding.length ? ' (' + R0.committed.rounding.length + ' inference statistic(s) differ in the last places, listed)' : '') : 'not all reproduced' + (R0.committed.sameProgram ? '' : ' (another build of the program)')) : '')
      + ' (' + (R0.timings.totalMs / 1000).toFixed(1) + ' s)';
  writeJson(path.join(o.out, 'first-integration.json'), R0);
  fs.writeFileSync(path.join(o.out, 'first-integration.md'), markdown(R0));
  if (o.updateExpected && R0.expectedWritten) {
    const rel = JSON.parse(JSON.stringify(R0, (k, v) => (typeof v === 'string' && v.startsWith(o.out) ? '<out>' + v.slice(o.out.length).split(path.sep).join('/') : v)));
    if (rel.solver && rel.solver.program) rel.solver.program = path.basename(rel.solver.program);
    writeJson(path.join(COMMITTED, 'comparison.json'), rel);
    fs.writeFileSync(path.join(COMMITTED, 'comparison.md'), markdown(rel));
  }
  process.stdout.write((R0.ok ? 'PASS' : 'FAIL') + ' first integration test: ' + R0.summary + '\n  ' + path.join(o.out, 'first-integration.md') + '\n');
  return R0.ok ? 0 : 1;
}

if (require.main === module) {
  main().then((code) => { process.exitCode = code; }, (e) => {
    if (e instanceof UsageError) { process.stderr.write('usage: ' + e.message + '\n'); process.exitCode = 2; } else { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 1; }
  });
}
module.exports = Object.freeze({ EXPECTED, cardOf, nodeOutputMatch });
