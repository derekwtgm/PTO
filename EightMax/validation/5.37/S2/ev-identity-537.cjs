'use strict';
/* EightMax 5.37 package S2: --ev responses of the new build vs a reference build (the committed run: the 5.36 release build
 * 7f8469d8a33cab7f, validation/5.36/linux-bin/mwcli; the first S2 run used the S1 build bb17b5fe2b7fc0b3) for requests 5.36 already accepted
 * (policies average and current, samples <= 2,000,000). Both programs evaluate the SAME state file (trained once, by the new build;
 * the compatibility suite separately proves the new build's states equal 5.35's). Every field is compared except those that vary
 * between two runs of one program (timings, memory and work counters, the response cache): `volatile` lists them, and the tool also
 * runs the reference program twice to show that these are the only fields that differ.
 * Run: node ev-identity-537.cjs --new <mwcli> --old <mwcli> --out <file.json> [--work <dir>] */
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), os = require('node:os'), crypto = require('node:crypto');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const NEW = arg('--new'), OLD = arg('--old'), OUT = arg('--out'), WORK = arg('--work', fs.mkdtempSync(path.join(os.tmpdir(), 'evid-')));
const SPECS = path.join(__dirname, '..', '..', '..', 'source', 'tests', 'compat', 'specs');
const VOLATILE_TOP = ['execution', 'deadline', 'work', 'elapsedMs', 'cache'], VOLATILE_COV = ['capacity', 'memory', 'structure'];
function run(prog, args) { const r = cp.spawnSync(prog, args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1200000 }); return { status: r.status, out: r.stdout, err: r.stderr }; }
function strip(o) { const c = JSON.parse(JSON.stringify(o)); for (const k of VOLATILE_TOP) delete c[k]; if (c.coverage) for (const k of VOLATILE_COV) delete c.coverage[k]; return c; }
function diffPaths(a, b, p = '', out = []) {
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || (a === null) !== (b === null)) { out.push(p); return out; }
  if (a && typeof a === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffPaths(a[k], b[k], p + '/' + k, out); return out; }
  if (a !== b) out.push(p); return out;
}
const cases = [
  { spec: 'akq-river', deals: 100000, mem: 64, reqs: [
    { path: [1], hands: [0], range: true, method: 'exact' },
    { path: [1], hands: [0], range: true, method: 'sampled', samples: 50000, seed: 3, threads: 1 },
    { path: [1], hands: [0], range: true, method: 'sampled', samples: 50000, seed: 3, threads: 2 },
    { path: [], hands: [0, 1], method: 'exact', policy: 'current' },
    { path: [], hands: [0, 1], method: 'sampled', samples: 2000000, seed: 11, threads: 2, timeLimitMs: 600000 },
    { path: [], hands: [0, 1], method: 'exact', fallbackSensitivity: true } ] },
  { spec: 'fi-light', deals: 100000, mem: 1024, reqs: [
    { path: [2, 0, 0], hands: [585], method: 'sampled', samples: 20000, seed: 7, threads: 1, timeLimitMs: 600000 },
    { path: [2, 0, 0], hands: [585], method: 'sampled', samples: 20000, seed: 7, threads: 2, timeLimitMs: 600000, policy: 'current' },
    { path: [2, 0, 0], hands: [585], method: 'sampled', samples: 5000, seed: 5, threads: 2, timeLimitMs: 600000, futureActions: 'enumerate' },
    { path: [2, 0, 0], hands: [585], method: 'sampled', samples: 5000, seed: 5, threads: 2, timeLimitMs: 600000, fallback: 'callCheck', missing: 'uniform' } ] },
  { spec: 'river-hu', deals: 200000, mem: 512, reqs: [
    { path: [2], hands: [0, 1, 2, 3], range: true, method: 'exact' },
    { path: [2], hands: [0, 1, 2, 3], range: true, method: 'sampled', samples: 30000, seed: 2, threads: 2 },
    { path: [2], hands: [0, 1], method: 'exact', policy: 'current', fallback: 'foldCheck' } ] },
  { spec: 'turn-3way', deals: 200000, mem: 1024, reqs: [
    { path: [1], hands: [0, 5], method: 'sampled', samples: 20000, seed: 9, threads: 2, timeLimitMs: 600000 },
    { path: [1], hands: [0, 5], range: true, method: 'sampled', samples: 8000, seed: 4, threads: 1, timeLimitMs: 600000 } ] },
];
const results = []; let differing = 0, volatileOnly = true;
for (const c of cases) {
  const specFile = path.join(SPECS, c.spec + '.spec.json'), state = path.join(WORK, c.spec + '.state');
  const tr = run(NEW, [specFile, String(c.deals), '2', state, String(c.mem)]); if (tr.status !== 0) throw new Error('training ' + c.spec + ': ' + tr.err);
  c.reqs.forEach((req, i) => {
    const f = path.join(WORK, c.spec + '.' + i + '.req.json'); fs.writeFileSync(f, JSON.stringify(req));
    const a = run(NEW, ['--ev', specFile, state, f]), b = run(OLD, ['--ev', specFile, state, f]), b2 = run(OLD, ['--ev', specFile, state, f]);
    const r = { spec: c.spec, request: req, exitNew: a.status, exitOld: b.status };
    if (a.status === 0 && b.status === 0) {
      const ja = JSON.parse(a.out), jb = JSON.parse(b.out), jb2 = JSON.parse(b2.out);
      r.differences = diffPaths(strip(ja), strip(jb)); r.oldVsOldDifferences = diffPaths(jb, jb2).filter((p) => !VOLATILE_TOP.some((k) => p.startsWith('/' + k)) && !VOLATILE_COV.some((k) => p.startsWith('/coverage/' + k)));
      r.status = ja.status; r.method = ja.method; r.samplesRequested = ja.samplesRequested; r.evBitsNew = (ja.hands || []).map((h) => h.evBits); r.evBitsEqual = JSON.stringify(r.evBitsNew) === JSON.stringify((jb.hands || []).map((h) => h.evBits));
      if (r.oldVsOldDifferences.length) volatileOnly = false;
    } else r.differences = a.out === b.out && a.err === b.err ? [] : ['(error output) new: ' + a.err.slice(0, 200) + ' old: ' + b.err.slice(0, 200)];
    if (r.differences.length) differing++;
    results.push(r); console.log(c.spec, i, r.method || '', r.status || r.exitNew, 'differences', r.differences.length);
  });
  fs.rmSync(state, { force: true });
}
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const doc = { format: 'eightmax-ev-identity', version: 1, tool: 'validation/5.37/S2/ev-identity-537.cjs', newProgram: NEW, newSha256: sha(NEW), newBuild: run(NEW, ['--build-id']).out.trim(), oldProgram: OLD, oldSha256: sha(OLD), oldBuild: run(OLD, ['--build-id']).out.trim(),
  volatileFieldsExcluded: { top: VOLATILE_TOP, coverage: VOLATILE_COV }, requests: results.length, requestsWithDifferences: differing, volatileFieldsAreTheOnlyRunToRunDifferences: volatileOnly,
  status: differing === 0 && volatileOnly ? 'PASS' : 'FAIL', results };
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(doc.status, 'requests', results.length, 'with differences', differing);
process.exit(doc.status === 'PASS' ? 0 : 1);
