'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package E, design sections 7 and 8.2): the Milestone 6.6 JOB KINDS, the 1 h / 4 h / 8 h
 * PROFILES and the PER-KIND VERDICT TABLE of the endurance harness tools/endurance-0370m65.cjs (option --suite m66 or --profile 1h|4h|8h).
 * The 6.5 suite (the default) is unchanged. Measurement only: nothing here changes how the Workbench runs. No process is started here
 * (the harness and the service process start everything through analysis/mwcli-bridge.cjs).
 *
 * New job kinds (all through the 6.5 run endpoints POST api/analysis/runs, GET runs/ID, POST runs/ID/pause|resume|cancel of
 * analysis/service-0370m65.cjs, except engine-switch, which runs in the service process with a second engine manager):
 *   run-postflop-mccfr  postflop-rooted MCCFR: a 4-way FLOP decision (quick mode: preflop stage + flop-rooted MCCFR), scratch store
 *   run-hu-dcfr         heads-up DCFR on a small tree: a turn decision heads-up from the turn (preflop MCCFR, flop 3-way MCCFR, turn DCFR,
 *                       100 iterations at most, checkEvery 10, 1024 MiB), scratch store
 *   run-3way            a 3-way flop decision (3 live seats from the flop on), quick mode, scratch store
 *   run-linked          the longest linked chain: a 4-way RIVER decision, mode linked-postflop, explicit small budgets (preflop, flop,
 *                       turn and river stages), scratch store
 *   run-cache           cached vs uncached: the CK request (4-way flop decision, chunks of 5,000 deals) once with a scratch store
 *                       (uncached reference) and twice with the persistent store; the second persistent run must take every training
 *                       from the store (store-hit) and all three runs must give the same digest (training states, stage states and
 *                       solutions, result class, the hero figures)
 *   engine-switch       two usable engines of a separate data dir (Windows: the package's engines; Linux: --engine and --engine-b copied
 *                       into a user engine folder with their manifests and a user trust store): select A + analysis, select B + analysis,
 *                       rollback -> A; each analysis must name the build of the engine selected for it
 *   run-checkpoint      the CK request with a scratch store, paused while its first training runs (the pause applies at the next chunk
 *                       boundary and keeps the checkpoint), then resumed to the end; its digest must equal the uninterrupted reference (the
 *                       uncached run of run-cache in this run, or, when none ran yet, an uncached CK run made first by this job)
 *   run-cancel          a long training (preflop stage 400,000 deals) cancelled 1.0 to 2.2 s after the engine started; the run folder must
 *                       be gone (temp rule) and no engine process left (orphan rule)
 *   run-memory          memory pressure: the CK decision with memMiB 64 and a 300,000-deal preflop stage: the engine stops at its table
 *                       limit (solver-training-incomplete), or a completed result from an engine whose tables fit
 * Expected outcomes are exact strings or sets (EXPECT); a job that cannot run its check (one engine only for engine-switch)
 * is SKIPPED (never counted as passed).
 * Exports: SUITE, KINDS, CYCLE66, PROFILES, DECISIONS, REQUESTS, EXPECT, digestOf, kindTable, kindTableMd, recordsOf, harnessKinds,
 *          engineSwitchOp, makeSwitchEngines, SWITCH_IDS. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const SUITE = 'm66';
const KINDS = Object.freeze(['run-postflop-mccfr', 'run-hu-dcfr', 'run-3way', 'run-linked', 'run-cache', 'engine-switch', 'run-checkpoint', 'run-cancel', 'run-memory']);
// the 6.5 cycle (13 jobs, unchanged and in its order) interleaved with the 9 new kinds: 22 jobs per cycle, one job at a time
const CYCLE66 = Object.freeze(['calc-ref', 'run-postflop-mccfr', 'calc-cached', 'run-hu-dcfr', 'calc-hand', 'run-3way', 'calc-budget', 'run-linked', 'calc-cancel', 'run-cache',
  'calc-hand', 'engine-restart', 'engine-switch', 'train-interrupt', 'run-checkpoint', 'calc-memory', 'run-memory', 'calc-hand', 'train-corrupt', 'run-cancel', 'engine-broken', 'train-cancel']);
/** Profiles: duration, sample interval and suite. 1h / 4h run on CI (ci-drafts/m66-endurance.yml); 8h is a PC test (GitHub-hosted jobs stop
 *  at 6 h, so 8 h is BLOCKED on CI). */
