'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package H, design section 4 item 6): RESOURCE-AWARE TIME LIMIT of the heads-up DCFR solve.
 *
 * Milestone 6.5 stopped every --hu-solve after a FIXED 3,600 s (analysis/mwcli-bridge.cjs HU_DEFAULTS.timeoutMs.huSolve), whatever the
 * tree. 6.6 predicts the time of the solve from a MEASURED time model and the engine's own tree estimate (--hu-estimate stats), and sets
 *   limit = clamp(safety x predicted seconds, floor, ceiling)            defaults: safety 1.5, floor 3,600 s, ceiling 14,400 s (4 h)
 * The prediction is an upper bound of the solve at maxIter iterations (the solver may stop earlier at its exploitability target):
 *   predicted = fixedSeconds + maxIter x secondsPerIteration(T) x (1 + checkCostIterations / checkEvery)
 *   secondsPerIteration(T) = floats x nsPerFloatIteration[storage] x 1e-9 / speedup(T)
 * where floats and storage (16-bit "compressed" or float32) come from --hu-estimate, T is the thread count of the solve,
 * nsPerFloatIteration is the LARGEST one-thread cost measured for that storage (any measured machine: the slowest counts),
 * speedup(T) is the LOWEST measured DCFR speed-up of the largest measured thread count <= T (1 for one thread), and checkCostIterations
 * is the largest measured cost of one exploitability check in iterations. Everything is measured (analysis/hu-time-model-0370m66.json,
 * made by tools/hu-time-model-0370m66.cjs fit from measurement files under evidence/0.37.0-m66/hu-time-model/); nothing is guessed. A
 * machine slower than every measured one can still exceed the prediction: that is what the safety factor and the floor are for, and the
 * time limit stays a safety net (a solve stopped by it is the labelled refusal solver-timeout, as in 6.5).
 * Without an estimate (the --hu-estimate call failed) or without a model entry for the storage, the limit is the floor (labelled).
 * The full model, the inputs and every term are recorded in the stage (linked.stages[i].timeLimit).
 *
 * Settings (linked analyzer option huTimeLimit; DEFAULTS below): mode 'resource' (default) | 'fixed' (fixedSeconds, the 6.5 behaviour
 * with 3,600), safety 1..10, floorSeconds and ceilingSeconds within 60..14,400 (floor <= ceiling), analysisDeadline 'cap' (DEFAULT, the
 * 6.5 rule: the solve gets at most the remaining analysis time limits.timeoutMs, so the caller's and the service operator's analysis
 * limit still bound every solve) | 'exempt' (LABELLED OPT-IN for the benchmark / CI tools: the solve is governed by this limit alone and
 * its time is not charged to limits.timeoutMs; the coverage tools set it only with --hu-time-exempt). Under 'cap' the 4 h ceiling is
 * reachable only when limits.timeoutMs leaves that much time (the bridge maximum of limits.timeoutMs is 7,200,000 ms).
 * (Adversarial review of package H, finding 1: the first version defaulted to 'exempt'; the default is 'cap' since.)
 * Pure (no I/O except loadModel, which reads the committed model file). */
const fs = require('node:fs'), path = require('node:path');

const TOOL = 'analysis/hu-time-limit-0370m66.cjs';
const MODEL_FILE = path.join(__dirname, 'hu-time-model-0370m66.json');
const BOUNDS = Object.freeze({ seconds: Object.freeze({ min: 60, max: 14400 }), safety: Object.freeze({ min: 1, max: 10 }) });
const DEFAULTS = Object.freeze({ mode: 'resource', safety: 1.5, floorSeconds: 3600, ceilingSeconds: 14400, fixedSeconds: 3600, analysisDeadline: 'cap' });
const MODES = Object.freeze(['resource', 'fixed']), DEADLINES = Object.freeze(['exempt', 'cap']);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r3 = (x) => (fin(x) ? Math.round(x * 1000) / 1000 : null);
const r6 = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : null);

