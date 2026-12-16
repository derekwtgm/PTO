#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 (package M2, package C open decision b): EV CONFIDENCE INTERVAL AND TIME vs evSamples
 * (OFFLINE replay).
 *
 * For each cell of the 6.4 PC sample (tools/solver-coverage-0370m64.cjs buildMatrix ids) the linked analysis (analysis/linked-analyzer.cjs,
 * qualityGate record) runs once per evSamples value at the same MCCFR budgets (default: the 6.5 defaults). The preflop state is trained once
 * and reused from the analyzer's state cache (same spec, same deals: the same state SHA-256, checked); postflop stages are retrained (the
 * same state SHA-256 again, checked: training is deterministic). Per (cell, evSamples): the EV status, the largest ci95 half width of an action
 * (bb), its ratio to the ev-ci95 threshold (2 % of the pot, analysis/quality.cjs), the ev-ci95 check status, the EV time (mwcli --ev, ms), the
 * whole analysis time, the continuation fallback share (coverage.maxActionFallbackShare) and the state SHA-256.
 *
 *   node tools/ev-samples-0370m65.cjs --out RUN.jsonl --ids a,b [--samples 2000,10000,50000,200000] [--threads 1] [--mem 2048] [--preflop 500000] [--postflop 200000]
 *   node tools/ev-samples-0370m65.cjs --report-only --out RUN.jsonl [--report OUT.json] [--md OUT.md]
 * One JSONL line per (cell, evSamples); resume skips lines already present. Exit 0 ok, 2 usage, 3 no engine. No process is started here. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const ROOT = path.join(__dirname, '..');
const TOOL = 'tools/ev-samples-0370m65.cjs', FORMAT = 'eightmax-workbench-ev-samples-m65';
const DEFAULT_IDS = Object.freeze(['A:t8:25bb:BTN:first-in', 'A:t8:25bb:BB:facing-co-open', 'A:c8:100bb:BB:facing-co-open', 'C:t8:10bb:facing-jam', 'B:t8:25bb:flop:multiway:first', 'B:t8:25bb:river:multiway:first', 'C:c6:100bb:rake:river-multiway-facing-bet']);
const DEFAULT_SAMPLES = Object.freeze([2000, 10000, 20000, 50000, 200000]);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r4 = (x) => (fin(x) ? Math.round(x * 10000) / 10000 : null);
const usage = (m) => Object.assign(new Error(m), { usage: true });
const key = (x) => x.id + '|' + x.evSamples;

