#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: TRANSLATION SWEEP against the real EightMax 5.35 solver (offline, development only).
 *
 * For every scenario of tests/fixtures/m64/translate/scenarios.json (recorded through tools/record-hands-0370m64.cjs runScenario) and,
 * with --records, for decision points of a recorded-hand file: translate the decision point (src/solver-translate-535.js), train the
 * study for a SMALL budget, query the hero node and prove
 *   - the node history holds the recorded line with the recorded amounts (1e-9 bb), the actor is the hero, the street, pot, price,
 *     behind and committed equal the decision point (checkNode);
 *   - the hero hand item is present, and the engine actions map to legal Workbench ids (mapNodeActions);
 *   - the hero hand's abstraction key is in the table (and, with --require-row, its strategy row): a node whose key / row is still missing
 *     after --max-deals is reported as result 'budget' (the budget was too small for that deep node), not as a translation failure;
 *   - an expected refusal (scenario.expect) is that refusal.
 * --measure: train the first-integration spot (examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl, the BB decision)
 * at the given budgets and print deals/s, rows, states, table MiB, peak RSS, state bytes (the numbers of the translator header).
 *
 * The solver is started ONLY through analysis/mwcli-bridge.cjs (EIGHTMAX_M64_MWCLI, located by analysis/solver-identity.cjs).
 * Every state is written to a temporary work folder that is removed at the end. Threads <= 2, memory <= 2048 MiB.
 *
 * Usage:
 *   node tools/translate-sweep-0370m64.cjs [--only a,b] [--quick] [--all-dps] [--deals 5000] [--max-deals 20000] [--require-row]
 *                                          [--threads 2] [--mem 1024] [--out summary.json]
 *   (a node whose hero hand has no strategy row yet is trained again with more deals, up to --max-deals; without --require-row a
 *    row that is still missing is reported, not failed)
 *   ... --write-verified FILE: also write the engine's node answers (node, history, actions) of every passing scenario (a test fixture)
 *   node tools/translate-sweep-0370m64.cjs --records FILE.jsonl [--max-dps 40] [--stride 7] [--payoff chip|icm] [--deals 3000]
 *   node tools/translate-sweep-0370m64.cjs --measure [--measure-deals 100000,1000000] [--menus default|light] [--threads 2] [--mem 2048]
 * Exit 0: every check passed; 1: a check failed; 2: usage / no solver.
 */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const MB = require('../analysis/mwcli-bridge.cjs'), SI = require('../analysis/solver-identity.cjs');
const TR = require('../src/solver-translate-535.js'), HR = require('../src/hand-replay.js'), RH = require('../src/recorded-hand.js');
const REC = require('./record-hands-0370m64.cjs');

const SCENARIOS = path.join(ROOT, 'tests/fixtures/m64/translate/scenarios.json');
const FIRST = path.join(ROOT, 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl');

function args(argv) {
  const o = { deals: 5000, maxDeals: 20000, requireRow: false, threads: 2, mem: 1024, measureDeals: [100000, 1000000], maxDps: 40, stride: 7, payoff: 'chip' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw new Error(a + ' needs a value'); return argv[++i]; };
    if (a === '--only') o.only = v().split(',');
    else if (a === '--quick') o.quick = true;
    else if (a === '--all-dps') o.allDps = true;
    else if (a === '--deals') o.deals = Number(v());
    else if (a === '--max-deals') o.maxDeals = Number(v());
    else if (a === '--require-row') o.requireRow = true;
    else if (a === '--threads') o.threads = Number(v());
    else if (a === '--mem') o.mem = Number(v());
    else if (a === '--out') o.out = v();
    else if (a === '--records') o.records = v();
    else if (a === '--max-dps') o.maxDps = Number(v());
    else if (a === '--stride') o.stride = Number(v());
    else if (a === '--payoff') o.payoff = v();
    else if (a === '--scenarios') o.scenarios = v();
    else if (a === '--measure') o.measure = true;
    else if (a === '--measure-deals') o.measureDeals = v().split(',').map(Number);
    else if (a === '--menus') o.menus = v();
    else if (a === '--write-verified') o.writeVerified = v();
    else throw new Error('unknown argument ' + a);
  }
  if (!(o.threads >= 1 && o.threads <= 2)) throw new Error('--threads is 1 or 2 (shared machine)');
  if (!(o.mem >= 64 && o.mem <= 2048)) throw new Error('--mem is 64..2048 MiB');
  if (!(Number.isInteger(o.deals) && o.deals >= 1000)) throw new Error('--deals is a whole number >= 1000');
  if (!(Number.isInteger(o.maxDeals) && o.maxDeals >= o.deals && o.maxDeals <= 200000)) throw new Error('--max-deals is a whole number from --deals to 200000');
  return o;
}