/** Normalises the huTimeLimit option. {ok, value, problems}. */
function normalise(o) {
  const problems = [], v = Object.assign({}, DEFAULTS);
  if (o === undefined) return { ok: true, value: v, problems };
  if (!isObj(o)) return { ok: false, value: v, problems: ['huTimeLimit must be an object'] };
  const inS = (k) => { const x = o[k]; if (x === undefined) return; if (!(fin(x) && x >= BOUNDS.seconds.min && x <= BOUNDS.seconds.max)) problems.push('huTimeLimit.' + k + ' must be ' + BOUNDS.seconds.min + '..' + BOUNDS.seconds.max + ' seconds'); else v[k] = x; };
  for (const k of Object.keys(o)) if (!['mode', 'safety', 'floorSeconds', 'ceilingSeconds', 'fixedSeconds', 'analysisDeadline', 'model'].includes(k)) problems.push('unknown huTimeLimit option ' + k);
  if (o.mode !== undefined) { if (!MODES.includes(o.mode)) problems.push('huTimeLimit.mode must be ' + MODES.join(' or ')); else v.mode = o.mode; }
  if (o.analysisDeadline !== undefined) { if (!DEADLINES.includes(o.analysisDeadline)) problems.push('huTimeLimit.analysisDeadline must be ' + DEADLINES.join(' or ')); else v.analysisDeadline = o.analysisDeadline; }
  if (o.safety !== undefined) { if (!(fin(o.safety) && o.safety >= BOUNDS.safety.min && o.safety <= BOUNDS.safety.max)) problems.push('huTimeLimit.safety must be ' + BOUNDS.safety.min + '..' + BOUNDS.safety.max); else v.safety = o.safety; }
  inS('floorSeconds'); inS('ceilingSeconds'); inS('fixedSeconds');
  if (v.floorSeconds > v.ceilingSeconds) problems.push('huTimeLimit.floorSeconds must be <= ceilingSeconds');
  if (o.model !== undefined) { const p = checkModel(o.model); if (p.length) problems.push(...p.map((x) => 'huTimeLimit.model: ' + x)); else v.model = o.model; }
  return { ok: problems.length === 0, value: v, problems };
}

/** Problems of a time model object ([] = usable). */
function checkModel(m) {
  const p = [];
  if (!isObj(m) || m.format !== 'eightmax-hu-time-model' || m.version !== 1) return ['format must be eightmax-hu-time-model version 1'];
  if (!isObj(m.storage)) p.push('storage must be an object');
  else for (const [k, s] of Object.entries(m.storage)) if (!['float32', 'compressed16'].includes(k) || !isObj(s) || !(fin(s.nsPerFloatIteration) && s.nsPerFloatIteration > 0)) p.push('storage.' + k + ' must be {nsPerFloatIteration > 0} (float32 or compressed16)');
  if (!(fin(m.checkCostIterations) && m.checkCostIterations >= 0)) p.push('checkCostIterations must be >= 0');
  if (!(fin(m.fixedSeconds) && m.fixedSeconds >= 0)) p.push('fixedSeconds must be >= 0');
  if (!Array.isArray(m.speedup) || m.speedup.some((x) => !isObj(x) || !Number.isInteger(x.threads) || x.threads < 1 || !(fin(x.speedup) && x.speedup > 0))) p.push('speedup must be [{threads, speedup}]');
  return p;
}

let cached = null;
/** The committed model (analysis/hu-time-model-0370m66.json). {ok, model, problems}. */
function loadModel(file) {
  if (!file && cached) return cached;
  let r;
  try { const m = JSON.parse(fs.readFileSync(file || MODEL_FILE, 'utf8')), p = checkModel(m); r = { ok: p.length === 0, model: m, problems: p }; }
  catch (e) { r = { ok: false, model: null, problems: ['the time model cannot be read: ' + e.message] }; }
  if (!file) cached = r;
  return r;
}