function ciHalfMax(ev) {
  if (!ev) return null;
  const rows = ev.range ? [ev.range] : ev.hands || [], w = [];
  for (const r of rows) for (const c of r.ci95 || []) if (Array.isArray(c) && fin(c[0]) && fin(c[1])) w.push((c[1] - c[0]) / 2);
  return w.length ? Math.max(...w) : null;
}
async function runCells(ids, samples, o) {
  const RHT = require('./record-hands-0370m64.cjs'), C64 = require('./solver-coverage-0370m64.cjs'), HR = require('../src/hand-replay.js');
  const matrix = new Map(C64.buildMatrix().cells.map((c) => [c.id, c]));
  const done = new Set(readJsonl(o.out).map(key)), log = o.log || (() => {});
  for (const id of ids) {
    const cell = matrix.get(id); if (!cell) { append(o.out, { id, evSamples: null, ran: false, reason: 'no such cell in the 6.4 matrix' }); continue; }
    const rec = RHT.runScenario(cell.script), k = rec.summary.heroActionIndex, dp = HR.decisionPoint(rec.record, k);
    for (const n of samples) {
      if (done.has(id + '|' + n)) { log(id + ' ' + n + ': already in the output (resume)'); continue; }
      const cap = {}, tap = (kind, v) => { if (kind === 'ev' || kind === 'node') cap[kind] = v; };
      const t0 = Date.now(), load0 = os.loadavg();
      const r = await o.analyzer.analyze(rec.record, k, { source: 'native', payoff: cell.payoff, qualityGate: 'record', budgetStepDown: false, tool: TOOL, onEngineOutputs: tap,
        budgets: { preflop: o.preflop, flop: o.postflop, turn: o.postflop, river: o.postflop }, limits: { threads: o.threads, memMiB: o.memMiB, evSamples: n, evSeed: 7, timeoutMs: o.timeoutMs } });
      const q = (r.coverage && r.coverage.quality) || {}, ck = (q.checks || []).find((c) => c.id === 'ev-ci95') || null, cf = (q.checks || []).find((c) => c.id === 'continuation-fallback') || null;
      const hw = ciHalfMax(cap.ev);
      const row = { id, street: dp.street, evSamples: n, ran: true, resultClass: r.resultClass, error: r.errors && r.errors[0] ? r.errors[0].code : null, evStatus: cap.ev ? cap.ev.status : null,
        evUnit: cap.ev && cap.ev.utility ? cap.ev.utility.unit || cap.ev.utility.model || null : null,
        ciHalfMaxBB: r4(hw), evCi95: ck ? { status: ck.status, measured: r4(ck.measured), threshold: r4(ck.threshold) } : null, ratioToThreshold: ck && fin(ck.measured) && fin(ck.threshold) && ck.threshold > 0 ? r4(ck.measured / ck.threshold) : null,
        continuationFallback: cf ? { status: cf.status, measured: r4(cf.measured) } : null, evMs: r.timing && fin(r.timing.evMs) ? Math.round(r.timing.evMs) : null, analysisMs: Date.now() - t0,
        stateSha256: r.reproducibility ? r.reproducibility.stateSha256 || null : null, loadAvgStart: load0.map(r4), loadAvgEnd: os.loadavg().map(r4),
        settings: { threads: o.threads, memMiB: o.memMiB, preflop: o.preflop, postflop: o.postflop } };
      append(o.out, row);
      log(id + ' ' + n + ': ev ' + row.evStatus + ' ci half ' + row.ciHalfMaxBB + ' (x' + row.ratioToThreshold + ' of the threshold) ' + (ck ? ck.status : '-') + ', ev ' + row.evMs + ' ms, analysis ' + row.analysisMs + ' ms');
    }
  }
}
function append(file, obj) { fs.appendFileSync(file, JSON.stringify(obj) + '\n'); }
function readJsonl(file) { if (!file || !fs.existsSync(file)) return []; return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); }

/** Per cell: the fitted exponent of ci ~ N^b (log-log least squares; 1/sqrt(N) gives b = -0.5), EV ms per 1000 samples, and the samples
 *  that the fit predicts for the threshold (a PREDICTION, labelled; clipped to the engine maximum 2,000,000). */