const BUDGET_CODES = ['hero-key-not-found', 'hero-row-not-visited'];

/** One decision point through the engine: train, node, checks. Returns a summary row (result pass | budget | fail | ...). */
async function check(bridge, dp, label, o, expect) {
  const row = { label, hand: dp.hand, actionIndex: dp.actionIndex, street: dp.street, hero: dp.hero && dp.hero.position };
  const tr = TR.translate(dp, { payoff: o.payoff || 'chip' });
  if (!tr.ok) {
    row.translate = tr.code; row.reason = tr.reason;
    row.pass = !!(expect && expect === tr.code) || (!expect && (o.allowCodes || []).includes(tr.code));
    row.result = expect ? (row.pass ? 'expected-refusal' : 'wrong-refusal') : (row.pass ? 'unsupported' : 'refused');
    return row;
  }
  if (expect) { row.result = 'expected-refusal-missing'; row.pass = false; return row; }
  Object.assign(row, { n: tr.spec.n, protocol: tr.spec.protocol, path: tr.node.path, changes: tr.changes.length });
  // the hero row: a small budget first, more deals (up to --max-deals) while the hero hand's row is not visited yet
  const budgets = [...new Set([o.deals, Math.min(o.maxDeals, o.deals * 4), o.maxDeals])].filter((d) => d >= o.deals).sort((a, b) => a - b);
  for (let bi = 0; bi < budgets.length; bi++) {
    const t = await bridge.train(tr.spec, { deals: budgets[bi], threads: o.threads, memMiB: o.mem, keep: true, timeoutMs: 600000 });
    if (!t.ok) { row.result = 'train-failed'; row.reason = t.code + ' ' + t.message; row.pass = false; return row; }
    try {
      Object.assign(row, { deals: t.totalDeals, trainSeconds: t.wallSeconds, rows: t.info.rows, states: t.info.states, tableMiB: t.info.tableMiB, peakRssMiB: t.peakRssMiB });
      const q = await bridge.node(tr.spec, t.statePath, tr.node, { memMiB: o.mem, timeoutMs: 120000 });
      if (!q.ok) { row.result = 'node-failed'; row.reason = q.code + ' ' + q.message; row.pass = false; return row; }
      const out = q.output, cn = TR.checkNode(tr, out, { requireKey: true }), mp = TR.mapNodeActions(dp, out);
      const item = out.hands && Array.isArray(out.hands.items) ? out.hands.items.find((h) => h.i === tr.heroRangeIndex) : null;
      row.heroItem = !!item; row.heroKeyFound = !!(item && item.key && item.key.found); row.heroRowVisited = !!(item && item.row);
      row.history = out.history.filter((h) => !h.chance).map((h) => [h.seat, h.slot, h.to]);
      row.actions = mp.actions.map((a) => a.id + (a.rounded ? '~' : ''));
      row.notInTree = mp.notInTree.map((a) => a.id);
      row.recordedInTree = tr.recordedAction ? tr.recordedAction.inTree : null;
      row.engine = { node: { kind: out.node.kind, street: out.node.street, actor: out.node.actor, facing: out.node.facing, price: out.node.price, pot: out.node.pot,
        behind: out.node.behind, committed: out.node.committed }, history: out.history.filter((h) => !h.chance).map((h) => ({ seat: h.seat, street: h.street, slot: h.slot, action: h.action, to: h.to })),
        actions: out.actions.map((a) => ({ slot: a.slot, name: a.name, to: a.to })) };
      row.problems = cn.problems.concat(mp.problems);
      const nonInt = mp.actions.filter((a) => !Number.isSafeInteger(a.toChips));
      if (nonInt.length) row.problems.push({ code: 'non-integer-chips', message: JSON.stringify(nonInt.map((a) => a.id)) });
      if (!row.heroRowVisited && bi + 1 < budgets.length) continue;
      if (!row.heroRowVisited && o.requireRow) row.problems.push({ code: 'hero-row-not-visited', message: 'the hero hand has no strategy row at ' + budgets[bi] + ' deals' });
      // budget, not translation: the hero hand's key / row not in the table yet after the largest budget
      const real = row.problems.filter((p) => !BUDGET_CODES.includes(p.code));
      row.result = !row.problems.length ? 'pass' : !real.length ? 'budget' : 'fail'; row.pass = row.result !== 'fail';
      return row;
    } finally { bridge.cleanup(t.jobDir); }
  }
  return row;
}

