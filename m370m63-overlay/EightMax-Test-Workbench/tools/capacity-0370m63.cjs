'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.3 - capacity and resource summary of gameplay runs (the reports of
 * tools/gameplay-acceptance-0362m3.cjs and the raw memory samples in their work folders). Used by tools/m63-0370-tests.cjs (capacity,
 * endurance, memory and display parts) and on its own:
 *
 *   node tools/capacity-0370m63.cjs [--out capacity.json] <report.json>[=<work folder>] ...
 *
 * Per run: format, tables, duration, the run's verdict and failed checks, confirmed actions per table per minute, latency percentiles
 * (decision to confirmed action, waiting for the one mouse, press to confirmation, cursor travel), outcome classes, host communication
 * failures, CPU (the whole machine: mean / p95 / max; per role: % of one core over the run, from the CPU time of all the role's
 * processes), memory (the machine's free memory at its lowest; per role: working set and private bytes at their peak at one moment, the
 * sum over the role's processes alive in one sample; the long-lived processes judged with the Milestone 6.3 judgement, limits unchanged)
 * and the Milestone 6.3 figures (how actions were confirmed, after the hand ended, late journal evidence, frame stamp, raw frames, frame
 * pool). Measurement only: it changes no verdict and reads nothing but the files it is given.
 *
 * Per role, a run can have many processes one after another: a one-table tournament run of 10 minutes opened 11 table windows (each
 * tournament that ends, and the close / reopen fault, opens a new one). The first 6.3 package added each process's last working set and
 * its CPU rate over its own lifetime, so that run printed "simulator table window 22.8 % 501 MB (11 processes)" for windows that never
 * ran together (final run 47904944269, option L). The peak at one moment and the CPU over the run are what the role used. */
const fs = require('node:fs'), path = require('node:path');
const RS = require('./resource-sampler-040.cjs');
const MB = 1048576;

const pct = (a, p) => { if (!a.length) return null; const v = a.slice().sort((x, y) => x - y); return +v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))].toFixed(1); };
const r1 = (v) => (Number.isFinite(v) ? +v.toFixed(1) : null);

