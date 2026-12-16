#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M): MEMORY BENCHMARK of the EightMax trainers (OFFLINE analysis only).
 *
 *   node tools/memory-bench-0370m65.cjs --out DIR [--deals 100000,250000,500000,1000000,2000000] [--mem-mib 2048]
 *        [--limit-mem 2048] [--limit-deals 10000000] [--spots fi,mw3flop] [--limit-spots fi,mw3flop] [--engines 5.35,5.36] [--engine536 P] [--engine535 P]
 *        [--hu flop,flop-third,turn,river] [--hu-mem 2048] [--hu-iters 2] [--no-hu] [--no-mccfr] [--machine-note T]
 *   node tools/memory-bench-0370m65.cjs --report R.json [--recompute --out-json NEW.json] [--md NEW.md]   (checks again from the rows)
 *
 * MCCFR (mw engine), one thread, uninterrupted runs (never a resume: a resume's peak includes loading the state):
 *   - for every engine x spot x deals: deals reached, peak RSS (mwcli processPeakRssMiB), table MiB, table peak bytes, table capacity bytes,
 *     reserved-table committed / charged bytes (5.36), rows, states, state file bytes, wall seconds; a run that stops at the memory limit
 *     is recorded with the deals it reached (limitReached), never as completed;
 *   - the limit: for every --limit-mem value, --limit-deals deals asked (more than any table holds at that memory) so that each engine
 *     trains until it stops; the deals reached are that engine's limit for the spot at that memory argument.
 *   Spots: fi = the first-integration decision (6.4 translator, default menus, compact, 4 live seats); mw3flop = a 3-way flop root
 *   (tests/fixtures/m64/translate/scenarios.json 'multiway-flop-raise' action 10, src/solver-translate-536.js, compact, assumption: uniform
 *   ranges for every live seat - a memory spot, not an analysis).
 * DCFR (heads-up solver of 5.36, --hu-estimate / --hu-solve maxIter=K threads=1): the estimate's memMB against the measured process
 *   peak (processPeakRssMiB of --hu-solve) on the flop / turn / river reference spots of tests/fixtures/m65/perf/hu/ (copied from the
 *   solver's evidence/S2/measure; flop-third: every third combo of the flop ranges, the one spot well above the process floor that fits
 *   2048 MiB). A comparison counts only for a spot whose estimate is >= FLOOR_FACTOR x the process floor (huComparison). A spot whose estimate is above --hu-mem is refused by the engine (memoryMiB=N, exit 1): that refusal
 *   is recorded as the result (the memory budget held) and the measured peak is NOT RUN at that budget.
 * Writes memory-bench.json and memory-bench.md. Exit 0: every run gave a result (completed, or stopped at the limit as expected);
 * 1: a run failed or an engine was missing; 2: usage. Every engine run goes through analysis/mwcli-bridge.cjs; states are deleted at once. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const PC = require('./perf-common-0370m65.cjs'), MB = require('../analysis/mwcli-bridge.cjs');

const TOOL = 'tools/memory-bench-0370m65.cjs', FORMAT = 'eightmax-workbench-memory-bench';
const ROOT = PC.ROOT, HU_DIR = path.join(ROOT, 'tests', 'fixtures', 'm65', 'perf', 'hu');
// flop-third: the flop spot with every third combo of each uniform range (384 combos per seat; estimate 1683.8 MiB): the one reference
// spot whose solve fits a 2048 MiB budget and lies well above the process floor (review finding M1-R8)
const HU_SPOTS = Object.freeze({ flop: 'flop-uniform.cfg.json', 'flop-third': 'flop-third.cfg.json', turn: 'turn-2c.cfg.json', river: 'river-7s.cfg.json' });
/** An estimate is compared with a measured peak only when the estimate is at least FLOOR_FACTOR x the process floor (the peak of
 *  --hu-estimate itself): below that the peak is the floor, not the solve (review finding M1-R8). */
const FLOOR_FACTOR = 4;
function huComparison(r) {
  if (!r || !r.ok) return { compared: false, reason: 'not solved' };
  if (r.refusedByBudget) return { compared: false, reason: 'refused before allocating (estimate above the budget): measured peak NOT RUN' };
  const floor = r.estimatePeakRssMiB;
  if (!Number.isFinite(r.peakRssMiB) || !Number.isFinite(r.estimateMemMB)) return { compared: false, reason: 'no estimate or no peak' };
  if (!Number.isFinite(floor) || r.estimateMemMB < FLOOR_FACTOR * floor) return { compared: false, reason: 'estimate ' + r.estimateMemMB + ' MiB below ' + FLOOR_FACTOR + ' x the process floor ' + floor + ' MiB: the peak is the floor, not the solve (NOT a comparison)' };
  const ratio = r.peakRssMiB / r.estimateMemMB;
  return { compared: true, ratio: Math.round(ratio * 1e4) / 1e4, peakMinusEstimateMiB: r2(r.peakRssMiB - r.estimateMemMB), reason: 'estimate ' + r.estimateMemMB + ' MiB, measured peak ' + r.peakRssMiB + ' MiB (process floor ' + floor + ' MiB)' };
}
const DEFAULTS = Object.freeze({ deals: [100000, 250000, 500000, 1000000, 2000000], memMiB: 2048, limitMem: [2048], limitDeals: 10000000, spots: ['fi', 'mw3flop'], limitSpots: null, hu: ['flop', 'flop-third', 'turn', 'river'], huMem: 2048, huIters: 2 });
const { r2, sha256 } = PC;

function spotSpec(id) {
  const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js');
  if (id === 'fi') {
    const T = require('../src/solver-translate-535.js');
    const rec = fs.readFileSync(path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8').split('\n').filter(Boolean)[0];
    const t = T.translate(HR.decisionPoint(RH.parseJsonl(rec).records[0], 7), {}); if (!t.ok) throw new Error('fi: ' + t.code);
    return { id, what: 'first-integration BB vs CO open 2.5, 4 live seats, preflop root, default menus, compact', spec: t.spec, assumptions: [] };
  }
  if (id === 'mw3flop') {
    const T6 = require('../src/solver-translate-536.js'), REC = require('./record-hands-0370m64.cjs');
    const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'm64', 'translate', 'scenarios.json'), 'utf8')).scenarios;
    const s = SCEN.find((x) => x.name === 'multiway-flop-raise'); const rec = REC.runScenario(Object.assign({ label: s.name }, s.script)).record;
    const dp = HR.decisionPoint(rec, 10);
    const ranges = Object.fromEntries(T6.rootOf(dp, 'flop').live.map((x) => [x.seat, { weights: new Array(1326).fill(1), source: { kind: 'uniform' } }]));
    const t = T6.translate536(dp, { rootStreet: 'flop', ranges }); if (!t.ok) throw new Error('mw3flop: ' + t.code);
    return { id, what: 'multiway-flop-raise action 10: 3 live seats, flop root, compact (src/solver-translate-536.js)', spec: t.spec, assumptions: ['uniform ranges for every live seat (memory spot, not an analysis)'] };
  }
  throw new Error('unknown spot ' + id);
}