const brief = (r) => JSON.stringify(Object.assign({}, r, { engine: undefined }));

async function measure(bridge, o) {
  const rec = RH.parseJsonl(fs.readFileSync(FIRST, 'utf8')).records[0];
  const dps = HR.decisionPoints(rec), dp = dps.find((d) => d.hero.position === 'BB' && d.street === 'preflop');
  const menus = o.menus ? TR.MENU_PRESETS[o.menus] : undefined;
  if (o.menus && !menus) throw new Error('unknown menu preset ' + o.menus);
  const tr = TR.translate(dp, menus ? { menus } : {});
  if (!tr.ok) throw new Error('first-integration translation failed: ' + tr.code + ' ' + tr.reason);
  const rows = [];
  for (const deals of o.measureDeals) {
    const t = await bridge.train(tr.spec, { deals, threads: o.threads, memMiB: o.mem, keep: true, timeoutMs: 1800000 });
    const r = { deals, threads: o.threads, memMiB: o.mem, ok: t.ok };
    if (!t.ok) {
      r.code = t.code; r.message = t.message;
      if (t.info) Object.assign(r, { dealsDone: t.info.iterations, wallSeconds: t.info.wallSeconds, rows: t.info.rows, states: t.info.states, tableMiB: t.info.tableMiB, peakRssMiB: t.info.processPeakRssMiB });
      rows.push(r); console.log(JSON.stringify(r)); continue;
    }
    try {
      Object.assign(r, { wallSeconds: t.wallSeconds, dealsPerSecond: Math.round(deals / t.wallSeconds), rows: t.info.rows, states: t.info.states, tableMiB: t.info.tableMiB,
        peakRssMiB: t.peakRssMiB, stateBytes: t.stateBytes, stateSha256: t.stateSha256 });
      const q = await bridge.node(tr.spec, t.statePath, tr.node, { memMiB: o.mem, timeoutMs: 300000 });
      r.nodeOk = q.ok; r.nodeSeconds = q.ok ? q.ms / 1000 : null;
      if (q.ok) {
        const cn = TR.checkNode(tr, q.output), item = q.output.hands.items.find((h) => h.i === tr.heroRangeIndex);
        r.checkNode = cn.ok ? 'ok' : cn.problems.map((p) => p.code).join(',');
        r.heroRowVisited = !!(item && item.row); r.heroKeyFound = !!(item && item.key && item.key.found);
        r.heroAverage = item ? item.average : null;
        r.actions = q.output.actions.map((a) => a.name + ' ' + a.to);
        r.aggregate = q.output.aggregate ? q.output.aggregate.average : null;
      }
    } finally { bridge.cleanup(t.jobDir); }
    rows.push(r); console.log(JSON.stringify(r));
  }
  return { spot: path.relative(ROOT, FIRST), menuPreset: o.menus || 'default', decision: { actionIndex: dp.actionIndex, hero: dp.hero.position, cards: dp.hero.cards }, n: tr.spec.n, path: tr.node.path,
    expectedActions: tr.expected.actions.map((a) => a.kind + ' ' + a.to), menus: tr.menus, rows };
}