/** The speed-up used for T threads: the LOWEST measured speed-up of the largest measured count <= T (1 thread: 1). */
function speedupFor(model, threads) {
  const T = Number.isInteger(threads) && threads >= 1 ? threads : 1;
  let best = { threads: 1, speedup: 1, measured: true, note: 'one thread' };
  const counts = [...new Set((model.speedup || []).map((x) => x.threads))].filter((t) => t > 1 && t <= T).sort((a, b) => a - b);
  if (counts.length) {
    const t = counts[counts.length - 1], s = Math.min(...model.speedup.filter((x) => x.threads === t).map((x) => x.speedup));
    best = { threads: t, speedup: s, measured: true, note: t === T ? 'lowest measured speed-up at ' + t + ' threads' : T + ' threads not measured: the lowest measured speed-up of ' + t + ' threads is used (conservative)' };
  } else if (T > 1) best.note = T + ' threads: no speed-up measured at 2..' + T + ' threads, one-thread speed assumed (conservative)';
  return best;
}

/** Predicted seconds of a --hu-solve. x: {stats (the --hu-estimate stats: floats, compressed), threads, maxIter, checkEvery}.
 *  {ok, seconds, secondsPerIteration, iterationsPerSecond, terms, reason}. */
function predict(x, model) {
  const st = isObj(x) && isObj(x.stats) ? x.stats : null;
  if (!st || !(fin(st.floats) && st.floats > 0) || typeof st.compressed !== 'boolean') return { ok: false, reason: 'no tree estimate (--hu-estimate stats.floats / stats.compressed)' };
  const storage = st.compressed ? 'compressed16' : 'float32', s = model.storage && model.storage[storage];
  if (!s) return { ok: false, reason: 'the time model has no measurement for ' + storage + ' storage' };
  const maxIter = Number.isInteger(x.maxIter) && x.maxIter > 0 ? x.maxIter : 1000;
  const ce = Number.isInteger(x.checkEvery) && x.checkEvery > 0 ? x.checkEvery : null;
  const sp = speedupFor(model, x.threads);
  const spi1 = st.floats * s.nsPerFloatIteration * 1e-9, spi = spi1 / sp.speedup;
  // checks: every checkEvery iterations (the host schedule without checkEvery checks less often after the first: checkEvery 10 is assumed)
  const checkEvery = ce || 10, checks = Math.ceil(maxIter / checkEvery);
  const iterSeconds = maxIter * spi, checkSeconds = checks * model.checkCostIterations * spi;
  const seconds = model.fixedSeconds + iterSeconds + checkSeconds;
  return { ok: true, seconds: r3(seconds), secondsPerIteration: r6(spi), iterationsPerSecond: r6(1 / spi),
    terms: { storage, floats: st.floats, nsPerFloatIteration: s.nsPerFloatIteration, oneThreadSecondsPerIteration: r6(spi1), threads: Number.isInteger(x.threads) ? x.threads : 1,
      speedup: r3(sp.speedup), speedupThreads: sp.threads, speedupNote: sp.note, maxIter, checkEvery, checkEveryAssumed: !ce, checks, checkCostIterations: model.checkCostIterations,
      iterSeconds: r3(iterSeconds), checkSeconds: r3(checkSeconds), fixedSeconds: model.fixedSeconds } };
}

/** The solve's time limit. x: {stats, threads, maxIter, checkEvery}; settings: normalise(...).value; model: optional (default: the
 *  committed one, or settings.model). {timeoutMs, seconds, mode, predicted, clamped, basis, settings, model: {source, measuredOn, evidence}}. */