/** The raw memory samples of a run: the first memory-samples-*.json of its work folder (null when there is none). */
function rawSamples(work) {
  try { if (!work || !fs.existsSync(work)) return null; const f = fs.readdirSync(work).filter((x) => /^memory-samples-.*\.json$/.test(x)).sort()[0]; return f ? JSON.parse(fs.readFileSync(path.join(work, f), 'utf8')) : null; } catch (e) { return null; }
}
function roleName(r) { return String(r).replace(/ \(.*$/, '').replace(/simulator table \d+ window/, 'simulator table window').replace(/fixture \d+/, 'fixture'); }

/** One run: report (the parsed workload JSON) and raw (the parsed raw samples, or null). */
function summarizeRun(report, raw, label) {
  const sc = (report.scenarios || [])[0] || {}, m = sc.metrics || {}, me = m.measurements || {}, wl = (sc.metrics && sc.metrics.workload) || {};
  const checks = sc.checks || [];
  const row = { run: label || sc.id || null, format: report.tableFormat || m.format || (wl && wl.format) || report.format || null, tables: m.tables || wl.tables || null, status: sc.status || null,
    failedChecks: checks.filter((c) => !c.pass && !c.warning).map((c) => c.name), warnings: checks.filter((c) => !c.pass && c.warning).map((c) => c.name) };
  const secs = me.seconds || m.seconds || (sc.durationMs ? sc.durationMs / 1000 : null); row.minutes = secs ? +(secs / 60).toFixed(1) : null;
  row.confirmedActions = m.actionsConfirmed === undefined ? null : m.actionsConfirmed; row.attemptedActions = m.actionsAttempted === undefined ? null : m.actionsAttempted; row.completedHands = m.completedHands === undefined ? null : m.completedHands;
  row.actionsPerTablePerMinute = m.actionsConfirmed && secs && row.tables ? +(m.actionsConfirmed / row.tables / (secs / 60)).toFixed(2) : null;
  const L = (k) => (me[k] ? { p50: r1(me[k].p50), p95: r1(me[k].p95), max: r1(me[k].max) } : null);
  row.latencyMs = { action: L('actionLatencyMs'), scheduling: L('schedulingDelayMs'), confirmation: L('confirmationMs'), cursorTravel: L('cursorTravelMs') };
  row.outcomes = m.outcomes || null; row.hostCommunicationFailures = m.hostCommunicationFailures === undefined ? null : m.hostCommunicationFailures;
  row.unexpectedPauses = m.unexpectedPauses === undefined ? null : m.unexpectedPauses; row.reconstructionFailures = m.reconstructionFailures === undefined ? null : m.reconstructionFailures;
  row.violations = Array.isArray(m.violations) ? m.violations.length : null;
  if (m.m63) {
    const x = m.m63, t = x.transport || {};
    row.m63 = { confirmedBy: x.confirmedBy || {}, confirmedAfterHandEnd: x.confirmedAfterHandEnd || 0, lateEvidence: x.lateEvidence || {}, journalRefused: x.journalRefused || 0, journalDuplicates: x.journalDuplicates || 0, journalMismatches: x.journalMismatches || 0,
      unaccountedInputs: x.unaccountedInputs || 0, stateJournalDisagreements: x.stateJournalDisagreements || 0, frameStamp: x.frameStamp || null, rawFrames: t.raw ? t.rawFrames : 0, transport: t.raw ? 'raw' : 'png', fallbacks: (t.fallbacks || []).length };
  }
  const pool = checks.find((c) => /returned to the frame pool/.test(c.name)); if (pool) row.framePool = { pass: pool.pass, outstanding: pool.detail && pool.detail.outstanding, acquired: pool.detail && pool.detail.acquired, released: pool.detail && pool.detail.released };
  if (raw) {
    const S = raw.samples || [], roles = new Map(raw.roles || []);
    const cpu = S.map((s) => s.cpuPct).filter(Number.isFinite), free = S.map((s) => s.freeMB).filter(Number.isFinite);
    row.cpuMachinePercent = cpu.length ? { mean: +(cpu.reduce((a, b) => a + b, 0) / cpu.length).toFixed(1), p95: pct(cpu, 0.95), max: Math.max(...cpu), cores: (S[0] && S[0].cores) || null } : null;
    row.memoryMachineMB = free.length ? { total: (S[0] && S[0].totalMB) || null, freeMin: Math.min(...free), freeFirst: free[0], freeLast: free[free.length - 1] } : null;
    // per role: % of one core over the run (the CPU seconds of every process of the role between its first and last sample, over the
    // sampled span of the run); working set / private bytes at their peak at one moment (the largest sum over the role's processes in one
    // sample); the processes of the run and the most alive at once. A process is its name and id: a reused id with another name is another.
    const per = new Map(), byRole = {}, span = S.length > 1 ? (S[S.length - 1].rel - S[0].rel) / 1000 : 0;
    const roleOf = (p) => roleName(roles.get(p.id) || p.name), entry = (role) => byRole[role] || (byRole[role] = { processes: 0, atOnce: 0, cpuSeconds: 0, cpuPercentOfOneCore: null, workingSetMB: 0, privateMB: 0 });
    for (const s of S) {
      const sum = new Map();
      for (const p of s.procs || []) {
        const k = p.name + ':' + p.id; const e = per.get(k) || { name: p.name, id: p.id, role: roleOf(p), first: null, last: null }; if (!e.first) e.first = { t: s.rel, cpuS: p.cpuS }; e.last = { t: s.rel, cpuS: p.cpuS }; per.set(k, e);
        const x = sum.get(e.role) || { n: 0, ws: 0, priv: 0 }; x.n++; if (Number.isFinite(p.ws)) x.ws += p.ws; if (Number.isFinite(p.priv)) x.priv += p.priv; sum.set(e.role, x);
      }
      for (const [role, x] of sum) { const r = entry(role); r.atOnce = Math.max(r.atOnce, x.n); r.workingSetMB = Math.max(r.workingSetMB, x.ws / MB); r.privateMB = Math.max(r.privateMB, x.priv / MB); }
    }
    for (const e of per.values()) { const r = entry(e.role), d = e.last.cpuS - e.first.cpuS; r.processes++; if (Number.isFinite(d) && d >= 0) r.cpuSeconds += d; }
    for (const r of Object.values(byRole)) { r.cpuPercentOfOneCore = span > 30 ? +(100 * r.cpuSeconds / span).toFixed(1) : null; r.cpuSeconds = +r.cpuSeconds.toFixed(1); r.workingSetMB = Math.round(r.workingSetMB); r.privateMB = Math.round(r.privateMB); }
    row.byRole = byRole;
    const nodeT = (raw.node || []).map((x) => x.t), runMs = Math.max(nodeT.length ? Math.max(...nodeT) : 0, S.length ? Math.max(...S.map((s) => s.rel)) : 0);
    try {
      const g = RS.growthReport(raw, runMs, roles), h = g.processes.find((p) => p.id === raw.harnessPid && p.process === 'node');
      row.memoryJudgement = { judged: g.judgedProcesses, ok: g.ok, failing: g.failing || [], harness: h ? { judged: !!h.judged, growthMB: r1(h.growthMB), slopeMBPerMin: h.slopeMBPerMin === undefined ? null : +Number(h.slopeMBPerMin).toFixed(3), privateGrowthMB: h.privateBytes ? r1(h.privateBytes.growthMB) : null, privateSlopeMBPerMin: h.privateBytes && Number.isFinite(h.privateBytes.slopeMBPerMin) ? +h.privateBytes.slopeMBPerMin.toFixed(3) : null, trim: !!(h.workingSetTrims && h.workingSetTrims.detected) } : null };
    } catch (e) { row.memoryJudgement = { error: String(e.message || e).slice(0, 200) }; }
  }
  return row;
}

function summarize(reportFile, workDir) {
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));
  return summarizeRun(report, rawSamples(workDir), path.basename(reportFile).replace(/\.json$/, ''));
}

