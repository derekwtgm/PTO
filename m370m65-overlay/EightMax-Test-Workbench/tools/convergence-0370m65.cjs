'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package Q, design section 4): CONVERGENCE measurements for a list of cells.
 *
 * For every cell: K independent training seeds x a ladder of budgets (MCCFR, mwcli) or a ladder of iteration counts (heads-up DCFR,
 * --hu-solve; deterministic, one run per count) -> per budget the action frequencies at the listed nodes (seed mean, sd, min, max,
 * spread), budget stability B vs 2B, EVs with 95 % intervals, the continuation fallback share (--ev), the range fallback share
 * (--ranges, or --node reach), the exact exploitability of two-seat chip cells (--gain exact / exact-hu: bb and % of the pot; DCFR:
 * the solver's exact best response within its bet-size tree) and the sampled one-decision deviation gain of multiway cells (a lower
 * bound), and the result class of analysis/quality.cjs. Reference cells (tools/reference-games-0370m65.cjs) add the distance to the
 * known answer (per target and max/mean, with the spread over seeds) and an independent exact best response of the engine's strategy.
 * Output: one JSON file for the mathematical report. Every number in it was measured by this run; nothing is estimated. No GTO percentage.
 *
 * Engines run ONLY through analysis/mwcli-bridge.cjs (one job at a time, fixed deal counts, never time-limited training). Thread and
 * memory arguments are the caller's (defaults 1 thread, 256 MiB). Work files live in the bridge's private work dir and are removed after
 * every run (states are not kept).
 *
 *   node tools/convergence-0370m65.cjs --cells CELLS.json --mwcli <abs path> [--hu <abs path>] [--threads 1] [--mem-mib 256] --out OUT.json
 *   CELLS.json: {"format":"eightmax-convergence-cells","version":1,"cells":[cell...]}
 *   MCCFR cell: {id, engine:'mccfr', spec | specFile, pot (bb, the starting pot), budgets:[deals], seeds:[int], nodes:[{path, board?, seat}],
 *                hero?: {node: index into nodes, i: range index}, ranges?: [{path, board?, seats:[...]}], ev?: request, gains?: [request], reference?: game id}
 *   DCFR cell:  {id, engine:'dcfr', cfg | cfgFile, pot, iterations:[n], nodes:[{path}], reference?: game id}
 * Library: runCells(cells, opts), runReference(opts), applySeed(spec, seed), mixSeed(seed). */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const MB = require('../analysis/mwcli-bridge.cjs'), Q = require('../analysis/quality.cjs');

const TOOL = 'tools/convergence-0370m65.cjs';
const FORMAT = 'eightmax-convergence';
const DEFAULTS = Object.freeze({ threads: 1, memMiB: 256, trainTimeoutMs: 1800000, queryTimeoutMs: 600000, huTargetPct: 0.001 });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const clone = (x) => JSON.parse(JSON.stringify(x));