const PROFILES = Object.freeze({
  '1h': Object.freeze({ duration: '1h', intervalS: 15, suite: SUITE, where: 'CI (Linux and Windows) or a PC' }),
  '4h': Object.freeze({ duration: '4h', intervalS: 15, suite: SUITE, where: 'CI (Linux and Windows) or a PC' }),
  '8h': Object.freeze({ duration: '8h', intervalS: 15, suite: SUITE, where: 'the PC only (BLOCKED on CI: GitHub-hosted jobs stop at 6 h)' }),
});
const SAMPLE = 'examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl';
/** The recorded decisions (file: line index of SAMPLE; scenario: tests/fixtures/m64/translate/scenarios.json replayed by
 *  tools/record-hands-0370m64.cjs runScenario, deterministic). live = players not folded at the decision; the streets were checked with
 *  src/hand-replay.js (tests/endurance-0370m66.test.cjs). */
const DECISIONS = Object.freeze({
  flop4: Object.freeze({ source: 'file', record: 24, k: 8, street: 'flop', live: 4, note: '4-way flop (BB), 8-max 25 bb' }),
  flop3: Object.freeze({ source: 'file', record: 34, k: 13, street: 'flop', live: 3, note: '3-way flop (BTN), 3 live seats from the flop on' }),
  river4: Object.freeze({ source: 'file', record: 24, k: 17, street: 'river', live: 4, note: '4-way river (BB): preflop, flop, turn and river stages' }),
  turnHu: Object.freeze({ source: 'scenario', name: 'multiway-flop-raise', k: 13, street: 'turn', live: 2, note: 'heads-up from the turn: turn-rooted DCFR' }),
});
const QUICK_BUDGETS = Object.freeze({ preflop: 20000, flop: 20000, turn: 20000, river: 20000 });
/** The run requests (without record / actionIndex / threads / memMiB of the run; the harness adds them). */
const REQUESTS = Object.freeze({
  'run-postflop-mccfr': Object.freeze({ decision: 'flop4', body: Object.freeze({ mode: 'quick', store: 'scratch', evSamples: 2000 }) }),
  'run-hu-dcfr': Object.freeze({ decision: 'turnHu', body: Object.freeze({ mode: 'quick', store: 'scratch', evSamples: 2000, hu: Object.freeze({ maxIter: 100, checkEvery: 10, memMiB: 1024 }) }) }),
  'run-3way': Object.freeze({ decision: 'flop3', body: Object.freeze({ mode: 'quick', store: 'scratch', evSamples: 2000 }) }),
  'run-linked': Object.freeze({ decision: 'river4', body: Object.freeze({ mode: 'linked-postflop', store: 'scratch', evSamples: 20000, budgets: Object.freeze({ preflop: 40000, flop: 20000, turn: 20000, river: 20000 }) }) }),
  CK: Object.freeze({ decision: 'flop4', body: Object.freeze({ mode: 'quick', evSamples: 2000, chunkDeals: 5000, budgets: QUICK_BUDGETS }) }),
  'run-cancel': Object.freeze({ decision: 'flop4', body: Object.freeze({ mode: 'quick', store: 'scratch', evSamples: 2000, chunkDeals: 50000, budgets: Object.freeze({ preflop: 400000, flop: 20000, turn: 20000, river: 20000 }) }) }),
  'run-memory': Object.freeze({ decision: 'flop4', body: Object.freeze({ mode: 'quick', store: 'scratch', evSamples: 2000, memMiB: 64, chunkDeals: 50000, budgets: Object.freeze({ preflop: 300000, flop: 20000, turn: 20000, river: 20000 }) }) }),
});
const CLASSES_OK = Object.freeze(['approximate', 'insufficiently-trained']);   // a quick budget may fail the quality checks: both are correct answers
/** run-memory: a completed result passes only when the engine's measured peak RSS is <= the 64 MiB argument + this tolerance (MiB): the
 *  program image and the allocations outside the tables (the smallest peak RSS of a job in the 6.6 smoke evidence, the jobs.jsonl files under evidence/0.37.0-m66/endurance, was 17.1 MiB). */
