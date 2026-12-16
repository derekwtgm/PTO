'use strict';
// EightMax 5.37 package T: one table from the result files of threads-537.cjs, checkpoint-537.cjs, gpu-537.cjs,
// pc-537.ps1 (threads-pc.json, gpu-pc.json), the compatibility suite (source/tests/compat/run-compat.cjs), the S2 --ev
// identity tool and the S3 heads-up identity tool, wherever they were made (development machine, the CI result
// branches eightmax-537-results/<run id>-<part>, a PC results zip). It reads the files only; it runs nothing and
// invents nothing: an expected item whose file is missing is listed as NOT RUN.
// usage: node summarize-537.cjs [--expect linux-threads,windows-compat,...] FILE_OR_DIR... [--md OUT.md] [--json OUT.json]
//   Items are named <os>-<kind>. <os> is the first path segment named linux or windows (the CI job folders), else the
//   platform the file records (linux, windows), else "local". <kind> comes from the file's format and tool:
//   threads, checkpoint, gpu, pc-script-threads, pc-script-gpu (pc-537.ps1), compat, ev-identity, hu-identity.
//   --expect lists the items that must be present: each missing one is a NOT RUN row (so a crashed or timed-out step
//   cannot vanish from the table).
// Classes: PASS, FAIL, BLOCKED, TIMED OUT, NOT RUN; only PASS is a pass. Speed-ups and rates are listed as measured.
// compat: PASS only if summary.allPass is true; ev-identity: PASS only if status is "PASS"; hu-identity: PASS only if
// summary.allIdentical is true; a file of one of these formats without those fields is a FAIL.
// Exit status: 1 any FAIL; 0 every row PASS; 3 otherwise (BLOCKED, TIMED OUT, NOT RUN rows; never a pass).
const fs = require('node:fs'), path = require('node:path');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const MD = opt('md'), JS = opt('json'), EXPECT = (opt('expect') || '').split(',').filter(Boolean);
const files = [];
for (const a of argv) { const st = fs.statSync(a); if (st.isDirectory()) { for (const f of fs.readdirSync(a, { recursive: true })) if (/\.json$/.test(f)) files.push(path.join(a, f)); } else files.push(a); }
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const rows = [], items = new Set();
const fmt = (x, d = 2) => (x == null ? '-' : Number(x).toFixed(d));
const FORMATS = /^(eightmax-537-(threads|checkpoints|gpu|hu-identity)|eightmax-compat-results|eightmax-ev-identity)$/;
function osOf(f, j) {
  const seg = path.resolve(f).split(path.sep).find((s) => s === 'linux' || s === 'windows');
  if (seg) return seg;
  const p = (j.machine && j.machine.platform) || j.platform || '';
  return /^win|windows/.test(p) ? 'windows' : /^linux/.test(p) ? 'linux' : 'local';
}
function kindOf(j) {
  const pc = /pc-537\.ps1$/.test(j.tool || '');
  switch (j.format) {
    case 'eightmax-537-threads': return pc ? 'pc-script-threads' : 'threads';
    case 'eightmax-537-gpu': return pc ? 'pc-script-gpu' : 'gpu';
    case 'eightmax-537-checkpoints': return 'checkpoint';
    case 'eightmax-compat-results': return 'compat';
    case 'eightmax-ev-identity': return 'ev-identity';
    default: return 'hu-identity';
  }
}
for (const f of files.sort()) {
  const j = read(f); if (!j || !FORMATS.test(j.format)) continue;
  const rel = path.relative(process.cwd(), f).split(path.sep).join('/'), item = osOf(f, j) + '-' + kindOf(j);
  items.add(item);
  const build = (j.program && j.program.build) || j.build || j.newBuild || (j.builds && JSON.stringify(j.builds)) || '?';
  const where = `${item} (${build}${j.machine ? ', ' + j.machine.platform + ', ' + j.machine.logicalProcessors + ' logical' : j.logicalProcessors ? ', ' + j.logicalProcessors + ' logical' : ''})`;
  const add = (it, cls, detail) => rows.push({ item, file: rel, check: it, class: cls, detail, where });
  if (j.format === 'eightmax-537-threads') {
    for (const [k, w] of Object.entries(j.workloads || {})) {
      const control = w.threadingTested === false;
      const per = Object.entries(w.perThreads || {}).map(([t, p]) => {
        const eff = Array.isArray(p.engineThreads) && p.engineThreads.length ? p.engineThreads.join('/') : '?';
        const mark = [!control && eff !== '?' && eff !== String(t) && 'clamped', p.oversubscribed && 'oversubscribed'].filter(Boolean).map((x) => ' ' + x).join(',');
        return `${t} (engine ${eff}${mark}): ${fmt(p.medianWallSeconds)} s, x${fmt(p.speedupVs1)}, ${p.medianRate == null ? '-' : Math.round(p.medianRate)} ${p.rateUnit || ''}, ${p.maxPeakRssMiB == null ? '-' : p.maxPeakRssMiB} MiB`;
      }).join('; ');
      const head = control ? `single-thread control, no threading tested (engine threads ${(w.effectiveThreadCounts || []).join('/')}${w.note ? '; ' + w.note : ''}); same result for every thread argument: ${w.identicalAcrossThreadCounts}`
        : `same result at every thread count: ${w.identicalAcrossThreadCounts}${w.effectiveThreadCounts ? ' (engine threads ' + w.effectiveThreadCounts.join('/') + ')' : ''}`;
      add('threads ' + k + (control ? ' (control)' : ''), w.verdict, `${head}; ${per}`);
    }
    if (j.setupError) add('threads setup', 'FAIL', j.setupError);
  } else if (j.format === 'eightmax-537-checkpoints') {
    const s = j.summary || {};
    add('checkpoints', j.verdict, `MCCFR ${s.mccfrIdentical}/${s.mccfrCases}, heads-up ${s.huIdentical}/${s.huCases}, killed ${s.huKilledIdentical}/${s.huKilledCases} identical`);
  } else if (j.format === 'eightmax-537-gpu') {
    const probes = Object.entries(j.probes || {}).map(([k, p]) => `${k}: ${p.result}`).join('; ');
    for (const [k, c] of Object.entries(j.checks || {})) add('gpu ' + k, c.class, (c.reason || (c.agreement ? JSON.stringify(c.agreement) : '')) + (probes ? ` [device probes, not tests: ${probes}]` : ''));
    if (!j.probes) add('gpu file', 'FAIL', 'a gpu file of version ' + j.version + ' without probes (an older tool): device probes may be counted as checks');
  } else if (j.format === 'eightmax-compat-results') {
    const s = j.summary;
    add('compat suite' + (j.wine ? ' (Wine: functional only, not a Windows result)' : ''), s && s.allPass === true ? 'PASS' : 'FAIL',
      s ? `${s.checks} checks, counts ${JSON.stringify(s.counts)}, failed ${s.failed}, not run ${s.notRun}` : 'no summary in the file');
  } else if (j.format === 'eightmax-ev-identity') {
    add('--ev identity vs ' + (j.oldBuild || '?'), j.status === 'PASS' ? 'PASS' : 'FAIL', `status ${j.status}, ${Array.isArray(j.requests) ? j.requests.length : j.requests} requests, ${Array.isArray(j.requestsWithDifferences) ? j.requestsWithDifferences.length : j.requestsWithDifferences} with differences`);
  } else {
    const s = j.summary;
    add('heads-up identity vs 5.36', s && s.allIdentical === true ? 'PASS' : 'FAIL', s ? `${s.cases} cases, ${s.comparisons} comparisons, all identical ${s.allIdentical}` : 'no summary in the file');
  }
}
for (const p of EXPECT) if (!items.has(p)) rows.push({ item: p, file: '-', check: p, class: 'NOT RUN', detail: 'no result file of this item was found', where: p });
const counts = rows.reduce((a, r) => ((a[r.class] = (a[r.class] || 0) + 1), a), {});
const md = ['| where | check | class | detail |', '|---|---|---|---|', ...rows.map((r) => `| ${r.where} | ${r.check} | ${r.class} | ${String(r.detail).replace(/\|/g, '/')} |`), '',
  'Counts: ' + Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ') + '. Only PASS is a pass. Thread counts: "engine N" = the threads the engine reports it ran; oversubscribed = more engine threads than logical processors; clamped = the engine ran fewer threads than asked (heads-up and EV clamp to the logical processors). A control row tests no threading.'].join('\n');
process.stdout.write(md + '\n');
if (MD) fs.writeFileSync(MD, md + '\n');
if (JS) fs.writeFileSync(JS, JSON.stringify({ format: 'eightmax-537-t-summary', version: 2, expected: EXPECT, rows, counts }, null, 1) + '\n');
process.exit(rows.some((r) => r.class === 'FAIL') ? 1 : rows.length && rows.every((r) => r.class === 'PASS') ? 0 : 3);
