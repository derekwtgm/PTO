'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package U): the 6.5 JOBS and ENDPOINTS of the local analysis service (Node only, OFFLINE
 * replay analysis). analysis/service.cjs creates this with its engine manager and answers the paths below (same token, Host, Origin and
 * Sec-Fetch-Site rules as every 6.4 API path; relative to the page: api/analysis/...). Nothing here starts a process: engines run through
 * the engine objects of analysis/engine-manager.cjs (bridge) and the checkpointed runner (analysis/training-runner.cjs, bridge).
 *
 *   GET  engines/compatibility           every installed engine: usable or rejected (code, reason), the routes it can run
 *                                         (preflop-mccfr, mw-mccfr-postflop, hu-dcfr: ok or the missing features), ranges method, features
 *   GET  hardware[?engineId=ID][&refresh=1]  the engine's --hardware (5.36+; 5.35: engine-feature-missing) with its recommendation (advice,
 *                                         never applied), the 6.4 GPU detection (--cuda-info through the bridge), the service computer (Node os);
 *                                         kept per engine identity (id, build, program and manifest SHA-256) for cfg.hardwareCacheMs (10 min);
 *                                         refresh=1 probes again. recommendation = the measured rule of analysis/hardware-rule-0370m65.cjs
 *                                         (package M) under cfg.hardwareLimits and the service maximum; engineRecommendation = the engine's own
 *   POST runs                            {record, actionIndex, mode:'preflop-rooted'|'linked-postflop'|'quick', engineId?, budgets{preflop,
 *                                         flop, turn, river}, threads, memMiB, timeoutMs, evSamples, chunkDeals, streams, batchDeals, store:
 *                                         'persistent'|'scratch', huFallback, overrideRangeFallback, hu{maxIter, targetPct}} -> 202 {runId}
 *   GET  runs | runs/ID                  job views: state (running | paused | done | cancelled | failed), phase, progress (deals completed,
 *                                         current training deals done / target, chunk, elapsed, threads requested / used, solver peak memory,
 *                                         machine CPU busy share, free memory), trainings (trained now / resumed / store hit / imported),
 *                                         strategy source, convergence (analysis/quality.cjs), limitations, the result (src/solver-analysis-result.js)
 *   POST runs/ID/pause | resume | cancel pause: the training stops at its next chunk boundary and keeps its checkpoint (job paused);
 *                                         resume: continues from the last complete chunk (stored stages are store hits); cancel: kills the
 *                                         running chunk and removes the partial run
 *   GET  runs/ID/report                  the complete report document (src/solver-analysis-report-0370m65.js buildReport)
 *   POST compare                         {a:{runId|savedId}, b:{runId|savedId}} -> side by side figures and differences; with budgets B and 2B
 *                                         on one engine also the budget-stability check (analysis/quality.cjs)
 *   GET  store                           the strategy store (analysis/strategy-store.cjs list) and the saved results
 *   POST store/results                   {runId} -> saves the job's result, convergence and store keys in <data dir>/analysis-results/
 *   GET  store/results/ID                a saved result, its store entries checked again (present and intact / missing / failed)
 *   POST store/verify | prune | export | import | compare   0.37.0 Milestone 6.6 (package U, design 8.3): the strategy database page -
 *                                         verify {keys?} (full SHA-256; failures removed unless in use), prune {keys?, incompatibleWithActive?,
 *                                         maxBytes?, maxEntries?}, export {name, keys?} -> <data dir>/strategy-exports/NAME.emstore, import
 *                                         {bundle: absolute .emstore path, all?} (verified completely first; entries the active engine cannot
 *                                         reuse are skipped unless all), compare {a, b} (two state keys: key fields, state SHA-256, origin)
 * One engine run at a time: a 6.5 job, a hardware probe and a 6.4 job never run together (busy() / the 6.4 service's current job). Jobs and their partial
 * files live in the analysis work base (never in the application folder); the persistent store and the saved results in the user data dir.
 * Every handler resolves {status, body}; nothing throws to the HTTP layer. Results stay offline analysis (gtoClaim false, accuracyVerified
 * false); nothing is sent to a table. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const A = require('./analyzer.cjs'), L = require('./linked-analyzer.cjs'), MB = require('./mwcli-bridge.cjs'), SS = require('./strategy-store.cjs'), TR = require('./training-runner.cjs'), Q = require('./quality.cjs');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T5 = require('../src/solver-translate-535.js'), R = require('../src/solver-analysis-result.js');
const REP = require('../src/solver-analysis-report-0370m65.js');
const HWR = require('./hardware-rule-0370m65.cjs');   // package M: the measured --hardware rule

const TOOL = 'analysis/service-0370m65.cjs';
const MODES = Object.freeze(['preflop-rooted', 'linked-postflop', 'quick']);
const QUICK = Object.freeze({ budgets: Object.freeze({ preflop: 20000, flop: 20000, turn: 20000, river: 20000 }), evSamples: 2000, hu: Object.freeze({ maxIter: 100 }) });
// package M2: evSamples = the linked analyzer's measured 6.5 default (DEFAULTS.evSamples, 200,000 on every route); the heads-up DCFR memory
// is the hardware rule (hu.memMiB 'hardware', analysis/hardware-rule-0370m65.cjs recommendHuMemory) unless the run gives hu.memMiB - the
// MCCFR memMiB of the run (default 2048) is not the DCFR memory
const DEFAULTS = Object.freeze({ budgets: L.DEFAULTS.budgets, threads: 1, memMiB: 2048, timeoutMs: 1800000, evSamples: L.DEFAULTS.evSamples.postflop, chunkDeals: 50000, streams: 'shared', store: 'persistent', huFallback: 'refuse', huMemMiB: 'hardware' });
const SAVED_FORMAT = 'eightmax-workbench-saved-analysis', RESULTS_DIR = 'analysis-results';
const ID = /^[A-Za-z0-9-]{1,64}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => Number.isSafeInteger(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const msgOf = (e) => (e && e.message ? e.message : String(e));
const rnd = () => crypto.randomBytes(4).toString('hex');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const ok = (body, status) => ({ status: status || 200, body: Object.assign({ ok: true }, body) });
const no = (status, code, message, extra) => ({ status, body: Object.assign({ ok: false, code, message: String(message) }, extra || {}) });

/** Machine CPU busy share between two os.cpus() samples (all processes, all logical processors). */
function cpuSample() { let idle = 0, total = 0; for (const c of os.cpus() || []) { const t = c.times; idle += t.idle; total += t.user + t.nice + t.sys + t.idle + t.irq; } return { idle, total }; }
const busyShare = (a, b) => (b.total > a.total ? Math.max(0, Math.min(1, 1 - (b.idle - a.idle) / (b.total - a.total))) : null);

/** Checks a run request against the service maximum. {ok, run, problems}. */
function normaliseRun(body, maxLimits) {
  const b = isObj(body) ? body : {}, p = [], max = isObj(maxLimits) ? maxLimits : {};
  const mode = b.mode === undefined ? 'linked-postflop' : b.mode;
  if (!MODES.includes(mode)) p.push('mode must be ' + MODES.join(', '));
  const budgets = Object.assign({}, mode === 'quick' ? QUICK.budgets : DEFAULTS.budgets);
  if (b.budgets !== undefined && !isObj(b.budgets)) p.push('budgets must be an object');
  for (const [k, v] of Object.entries(isObj(b.budgets) ? b.budgets : {})) {
    if (!(k in budgets)) { p.push('unknown budget ' + k); continue; }
    if (v === null || v === undefined) continue;
    const hi = isInt(max.deals) ? Math.min(max.deals, MB.LIMITS.deals.max) : MB.LIMITS.deals.max;
    if (!isInt(v) || v < MB.LIMITS.deals.min || v > hi) p.push('budgets.' + k + ' must be a whole number ' + MB.LIMITS.deals.min + '..' + hi + ' deals'); else budgets[k] = v;
  }
  const num = (k, lo, hi, def) => { const v = b[k] === undefined || b[k] === null ? def : b[k]; if (!isInt(v) || v < lo || v > hi) { p.push(k + ' must be a whole number ' + lo + '..' + hi); return def; } return v; };
  const threads = num('threads', 1, Math.min(isInt(max.threads) ? max.threads : MB.LIMITS.threads.max, MB.LIMITS.threads.max), DEFAULTS.threads);
  const memMiB = num('memMiB', MB.LIMITS.memMiB.min, isInt(max.memMiB) ? Math.min(max.memMiB, MB.LIMITS.memMiB.max) : MB.LIMITS.memMiB.max, Math.min(DEFAULTS.memMiB, isInt(max.memMiB) ? max.memMiB : DEFAULTS.memMiB));
  const timeoutMs = num('timeoutMs', MB.LIMITS.timeoutMs.min, isInt(max.timeoutMs) ? Math.min(max.timeoutMs, MB.LIMITS.timeoutMs.max) : MB.LIMITS.timeoutMs.max, Math.min(DEFAULTS.timeoutMs, isInt(max.timeoutMs) ? max.timeoutMs : DEFAULTS.timeoutMs));
  const evSamples = num('evSamples', A.BOUNDS.evSamples.min, isInt(max.evSamples) ? Math.min(max.evSamples, A.BOUNDS.evSamples.max) : A.BOUNDS.evSamples.max, mode === 'quick' ? QUICK.evSamples : Math.min(DEFAULTS.evSamples, isInt(max.evSamples) ? max.evSamples : DEFAULTS.evSamples));
  const chunkDeals = num('chunkDeals', MB.LIMITS.deals.min, MB.LIMITS.deals.max, DEFAULTS.chunkDeals);
  const streams = b.streams === undefined || b.streams === null ? DEFAULTS.streams : b.streams;
  if (!['shared', 'deal'].includes(streams)) p.push('streams must be shared or deal');
  const batchDeals = streams === 'deal' ? num('batchDeals', 1, 64, A.DEAL_BATCH_DEFAULT) : 1;
  if (streams !== 'deal' && b.batchDeals !== undefined && b.batchDeals !== null && b.batchDeals !== 1) p.push('batchDeals applies only with streams deal');
  if (chunkDeals % batchDeals !== 0) p.push('chunkDeals must be a multiple of batchDeals ' + batchDeals);
  const store = b.store === undefined ? DEFAULTS.store : b.store;
  if (!['persistent', 'scratch'].includes(store)) p.push('store must be persistent or scratch');
  const huFallback = b.huFallback === undefined ? DEFAULTS.huFallback : b.huFallback;
  if (!['refuse', 'mw-mccfr'].includes(huFallback)) p.push('huFallback must be refuse or mw-mccfr');
  const overrideRangeFallback = b.overrideRangeFallback === undefined ? false : b.overrideRangeFallback;
  if (typeof overrideRangeFallback !== 'boolean') p.push('overrideRangeFallback must be true or false');
  const hu = Object.assign({}, mode === 'quick' ? QUICK.hu : {}, isObj(b.hu) ? b.hu : {});
  if (b.hu !== undefined && !isObj(b.hu)) p.push('hu must be an object');
  const engineId = b.engineId === undefined || b.engineId === null || b.engineId === '' ? null : b.engineId;
  if (engineId !== null && !(typeof engineId === 'string' && /^[a-z0-9][a-z0-9.-]{0,63}$/.test(engineId))) p.push('engineId must be an engine id');
  const label = typeof b.label === 'string' ? b.label.slice(0, 120) : null;
  const run = { mode, budgets, threads, memMiB, timeoutMs, evSamples, chunkDeals, streams, batchDeals, store, huFallback, overrideRangeFallback, hu, engineId, label };
  // the linked analyzer's own checks (budgets, hu options, root street) on the options this run will use
  const nl = L.normaliseLinked(linkedOpts(run));
  if (!nl.ok) for (const x of nl.problems) if (!p.includes(x)) p.push(x);
  return { ok: p.length === 0, run, problems: p };
}
/** The linked-analyzer options of a run (mode preflop-rooted: root street preflop; else the decision's street). */
function linkedOpts(run) {
  const limits = { threads: run.threads, memMiB: run.memMiB, timeoutMs: run.timeoutMs, evSamples: run.evSamples };
  if (run.streams === 'deal') Object.assign(limits, { streams: 'deal', batchDeals: run.batchDeals });
  return { source: 'native', limits, budgets: Object.assign({}, run.budgets), rootStreet: run.mode === 'preflop-rooted' ? 'preflop' : 'auto', huFallback: run.huFallback,
    overrideRangeFallback: run.overrideRangeFallback, hu: Object.assign({ memMiB: DEFAULTS.huMemMiB }, run.hu) };
}

// ------------------------------------------------------------------------------------------------------------ convergence
const derived = (c, note) => Object.assign({}, c, { method: (c.method ? c.method + '; ' : '') + note });
/** analysis/quality.cjs checks applied to the figures a result records, and its classification. extra: {budgetPair:{freqB, freq2B, budget, budget2}}. */
function convergenceOf(r, extra) {
  const x = isObj(extra) ? extra : {}, checks = [];
  if (!isObj(r)) return null;
  const kind = isObj(r.source) ? r.source.kind : 'none', status = isObj(r.coverage) ? r.coverage.status : null;
  const q = isObj(r.coverage) && isObj(r.coverage.quality) ? r.coverage.quality : null;
  const det = isObj(r.source) && isObj(r.source.detail) ? r.source.detail : {};
  const acts = Array.isArray(r.actions) && r.actions.length ? r.actions : isObj(det.withheld) && Array.isArray(det.withheld.actions) ? det.withheld.actions : [];
  const dps = isObj(r.input) && isObj(r.input.decisionPoint) ? r.input.decisionPoint : {}, pot = fin(dps.potBB) && dps.potBB > 0 ? dps.potBB : null;
  const NR = (id, why) => ({ id, status: Q.STATUS.NOT_RUN, measured: null, threshold: null, unit: null, method: null, detail: why });
  const native = (kind === 'native-calculation' || isObj(det.withheld)) && q;
  if (native) {
    checks.push(q.rowFound === null || q.rowFound === undefined ? NR(Q.CHECKS.ROW_TRAINED, 'the result records no hero row') : derived(Q.checkRowTrained({ hands: { items: [{ i: 0, row: q.rowFound === true, key: { found: q.keyFound !== false }, average: acts.map((a) => a.frequency) }] } }, 0), 'from the result: coverage.quality.rowFound / keyFound and the hero frequencies (the stored average strategy)'));
    checks.push(q.visited === null || q.visited === undefined ? NR(Q.CHECKS.VISITS, 'the result records no visit flag') : derived(Q.checkVisits({ node: { visited: q.visited === true }, actions: [] }), 'from the result: coverage.quality.visited (the decision children are not recorded in a result: not checked here)'));
    if (q.evStatus === 'completed' && pot) checks.push(derived(Q.checkEvCi95({ ev: { status: 'completed', range: { method: q.evMethod === 'exact' ? 'exact' : 'sampled', ci95: acts.map((a) => REP.evInterval(a)).filter(Boolean) } } }, pot), q.evMethod === 'exact' ? 'from the result: exact EVs' : 'from the result: 95 % interval = EV +- 1.96 x the engine standard error'));
    else if (q.evStatus === 'completed' || q.evStatus === 'not-requested' || q.evStatus === 'not-run' || !q.evStatus) checks.push(NR(Q.CHECKS.EV_CI95, q.evStatus === 'completed' ? 'no pot in the result' : 'no EV in this result (' + (q.evStatus || 'none') + ')'));
    else checks.push({ id: Q.CHECKS.EV_CI95, status: Q.STATUS.FAIL, measured: null, threshold: null, unit: null, method: 'from the result: EV status', detail: 'the EV did not complete (status ' + q.evStatus + ')' });
    checks.push(fin(q.maxFallbackShare) ? derived(Q.checkContinuationFallback({ coverage: { maxActionFallbackShare: q.maxFallbackShare, influence: q.influence || null } }), 'from the result: coverage.quality.maxFallbackShare') : NR(Q.CHECKS.CONTINUATION_FALLBACK, 'no EV fallback share in the result'));
    const seats = [];
    for (const s of REP.stagesOf(r)) if (isObj(s.rangeMasses) && isObj(s.rangeFallbackShare)) for (const [seat, m] of Object.entries(s.rangeMasses)) if (fin(m) && fin(s.rangeFallbackShare[seat])) seats.push({ mass: m, uniformMass: m * s.rangeFallbackShare[seat], stage: s.index, seat });
    checks.push(seats.length ? derived(Q.checkRangeFallback(seats), 'from the result: linked stage range masses and fallback shares') : NR(Q.CHECKS.RANGE_FALLBACK, 'no linked stage ranges in this result (a preflop-rooted study has none)'));
    const hu = REP.stagesOf(r).find((s) => s.final && s.route === 'hu-dcfr');
    if (hu && fin(hu.exploitabilityPct)) {
      const c64 = isObj(hu.check64) ? hu.check64 : null;
      checks.push(derived(Q.checkHuExploitability(Q.exploitabilityFromDcfr({ exploitabilityPct: hu.exploitabilityPct, exploitabilityChips: hu.exploitabilityChipsBB }, c64, pot)), 'exploitability within the solved bet-size tree'));
    } else checks.push(NR(Q.CHECKS.HU_EXPLOITABILITY, 'no exact best response in this job (a DCFR stage, or --gain exact-hu, is needed)'));
    checks.push(NR(Q.CHECKS.SEED_STABILITY, 'one training seed in this job (tools/convergence-0370m65.cjs runs K seeds)'));
    if (isObj(x.budgetPair)) checks.push(Q.checkBudgetStability(x.budgetPair.freqB, x.budgetPair.freq2B, { budget: x.budgetPair.budget, budget2: x.budgetPair.budget2 }));
    else checks.push(NR(Q.CHECKS.BUDGET_STABILITY, 'needs a second result at twice the budget (compare budgets B and 2B)'));
    checks.push(NR(Q.CHECKS.MULTIWAY_DEVIATION_GAIN, 'no --gain sampled run in this job'));
  }
  const code = Array.isArray(r.errors) && r.errors.length && isObj(r.errors[0]) ? r.errors[0].code : null;
  const classification = Q.classify({ unsupported: kind === 'none' && status === 'unsupported' ? code || 'unsupported' : undefined, source: kind === 'precomputed-strategy' ? 'precomputed' : 'native', checks });
  return { basis: 'analysis/quality.cjs checks applied to the figures this result records (NOT RUN items are never counted as passed)', checks, classification,
    resultClassOfAnalyzer: r.resultClass || null, thresholds: Q.THRESHOLDS, gtoClaim: false, accuracyVerified: false };
}

// ------------------------------------------------------------------------------------------------------------ hardware advice
/** Package M (review findings S-R4, M1-R4): {engineRecommendation, recommendation} from the engine's --hardware answer (null for 5.35),
 *  the service computer's figures (Node os), the service maximum (cfg.maxLimits: threads, memMiB) and cfg.hardwareLimits
 *  ({maxThreads, memCapMiB}, at most the service maximum). recommendation.uncapped is the rule's advice before the limits, cappedBy names
 *  every limit that lowered it. Pure. */
function hardwareRecommendation(hardware, workbench, maxLimits, hardwareLimits, hardwareCode) {
  const hx = isObj(hardware) ? hardware : {}, wb = isObj(workbench) ? workbench : {}, mx = isObj(maxLimits) ? maxLimits : {}, hl = isObj(hardwareLimits) ? hardwareLimits : {};
  const rec = isObj(hx.recommended) ? hx.recommended : null;
  const pos = (v) => isInt(v) && v > 0;
  const lim = { maxThreads: Math.min(pos(mx.threads) ? mx.threads : Infinity, pos(hl.maxThreads) ? hl.maxThreads : Infinity), memCapMiB: Math.min(pos(mx.memMiB) ? mx.memMiB : Infinity, pos(hl.memCapMiB) ? hl.memCapMiB : Infinity) };
  const limitSource = { maxThreads: pos(hl.maxThreads) && (!pos(mx.threads) || hl.maxThreads < mx.threads) ? 'hardwareLimits.maxThreads' : 'service maximum threads', memCapMiB: pos(hl.memCapMiB) && (!pos(mx.memMiB) || hl.memCapMiB < mx.memMiB) ? 'hardwareLimits.memCapMiB' : 'service maximum memMiB' };
  const w = HWR.recommend({ logicalProcessors: pos(hx.logicalProcessors) ? hx.logicalProcessors : wb.logicalProcessors,
    availableMemoryMiB: fin(hx.availableMemoryMiB) ? hx.availableMemoryMiB : wb.freeMemoryMiB, engineMemoryMiB: rec && fin(rec.memoryMiB) ? rec.memoryMiB : undefined }, lim);
  return {
    engineRecommendation: rec ? Object.assign({}, rec, { basis: hx.basis || null }) : null,
    recommendation: { source: rec ? 'the Workbench measured rule on the engine --hardware figures (advice only; applied only when you press Apply)' : 'no engine recommendation (' + (hardwareCode || 'no engine') + '): the Workbench measured rule on this computer\'s figures (advice only)',
      threadsShared: w.threadsShared, threadsDeal: w.threadsDeal, batchDeals: w.batchDeals, memMiB: w.memMiB, cappedByService: w.cappedBy.length > 0, cappedBy: w.cappedBy.map((c) => c + ' (' + limitSource[c.split(' ')[0]] + ')'),
      uncapped: w.uncapped, limits: lim, limitSource, provisional: w.provisional, measured: w.measured, measuredSpeedup: w.measuredSpeedup, ruleVersion: w.ruleVersion, limitedBy: w.limitedBy, basis: w.basis } };
}

// ------------------------------------------------------------------------------------------------------------ jobs
function createJobs65(cfg) {
  const c = isObj(cfg) ? cfg : {};
  const root = path.resolve(c.root || A.APP_ROOT), mgr = c.engineManager, log = typeof c.log === 'function' ? c.log : () => {};
  const maxLimits = Object.assign({}, A.DEFAULTS.limits, isObj(c.maxLimits) ? c.maxLimits : {});
  const busy64 = typeof c.busy64 === 'function' ? c.busy64 : () => false;
  const dataDir = c.dataDir || (mgr && mgr.config ? mgr.config.dataDir : null);
  const workBase = path.join(c.workBase ? path.resolve(c.workBase) : MB.defaultWorkBase(), 'm65-jobs');
  const jobs = new Map(), hwCache = new Map();   // hwCache: engine identity key -> {at, value}
  const hwTtlMs = isInt(c.hardwareCacheMs) && c.hardwareCacheMs >= 0 ? c.hardwareCacheMs : 600000;
  const hwLimits = isObj(c.hardwareLimits) ? c.hardwareLimits : {};   // package M: {maxThreads, memCapMiB} for the recommendation (capped by maxLimits);
                                                                     // passed by analysis/service.cjs (cfg.hardwareLimits; CLI serve --hw-max-threads / --hw-mem-cap-mib)
  let current = null, seq = 0, store = null, runner = null, probing = false, storeOp = null;

  function persistent() {
    if (!store) { store = SS.createStore(dataDir ? { dir: path.join(path.resolve(dataDir), SS.STORE_DIR_NAME), appRoot: root } : { appRoot: root }); runner = TR.createRunner({ store, appRoot: root, heartbeatMs: 1000 }); }
    return { store, runner };
  }
  const resultsDir = () => (dataDir ? path.join(path.resolve(dataDir), RESULTS_DIR) : null);
  // a 6.5 job, a hardware probe (engine --hardware / --cuda-info) or a strategy database change (verify, prune, export, import: 0.37.0
  // M6.6) is running. A store change makes the service busy, so no run starts while a long verify / import / export hashes or copies.
  const busy = () => !!current || probing || !!storeOp;
  const busyWhat = () => (current ? '' : probing ? ' (a hardware probe)' : storeOp ? ' (a strategy database ' + storeOp + ')' : '');
  const mkdirPrivate = (d) => { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };

  // ---------------------------------------------------------------------------------------------------- engines
  async function engineFor(id) {
    if (!mgr) return { ok: false, code: 'engines-not-configured', message: 'No engine manager' };
    const v = id ? await mgr.verify(id) : await mgr.current({});
    return v && v.ok ? { ok: true, engine: v.engine } : { ok: false, code: (v && v.code) || 'engine-unknown', message: (v && v.message) || (v && v.reason) || 'engine not usable' };
  }
  function routesOf(e) {
    const r = (feats) => { const x = e.compatible(feats); return { ok: x.ok, missing: x.missing, code: x.ok ? null : x.code }; };
    return { 'preflop-mccfr': r(['train', 'node', 'ev', 'preflopRoot']), 'mw-mccfr-postflop': r(['train', 'node', 'ev', 'postflopRoot', 'weightedRanges']), 'hu-dcfr': r(['huSolver']) };
  }
  async function compatibilityList() {
    const l = await mgr.list(); if (!l.ok) return no(500, l.code || 'engine-list-failed', l.message || 'list failed');
    const out = [];
    for (const s of l.engines) {
      if (!s.usable) { out.push({ engineId: s.engineId, usable: false, code: s.code, reason: s.reason, engineVersion: s.engineVersion, build: s.build, status: s.status, label: s.label }); continue; }
      const v = s.devOverride ? null : await mgr.verify(s.engineId), e = v && v.ok ? v.engine : null;
      out.push({ engineId: s.engineId, usable: true, engineVersion: s.engineVersion, build: s.build, apiVersion: s.apiVersion, status: s.status, label: s.label, identityVerified: s.identityVerified,
        capabilitiesSource: s.capabilitiesSource, resultCompatibleWith: s.resultCompatibleWith, features: s.features, routes: e ? routesOf(e) : null,
        ranges: e ? (e.has('ranges') ? '--ranges (one state load)' : e.has('node') ? '--node per seat (fallback)' : 'none') : null,
        gpuTraining: e && isObj(e.capabilities.features) && isObj(e.capabilities.features.gpu) ? e.capabilities.features.gpu.training === true : false,
        active: isObj(l.current) && l.current.engineId === s.engineId });
    }
    return ok({ current: l.current, selection: l.selection, platform: l.platform, engines: out, rejected: l.rejected, usable: l.usable });
  }
  function gpuStatement(e, cuda) {
    const f = e && isObj(e.capabilities) && isObj(e.capabilities.features) ? e.capabilities.features : {};
    const training = isObj(f.gpu) && f.gpu.training === true;
    const detected = isObj(cuda) && cuda.available === true ? 'CUDA device ' + (cuda.name || '?') + ' detected' : 'no CUDA device detected' + (isObj(cuda) && cuda.reason ? ' (' + cuda.reason + ')' : isObj(cuda) && cuda.message ? ' (' + cuda.message + ')' : '');
    return { used: false, trainingOnGpu: training, cuda: cuda || null, text: 'not used: the calculation is CPU-only (training and EVs run on the CPU; the study spec says device cpu' + (training ? '' : '; the engine lists no GPU training') + '); ' + detected };
  }
  /** The cache key of an engine (its summary): a replaced program or manifest is another key. */
  const hwKey = (sm) => (isObj(sm) ? [sm.engineId, sm.build, sm.programSha256, sm.manifestSha256].join('|') : null);
  function hwGet(key) {
    const h = key ? hwCache.get(key) : null;
    if (!h) return null;
    if (Date.now() - h.at >= hwTtlMs) { hwCache.delete(key); return null; }   // hardwareCacheMs 0: never kept
    return h;
  }
  async function hardware(engineId, opts) {
    const o = isObj(opts) ? opts : {};
    // checked before anything (the engine verification may run the program too); no await between this check and probing = true:
    // two probes, or a probe and a run, never overlap. While a run is active even a kept result is refused (409).
    if (busy() || busy64()) return no(409, 'busy', 'An analysis, another hardware probe or a strategy database change' + busyWhat() + ' is running: the hardware is probed when it has ended (one engine run at a time)');
    probing = true;
    try {
      const en = await engineFor(engineId), key = en.ok ? hwKey(en.engine.summary()) : null;
      const hit = o.refresh ? null : hwGet(key);
      if (hit) return ok(Object.assign({}, hit.value, { cached: true, cachedAgeMs: Date.now() - hit.at, cacheMs: hwTtlMs }));
      const tot = Math.round(os.totalmem() / 1048576), free = Math.round(os.freemem() / 1048576);
      const out = { engineId: en.ok ? en.engine.engineId : engineId, engineVersion: en.ok ? en.engine.engineVersion : null, engineCode: en.ok ? null : en.code,
        workbench: { logicalProcessors: (os.cpus() || []).length, totalMemoryMiB: tot, freeMemoryMiB: free, source: 'the analysis service computer (Node.js os module), not the engine' },
        hardware: null, hardwareCode: null, hardwareMessage: null, gpu: null, recommendation: null, serviceMaximum: { threads: maxLimits.threads, memMiB: maxLimits.memMiB } };
      if (en.ok) {
        const h = await mgr.hardware(en.engine.engineId);
        if (h.ok) out.hardware = h.hardware; else { out.hardwareCode = h.code; out.hardwareMessage = h.message; }
        const b = en.engine.bridge({ workBase: mkdirPrivate(path.join(workBase, 'probe')), appRoot: root });
        const cu = await b.cudaInfo({});
        out.gpu = gpuStatement(en.engine, cu.ok ? cu.info : { available: false, message: cu.message, code: cu.code });
      }
      // package M (review finding S-R4): the recommendation is the Workbench's MEASURED rule (analysis/hardware-rule-0370m65.cjs) applied to
      // the engine's --hardware figures (else to this computer's), under the configurable limits (cfg.hardwareLimits, never above the
      // service maximum). The engine's own heuristic suggestion is kept beside it (engineRecommendation). Advice only: nothing is applied.
      Object.assign(out, hardwareRecommendation(out.hardware, out.workbench, maxLimits, hwLimits, out.hardwareCode));
      out.probedAt = new Date().toISOString();
      if (key) hwCache.set(key, { at: Date.now(), value: out });
      return ok(Object.assign({}, out, { cached: false, cacheMs: hwTtlMs }));
    } finally { probing = false; }
  }

  // ---------------------------------------------------------------------------------------------------- job views
  function jobView(j, full) {
    const pr = j.progress;
    const v = { id: j.id, state: j.state, phase: j.phase, mode: j.run.mode, label: j.run.label, createdAt: j.createdAt, finishedAt: j.finishedAt, engine: j.engine, engineIdAsked: j.run.engineId,
      decision: j.decision, request: Object.assign({}, j.run), store: { mode: j.run.store, dir: j.storeDir },
      progress: { phase: j.phase, stage: pr.stage, message: pr.message, dealsCompleted: pr.dealsCompleted, run: pr.run, elapsedMs: Math.round(j.elapsedMs + (j.t0 ? nowMs() - j.t0 : 0)),
        threadsRequested: j.run.threads, threadsUsed: pr.threadsUsed, memMiB: j.run.memMiB, peakRssMiB: pr.peakRssMiB, cpuBusyShare: pr.cpuBusyShare, cpuBusyMax: pr.cpuBusyMax,
        freeMemoryMiB: pr.freeMemoryMiB, totalMemoryMiB: pr.totalMemoryMiB, serviceRssMiB: pr.serviceRssMiB, pauseRequested: !!j.pauseRequested, pauseOutcome: j.pauseOutcome || null, sessions: j.sessions,
        hu: j.state === 'running' && isObj(pr.hu) ? Object.assign({}, pr.hu, { elapsedMs: Math.max(0, Math.round(j.elapsedMs + (j.t0 ? nowMs() - j.t0 : 0)) - pr.hu.startedAtMs) }) : null },   // 0.37.0 Milestone 6.6 (package U)
      trainings: j.trainings.slice(), pausedRuns: Object.values(j.runIds), events: j.events.slice(-40), error: j.error, gpu: j.gpu,
      summary: j.result ? R.summary(j.result) : null, resultClass: j.result ? j.result.resultClass || null : null };
    if (j.result) { v.strategySource = REP.strategySource(j.result, { origin: 'job', job: { trainings: j.trainings } }); v.convergence = j.convergence; v.limitations = REP.limitations(j.result, { convergence: j.convergence, gpu: j.gpu }); }
    if (full) v.result = j.result;
    return v;
  }
  const event = (j, stage, message) => { j.events.push({ stage, message: String(message || '').slice(0, 400), atMs: Math.round(j.elapsedMs + (j.t0 ? nowMs() - j.t0 : 0)) }); if (j.events.length > 300) j.events.shift(); };

  // ---------------------------------------------------------------------------------------------------- training through the runner
  /** The stored state of (specText, deals) for this job: a store hit, or a checkpointed training (resumed when paused before). */
  async function obtain(j, q) {
    const S = j.store, specKey = sha256(q.specText) + '-' + q.deals;
    const look = await S.lookup({ specText: q.specText, deals: q.deals, engine: q.engine });
    if (look.ok) {
      if (!j.trainings.some((t) => t.key === look.key)) j.trainings.push({ key: look.key, how: look.origin === 'imported' ? 'store-imported' : 'store-hit', deals: q.deals, stateSha256: look.entry.stateSha256, entryBuild: look.entry.keyFields.engineBuild });
      return { ok: true, key: look.key, entry: look.entry, statePath: look.statePath, release: look.release };
    }
    if (j.stopReason) return { ok: false, code: 'job-' + j.stopReason, message: 'the job is stopping' };
    if (j.pauseRequested) { j.stopReason = 'pause'; event(j, 'pause', 'paused before the next training (no chunk was running)'); j.ac.abort(); return { ok: false, code: 'job-paused', message: 'paused' }; }
    const R2 = j.runner;
    const onProgress = (ev) => {
      const prevDone = j.progress.runDone === undefined ? ev.dealsDone : j.progress.runDone;
      if (ev.event === 'chunk' && ev.dealsDone > prevDone) j.progress.dealsCompleted += ev.dealsDone - prevDone;
      if (ev.event === 'chunk' || ev.event === 'start') j.progress.runDone = ev.dealsDone;
      j.progress.run = { runId: ev.runId, event: ev.event, dealsDone: ev.dealsDone, dealsTarget: ev.dealsTarget, chunkIndex: ev.chunkIndex, chunkCount: ev.chunkCount, chunkDeals: ev.chunkDeals, dealsPerSecond: ev.dealsPerSecond, elapsedMs: ev.elapsedMs };
      if (fin(ev.peakRssMiB)) j.progress.peakRssMiB = ev.peakRssMiB; if (fin(ev.threadsUsed)) j.progress.threadsUsed = ev.threadsUsed;
      if (ev.event !== 'heartbeat') event(j, 'run', ev.event + ' ' + ev.dealsDone + '/' + ev.dealsTarget + ' deals (chunk ' + ev.chunkIndex + '/' + ev.chunkCount + ')');
    };
    let h, how;
    const paused = j.runIds[specKey];
    if (paused) { h = await R2.resume(paused, { engine: q.engine, onProgress, threads: j.run.threads, memMiB: j.run.memMiB, timeoutMs: j.run.timeoutMs }); how = 'continued'; }
    else { h = await R2.start({ engine: q.engine, specText: q.specText, deals: q.deals, chunkDeals: j.run.chunkDeals, threads: j.run.threads, memMiB: j.run.memMiB, timeoutMs: j.run.timeoutMs, fromEntry: 'auto', onProgress, upstream: j.trainings.map((t) => t.key).filter(Boolean) }); how = 'trained'; }
    if (!h || !h.ok) { j.failure = { code: (h && h.code) || 'run-failed', message: (h && h.message) || 'the training run did not start' }; j.ac.abort(); return { ok: false, code: j.failure.code, message: j.failure.message }; }
    j.runIds[specKey] = h.runId; j.progress.runDone = undefined; j.currentRun = h;
    if (j.stopReason === 'cancel') h.cancel(); else if (j.pauseRequested) h.pause();
    const t0 = nowMs(), rep = await h.done;
    j.currentRun = null;
    if (rep.status === 'paused') { j.stopReason = j.stopReason || 'pause'; event(j, 'pause', 'paused at the chunk boundary after ' + rep.dealsDone + ' of ' + rep.dealsTarget + ' deals; checkpoint kept'); j.ac.abort(); return { ok: false, code: 'job-paused', message: 'paused' }; }
    delete j.runIds[specKey];
    if (rep.status === 'cancelled') { j.ac.abort(); return { ok: false, code: 'job-cancelled', message: 'cancelled' }; }
    if (rep.status !== 'completed') { j.failure = { code: rep.code || 'run-failed', message: rep.message || 'the training failed' }; j.ac.abort(); return { ok: false, code: j.failure.code, message: j.failure.message }; }
    const last = rep.chunks.length ? rep.chunks[rep.chunks.length - 1] : {}, fromStore = rep.chunks.length && rep.chunks[0].totalDeals - rep.chunks[0].deals > 0 && !paused ? rep.chunks[0].totalDeals - rep.chunks[0].deals : 0;
    j.trainings.push({ key: rep.key, how: paused ? 'continued' : fromStore ? 'resumed' : how, deals: rep.dealsDone, chunks: rep.chunks.length, runId: rep.runId, stateSha256: rep.stateSha256, threadsRequested: j.run.threads, threadsUsed: last.threadsUsed === undefined ? null : last.threadsUsed,
      peakRssMiB: Math.max(0, ...rep.chunks.map((x) => x.peakRssMiB || 0)) || null, ms: Math.round(nowMs() - t0), resumedFromStoredDeals: rep.chunks.length && rep.chunks[0].totalDeals - rep.chunks[0].deals > 0 ? rep.chunks[0].totalDeals - rep.chunks[0].deals : 0 });
    const g = await S.lookup({ specText: q.specText, deals: q.deals, engine: q.engine });
    if (!g.ok) { j.failure = { code: g.code, message: 'the trained state is not in the store: ' + g.message }; j.ac.abort(); return { ok: false, code: g.code, message: g.message }; }
    return { ok: true, key: g.key, entry: g.entry, statePath: g.statePath, release: g.release };
  }
  /** The linked analyzer's store hook: every MCCFR stage state comes from obtain() (store hit, or a checkpointed training). */
  function hookOf(j) {
    const base = SS.analysisHook(j.store, { resume: false });
    return Object.freeze({
      store: j.store,
      async get(q) { const o = await obtain(j, q); if (!o.ok) return o; o.release(); return base.get(q); },
      async put(q) { return base.put(q); },
    });
  }
  /** Preflop root: the 6.4 path trains inside analysis/analyzer.cjs; the state is obtained here and placed into the job's state cache. */
  async function pretrainPreflop(j, engine, rec, dp) {
    const o = linkedOpts(j.run), rq = A.normaliseRequest({ source: 'native', limits: Object.assign({}, o.limits, { deals: o.budgets.preflop }) });
    if (!rq.ok) return;
    const tr = T5.translate(dp, A.translateOpts(rq.request));
    if (!tr.ok) return;   // the analyzer refuses with the translator's code
    const specText = JSON.stringify(tr.spec), deals = rq.request.limits.deals;
    j.phase = 'train'; j.progress.stage = 'stage 0 (preflop)';
    const g = await obtain(j, { specText, deals, engine });
    if (!g.ok) return;
    try {
      const cache = A.createStateCache({ dir: j.dirs.cache, appRoot: root }), tmp = path.join(j.dirs.work, 'inject-' + rnd() + '.state'), e = g.entry, t = e.train || {}, b = e.keyFields.engineBuild;
      fs.copyFileSync(g.statePath, tmp);
      const st = { streams: e.keyFields.actionStreams === 'deal' ? 'deal' : 'shared', batchDeals: e.keyFields.batchDeals, engineBuild: b };
      const p = cache.put(sha256(specText), deals, tmp, { stateSha256: e.stateSha256, stateBytes: e.stateBytes, build: b,
        train: { totalDeals: e.keyFields.deals, iterations: t.totalIterations === undefined ? null : t.totalIterations, streams: st.streams, batchDeals: st.batchDeals, threadsRequested: t.threadsRequested === undefined ? null : t.threadsRequested,
          threadsUsed: t.threadsUsed === undefined ? null : t.threadsUsed, wallSeconds: t.wallSeconds === undefined ? null : t.wallSeconds, peakRssMiB: t.peakRssMiB === undefined ? null : t.peakRssMiB, rows: t.rows, states: t.states, tableMiB: t.tableMiB },
        trainedBy: Object.assign({}, e.engine || {}, { build: b }) }, st);
      if (!p.ok) event(j, 'store', 'the stored state could not be placed into the job cache: ' + p.message);
    } finally { g.release(); }
  }

  async function runSession(j) {
    j.t0 = nowMs(); j.state = 'running'; j.phase = 'starting'; j.sessions++; j.ac = new AbortController(); j.stopReason = null; j.failure = null; j.pauseRequested = false; j.pauseOutcome = null;
    let last = cpuSample();
    const tick = () => {
      const s = cpuSample(), b = busyShare(last, s); last = s;
      if (fin(b)) { j.progress.cpuBusyShare = b; j.progress.cpuBusyMax = Math.max(j.progress.cpuBusyMax || 0, b); }
      j.progress.freeMemoryMiB = Math.round(os.freemem() / 1048576); j.progress.totalMemoryMiB = Math.round(os.totalmem() / 1048576); j.progress.serviceRssMiB = Math.round(process.memoryUsage().rss / 1048576);
    };
    const timer = setInterval(tick, 1000); if (timer.unref) timer.unref(); tick();
    let la = null;
    try {
      const en = await engineFor(j.engineIdFixed || j.run.engineId);
      if (!en.ok) { j.error = { code: en.code, message: en.message }; j.state = 'failed'; return; }
      const engine = en.engine; j.engineIdFixed = engine.engineId; j.engine = engine.summary();
      const hw = hwGet(hwKey(j.engine)); j.hardware = hw ? hw.value : null;   // the probe of this engine identity, when fresh
      j.gpu = gpuStatement(engine, j.hardware && j.hardware.gpu ? j.hardware.gpu.cuda : null);
      if (!j.store) {
        if (j.run.store === 'persistent') { const p = persistent(); j.store = p.store; j.runner = p.runner; }
        else { j.store = SS.createStore({ dir: path.join(j.dirs.base, 'store'), appRoot: root }); j.runner = TR.createRunner({ store: j.store, appRoot: root, heartbeatMs: 1000 }); }
        const e = j.store.ensure(); if (!e.ok) { j.error = { code: e.code, message: e.message }; j.state = 'failed'; return; }
        j.storeDir = j.store.dir;
      }
      const pr = A.parseRecord(j.record); if (!pr.ok) { j.error = { code: 'invalid-record', message: pr.message }; j.state = 'failed'; return; }
      const rec = pr.record, dp = HR.decisionPoint(rec, j.k);
      const o = linkedOpts(j.run);
      const Rs = o.rootStreet === 'preflop' ? 'preflop' : dp.ok ? dp.street : null;
      if (dp.ok && Rs === 'preflop') await pretrainPreflop(j, engine, rec, dp);
      if (j.stopReason || j.failure) return;
      la = L.createLinkedAnalyzer({ engine, root, workBase: j.dirs.work, cache: true, cacheDir: j.dirs.cache, tool: TOOL });
      const res = await la.analyze(rec, j.k, Object.assign({}, o, { store: hookOf(j), signal: j.ac.signal, tool: TOOL,
        onProgress: (p) => { j.phase = p.stage; j.progress.stage = p.stage; j.progress.message = p.message; if (p.stage !== 'train') event(j, p.stage, p.message);
          // 0.37.0 Milestone 6.6 (package U): the heads-up solve limit and its time model while the solve runs (the panel's ETA); cleared after it
          if (isObj(p.detail) && isObj(p.detail.hu)) j.progress.hu = Object.assign({}, p.detail.hu, { startedAtMs: Math.round(j.elapsedMs + (j.t0 ? nowMs() - j.t0 : 0)) }); else if (p.stage !== 'hu-solve') j.progress.hu = null; } }));
      if (j.stopReason === 'pause') return;
      j.result = res;
      j.convergence = convergenceOf(res);
      if (j.stopReason === 'cancel') return;
      if (j.failure) { j.error = j.failure; return; }
      j.state = 'done';
    } catch (e) { j.error = { code: 'service-error', message: msgOf(e) }; j.state = 'failed'; }
    finally {
      clearInterval(timer); tick();
      if (la) la.close();
      j.elapsedMs += nowMs() - j.t0; j.t0 = 0;
      if (j.stopReason === 'pause') { j.state = 'paused'; j.phase = 'paused'; }
      else if (j.stopReason === 'cancel') { j.state = 'cancelled'; j.phase = 'cancelled'; }
      else if (j.failure && j.state === 'running') { j.state = 'failed'; j.error = j.failure; }
      if (j.state !== 'paused') finishJob(j);
      if (current === j) current = null;
      log('6.5 job ' + j.id + ' ' + j.state);
    }
  }
  function finishJob(j) {
    j.finishedAt = new Date().toISOString(); j.phase = j.state;
    if (j.pauseRequested) { j.pauseRequested = false; j.pauseOutcome = 'not applied: the job ' + j.state + ' before another training chunk boundary'; event(j, 'pause', 'the pause request was not applied: the job ' + j.state + ' with no further training'); }
    // a cancelled job's paused runs are removed (their partial checkpoints); the scratch store and the job cache go with the job folder
    for (const id of Object.values(j.runIds)) { try { j.runner && j.runner.discard(id); } catch (e) { /* gone */ } }
    j.runIds = {};
    try { fs.rmSync(j.dirs.base, { recursive: true, force: true }); } catch (e) { /* gone */ }
  }

  function startRun(body) {
    if (busy() || busy64()) return no(409, 'busy', 'Another analysis' + busyWhat() + ' is running (one engine run at a time)', { runId: current ? current.id : null });
    if (!mgr) return no(404, 'engines-not-configured', 'This service runs without the engine manager');
    if (!isObj(body)) return no(400, 'invalid-request', 'The body must be a JSON object');
    const k = body.actionIndex;
    if (!isInt(k) || k < 0) return no(400, 'invalid-request', 'actionIndex must be a whole number >= 0');
    if (!(isObj(body.record) || typeof body.record === 'string')) return no(400, 'invalid-request', 'record must be a recorded hand object or one JSON line');
    const pr = A.parseRecord(body.record); if (!pr.ok) return no(400, 'invalid-record', pr.message);
    const v = RH.validate(pr.record); if (!v.ok) return no(400, 'invalid-record', 'The record does not validate: ' + v.errors.slice(0, 3).map((e) => e.code).join(', '));
    const dp = HR.decisionPoint(pr.record, k); if (!dp.ok) return no(400, 'invalid-decision-point', 'The decision point cannot be reconstructed: ' + (dp.problems || []).slice(0, 3).map((p) => p.code).join(', '));
    const nr = normaliseRun(body, maxLimits); if (!nr.ok) return no(400, 'invalid-request', nr.problems.join('; '), { problems: nr.problems, maximum: maxLimits });
    const id = 'run-' + (++seq) + '-' + rnd(), base = path.join(workBase, id);
    try { mkdirPrivate(path.join(base, 'work')); mkdirPrivate(path.join(base, 'cache')); } catch (e) { return no(500, 'workdir-failed', 'Cannot create the job folder: ' + msgOf(e)); }
    const j = { id, state: 'running', phase: 'queued', run: nr.run, record: pr.record, k, createdAt: new Date().toISOString(), finishedAt: null, engine: null, engineIdFixed: null,
      decision: { recordKey: RH.recordKey(pr.record), actionIndex: k, street: dp.street, hero: { position: dp.hero.position, seat: dp.hero.seat, cards: dp.hero.cards.slice() }, potBB: dp.bb.pot },
      dirs: { base, work: path.join(base, 'work'), cache: path.join(base, 'cache') }, store: null, runner: null, storeDir: null, runIds: {}, trainings: [], events: [], sessions: 0,
      progress: { stage: null, message: null, dealsCompleted: 0, run: null, threadsUsed: null, peakRssMiB: null, cpuBusyShare: null, cpuBusyMax: null }, elapsedMs: 0, t0: 0,
      result: null, convergence: null, error: null, gpu: null, ac: new AbortController() };
    jobs.set(id, j); current = j;
    while (jobs.size > 30) { const old = [...jobs.values()].find((x) => x !== current && x.state !== 'paused'); if (!old) break; jobs.delete(old.id); }
    log('6.5 job ' + id + ' started (' + nr.run.mode + ', action ' + k + ')');
    Promise.resolve().then(() => runSession(j));
    return ok({ runId: id, state: 'running', job: 'api/analysis/runs/' + id }, 202);
  }
  function control(j, what) {
    if (what === 'pause') {
      if (j.state !== 'running') return no(409, 'job-not-running', 'The job is ' + j.state);
      j.pauseRequested = true; if (j.currentRun) j.currentRun.pause();
      // a pause takes effect only at a training chunk boundary: with no training running it waits for the next training of the job;
      // when none remains the job finishes and the request is reported as not applied (finishJob)
      const note = j.currentRun ? 'the training stops at its next chunk boundary and keeps its checkpoint' : 'no training is running now (phase ' + j.phase + '): the job pauses before its next training, or finishes if none remains';
      event(j, 'pause', 'pause requested: ' + note);
      return ok({ runId: j.id, state: 'pausing', trainingRunning: !!j.currentRun, note }, 202);
    }
    if (what === 'resume') {
      if (j.state !== 'paused') return no(409, 'job-not-paused', 'The job is ' + j.state);
      if (busy() || busy64()) return no(409, 'busy', 'Another analysis' + busyWhat() + ' is running (one engine run at a time)');
      current = j; event(j, 'resume', 'resumed from the last complete chunk');
      Promise.resolve().then(() => runSession(j));
      return ok({ runId: j.id, state: 'running' }, 202);
    }
    if (what === 'cancel') {
      if (j.state === 'paused') { j.state = 'cancelled'; event(j, 'cancel', 'cancelled while paused: the partial run is removed'); finishJob(j); return ok({ runId: j.id, state: 'cancelled' }); }
      if (j.state !== 'running') return no(409, 'job-finished', 'The job has already ended (' + j.state + ')');
      j.stopReason = 'cancel'; if (j.currentRun) j.currentRun.cancel(); j.ac.abort();
      event(j, 'cancel', 'cancel requested: the running solver process is killed');
      return ok({ runId: j.id, state: 'cancelling' }, 202);
    }
    return no(404, 'not-found', 'Unknown run action');
  }

  // ---------------------------------------------------------------------------------------------------- saved results
  function savedFile(id) { const d = resultsDir(); return d && ID.test(String(id)) ? path.join(d, id + '.json') : null; }
  function readSaved(id) { const f = savedFile(id); if (!f) return null; try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return isObj(v) && v.format === SAVED_FORMAT ? v : null; } catch (e) { return null; } }
  function listSaved() {
    const d = resultsDir(); let names = []; try { names = fs.readdirSync(d).filter((n) => /^[A-Za-z0-9-]{1,64}\.json$/.test(n)); } catch (e) { /* none */ }
    return names.map((n) => readSaved(n.slice(0, -5))).filter(Boolean).map((s) => ({ id: s.id, savedAt: s.savedAt, decision: s.decision, engine: s.engine, mode: s.job ? s.job.mode : null, resultClass: s.result ? s.result.resultClass || null : null,
      sourceKind: s.result && s.result.source ? s.result.source.kind : null, storeKeys: s.storeKeys })).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }
  function saveResult(body) {
    const j = isObj(body) && typeof body.runId === 'string' ? jobs.get(body.runId) : null;
    if (!j || !j.result) return no(404, 'unknown-run', 'No finished run with a result: ' + (isObj(body) ? body.runId : ''));
    const d = resultsDir(); if (!d) return no(409, 'store-data-dir-refused', 'No user data dir for saved results');
    const id = 'res-' + new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14) + '-' + rnd();
    const doc = { format: SAVED_FORMAT, version: 1, id, savedAt: new Date().toISOString(), decision: j.decision, engine: j.engine, job: jobView(j, false), result: j.result, convergence: j.convergence,
      storeKeys: j.run.store === 'persistent' ? j.trainings.map((t) => t.key).filter(Boolean) : [], storeDir: j.run.store === 'persistent' ? j.storeDir : null, gtoClaim: false, accuracyVerified: false };
    try { mkdirPrivate(d); const f = savedFile(id), tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(doc, null, 1) + '\n', { mode: 0o600 }); fs.renameSync(tmp, f); return ok({ id, file: f, storeKeys: doc.storeKeys }); }
    catch (e) { return no(500, 'save-failed', 'Cannot save the result: ' + msgOf(e)); }
  }
  async function loadSaved(id) {
    const s = readSaved(id); if (!s) return no(404, 'unknown-result', 'No saved result ' + id);
    const checks = [];
    if (s.storeKeys.length) {
      const { store: S } = persistent();
      for (const k of s.storeKeys) { const g = await S.get(k, { lease: false }); checks.push({ key: k, ok: !!g.ok, code: g.ok ? null : g.code, message: g.ok ? 'present; state SHA-256 checked' : g.message, stateSha256: g.ok ? g.entry.stateSha256 : null, origin: g.ok ? g.origin : null }); }
    }
    return ok({ saved: s, storeChecks: checks });
  }
  async function storeView() {
    const { store: S } = persistent(), l = S.list();
    return ok({ persistent: l.ok ? { dir: l.dir, limits: l.limits, entries: l.entries.map((e) => ({ key: e.key, deals: e.keyFields ? e.keyFields.deals : null, build: e.keyFields ? e.keyFields.engineBuild : null, actionStreams: e.keyFields ? e.keyFields.actionStreams : null,
      bytes: e.bytes, origin: e.origin || 'trained', lastUsed: e.lastUsed, inUse: e.inUse })), totalBytes: l.totalBytes, runs: l.runs } : { code: l.code, message: l.message }, results: listSaved(), resultsDir: resultsDir() });
  }

  // ---------------------------------------------------------------------------------------------------- strategy database (0.37.0 Milestone 6.6, package U)
  // The page of the panel: verify, prune, export, import and compare of the PERSISTENT store (analysis/strategy-store.cjs; the store's own
  // rules apply: a state that fails its SHA-256 check is removed unless in use, an import is verified completely before anything is copied,
  // an export verifies every entry first). Every change is refused while an engine run is active (one engine run at a time), and makes
  // the service busy while it runs (no run, probe or other change starts meanwhile). Compare only reads (store get readOnly).
  const KEY = /^[0-9a-f]{64}$/;
  const keysOf = (b) => (isObj(b) && b.keys !== undefined ? b.keys : []);
  const badKeys = (k) => !Array.isArray(k) || k.length > 1000 || k.some((x) => typeof x !== 'string' || !KEY.test(x));
  const exportsDir = () => (dataDir ? path.join(path.resolve(dataDir), 'strategy-exports') : null);
  async function activeEngine() { try { const en = await engineFor(null); return en.ok ? en.engine : null; } catch (e) { return null; } }
  const busyNo = () => no(409, 'busy', 'An analysis, a hardware probe or another strategy database change' + busyWhat() + ' is running: the strategy database is changed when it has ended (one engine run at a time)');
  /** Runs a store change with the service busy (storeOp set synchronously right after the busy check: no await in between). */
  async function asStoreOp(what, fn) {
    if (busy() || busy64()) return busyNo();
    storeOp = what;
    try { return await fn(); } finally { storeOp = null; }
  }
  function storeVerify(b) { return asStoreOp('verify', () => storeVerifyNow(b)); }
  async function storeVerifyNow(b) {
    const keys = keysOf(b); if (badKeys(keys)) return no(400, 'store-bad-request', 'keys must be a list of 64-hex-digit state keys (empty: every entry)');
    const r = await persistent().store.verify({ keys });
    return r.code && r.ok === false && !Array.isArray(r.good) ? no(500, r.code, r.message) : ok({ verify: r });
  }
  function storePrune(b) { return asStoreOp('prune', () => storePruneNow(b)); }
  async function storePruneNow(b) {
    const x = isObj(b) ? b : {}, keys = keysOf(x), o = {};
    if (badKeys(keys)) return no(400, 'store-bad-request', 'keys must be a list of 64-hex-digit state keys');
    for (const k of ['maxBytes', 'maxEntries']) if (x[k] !== undefined && x[k] !== null) { if (!isInt(x[k]) || x[k] < 1) return no(400, 'store-bad-request', k + ' must be a whole number >= 1'); o[k] = x[k]; }
    if (x.incompatibleWithActive !== undefined && typeof x.incompatibleWithActive !== 'boolean') return no(400, 'store-bad-request', 'incompatibleWithActive must be true or false');
    if (keys.length) o.keys = keys;
    if (x.incompatibleWithActive === true) { const e = await activeEngine(); if (!e) return no(409, 'engine-none-usable', 'No active engine: entries cannot be judged incompatible'); o.incompatibleWith = [e]; }
    if (!o.keys && !o.incompatibleWith && o.maxBytes === undefined && o.maxEntries === undefined) return no(400, 'store-bad-request', 'Name what to prune: keys, incompatibleWithActive, maxBytes or maxEntries');
    const r = persistent().store.prune(o);
    return r.ok ? ok({ prune: r }) : no(500, r.code, r.message);
  }
  function storeExport(b) { return asStoreOp('export', () => storeExportNow(b)); }
  async function storeExportNow(b) {
    const x = isObj(b) ? b : {}, keys = keysOf(x), d = exportsDir();
    if (!d) return no(409, 'store-data-dir-refused', 'No user data dir for exports');
    if (typeof x.name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(x.name)) return no(400, 'store-bad-request', 'name must be 1-64 letters, digits, dot, dash or underscore');
    if (badKeys(keys)) return no(400, 'store-bad-request', 'keys must be a list of 64-hex-digit state keys (empty: every entry)');
    try { mkdirPrivate(d); } catch (e) { return no(500, 'store-io-error', 'Cannot create the export folder: ' + msgOf(e)); }
    const r = await persistent().store.exportBundle(path.join(d, x.name + SS.FILES.bundleExt), { keys });
    return r.ok ? ok({ export: r }) : no(r.code === 'bundle-exists' ? 409 : r.code === 'store-bad-request' ? 400 : 500, r.code, r.message, { key: r.key || null });
  }
  function storeImport(b) { return asStoreOp('import', () => storeImportNow(b)); }
  async function storeImportNow(b) {
    const x = isObj(b) ? b : {};
    if (typeof x.bundle !== 'string' || !path.isAbsolute(x.bundle) || !x.bundle.endsWith(SS.FILES.bundleExt)) return no(400, 'store-bad-request', 'bundle must be the absolute path of a folder ending ' + SS.FILES.bundleExt + ' on the service computer');
    if (x.all !== undefined && typeof x.all !== 'boolean') return no(400, 'store-bad-request', 'all must be true or false');
    const e = await activeEngine();
    // with no active engine nothing can be judged reusable: refused unless 'import all' is asked for (then every build is imported, and
    // lookups stay gated by build, so nothing is reused wrongly)
    if (!e && x.all !== true) return no(409, 'engine-none-usable', 'No active engine: the states cannot be judged reusable. Tick "also states the active engine cannot reuse" to import every state anyway.');
    const r = await persistent().store.importBundle(x.bundle, e ? { engine: e, all: x.all === true } : {});
    return r.ok ? ok({ import: Object.assign(r, { engineJudged: e ? e.engineId : null }) }) : no(r.code === 'bundle-invalid' ? 400 : r.code === 'store-bad-request' ? 400 : 500, r.code, r.message, { problems: r.problems || null });
  }
  async function storeCompare(b) {
    const x = isObj(b) ? b : {};
    if (typeof x.a !== 'string' || typeof x.b !== 'string' || !KEY.test(x.a) || !KEY.test(x.b)) return no(400, 'store-bad-request', 'a and b must be 64-hex-digit state keys');
    const S = persistent().store, e = await activeEngine();
    // 0.37.0 Milestone 6.6 (package P): the comparison is the store's own read-only API (analysis/strategy-store.cjs compare: a peek, no
    // lease, no lastUsed / LRU update, a failing entry is NOT removed); it adds the training histories and the relation of the two states
    const c = await S.compare(x.a, x.b, { engine: e || undefined });
    if (!c.ok) return no(400, c.code || 'store-bad-request', c.message);
    for (const s of [c.a, c.b]) if (s.ok) s.reusableByActive = e ? s.reusableByEngine : null;
    delete c.ok;
    return ok({ compare: Object.assign(c, { activeEngine: e ? e.engineId : null }) });
  }
  // ---------------------------------------------------------------------------------------------------- compare and report
  async function resultOf(ref) {
    if (!isObj(ref)) return null;
    if (typeof ref.runId === 'string') { const j = jobs.get(ref.runId); return j && j.result ? { result: j.result, label: (j.engine ? j.engine.engineId : '?') + ' / ' + budgetText(j.result), job: j } : null; }
    if (typeof ref.savedId === 'string') { const s = readSaved(ref.savedId); return s ? { result: s.result, label: (s.engine ? s.engine.engineId : '?') + ' / saved ' + s.id, saved: s } : null; }
    return null;
  }
  const budgetText = (r) => REP.budgetsOf(r).map((s) => s.street + ' ' + (s.budget === null || s.budget === undefined ? s.route : s.budget)).join(', ') || 'no stage';
  async function compare(body) {
    const a = await resultOf(isObj(body) ? body.a : null), b = await resultOf(isObj(body) ? body.b : null);
    if (!a || !b) return no(404, 'unknown-result', 'compare needs two finished runs or saved results ({a:{runId|savedId}, b:{...}})');
    const cmp = REP.compareResults(a.result, b.result, [a.label, b.label]);
    // budget stability (analysis/quality.cjs): the same engine and route, every stage budget of B exactly twice that of A (or the reverse)
    let budgetCheck = null;
    const ba = REP.budgetsOf(a.result), bb = REP.budgetsOf(b.result);
    const sameEngine = cmp.sides[0].engine.build === cmp.sides[1].engine.build, twice = (x, y) => x.length && x.length === y.length && x.every((s, i) => fin(s.budget) && y[i].budget === 2 * s.budget);
    const acts = (r) => (Array.isArray(r.actions) && r.actions.length ? r.actions : []);
    if (cmp.sameDecision && sameEngine && (twice(ba, bb) || twice(bb, ba)) && acts(a.result).length && acts(b.result).length) {
      const [lo, hi] = twice(ba, bb) ? [a.result, b.result] : [b.result, a.result], ids = acts(lo).map((x) => x.id);
      if (ids.every((id) => acts(hi).some((y) => y.id === id))) {
        budgetCheck = Q.checkBudgetStability(ids.map((id) => acts(lo).find((x) => x.id === id).frequency), ids.map((id) => acts(hi).find((x) => x.id === id).frequency), { budget: REP.budgetsOf(lo)[0].budget, budget2: REP.budgetsOf(hi)[0].budget });
        if (isObj(budgetCheck.detail)) budgetCheck.detail = Object.assign({}, budgetCheck.detail, { actions: ids.map((id) => { const a = acts(lo).find((x) => x.id === id); return a.label || a.id; }) });
      }
    }
    if (!budgetCheck) budgetCheck = { id: Q.CHECKS.BUDGET_STABILITY, status: Q.STATUS.NOT_RUN, detail: 'needs the same decision and engine at budgets B and 2B (every stage), both with action frequencies' };
    return ok({ compare: Object.assign(cmp, { budgetStability: budgetCheck }) });
  }
  function report(j) {
    if (!j.result) return no(409, 'no-result', 'The job has no result yet (' + j.state + ')');
    const hw = j.hardware || null;
    const rep = REP.buildReport({ result: j.result, job: jobView(j, false), convergence: j.convergence, hardware: hw, gpu: j.gpu, origin: 'job', createdAt: new Date().toISOString(), tool: TOOL });
    return ok({ report: rep });
  }

  // ---------------------------------------------------------------------------------------------------- HTTP
  /** Answers a 6.5 path (rest = the path after api/analysis/), or resolves null for a path it does not own. */
  async function handle(rest, method, body, query) {
    try {
      const q = query || new URLSearchParams('');
      if (rest === 'engines/compatibility') return method === 'GET' ? (mgr ? compatibilityList() : no(404, 'engines-not-configured', 'No engine manager')) : no(405, 'method-not-allowed', 'GET only');
      if (rest === 'hardware') {
        if (method !== 'GET') return no(405, 'method-not-allowed', 'GET only'); if (!mgr) return no(404, 'engines-not-configured', 'No engine manager');
        const id = q.get('engineId'), rf = q.get('refresh');
        if (id && !/^[a-z0-9][a-z0-9.-]{0,63}$/.test(id)) return no(400, 'invalid-request', 'engineId');
        if (rf !== null && rf !== '0' && rf !== '1') return no(400, 'invalid-request', 'refresh must be 0 or 1');
        return hardware(id || null, { refresh: rf === '1' });
      }
      if (rest === 'runs') return method === 'POST' ? startRun(body) : method === 'GET' ? ok({ runs: [...jobs.values()].reverse().map((j) => jobView(j, false)) }) : no(405, 'method-not-allowed', 'GET or POST');
      let m = /^runs\/([A-Za-z0-9-]{1,64})(?:\/(pause|resume|cancel|report))?$/.exec(rest);
      if (m) {
        const j = jobs.get(m[1]); if (!j) return no(404, 'unknown-run', 'No run ' + m[1]);
        if (!m[2]) return method === 'GET' ? ok(jobView(j, true)) : no(405, 'method-not-allowed', 'GET only');
        if (m[2] === 'report') return method === 'GET' ? report(j) : no(405, 'method-not-allowed', 'GET only');
        return method === 'POST' ? control(j, m[2]) : no(405, 'method-not-allowed', 'POST only');
      }
      if (rest === 'compare') return method === 'POST' ? compare(body) : no(405, 'method-not-allowed', 'POST only');
      if (rest === 'store') return method === 'GET' ? storeView() : no(405, 'method-not-allowed', 'GET only');
      // 0.37.0 Milestone 6.6 (package U): the strategy database page
      m = /^store\/(verify|prune|export|import|compare)$/.exec(rest);
      if (m) { if (method !== 'POST') return no(405, 'method-not-allowed', 'POST only'); return m[1] === 'verify' ? storeVerify(body) : m[1] === 'prune' ? storePrune(body) : m[1] === 'export' ? storeExport(body) : m[1] === 'import' ? storeImport(body) : storeCompare(body); }
      if (rest === 'store/results') return method === 'POST' ? saveResult(body) : method === 'GET' ? ok({ results: listSaved() }) : no(405, 'method-not-allowed', 'GET or POST');
      m = /^store\/results\/([A-Za-z0-9-]{1,64})$/.exec(rest);
      if (m) return method === 'GET' ? loadSaved(m[1]) : no(405, 'method-not-allowed', 'GET only');
      return null;
    } catch (e) { return no(500, 'service-error', msgOf(e)); }
  }
  function close() {
    for (const j of jobs.values()) {
      if (j.state === 'running') { j.stopReason = 'cancel'; if (j.currentRun) j.currentRun.cancel(); j.ac.abort(); }
      else if (j.state === 'paused') { j.state = 'cancelled'; finishJob(j); }
    }
  }
  const waitIdle = async (ms) => { const t = Date.now(); while (busy() && Date.now() - t < (ms || 30000)) await new Promise((r) => setTimeout(r, 50)); return !busy(); };
  return Object.freeze({ handle, busy, close, waitIdle, jobs: () => [...jobs.values()].map((j) => jobView(j, false)), currentId: () => (current ? current.id : null), store: () => persistent().store });
}

module.exports = Object.freeze({ TOOL, MODES, QUICK, DEFAULTS, SAVED_FORMAT, RESULTS_DIR, normaliseRun, linkedOpts, convergenceOf, hardwareRecommendation, createJobs65 });