function limitFor(x, settings, model) {
  const S = Object.assign({}, DEFAULTS, settings || {});
  const base = { tool: TOOL, mode: S.mode, safety: S.safety, floorSeconds: S.floorSeconds, ceilingSeconds: S.ceilingSeconds, analysisDeadline: S.analysisDeadline };
  if (S.mode === 'fixed') {
    return Object.assign(base, { seconds: S.fixedSeconds, timeoutMs: Math.round(S.fixedSeconds * 1000), predicted: null, raw: null, clamped: null, model: null,
      basis: 'fixed limit ' + S.fixedSeconds + ' s (huTimeLimit.mode fixed; the Milestone 6.5 rule was a fixed 3,600 s)' });
  }
  let M = S.model || model || null, src = S.model ? 'huTimeLimit.model (given by the caller)' : model ? 'given' : null;
  if (!M) { const L = loadModel(); M = L.ok ? L.model : null; src = L.ok ? path.basename(MODEL_FILE) : null; if (!L.ok) base.modelProblems = L.problems; }
  const modelRef = M ? { source: src, id: M.id || null, measuredOn: M.measuredOn || null, evidence: M.evidence || null, storage: M.storage, checkCostIterations: M.checkCostIterations, fixedSeconds: M.fixedSeconds, speedup: M.speedup } : null;
  const pr = M ? predict(x, M) : { ok: false, reason: 'no usable time model' };
  if (!pr.ok) {
    return Object.assign(base, { seconds: S.floorSeconds, timeoutMs: Math.round(S.floorSeconds * 1000), predicted: null, raw: null, clamped: 'floor', model: modelRef,
      basis: 'no prediction (' + pr.reason + '): the floor ' + S.floorSeconds + ' s applies' });
  }
  const raw = S.safety * pr.seconds, seconds = Math.min(S.ceilingSeconds, Math.max(S.floorSeconds, raw));
  const clamped = raw < S.floorSeconds ? 'floor' : raw > S.ceilingSeconds ? 'ceiling' : null;
  return Object.assign(base, { seconds: r3(seconds), timeoutMs: Math.round(seconds * 1000), predicted: pr, raw: r3(raw), clamped, model: modelRef,
    basis: 'predicted ' + pr.seconds + ' s for ' + pr.terms.maxIter + ' iterations (' + pr.terms.floats + ' floats, ' + pr.terms.storage + ', ' + pr.terms.threads + ' thread(s): ' + pr.secondsPerIteration + ' s per iteration'
      + ', ' + pr.terms.checks + ' checks) x safety ' + S.safety + ' = ' + r3(raw) + ' s' + (clamped === 'floor' ? ', raised to the floor ' + S.floorSeconds + ' s' : clamped === 'ceiling' ? ', cut to the ceiling ' + S.ceilingSeconds
      + ' s (the solve may stop before maxIter at this limit; a stop by it is the refusal solver-timeout)' : '') });
}

// ---------------------------------------------------------------------------------------------------------------- fitting (the tool)
/** Builds the model from measured runs. runs: [{source, machine, engineBuild, cfg, stats {floats, compressed}, threads, iterations,
 *  secondsIterating, secondsChecking, checks, seconds}] (one entry per --hu-solve run). Rules (conservative, every point listed):
 *  nsPerFloatIteration[storage] = max over one-thread runs of secondsIterating / iterations / floats x 1e9;
 *  speedup points: per (source, cfg, T > 1): min one-thread s/it of that cfg and source / min T-thread s/it (pairs from the SAME source);
 *  checkCostIterations = max over runs of (secondsChecking / checks) / (secondsIterating / iterations);
 *  fixedSeconds = max over runs of buildSeconds + allocSeconds + saveSeconds (+ seconds - secondsIterating - secondsChecking). */