async function train(ctx, eng, spot, deals, memMiB, purpose) {
  const dir = fs.mkdtempSync(path.join(ctx.workBase, 'mem-')), sp = path.join(dir, 'spec.json'), st = path.join(dir, 'out.state');
  fs.writeFileSync(sp, spot.specText);
  const t = await PC.timedRun(eng.bridge, [sp, String(deals), '1', st, String(memMiB)], { timeoutMs: ctx.timeoutMs, cwd: dir, sampleMs: 500 });
  const row = { engine: eng.id, spot: spot.id, purpose, dealsAsked: deals, memMiB, ok: false, code: t.r.ok ? null : t.r.code, message: t.r.ok ? null : String(t.r.message || '').slice(0, 300), bridgeMs: r2(t.wallMs),
    loadBefore: t.before && t.before.loadAvg1, loadAfter: t.after && t.after.loadAvg1, othersBefore: t.before && t.before.others };
  if (t.r.ok) {
    const p = MB.parseStrict(t.r.stdout);
    if (p.ok) {
      const v = p.value, rt = v.reservedTables || null;
      Object.assign(row, { dealsReached: v.trainingDeals, limitReached: v.limitReached === true, peakRssMiB: v.processPeakRssMiB, tableMiB: v.tableMiB, tablePeakBytes: v.tablePeakBytes, tableCapacityBytes: v.tableCapacityBytes,
        reservedMode: rt ? rt.mode : null, committedBytes: rt ? rt.committedBytes : null, chargedBytes: rt ? rt.chargedBytes : null, rows: v.rows, states: v.states, wallSeconds: v.wallSeconds,
        requestedDevice: v.requestedDevice, gpuBufferPeakBytes: v.gpuBufferPeakBytes, scoringShare: v.gpuStageBound ? v.gpuStageBound.scoringShare : null, gpuMaxSavingFraction: v.gpuStageBound ? v.gpuStageBound.maxSavingFraction : null });
      row.ok = true; row.result = v.limitReached ? 'stopped at the memory limit' : v.trainingDeals === deals ? 'completed' : 'incomplete';
      if (!v.limitReached && v.trainingDeals !== deals) { row.ok = false; row.code = 'deals-mismatch'; }
      if (fs.existsSync(st)) { const h = await MB.sha256File(st); row.stateBytes = h.bytes; row.stateSha256 = h.sha256; }
    } else { row.code = 'solver-output-corrupt'; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return row;
}

async function huSpot(ctx, eng, id, o) {
  const file = path.join(HU_DIR, HU_SPOTS[id]), text = fs.readFileSync(file, 'utf8');
  const row = { engine: eng.id, spot: id, cfg: path.relative(ROOT, file).split(path.sep).join('/'), cfgSha256: sha256(text), memMiB: o.huMem, maxIter: o.huIters, threads: 1 };
  const e = await eng.bridge.huEstimate({ cfgText: text }, { timeoutMs: 600000 });
  if (!e.ok) { row.ok = false; row.code = e.code; row.message = e.message; return row; }
  const st = e.output.stats || {};
  Object.assign(row, { estimateMemMB: st.memMB, nodes: st.nodes, combos: st.combos, boards: st.boards, estimatePeakRssMiB: e.output.processPeakRssMiB });
  const before = await PC.conditions(500);
  const s = await eng.bridge.huSolve({ cfgText: text }, { maxIter: o.huIters, targetPct: 0.001, threads: 1, memMiB: o.huMem, timeoutMs: ctx.timeoutMs });
  row.loadBefore = before.loadAvg1;
  if (s.ok) {
    const v = s.output; row.ok = true; row.result = 'solved ' + v.iterations + ' iteration(s)';
    Object.assign(row, { iterations: v.iterations, peakRssMiB: v.processPeakRssMiB, solveMemMB: v.memMB, seconds: v.seconds, exploitabilityPct: v.exploitabilityPct, solutionBytes: s.solutionBytes });
    row.peakMinusEstimateMiB = Number.isFinite(v.processPeakRssMiB) && Number.isFinite(st.memMB) ? r2(v.processPeakRssMiB - st.memMB) : null;
  } else if (s.code === MB.CODES.refused && Number.isFinite(st.memMB) && st.memMB > o.huMem) {
    row.ok = true; row.result = 'refused by the engine before allocating (estimate ' + st.memMB + ' MiB > memoryMiB ' + o.huMem + ')'; row.refusedByBudget = true; row.message = s.message;
    row.peakRssMiB = null; row.notRun = 'measured peak NOT RUN at memoryMiB ' + o.huMem + ' (the estimate is above it)';
  } else { row.ok = false; row.code = s.code; row.message = s.message; }
  return row;
}

/** The checks of a report from its recorded rows (also used by --recompute). */
function checksOf(rep, engs) {
  const out = [];
  for (const e of engs || rep.engines || []) out.push({ check: 'engine ' + e.id + ' found', ok: !!e.ok, notRun: !e.ok });
  const all = rep.mccfr.concat(rep.limits);
  const asked = (rep.parameters.deals || []).length && (rep.parameters.spots || []).length;
  if (asked) out.push({ check: 'every MCCFR run gave a result (completed, or stopped at the memory limit)', ok: all.length > 0 && all.every((r) => r.ok), detail: all.filter((r) => !r.ok).map((r) => r.engine + ' ' + r.spot + ' ' + r.dealsAsked + ' ' + r.code).join('; ') });
  // a limit run either stops at the limit (the limit in deals is measured) or completes every deal asked (the limit lies above them)
  for (const r of rep.limits) out.push({ check: 'limit run ' + r.engine + ' ' + r.spot + ' ' + r.memMiB + ' MiB: stopped at the memory limit, or completed every deal asked', ok: r.ok && (r.limitReached === true || r.result === 'completed'), detail: r.limitReached ? 'limit ' + r.dealsReached + ' deals' : 'no limit within ' + r.dealsReached + ' deals' });
  if (rep.hu.length) {
    out.push({ check: 'heads-up DCFR (functional): every spot solved within its budget or refused before allocating', ok: rep.hu.every((r) => r.ok) });
    for (const r of rep.hu) r.comparison = huComparison(r);
    const cmp = rep.hu.filter((r) => r.comparison.compared);
    // the estimate is an upper bound for the budget check: the measured peak must not exceed it by more than the process floor
    out.push(cmp.length ? { check: 'heads-up DCFR: --hu-estimate memMB against the measured peak RSS (spots well above the process floor): peak <= estimate + process floor', ok: cmp.every((r) => r.peakRssMiB <= r.estimateMemMB + r.estimatePeakRssMiB), detail: cmp.map((r) => r.spot + ': ' + r.comparison.reason + ', peak / estimate ' + r.comparison.ratio).join('; ') }
      : { check: 'heads-up DCFR: --hu-estimate against a measured peak above the process floor', ok: false, notRun: true, detail: 'NOT RUN: ' + rep.hu.map((r) => r.spot + ' - ' + r.comparison.reason).join('; ') });
  }
  // 5.36 vs 5.35: same deals completed by both -> same state
  const pairs = rep.mccfr.filter((r) => r.engine === '5.36' && r.ok && r.result === 'completed').map((a) => [a, rep.mccfr.find((b) => b.engine === '5.35' && b.spot === a.spot && b.dealsAsked === a.dealsAsked && b.ok && b.result === 'completed')]).filter((p) => p[1]);
  if (pairs.length) out.push({ check: '5.36 state = 5.35 state wherever both completed', ok: pairs.every(([a, b]) => a.stateSha256 === b.stateSha256), detail: pairs.length + ' pairs' });
  return out;
}
const resultOf = (checks) => (checks.every((c) => c.ok) ? 'PASS' : checks.some((c) => !c.ok && !c.notRun) ? 'FAIL' : 'NOT RUN');
/** --recompute: the checks again from the recorded rows (no engine run). */
function recompute(old, note) {
  const rep = JSON.parse(JSON.stringify(old)); rep.checks = checksOf(rep); rep.result = resultOf(rep.checks);
  rep.recomputed = { at: new Date().toISOString(), tool: TOOL, note: note || 'checks computed again from the recorded rows by this version of the tool (no engine run): the measurements are the recorded ones' };
  return rep;
}

async function runBench(opts) {
  const o = Object.assign({}, DEFAULTS, opts || {}), log = o.log || (() => {});
  const rep = { format: FORMAT, version: 1, createdBy: { workbench: require('../src/solver-analysis-result.js').WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false, createdAt: new Date().toISOString(),   // 0.37.0 Milestone 6.6: the running Workbench (was the literal 0.37.0-m6.5)
    machine: PC.machineInfo(o.machineNote), conditionsAtStart: await PC.conditions(1000), parameters: { deals: o.deals, memMiB: o.memMiB, limitMem: o.limitMem, limitDeals: o.limitDeals, spots: o.spots, limitSpots: o.limitSpots || o.spots, hu: o.noHu ? [] : o.hu, huMem: o.huMem, huIters: o.huIters },
    engines: [], spots: [], mccfr: [], limits: [], hu: [], notRun: [], checks: [] };
  const workBase = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-mem-')); PC.removeOnExit(workBase); const ctx = { workBase, timeoutMs: 3600000 };
  try {
    const engs = await PC.locateEngines({ engines: o.engines, engine536: o.engine536, engine535: o.engine535, workBase, env: o.env });
    for (const e of engs) { rep.engines.push(Object.assign({}, e)); if (e.ok) e.bridge = MB.create({ program: e.program, workBase, appRoot: ROOT }); else rep.notRun.push('EightMax ' + e.id + ': ' + e.code); }
    const usable = engs.filter((e) => e.ok);
    const spots = o.spots.map(spotSpec); for (const s of spots) { s.specText = JSON.stringify(s.spec); rep.spots.push({ id: s.id, what: s.what, specSha256: sha256(s.specText), n: s.spec.n, assumptions: s.assumptions }); }
    for (const s of spots) for (const eng of usable) for (const d of o.deals) {
      const r = await train(ctx, eng, s, d, o.memMiB, 'deals'); rep.mccfr.push(r);
      log([eng.id, s.id, d, r.ok ? r.result + ' ' + r.dealsReached + ' deals, rss ' + r.peakRssMiB + ' MiB, table ' + r.tableMiB + ' MiB' : 'FAILED ' + r.code].join(' '));
      if (r.ok && r.limitReached) { for (const d2 of o.deals.filter((x) => x > d)) rep.notRun.push(eng.id + ' ' + s.id + ' ' + d2 + ' deals at ' + o.memMiB + ' MiB: the ' + d + '-deal run already stopped at the limit (' + r.dealsReached + ' deals)'); break; }
    }
    const limitSpots = o.limitSpots || o.spots;
    for (const s of spots.filter((x) => !limitSpots.includes(x.id))) rep.notRun.push('limit runs for ' + s.id + ': not asked (--limit-spots ' + limitSpots.join(',') + ')');
    for (const s of spots.filter((x) => limitSpots.includes(x.id))) for (const eng of usable) for (const mm of o.limitMem) {
      const r = await train(ctx, eng, s, o.limitDeals, mm, 'limit'); rep.limits.push(r);
      log('limit ' + [eng.id, s.id, mm + ' MiB'].join(' ') + ': ' + (r.ok ? r.dealsReached + ' deals (' + r.result + ')' : 'FAILED ' + r.code));
    }
    if (!o.noHu) {
      const e536 = usable.find((e) => e.id === '5.36' && e.capabilities && e.capabilities.huSolver);
      if (!e536) rep.notRun.push('heads-up DCFR memory: no 5.36 engine with capabilities.huSolver');
      else for (const id of o.hu) { const r = await huSpot(ctx, e536, id, o); rep.hu.push(r); log('hu ' + id + ': ' + (r.ok ? r.result + ', estimate ' + r.estimateMemMB + ' MiB, peak ' + r.peakRssMiB : 'FAILED ' + r.code + ' ' + r.message)); if (r.notRun) rep.notRun.push('hu ' + id + ': ' + r.notRun); }
    }
    rep.checks = checksOf(rep, engs);
  } finally { fs.rmSync(workBase, { recursive: true, force: true }); rep.workBaseRemoved = !fs.existsSync(workBase); rep.conditionsAtEnd = await PC.conditions(1000); }
  rep.result = resultOf(rep.checks);
  return rep;
}

const f = (x) => (x === null || x === undefined ? '-' : typeof x === 'number' ? x.toLocaleString('en-US', { maximumFractionDigits: 3 }) : String(x));
function renderMarkdown(rep) {
  const L = [], m = rep.machine;
  L.push('# Memory benchmark - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || '0.37.0') + ' (OFFLINE analysis)', '', 'Tool `' + TOOL + '`, ' + rep.createdAt + '. Machine: ' + m.description + ' - ' + m.cpuModel + ', ' + m.logicalCpus + ' logical CPUs, ' + m.ramMiB + ' MiB RAM, ' + m.platform + '. Load at start ' + f(rep.conditionsAtStart.loadAvg1) + ', at end ' + f(rep.conditionsAtEnd && rep.conditionsAtEnd.loadAvg1) + '. One thread per run.', '');
  L.push('| engine | build | SHA-256 |', '|---|---|---|'); for (const e of rep.engines) L.push('| ' + e.id + ' | ' + f(e.build) + ' | `' + f(e.sha256) + '` |');
  L.push('', 'Spots:'); for (const s of rep.spots) L.push('- ' + s.id + ': ' + s.what + ' (spec `' + s.specSha256.slice(0, 16) + '...`)' + (s.assumptions.length ? '; ' + s.assumptions.join('; ') : ''));
  const tab = (rows) => { L.push('', '| engine | spot | memory MiB | deals asked | result | deals reached | peak RSS MiB | table MiB | table peak bytes | committed bytes (5.36) | rows | state bytes | wall s | scoring share (GPU bound) | load before |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'); for (const r of rows) L.push('| ' + [r.engine, r.spot, r.memMiB, f(r.dealsAsked), r.ok ? r.result : 'FAILED ' + r.code, f(r.dealsReached), f(r.peakRssMiB), f(r.tableMiB), f(r.tablePeakBytes), f(r.committedBytes), f(r.rows), f(r.stateBytes), f(r.wallSeconds), f(r.scoringShare), f(r.loadBefore)].join(' | ') + ' |'); };
  L.push('', '## RSS and table size against deals'); tab(rep.mccfr);
  L.push('', '## The limit (deals asked: ' + f(rep.parameters.limitDeals) + ')'); tab(rep.limits);
  if (rep.recomputed) L.push('', '**Recomputed** ' + rep.recomputed.at + ' by `' + rep.recomputed.tool + '`: ' + rep.recomputed.note + '.');
  if (rep.hu.length) { L.push('', '## Heads-up DCFR: --hu-estimate against the measured peak', '', '| spot | cfg SHA-256 | nodes | estimate memMB | process floor MiB | memoryMiB | result | iterations | peak RSS MiB | peak - estimate MiB | comparison | seconds |', '|---|---|---|---|---|---|---|---|---|---|---|---|'); for (const r of rep.hu) { const c = r.comparison || huComparison(r); L.push('| ' + [r.spot, '`' + r.cfgSha256.slice(0, 16) + '...`', f(r.nodes), f(r.estimateMemMB), f(r.estimatePeakRssMiB), r.memMiB, r.ok ? r.result : 'FAILED ' + r.code, f(r.iterations), f(r.peakRssMiB), f(r.peakMinusEstimateMiB), c.compared ? 'compared: peak / estimate ' + c.ratio : 'NOT a comparison: ' + c.reason, f(r.seconds)].join(' | ') + ' |'); } }
  L.push('', '## Checks', ''); for (const c of rep.checks) L.push('- ' + (c.ok ? 'PASS' : c.notRun ? 'NOT RUN' : 'FAIL') + ': ' + c.check + (c.detail ? ' (' + c.detail + ')' : ''));
  L.push('', '## Not run', ''); if (!rep.notRun.length) L.push('- nothing'); for (const n of rep.notRun) L.push('- ' + n);
  L.push('', 'Result: **' + rep.result + '**.');
  return L.join('\n') + '\n';
}

async function main(argv) {
  let a; try { a = PC.parseArgs(argv, ['noHu', 'recompute', 'noMccfr']); } catch (e) { process.stderr.write(e.message + '\n'); return 2; }
  if (a.report) {
    let rep = JSON.parse(fs.readFileSync(a.report, 'utf8'));
    if (a.recompute) { if (!a.outJson) { process.stderr.write('--recompute needs --out-json NEW.json\n'); return 2; } rep = recompute(rep); fs.writeFileSync(a.outJson, JSON.stringify(rep, null, 1)); }
    const md = renderMarkdown(rep); if (a.md) fs.writeFileSync(a.md, md); else process.stdout.write(md); return 0;
  }
  if (!a.out) { process.stderr.write('memory-bench: --out DIR is required\n'); return 2; }
  const out = path.resolve(a.out); if (out === ROOT || out.startsWith(ROOT + path.sep)) { process.stderr.write('--out must be outside the application folder\n'); return 2; }
  const o = { deals: PC.intList(a.deals, DEFAULTS.deals), memMiB: a.memMib ? Number(a.memMib) : DEFAULTS.memMiB, limitMem: PC.intList(a.limitMem, DEFAULTS.limitMem), limitDeals: a.limitDeals ? Number(a.limitDeals) : DEFAULTS.limitDeals,
    spots: a.spots ? a.spots.split(',') : DEFAULTS.spots.slice(), limitSpots: a.limitSpots ? a.limitSpots.split(',') : null, hu: a.hu ? a.hu.split(',') : DEFAULTS.hu.slice(), huMem: a.huMem ? Number(a.huMem) : DEFAULTS.huMem, huIters: a.huIters ? Number(a.huIters) : DEFAULTS.huIters,
    noHu: !!a.noHu, engines: a.engines, engine536: a.engine536, engine535: a.engine535, machineNote: a.machineNote };
  if (a.noMccfr) { o.deals = []; o.spots = []; o.limitSpots = []; }
  if (o.hu.some((h) => !HU_SPOTS[h]) || o.spots.some((s) => !['fi', 'mw3flop'].includes(s))) { process.stderr.write('unknown spot\n'); return 2; }
  fs.mkdirSync(out, { recursive: true });
  const log = (s) => { const l = new Date().toISOString() + ' ' + s; process.stdout.write(l + '\n'); fs.appendFileSync(path.join(out, 'memory-bench.log'), l + '\n'); };
  let rep; try { rep = await runBench(Object.assign(o, { log })); } catch (e) { log('ERROR ' + e.stack); return 2; }
  fs.writeFileSync(path.join(out, 'memory-bench.json'), JSON.stringify(rep, null, 1)); fs.writeFileSync(path.join(out, 'memory-bench.md'), renderMarkdown(rep));
  log('RESULT ' + rep.result); return rep.result === 'PASS' ? 0 : 1;
}
module.exports = Object.freeze({ TOOL, FORMAT, DEFAULTS, HU_SPOTS, FLOOR_FACTOR, huComparison, checksOf, recompute, spotSpec, runBench, renderMarkdown, main });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