const MEM_TOLERANCE_MIB = 32;
/** The per-kind verdict column: what it covers and what it does not (the leak trends are judged per run, rules 1 to 4). */
const KIND_VERDICT_LABEL = 'kind verdict (outcomes, orphans, temp; leak trends: run-level rules 1-4)';
const EXPECT = Object.freeze({
  'run-postflop-mccfr': Object.freeze({ route: 'mw-mccfr-postflop', stages: Object.freeze(['preflop:preflop-mccfr', 'flop:mw-mccfr-postflop']) }),
  'run-hu-dcfr': Object.freeze({ route: 'hu-dcfr', stages: Object.freeze(['preflop:preflop-mccfr', 'flop:mw-mccfr-postflop', 'turn:hu-dcfr']) }),
  'run-3way': Object.freeze({ route: 'mw-mccfr-postflop', stages: Object.freeze(['preflop:preflop-mccfr', 'flop:mw-mccfr-postflop']) }),
  'run-linked': Object.freeze({ route: 'mw-mccfr-postflop', stages: Object.freeze(['preflop:preflop-mccfr', 'flop:mw-mccfr-postflop', 'turn:mw-mccfr-postflop', 'river:mw-mccfr-postflop']) }),
  'run-memory': Object.freeze({ codes: Object.freeze(['solver-training-incomplete']) }),
});
const SWITCH_IDS = Object.freeze({ a: 'eightmax-endurance-a', b: 'eightmax-endurance-b' });

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mono = () => performance.now();
const msgOf = (e) => (e && e.message ? e.message : String(e));
const r1 = (x) => (fin(x) ? Math.round(x * 10) / 10 : null);
const median = (a) => { const v = a.filter(fin).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };

/** The recorded hands of DECISIONS: {name: {record (object), line (JSON line), k}}. */
function recordsOf(root) {
  const RH = require('../src/recorded-hand.js'), REC = require('./record-hands-0370m64.cjs');
  const lines = fs.readFileSync(path.join(root, SAMPLE), 'utf8').split('\n').filter(Boolean);
  const scen = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/m64/translate/scenarios.json'), 'utf8')).scenarios;
  const out = {};
  for (const [n, d] of Object.entries(DECISIONS)) {
    let rec;
    if (d.source === 'file') rec = RH.parseJsonl(lines[d.record], { validate: false }).records[0];
    else { const s = scen.find((x) => x.name === d.name); rec = REC.runScenario(Object.assign({ label: s.name }, s.script)).record; }
    out[n] = { record: rec, line: JSON.stringify(rec), k: d.k };
  }
  return out;
}

/** The digest of a finished run view (GET runs/ID): training states, stage states / solutions, class, route and the hero figures (the
 *  shown actions, else the withheld ones). Two runs of the same request on the same engine build give the same digest when the engine
 *  is deterministic for that request. */
function digestOf(v) {
  const res = isObj(v) && isObj(v.result) ? v.result : null;
  if (!res) return null;
  const stages = res.linked && Array.isArray(res.linked.stages) ? res.linked.stages : [];
  const det = isObj(res.source) && isObj(res.source.detail) ? res.source.detail : {};
  const acts = Array.isArray(res.actions) && res.actions.length ? res.actions : isObj(det.withheld) && Array.isArray(det.withheld.actions) ? det.withheld.actions : [];
  const x = { trainings: (v.trainings || []).map((t) => t.stateSha256 || null), resultClass: res.resultClass || null, route: res.route || null,
    stages: stages.map((s) => [s.street, s.route, s.stateSha256 || null, s.solutionSha256 || null, s.deals === undefined ? null : s.deals, s.iterations === undefined ? null : s.iterations]),
    actions: acts.map((a) => [a.label || a.type || null, fin(a.frequency) ? a.frequency : null, fin(a.ev) ? a.ev : null, fin(a.evStdErr) ? a.evStdErr : null]) };
  return sha256(JSON.stringify(x));
}
const stagesOf = (v) => (isObj(v) && isObj(v.result) && v.result.linked && Array.isArray(v.result.linked.stages) ? v.result.linked.stages.map((s) => s.street + ':' + s.route) : []);
const codesOf = (v) => (isObj(v) && isObj(v.result) && Array.isArray(v.result.errors) ? v.result.errors.map((e) => e.code) : []);

// ------------------------------------------------------------------------------------------------------------- harness side
/** The harness kinds. ctx: {api, host, engineRunning, recs, threads, memMiB, timeoutMs, cycle, state (kept across jobs), R (result module)}.
 *  Each returns {r (the job reply: outcome, ms and details), expected, ok (true | false | null = skipped)}. */
