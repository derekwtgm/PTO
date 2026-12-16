'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package Q, design section 3.2 items 1, 2 and 4): TWO-STAGE EV, the EV POLICY choice and the
 * per-action FALLBACK contribution of a native MCCFR result (Node only; no process: the caller passes a function that runs mwcli --ev
 * through analysis/mwcli-bridge.cjs). The mathematics is in docs/EV-AND-FALLBACK-0.37.0-M6.6.md.
 *
 * Two-stage EV (no threshold change; analysis/quality.cjs is not changed for it):
 *   stage 1   the 6.5 EV request (N1 samples, seed s1, the route's 6.5 default sample count).
 *   decision  ev-ci95 of stage 1 is judged by analysis/quality.cjs checkEvCi95 (threshold 2 % of the starting pot, FROZEN). When it FAILS
 *             with a measured half width h > t (a sampled, completed EV in bb), the samples needed are
 *                 N2 = ceil(N1 * (h / t)^2 * 1.2)                           (MARGIN 1.2, the design's value)
 *             capped by the engine maximum (capabilities features.evMaxSamples / limits.evMaxSamples; an engine that lists neither:
 *             2,000,000, the 5.35 / 5.36 limit of action_ev.hpp) and by the time budget (timeBudgetMs, configurable, default 600,000 ms
 *             = the 6.5 EV time limit; predicted from stage 1's measured work time per sample x TIME_SAFETY 1.25, and never more than the
 *             analysis time that remains). If N2 is above the cap there is NO second run: ev-ci95 stays the stage-1 FAIL and records the
 *             needed N2, the cap and what capped it.
 *   stage 2   otherwise an INDEPENDENT second EV with N2 samples and another seed s2 (chosen so that no 256-sample block stream of it
 *             STARTS at the state where a stream of stage 1 starts, under the engine's seed derivation, see secondSeed; the engine's
 *             32-bit generator walks one cycle, so streams with different starts can still overlap in shifted windows: counted and
 *             recorded by streamOverlap, docs section 1.4). The second run ALONE is judged
 *             (ev-ci95 and continuation-fallback come from its output, its EVs are shown); the two runs are never pooled, so the decision
 *             to run stage 2 (made from stage 1's data) does not bias the judged estimate: stage 2 is a fixed-n sample drawn from other
 *             random streams than stage 1 (independent up to the recorded window overlaps). Both runs are recorded (quality.evRuns, reproducibility.evRuns).
 *             A stage 2 that fails or does not complete is recorded; stage 1's FAIL then stands (a stage-1 FAIL is never turned into a
 *             PASS by anything but a completed, independent stage 2).
 *
 * EV policy (design 3.2 item 2): 'auto' (default) = "averageThenCurrent" when the engine lists it in capabilities features.evPolicies
 * (5.37), else "average" as in 6.5 (labelled). An explicit "averageThenCurrent" on an engine that does not list it is REFUSED with
 * engine-feature-missing (never emulated). The continuation-fallback check stays on the TRUE fallback share (coverage.maxActionFallbackShare,
 * the same meaning under both policies) with the frozen 0.25; the current-strategy share is a reported figure (currentContinuation), not a gate.
 *
 * fallbackByAction (design 3.2 item 4): per action the probability-weighted shares of its terminal EV mass that passed through a fallback
 * (no usable row), a current-strategy row (averageThenCurrent only) or only average rows, and its contribution frequency x fallbackShare
 * to the hero's node-level fallback mass. */
const MB = require('./mwcli-bridge.cjs');

const TOOL = 'analysis/ev-two-stage-0370m66.cjs';
const MARGIN = 1.2;                              // design 3.2 item 1: N2 = ceil(N1 (h/t)^2 x 1.2)
const TIME_SAFETY = 1.25;                        // the predicted stage-2 time x this must fit the time budget
const ENGINE_MAX_SAMPLES_FALLBACK = 2000000;     // 5.35 / 5.36 action_ev.hpp: samples 16..2,000,000
const ENGINE_TIME_LIMIT_MAX_MS = 3600000;        // action_ev.hpp: timeLimitMs 100..3,600,000
const BLOCK = 256;                               // action_ev.hpp: samples are drawn in blocks of 256, one random stream per block
const POLICIES = Object.freeze(['auto', 'average', 'averageThenCurrent']);
const POLICIES_536 = Object.freeze(['average', 'current']);
const DEFAULTS = Object.freeze({ enabled: true, timeBudgetMs: 600000, policy: 'auto' });
const BOUNDS = Object.freeze({ timeBudgetMs: Object.freeze({ min: 1000, max: ENGINE_TIME_LIMIT_MAX_MS }) });
const DECISIONS = Object.freeze({
  disabled: 'two-stage EV switched off (evTwoStage.enabled false): the stage-1 EV is judged, as in 6.5',
  notNeeded: 'stage 1 passed ev-ci95: no second run',
  notApplicable: 'ev-ci95 of stage 1 is not a measured FAIL (exact EV, EV not in bb, no EV, or no half width): no second run',
  incomplete: 'stage 1 did not complete: ev-ci95 FAIL, no half width to size a second run',
  capped: 'the samples needed are above the cap (engine maximum or time budget): no second run, ev-ci95 FAIL with the needed N',
  secondRun: 'an independent second EV run was made and is judged alone',
  secondFailed: 'the second EV run failed or did not complete: the stage-1 FAIL stands',
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const isInt = (v) => Number.isSafeInteger(v);
const Qm = () => require('./quality.cjs');      // lazy: quality.cjs requires analyzer.cjs, which requires this module

// ------------------------------------------------------------------------------------------------------------- options
/** Checks the evTwoStage / evPolicy options of a request: {ok, problems, value: {enabled, timeBudgetMs, policy}}. */
function normaliseOptions(evTwoStage, evPolicy) {
  const problems = [], v = Object.assign({}, DEFAULTS);
  if (evTwoStage !== undefined) {
    if (typeof evTwoStage === 'boolean') v.enabled = evTwoStage;
    else if (!isObj(evTwoStage)) problems.push('evTwoStage must be true, false or {enabled, timeBudgetMs}');
    else for (const [k, x] of Object.entries(evTwoStage)) {
      if (k === 'enabled') { if (typeof x !== 'boolean') problems.push('evTwoStage.enabled must be true or false'); else v.enabled = x; }
      else if (k === 'timeBudgetMs') { if (!isInt(x) || x < BOUNDS.timeBudgetMs.min || x > BOUNDS.timeBudgetMs.max) problems.push('evTwoStage.timeBudgetMs must be ' + BOUNDS.timeBudgetMs.min + '..' + BOUNDS.timeBudgetMs.max); else v.timeBudgetMs = x; }
      else problems.push('unknown evTwoStage option ' + k);
    }
  }
  if (evPolicy !== undefined) { if (!POLICIES.includes(evPolicy)) problems.push('evPolicy must be ' + POLICIES.join(', ')); else v.policy = evPolicy; }
  return { ok: !problems.length, problems, value: v };
}

// ------------------------------------------------------------------------------------------------------------- capabilities
/** The EV capabilities of an engine (an engine-manager engine, a capabilities object, or null for the pinned 6.4 program):
 *  {policies, policiesSource, maxSamples, maxSamplesSource}. Engines that do not list them behave as 5.36 (labelled). */
function evCapabilities(engine) {
  const caps = isObj(engine) && isObj(engine.capabilities) ? engine.capabilities : isObj(engine) && engine.format === 'eightmax-solver-capabilities' ? engine : null;
  const f = caps && isObj(caps.features) ? caps.features : {}, l = caps && isObj(caps.limits) ? caps.limits : {};
  let policies = POLICIES_536.slice(), policiesSource = 'not listed by the engine: the 5.35 / 5.36 policies (average, current) assumed';
  if (Array.isArray(f.evPolicies) && f.evPolicies.every((x) => typeof x === 'string')) { policies = f.evPolicies.slice(); policiesSource = 'capabilities features.evPolicies'; }
  let maxSamples = ENGINE_MAX_SAMPLES_FALLBACK, maxSamplesSource = 'not listed by the engine: the 5.35 / 5.36 maximum 2,000,000 (action_ev.hpp) assumed';
  for (const [o, name] of [[f, 'features.evMaxSamples'], [l, 'limits.evMaxSamples']]) if (isInt(o.evMaxSamples) && o.evMaxSamples >= 16) { maxSamples = o.evMaxSamples; maxSamplesSource = 'capabilities ' + name; break; }
  return { policies, policiesSource, maxSamples, maxSamplesSource };
}
/** The EV policy for a request: {ok, policy, requested, label, source} or {ok:false, code:'engine-feature-missing', message}. */
function choosePolicy(requested, caps, engineName) {
  const req = requested === undefined ? DEFAULTS.policy : requested, c = caps || evCapabilities(null), has = c.policies.includes('averageThenCurrent');
  const who = engineName || 'the engine';
  if (req === 'averageThenCurrent' && !has) return { ok: false, code: 'engine-feature-missing', requested: req,
    message: 'The EV policy averageThenCurrent needs an engine that lists it in capabilities features.evPolicies (EightMax 5.37); ' + who + ' does not (' + c.policiesSource + '). It is never emulated; use evPolicy average (the 6.5 behaviour)' };
  if (req === 'average') return { ok: true, policy: 'average', requested: req, source: 'requested', label: 'average strategy, uniform fallback where a row has no usable average (as in 6.5; chosen by the request)' };
  if (req === 'averageThenCurrent') return { ok: true, policy: 'averageThenCurrent', requested: req, source: 'requested', label: 'average strategy; the regret-matched current strategy where a row has no positive average sum; uniform fallback only where no row exists (requested)' };
  return has ? { ok: true, policy: 'averageThenCurrent', requested: 'auto', source: c.policiesSource, label: 'average strategy; the regret-matched current strategy where a row has no positive average sum; uniform fallback only where no row exists (auto: the engine lists averageThenCurrent)' }
    : { ok: true, policy: 'average', requested: 'auto', source: c.policiesSource, label: 'average strategy, uniform fallback where a row has no usable average (auto: the engine does not list averageThenCurrent - the 6.5 behaviour)' };
}

// ------------------------------------------------------------------------------------------------------------- sizing
/** N2 = ceil(N1 (h / t)^2 x MARGIN) (design 3.2 item 1). From the half-width law h ~ c / sqrt(N): N(h = t) = N1 (h1 / t)^2; the margin
 *  1.2 covers that h of the independent second run is itself an estimate (its relative standard error is about 1 / sqrt(2 N)). */
function neededSamples(n1, halfWidth, threshold) {
  if (!(isInt(n1) && n1 > 0 && fin(halfWidth) && halfWidth > 0 && fin(threshold) && threshold > 0)) return null;
  return Math.ceil(n1 * (halfWidth / threshold) * (halfWidth / threshold) * MARGIN);
}
/** Work time of an --ev output (ms): deadline.phasesMs.workEnd - workBegin when the engine prints it, else null. */
function workMsOf(evOut) {
  const p = isObj(evOut) && isObj(evOut.deadline) && isObj(evOut.deadline.phasesMs) ? evOut.deadline.phasesMs : null;
  return p && fin(p.workBegin) && fin(p.workEnd) && p.workEnd >= p.workBegin ? p.workEnd - p.workBegin : null;
}
/** The largest N the time budget allows, from stage 1: overhead (process start, state load) = wall - work, per-sample time = work / N1.
 *  N_time = floor((budget / TIME_SAFETY - overhead) / perSample). Without a work time the whole wall time counts as sampling (conservative). */
function timeCap(n1, wallMs, workMs, budgetMs) {
  if (!(isInt(n1) && n1 > 0 && fin(wallMs) && wallMs > 0 && fin(budgetMs) && budgetMs > 0)) return { maxSamples: null, perSampleMs: null, overheadMs: null, basis: 'no stage-1 timing' };
  const work = fin(workMs) && workMs > 0 && workMs <= wallMs ? workMs : wallMs, overhead = wallMs - work, per = work / n1;
  const avail = budgetMs / TIME_SAFETY - overhead;
  return { maxSamples: avail > 0 ? Math.max(0, Math.floor(avail / per)) : 0, perSampleMs: per, overheadMs: overhead,
    basis: fin(workMs) && workMs > 0 && workMs <= wallMs ? 'stage-1 work time (deadline.phasesMs) per sample, stage-1 overhead (wall - work)' : 'stage-1 wall time per sample (no work time printed: conservative)' };
}

// ------------------------------------------------------------------------------------------------------------- seeds
// mwcli --ev (action_ev.hpp, 5.35-5.37) seeds the sampler of hand h with seedA = deriveSeed(seed, h, 0), seedB = deriveSeed(seed, h, 1)
// and block b with deriveSeed(seedA, b, 2) / deriveSeed(seedB, b, 3), where deriveSeed(x, i, d) = x ^ ((i+1) * 0x9e3779b1) ^ ((d+1) *
// 0x85ebca6b) (mw_es.hpp, 32-bit). So a block stream is seed ^ P(h) ^ P(b) ^ Q(role) with P(i) = (i+1)*0x9e3779b1 and Q a constant
// per role. Two runs of the SAME hand with seeds s1, s2 share a stream exactly when s1 ^ s2 ^ (Q(r1) ^ Q(r2)) = P(b1) ^ P(b2) for some
// blocks b1 < B1, b2 < B2 and roles r1, r2. secondSeed picks the first s2 = s1 + k (k = 1, 2, ...) for which no such pair exists: no
// stream of the second run STARTS where a stream of the first run starts.
// That is not full independence. The generator (struct Rng, mw.cpp) is the 32-bit Weyl sequence state += 0x6d2b79f5 with a hashed
// output, so every stream walks the SAME cycle of 2^32 states and two streams whose starts are d steps apart (d = (start2 - start1) x
// 0x6d2b79f5^-1 mod 2^32) share all but d of their numbers when each draws more than d. streamOverlap counts, for stated window lengths
// L (numbers drawn per block stream), the pairs of block streams of DIFFERENT runs whose starts are fewer than L steps apart (cyclic
// distance), and the pairs inside one run. The Workbench cannot bound the numbers one block draws (it depends on the tree and on
// rejection sampling), so the counts are reported for L = 1,000 / 10,000 / 100,000, not used as a guarantee (docs section 1.4).
const P32 = (i) => Math.imul(i + 1, 0x9e3779b1) >>> 0;
const Q32 = (d) => Math.imul(d + 1, 0x85ebca6b) >>> 0;
const ROLE_K = Object.freeze([(Q32(0) ^ Q32(2)) >>> 0, (Q32(1) ^ Q32(3)) >>> 0]);   // the role constants of the two streams of a block
/** True when no 256-sample block stream of a run (seed s2, n2 samples) equals one of a run (seed s1, n1 samples) of the same hand. */
function streamsDisjoint(s1, n1, s2, n2) {
  const b1 = Math.ceil(n1 / BLOCK), b2 = Math.ceil(n2 / BLOCK), small = Math.min(b1, b2), large = Math.max(b1, b2);
  const set = new Set(); for (let b = 0; b < large; b++) set.add(P32(b));
  const d0 = (s1 ^ s2) >>> 0;
  for (const r1 of ROLE_K) for (const r2 of ROLE_K) {
    const d = (d0 ^ r1 ^ r2) >>> 0;
    for (let b = 0; b < small; b++) if (set.has((P32(b) ^ d) >>> 0)) return false;
  }
  return true;
}
const SECOND_SEED_TRIES = 1000;
/** The stage-2 seed: s1 + k (mod 2^32) for the smallest k >= 1 whose block streams start at no start of stage 1's. When no such k <= 1000
 *  exists the result is s1 + 1 with disjoint false (recorded; stageWarnings emits ev-second-seed-shared). */
function secondSeed(s1, n1, n2) {
  for (let k = 1; k <= SECOND_SEED_TRIES; k++) { const s = (s1 + k) % 4294967296; if (streamsDisjoint(s1 >>> 0, n1, s >>> 0, n2)) return { seed: s, offset: k, disjoint: true }; }
  return { seed: (s1 + 1) % 4294967296, offset: 1, disjoint: false, tries: SECOND_SEED_TRIES };
}

// Weyl distance of block-stream starts (see above). WEYL_INV = 0x6d2b79f5^-1 mod 2^32 (Newton iteration; odd numbers are invertible).
const WEYL_INC = 0x6d2b79f5;
const WEYL_INV = (() => { let x = WEYL_INC; for (let i = 0; i < 6; i++) x = Math.imul(x, (2 - Math.imul(WEYL_INC, x)) | 0) >>> 0; return x >>> 0; })();
const OVERLAP_WINDOWS = Object.freeze([1000, 10000, 100000]);
const D32 = (x, i, d) => (x ^ P32(i) ^ Q32(d)) >>> 0;   // deriveSeed of mw_es.hpp (P32(-1) = 0: the aggregate pseudo-hand)
/** The start states of the block streams of one --ev run for hand h (2 per block: deriveSeed(seedA, b, 2), deriveSeed(seedB, b, 3)). */
function blockStarts(seed, samples, hand) {
  const B = Math.ceil(samples / BLOCK), sA = D32(seed >>> 0, hand, 0), sB = D32(seed >>> 0, hand, 1), out = new Uint32Array(2 * B);
  for (let b = 0; b < B; b++) { out[2 * b] = D32(sA, b, 2); out[2 * b + 1] = D32(sB, b, 3); }
  return out;
}
/** Overlap of the block streams of several --ev runs ([{seed, samples, hand}], hand = the range index of the hero hand): per window
 *  length L the number of stream pairs of DIFFERENT runs (and, separately, inside one run) whose starts are fewer than L generator steps
 *  apart on the 2^32 cycle, the pairs with equal starts (the same stream) and the smallest distance between streams of different runs.
 *  Exact (sorted sweep over all starts), no sampling. Returns {available:false, reason} when a run has no hand or sample count. */
function streamOverlap(runs, windows) {
  const L = (windows || OVERLAP_WINDOWS).slice().sort((a, b) => a - b), Lmax = L[L.length - 1];
  const rs = Array.isArray(runs) ? runs : [];
  if (rs.length > 4000 || !rs.length || !rs.every((r) => isObj(r) && isInt(r.seed) && isInt(r.samples) && r.samples > 0 && isInt(r.hand) && r.hand >= -1))
    return { available: false, reason: 'every run needs a whole seed, a sample count > 0 and a hand index' };
  const keys = []; let n = 0;
  for (let i = 0; i < rs.length; i++) { const st = blockStarts(rs[i].seed, rs[i].samples, rs[i].hand); n += st.length; keys.push(st); }
  const all = new Float64Array(n); let p = 0;
  for (let i = 0; i < rs.length; i++) for (const s of keys[i]) all[p++] = (Math.imul(s, WEYL_INV) >>> 0) * 4096 + i;   // cycle position x 4096 + run
  all.sort();
  const pos = (j) => Math.floor(all[j] / 4096), run = (j) => all[j] - pos(j) * 4096;
  const cross = L.map(() => 0), same = L.map(() => 0); let equal = 0, minD = null;
  for (let i = 0; i < n; i++) {
    const ki = pos(i), ri = run(i);
    for (let step = 1; step < n; step++) {
      const j = (i + step) % n, d = (pos(j) - ki + 4294967296) % 4294967296;
      if (d >= Lmax) break;
      const other = run(j) !== ri;
      if (other && d === 0) equal++;
      for (let w = L.length - 1; w >= 0 && d < L[w]; w--) { if (other) cross[w]++; else same[w]++; }
    }
    // the closest pair of streams of different runs is adjacent in the cyclic order
    const j = (i + 1) % n;
    if (n > 1 && run(j) !== ri) { const d = (pos(j) - ki + 4294967296) % 4294967296, dd = Math.min(d, 4294967296 - d); if (minD === null || dd < minD) minD = dd; }
  }
  let crossPairs = 0, tot = 0; for (const k of keys) { crossPairs += tot * k.length; tot += k.length; }
  const within = {}, withinRun = {}; L.forEach((w, i) => { within[w] = cross[i]; withinRun[w] = same[i]; });
  return { available: true, generator: 'Weyl state += 0x6d2b79f5 (mod 2^32), mw.cpp struct Rng', runs: rs.length, streams: n, crossRunPairs: crossPairs,
    equalStarts: equal, minCrossDistance: minD, windows: L, crossRunWithin: within, sameRunWithin: withinRun,
    note: 'pairs of block streams whose starts are fewer than L generator steps apart share numbers when each draws more than that distance; the numbers drawn per block are not bounded by the Workbench, so these counts are reported for the stated L, not a guarantee' };
}

/** The same rule as analysis/linked-analyzer.cjs nonBbUtility (package C, C-R1): an EV not in bb (ICM payout units) cannot be judged
 *  against the bb threshold of ev-ci95, so it is NOT RUN and sizes no second run. Returns the reason or null. */
function nonBbReason(evOut, utility) {
  const u = isObj(evOut) && isObj(evOut.utility) ? evOut.utility : null;
  const model = u && typeof u.model === 'string' ? u.model : utility || null, unit = u && typeof u.unit === 'string' ? u.unit : null;
  if (model && model !== 'chip') return 'EV utility ' + model + (unit ? ' (unit ' + unit + ')' : '') + ': the ev-ci95 threshold is in bb (a share of the pot), so the check cannot be judged in this unit';
  if (unit && unit.toLowerCase() !== 'bb') return 'EV unit ' + unit + ': the ev-ci95 threshold is in bb';
  return null;
}

// ------------------------------------------------------------------------------------------------------------- stage logic
/** The hero hand entry of an --ev output. */
function heroHand(evOut, heroIndex) { const hs = isObj(evOut) && Array.isArray(evOut.hands) ? evOut.hands : []; return hs.find((x) => x.i === heroIndex) || hs[0] || null; }
/** Summary of one EV run for the records (no numbers that are not in the output). */
function runRecord(role, req, res, wallMs, check, heroIndex) {
  const out = res && res.ok ? res.output : null, h = out ? heroHand(out, heroIndex) : null, cov = out && isObj(out.coverage) ? out.coverage : {};
  const hand = Array.isArray(req.hands) && isInt(req.hands[0]) ? req.hands[0] : isInt(heroIndex) ? heroIndex : null;
  return { role, judged: false, seed: req.seed, samplesRequested: req.samples, hand, policy: req.policy, method: out ? (h && h.method) || out.method || null : null,
    status: out ? out.status : null, ok: !!(res && res.ok), code: res && !res.ok ? res.code || null : null, message: res && !res.ok ? String(res.message || '').slice(0, 300) : null,
    samplesEvaluated: h && fin(h.samples) ? h.samples : null, wallMs: fin(wallMs) ? Math.round(wallMs * 100) / 100 : null, workMs: out ? workMsOf(out) : null,
    halfWidthBB: check && fin(check.measured) ? check.measured : null, thresholdBB: check && fin(check.threshold) ? check.threshold : null, evCi95: check ? check.status : null,
    maxActionFallbackShare: fin(cov.maxActionFallbackShare) ? cov.maxActionFallbackShare : null, maxActionCurrentShare: fin(cov.maxActionCurrentShare) ? cov.maxActionCurrentShare : null,
    requestSha256: res && res.requestSha256 ? res.requestSha256 : null, outputSha256: res && res.ok ? res.outputSha256 || null : null,
    evBits: h && Array.isArray(h.evBits) ? h.evBits.slice() : null };
}
/** True when an --ev bridge result is a completed hero EV (the analyzers use only such an output). */
function completed(res, heroIndex) {
  if (!res || !res.ok || !isObj(res.output)) return false;
  const h = heroHand(res.output, heroIndex);
  return res.output.status === 'completed' && !!h && h.available !== false && h.status !== 'partial';
}

/** Runs the EV in one or two stages.
 *  a: {runEv(request, {timeoutMs}) -> bridge result (async), request (the stage-1 --ev request: samples, seed, policy, timeLimitMs, ...),
 *      potBB (the starting pot, bb), nonBb(evOut) -> reason | null (ICM etc.: ev-ci95 not judged), heroIndex, caps (evCapabilities),
 *      options ({enabled, timeBudgetMs}), remainingMs() -> ms left for the analysis, bridgeTimeoutMs (stage 1), nowMs}
 *  -> {final: the bridge result whose output is judged (stage 2 when it completed, else stage 1), finalRequest, runs: [record...],
 *      twoStage: {decision, decisionText, judged: 'first'|'second'|null, neededSamples, cap, capBy, ...}}. Never rejects on engine errors. */
async function runEvStages(a) {
  const Q = Qm(), now = a.nowMs || (() => Number(process.hrtime.bigint()) / 1e6);
  const o = Object.assign({}, DEFAULTS, a.options || {}), caps = a.caps || evCapabilities(null), req1 = Object.assign({}, a.request);
  const n1 = req1.samples, t0 = now();
  const r1 = await a.runEv(req1, { timeoutMs: a.bridgeTimeoutMs });
  const w1 = now() - t0;
  const judge = (res) => {
    if (!completed(res, a.heroIndex)) return res && res.ok ? Q.checkEvCi95({ ev: res.output }, a.potBB) : null;
    const nb = a.nonBb ? a.nonBb(res.output) : null; if (nb) return { id: Q.CHECKS.EV_CI95, status: Q.STATUS.NOT_RUN, measured: null, threshold: null, detail: nb };
    return fin(a.potBB) && a.potBB > 0 ? Q.checkEvCi95({ ev: res.output }, a.potBB) : null;
  };
  const c1 = judge(r1), rec1 = runRecord('first', req1, r1, w1, c1, a.heroIndex);
  const ts = { tool: TOOL, enabled: o.enabled, margin: MARGIN, timeSafety: TIME_SAFETY, formula: 'N2 = ceil(N1 x (h1 / t)^2 x ' + MARGIN + ')', timeBudgetMs: o.timeBudgetMs,
    engineMaxSamples: caps.maxSamples, engineMaxSamplesSource: caps.maxSamplesSource, firstSamples: n1, firstHalfWidthBB: rec1.halfWidthBB, thresholdBB: rec1.thresholdBB,
    neededSamples: null, timeCapSamples: null, cap: null, capBy: null, secondSamples: null, secondSeed: null, secondSeedOffset: null, streamsDisjoint: null, streamOverlap: null,
    decision: null, decisionText: null, judged: null, pooled: false };
  const done = (decision, final, finalReq, judged, runs) => { ts.decision = decision; ts.decisionText = DECISIONS[decision]; ts.judged = judged; for (const r of runs) r.judged = r.role === judged; return { final, finalRequest: finalReq, runs, twoStage: ts }; };
  if (!completed(r1, a.heroIndex)) return done(r1 && r1.ok ? 'incomplete' : 'notApplicable', r1, req1, r1 && r1.ok ? 'first' : null, [rec1]);
  if (!o.enabled) return done('disabled', r1, req1, 'first', [rec1]);
  if (!c1 || c1.status === Q.STATUS.PASS) return done(c1 ? 'notNeeded' : 'notApplicable', r1, req1, 'first', [rec1]);
  if (c1.status !== Q.STATUS.FAIL || !fin(c1.measured) || !fin(c1.threshold) || !(c1.measured > c1.threshold)) return done('notApplicable', r1, req1, 'first', [rec1]);
  const need = neededSamples(n1, c1.measured, c1.threshold); ts.neededSamples = need;
  const remaining = a.remainingMs ? a.remainingMs() : Infinity, budget = Math.max(0, Math.min(o.timeBudgetMs, remaining - 5000, ENGINE_TIME_LIMIT_MAX_MS));
  // no analysis time left for a second run (budget 0): capped by the time budget (not "no time cap", which would fall to the engine maximum)
  const tc = budget > 0 ? timeCap(n1, w1, rec1.workMs, budget) : { maxSamples: 0, perSampleMs: null, overheadMs: null, basis: 'no analysis time left for a second run (remaining time - 5 s <= 0)' };
  ts.timeCapSamples = tc.maxSamples; ts.timeCapBasis = tc.basis; ts.timeBudgetEffectiveMs = budget;
  ts.predictedPerSampleMs = tc.perSampleMs; ts.predictedOverheadMs = tc.overheadMs;
  const cap = Math.min(caps.maxSamples, tc.maxSamples === null ? caps.maxSamples : tc.maxSamples);
  ts.cap = cap; ts.capBy = cap === caps.maxSamples && (tc.maxSamples === null || tc.maxSamples >= caps.maxSamples) ? 'engine-maximum' : 'time-budget';
  if (!(need <= cap)) return done('capped', r1, req1, 'first', [rec1]);
  ts.capBy = null;
  const sd = secondSeed(req1.seed, n1, need); ts.secondSamples = need; ts.secondSeed = sd.seed; ts.secondSeedOffset = sd.offset; ts.streamsDisjoint = sd.disjoint;
  { const hand = rec1.hand; ts.streamOverlap = streamOverlap([{ seed: req1.seed, samples: n1, hand }, { seed: sd.seed, samples: need, hand }]); }
  const predicted = (fin(tc.overheadMs) ? tc.overheadMs : 0) + need * (fin(tc.perSampleMs) ? tc.perSampleMs : 0);
  // timeLimitMs from the CONFIGURED budget (not the remaining time), so the stage-2 request bytes do not depend on how long the analysis
  // took so far; the bridge timeout (bto) still stops the run when the analysis time runs out (the run is then recorded as failed)
  const req2 = Object.assign({}, req1, { samples: need, seed: sd.seed, timeLimitMs: Math.max(100, Math.min(ENGINE_TIME_LIMIT_MAX_MS, o.timeBudgetMs)) });
  ts.predictedSecondMs = Math.round(predicted);
  const bto = Math.max(MB.LIMITS.timeoutMs.min, Math.min(MB.LIMITS.timeoutMs.max, req2.timeLimitMs + 60000, Math.max(MB.LIMITS.timeoutMs.min, remaining)));
  const t2 = now(), r2 = await a.runEv(req2, { timeoutMs: bto }), w2 = now() - t2;
  const c2 = judge(r2), rec2 = runRecord('second', req2, r2, w2, c2, a.heroIndex);
  if (!completed(r2, a.heroIndex)) return done('secondFailed', r1, req1, 'first', [rec1, rec2]);
  return done('secondRun', r2, req2, 'second', [rec1, rec2]);
}

/** The ev-ci95 check of the judged run, annotated with the two-stage record (the stage-1 FAIL of a capped or failed stage 2 says so and
 *  names the samples needed). The status and the measured value are those of analysis/quality.cjs for the judged output. */
function annotateEvCheck(check, ts) {
  if (!isObj(check) || !isObj(ts)) return check;
  const c = Object.assign({}, check), d = isObj(c.detail) ? Object.assign({}, c.detail) : c.detail === null || c.detail === undefined ? {} : { text: c.detail };
  d.twoStage = { decision: ts.decision, judged: ts.judged, firstSamples: ts.firstSamples, neededSamples: ts.neededSamples, cap: ts.cap, capBy: ts.capBy, secondSamples: ts.secondSamples, secondSeed: ts.secondSeed, pooled: false };
  c.detail = d;
  if (ts.judged === 'second') c.method = (c.method || '') + ' - the independent second EV run alone (' + ts.secondSamples + ' samples, seed ' + ts.secondSeed + '; never pooled with the first)';
  else if (ts.decision === 'capped') c.method = (c.method || '') + ' - first run; samples needed ' + ts.neededSamples + ' > cap ' + ts.cap + ' (' + ts.capBy + '): no second run';
  else if (ts.decision === 'secondFailed') c.method = (c.method || '') + ' - first run; the second EV run failed or did not complete';
  return c;
}

/** The labelled warnings of a two-stage EV ({code, message}; codes in src/solver-analysis-result.js WARNING_CODES). */
function stageWarnings(stg) {
  const ts = stg && stg.twoStage, r = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : x), out = [];
  if (!ts) return out;
  if (ts.decision === 'secondRun') out.push({ code: 'ev-second-run', message: 'Two-stage EV: the first EV (' + ts.firstSamples + ' samples) had a 95 % half width of ' + r(ts.firstHalfWidthBB) + ' bb, above ' + r(ts.thresholdBB) + ' bb (2 % of the pot); an independent second EV with ' + ts.secondSamples + ' samples (seed ' + ts.secondSeed + ') is shown and judged alone (never pooled with the first)' });
  else if (ts.decision === 'capped') out.push({ code: 'ev-samples-capped', message: 'Two-stage EV: ' + ts.neededSamples + ' samples would be needed for a 95 % half width within 2 % of the pot (first run: ' + ts.firstSamples + ' samples, ' + r(ts.firstHalfWidthBB) + ' bb vs ' + r(ts.thresholdBB) + ' bb), above the cap ' + ts.cap + ' (' + ts.capBy + '); no second run, ev-ci95 stays FAIL' });
  if (ts.streamsDisjoint === false) out.push({ code: 'ev-second-seed-shared', message: 'Two-stage EV: no second seed s1 + k (k <= ' + SECOND_SEED_TRIES + ') gave block streams that start at no start of the first run; seed ' + ts.secondSeed + ' was used and shares streams with the first run (recorded: streamsDisjoint false)' });
  if (ts.decision === 'secondFailed') { const r2 = stg.runs[1] || {}; out.push({ code: 'ev-second-run-failed', message: 'Two-stage EV: the second EV run (' + ts.secondSamples + ' samples, seed ' + ts.secondSeed + ') ' + (r2.ok ? 'ended ' + r2.status : 'failed (' + (r2.code || '?') + ')') + '; the first run is shown and its ev-ci95 FAIL stands' }); }
  return out;
}

// ------------------------------------------------------------------------------------------------------------- fallback by action
/** Per-action fallback contribution (design 3.2 item 4) from the judged hero EV hand and the result's actions ({id, label, slot, frequency}).
 *  policy: the EV policy used. Shares are the engine's probability-weighted shares of each action's terminal mass; averageShare under
 *  policy "average" is 1 - fallbackShare (every path either used a fallback or only average rows), labelled as derived. */
function fallbackByAction(hand, coverage, actions, policy, evRun) {
  const acts = Array.isArray(actions) ? actions : [];
  if (!isObj(hand) || !Array.isArray(hand.fallbackShare)) return { available: false, reason: 'no completed EV with per-action fallback shares', policy: policy || null, evRun: evRun || null, actions: [] };
  const cov = isObj(coverage) ? coverage : {}, at = policy === 'averageThenCurrent';
  const rows = acts.map((a) => {
    const s = a.slot, fb = fin(hand.fallbackShare[s]) ? hand.fallbackShare[s] : null;
    const cu = Array.isArray(hand.currentShare) && fin(hand.currentShare[s]) ? hand.currentShare[s] : at ? null : 0;
    let av = Array.isArray(hand.averageShare) && fin(hand.averageShare[s]) ? hand.averageShare[s] : null, avSrc = av === null ? null : 'engine';
    if (av === null && !at && fb !== null) { av = Math.max(0, 1 - fb); avSrc = 'derived: 1 - fallbackShare (policy average: a path uses a fallback or only average rows)'; }
    return { id: a.id, label: a.label || a.id, slot: s, frequency: fin(a.frequency) ? a.frequency : null, fallbackShare: fb, currentShare: cu, averageShare: av, averageShareSource: avSrc,
      contribution: fin(a.frequency) && fb !== null ? a.frequency * fb : null, currentContribution: fin(a.frequency) && fin(cu) ? a.frequency * cu : null };
  });
  const sum = (k) => (rows.every((r) => fin(r[k])) ? rows.reduce((x, r) => x + r[k], 0) : null);
  const maxOf = (k) => { const v = rows.map((r) => r[k]).filter(fin); return v.length ? Math.max(...v) : null; };
  return { available: true, policy: policy || 'average', evRun: evRun || 'first', actions: rows,
    maxActionFallbackShare: fin(cov.maxActionFallbackShare) ? cov.maxActionFallbackShare : maxOf('fallbackShare'), maxActionCurrentShare: fin(cov.maxActionCurrentShare) ? cov.maxActionCurrentShare : at ? maxOf('currentShare') : 0,
    nodeFallbackShare: sum('contribution'), nodeCurrentShare: sum('currentContribution'),
    method: 'mwcli --ev per action: the probability-weighted share of the action\'s terminal mass reached through a fallback (no usable row; uniform), through a current-strategy row (policy averageThenCurrent) or through average rows only; contribution = frequency x fallbackShare, their sum = the hero\'s fallback share at this node under its average strategy' };
}
/** The reported (NOT gating) current-continuation figure: the largest share of an action's EV mass that used a current-strategy row. */
function currentContinuation(fba) {
  if (!isObj(fba) || !fba.available) return { reported: true, gating: false, policy: isObj(fba) ? fba.policy : null, maxActionCurrentShare: null, nodeCurrentShare: null, detail: 'no completed EV' };
  return { reported: true, gating: false, policy: fba.policy, maxActionCurrentShare: fba.maxActionCurrentShare, nodeCurrentShare: fba.nodeCurrentShare,
    detail: fba.policy === 'averageThenCurrent' ? 'share of EV mass through rows whose average sum is 0 (the regret-matched current strategy is used there); reported, not a gate' : 'policy average: no current-strategy rows are used (0 by construction)' };
}
/** Per-action fields for the result's actions (averageShare, currentShare) from the judged hand. */
function actionShares(hand, slot) {
  const g = (k) => (isObj(hand) && Array.isArray(hand[k]) && fin(hand[k][slot]) ? hand[k][slot] : null);
  return { averageShare: g('averageShare'), currentShare: g('currentShare') };
}

module.exports = Object.freeze({ TOOL, MARGIN, TIME_SAFETY, ENGINE_MAX_SAMPLES_FALLBACK, ENGINE_TIME_LIMIT_MAX_MS, BLOCK, POLICIES, DEFAULTS, BOUNDS, DECISIONS,
  SECOND_SEED_TRIES, WEYL_INC, WEYL_INV, OVERLAP_WINDOWS,
  normaliseOptions, evCapabilities, choosePolicy, nonBbReason, neededSamples, workMsOf, timeCap, streamsDisjoint, secondSeed, blockStarts, streamOverlap, heroHand, completed, runEvStages, annotateEvCheck, stageWarnings,
  fallbackByAction, currentContinuation, actionShares });
