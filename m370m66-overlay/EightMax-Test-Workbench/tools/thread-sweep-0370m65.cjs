#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M): THREAD SWEEP of the EightMax MCCFR trainer (OFFLINE analysis only).
 *
 *   node tools/thread-sweep-0370m65.cjs --out DIR [--threads 1,2,4,6,8,12,16,24] [--deals 500000] [--batches 8,16,32] [--repeats 2]
 *        [--engines 5.35,5.36] [--engine536 PATH] [--engine535 PATH] [--mem-mib 2048] [--ref-deals N] [--ref-mem-mib M]
 *        [--ref-seed 7] [--game halfstreet-s050-r13] [--game-deals 50000,200000,800000] [--thread-choice auto|fixed] [--max-load 1.5]
 *        [--cooldown-s 120] [--fixed-deals 16000] [--no-quality] [--no-continuation] [--no-equal-time] [--machine-note TEXT] [--timeout-min 60]
 *   node tools/thread-sweep-0370m65.cjs --report RESULT.json [--md OUT.md]     (Markdown again from a result)
 *   node tools/thread-sweep-0370m65.cjs --report RESULT.json --recompute --out-json NEW.json [--md NEW.md]
 *        (summaries, reproducibility, checks and the rule computed again from the recorded runs by this version of the tool; no engine run)
 *   node tools/thread-sweep-0370m65.cjs --report RESULT.json --rule-derivation OUT.json
 *        (the rule derived from the report, the rule in force, its text, the provisional PC recommendation and examples; no engine run)
 *
 * Spot: the first-integration decision (examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl action 7, the 6.4
 * translator, default menus, compact abstraction, node path [2,0,0], BB = range seat 3). Stream configurations: the default shared action
 * stream (batchDeals 1) and the deal streams with batchDeals B for every --batches value (the training argument is deals / B).
 * For every engine x configuration x thread count x repeat: mwcli wall seconds (its own wallSeconds) and the bridge's wall ms, deals per
 * second, CPU % (user + sys of the process over its wall time; Linux only, /proc/self/stat of this process: children's times), peak
 * RSS (mwcli's processPeakRssMiB), table MiB, maxThreadsInUpdate (mwcli's `threads`: the MOST threads any single update used, not the
 * threads the training used; review finding M1-R5), threadChoice.updatesByThreads and shareAtRequested (the share of the updates that ran
 * at the requested count), the state SHA-256, the machine conditions before and after (1-minute load average, other mwcli / node
 * processes, CPU busy share; before every timed run a cool-down waits up to --cooldown-s for load and busy CPUs <= --max-load), the
 * other work DURING the run, and the timing label (clean | under load, tools/perf-common-0370m65.cjs timingLabel). Threads above the
 * logical CPU count are labelled OVERSUBSCRIBED and run after every other thread count (their load does not reach the other timings).
 * A fixed-choice determinism pass (EIGHTMAX_THREAD_CHOICE=fixed: every update of a deal batch uses all the threads asked, the engine's
 * validation mode; --fixed-deals deals) runs every deal configuration at every thread count (review finding M1-R7).
 * Summaries: speed-up against 1 thread and the synchronisation overhead (1 - speed-up / threads) from clean, not oversubscribed timings
 * only; reproducibility (one state SHA-256 across thread counts and repeats, and across engines); checkpoint continuation (D/2 deals at
 * 1 thread, resumed to D at the largest measured thread count = the uninterrupted state); quality: the frequency distance of the hero's
 * node (reach-weighted mean total variation of every hand's average strategy) against a long reference run (5.36, shared stream,
 * --ref-deals, default 1,000,000: it must fit --ref-mem-mib, see referenceFits) at equal deals and, for the deal streams, at equal wall time (a run of deals x wallShared / wallDeal at
 * the fastest thread count), plus the exact best-response exploitability (--gain exact-hu) of a reference game
 * (tools/reference-games-0370m65.cjs) per stream at several budgets. Convergence per second = distance (or exploitability) reduction
 * per wall second. The measured --hardware rule (analysis/hardware-rule-0370m65.cjs deriveRule) is computed from the clean rows.
 * Writes thread-sweep.json and thread-sweep.md into --out. Exit 0: every run completed and every reproducibility and continuation check
 * held; 1: a run failed, a check failed or an engine was not found (NOT RUN is never a pass); 2: usage or setup error.
 * Every engine run goes through analysis/mwcli-bridge.cjs (this file starts no process); state files live in a temp work base that is
 * deleted afterwards (each state right after its hash and node query). No GTO percentage anywhere. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const PC = require('./perf-common-0370m65.cjs'), HW = require('../analysis/hardware-rule-0370m65.cjs');
const MB = require('../analysis/mwcli-bridge.cjs');

const TOOL = 'tools/thread-sweep-0370m65.cjs', FORMAT = 'eightmax-workbench-thread-sweep';
const ROOT = PC.ROOT;
const FI_FILE = 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl';
const DEFAULTS = Object.freeze({ threads: [1, 2, 4, 6, 8, 12, 16, 24], deals: 500000, batches: [8, 16, 32], repeats: 2, memMiB: 2048, refDeals: 1000000,
  refSeed: 7, game: 'halfstreet-s050-r13', gameDeals: [50000, 200000, 800000], threadChoice: 'auto', maxLoad: PC.MAX_LOAD, timeoutMin: 60, cooldownS: 120, fixedDeals: 16000 });
/* Measured limits of the first-integration shared stream (memory-bench evidence, evidence/0.37.0-m65/perf/dev-linux/memory-bench.json: the
 * 5.36 limit at 2048 MiB is 1,178,385 deals; 5.35 stops at 731,132). A reference above the limit stops early and the quality comparison is
 * NOT RUN (review finding M1-R3), so the sweep refuses such a reference before it starts. */
const REF_LIMITS = Object.freeze({ '5.36': Object.freeze({ 2048: 1178385 }), '5.35': Object.freeze({ 2048: 731132 }) });
/** {fits: true|false|null (not known), limit, basis} for a reference of `deals` at `memMiB` on engine `id`. Limits scale at least
 *  linearly with the memory argument (more memory never stops a training earlier), so the 2048 MiB limit bounds every larger argument. */
function referenceFits(id, deals, memMiB) {
  const L = REF_LIMITS[id]; if (!L) return { fits: null, limit: null, basis: 'no measured limit for ' + id };
  const ks = Object.keys(L).map(Number).filter((k) => k <= memMiB).sort((a, b) => b - a);
  if (!ks.length) return { fits: null, limit: null, basis: 'no measured limit at or below ' + memMiB + ' MiB' };
  const lim = L[ks[0]];
  if (deals <= lim) return { fits: true, limit: lim, basis: id + ' limit ' + lim + ' deals at ' + ks[0] + ' MiB (memory benchmark)' };
  return { fits: ks[0] === memMiB ? false : null, limit: lim, basis: id + ' limit ' + lim + ' deals at ' + ks[0] + ' MiB (memory benchmark); ' + memMiB + ' MiB not measured' };
}
const { r2, r3, r4, sha256 } = PC;

// ------------------------------------------------------------------------------------------------------------------- specs
function fiSpecs(batches) {
  const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T = require('../src/solver-translate-535.js');
  const rec = fs.readFileSync(path.join(ROOT, ...FI_FILE.split('/')), 'utf8').split('\n').filter(Boolean)[0];
  const dp = HR.decisionPoint(RH.parseJsonl(rec).records[0], 7);
  const sh = T.translate(dp, {}); if (!sh.ok) throw new Error('translation failed: ' + sh.code);
  const cfgs = [{ key: 'shared', stream: 'shared', batch: 1, spec: sh.spec }];
  for (const b of batches) { const d = T.translate(dp, { actionStreams: 'deal', batchDeals: b }); if (!d.ok) throw new Error('translation failed (batch ' + b + '): ' + d.code); cfgs.push({ key: 'deal' + b, stream: 'deal', batch: b, spec: d.spec }); }
  for (const c of cfgs) { c.specText = JSON.stringify(c.spec); c.specSha256 = sha256(c.specText); }
  return { cfgs, node: { path: sh.node.path.slice(), board: sh.node.board.slice(), rangeSeat: sh.node.rangeSeat, offset: 0, limit: 1326 }, heroIndex: sh.heroRangeIndex };
}
function gameSpecs(gameId, batches) {
  const RG = require('./reference-games-0370m65.cjs');
  const base = RG.mccfrSpec(RG.gameOf(gameId), 1);
  const cfgs = [{ key: 'shared', stream: 'shared', batch: 1, spec: Object.assign({}, base, { actionStreams: 'shared', batchDeals: 1 }) }];
  for (const b of batches) cfgs.push({ key: 'deal' + b, stream: 'deal', batch: b, spec: Object.assign({}, base, { actionStreams: 'deal', batchDeals: b }) });
  for (const c of cfgs) { c.specText = JSON.stringify(c.spec); c.specSha256 = sha256(c.specText); }
  return cfgs;
}
const CVspec = (ctx, seed) => require('./convergence-0370m65.cjs').applySeed(ctx.fi.cfgs[0].spec, seed);
const roundTo = (x, b) => Math.max(b, Math.round(x / b) * b);

// ------------------------------------------------------------------------------------------------------------------- one run
/** The share of a run's updates that used the requested thread count. mwcli's `threads` is the most threads ANY update used (review
 *  finding M1-R5), so it says nothing about the others: the share comes from threadChoice.updatesByThreads (auto choice). With
 *  EIGHTMAX_THREAD_CHOICE=fixed every update of a deal batch uses all the threads asked (engine source, mw_es_impl.hpp) and
 *  updatesByThreads stays empty. The shared stream (batchDeals 1) trains on one thread. */
function shareAtRequested(row) {
  const T = row.threadsRequested, u = row.updatesByThreads;
  if (row.stream === 'shared') return { shareAtRequested: null, shareBasis: 'shared stream: one traversal thread (not applicable)' };
  if (T === 1) return { shareAtRequested: 1, shareBasis: '1 thread' };
  if (row.threadChoice === 'fixed') return { shareAtRequested: row.maxThreadsInUpdate === T ? 1 : null, shareBasis: 'EIGHTMAX_THREAD_CHOICE=fixed: every update uses all the threads asked (engine source); mwcli threads ' + row.maxThreadsInUpdate };
  const n = u && typeof u === 'object' ? Object.values(u).reduce((a, b) => a + b, 0) : 0;
  if (!n) return { shareAtRequested: null, shareBasis: 'no updatesByThreads reported' };
  return { shareAtRequested: r4((u[String(T)] || 0) / n), shareBasis: 'threadChoice.updatesByThreads: ' + (u[String(T)] || 0) + ' of ' + n + ' updates at ' + T + ' threads' };
}
/** Trains `deals` deals of cfg with `threads` threads (resume from inState when given). Returns {row, statePath}. */
async function trainRun(ctx, eng, cfg, deals, threads, extra) {
  const x = extra || {};
  const dir = fs.mkdtempSync(path.join(ctx.workBase, 'run-')), sp = path.join(dir, 'spec.json'), st = path.join(dir, 'out.state');
  fs.writeFileSync(sp, cfg.specText);
  // mwcli's ITERATIONS argument is the number of updates to ADD (a resume adds them to the deals of in.state)
  const args = [sp, String((deals - (x.resumedFrom || 0)) / cfg.batch), String(threads), st, String(x.memMiB || ctx.memMiB)];
  if (x.inState) args.push(x.inState);
  const choice = x.threadChoice || ctx.threadChoice, env = choice === 'fixed' ? { EIGHTMAX_THREAD_CHOICE: 'fixed' } : {};
  const timed = x.purpose === undefined || x.purpose === 'sweep' || x.purpose === 'equal-time';
  const cooldown = timed && ctx.cooldownMs > 0 ? { maxLoad: ctx.maxLoad, maxWaitMs: ctx.cooldownMs } : null;
  const t = await PC.timedRun(eng.bridge, args, { timeoutMs: ctx.timeoutMs, cwd: dir, env, sampleMs: x.quick ? 200 : 1000, cooldown });
  const L = ctx.logical;
  const row = { engine: eng.id, config: cfg.key, stream: cfg.stream, batchDeals: cfg.batch, threadChoice: choice, threadsRequested: threads, oversubscribed: threads > L,
    deals, iterationsArgument: (deals - (x.resumedFrom || 0)) / cfg.batch, memMiB: x.memMiB || ctx.memMiB, purpose: x.purpose || 'sweep', repeat: x.repeat || null, resumedFrom: x.resumedFrom || null,
    ok: t.r.ok, code: t.r.ok ? null : t.r.code, message: t.r.ok ? null : String(t.r.message || '').slice(0, 300), bridgeMs: r2(t.wallMs), cpuSeconds: t.cpuSeconds,
    conditionsBefore: t.before, conditionsAfter: t.after, otherWorkDuring: t.during };
  let statePath = null;
  if (t.r.ok) {
    const p = MB.parseStrict(t.r.stdout), probs = p.ok ? MB.checkSchema('train', p.value) : p.problems;
    if (probs.length) { row.ok = false; row.code = 'solver-output-corrupt'; row.problems = probs.slice(0, 5); }
    else {
      const info = p.value;
      Object.assign(row, { trainingDeals: info.trainingDeals, maxThreadsInUpdate: info.threads, updatesByThreads: info.threadChoice ? info.threadChoice.updatesByThreads : null,
        wallSeconds: info.wallSeconds, peakRssMiB: info.processPeakRssMiB, tableMiB: info.tableMiB, rows: info.rows, states: info.states, limitReached: info.limitReached === true,
        reservedTables: info.reservedTables ? info.reservedTables.mode : null, requestedDevice: info.requestedDevice || null });
      row.dealsPerSecond = info.wallSeconds > 0 ? Math.round(info.trainingDeals / info.wallSeconds) : null;
      Object.assign(row, shareAtRequested(row));
      if (info.trainingDeals !== deals) { row.ok = false; row.code = row.limitReached ? 'limit-reached' : 'deals-mismatch'; }
      if (fs.existsSync(st)) { const h = await MB.sha256File(st); row.stateSha256 = h.sha256; row.stateBytes = h.bytes; statePath = st; }
      else { row.ok = false; row.code = 'no-state-file'; }
    }
  }
  if (row.cpuSeconds !== null && Number.isFinite(row.wallSeconds) && row.wallSeconds > 0) row.cpuPercent = r2((row.cpuSeconds / (row.bridgeMs / 1000)) * 100);
  else row.cpuPercent = null;
  row.cpuPercentBasis = row.cpuSeconds === null ? 'not measured on this platform (no /proc)' : 'user+sys seconds of the mwcli process / bridge wall seconds x 100 (400 % = four CPUs busy)';
  const lab = PC.timingLabel(t.before, t.after, threads, L, ctx.maxLoad, t.during);
  row.timing = row.oversubscribed ? 'OVERSUBSCRIBED' : lab.label; row.timingReasons = lab.reasons;
  return { row, statePath, dir };
}
const dropDir = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* gone */ } };