function harnessKinds() {
  /** POST runs, then poll GET runs/ID until it is no longer running / pausing. hook(view, ctl) may pause or cancel once. */
  async function runFlow(ctx, kind, extra, hook) {
    const q = REQUESTS[kind] || REQUESTS.CK, d = ctx.recs[q.decision];
    const body = Object.assign({ record: d.line, actionIndex: d.k, threads: ctx.threads, memMiB: ctx.memMiB, timeoutMs: ctx.timeoutMs, label: 'endurance ' + kind }, q.body, extra || {});
    if (body.hu) body.hu = Object.assign({}, body.hu, { threads: ctx.threads });
    const t1 = mono(), post = await ctx.api('POST', '/api/analysis/runs', body);
    if (post.status !== 202 || !post.json || !post.json.runId) return { outcome: 'http-' + post.status + (post.json && post.json.code ? ':' + post.json.code : ''), ms: mono() - t1, view: null, control: [] };
    const id = post.json.runId, control = [];
    let v = null, finished = false;
    for (const until = Date.now() + ctx.timeoutMs + (fin(ctx.pollGraceMs) ? ctx.pollGraceMs : 120000); Date.now() < until;) {
      const g = await ctx.api('GET', '/api/analysis/runs/' + id); v = g.json;
      if (g.status !== 200 || !v) return { outcome: 'http-' + g.status, ms: mono() - t1, view: null, control, runId: id };
      if (hook && (await hook(v, id, control)) === 'continue') { await sleep(200); continue; }   // the hook acted (e.g. resume): poll again
      if (!['running', 'pausing'].includes(v.state)) { finished = true; break; }
      await sleep(200);
    }
    if (!finished && v) {
      // the poll deadline passed with the run still running / pausing / paused: cancel it so it cannot overlap the next job; the job is
      // never ok (its outcome starts with deadline-exceeded); the cancel and the state it reached are recorded
      const c = await ctx.api('POST', '/api/analysis/runs/' + id + '/cancel', {}); control.push('deadline-cancel:' + c.status);
      let after = v.state;
      for (const until = Date.now() + (fin(ctx.cancelWaitMs) ? ctx.cancelWaitMs : 60000); Date.now() < until;) {
        const g = await ctx.api('GET', '/api/analysis/runs/' + id); if (g.status !== 200 || !g.json) { after = 'http-' + g.status; break; }
        after = g.json.state; if (!['running', 'pausing', 'paused'].includes(after)) break; await sleep(500);
      }
      control.push('after-deadline-cancel:' + after);
      return { outcome: 'deadline-exceeded:' + v.state + '>' + after, ms: mono() - t1, view: v, control, runId: id, deadlineCancel: true };
    }
    return { outcome: v ? v.state : 'no-view', ms: mono() - t1, view: v, control, runId: id };
  }
  /** A finished content run: done, the expected route and stages, a result class of CLASSES_OK, a valid result without a GTO claim. */
  function judgeContent(ctx, kind, f) {
    const e = EXPECT[kind], v = f.view, res = v && v.result;
    const valid = res ? ctx.R.validate(res) : null, st = stagesOf(v);
    const outcome = f.outcome + (res ? ':' + res.resultClass + ':' + (res.route || '-') + ':' + st.map((s) => s.split(':')[0]).join('>') : '');
    const problems = [];
    if (f.outcome !== 'done') problems.push('state ' + f.outcome + (v && v.error ? ' (' + v.error.code + ')' : ''));
    if (res && !CLASSES_OK.includes(res.resultClass)) problems.push('result class ' + res.resultClass + ' (' + codesOf(v).join(',') + ')');
    if (res && res.route !== e.route) problems.push('route ' + res.route);
    if (res && JSON.stringify(st) !== JSON.stringify(e.stages)) problems.push('stages ' + st.join(' '));
    if (res && valid && !valid.ok) problems.push('invalid result: ' + (valid.problems || []).slice(0, 3).join('; '));
    if (res && (res.gtoClaim !== false || res.accuracyVerified !== false)) problems.push('gtoClaim / accuracyVerified not false');
    if (!res && f.outcome === 'done') problems.push('no result');
    const hu = kind === 'run-hu-dcfr' && res ? res.linked.stages[res.linked.stages.length - 1] : null;
    if (hu && !(fin(hu.iterations) && hu.iterations > 0 && fin(hu.exploitabilityPct))) problems.push('the DCFR stage records no iterations / exploitability');
    return { r: { outcome, ms: f.ms, runId: f.runId, resultClass: res ? res.resultClass : null, route: res ? res.route : null, stages: st, codes: codesOf(v), digest: digestOf(v),
      trainings: v ? (v.trainings || []).map((t) => t.how) : [], peakRssMiB: v && v.progress ? v.progress.peakRssMiB : null, huIterations: hu ? hu.iterations : null, huExploitabilityPct: hu ? hu.exploitabilityPct : null, problems },
    expected: 'done:' + CLASSES_OK.join('|') + ':' + e.route + ':' + e.stages.map((s) => s.split(':')[0]).join('>') + ' (valid result, gtoClaim false)', ok: problems.length === 0 };
  }
  const content = (kind) => async (ctx) => judgeContent(ctx, kind, await runFlow(ctx, kind));
  return Object.freeze({
    'run-postflop-mccfr': content('run-postflop-mccfr'),
    'run-hu-dcfr': content('run-hu-dcfr'),
    'run-3way': content('run-3way'),
    'run-linked': content('run-linked'),
    async 'run-cache'(ctx) {
      const t1 = mono();
      const u = await runFlow(ctx, 'CK', { store: 'scratch' }), a = await runFlow(ctx, 'CK', { store: 'persistent' }), b = await runFlow(ctx, 'CK', { store: 'persistent' });
      const du = digestOf(u.view), da = digestOf(a.view), db = digestOf(b.view);
      const hows = (f) => (f.view ? (f.view.trainings || []).map((t) => t.how) : []);
      const hb = hows(b), same = !!du && du === da && da === db;
      if (u.outcome === 'done' && du) ctx.state.ckDigest = { digest: du, cycle: ctx.cycle };
      const outcome = 'uncached:' + u.outcome + '[' + hows(u).join(',') + '],cached1:' + a.outcome + '[' + hows(a).join(',') + '],cached2:' + b.outcome + '[' + hb.join(',') + '],same:' + same;
      const ok = u.outcome === 'done' && a.outcome === 'done' && b.outcome === 'done' && hb.length > 0 && hb.every((h) => h === 'store-hit') && hows(u).every((h) => h === 'trained') && same;
      return { r: { outcome, ms: mono() - t1, digests: { uncached: du, cached1: da, cached2: db }, msUncached: r1(u.ms), msCached1: r1(a.ms), msCached2: r1(b.ms) },
        expected: 'uncached trains every stage, the second persistent run takes every training from the store (store-hit), all three digests equal', ok };
    },
    async 'run-checkpoint'(ctx) {
      // the uninterrupted reference: the uncached run of run-cache in this run; when none ran yet (e.g. --kinds run-checkpoint), one here
      let refRun = null;
      if (!ctx.state.ckDigest) { const u = await runFlow(ctx, 'CK', { store: 'scratch' }); refRun = u.outcome; const du = digestOf(u.view); if (u.outcome === 'done' && du) ctx.state.ckDigest = { digest: du, cycle: ctx.cycle, by: 'run-checkpoint' }; }
      let asked = false, paused = false, resumed = false;
      const f = await runFlow(ctx, 'CK', { store: 'scratch' }, async (v, id, control) => {
        if (!asked && v.state === 'running' && v.phase === 'train' && (await ctx.engineRunning())) { const p = await ctx.api('POST', '/api/analysis/runs/' + id + '/pause', {}); control.push('pause:' + p.status); asked = p.status === 202; return null; }
        if (asked && !resumed && v.state === 'paused') { paused = true; const p = await ctx.api('POST', '/api/analysis/runs/' + id + '/resume', {}); control.push('resume:' + p.status); resumed = p.status === 202; return 'continue'; }
        return null;
      });
      const v = f.view, d = digestOf(v), hows = v ? (v.trainings || []).map((t) => t.how) : [], sessions = v && v.progress ? v.progress.sessions : null;
      const ref = ctx.state.ckDigest || null, same = ref && d ? d === ref.digest : null;
      const outcome = (paused ? 'paused>' : 'not-paused>') + (resumed ? 'resumed>' : '') + f.outcome + '[' + hows.join(',') + '],sessions:' + sessions + ',sameAsUninterrupted:' + (same === null ? 'no-reference' : same) + (refRun ? ',reference:' + refRun : '');
      const base = paused && resumed && f.outcome === 'done' && sessions === 2 && hows.includes('continued');
      return { r: { outcome, ms: f.ms, control: f.control, digest: d, reference: ref, referenceRunHere: refRun }, expected: 'paused>resumed>done (2 sessions, a continued training), digest = the uninterrupted reference (the uncached run of run-cache, or one run here first)', ok: base && same === true };
    },
    async 'run-cancel'(ctx) {
      let sent = false;
      const delay = 1000 + (ctx.cycle % 5) * 300;
      const f = await runFlow(ctx, 'run-cancel', null, async (v, id, control) => {
        if (!sent && v.state === 'running' && v.phase === 'train' && (await ctx.engineRunning())) { await sleep(delay); const c = await ctx.api('POST', '/api/analysis/runs/' + id + '/cancel', {}); control.push('cancel:' + c.status); sent = c.status === 202 || c.status === 200; }
        return null;
      });
      return { r: { outcome: f.outcome + (sent ? '' : ':cancel-not-sent'), ms: f.ms, control: f.control, delayMs: delay }, expected: 'cancelled (the run folder removed: temp rule; no engine process left: orphan rule)', ok: f.outcome === 'cancelled' && sent };
    },
    async 'run-memory'(ctx) {
      const f = await runFlow(ctx, 'run-memory', { memMiB: 64 }), v = f.view;
      const code = v && v.error ? v.error.code : codesOf(v)[0] || null, res = v && v.result;
      const outcome = f.outcome + ':' + (res ? res.resultClass : 'no-result') + ':' + (code || 'none');
      const refused = (f.outcome === 'failed' || f.outcome === 'done') && EXPECT['run-memory'].codes.includes(code) && (!res || res.source.kind === 'none');
      // a completed result counts only when the engine's measured peak RSS stayed within the memory argument plus MEM_TOLERANCE_MIB
      // (the program image and non-table allocations); no measured peak RSS = not verifiable = not ok
      const peak = v && v.progress && fin(v.progress.peakRssMiB) ? v.progress.peakRssMiB : null, limit = REQUESTS['run-memory'].body.memMiB + MEM_TOLERANCE_MIB;
      const completed = f.outcome === 'done' && res && CLASSES_OK.includes(res.resultClass);
      const fits = completed && peak !== null && peak <= limit;
      return { r: { outcome: outcome + (completed ? ':peakRssMiB=' + peak : ''), ms: f.ms, code, refused: !!refused, fits: !!fits, peakRssMiB: peak, peakLimitMiB: limit },
        expected: 'refused solver-training-incomplete (table limit at 64 MiB), or a completed result from an engine whose measured peak RSS is <= ' + limit + ' MiB (64 + ' + MEM_TOLERANCE_MIB + ' tolerance)', ok: !!(refused || fits) };
    },
    async 'engine-switch'(ctx) {
      const r = await ctx.host('engine-switch', { seed: 6000 + ctx.cycle });
      if (r.skipped) return { r: Object.assign({}, r, { skipped: true }), expected: 'select A + analysis, select B + analysis, rollback -> A (SKIPPED: ' + r.why + '; never counted as passed)', ok: null };
      return { r, expected: 'select:A,analysis:A build,select:B,analysis:B build,rollback:A', ok: r.switchOk === true };
    },
  });
}