function fitOf(rows) {
  const p = rows.filter((x) => x.ran && fin(x.ciHalfMaxBB) && x.ciHalfMaxBB > 0);
  if (p.length < 2) return null;
  const X = p.map((x) => Math.log(x.evSamples)), Y = p.map((x) => Math.log(x.ciHalfMaxBB)), mx = X.reduce((a, b) => a + b, 0) / X.length, my = Y.reduce((a, b) => a + b, 0) / Y.length;
  let nu = 0, de = 0; for (let i = 0; i < X.length; i++) { nu += (X[i] - mx) * (Y[i] - my); de += (X[i] - mx) ** 2; }
  const b = de > 0 ? nu / de : null, a = b === null ? null : my - b * mx;
  const thr = p.map((x) => x.evCi95 && x.evCi95.threshold).find(fin);
  const need = b !== null && b < 0 && fin(thr) ? Math.exp((Math.log(thr) - a) / b) : null;
  const t = rows.filter((x) => x.ran && fin(x.evMs) && x.evSamples >= 10000);
  const msPer1k = t.length ? t.reduce((s, x) => s + x.evMs / (x.evSamples / 1000), 0) / t.length : null;
  return { exponent: r4(b), thresholdBB: thr === undefined ? null : thr, samplesForThresholdPredicted: need === null ? null : Math.round(need), predictionAboveEngineMax: need !== null && need > 2000000, evMsPer1000Samples: r4(msPer1k),
    predictedEvSecondsAtThreshold: need !== null && msPer1k !== null ? r4((need / 1000) * msPer1k / 1000) : null, note: 'PREDICTION from a log-log fit of the measured half widths; not a measurement' };
}
function buildReport(lines, meta) {
  const ids = [...new Set(lines.map((x) => x.id))], perCell = ids.map((id) => { const rows = lines.filter((x) => x.id === id).sort((a, b) => a.evSamples - b.evSamples); const sh = [...new Set(rows.map((x) => x.stateSha256).filter(Boolean))];
    return { id, street: rows[0] ? rows[0].street : null, rows, sameState: sh.length <= 1, fit: fitOf(rows) }; });
  const samples = [...new Set(lines.map((x) => x.evSamples).filter(fin))].sort((a, b) => a - b);
  const bySamples = samples.map((n) => { const R = lines.filter((x) => x.evSamples === n && x.ran); return { evSamples: n, cells: R.length, evCi95Pass: R.filter((x) => x.evCi95 && x.evCi95.status === 'PASS').length, evCi95Fail: R.filter((x) => x.evCi95 && x.evCi95.status === 'FAIL').length,
    evCi95NotRun: R.filter((x) => !x.evCi95 || x.evCi95.status === 'NOT RUN').length, evMsMedian: median(R.map((x) => x.evMs).filter(fin)), evMsMax: R.map((x) => x.evMs).filter(fin).reduce((a, b) => Math.max(a, b), 0) }; });
  return { format: FORMAT, version: 1, createdBy: { workbench: require('../src/solver-analysis-result.js').WORKBENCH_CURRENT, tool: TOOL }, offlineOnly: true, gtoClaim: false, accuracyVerified: false, engine: meta.engine || null, machine: meta.machine || null,   // 0.37.0 Milestone 6.6: the running Workbench (was the literal 0.37.0-m6.5)
    threshold: 'ev-ci95: the largest action ci95 half width <= 2 % of the starting pot (analysis/quality.cjs THRESHOLDS.EV_CI95_HALF_MAX_PCT_POT), unchanged', bySamples, perCell };
}
function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; }
function renderMarkdown(rep) {
  const o = ['# EV samples: ci95 half width and time - EightMax Test Workbench ' + ((rep.createdBy && rep.createdBy.workbench) || '0.37.0') + ' (tool of Milestone 6.5 package M2)', '', 'Generated by `' + TOOL + '`. OFFLINE replay. ' + rep.threshold + '. Engine: ' + (rep.engine ? rep.engine.version + ' build `' + rep.engine.build + '`, program SHA-256 `' + rep.engine.programSha256 + '`' : 'not recorded') + '. Machine: ' + (rep.machine ? rep.machine.cpuModel + ', ' + rep.machine.cpus + ' logical, ' + rep.machine.platform : '-') + '.', ''];
  o.push('| evSamples | cells | ev-ci95 PASS | FAIL | NOT RUN | EV ms (median / max) |', '|---:|---:|---:|---:|---:|---|');
  for (const b of rep.bySamples) o.push('| ' + b.evSamples + ' | ' + b.cells + ' | ' + b.evCi95Pass + ' | ' + b.evCi95Fail + ' | ' + b.evCi95NotRun + ' | ' + b.evMsMedian + ' / ' + b.evMsMax + ' |');
  o.push('', '| cell | evSamples | EV status | ci95 half max (bb) | threshold (bb) | ratio | ev-ci95 | continuation fallback | EV ms | analysis ms |', '|---|---:|---|---:|---:|---:|---|---:|---:|---:|');
  for (const c of rep.perCell) for (const r of c.rows) o.push('| `' + c.id + '` | ' + r.evSamples + ' | ' + r.evStatus + ' | ' + r.ciHalfMaxBB + ' | ' + (r.evCi95 ? r.evCi95.threshold : '-') + ' | ' + r.ratioToThreshold + ' | ' + (r.evCi95 ? r.evCi95.status : '-') + ' | ' + (r.continuationFallback ? r.continuationFallback.measured : '-') + ' | ' + r.evMs + ' | ' + r.analysisMs + ' |');
  o.push('', '| cell | same state for every evSamples | fitted exponent (ci ~ N^b) | EV ms per 1000 samples | samples for the threshold (PREDICTION) | predicted EV s at that size |', '|---|---|---:|---:|---:|---:|');
  for (const c of rep.perCell) o.push('| `' + c.id + '` | ' + c.sameState + ' | ' + (c.fit ? c.fit.exponent : '-') + ' | ' + (c.fit ? c.fit.evMsPer1000Samples : '-') + ' | ' + (c.fit ? c.fit.samplesForThresholdPredicted + (c.fit.predictionAboveEngineMax ? ' (above the engine maximum 2,000,000)' : '') : '-') + ' | ' + (c.fit ? c.fit.predictedEvSecondsAtThreshold : '-') + ' |');
  return o.join('\n') + '\n';
}
function parseArgs(argv) {
  const o = { threads: 1, memMiB: 2048, preflop: 500000, postflop: 200000, samples: DEFAULT_SAMPLES.slice(), timeoutMs: 7200000 };
  const int = (v, a, lo, hi) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw usage(a + ' must be ' + lo + '..' + hi); return n; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--out') o.out = next(); else if (a === '--ids') o.ids = next().split(',').filter(Boolean); else if (a === '--report') o.report = next(); else if (a === '--md') o.md = next();
    else if (a === '--report-only') o.reportOnly = true; else if (a === '--quiet') o.quiet = true; else if (a === '--dedicated') o.dedicated = true;
    else if (a === '--samples') o.samples = next().split(',').filter(Boolean).map((x) => int(x, a, 16, 2000000));
    else if (a === '--threads') o.threads = int(next(), a, 1, 64); else if (a === '--mem') o.memMiB = int(next(), a, 64, 16384);
    else if (a === '--preflop') o.preflop = int(next(), a, 1000, 10000000); else if (a === '--postflop') o.postflop = int(next(), a, 1000, 10000000);
    else throw usage('unknown argument ' + a);
  }
  if (!o.out) throw usage('--out RUN.jsonl is required');
  if (!o.dedicated && o.memMiB > 3072) throw usage('a memory argument above 3072 MiB needs --dedicated');
  for (const f of [o.out, o.report, o.md].filter(Boolean)) { const rel = path.relative(ROOT, path.resolve(f)); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw usage('outputs go outside the application folder: ' + f); }
  return o;
}
function machine() { const c = os.cpus(); return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, ramGiB: Math.round(os.totalmem() / 2 ** 30), platform: process.platform + '-' + process.arch, node: process.version }; }
async function main(argv, io) {
  const out = (io && io.out) || ((t) => process.stdout.write(t)), err = (io && io.err) || ((t) => process.stderr.write(t));
  let o; try { o = parseArgs(argv); } catch (e) { err('usage: ' + e.message + '\n'); return 2; }
  let engine = null;
  if (!o.reportOnly) {
    const EM = require('../analysis/engine-manager.cjs'), LA = require('../analysis/linked-analyzer.cjs');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'm65-ev-samples-')), work = path.join(base, 'work'); fs.mkdirSync(work);
    const mgr = EM.createManager({ root: ROOT, dataDir: path.join(base, 'data'), workBase: work, env: process.env });
    try {
      const cur = await mgr.current({}); if (!cur.ok) { err('no engine: ' + cur.code + '\n'); return 3; }
      const e = cur.engine; engine = { version: e.engineVersion, build: e.build, programSha256: e.programSha256 || null };
      fs.appendFileSync(o.out, '');
      const la = LA.createLinkedAnalyzer({ engineManager: mgr, root: ROOT, workBase: work, tool: TOOL, cache: true });
      try { await runCells(o.ids || DEFAULT_IDS.slice(), o.samples, Object.assign({}, o, { analyzer: la, log: o.quiet ? null : (t) => err(t + '\n') })); } finally { la.close(); }
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  }
  const rep = buildReport(readJsonl(o.out), { engine, machine: machine() });
  if (o.report) fs.writeFileSync(o.report, JSON.stringify(rep, null, 1) + '\n');
  if (o.md) fs.writeFileSync(o.md, renderMarkdown(rep));
  out('RESULT: EV samples: ' + rep.perCell.length + ' cells x ' + rep.bySamples.length + ' sample sizes\n');
  return 0;
}
module.exports = Object.freeze({ TOOL, DEFAULT_IDS, DEFAULT_SAMPLES, ciHalfMax, fitOf, buildReport, renderMarkdown, parseArgs, readJsonl, main });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