/** Text lines for a summary file: one block per run. */
function lines(rows) {
  const out = [], f = (v, d = '-') => (v === null || v === undefined ? d : String(v)), L = (x) => (x ? f(x.p50) + ' / ' + f(x.p95) : '-');
  for (const r of rows) {
    if (r.error) { out.push('  ' + r.run + ': no summary (' + r.error + ')'); continue; }
    const mj = r.memoryJudgement || {}, h = mj.harness || {}, x = r.m63 || null, oc = r.outcomes || {};
    out.push('  ' + r.run + ': ' + String(r.status || '?').toUpperCase() + ', ' + f(r.tables) + ' table(s), ' + f(r.minutes) + ' min' + (r.failedChecks.length ? '; failed: ' + r.failedChecks.map((c) => c.slice(0, 90)).join(' | ') : ''));
    out.push('    actions: ' + f(r.confirmedActions) + ' confirmed of ' + f(r.attemptedActions) + ' (' + f(r.actionsPerTablePerMinute) + ' per table per minute); hands ' + f(r.completedHands) + '; outcomes ' + Object.entries(oc).map(([k, v]) => k + ' ' + v).join(', '));
    out.push('    latency ms p50 / p95: decision to confirmed ' + L(r.latencyMs.action) + ', waiting for the mouse ' + L(r.latencyMs.scheduling) + ', press to confirmation ' + L(r.latencyMs.confirmation) + '; host communication failures ' + f(r.hostCommunicationFailures));
    if (r.cpuMachinePercent) out.push('    CPU (machine) mean / p95 / max ' + r.cpuMachinePercent.mean + ' / ' + r.cpuMachinePercent.p95 + ' / ' + r.cpuMachinePercent.max + ' %; free memory lowest ' + f(r.memoryMachineMB && r.memoryMachineMB.freeMin) + ' MB of ' + f(r.memoryMachineMB && r.memoryMachineMB.total) + ' MB');
    if (r.byRole) out.push('    by role (CPU % of one core over the run, peak working set MB at one moment): ' + Object.entries(r.byRole).map(([k, v]) => k + ' ' + f(v.cpuPercentOfOneCore) + ' % ' + v.workingSetMB + ' MB' + (v.processes > 1 ? ' (' + v.processes + ' processes over the run, at most ' + v.atOnce + ' at once)' : '')).join('; '));
    if (mj.judged !== undefined) out.push('    memory (6.3 judgement, limits unchanged): ' + (mj.ok ? 'every judged process within the limits' : 'OVER THE LIMIT: ' + (mj.failing || []).join('; ').slice(0, 300)) + ' (' + mj.judged + ' judged); harness working set ' + f(h.growthMB) + ' MB, ' + f(h.slopeMBPerMin) + ' MB/min; private bytes ' + f(h.privateGrowthMB) + ' MB, ' + f(h.privateSlopeMBPerMin) + ' MB/min' + (h.trim ? '; Windows trimmed its working set' : ''));
    if (x) out.push('    confirmation: ' + Object.entries(x.confirmedBy).map(([k, v]) => k + ' ' + v).join(', ') + '; after the hand ended ' + x.confirmedAfterHandEnd + '; late journal evidence ' + (Object.entries(x.lateEvidence).map(([k, v]) => k + ' ' + v).join(', ') || 'none') + '; unaccounted inputs ' + x.unaccountedInputs + '; frames ' + x.transport + (x.frameStamp ? ', torn ' + x.frameStamp.tornFrames : '') + (r.framePool ? '; frame pool after the run: ' + (r.framePool.pass ? 'every frame returned' : 'NOT RETURNED ' + r.framePool.outstanding) : ''));
  }
  return out;
}

module.exports = { summarize, summarizeRun, rawSamples, lines };

if (require.main === module) {
  const a = process.argv.slice(2); let out = null; const items = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '--out') out = a[++i]; else items.push(a[i]); }
  if (!items.length) { console.error('Usage: node tools/capacity-0370m63.cjs [--out capacity.json] <report.json>[=<work folder>] ...'); process.exit(2); }
  const rows = items.map((it) => { const [rep, work] = it.split('='); try { return summarize(rep, work || null); } catch (e) { return { run: path.basename(rep), error: String(e.message || e).slice(0, 200) }; } });
  if (out) fs.writeFileSync(out, JSON.stringify({ format: 'eightmax-0370m63-capacity', version: 1, runs: rows }, null, 1) + '\n');
  process.stdout.write(lines(rows).join('\n') + '\n');
}