// ------------------------------------------------------------------------------------------------------------- service side
/** engine-switch in the service process: a second engine manager on cfg.switchDataDir (no development override: env {}). Usable engines:
 *  the package's (Windows) or the two user engines made by makeSwitchEngines (Linux). Analysis = the 6.4 preflop path (createAnalyzer65)
 *  on the reference decision, 5,000 deals, no cache. */
async function engineSwitchOp(cfg, a, deps) {
  const { EM, A, lines, REF, evSamples } = deps, t0 = mono();
  const sm = EM.createManager({ root: cfg.root, dataDir: cfg.switchDataDir, env: {} });
  const l = await sm.list();
  if (!l.ok) return { outcome: 'list-failed:' + l.code, skipped: true, why: 'the engine list failed', ms: mono() - t0 };
  const usable = l.engines.filter((e) => e.usable && e.status !== 'rollback');
  if (usable.length < 2) return { outcome: 'skipped-' + usable.length + '-usable-engine', skipped: true, why: usable.length + ' usable (non-rollback) engine(s) in the switch data dir (Linux: give --engine-b)', usable: usable.map((e) => e.engineId), ms: mono() - t0 };
  const ids = usable.map((e) => e.engineId);
  const A1 = ids.includes(SWITCH_IDS.a) ? SWITCH_IDS.a : ids[0], B1 = ids.includes(SWITCH_IDS.b) ? SWITCH_IDS.b : ids.find((x) => x !== A1);
  const steps = [];
  async function analyzeOn() {
    const an = A.createAnalyzer65({ root: cfg.root, engineManager: sm, cache: false });
    try { const res = await an.analyze(lines[REF.record], REF.k, { source: 'native', menus: 'light', seed: a.seed, limits: { deals: 5000, threads: cfg.threads, memMiB: cfg.memMiB, evSamples, timeoutMs: 120000 } }); return res; } finally { an.close(); }
  }
  const s1 = await sm.select(A1); steps.push('select:' + A1 + ':' + (s1.ok ? 'ok' : s1.code));
  const ra = s1.ok ? await analyzeOn() : null, ba = s1.ok ? s1.engine.build : null;
  steps.push('analysis:' + (ra ? ra.source.kind + ':' + (ra.solver ? ra.solver.build : '?') : 'not-run'));
  const s2 = await sm.select(B1); steps.push('select:' + B1 + ':' + (s2.ok ? 'ok' : s2.code));
  const rb = s2.ok ? await analyzeOn() : null, bb = s2.ok ? s2.engine.build : null;
  steps.push('analysis:' + (rb ? rb.source.kind + ':' + (rb.solver ? rb.solver.build : '?') : 'not-run'));
  const rl = await sm.rollback(), cur = await sm.current();
  steps.push('rollback:' + (rl.ok ? rl.selected : rl.code) + ',current:' + (cur.ok ? cur.engine.engineId : cur.code));
  const natOk = (res, build) => !!res && res.solver && res.solver.build === build && (res.source.kind === 'native-calculation' || ['no-strategy-row', 'strategy-not-trained'].includes(((res.errors || [])[0] || {}).code));
  const switchOk = s1.ok && s2.ok && natOk(ra, ba) && natOk(rb, bb) && ba !== bb && rl.ok && rl.selected === A1 && cur.ok && cur.engine.engineId === A1;
  return { outcome: steps.join(','), switchOk, engines: { a: { id: A1, build: ba }, b: { id: B1, build: bb } }, ms: mono() - t0 };
}