async function nodeOf(ctx, eng, cfg, statePath) {
  const r = await eng.bridge.node({ specText: cfg.specText }, statePath, ctx.fi.node, { memMiB: Math.max(ctx.memMiB, ctx.refMemMiB), timeoutMs: ctx.timeoutMs });
  return r.ok ? { ok: true, output: r.output, outputSha256: r.outputSha256, ms: r2(r.ms) } : { ok: false, code: r.code, message: r.message };
}

// ------------------------------------------------------------------------------------------------------------------- summaries
function summarise(rows, logical) {
  const groups = new Map();
  for (const x of rows.filter((y) => y.purpose === 'sweep')) {
    const k = [x.engine, x.config, x.threadsRequested].join('|');
    if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x);
  }
  const out = [];
  for (const [k, g] of groups) {
    const [engine, config, th] = k.split('|'), T = Number(th), clean = g.filter((x) => x.ok && x.timing === 'clean');
    const okRows = g.filter((x) => x.ok);
    out.push({ engine, config, stream: g[0].stream, batchDeals: g[0].batchDeals, threads: T, oversubscribed: T > logical, runs: g.length, completed: okRows.length,
      cleanRuns: clean.length, timing: T > logical ? 'OVERSUBSCRIBED' : clean.length === g.length ? 'clean' : clean.length ? 'partly under load' : 'under load',
      wallSeconds: PC.median(okRows.map((x) => x.wallSeconds)), wallSecondsClean: PC.median(clean.map((x) => x.wallSeconds)),
      dealsPerSecond: PC.median(okRows.map((x) => x.dealsPerSecond)), cpuPercent: PC.median(okRows.map((x) => x.cpuPercent)), peakRssMiB: PC.median(okRows.map((x) => x.peakRssMiB)),
      tableMiB: okRows[0] ? okRows[0].tableMiB : null, maxThreadsInUpdate: [...new Set(okRows.map((x) => (x.maxThreadsInUpdate === undefined ? x.threadsUsed : x.maxThreadsInUpdate)))],
      updatesByThreads: okRows[0] ? okRows[0].updatesByThreads : null, updatesByThreadsPerRun: okRows.map((x) => x.updatesByThreads),
      shareAtRequested: r4(PC.median(okRows.map((x) => (x.shareAtRequested === undefined ? shareAtRequested(Object.assign({ threadChoice: 'auto', maxThreadsInUpdate: x.threadsUsed }, x)).shareAtRequested : x.shareAtRequested)))),
      otherBusyCoresDuring: g.map((x) => (x.otherWorkDuring ? x.otherWorkDuring.otherBusyCores : null)), busyBefore: g.map((x) => x.conditionsBefore && x.conditionsBefore.busyCores),
      cooldownSeconds: g.map((x) => (x.conditionsBefore && x.conditionsBefore.cooldown ? Math.round(x.conditionsBefore.cooldown.waitedMs / 1000) : null)),
      stateSha256: [...new Set(okRows.map((x) => x.stateSha256))], loadBefore: g.map((x) => x.conditionsBefore && x.conditionsBefore.loadAvg1), loadAfter: g.map((x) => x.conditionsAfter && x.conditionsAfter.loadAvg1),
      othersBefore: g.map((x) => x.conditionsBefore && x.conditionsBefore.others) });
  }
  // speed-up vs 1 thread (same engine and config), all timings and clean ones separately
  for (const s of out) {
    const one = out.find((y) => y.engine === s.engine && y.config === s.config && y.threads === 1);
    s.speedup = one && s.wallSeconds ? r3(one.wallSeconds / s.wallSeconds) : null;
    s.speedupClean = one && one.wallSecondsClean && s.wallSecondsClean && !s.oversubscribed ? r3(one.wallSecondsClean / s.wallSecondsClean) : null;
    s.syncOverhead = s.speedupClean !== null && s.threads > 1 ? r3(1 - s.speedupClean / s.threads) : null;
    s.usableForScaling = s.speedupClean !== null && !s.oversubscribed;
  }
  out.sort((a, b) => (a.engine + a.config).localeCompare(b.engine + b.config) || a.threads - b.threads);
  return out;
}
function reproducibility(rows) {
  const by = new Map();
  for (const x of rows.filter((y) => y.ok && y.purpose === 'sweep')) { const k = x.engine + '|' + x.config; if (!by.has(k)) by.set(k, new Set()); by.get(k).add(x.stateSha256); }
  const perConfig = [...by].map(([k, set]) => ({ engine: k.split('|')[0], config: k.split('|')[1], distinctStates: set.size, identical: set.size === 1, stateSha256: [...set] }));
  const cfgs = [...new Set(perConfig.map((p) => p.config))];
  const acrossEngines = cfgs.map((c) => { const ps = perConfig.filter((p) => p.config === c); const all = new Set(ps.flatMap((p) => p.stateSha256)); return { config: c, engines: ps.map((p) => p.engine), identical: ps.length > 1 ? all.size === 1 : null }; });
  return { perConfig, acrossEngines, allIdentical: perConfig.every((p) => p.identical) };
}

