'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M): the MEASURED HARDWARE RULE (Node only, pure: no process, no file, no network).
 *
 * Review finding S-R4: the 5.36 `mwcli --hardware` suggestion (threadsDeal = min(L, 8), batchDeals 8) is a fixed heuristic. This module
 * holds the rule derived from measured deal-stream speed-ups (the Milestone 6.4 PC run and the clean timings of
 * tools/thread-sweep-0370m65.cjs) and applies it to a machine:
 *
 *   recommend(machine, limits, rule?) -> {threadsShared, threadsDeal, batchDeals, memMiB, uncapped{...}, cappedBy[], limitedBy, measuredSpeedup,
 *                                         provisional, basis, ruleVersion}
 *     machine: {logicalProcessors, availableMemoryMiB, engineMemoryMiB?}   (engineMemoryMiB: the engine's own --hardware memoryMiB)
 *     limits:  {maxThreads, memCapMiB}                                     (configurable: the service maximum or the user's caps)
 *   usefulThreads(B, maxT) -> the thread counts that shorten the longest per-thread share of a batch of B deals (ceil(B/T) falls)
 *   deriveRule(sweepReport, opts?) -> the rule from the PC baseline points plus the clean timings of a sweep report
 *   ruleText(rule) -> the exact text for the solver's --hardware `basis` (the main thread applies it to the solver tree)
 *   amdahlFit(points), kneeThreads(s, e) -> a PREDICTION (diagnostic only: never used for a recommendation; review finding M1-R1)
 *
 * The rule (RULE below, version 2; review finding M1-R1: only MEASURED thread counts are recommended):
 *   threadsShared = 1                (measured: the shared action stream trains on ONE traversal thread whatever the threads argument says)
 *   threadsDeal   = among the thread counts T <= min(logicalProcessors, batchDeals, maxThreads) that are useful for the batch
 *                   (ceil(B / T) < ceil(B / (T - 1)): 1, 2, 3, 4, 8 for B = 8 - the engine shares a batch's deals in contiguous parts,
 *                   so 5..7 threads leave a thread with 2 deals as 4 threads do; its auto ladder T, ceil(T/2), .. never tries 4 from 5)
 *                   and that have a MEASURED clean speed-up S(T) with S(T) / T >= 0.5, the one with the highest S(T); a larger T replaces a
 *                   smaller one only when it is at least 3 % faster. Several measurements of one T (machines): the lowest counts.
 *                   A count never measured is never recommended.
 *   batchDeals    = 8                (larger batches are another strategy sample and were not measured to converge better per deal)
 *   memMiB        = min(engineMemoryMiB if given else floor(available x 0.5), 16384, memCapMiB)   (review finding M1-R11: 16384 in both cases)
 * Every recommended setting keeps training deterministic (state SHA-256 independent of the thread count, checkpoint continuation equal
 * to the uninterrupted run: thread sweep). Advice only: nothing is applied. */

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isPosInt = (v) => Number.isSafeInteger(v) && v > 0;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r3 = (x) => Math.round(x * 1000) / 1000;

/** Least-squares serial fraction from points [{threads, speedup}] (threads > 1): 1/S - 1/T = s (1 - 1/T). Clamped to [0.001, 1].
 *  A PREDICTION model only (diagnostic): the engine's scheduling (contiguous deal shares, the auto thread ladder) is not Amdahl. */
function amdahlFit(points) {
  let num = 0, den = 0, n = 0;
  for (const p of points || []) { if (!isObj(p) || !(p.threads > 1) || !(p.speedup > 0)) continue; const x = 1 - 1 / p.threads, y = 1 / p.speedup - 1 / p.threads; num += x * y; den += x * x; n++; }
  if (!n || !(den > 0)) return null;
  return Math.min(1, Math.max(0.001, num / den));
}
const amdahl = (s, T) => 1 / (s + (1 - s) / T);
/** Largest integer T >= 1 with amdahl(s, T) / T >= e (prediction, diagnostic only). */
function kneeThreads(s, e) {
  if (!fin(s) || !(s > 0) || !(e > 0 && e <= 1)) return 1;
  if (s >= 1) return 1;
  const t = (1 / e - 1 + s) / s;   // from 1 / (s T + 1 - s) >= e
  return Math.max(1, Math.floor(t + 1e-9));
}
/** Thread counts 1..min(B, maxT) that shorten the longest per-thread share of a batch of B deals. */
function usefulThreads(B, maxT) {
  const b = isPosInt(B) ? B : 1, top = Math.min(b, isPosInt(maxT) ? maxT : b), out = [];
  for (let T = 1; T <= top; T++) if (T === 1 || Math.ceil(b / T) < Math.ceil(b / (T - 1))) out.push(T);
  return out;
}

/* The measured points the rule in force rests on. The values are written here, not read at run time, so that the recommendation does
 * not depend on a file; tests/performance-0370m65.test.cjs checks them against the evidence files. */
const MEASURED = Object.freeze({
  batch8: Object.freeze([
    // 6.4 on the target PC (i7-13700F, 24 logical, Windows, 5.35): deal stream batch 8, 500,000 deals, mwcli wallSeconds 1 thread
    // 12.057948 s, 2 threads 7.346861 s (62,368 of 62,500 batches on 2 threads). ONE run per thread count, and NO load evidence: Node's
    // os.loadavg() is always [0, 0, 0] on Windows and the 6.4 tool took no busy-CPU sample (review finding M1-R2).
    Object.freeze({ threads: 2, speedup: 12.057948 / 7.346861, runs: 1, loadEvidence: 'none (Windows: no load average; no busy-CPU sample in the 6.4 tool)',
      machine: 'i7-13700F PC (24 logical), Windows, EightMax 5.35, 500,000 deals', evidence: 'evidence/0.37.0-m65/perf/pc-6.4/performance.json (Milestone 6.4 PC run, section 2)' }),
    // the development machine (Xeon, 4 logical, Linux, 5.36 build 5a3e3ca9760c913f): deal stream batch 8, 200,000 deals, median of 2 clean
    // runs (after the cool-down; about one CPU busy with other work before and during every run): 1 thread 6.892537 s, 2 threads
    // 4.526279 s (99.2 % of the batches on 2 threads). At 4 threads the engine's auto choice ran 99.6 % of the batches on 2 threads, so
    // no 4-thread point exists (fix pass sweep).
    Object.freeze({ threads: 2, speedup: 6.892537 / 4.526279, runs: 2, loadEvidence: 'clean by the timing rule (load <= 1.5 after a cool-down, <= 1.5 CPUs busy with other work before and during; about 1 CPU of other work)',
      machine: 'Xeon development machine (4 logical), Linux, EightMax 5.36, 200,000 deals', evidence: 'evidence/0.37.0-m65/perf/dev-linux/thread-sweep-3.json (fix pass sweep, summary 5.36 deal8)' }),
  ]),
});
const RULE = Object.freeze({
  version: 2,
  threadsShared: 1,
  batchDeals: 8,
  efficiencyFloor: 0.5,
  minGain: 0.03,
  points: MEASURED.batch8,
  memory: Object.freeze({ availableShare: 0.5, maxMiB: 16384 }),
  measuredOn: Object.freeze(['i7-13700F PC (24 logical, 16 GB), Windows, 5.35: 1 and 2 threads, one run each, no load evidence (Milestone 6.4 PC run)',
    'Xeon development machine (4 logical, Linux), 5.36: 1, 2 and 4 threads, 2 clean runs each; 4 threads ran on 2 (engine auto choice), so no 4-thread point (package M fix pass)']),
  provisional: true,
  confirmBy: 'the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: tools/thread-sweep-0370m65.cjs --threads 1,2,4,6,8,12,16,24)',
});

/** Per thread count the lowest measured speed-up (several machines: the conservative figure). */
function pointsByThreads(points) {
  const by = new Map();
  for (const p of points || []) { if (!isObj(p) || !isPosInt(p.threads) || !(p.speedup > 0)) continue; const q = by.get(p.threads); if (!q || p.speedup < q.speedup) by.set(p.threads, p); }
  return by;
}
/** The measured choice for T <= cap: {threads, speedup, point} (1 thread when nothing qualifies). */
function choose(rule, cap) {
  const r = rule || RULE, by = pointsByThreads(r.points), cands = usefulThreads(r.batchDeals, cap);
  let best = { threads: 1, speedup: 1, point: null };
  for (const T of cands) {
    if (T === 1) continue;
    const p = by.get(T); if (!p) continue;
    if (p.speedup / T < r.efficiencyFloor) continue;
    if (p.speedup >= best.speedup * (1 + r.minGain)) best = { threads: T, speedup: p.speedup, point: p };
  }
  return best;
}

/** The exact text of the solver's --hardware basis for a rule. */
function ruleText(rule) {
  const r = rule || RULE, pts = (r.points || []).filter((p) => isObj(p) && isPosInt(p.threads) && p.speedup > 0).slice().sort((a, b) => a.threads - b.threads);
  const best = choose(r, Infinity);
  return 'Measured rule v' + r.version + ' (EightMax Test Workbench 0.37.0 M6.5 package M), advice only, never applied by the engine: '
    + 'threadsShared ' + r.threadsShared + ' (actionStreams shared trains on one traversal thread whatever the thread argument says: measured); '
    + 'threadsDeal = the thread count T <= min(logicalProcessors, batchDeals) with the highest MEASURED actionStreams deal speed-up S(T) at batchDeals ' + r.batchDeals
    + ', among the counts that shorten the longest per-thread share of a batch (' + usefulThreads(r.batchDeals).join(', ') + ' for batchDeals ' + r.batchDeals + ') and keep S(T) / T >= ' + r.efficiencyFloor
    + '; a larger T only when at least ' + Math.round(r.minGain * 100) + ' % faster; a count never measured is never recommended; several measurements of one count: the lowest counts. Measured: '
    + (pts.length ? pts.map((p) => p.threads + ' threads ' + r3(p.speedup) + 'x (' + p.machine + (p.runs ? ', ' + p.runs + ' run(s) per count' : '') + (p.loadEvidence ? ', load evidence: ' + p.loadEvidence : '') + ')').join('; ') : 'nothing')
    + ' -> threadsDeal = min(' + best.threads + ', logicalProcessors); batchDeals ' + r.batchDeals + '; memoryMiB min(availableMemoryMiB * ' + r.memory.availableShare + ', ' + r.memory.maxMiB + '). '
    + (r.provisional ? 'Provisional until ' + r.confirmBy + '. ' : '')
    + 'Every recommended setting trains the same state at any thread count and resumes a checkpoint to the uninterrupted state (thread sweep, state SHA-256).';
}

/** The recommendation for one machine under configurable limits. */
function recommend(machine, limits, rule) {
  const m = isObj(machine) ? machine : {}, l = isObj(limits) ? limits : {}, r = rule || RULE;
  const L = isPosInt(m.logicalProcessors) ? m.logicalProcessors : 1;
  const maxT = isPosInt(l.maxThreads) ? l.maxThreads : Infinity, capM = fin(l.memCapMiB) && l.memCapMiB > 0 ? Math.floor(l.memCapMiB) : Infinity;
  const un = choose(r, Math.min(L, r.batchDeals)), cap = choose(r, Math.min(L, r.batchDeals, maxT));
  const avail = fin(m.availableMemoryMiB) && m.availableMemoryMiB > 0 ? m.availableMemoryMiB : null;
  const base = fin(m.engineMemoryMiB) && m.engineMemoryMiB > 0 ? Math.floor(m.engineMemoryMiB) : avail !== null ? Math.floor(avail * r.memory.availableShare) : null;
  const uMem = base === null ? null : Math.min(base, r.memory.maxMiB);
  const memMiB = uMem === null ? (capM === Infinity ? null : capM) : Math.min(uMem, capM);
  const cappedBy = []; if (cap.threads < un.threads) cappedBy.push('maxThreads ' + maxT); if (uMem !== null && uMem > capM) cappedBy.push('memCapMiB ' + capM);
  let limitedBy;
  if (cap.threads < un.threads) limitedBy = 'the configured maximum of ' + maxT + ' thread(s)';
  else if (cap.point) limitedBy = 'the largest measured useful thread count (' + cap.threads + ' threads: ' + r3(cap.speedup) + 'x measured, ' + cap.point.machine + ')';
  else limitedBy = L < 2 ? '1 logical processor' : 'no measured speed-up for 2 or more threads';
  return { threadsShared: r.threadsShared, threadsDeal: cap.threads, batchDeals: r.batchDeals, memMiB,
    uncapped: { threadsDeal: un.threads, memMiB: uMem }, cappedBy, limitedBy, measuredSpeedup: r3(cap.speedup), measured: true,
    provisional: !!r.provisional, basis: ruleText(r), ruleVersion: r.version };
}

/** The rule from a sweep report: the clean, not oversubscribed batch-B deal-stream speed-ups of 5.36 (else of the first engine) whose
 *  updates mostly ran at the requested thread count, added to the baseline points of RULE (per T the lowest counts).
 *  Returns {engine, perBatch, cleanPoints, points, rejectedPoints, rule, text, note} or null. */
function deriveRule(rep, opts) {
  const o = isObj(opts) ? opts : {};
  if (!isObj(rep) || !Array.isArray(rep.summary)) return null;
  const B = RULE.batchDeals, minShare = fin(o.minShareAtRequested) ? o.minShareAtRequested : 0.5;
  const eng = rep.summary.some((s) => s.engine === '5.36') ? '5.36' : rep.summary.length ? rep.summary[0].engine : null;
  const shared = rep.summary.filter((s) => s.stream === 'shared');
  const sharedMax = [...new Set(shared.flatMap((s) => s.maxThreadsInUpdate || s.threadsUsed || []))];
  const m = rep.machine || {}, where = (m.cpuModel || '?') + ' (' + (m.logicalCpus || '?') + ' logical), ' + (m.platform || '?') + ', ' + eng;
  const perBatch = {}, rejected = [];
  for (const s of rep.summary.filter((x) => x.engine === eng && x.stream === 'deal')) {
    const b = s.batchDeals; perBatch[b] = perBatch[b] || { batchDeals: b, points: [], allPoints: [] };
    if (s.threads > 1 && s.speedup !== null) perBatch[b].allPoints.push({ threads: s.threads, speedup: s.speedup, timing: s.timing, shareAtRequested: s.shareAtRequested === undefined ? null : s.shareAtRequested });
    if (!(s.threads > 1)) continue;
    if (!s.usableForScaling) continue;
    if (fin(s.shareAtRequested) && s.shareAtRequested < minShare) { rejected.push({ batchDeals: b, threads: s.threads, speedup: s.speedupClean, reason: 'only ' + s.shareAtRequested + ' of the updates ran at ' + s.threads + ' threads (< ' + minShare + ')' }); continue; }
    perBatch[b].points.push({ threads: s.threads, speedup: s.speedupClean, runs: s.cleanRuns, shareAtRequested: s.shareAtRequested === undefined ? null : s.shareAtRequested, machine: where, loadEvidence: 'clean by the timing rule of the sweep' });
  }
  for (const b of Object.keys(perBatch)) {
    const x = perBatch[b];
    x.choice = choose(Object.assign({}, RULE, { batchDeals: Number(b), points: x.points }), Number(b)).threads;
    x.predictionOnly = { serialFraction: amdahlFit(x.points), serialFractionAllTimings: amdahlFit(x.allPoints), note: 'Amdahl fit: a prediction, never used for the recommendation' };
  }
  const q = Array.isArray(rep.streamsCompared) ? rep.streamsCompared : [];
  const qOf = (b) => { const c = q.find((y) => y.config === 'deal' + b); return c && c.equalDeals ? c.equalDeals.distance : null; };
  const clean = perBatch[B] ? perBatch[B].points : [];
  const points = RULE.points.map((p) => Object.assign({}, p)).concat(clean);
  const logical = isPosInt(m.logicalCpus) ? m.logicalCpus : 1;
  const swept = Array.isArray(rep.parameters && rep.parameters.threads) ? rep.parameters.threads : [];
  const need = usefulThreads(B, Math.min(B, logical)).filter((T) => T > 1 && swept.includes(T));
  const complete = need.length > 0 && need.every((T) => clean.some((p) => p.threads === T));
  const rule = Object.assign({}, RULE, { points, measuredOn: RULE.measuredOn.concat(clean.length ? [where + ': ' + clean.map((p) => p.threads + ' threads ' + p.speedup + 'x').join(', ') + ' (clean timings of this sweep)'] : []),
    provisional: o.provisional === true || !complete });
  return { engine: eng, sharedMaxThreadsInUpdate: sharedMax, sharedOneThread: sharedMax.length === 1 && sharedMax[0] === 1, perBatch,
    distanceAtEqualDeals: Object.fromEntries(Object.keys(perBatch).map((b) => [b, qOf(b)]).concat([['shared', (q.find((y) => y.config === 'shared') || { equalDeals: {} }).equalDeals.distance]])),
    cleanPoints: clean.length, points, rejectedPoints: rejected, rule, text: ruleText(rule), choiceOnThisMachine: choose(rule, Math.min(logical, B)).threads,
    note: clean.length ? 'the measured points of the rule in force (RULE.points) plus the clean batch-' + B + ' points of this sweep' + (complete ? '' : ' (not every useful thread count measured cleanly: provisional)') : 'no clean batch-' + B + ' timing in this sweep: the rule rests on the measured points of the rule in force only (NOT MEASURED CLEANLY here)' };
}

module.exports = Object.freeze({ RULE, MEASURED, amdahl, amdahlFit, kneeThreads, usefulThreads, pointsByThreads, choose, ruleText, recommend, deriveRule });