/** Linux: the two programs (--engine, --engine-b) as user engines of dir (engines/<id>/mwcli + ENGINE-MANIFEST.json made by
 *  tools/engine-manifest-0370m65.cjs, which runs --build-id and --capabilities) trusted by dir's user trust store (status supported). */
async function makeSwitchEngines(dir, programs) {
  const MF = require('./engine-manifest-0370m65.cjs'), TE = require('./trusted-engines-0370m65.cjs'), EM = require('../analysis/engine-manager.cjs'), MB = require('../analysis/mwcli-bridge.cjs');
  const ids = [SWITCH_IDS.a, SWITCH_IDS.b], items = [], out = [];
  for (let i = 0; i < programs.length && i < 2; i++) {
    const caps = await MB.create({ program: programs[i] }).capabilities({ timeoutMs: 20000 });
    if (!caps.ok) return { ok: false, code: 'capabilities-failed', message: programs[i] + ': ' + caps.code + ' ' + caps.message };
    const folder = path.join(dir, EM.USER_ENGINES_DIR, ids[i]); fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(programs[i], path.join(folder, 'mwcli')); fs.chmodSync(path.join(folder, 'mwcli'), 0o755);
    const m = await MF.makeManifest(folder, { engineId: ids[i], engineVersion: caps.info.version, program: 'mwcli', platform: EM.hostPlatform(), source: { kind: 'endurance engine switch', note: 'a copy of an engine given to the endurance harness' } });
    if (!m.ok) return { ok: false, code: m.code, message: m.message };
    fs.writeFileSync(path.join(folder, EM.MANIFEST_FILE), m.text);
    items.push({ manifest: path.join(folder, EM.MANIFEST_FILE), status: 'supported' }); out.push({ engineId: ids[i], version: caps.info.version, build: caps.info.build });
  }
  if (items.length) { const t = await TE.makeTrust(items); if (!t.ok) return t; fs.writeFileSync(path.join(dir, EM.USER_TRUST_FILE), t.text); }
  return { ok: true, engines: out };
}