/** The fixed-choice determinism pass: one state per engine and configuration across every thread count, every update at the count. */
function fixedPass(rows) {
  const fx = rows.filter((y) => y.purpose === 'fixed-determinism'), by = new Map();
  for (const x of fx) { const k = x.engine + '|' + x.config; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const perConfig = [...by].map(([k, g]) => {
    const okRows = g.filter((x) => x.ok), set = new Set(okRows.map((x) => x.stateSha256));
    return { engine: k.split('|')[0], config: k.split('|')[1], deals: g[0].deals, threads: g.map((x) => x.threadsRequested), completed: okRows.length, runs: g.length, distinctStates: set.size,
      identical: okRows.length === g.length && set.size === 1, stateSha256: [...set], everyUpdateAtRequested: okRows.every((x) => x.shareAtRequested === 1),
      maxThreadsInUpdate: g.map((x) => x.maxThreadsInUpdate === undefined ? null : x.maxThreadsInUpdate) };
  });
  return { perConfig, allIdentical: perConfig.length > 0 && perConfig.every((p) => p.identical && p.everyUpdateAtRequested) };
}
/** Checks of a report from its recorded parts (also used by --recompute). */
function checksOf(rep, engs) {
  const out = [];
  for (const e of engs || rep.engines || []) out.push({ check: 'engine ' + e.id + ' found and identified', ok: !!e.ok, notRun: !e.ok, detail: e.ok ? e.build + ' ' + e.sha256 : e.code });
  const sweepRows = rep.runs.filter((x) => x.purpose === 'sweep');
  out.push({ check: 'every sweep run completed with the asked deals', ok: sweepRows.length > 0 && sweepRows.every((x) => x.ok), detail: sweepRows.filter((x) => !x.ok).map((x) => [x.engine, x.config, x.threadsRequested, x.code].join(' ')).join('; ') || sweepRows.length + ' runs' });
  if (rep.reproducibility) out.push({ check: 'one state SHA-256 per engine and configuration across thread counts and repeats', ok: rep.reproducibility.allIdentical, detail: rep.reproducibility.perConfig.map((p) => p.engine + ' ' + p.config + ': ' + p.distinctStates).join('; ') });
  const ae = rep.reproducibility ? rep.reproducibility.acrossEngines.filter((x) => x.identical !== null) : [];
  if (ae.length) out.push({ check: '5.36 states byte-identical to 5.35', ok: ae.every((x) => x.identical), detail: ae.map((x) => x.config + ': ' + x.identical).join('; ') });
  if (rep.fixedChoice && rep.fixedChoice.perConfig.length) out.push({ check: 'fixed thread choice (every update at the requested count): one state per engine and configuration at every thread count', ok: rep.fixedChoice.allIdentical, detail: rep.fixedChoice.perConfig.map((p) => p.engine + ' ' + p.config + ' @' + p.threads.join(',') + ': ' + p.distinctStates + ' state(s), all updates at T ' + p.everyUpdateAtRequested).join('; ') });
  if (rep.continuation && rep.continuation.length) out.push({ check: 'checkpoint continuation (D/2 at 1 thread + resume to D at more threads) = uninterrupted state', ok: rep.continuation.every((x) => x.identical), detail: rep.continuation.map((x) => x.engine + ' ' + x.config + ': ' + x.identical).join('; ') });
  if (rep.referenceGame && rep.referenceGame.reproducible !== undefined) out.push({ check: 'reference game: deal-stream states identical at 1 and ' + rep.referenceGame.maxThreads + ' threads', ok: rep.referenceGame.reproducible, detail: '' });
  return out;
}
const resultOf = (checks) => (checks.length && checks.every((c) => c.ok) ? 'PASS' : checks.some((c) => !c.ok && !c.notRun) ? 'FAIL' : 'NOT RUN');
/** --recompute: summaries, reproducibility, checks and the rule again from the recorded runs (no engine run). */
function recompute(old, note) {
  const rep = JSON.parse(JSON.stringify(old)), logical = (rep.machine && rep.machine.logicalCpus) || os.cpus().length;
  for (const x of rep.runs) { if (x.maxThreadsInUpdate === undefined && x.threadsUsed !== undefined) { x.maxThreadsInUpdate = x.threadsUsed; delete x.threadsUsed; } if (x.shareAtRequested === undefined && x.ok) Object.assign(x, shareAtRequested(Object.assign({ threadChoice: x.threadChoice || 'auto' }, x))); }
  rep.summary = summarise(rep.runs, logical); rep.reproducibility = reproducibility(rep.runs); rep.fixedChoice = rep.fixedChoice || fixedPass(rep.runs);
  rep.checks = checksOf(rep); rep.rule = HW.deriveRule(rep); rep.result = resultOf(rep.checks);
  rep.recomputed = { at: new Date().toISOString(), tool: TOOL, note: note || 'summaries, reproducibility, checks and the rule computed again from the recorded runs by this version of the tool (no engine run): the timings, hashes and conditions are the recorded ones' };
  return rep;
}

// ------------------------------------------------------------------------------------------------------------------- main run
async function runSweep(opts) {
  const o = Object.assign({}, opts || {}), log = o.log || (() => {});
  const threads = o.threads || DEFAULTS.threads, batches = o.batches || DEFAULTS.batches, deals = o.deals || DEFAULTS.deals, repeats = o.repeats || DEFAULTS.repeats;
  const memMiB = o.memMiB || DEFAULTS.memMiB, logical = os.cpus().length;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a), lcm = batches.reduce((m, b) => (m * b) / gcd(m, b), 2);
  if (deals % lcm) throw new Error('--deals must be a multiple of 2 x every batch size (' + lcm + ')');
  const rep = { format: FORMAT, version: 1, createdBy: { workbench: require('../src/solver-analysis-result.js').WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false, createdAt: new Date().toISOString(),   // 0.37.0 Milestone 6.6: the running Workbench (was the literal 0.37.0-m6.5)
    machine: PC.machineInfo(o.machineNote), conditionsAtStart: await PC.conditions(1000), timingRule: 'a timing taken with a 1-minute load average above ' + (o.maxLoad || DEFAULTS.maxLoad) + ' beyond the run\'s own threads (or with more than ' + (o.maxLoad || DEFAULTS.maxLoad) + ' CPUs busy with other work before it) is labelled under load and never used for a scaling claim or a recommendation; threads above the logical CPU count are OVERSUBSCRIBED and never used for a scaling claim',
    parameters: { threads, batches, deals, repeats, memMiB, threadChoice: o.threadChoice || DEFAULTS.threadChoice, refDeals: null, game: o.game || DEFAULTS.game, gameDeals: o.gameDeals || DEFAULTS.gameDeals, fixedDeals: null },
    engines: [], runs: [], notRun: [], checks: [] };
  const workBase = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-sweep-')); PC.removeOnExit(workBase);
  const cooldownS = Number.isFinite(o.cooldownS) ? o.cooldownS : DEFAULTS.cooldownS;
  const ctx = { workBase, memMiB, refMemMiB: o.refMemMiB || memMiB, logical, threadChoice: o.threadChoice || DEFAULTS.threadChoice, maxLoad: o.maxLoad || DEFAULTS.maxLoad, timeoutMs: (o.timeoutMin || DEFAULTS.timeoutMin) * 60000, cooldownMs: cooldownS * 1000 };
  rep.parameters.cooldownS = cooldownS; rep.parameters.refMemMiB = ctx.refMemMiB;
  try {
    const engs = await PC.locateEngines({ engines: o.engines, engine536: o.engine536, engine535: o.engine535, workBase, root: ROOT, env: o.env });
    for (const e of engs) { rep.engines.push(Object.assign({}, e, { bridge: undefined })); if (e.ok) e.bridge = MB.create({ program: e.program, workBase, appRoot: ROOT }); else rep.notRun.push('EightMax ' + e.id + ': ' + e.code + ' - ' + e.message); }
    const usable = engs.filter((e) => e.ok);
    if (!usable.length) { rep.result = 'NOT RUN'; return rep; }
    ctx.fi = fiSpecs(batches);
    rep.spot = { file: FI_FILE, actionIndex: 7, decision: 'BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament; 4 live seats; default menus; compact', node: ctx.fi.node, heroIndex: ctx.fi.heroIndex,
      configs: ctx.fi.cfgs.map((c) => ({ key: c.key, actionStreams: c.stream, batchDeals: c.batch, specSha256: c.specSha256 })) };
    const e536 = usable.find((e) => e.id === '5.36') || usable[0];
    // 1. the reference run (quality)
    let ref = null;
    if (!o.noQuality) {
      const refDeals = o.refDeals || DEFAULTS.refDeals; rep.parameters.refDeals = refDeals;
      const fit = referenceFits(e536.id, refDeals, ctx.refMemMiB); rep.referenceFit = fit;
      if (fit.fits === false) throw new Error('the reference (' + refDeals + ' deals at ' + ctx.refMemMiB + ' MiB) does not fit: ' + fit.basis + '; use --ref-deals at most ' + fit.limit + ' or a larger --ref-mem-mib');
      // the reference is another sample (seed --ref-seed, the seed rule of tools/convergence-0370m65.cjs): a prefix of the same shared
      // stream would favour the shared configuration
      const refSeed = o.refSeed || DEFAULTS.refSeed, CV = require('./convergence-0370m65.cjs');
      const refCfg = { key: 'shared-ref', stream: 'shared', batch: 1, spec: CV.applySeed(ctx.fi.cfgs[0].spec, refSeed) }; refCfg.specText = JSON.stringify(refCfg.spec); refCfg.specSha256 = sha256(refCfg.specText);
      rep.parameters.refSeed = refSeed;
      log('reference: ' + e536.id + ' shared ' + refDeals + ' deals, seed ' + refSeed + ', 1 thread');
      const r = await trainRun(ctx, e536, refCfg, refDeals, 1, { purpose: 'reference', memMiB: ctx.refMemMiB });
      rep.runs.push(r.row);
      if (r.row.ok) { const n = await nodeOf(ctx, e536, refCfg, r.statePath); if (n.ok) ref = n.output; else rep.notRun.push('reference node query: ' + n.code); }
      else rep.notRun.push('quality against the reference: the reference run did not complete (' + r.row.code + (r.row.trainingDeals ? ' after ' + r.row.trainingDeals + ' deals' : '') + ')');
      dropDir(r.dir);
      rep.reference = ref ? { engine: e536.id, deals: refDeals, seed: rep.parameters.refSeed, specSha256: sha256(JSON.stringify(CVspec(ctx, rep.parameters.refSeed))), stateSha256: r.row.stateSha256, wallSeconds: r.row.wallSeconds, uniformDistance: r4(PC.uniformDistance(ref)), aggregate: ref.aggregate ? ref.aggregate.average : null } : null;
    } else rep.notRun.push('quality (--no-quality)');
    const quality = new Map();   // stateSha256 -> distance
    const measure = async (eng, cfg, row, statePath) => {
      if (!ref || !row.ok || !statePath) return;
      if (!quality.has(row.stateSha256)) { const n = await nodeOf(ctx, eng, cfg, statePath); quality.set(row.stateSha256, n.ok ? PC.nodeDistance(n.output, ref) : { error: n.code }); }
      const q = quality.get(row.stateSha256); row.distance = q && Number.isFinite(q.mean) ? r4(q.mean) : null; row.distanceMax = q && Number.isFinite(q.max) ? r4(q.max) : null;
    };
    // 2. the sweep
    // every thread count within the logical CPUs first (all repeats), the OVERSUBSCRIBED counts last: their load never reaches the
    // timings that can count (review finding M1-R6)
    const inside = threads.filter((t) => t <= logical), over = threads.filter((t) => t > logical), order = [];
    for (const group of [inside, over]) for (let k = 1; k <= repeats; k++) for (const eng of usable) for (const cfg of ctx.fi.cfgs) for (const T of group) order.push({ k, eng, cfg, T });
    rep.parameters.order = 'threads <= ' + logical + ' (all repeats) first, then ' + (over.length ? over.join(',') + ' (OVERSUBSCRIBED)' : 'nothing oversubscribed');
    for (const { k, eng, cfg, T } of order) {
      const r = await trainRun(ctx, eng, cfg, deals, T, { repeat: k });
      await measure(eng, cfg, r.row, r.statePath); dropDir(r.dir); rep.runs.push(r.row);
      const cb = r.row.conditionsBefore || {};
      log('sweep ' + [eng.id, cfg.key, 't' + T, 'rep' + k].join(' ') + ': ' + (r.row.ok ? r.row.wallSeconds + ' s, max in an update ' + r.row.maxThreadsInUpdate + ', share at T ' + r.row.shareAtRequested + ', ' + r.row.timing + (r.row.distance !== undefined ? ', distance ' + r.row.distance : '') : 'FAILED ' + r.row.code)
        + ' [load ' + cb.loadAvg1 + ' busy ' + cb.busyCores + (cb.cooldown ? ' after ' + Math.round(cb.cooldown.waitedMs / 1000) + ' s cool-down' : '') + '; other work during ' + (r.row.otherWorkDuring ? r.row.otherWorkDuring.otherBusyCores : '-') + ']');
    }
    rep.summary = summarise(rep.runs, logical);
    rep.reproducibility = reproducibility(rep.runs);
    // 2b. fixed thread choice (determinism at every thread count, every update at the count asked): short, no timing claim
    const fixedDeals = Number.isSafeInteger(o.fixedDeals) ? o.fixedDeals : DEFAULTS.fixedDeals; rep.parameters.fixedDeals = fixedDeals;
    if (fixedDeals > 0) {
      for (const eng of usable) for (const cfg of ctx.fi.cfgs.filter((c) => c.stream === 'deal')) for (const T of threads) {
        const r = await trainRun(ctx, eng, cfg, roundTo(fixedDeals, cfg.batch), T, { purpose: 'fixed-determinism', threadChoice: 'fixed', quick: true }); dropDir(r.dir); rep.runs.push(r.row);
        log('fixed ' + [eng.id, cfg.key, 't' + T].join(' ') + ': ' + (r.row.ok ? r.row.stateSha256.slice(0, 16) + ', mwcli threads ' + r.row.maxThreadsInUpdate : 'FAILED ' + r.row.code));
      }
      rep.fixedChoice = fixedPass(rep.runs);
    } else { rep.fixedChoice = { perConfig: [], allIdentical: null }; rep.notRun.push('fixed-choice determinism pass (--fixed-deals 0)'); }
    // 3. checkpoint continuation: D/2 at 1 thread, resumed to D at the largest measured non-oversubscribed thread count
    rep.continuation = [];
    if (!o.noContinuation) {
      const Tc = Math.max(...threads.filter((t) => t <= logical)), half = deals / 2;
      for (const eng of usable) for (const cfg of ctx.fi.cfgs) {
        const a = await trainRun(ctx, eng, cfg, half, 1, { purpose: 'continuation-half' }); rep.runs.push(a.row);
        let b = null, bf = null;
        if (a.row.ok) { b = await trainRun(ctx, eng, cfg, deals, Tc, { purpose: 'continuation-resume', inState: a.statePath, resumedFrom: half }); rep.runs.push(b.row); dropDir(b.dir); }
        // the same resume with every update at Tc threads (EIGHTMAX_THREAD_CHOICE=fixed; deal streams; review finding M1-R7)
        if (a.row.ok && cfg.stream === 'deal' && Tc > 1) { bf = await trainRun(ctx, eng, cfg, deals, Tc, { purpose: 'continuation-resume-fixed', inState: a.statePath, resumedFrom: half, threadChoice: 'fixed' }); rep.runs.push(bf.row); dropDir(bf.dir); }
        dropDir(a.dir);
        const full = rep.runs.find((x) => x.purpose === 'sweep' && x.ok && x.engine === eng.id && x.config === cfg.key);
        const same = !!(b && b.row.ok && full && b.row.stateSha256 === full.stateSha256);
        const sameFixed = bf ? !!(bf.row.ok && full && bf.row.stateSha256 === full.stateSha256) : null;
        rep.continuation.push({ engine: eng.id, config: cfg.key, halfDeals: half, halfThreads: 1, resumeThreads: Tc, resumedStateSha256: b && b.row.ok ? b.row.stateSha256 : null, uninterruptedStateSha256: full ? full.stateSha256 : null,
          identical: same && sameFixed !== false, identicalAuto: same, identicalFixed: sameFixed, resumedFixedStateSha256: bf && bf.row.ok ? bf.row.stateSha256 : null });
        log('continuation ' + eng.id + ' ' + cfg.key + ': auto ' + same + (sameFixed === null ? '' : ', fixed ' + sameFixed));
      }
    } else rep.notRun.push('checkpoint continuation (--no-continuation)');
    // 4. equal wall time: the deal streams at their fastest measured thread count (5.36), deals = D x wallShared / wallDeal
    rep.equalTime = [];
    if (ref && !o.noEqualTime) {
      const sh1 = rep.summary.find((s) => s.engine === e536.id && s.config === 'shared' && s.threads === 1);
      for (const cfg of ctx.fi.cfgs.filter((c) => c.stream === 'deal')) {
        const cands = rep.summary.filter((s) => s.engine === e536.id && s.config === cfg.key && !s.oversubscribed && s.wallSeconds);
        if (!sh1 || !cands.length) { rep.notRun.push('equal time ' + cfg.key + ': no timing'); continue; }
        const best = cands.reduce((m, s) => (s.wallSeconds < m.wallSeconds ? s : m));
        const dEq = roundTo(deals * sh1.wallSeconds / best.wallSeconds, cfg.batch);
        // the table grows at most linearly with the deals: a run whose linear prediction is above the measured table share of the budget
        // (5.36: 1590 MiB table at its 2048 MiB limit = 0.77; 5.35: 0.56) would stop at the limit; it is NOT RUN with the memory it needs
        const share = e536.id === '5.36' ? 0.77 : 0.56, predicted = best.tableMiB ? best.tableMiB * dEq / deals : null;
        if (predicted !== null && predicted > share * ctx.refMemMiB) {
          const need = Math.ceil(predicted / share / 256) * 256;
          rep.notRun.push('equal time ' + cfg.key + ': ' + dEq + ' deals predict a ' + Math.round(predicted) + ' MiB table, above ' + share + ' x --ref-mem-mib ' + ctx.refMemMiB + ' (use --ref-mem-mib ' + need + ')');
          rep.equalTime.push({ engine: e536.id, config: cfg.key, threads: best.threads, deals: dEq, ok: false, code: 'not-run-memory', predictedTableMiB: Math.round(predicted), refMemMiB: ctx.refMemMiB, neededRefMemMiB: need });
          continue;
        }
        const r = await trainRun(ctx, e536, cfg, dEq, best.threads, { purpose: 'equal-time', memMiB: ctx.refMemMiB });
        await measure(e536, cfg, r.row, r.statePath); dropDir(r.dir); rep.runs.push(r.row);
        rep.equalTime.push({ engine: e536.id, config: cfg.key, threads: best.threads, timingOfChoice: best.timing, sharedDeals: deals, sharedWallSeconds: sh1.wallSeconds, deals: dEq, ok: r.row.ok, code: r.row.code,
          wallSeconds: r.row.wallSeconds, distance: r.row.distance === undefined ? null : r.row.distance, timing: r.row.timing });
        log('equal time ' + cfg.key + ': ' + dEq + ' deals at ' + best.threads + ' threads, ' + r.row.wallSeconds + ' s, distance ' + r.row.distance);
      }
    }
    // 5. shared vs deal streams at equal deals and equal time (FI distance), convergence per second
    if (ref) {
      const d0 = PC.uniformDistance(ref);
      const at = (cfg) => rep.runs.find((x) => x.purpose === 'sweep' && x.ok && x.engine === e536.id && x.config === cfg && x.threadsRequested === 1);
      rep.streamsCompared = ctx.fi.cfgs.map((c) => {
        const x = at(c.key), s = rep.summary.filter((y) => y.engine === e536.id && y.config === c.key && !y.oversubscribed && y.wallSeconds), best = s.length ? s.reduce((m, y) => (y.wallSeconds < m.wallSeconds ? y : m)) : null;
        const eq = rep.equalTime.find((y) => y.config === c.key);
        return { config: c.key, equalDeals: { deals, distance: x ? x.distance : null }, fastestThreads: best ? best.threads : null, fastestWallSeconds: best ? best.wallSeconds : null, fastestTiming: best ? best.timing : null,
          convergencePerSecond: x && best && Number.isFinite(x.distance) && d0 ? r4((d0 - x.distance) / best.wallSeconds) : null,
          equalTime: c.stream === 'shared' ? { deals, wallSeconds: best ? best.wallSeconds : null, distance: x ? x.distance : null } : eq ? { deals: eq.deals, threads: eq.threads, wallSeconds: eq.wallSeconds, distance: eq.distance } : null };
      });
      rep.streamsComparedBasis = 'distance = reach-weighted mean total variation distance of the BB\'s average strategy (every hand of the range at node ' + JSON.stringify(ctx.fi.node.path) + ') to the reference run; uniform strategy distance ' + r4(d0) + '; convergencePerSecond = (uniform distance - distance) / wall seconds at the fastest measured thread count (equal deals; the strategy does not depend on the thread count)';
    }
    // 6. the reference game: exploitability per stream and budget (exact best response, --gain exact-hu)
    if (!o.noQuality) rep.referenceGame = await referenceGame(ctx, e536, o, log);
    // 7. checks and the measured rule
    rep.checks = checksOf(rep, engs);
    rep.rule = HW.deriveRule(rep);
  } finally {
    for (const r of rep.runs) if (r.conditionsBefore === undefined) r.conditionsBefore = null;
    dropDir(workBase); rep.workBaseRemoved = !fs.existsSync(workBase);
    rep.conditionsAtEnd = await PC.conditions(1000);
  }
  rep.result = resultOf(rep.checks);
  return rep;
}

async function referenceGame(ctx, eng, o, log) {
  const id = o.game || DEFAULTS.game, budgets = o.gameDeals || DEFAULTS.gameDeals, batches = o.batches || DEFAULTS.batches;
  const cfgs = gameSpecs(id, batches), out = { game: id, engine: eng.id, method: 'exact-hu (exact best response, 2 seats, chip)', rows: [], maxThreads: Math.max(...(o.threads || DEFAULTS.threads).filter((t) => t <= ctx.logical)) };
  const gain = async (cfg, statePath) => {
    const r = await eng.bridge.gain({ specText: cfg.specText }, statePath, { method: 'exact-hu', threads: 1 }, { memMiB: 512, timeoutMs: ctx.timeoutMs });
    return r.ok ? r.output : null;
  };
  const hashes = {};
  for (const cfg of cfgs) for (const D of budgets) {
    const d = roundTo(D, cfg.batch * 2);
    const r = await trainRun(ctx, eng, cfg, d, 1, { purpose: 'reference-game', memMiB: 512, quick: true });
    let g = null; if (r.row.ok) g = await gain(cfg, r.statePath);
    dropDir(r.dir);
    out.rows.push({ config: cfg.key, deals: d, ok: r.row.ok && !!g, wallSeconds: r.row.wallSeconds, bridgeMs: r.row.bridgeMs, stateSha256: r.row.stateSha256, exploitability: g ? g.exploitability : null, nashConv: g ? g.nashConv : null, timing: r.row.timing });
    if (D === budgets[budgets.length - 1] && cfg.stream === 'deal') hashes[cfg.key] = r.row.stateSha256;
  }
  // deal streams at the largest thread count: the same state as at 1 thread
  let rp = true;
  for (const cfg of cfgs.filter((c) => c.stream === 'deal')) {
    const d = roundTo(budgets[budgets.length - 1], cfg.batch * 2);
    const r = await trainRun(ctx, eng, cfg, d, out.maxThreads, { purpose: 'reference-game', memMiB: 512, quick: true }); dropDir(r.dir);
    if (!r.row.ok || r.row.stateSha256 !== hashes[cfg.key]) rp = false;
  }
  out.reproducible = rp;
  out.basis = 'exploitability = (gain of seat 0 + gain of seat 1) / 2 in bb from mwcli --gain exact-hu; deals per configuration at 1 thread; convergence per second = exploitability reduction per mwcli wall second between the smallest and the largest budget';
  for (const cfg of cfgs) {
    const r = out.rows.filter((x) => x.config === cfg.key && x.ok); if (r.length < 2) continue;
    const a = r[0], b = r[r.length - 1];
    out.rows.filter((x) => x.config === cfg.key).forEach((x) => { x.convergencePerSecond = b.wallSeconds > a.wallSeconds ? r4((a.exploitability - b.exploitability) / (b.wallSeconds - a.wallSeconds)) : null; });
  }
  log('reference game ' + id + ': ' + out.rows.map((x) => x.config + '@' + x.deals + '=' + (x.exploitability === null ? 'x' : r4(x.exploitability))).join(' '));
  return out;
}

// ------------------------------------------------------------------------------------------------------------------- Markdown
function fmt(x) { return x === null || x === undefined ? '-' : typeof x === 'number' ? (Number.isInteger(x) ? x.toLocaleString('en-US') : String(x)) : String(x); }
function renderMarkdown(rep) {
  const L = [], m = rep.machine || {};
  L.push('# Thread sweep - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || '0.37.0') + ' (OFFLINE analysis)', '');
  L.push('Tool `' + TOOL + '`, created ' + rep.createdAt + '. Machine: ' + m.description + ' - ' + m.cpuModel + ', ' + m.logicalCpus + ' logical CPUs' + (m.physicalCores ? ' (' + m.physicalCores + ' physical cores listed)' : '') + ', ' + m.ramMiB + ' MiB RAM, ' + m.platform + ' ' + m.release + ', Node ' + m.node + '.');
  const cs = rep.conditionsAtStart || {}, ce = rep.conditionsAtEnd || {};
  L.push('Conditions at start: load ' + fmt(cs.loadAvg1) + ', busy CPUs ' + fmt(cs.busyCores) + ', other processes ' + JSON.stringify(cs.others) + '; at end: load ' + fmt(ce.loadAvg1) + ', busy CPUs ' + fmt(ce.busyCores) + ', other processes ' + JSON.stringify(ce.others) + '.');
  L.push('', 'Timing rule: ' + rep.timingRule + '.', '', 'No percentage of GTO is stated; these are timings, resource figures, state hashes and distances to a reference run.', '');
  L.push('## Engines', '', '| engine | build | SHA-256 | source | status |', '|---|---|---|---|---|');
  for (const e of rep.engines) L.push('| ' + e.id + ' | ' + fmt(e.build) + ' | `' + fmt(e.sha256) + '` | ' + fmt(e.source) + ' | ' + (e.ok ? 'used' : 'NOT RUN: ' + e.code) + ' |');
  if (rep.spot) L.push('', 'Spot: `' + rep.spot.file + '` action ' + rep.spot.actionIndex + ' - ' + rep.spot.decision + '. Configurations: ' + rep.spot.configs.map((c) => c.key + ' (`' + c.specSha256.slice(0, 16) + '...`)').join(', ') + '. Parameters: ' + JSON.stringify(rep.parameters) + '.');
  if (rep.summary) {
    L.push('', '## Sweep (median of the repeats)', '', '`max threads in an update` is mwcli\'s `threads` field: the most threads ANY single update used, not the threads the training used; `share at T` is the median share of the updates that ran at the requested thread count (threadChoice.updatesByThreads; shared stream: not applicable, one traversal thread). Other work: CPUs busy with other work before the run (after the cool-down) and during it (Linux: all busy CPU seconds minus the run\'s own).', '',
      '| engine | config | threads | timing | runs ok | wall s | deals/s | speed-up | speed-up (clean) | sync overhead | CPU % | peak RSS MiB | table MiB | max threads in an update | share at T | updatesByThreads (first run) | state SHA-256 | load before / after | busy before / other work during | cool-down s | other mwcli/node before |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const s of rep.summary) L.push('| ' + [s.engine, s.config, s.threads + (s.oversubscribed ? ' OVERSUBSCRIBED' : ''), s.timing, s.completed + '/' + s.runs, fmt(r3(s.wallSeconds)), fmt(s.dealsPerSecond), fmt(s.speedup), fmt(s.speedupClean), fmt(s.syncOverhead), fmt(s.cpuPercent), fmt(s.peakRssMiB), fmt(s.tableMiB), (s.maxThreadsInUpdate || s.threadsUsed || []).join(','), fmt(s.shareAtRequested), '`' + JSON.stringify(s.updatesByThreads) + '`', s.stateSha256.map((h) => '`' + String(h).slice(0, 16) + '...`').join(' '), s.loadBefore.join(',') + ' / ' + s.loadAfter.join(','), (s.busyBefore || []).map(fmt).join(',') + ' / ' + (s.otherBusyCoresDuring || []).map(fmt).join(','), (s.cooldownSeconds || []).map(fmt).join(','), s.othersBefore.map((x) => x ? x.mwcli + '/' + x.node : '-').join(' ')].join(' | ') + ' |');
  }
  if (rep.reproducibility) { L.push('', '## Reproducibility', ''); for (const p of rep.reproducibility.perConfig) L.push('- ' + p.engine + ' ' + p.config + ': ' + p.distinctStates + ' distinct state(s) across thread counts and repeats -> ' + (p.identical ? 'identical' : 'DIFFERENT')); for (const a of rep.reproducibility.acrossEngines) if (a.identical !== null) L.push('- ' + a.config + ': 5.35 vs 5.36 ' + (a.identical ? 'byte-identical' : 'DIFFERENT')); }
  if (rep.fixedChoice && rep.fixedChoice.perConfig && rep.fixedChoice.perConfig.length) { L.push('', '## Fixed thread choice (EIGHTMAX_THREAD_CHOICE=fixed: every update at the requested count; determinism only, no timing claim)', '', '| engine | config | deals | threads | runs ok | distinct states | state SHA-256 | every update at T | mwcli threads |', '|---|---|---|---|---|---|---|---|---|'); for (const p of rep.fixedChoice.perConfig) L.push('| ' + [p.engine, p.config, fmt(p.deals), p.threads.join(','), p.completed + '/' + p.runs, p.distinctStates, p.stateSha256.map((h) => '`' + String(h).slice(0, 16) + '...`').join(' '), p.everyUpdateAtRequested, p.maxThreadsInUpdate.join(',')].join(' | ') + ' |'); }
  if (rep.continuation && rep.continuation.length) { L.push('', '## Checkpoint continuation', '', '| engine | config | half deals @ threads | resumed @ threads | resumed state (auto) | uninterrupted state | identical (auto) | identical (fixed choice) |', '|---|---|---|---|---|---|---|---|'); for (const c of rep.continuation) L.push('| ' + [c.engine, c.config, c.halfDeals + ' @ 1', c.resumeThreads, '`' + fmt(c.resumedStateSha256).slice(0, 16) + '...`', '`' + fmt(c.uninterruptedStateSha256).slice(0, 16) + '...`', c.identicalAuto === undefined ? c.identical : c.identicalAuto, c.identicalFixed === undefined ? 'NOT RUN (older tool)' : fmt(c.identicalFixed)].join(' | ') + ' |'); }
  if (rep.referenceFit) L.push('', 'Reference fit check: ' + rep.referenceFit.basis + ' -> ' + (rep.referenceFit.fits === true ? 'fits' : rep.referenceFit.fits === false ? 'DOES NOT FIT' : 'not known') + '.');
  if (rep.recomputed) L.push('', '**Recomputed** ' + rep.recomputed.at + ' by `' + rep.recomputed.tool + '`: ' + rep.recomputed.note + '.');
  if (rep.reference) L.push('', '## Quality (first-integration spot)', '', 'Reference: ' + rep.reference.engine + ', shared stream, ' + fmt(rep.reference.deals) + ' deals, state `' + String(rep.reference.stateSha256).slice(0, 16) + '...`, ' + rep.reference.wallSeconds + ' s; aggregate BB strategy ' + JSON.stringify(rep.reference.aggregate) + '; uniform-strategy distance ' + rep.reference.uniformDistance + '.');
  if (rep.streamsCompared) { L.push('', rep.streamsComparedBasis + '.', '', '| config | distance at equal deals | fastest threads | fastest wall s (timing) | convergence per second | equal time: deals @ threads | equal time: wall s | equal time: distance |', '|---|---|---|---|---|---|---|---|'); for (const c of rep.streamsCompared) L.push('| ' + [c.config, fmt(c.equalDeals.distance), fmt(c.fastestThreads), fmt(r3(c.fastestWallSeconds)) + ' (' + fmt(c.fastestTiming) + ')', fmt(c.convergencePerSecond), c.equalTime ? fmt(c.equalTime.deals) + ' @ ' + fmt(c.equalTime.threads || 1) : '-', c.equalTime ? fmt(c.equalTime.wallSeconds) : '-', c.equalTime ? fmt(c.equalTime.distance) : '-'].join(' | ') + ' |'); }
  if (rep.referenceGame) { const g = rep.referenceGame; L.push('', '## Reference game ' + g.game + ' (' + g.method + ', ' + g.engine + ')', '', g.basis + '. Deal streams identical at 1 and ' + g.maxThreads + ' threads: ' + g.reproducible + '.', '', '| config | deals | wall s | exploitability (bb) | convergence per second |', '|---|---|---|---|---|'); for (const x of g.rows) L.push('| ' + [x.config, fmt(x.deals), fmt(x.wallSeconds), fmt(r4(x.exploitability)), fmt(x.convergencePerSecond)].join(' | ') + ' |'); }
  if (rep.rule) { L.push('', '## Measured rule (analysis/hardware-rule-0370m65.cjs deriveRule)', '', '```', JSON.stringify(rep.rule, null, 1), '```'); }
  L.push('', '## Checks', ''); for (const c of rep.checks || []) L.push('- ' + (c.ok ? 'PASS' : c.notRun ? 'NOT RUN' : 'FAIL') + ': ' + c.check + (c.detail ? ' (' + c.detail + ')' : ''));
  L.push('', '## Not run', ''); if (!(rep.notRun || []).length) L.push('- nothing'); for (const n of rep.notRun || []) L.push('- ' + n);
  L.push('', 'Result: **' + rep.result + '**. Work base removed: ' + rep.workBaseRemoved + '.');
  return L.join('\n') + '\n';
}

// ------------------------------------------------------------------------------------------------------------------- rule derivation
/** The rule derivation record: what a sweep report gives (deriveRule), the rule in force (analysis/hardware-rule-0370m65.cjs RULE), its
 *  exact text for the solver's --hardware basis, the provisional recommendation for the target PC and a few examples. Pure. */
function ruleDerivation(rep, input) {
  const d = HW.deriveRule(rep), pcMachine = { logicalProcessors: 24, availableMemoryMiB: 12000 };
  const ex = { L4: HW.recommend({ logicalProcessors: 4, availableMemoryMiB: 14000 }, {}), L4cap1: HW.recommend({ logicalProcessors: 4, availableMemoryMiB: 14000 }, { maxThreads: 1, memCapMiB: 2048 }),
    L1: HW.recommend({ logicalProcessors: 1, availableMemoryMiB: 4000 }, {}), PCserviceDefaults: HW.recommend(pcMachine, { maxThreads: 2, memCapMiB: 2048 }) };
  return { format: 'eightmax-workbench-hardware-rule-derivation', createdBy: TOOL + ' --rule-derivation (analysis/hardware-rule-0370m65.cjs deriveRule + recommend; pure, no engine run)', createdAt: new Date().toISOString(),
    input: input || null, inputCreatedAt: rep.createdAt || null, inputRecomputed: rep.recomputed || null, derived: d, ruleInForce: HW.RULE, ruleText: HW.ruleText(HW.RULE),
    pcRecommendation: { machine: Object.assign({ note: 'i7-13700F, 16 GB (16225 MiB); 12000 MiB available is an ASSUMPTION for the example, the Workbench reads the real figure' }, pcMachine), result: HW.recommend(pcMachine, {}),
      withDerivedRule: d ? HW.recommend(pcMachine, {}, d.rule) : null, withServiceDefaults: ex.PCserviceDefaults, note: 'PROVISIONAL: confirmed only by the PC thread sweep (choice T); the default service maximum (2 threads, 2048 MiB) caps what the Workbench shows unless serve is started with --max-threads / --max-mem-mib' },
    examples: ex };
}

// ------------------------------------------------------------------------------------------------------------------- CLI
function optionsFrom(argv) {
  const a = PC.parseArgs(argv, ['noQuality', 'noContinuation', 'noEqualTime', 'help', 'recompute']);
  if (a.help) return { help: true };
  const o = { out: a.out ? path.resolve(a.out) : null, threads: PC.intList(a.threads, DEFAULTS.threads), batches: PC.intList(a.batches, DEFAULTS.batches), deals: a.deals ? Number(a.deals) : DEFAULTS.deals,
    repeats: a.repeats ? Number(a.repeats) : DEFAULTS.repeats, engines: a.engines, engine536: a.engine536, engine535: a.engine535, memMiB: a.memMib ? Number(a.memMib) : DEFAULTS.memMiB,
    refDeals: a.refDeals ? Number(a.refDeals) : null, refSeed: a.refSeed ? Number(a.refSeed) : null, refMemMiB: a.refMemMib ? Number(a.refMemMib) : null, game: a.game, gameDeals: PC.intList(a.gameDeals, DEFAULTS.gameDeals),
    threadChoice: a.threadChoice || DEFAULTS.threadChoice, maxLoad: a.maxLoad ? Number(a.maxLoad) : DEFAULTS.maxLoad, noQuality: !!a.noQuality, noContinuation: !!a.noContinuation, noEqualTime: !!a.noEqualTime,
    machineNote: a.machineNote, timeoutMin: a.timeoutMin ? Number(a.timeoutMin) : DEFAULTS.timeoutMin, report: a.report, md: a.md, recompute: !!a.recompute, outJson: a.outJson, ruleDerivation: a.ruleDerivation,
    cooldownS: a.cooldownS !== undefined ? Number(a.cooldownS) : DEFAULTS.cooldownS, fixedDeals: a.fixedDeals !== undefined ? Number(a.fixedDeals) : DEFAULTS.fixedDeals };
  const bad = [];
  if (!o.report && !o.out) bad.push('--out DIR is required');
  if (o.ruleDerivation && !o.report) bad.push('--rule-derivation needs --report RESULT.json');
  if (!o.threads.length || o.threads.some((t) => t > 256)) bad.push('--threads: positive integers <= 256');
  if (!o.batches.every((b) => b >= 2 && b <= 64)) bad.push('--batches: 2..64');
  if (!Number.isSafeInteger(o.deals) || o.deals < 1000) bad.push('--deals >= 1000');
  if (!Number.isSafeInteger(o.repeats) || o.repeats < 1 || o.repeats > 10) bad.push('--repeats 1..10');
  if (!Number.isSafeInteger(o.memMiB) || o.memMiB < 256 || o.memMiB > 65536) bad.push('--mem-mib 256..65536');
  if (!['auto', 'fixed'].includes(o.threadChoice)) bad.push('--thread-choice auto|fixed');
  if (!Number.isFinite(o.cooldownS) || o.cooldownS < 0 || o.cooldownS > 3600) bad.push('--cooldown-s 0..3600');
  if (!Number.isSafeInteger(o.fixedDeals) || o.fixedDeals < 0) bad.push('--fixed-deals: 0 (off) or a positive integer');
  if (o.refDeals !== null && (!Number.isSafeInteger(o.refDeals) || o.refDeals < 1000)) bad.push('--ref-deals >= 1000');
  if (o.refMemMiB !== null && (!Number.isSafeInteger(o.refMemMiB) || o.refMemMiB < 256 || o.refMemMiB > 65536)) bad.push('--ref-mem-mib 256..65536');
  if (o.recompute && (!o.report || !o.outJson)) bad.push('--recompute needs --report RESULT.json and --out-json NEW.json');
  if (o.out && (o.out === ROOT || o.out.startsWith(ROOT + path.sep))) bad.push('--out must be outside the application folder');
  if (bad.length) throw new Error(bad.join('; '));
  return o;
}
async function main(argv) {
  let o; try { o = optionsFrom(argv); } catch (e) { process.stderr.write('thread-sweep: ' + e.message + '\n'); return 2; }
  if (o.help) { process.stdout.write(fs.readFileSync(__filename, 'utf8').split('*/')[0] + '*/\n'); return 0; }
  if (o.report && o.ruleDerivation) { fs.writeFileSync(o.ruleDerivation, JSON.stringify(ruleDerivation(JSON.parse(fs.readFileSync(o.report, 'utf8')), o.report), null, 1)); return 0; }
  if (o.report) {
    let rep = JSON.parse(fs.readFileSync(o.report, 'utf8'));
    if (o.recompute) { rep = recompute(rep); fs.writeFileSync(o.outJson, JSON.stringify(rep, null, 1)); }
    const md = renderMarkdown(rep); if (o.md) fs.writeFileSync(o.md, md); else if (!o.recompute) process.stdout.write(md); return 0;
  }
  fs.mkdirSync(o.out, { recursive: true });
  const logFile = path.join(o.out, 'thread-sweep.log'), log = (s) => { const l = new Date().toISOString() + ' ' + s; process.stdout.write(l + '\n'); fs.appendFileSync(logFile, l + '\n'); };
  let rep;
  try { rep = await runSweep(Object.assign({}, o, { log })); } catch (e) { log('ERROR ' + e.stack); return 2; }
  fs.writeFileSync(path.join(o.out, 'thread-sweep.json'), JSON.stringify(rep, null, 1));
  fs.writeFileSync(path.join(o.out, 'thread-sweep.md'), renderMarkdown(rep));
  log('RESULT ' + rep.result + ' (' + rep.checks.filter((c) => c.ok).length + ' of ' + rep.checks.length + ' checks passed; not run: ' + rep.notRun.length + ')');
  return rep.result === 'PASS' ? 0 : rep.result === 'NOT RUN' && !rep.runs.length ? 1 : 1;
}

module.exports = Object.freeze({ TOOL, FORMAT, DEFAULTS, REF_LIMITS, referenceFits, shareAtRequested, fiSpecs, gameSpecs, summarise, reproducibility, fixedPass, checksOf, recompute, ruleDerivation, renderMarkdown, runSweep, optionsFrom, main, roundTo });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