function fitModel(runs, meta) {
  const ok = (runs || []).filter((r) => isObj(r) && isObj(r.stats) && fin(r.stats.floats) && r.stats.floats > 0 && typeof r.stats.compressed === 'boolean' && r.iterations > 0 && fin(r.secondsIterating) && r.secondsIterating > 0);
  const storage = {}, points = [];
  for (const r of ok.filter((x) => x.threads === 1)) {
    const k = r.stats.compressed ? 'compressed16' : 'float32', ns = r.secondsIterating / r.iterations / r.stats.floats * 1e9;
    points.push({ storage: k, source: r.source, cfg: r.cfg, floats: r.stats.floats, nsPerFloatIteration: r6(ns) });
    if (!storage[k] || ns > storage[k].nsPerFloatIteration) storage[k] = { nsPerFloatIteration: r6(ns), from: { source: r.source, cfg: r.cfg, floats: r.stats.floats } };
  }
  for (const k of Object.keys(storage)) storage[k].points = points.filter((p) => p.storage === k).length;
  const speedup = [], groups = new Map();
  for (const r of ok) { const g = r.source + '|' + r.cfg; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); }
  for (const [, rs] of groups) {
    const one = rs.filter((r) => r.threads === 1).map((r) => r.secondsIterating / r.iterations); if (!one.length) continue;
    const b = Math.min(...one);
    for (const T of [...new Set(rs.map((r) => r.threads))].filter((t) => t > 1)) {
      const m = Math.min(...rs.filter((r) => r.threads === T).map((r) => r.secondsIterating / r.iterations));
      speedup.push({ threads: T, speedup: r6(b / m), source: rs[0].source, cfg: rs[0].cfg, floats: rs[0].stats.floats });
    }
  }
  let checkCost = 0, fixed = 0;
  for (const r of ok) {
    if (r.checks > 0 && fin(r.secondsChecking)) checkCost = Math.max(checkCost, (r.secondsChecking / r.checks) / (r.secondsIterating / r.iterations));
    // build + allocation + save (mwcli prints them apart from seconds), else what seconds holds beyond iterating and checking
    const parts = ['buildSeconds', 'allocSeconds', 'saveSeconds'].filter((k) => fin(r[k]));
    if (parts.length) fixed = Math.max(fixed, parts.reduce((a, k) => a + r[k], 0) + (fin(r.seconds) && fin(r.secondsChecking) ? Math.max(0, r.seconds - r.secondsIterating - r.secondsChecking) : 0));
    else if (fin(r.seconds) && fin(r.secondsChecking)) fixed = Math.max(fixed, r.seconds - r.secondsIterating - r.secondsChecking);
  }
  const m = { format: 'eightmax-hu-time-model', version: 1, tool: 'tools/hu-time-model-0370m66.cjs', id: (meta && meta.id) || null,
    quantity: 'DCFR seconds per iteration per float of the tree (--hu-estimate stats.floats), one thread, by storage; speed-up by threads; check cost in iterations',
    rules: 'nsPerFloatIteration = max over one-thread runs; speed-up = per source and cfg, best one-thread over best T-thread s/it, the LOWEST per T is used; checkCostIterations and fixedSeconds = max over runs',
    storage, checkCostIterations: r6(checkCost), fixedSeconds: r3(fixed), speedup, measuredOn: (meta && meta.measuredOn) || [], evidence: (meta && meta.evidence) || [], runs: ok.length,
    gtoClaim: false, accuracyVerified: false };
  return m;
}

/** Predicted vs measured seconds per iteration of every run (the model's own check; ratio > 1 = conservative). */
function residuals(runs, model) {
  return (runs || []).filter((r) => isObj(r.stats) && r.iterations > 0 && fin(r.secondsIterating)).map((r) => {
    const p = predict({ stats: r.stats, threads: r.threads, maxIter: r.iterations, checkEvery: r.checkEvery }, model);
    const meas = r.secondsIterating / r.iterations;
    return { source: r.source, cfg: r.cfg, threads: r.threads, floats: r.stats.floats, storage: r.stats.compressed ? 'compressed16' : 'float32', measuredSecondsPerIteration: r6(meas),
      predictedSecondsPerIteration: p.ok ? p.secondsPerIteration : null, ratio: p.ok ? r3(p.secondsPerIteration / meas) : null };
  });
}

module.exports = Object.freeze({ TOOL, MODEL_FILE, BOUNDS, DEFAULTS, MODES, DEADLINES, normalise, checkModel, loadModel, speedupFor, predict, limitFor, fitModel, residuals });