// ------------------------------------------------------------------------------------------------------------- per-kind verdict table
/** The per-kind verdict table of a run (pure): for every kind of the cycle: jobs, ok, unexpected, skipped, orphan and temp findings after
 *  its jobs, the largest fd / handle change across one of its jobs (idle before -> idle after) and the median service RSS / working-set
 *  change, the median time of the first and last third. verdict: NOT RUN (no job), FAIL (an unexpected outcome, or an orphan / temp finding
 *  after one of its jobs), SKIPPED (every job skipped, or some skipped and the rest ok: never a pass), PASS (every job ok). */
function kindTable(cycle, jobs, samples, runMs, t0) {
  const kinds = (cycle || []).filter((k, i, a) => a.indexOf(k) === i);
  for (const j of jobs) if (!kinds.includes(j.kind)) kinds.push(j.kind);
  const post = samples.filter((s) => s.kind === 'post-job' && s.host).sort((a, b) => a.t - b.t);
  const deltas = {};   // kind -> [{fd, rss}]
  for (let i = 1; i < post.length; i++) {
    const p = post[i - 1], c = post[i], k = c.jobKind; if (!k || p.idle !== true || c.idle !== true) continue;
    const cnt = (s) => (fin(s.host.fds) ? s.host.fds : fin(s.host.handles) ? s.host.handles : null), mem = (s) => (fin(s.host.rssMB) ? s.host.rssMB : fin(s.host.wsMB) ? s.host.wsMB : null);
    (deltas[k] || (deltas[k] = [])).push({ fd: cnt(p) !== null && cnt(c) !== null ? cnt(c) - cnt(p) : null, rss: mem(p) !== null && mem(c) !== null ? mem(c) - mem(p) : null });
  }
  const rows = [];
  for (const k of kinds) {
    const js = jobs.filter((j) => j.kind === k), isSkip = (j) => j.skipped === true && j.ok === null;
    const okN = js.filter((j) => j.ok === true).length, skipN = js.filter(isSkip).length, bad = js.filter((j) => j.ok !== true && !isSkip(j));
    const seqs = new Set(js.map((j) => j.seq));
    const orph = samples.filter((s) => s.kind === 'post-job' && seqs.has(s.job) && s.orphans && (s.orphans.orphans.length || s.orphans.lingering.length)).length;
    const temp = samples.filter((s) => s.kind === 'post-job' && s.idle === true && seqs.has(s.job) && s.temp && s.temp.leftovers.length).length;
    const d = deltas[k] || [], fds = d.map((x) => x.fd).filter(fin), rss = d.map((x) => x.rss).filter(fin);
    const st = (j) => (fin(j.startT) ? j.startT - (t0 || 0) : null);
    const first = js.filter((j) => st(j) !== null && st(j) <= runMs / 3).map((j) => j.ms), last = js.filter((j) => st(j) !== null && st(j) >= runMs * 2 / 3).map((j) => j.ms);
    const verdict = !js.length ? 'NOT RUN' : bad.length || orph || temp ? 'FAIL' : skipN ? 'SKIPPED' : okN === js.length ? 'PASS' : 'FAIL';
    rows.push({ kind: k, verdict, jobs: js.length, ok: okN, unexpected: bad.length, skipped: skipN, orphanFindings: orph, tempFindings: temp,
      fdOrHandleDeltaMax: fds.length ? Math.max(...fds) : null, fdOrHandleDeltaMin: fds.length ? Math.min(...fds) : null, rssDeltaMedianMB: r1(median(rss)),
      medianMs: r1(median(js.map((j) => j.ms))), firstThirdMedianMs: r1(median(first)), lastThirdMedianMs: r1(median(last)),
      outcomes: js.reduce((o, j) => { o[j.outcome] = (o[j.outcome] || 0) + 1; return o; }, {}), problems: bad.slice(0, 5).map((j) => j.problem || j.outcome) });
  }
  return rows;
}
function kindTableMd(rows) {
  const L = ['| job kind | ' + KIND_VERDICT_LABEL + ' | jobs | ok | unexpected | skipped | orphan / temp findings | fd or handle change per job (min..max) | median RSS change per job (MB) | median ms (first -> last third) |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) L.push('| ' + [r.kind, r.verdict, r.jobs, r.ok, r.unexpected, r.skipped, r.orphanFindings + ' / ' + r.tempFindings, r.fdOrHandleDeltaMin === null ? '-' : r.fdOrHandleDeltaMin + '..' + r.fdOrHandleDeltaMax,
    r.rssDeltaMedianMB === null ? '-' : r.rssDeltaMedianMB, r.medianMs + ' (' + (r.firstThirdMedianMs === null ? '-' : r.firstThirdMedianMs) + ' -> ' + (r.lastThirdMedianMs === null ? '-' : r.lastThirdMedianMs) + ')'].join(' | ') + ' |');
  return L.join('\n');
}

module.exports = Object.freeze({ SUITE, KINDS, CYCLE66, PROFILES, DECISIONS, REQUESTS, EXPECT, CLASSES_OK, MEM_TOLERANCE_MIB, KIND_VERDICT_LABEL, SWITCH_IDS, SAMPLE, digestOf, kindTable, kindTableMd, recordsOf, harnessKinds, engineSwitchOp, makeSwitchEngines, msgOf });