/** A deterministic odd 32-bit mix of a seed (actionSeed / actionRng of seed s). */
function mixSeed(s) { let x = (Math.imul(s >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0; x = (x | 1) >>> 0; return x; }
/** Seed s of a protocol-4 spec: state.rng = s, actionSeed = state.actionRng = mixSeed(s) (both streams change; the rest is unchanged). */
function applySeed(spec, seed) {
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff) throw new Error('seed must be 1..2^32-1');
  const s = clone(spec), m = mixSeed(seed);
  s.state = Object.assign({}, s.state || {}, { rng: seed, actionRng: m, iterations: 0, trainingDeals: 0, stateVisits: 0 }); s.actionSeed = m;
  return s;
}

async function engineInfo(br, program) {
  const bid = await br.buildId(), h = await MB.sha256File(program), caps = await br.capabilities({ timeoutMs: 10000 });
  return { program, programSha256: h.ok ? h.sha256 : null, build: bid.ok ? bid.build : null, buildIdOk: bid.ok, capabilities: caps.ok ? caps.info : null,
    apiVersion: caps.ok ? caps.info.apiVersion : null, version: caps.ok ? caps.info.version : null, rangesVerb: !!(caps.ok && caps.info.features && caps.info.features.rangesVerb) };
}
function makeBridge(program, o) {
  if (typeof program !== 'string' || !path.isAbsolute(program)) throw new Error('engine program must be an absolute path');
  return MB.create({ program, workBase: o.workBase });
}

// ------------------------------------------------------------------------------------------------------------------ MCCFR
async function mccfrRun(br, cell, spec, budget, seed, o, info) {
  const t = await br.train(spec, { deals: budget, threads: o.threads, memMiB: o.memMiB, keep: true, timeoutMs: o.trainTimeoutMs });
  const run = { budget, seed, ok: t.ok, code: t.code || null, message: t.ok ? null : t.message, specSha256: t.specSha256 || null, stateSha256: t.stateSha256 || null,
    trainingDeals: t.totalDeals || null, wallSeconds: t.wallSeconds === undefined ? null : t.wallSeconds, peakRssMiB: t.peakRssMiB === undefined ? null : t.peakRssMiB,
    rows: t.info ? t.info.rows : null, nodes: [], ranges: [], ev: null, gains: [] };
  if (!t.ok) return run;
  const sp = t.statePath, qo = { memMiB: o.memMiB, threads: o.threads, timeoutMs: o.queryTimeoutMs };
  try {
    for (const n of cell.nodes) {
      const r = await br.node(spec, sp, { path: n.path, board: n.board || [], rangeSeat: n.seat, offset: 0, limit: 1326 }, qo);
      if (!r.ok) { run.nodes.push({ path: n.path, seat: n.seat, ok: false, code: r.code, message: r.message }); continue; }
      const out = r.output;
      run.nodes.push({ path: n.path, seat: n.seat, ok: true, outputSha256Lf: r.outputSha256Lf, node: { visited: out.node.visited, actor: out.node.actor, pot: out.node.pot, price: out.node.price },
        actions: out.actions.map((a) => ({ slot: a.slot, name: a.name, to: a.to, childVisited: a.childVisited })), aggregate: out.aggregate ? out.aggregate.average : null,
        hands: out.hands.items.map((it) => ({ i: it.i, cards: it.cards, weight: it.weight, reach: it.reach, reachUsesUniform: it.reachUsesUniform, found: it.key ? it.key.found : null, row: it.row, average: it.average })),
        checks: { visits: Q.checkVisits(out), rowTrained: cell.hero && cell.nodes[cell.hero.node] === n ? Q.checkRowTrained(out, cell.hero.i) : undefined }, _out: out });
    }
    for (const rq of cell.ranges || []) {
      if (info.rangesVerb) {
        const r = await br.ranges(spec, sp, { path: rq.path, board: rq.board || [], seats: rq.seats }, { memMiB: o.memMiB, timeoutMs: o.queryTimeoutMs });
        run.ranges.push(r.ok ? { path: rq.path, method: '--ranges', ok: true, seats: r.output.seats.map((s) => ({ seat: s.seat, mass: s.mass, uniformMass: s.uniformMass, share: Q.rangeFallbackShare(s).share, reach: s.reach })) }
          : { path: rq.path, method: '--ranges', ok: false, code: r.code, message: r.message });
      } else {
        const seats = [];
        for (const s of rq.seats) { const r = await br.node(spec, sp, { path: rq.path, board: rq.board || [], rangeSeat: s, offset: 0, limit: 1326 }, qo); if (r.ok) { const f = Q.rangeFallbackShare(r.output); seats.push({ seat: s, mass: f.mass, uniformMass: f.uniformMass, share: f.share, reach: r.output.hands.items.map((it) => it.reach) }); } else seats.push({ seat: s, ok: false, code: r.code }); }
        run.ranges.push({ path: rq.path, method: '--node reach (engine without --ranges)', ok: seats.every((s) => s.ok !== false), seats });
      }
    }
    if (cell.ev) {
      const r = await br.ev(spec, sp, Object.assign({ threads: o.threads }, cell.ev), qo);
      run.ev = r.ok ? { ok: true, status: r.status, method: r.output.method, range: r.output.range ? { ev: r.output.range.ev, evBits: r.output.range.evBits, ci95: r.output.range.ci95 } : null,
        hands: r.output.hands.map((h) => ({ i: h.i, ev: h.ev, evBits: h.evBits, ci95: h.ci95, strategy: h.strategy })), continuationFallback: Q.checkContinuationFallback(r.output), ci: Q.checkEvCi95({ ev: r.output }, cell.pot) }
        : { ok: false, code: r.code, message: r.message };
    }
    for (const g of cell.gains || []) {
      const r = await br.gain(spec, sp, Object.assign({ threads: o.threads }, g), qo);
      if (!r.ok) { run.gains.push({ method: g.method, ok: false, code: r.code, message: r.message }); continue; }
      const out = r.output, e = Q.exploitabilityFromGain(out, cell.pot), d = Q.deviationGains(out, cell.pot);
      run.gains.push({ method: g.method, ok: true, gainBits: r.gainBits, nashConv: r.nashConv, seats: out.seats.map((s) => ({ seat: s.seat, policyValue: s.policyValue, bestResponseValue: s.bestResponseValue, gain: s.gain })),
        exploitability: e, deviation: d });
    }
  } finally { if (t.jobDir) br.cleanup(t.jobDir); }
  return run;
}
const stripPrivate = (run) => { for (const n of run.nodes || []) delete n._out; return run; };

function meanVec(vs) { if (!vs.length) return null; return vs[0].map((x, a) => vs.reduce((s, v) => s + v[a], 0) / vs.length); }
function summariseMccfr(cell, runs) {
  const budgets = cell.budgets.slice(), out = [];
  for (const b of budgets) {
    const rs = runs.filter((r) => r.budget === b && r.ok), row = { budget: b, seedsRun: rs.length, seedsFailed: runs.filter((r) => r.budget === b && !r.ok).length, nodes: [], checks: [] };
    cell.nodes.forEach((n, ni) => {
      const agg = rs.map((r) => r.nodes[ni] && r.nodes[ni].ok ? r.nodes[ni].aggregate : null).filter(Boolean);
      const per = rs.length && rs[0].nodes[ni] && rs[0].nodes[ni].ok ? rs[0].nodes[ni].hands.map((h, hi) => Q.frequencySpread(rs.map((r) => r.nodes[ni].ok ? r.nodes[ni].hands[hi].average : null).filter(Boolean))) : [];
      row.nodes.push({ path: n.path, seat: n.seat, aggregate: Q.frequencySpread(agg), aggregateMean: meanVec(agg), perHandMaxSpread: per.length ? Math.max(...per.map((s) => s.maxSpread)) : null });
    });
    // checks (over seeds): a check passes only when it passes for EVERY seed that was attempted at this budget. A seed whose training
    // failed, or whose query did not give the check, counts as FAIL (it is not silently left out).
    const attempted = runs.filter((r) => r.budget === b).length;
    const allPass = (getter, id) => {
      const got = rs.map(getter), cs = got.filter(Boolean), missing = (attempted - rs.length) + (got.length - cs.length);
      if (!attempted) return { id, status: Q.STATUS.NOT_RUN, detail: 'no run at this budget' };
      if (missing) return { id, status: Q.STATUS.FAIL, measured: null, detail: 'not measured in ' + missing + ' of ' + attempted + ' seeds (training or query failed)' };
      const f = cs.find((c) => c.status === Q.STATUS.FAIL); return f ? Object.assign({}, f, { detail: 'FAIL in ' + cs.filter((c) => c.status === Q.STATUS.FAIL).length + ' of ' + cs.length + ' seeds' }) : cs.find((c) => c.status === Q.STATUS.NOT_RUN) || cs[0]; };
    if (cell.hero) row.checks.push(allPass((r) => r.nodes[cell.hero.node] && r.nodes[cell.hero.node].checks && r.nodes[cell.hero.node].checks.rowTrained, Q.CHECKS.ROW_TRAINED));
    else row.checks.push({ id: Q.CHECKS.ROW_TRAINED, status: Q.STATUS.NOT_RUN, detail: 'no hero hand in this cell' });
    const vn = cell.hero ? cell.hero.node : 0;   // visits of the hero node (node 0 when the cell names no hero)
    row.checks.push(Object.assign(allPass((r) => r.nodes[vn] && r.nodes[vn].checks && r.nodes[vn].checks.visits, Q.CHECKS.VISITS), { at: { node: vn } }));
    // seed and budget stability cover the range aggregate of every node AND hand rows (a result is read per hand: an aggregate can be
    // stable while a hand's frequency is not). cell.stabilityRows: 'reached' (default) = every hand row that reaches the node with own
    // probability (reach / weight) >= STABILITY_ROW_REACH_MIN in some seed, plus the hero row; 'all' = every hand row; 'hero' = the hero
    // row only (opt-in, weaker: it can pass while other played hands are far from the answer). Strategically equivalent hands make
    // per-hand frequencies non-unique, so these checks also fail at some converged equilibria (conservative; see docs).
    const sel = rowSelector(cell);
    row.stabilityRows = sel.mode;
    const seedChecks = cell.nodes.flatMap((n, ni) => rowsOf(rs, ni, sel([rs], ni)).map((x) => label(Q.checkSeedStability(x.vectors), n, x.row)));
    row.checks.push(worst(seedChecks, Q.CHECKS.SEED_STABILITY));
    const b2 = budgets.find((x) => x === 2 * b);
    if (b2 === undefined) row.checks.push({ id: Q.CHECKS.BUDGET_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'no 2B budget in the ladder' });
    else {
      const r2 = runs.filter((r) => r.budget === b2 && r.ok);
      row.checks.push(worst(cell.nodes.flatMap((n, ni) => { const u = sel([rs, r2], ni), a = rowsOf(rs, ni, u), c = rowsOf(r2, ni, u);
        if (!a.length || !c.length) return [label({ id: Q.CHECKS.BUDGET_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'missing runs' }, n, null)];
        return a.map((x) => { const y = c.find((z) => z.key === x.key), m1 = meanVec(x.vectors), m2 = y ? meanVec(y.vectors) : null;
          return label(m1 && m2 ? Q.checkBudgetStability(m1, m2, { budget: b, budget2: b2 }) : { id: Q.CHECKS.BUDGET_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'missing runs' }, n, x.row); }); }), Q.CHECKS.BUDGET_STABILITY));
    }
    if (cell.ev) {
      // design 0.3 item 6: sampled EVs must end status "completed". A partial or failed EV is never used in the EV summary or the CI;
      // a seed without a completed EV makes ev-ci95 FAIL.
      const evOk = rs.filter((r) => r.ev && r.ev.ok), evs = evOk.filter((r) => r.ev.status === 'completed'), notCompleted = attempted - evs.length;
      const rangeEvs = evs.map((r) => r.ev.range && r.ev.range.ev).filter(Boolean);
      row.ev = { seeds: evs.length, seedsNotCompleted: notCompleted, statuses: evOk.map((r) => r.ev.status), method: evs.length ? evs[0].ev.method : null,
        rangeEv: rangeEvs.length ? rangeEvs[0].map((x, a) => Q.summary(rangeEvs.map((e) => e[a]))) : null, unit: 'bb (net chips of the acting seat from the root)' };
      if (notCompleted > 0) row.checks.push({ id: Q.CHECKS.EV_CI95, status: Q.STATUS.FAIL, measured: null, detail: notCompleted + ' of ' + attempted + ' seeds have no completed EV (statuses: ' + (evOk.map((r) => r.ev.status).join(', ') || 'none') + '); partial EVs are not used' });
      else if (rangeEvs.length >= 2) row.checks.push(worst([Q.checkEvCi95({ seedEvs: rangeEvs }, cell.pot), allPass((r) => r.ev.ci, Q.CHECKS.EV_CI95)], Q.CHECKS.EV_CI95));
      else row.checks.push({ id: Q.CHECKS.EV_CI95, status: Q.STATUS.NOT_RUN, detail: 'fewer than 2 seeds with an EV' });
      row.checks.push(allPass((r) => r.ev && r.ev.ok && r.ev.status === 'completed' ? r.ev.continuationFallback : null, Q.CHECKS.CONTINUATION_FALLBACK));
      row.continuationFallbackShare = Q.summary(evs.map((r) => r.ev.continuationFallback && r.ev.continuationFallback.measured));
    }
    if ((cell.ranges || []).length) {
      const shares = rs.map((r) => Math.max(...r.ranges.flatMap((x) => (x.seats || []).map((s) => (fin(s.share) ? s.share : 0))))).filter(fin);
      row.rangeFallbackShare = Q.summary(shares);
      row.checks.push(shares.length ? { id: Q.CHECKS.RANGE_FALLBACK, status: Math.max(...shares) <= Q.THRESHOLDS.RANGE_FALLBACK_MAX ? Q.STATUS.PASS : Q.STATUS.FAIL, measured: Math.max(...shares), threshold: Q.THRESHOLDS.RANGE_FALLBACK_MAX, unit: 'share of range mass', method: 'largest over seats and seeds' } : { id: Q.CHECKS.RANGE_FALLBACK, status: Q.STATUS.NOT_RUN });
    }
    const ex = rs.map((r) => (r.gains.find((g) => g.ok && g.exploitability) || {}).exploitability).filter(Boolean);
    if (ex.length) {
      row.exploitability = { unit: 'bb and % of the starting pot (' + cell.pot + ' bb)', method: ex[0].method, bb: Q.summary(ex.map((e) => e.bb)), pctPot: Q.summary(ex.map((e) => e.pctPot)) };
      const w = ex.reduce((m, e) => (e.pctPot > m.pctPot ? e : m), ex[0]); row.checks.push(Q.checkHuExploitability(w));
    }
    // every sampled deviation of every --gain request of the cell (one per requested seat and path), in the cell's order
    const dv = rs.map((r) => r.gains.filter((g) => g.ok && g.deviation && g.deviation.length).flatMap((g) => g.deviation)).filter((d) => d.length);
    if (dv.length) {
      const n = Math.min(...dv.map((d) => d.length)), same = dv.filter((d) => d.length === n);
      row.deviationGain = { bound: 'lower bound', method: dv[0][0].method, unit: 'bb and % of the starting pot (' + cell.pot + ' bb)', seeds: same.length,
        seats: same[0].map((g, k) => ({ seat: g.seat, path: g.node ? g.node.path : null, mean: Q.summary(same.map((d) => d[k].mean)), pctPot: Q.summary(same.map((d) => d[k].pctPot.mean)), ci95Low: Q.summary(same.map((d) => d[k].ci95[0])) })) };
      row.checks.push(worst(dv.map((d) => Q.checkMultiwayDeviationGain(d)), Q.CHECKS.MULTIWAY_DEVIATION_GAIN));
    }
    if (rs.some((r) => r.reference)) {
      const refs = rs.map((r) => r.reference).filter((x) => x && x.ok);
      row.reference = { game: cell.reference, unit: 'frequency distance (0..1); value error and exploitability in bb', seeds: refs.length,
        maxDistance: Q.summary(refs.map((x) => x.maxDistance)), meanDistance: Q.summary(refs.map((x) => x.meanDistance)), aggregateMaxDistance: Q.summary(refs.map((x) => x.aggregateMaxDistance)),
        valueError: Q.summary(refs.map((x) => x.valueError)), exploitabilityBr: { unit: 'bb', method: 'exact best response (tools/reference-games-0370m65.cjs, independent of the engine)', bb: Q.summary(refs.map((x) => x.exploitabilityBb)), pctPot: Q.summary(refs.map((x) => x.exploitabilityPctPot)) },
        engineVsIndependentMaxDiffBb: refs.length ? Math.max(...refs.map((x) => (fin(x.engineVsIndependentDiffBb) ? Math.abs(x.engineVsIndependentDiffBb) : 0))) : null };
    }
    row.quality = Q.classify({ source: 'native', checks: row.checks });
    out.push(row);
  }
  return out;
}
const STABILITY_ROWS = Object.freeze(['reached', 'hero', 'all']);
/** A hand row reaches the node when reach / weight >= STABILITY_ROW_REACH_MIN; a row without reach or weight is kept (conservative);
 *  a row of weight 0 (blocked) is not. */
const rowReached = (h) => (!(fin(h.weight) && fin(h.reach)) ? true : h.weight > 0 && h.reach / h.weight >= Q.THRESHOLDS.STABILITY_ROW_REACH_MIN);
/** which hand rows of node ni enter the stability checks: sel(runSets, ni) -> Set of hand positions (the union over every run given). */
function rowSelector(cell) {
  const mode = cell.stabilityRows === undefined ? 'reached' : cell.stabilityRows;
  if (!STABILITY_ROWS.includes(mode)) throw new Error('stabilityRows must be reached, hero or all');
  const isHero = (ni, h) => !!(cell.hero && cell.hero.node === ni && h.i === cell.hero.i);
  const sel = (runSets, ni) => {
    const out = new Set();
    for (const set of runSets) for (const r of set) { const n = r.nodes[ni]; if (!n || !n.ok) continue;
      (n.hands || []).forEach((h, hi) => { if (mode === 'all' || isHero(ni, h) || (mode === 'reached' && rowReached(h))) out.add(hi); }); }
    return out;
  };
  sel.mode = mode;
  return sel;
}
/** frequency rows of node ni over runs: [{key, row: 'aggregate' | 'hand <cards or index>', vectors: [one vector per run]}] */
function rowsOf(runs, ni, take) {
  const ok = runs.filter((r) => r.nodes[ni] && r.nodes[ni].ok); if (!ok.length) return [];
  const out = [{ key: 'aggregate', row: 'aggregate', vectors: ok.map((r) => r.nodes[ni].aggregate).filter(Array.isArray) }], ref = ok[0].nodes[ni].hands || [];
  for (const hi of Array.from(take || []).sort((x, y) => x - y)) { const h = ref[hi] || {};
    out.push({ key: 'h' + hi, row: 'hand ' + (h.cards || (h.i !== undefined ? h.i : hi)), vectors: ok.map((r) => r.nodes[ni].hands && r.nodes[ni].hands[hi] && r.nodes[ni].hands[hi].average).filter(Array.isArray) }); }
  return out.filter((x) => x.vectors.length);
}
const label = (c, n, row) => Object.assign({}, c, { at: { path: n.path, seat: n.seat, row } });
/** The worst of several checks of one id: the FAIL with the largest measured value, else any NOT RUN (a check that did not run
 *  everywhere is not a PASS), else the PASS with the largest measured value. */
function worst(checks, id) {
  const cs = checks.filter(Boolean); if (!cs.length) return { id, status: Q.STATUS.NOT_RUN };
  const largest = (xs) => xs.reduce((m, c) => (fin(c.measured) && !(fin(m.measured) && m.measured >= c.measured) ? c : m), xs[0]);
  const fails = cs.filter((c) => c.status === Q.STATUS.FAIL);
  if (fails.length) return Object.assign({}, largest(fails), { failedRows: fails.length });
  return cs.find((c) => c.status !== Q.STATUS.PASS) || largest(cs);
}

// ------------------------------------------------------------------------------------------------------------------ DCFR
async function dcfrRun(br, cell, iters, o) {
  const s = await br.huSolve(cell.cfg, { maxIter: iters, targetPct: o.huTargetPct, threads: o.threads, checkEvery: iters, keep: true, timeoutMs: o.trainTimeoutMs });
  const run = { iterations: iters, ok: s.ok, code: s.code || null, message: s.ok ? null : s.message, cfgSha256: s.cfgSha256 || null, solutionSha256: s.solutionSha256 || null,
    iterationsRun: s.iterations === undefined ? null : s.iterations, targetReached: s.targetReached === undefined ? null : s.targetReached, seconds: s.ok ? s.output.seconds : null,
    threadsRequested: o.threads, threads: s.ok && fin(s.output.threads) ? s.output.threads : null, nodes: [] };
  if (!s.ok) return run;
  try {
    const c = await br.huCheck64(s.solutionPath, { timeoutMs: o.queryTimeoutMs });
    run.exploitability = Q.exploitabilityFromDcfr(s.output, c.ok ? c.output : null, cell.pot);
    run.check64 = c.ok ? c.output : { ok: false, code: c.code };
    for (const n of cell.nodes) { const r = await br.huNode(s.solutionPath, { path: n.path }, { timeoutMs: o.queryTimeoutMs }); run.nodes.push(r.ok ? { path: n.path, seat: n.seat, ok: true, actions: r.output.actions, strategy: r.output.strategy, _out: r.output } : { path: n.path, ok: false, code: r.code, message: r.message }); }
  } finally { if (s.jobDir) br.cleanup(s.jobDir); }
  return run;
}
/** opts.threads: the thread count the runs were requested with (used when a run does not record the threads the solver reported). */
function summariseDcfr(cell, runs, opts) {
  const reqThreads = opts && opts.threads !== undefined ? opts.threads : null;
  return cell.iterations.map((it) => {
    const r = runs.find((x) => x.iterations === it), th = r && fin(r.threads) ? r.threads : r && fin(r.threadsRequested) ? r.threadsRequested : reqThreads;
    const row = { iterations: it, ok: !!(r && r.ok), threads: th, seeds: 'not applicable: DCFR is deterministic for a fixed core and thread count (one run per iteration count, threads ' + (th === null ? 'not recorded' : th) + ')', checks: [] };
    if (!r || !r.ok) return Object.assign(row, { code: r ? r.code : 'not-run' });
    row.iterationsRun = r.iterationsRun; row.exploitability = r.exploitability; row.checks.push(Q.checkHuExploitability(r.exploitability));
    const r2 = runs.find((x) => x.iterations === 2 * it && x.ok);
    if (r2) row.checks.push(worst(r.nodes.map((n, ni) => (n.ok && r2.nodes[ni] && r2.nodes[ni].ok ? Q.checkBudgetStability(n.strategy, r2.nodes[ni].strategy, { budget: it, budget2: 2 * it }) : null)), Q.CHECKS.BUDGET_STABILITY));
    else row.checks.push({ id: Q.CHECKS.BUDGET_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'no 2I run' });
    row.checks.push({ id: Q.CHECKS.SEED_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'deterministic solver: no seeds' });
    row.checks.push({ id: Q.CHECKS.ROW_TRAINED, status: r.nodes.every((n) => n.ok && Array.isArray(n.strategy) && n.strategy.length) ? Q.STATUS.PASS : Q.STATUS.FAIL, method: 'DCFR stores every combo strategy' });
    row.checks.push({ id: Q.CHECKS.VISITS, status: r.nodes.every((n) => n.ok) ? Q.STATUS.PASS : Q.STATUS.FAIL, method: 'DCFR traverses the whole tree every iteration' });
    if (r.reference) row.reference = r.reference;
    row.quality = Q.classify({ source: 'native', checks: row.checks });
    return row;
  });
}

// ------------------------------------------------------------------------------------------------------------------ cells
function loadCell(c, baseDir) {
  const x = clone(c);
  if (x.specFile && !x.spec) x.spec = JSON.parse(fs.readFileSync(path.resolve(baseDir || '.', x.specFile), 'utf8'));
  if (x.cfgFile && !x.cfg) x.cfg = JSON.parse(fs.readFileSync(path.resolve(baseDir || '.', x.cfgFile), 'utf8'));
  const p = [];
  if (!x.id) p.push('id'); if (!(fin(x.pot) && x.pot > 0)) p.push('pot (bb)');
  if (x.engine === 'mccfr') { if (!isObj(x.spec)) p.push('spec'); if (!Array.isArray(x.budgets) || !x.budgets.length) p.push('budgets'); if (!Array.isArray(x.seeds) || !x.seeds.length) p.push('seeds'); }
  else if (x.engine === 'dcfr') { if (!isObj(x.cfg)) p.push('cfg'); if (!Array.isArray(x.iterations) || !x.iterations.length) p.push('iterations'); }
  else p.push('engine mccfr|dcfr');
  if (!Array.isArray(x.nodes) || !x.nodes.length) p.push('nodes');
  if (p.length) throw new Error('cell ' + (x.id || '?') + ': missing or bad ' + p.join(', '));
  return x;
}
/** Runs cells. opts: {mwcli, hu, threads, memMiB, workBase, onRun(cell, run), referenceHook(cell, run, engineKind)}. One engine job at a time. */
async function runCells(cellsIn, opts) {
  const o = Object.assign({}, DEFAULTS, opts || {}); o.threads = Number(o.threads) || DEFAULTS.threads; o.memMiB = Number(o.memMiB) || DEFAULTS.memMiB;
  const cells = cellsIn.map((c) => loadCell(c, o.baseDir)), engines = {}, results = [];
  const ownBase = !o.workBase; if (ownBase) o.workBase = path.join(os.tmpdir(), 'EightMax-Workbench-Convergence-' + process.pid);
  try { return await runCellsIn(cells, o, engines, results); } finally { if (ownBase) { try { fs.rmdirSync(o.workBase); } catch (e) { /* not empty or never made */ } } }
}
async function runCellsIn(cells, o, engines, results) {
  const engineFor = async (kind, program) => {
    const key = kind + ':' + program; if (engines[key]) return engines[key];
    const br = makeBridge(program, o), info = kind === 'mccfr' ? await engineInfo(br, program) : { program, programSha256: (await MB.sha256File(program)).sha256 || null, kind: 'dcfr', label: o.huLabel || null };
    return (engines[key] = { br, info });
  };
  for (const cell of cells) {
    const program = cell.program || (cell.engine === 'mccfr' ? o.mwcli : o.hu);
    if (!program) { results.push({ id: cell.id, engine: cell.engine, status: 'NOT RUN', reason: cell.engine === 'dcfr' ? 'no heads-up DCFR program given' : 'no mwcli given' }); continue; }
    const { br, info } = await engineFor(cell.engine, program), runs = [], t0 = Date.now();
    if (cell.engine === 'mccfr') {
      for (const b of cell.budgets) for (const s of cell.seeds) {
        const run = await mccfrRun(br, cell, applySeed(cell.spec, s), b, s, o, info);
        if (o.referenceHook) run.reference = o.referenceHook(cell, run, 'mccfr');
        if (o.onRun) o.onRun(cell, run); runs.push(stripPrivate(run));
      }
      results.push({ id: cell.id, engine: 'mccfr', engineInfo: Object.assign({}, info, { capabilities: undefined }), pot: cell.pot, reference: cell.reference || null, budgets: cell.budgets, seeds: cell.seeds,
        threads: o.threads, memMiB: o.memMiB, seconds: (Date.now() - t0) / 1000, definition: definitionOf(cell), runs, summary: summariseMccfr(cell, runs) });
    } else {
      for (const it of cell.iterations) {
        const run = await dcfrRun(br, cell, it, o);
        if (o.referenceHook) run.reference = o.referenceHook(cell, run, 'dcfr');
        if (o.onRun) o.onRun(cell, run); runs.push(stripPrivate(run));
      }
      results.push({ id: cell.id, engine: 'dcfr', engineInfo: info, pot: cell.pot, reference: cell.reference || null, iterations: cell.iterations, threads: o.threads, seconds: (Date.now() - t0) / 1000, definition: definitionOf(cell), runs, summary: summariseDcfr(cell, runs, { threads: o.threads }) });
    }
  }
  return { format: FORMAT, version: 1, createdBy: TOOL, createdAt: new Date().toISOString(), host: { platform: process.platform, cpus: os.cpus().length, node: process.version }, thresholds: Q.THRESHOLDS,
    gtoClaim: false, accuracyVerified: false, note: 'Every figure was measured in this run. Exploitability: exact best response, bb and % of the starting pot (two-seat chip cells); multiway: sampled one-decision deviation gain, a lower bound. No GTO percentage.', cells: results };
}

/** The parts of a cell the summaries read (stored with every result so a run file can be summarised again: resummarise). */
const definitionOf = (c) => clone({ nodes: c.nodes, hero: c.hero || null, ev: c.ev || null, ranges: c.ranges || [], gains: c.gains || [], stabilityRows: c.stabilityRows === undefined ? null : c.stabilityRows });
/** Summaries of a stored run file recomputed by the current code from its stored runs (the engine outputs are not touched).
 *  opts: {cells: [cell definitions by id, for run files that predate the stored definition], stabilityRows, sourceSha256}. */
function resummarise(runDoc, opts) {
  const o = opts || {}, defs = new Map((o.cells || []).map((c) => [c.id, c])), out = clone(runDoc);
  for (const c of out.cells) {
    if (!Array.isArray(c.runs)) continue;
    const d = c.definition || defs.get(c.id); if (!d) throw new Error('no cell definition for ' + c.id);
    const cell = Object.assign({}, d, { id: c.id, engine: c.engine, pot: c.pot, budgets: c.budgets, iterations: c.iterations, seeds: c.seeds });
    if (cell.hero === null) delete cell.hero; if (cell.stabilityRows === null) delete cell.stabilityRows; if (o.stabilityRows) cell.stabilityRows = o.stabilityRows;
    c.summary = c.engine === 'mccfr' ? summariseMccfr(cell, c.runs) : summariseDcfr(cell, c.runs, { threads: c.threads });
  }
  out.resummarised = { by: TOOL, at: new Date().toISOString(), sourceJsonSha256: o.sourceSha256 || null, stabilityRows: o.stabilityRows || 'default (reached)',
    note: 'The summaries (checks, classes) were recomputed by the current code from the stored runs; every run (engine outputs, distances, exploitability) is unchanged.' };
  return out;
}

// ------------------------------------------------------------------------------------------------------------------ reference games
/** The reference cells and answers (no engine run). Programs may be placeholders (resummarise uses the definitions only). */
function referenceCells(opts) {
  const RG = require('./reference-games-0370m65.cjs');
  const o = Object.assign({}, opts || {}), K = Number(o.seeds) || 5;
  const budgets = o.budgets ? String(o.budgets).split(',').map(Number) : [10000, 20000, 40000, 80000, 160000, 320000, 640000, 1280000];
  const huIters = o.huIters ? String(o.huIters).split(',').map(Number) : [10, 20, 40, 80, 160, 320, 640, 1280];
  const ids = o.games ? String(o.games).split(',') : RG.GAMES.map((g) => g.id), seeds = Array.from({ length: K }, (x, i) => i + 1);
  const answers = {}, cells = [];
  for (const id of ids) {
    const def = RG.gameOf(id), ans = RG.answersOf(def); answers[id] = ans;
    const nodes = RG.enginePaths(ans.game).map((n) => ({ path: n.path, seat: n.seat, key: n.key, actions: n.actions }));
    const spec = id === 'akq-river' ? JSON.parse(fs.readFileSync(path.join(__dirname, '..', def.fixtureSpec), 'utf8')) : RG.mccfrSpec(def, 1);
    const gains = [{ method: 'exact' }].concat(def.type === 'river' ? [{ method: 'exact-hu' }] : []);
    const facing = nodes.find((n) => n.seat === 1 && n.actions[0].label === 'fold');
    const base = { pot: ans.pot, reference: id, nodes, ranges: facing ? [{ path: facing.path, seats: [0] }] : [], ev: { path: [], hands: ans.game.hands[0].map((h, k) => k), range: true, method: 'exact' }, gains, hero: { node: 0, i: 0 } };
    if (o.stabilityRows) base.stabilityRows = o.stabilityRows;
    for (const [tag, prog] of [['mccfr', o.mwcli], ['mccfr2', o.mwcli2]]) if (prog) cells.push(Object.assign({ id: id + ':' + tag, engine: 'mccfr', program: prog, spec, budgets, seeds }, clone(base)));
    const cfg = RG.dcfrCfg(def);
    if (cfg && o.hu) cells.push({ id: id + ':dcfr', engine: 'dcfr', program: o.hu, cfg, pot: ans.pot, reference: id, iterations: huIters, nodes: nodes.map((n) => ({ path: n.path, seat: n.seat, key: n.key, actions: n.actions })) });
  }
  return { cells, answers, ids };
}
/** The reference games through the engines: MCCFR (mwcli, and mwcli2 when given) for every game, DCFR (hu) for the river games. */
async function runReference(opts) {
  const RG = require('./reference-games-0370m65.cjs');
  const o = Object.assign({}, opts || {}), { cells, answers, ids } = referenceCells(o);
  const hook = (cell, run, kind) => {
    const ans = answers[cell.reference]; if (!ans || !run.ok) return null;
    const strat = [{}, {}], problems = [];
    cell.nodes.forEach((n, ni) => { const r = run.nodes[ni]; if (!r || !r.ok) { problems.push('node ' + n.key + ' not read'); return; }
      const s = kind === 'mccfr' ? RG.strategyFromMccfr(ans.game, n, r._out) : RG.strategyFromDcfr(ans.game, n, r._out); problems.push(...s.problems); Object.assign(strat[n.seat], s.entries); });
    if (problems.length) return { ok: false, problems };
    const d = RG.distanceReport(ans, strat);
    let engineBb = null;
    if (kind === 'mccfr') { const g = run.gains.find((x) => x.ok && x.exploitability); engineBb = g ? g.exploitability.bb : null; } else engineBb = run.exploitability ? run.exploitability.bb : null;
    return { ok: true, maxDistance: d.maxDistance, meanDistance: d.meanDistance, aggregateMaxDistance: d.aggregateMaxDistance, valueError: d.valueError, targets: d.targets,
      exploitabilityBb: d.exploitability.exploitabilityBb, exploitabilityPctPot: d.exploitability.exploitabilityPctPot, gains: d.exploitability.gains, engineExploitabilityBb: engineBb,
      engineVsIndependentDiffBb: fin(engineBb) ? engineBb - d.exploitability.exploitabilityBb : null };
  };
  const res = await runCells(cells, { threads: o.threads, memMiB: o.memMiB, referenceHook: hook, huLabel: o.huLabel || 'heads-up DCFR program given with --hu', workBase: o.workBase });
  res.referenceAnswers = Object.values(answers).map((a) => ({ id: a.id, title: a.title, answer: a.answer, unit: a.unit, pot: a.pot, seatValues: a.seatValues, closedForm: a.closedForm, targets: a.targets.map((t) => ({ id: t.id, interval: t.interval })) }));
  // byte identity of the two mwcli programs (same game, budget, seed)
  const pairs = [];
  for (const id of ids) { const a = res.cells.find((c) => c.id === id + ':mccfr'), b = res.cells.find((c) => c.id === id + ':mccfr2'); if (!a || !b) continue;
    let same = 0, n = 0; for (const r of a.runs) { const q = b.runs.find((x) => x.budget === r.budget && x.seed === r.seed); if (r.ok && q && q.ok) { n++; if (r.stateSha256 === q.stateSha256) same++; } } pairs.push({ game: id, runsCompared: n, identicalStates: same }); }
  res.engineIdentity = pairs;
  if (o.out) fs.writeFileSync(o.out, JSON.stringify(res, null, 1) + '\n');
  const lines = [];
  for (const c of res.cells) {
    if (!c.summary) { lines.push(c.id + ' ' + (c.status || '') + ' ' + (c.reason || '')); continue; }
    for (const s of c.summary) {
      const budget = c.engine === 'mccfr' ? 'deals ' + s.budget : 'iter ' + s.iterations, ref = s.reference || {}, ex = c.engine === 'mccfr' ? s.exploitability : s.exploitability;
      const exText = ex ? (c.engine === 'mccfr' ? 'expl ' + fmt(ex.bb.mean) + ' bb (' + fmt(ex.pctPot.mean) + ' % pot, sd ' + fmt(ex.pctPot.sd) + ')' : 'expl ' + fmt(ex.bb) + ' bb (' + fmt(ex.pctPot) + ' % pot)') : 'expl n/a';
      const dText = c.engine === 'mccfr' && ref.maxDistance ? 'maxDist ' + fmt(ref.maxDistance.mean) + ' [' + fmt(ref.maxDistance.min) + ', ' + fmt(ref.maxDistance.max) + ']' : ref.maxDistance !== undefined ? 'maxDist ' + fmt(ref.maxDistance) : '';
      lines.push(c.id + ' ' + budget + ' ' + exText + ' ' + dText + ' class ' + s.quality.resultClass);
    }
  }
  return { ok: res.cells.every((c) => !c.runs || c.runs.every((r) => r.ok)), result: res, summaryText: lines.join('\n') };
}
const fmt = (x) => (fin(x) ? (Math.abs(x) >= 0.01 || x === 0 ? x.toFixed(4) : x.toExponential(2)) : String(x));

module.exports = Object.freeze({ TOOL, FORMAT, DEFAULTS, STABILITY_ROWS, mixSeed, applySeed, runCells, runReference, referenceCells, loadCell, summariseMccfr, summariseDcfr, resummarise, definitionOf });

if (require.main === module) {
  const a = process.argv.slice(2), val = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const cellsFile = val('--cells'), out = val('--out');
  if (a.includes('--resummarise')) setImmediate(() => {   // after this module has loaded (the reference tool requires it back)
    // node tools/convergence-0370m65.cjs --resummarise RUN.json (--cells CELLS.json | --reference) [--stability-rows reached|hero|all] --out OUT.json
    const src = fs.readFileSync(val('--resummarise')), doc = JSON.parse(src.toString('utf8'));
    let defs = [];
    if (cellsFile) defs = JSON.parse(fs.readFileSync(cellsFile, 'utf8')).cells.map((c) => loadCell(c, path.dirname(path.resolve(cellsFile))));
    else if (a.includes('--reference')) defs = referenceCells({ mwcli: '/x', mwcli2: '/x', hu: '/x', seeds: 1 }).cells;
    if (!out) { console.error('--out required'); process.exit(2); }
    const r = resummarise(doc, { cells: defs, stabilityRows: val('--stability-rows'), sourceSha256: require('node:crypto').createHash('sha256').update(src).digest('hex') });
    fs.writeFileSync(out, JSON.stringify(r, null, 1) + '\n');
    for (const c of r.cells) for (const s of c.summary || []) console.log(c.id + ' ' + (s.budget || s.iterations) + ' class ' + s.quality.resultClass + ' failed ' + s.quality.failed.join(',') + (s.quality.notRun.length ? ' notRun ' + s.quality.notRun.join(',') : ''));
    process.exit(0);
  });
  else {
    if (!cellsFile || !out) { console.error('usage: --cells CELLS.json --mwcli <abs path> [--hu <abs path>] [--threads N] [--mem-mib N] --out OUT.json'); process.exit(2); }
    const doc = JSON.parse(fs.readFileSync(cellsFile, 'utf8'));
    if (doc.format !== 'eightmax-convergence-cells' || !Array.isArray(doc.cells)) { console.error('not an eightmax-convergence-cells file'); process.exit(2); }
    runCells(doc.cells, { mwcli: val('--mwcli'), hu: val('--hu'), threads: val('--threads'), memMiB: val('--mem-mib'), baseDir: path.dirname(path.resolve(cellsFile)) })
      .then((r) => { fs.writeFileSync(out, JSON.stringify(r, null, 1) + '\n'); for (const c of r.cells) for (const s of c.summary || []) console.log(c.id + ' ' + (s.budget || s.iterations) + ' class ' + s.quality.resultClass + ' failed ' + s.quality.failed.join(',')); process.exit(0); },
        (e) => { console.error(e && e.stack ? e.stack : e); process.exit(2); });
  }
}