async function main(argv) {
  let o; try { o = args(argv); } catch (e) { console.error(e.message); return 2; }
  const loc = SI.locate({ env: process.env });
  if (!loc.ok) { console.error('No solver: ' + loc.message); return 2; }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'm64-translate-sweep-'));
  const bridge = MB.create({ program: loc.program, workBase: work });
  const t0 = Date.now();
  try {
    const b = await bridge.buildId({});
    if (!b.ok || b.build !== TR.BUILD) { console.error('Solver build ' + (b.build || b.code) + ' is not ' + TR.BUILD); return 2; }
    if (o.measure) {
      const m = await measure(bridge, o);
      const s = { tool: 'translate-sweep-0370m64', mode: 'measure', build: b.build, program: loc.kind, seconds: (Date.now() - t0) / 1000, measure: m };
      if (o.out) fs.writeFileSync(o.out, JSON.stringify(s, null, 1) + '\n');
      console.log(JSON.stringify({ measured: m.rows.length, ok: m.rows.every((r) => r.ok) }));
      return m.rows.every((r) => r.ok && r.checkNode === 'ok') ? 0 : 1;
    }
    const rows = [];
    if (o.records) {
      o.allowCodes = ['unsupported-size'];   // the Workbench allows raises no opponent can answer; the engine does not
      const recs = RH.parseJsonl(fs.readFileSync(o.records, 'utf8')).records;
      let all = []; for (const rec of recs) for (const dp of HR.decisionPoints(rec)) all.push(dp);
      const pick = []; for (let i = 0; i < all.length && pick.length < o.maxDps; i += Math.max(1, o.stride)) pick.push(all[i]);
      for (const dp of pick) { const r = await check(bridge, dp, path.basename(o.records) + '#' + dp.hand + ':' + dp.actionIndex, o, null); rows.push(r); console.log(brief(r)); }
    } else {
      const sc = JSON.parse(fs.readFileSync(o.scenarios || SCENARIOS, 'utf8')).scenarios
        .filter((s) => (!o.only || o.only.includes(s.name)) && (!o.quick || s.quick));
      for (const s of sc) {
        let rec; try { rec = REC.runScenario(Object.assign({ label: s.name }, s.script)).record; } catch (e) { const r = { label: s.name, result: 'scenario-refused', reason: e.message, pass: false }; rows.push(r); console.log(JSON.stringify(r)); continue; }
        const k = rec.source.scenario.heroActionIndex;
        const dps = o.allDps ? HR.decisionPoints(rec).filter((d) => d.actionIndex <= k) : [HR.decisionPoint(rec, k)];
        for (const dp of dps) {
          const isHero = dp.actionIndex === k;
          const r = await check(bridge, dp, s.name + (o.allDps ? ':' + dp.actionIndex : ''), Object.assign({}, o, { payoff: s.payoff || 'chip', allowCodes: isHero ? [] : ['unsupported-size'].concat(s.expect ? [s.expect] : []) }), isHero ? s.expect || null : null);
          rows.push(r); console.log(brief(r));
        }
      }
    }
    const count = (f) => rows.filter(f).length;
    const s = { tool: 'translate-sweep-0370m64', build: b.build, program: loc.kind, deals: o.deals, threads: o.threads, memMiB: o.mem, seconds: (Date.now() - t0) / 1000,
      checked: rows.length, passed: count((r) => r.pass), engineChecked: count((r) => ['pass', 'budget', 'fail'].includes(r.result)), enginePassed: count((r) => r.result === 'pass'),
      budgetLimited: rows.filter((r) => r.result === 'budget').map((r) => r.label + ' ' + r.street + ' ' + r.problems.map((p) => p.code).join(',') + ' at ' + r.deals + ' deals'),
      expectedRefusals: count((r) => r.result === 'expected-refusal'), unsupported: count((r) => r.result === 'unsupported'), failed: rows.filter((r) => !r.pass).map((r) => r.label + ' ' + r.result + ' ' + (r.reason || JSON.stringify(r.problems || []))),
      heroRowVisited: count((r) => r.heroRowVisited), recordedNotInTree: rows.filter((r) => r.recordedInTree === false).map((r) => r.label),
      maxTrainSeconds: Math.max(0, ...rows.map((r) => r.trainSeconds || 0)), maxTableMiB: Math.max(0, ...rows.map((r) => r.tableMiB || 0)), rows };
    if (o.out) fs.writeFileSync(o.out, JSON.stringify(s, null, 1) + '\n');
    if (o.writeVerified) {
      // the engine's own answers for the scenario nodes (a test fixture: the offline emulator must reproduce them without the solver)
      const v = { comment: 'mwcli --node answers (build ' + b.build + ') for the hero decision of every scenario; written by tools/translate-sweep-0370m64.cjs --write-verified', build: b.build, scenarios: {} };
      for (const r of rows) if (r.engine && r.pass) v.scenarios[r.label] = { n: r.n, protocol: r.protocol, path: r.path, node: r.engine.node, history: r.engine.history, actions: r.engine.actions };
      fs.writeFileSync(o.writeVerified, JSON.stringify(v, null, 1) + '\n');
    }
    for (const r of rows) delete r.engine;
    const short = Object.assign({}, s); delete short.rows; console.log(JSON.stringify(short));
    return s.failed.length ? 1 : 0;
  } finally {
    bridge.cleanupAll();
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e && e.stack || e); process.exitCode = 2; });
module.exports = { main, check, measure };
