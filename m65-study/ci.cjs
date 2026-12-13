#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5 package M2: the CI glue of the study runs (GitHub Actions, workflow
 * .github/workflows/m65-study.yml). Never part of the Workbench package; the Workbench tools themselves are in tree.tar.gz.
 *
 *   node m65-study/ci.cjs plan                      -> GITHUB_OUTPUT matrix={"include":[{set,shard,n,name}...]}, max=..
 *   node m65-study/ci.cjs run --set S --shard i/n --work DIR --results DIR
 *        verifies the SHA-256 of the tree archive and of every engine program BEFORE anything runs, extracts the tree, runs the
 *        set's tool (node, cwd = the tree) with its arguments, a cell subset (split 'ids') or --shard i/n (split 'shard'), and the
 *        output file; stdout/stderr go to DIR/S/S-i.log, the run facts to DIR/S/S-i.meta.json. Exit = the tool's exit code.
 *   node m65-study/ci.cjs merge --in DIR --out DIR --work DIR
 *        concatenates the shard outputs of every set (JSONL: one line per key, the last one wins), copies the logs and meta,
 *        runs each set's report command (report-only) and writes SUMMARY.json (planned vs found shards, exit codes, line counts).
 * Request: m65-study-request.json at the repository root (format m65-study-request, version 1).
 * Placeholders in args: {OUT} the shard output, {MWCLI} {MWCLI535} absolute engine paths, {CFG:name} m65-study/cfgs/name;
 * in report args: {IN} the merged JSONL, {REPORT} {MD} the report files, {SETDIR} the merged set folder. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), cp = require('node:child_process');
const REPO = path.join(__dirname, '..');
const REQUEST = path.join(REPO, 'm65-study-request.json');
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const ARG = /^[A-Za-z0-9_.,=:/{}+-]*$/;

function readRequest() {
  const r = JSON.parse(fs.readFileSync(REQUEST, 'utf8'));
  if (r.format !== 'm65-study-request' || r.version !== 1) throw new Error('not a m65-study-request version 1');
  if (!ID.test(String(r.round || ''))) throw new Error('round: a short id');
  if (!Array.isArray(r.sets) || !r.sets.length) throw new Error('sets: a non-empty list');
  for (const s of r.sets) {
    if (!ID.test(s.id)) throw new Error('set id ' + s.id);
    if (!/^tools\/[a-z0-9.-]+\.cjs$/.test(s.tool)) throw new Error(s.id + ': tool must be tools/*.cjs');
    if (!['ids', 'shard', 'none'].includes(s.split)) throw new Error(s.id + ': split ids|shard|none');
    if (!(Number.isInteger(s.shards) && s.shards >= 1 && s.shards <= 64)) throw new Error(s.id + ': shards 1..64');
    if (s.split === 'none' && s.shards !== 1) throw new Error(s.id + ': split none needs shards 1');
    if (s.split === 'ids' && !(Array.isArray(s.ids) && s.ids.length >= s.shards)) throw new Error(s.id + ': split ids needs at least one id per shard');
    for (const a of [].concat(s.args || [], (s.report && s.report.args) || [], s.ids || [])) if (typeof a !== 'string' || !ARG.test(a)) throw new Error(s.id + ': argument ' + JSON.stringify(a));
    if (!['jsonl', 'json'].includes(s.output)) throw new Error(s.id + ': output jsonl|json');
    if (s.resume !== undefined && !/^m65-study\/resume\/[a-z0-9.-]+\.jsonl$/.test(s.resume)) throw new Error(s.id + ': resume must be m65-study/resume/*.jsonl');
  }
  return r;
}
const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function verify(r) {
  const checks = [];
  const one = (label, rel, want) => {
    const abs = path.join(REPO, rel), got = sha256File(abs);
    checks.push({ label, file: rel, sha256: got, expected: want, ok: got === want });
    if (got !== want) throw new Error('SHA-256 mismatch: ' + rel + ' ' + got + ' (expected ' + want + ')');
  };
  one('tree', r.tree.file, r.tree.sha256);
  for (const [k, e] of Object.entries(r.engines)) { one(k, e.file, e.sha256); fs.chmodSync(path.join(REPO, e.file), 0o755); }
  return checks;
}
function matrix(r) {
  const inc = [];
  for (const s of r.sets) for (let i = 1; i <= s.shards; i++) inc.push({ set: s.id, shard: i, n: s.shards, name: s.id + '-' + i });
  return { include: inc };
}
function extract(r, work) {
  const tree = path.join(work, 'tree');
  if (!fs.existsSync(path.join(tree, 'tools'))) {
    fs.mkdirSync(tree, { recursive: true });
    const x = cp.spawnSync('tar', ['-xzf', path.join(REPO, r.tree.file), '-C', tree], { stdio: 'inherit' });
    if (x.status !== 0) throw new Error('tar failed');
  }
  return tree;
}
function subst(a, vars) { return a.replace(/\{(OUT|MWCLI|MWCLI535|IN|REPORT|MD|SETDIR|CFG:[a-z0-9.-]+)\}/g, (m, k) => { if (k.startsWith('CFG:')) return path.join(REPO, 'm65-study', 'cfgs', k.slice(4)); if (!(k in vars)) throw new Error('placeholder ' + m + ' has no value here'); return vars[k]; }); }
function envOf(r) {
  const env = Object.assign({}, process.env);
  if (r.engines.mwcli) { env.EIGHTMAX_M65_MWCLI = path.join(REPO, r.engines.mwcli.file); env.EIGHTMAX_M65_MWCLI_SHA256 = r.engines.mwcli.sha256; }
  if (r.engines.mwcli535) { env.EIGHTMAX_M64_MWCLI = path.join(REPO, r.engines.mwcli535.file); env.EIGHTMAX_M64_MWCLI_SHA256 = r.engines.mwcli535.sha256; }
  return env;
}
function machine() {
  const c = os.cpus();
  let memAvailable = null; try { const m = /MemAvailable:\s+(\d+) kB/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); if (m) memAvailable = Math.round(+m[1] / 1024); } catch (e) { /* not linux */ }
  return { cpuModel: c[0] ? c[0].model.trim() : null, cpus: c.length, totalMemMiB: Math.round(os.totalmem() / 1048576), memAvailableMiB: memAvailable, loadavg: os.loadavg().map((x) => Math.round(x * 100) / 100),
    platform: process.platform + '-' + process.arch, release: os.release(), node: process.version, imageOS: process.env.ImageOS || null, imageVersion: process.env.ImageVersion || null, runnerName: process.env.RUNNER_NAME || null };
}
function runTool(tree, tool, args, env, logFile, timeoutMs) {
  return new Promise((resolve) => {
    const log = fs.openSync(logFile, 'a');
    const ch = cp.spawn(process.execPath, [tool].concat(args), { cwd: tree, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; fs.writeSync(log, '\n[ci] time limit of ' + timeoutMs + ' ms reached: SIGTERM\n'); ch.kill('SIGTERM'); setTimeout(() => ch.kill('SIGKILL'), 30000).unref(); }, timeoutMs);
    const tee = (s, std) => s.on('data', (d) => { fs.writeSync(log, d); std.write(d); });
    tee(ch.stdout, process.stdout); tee(ch.stderr, process.stderr);
    ch.on('close', (code, signal) => { clearTimeout(t); fs.closeSync(log); resolve({ code, signal, timedOut }); });
  });
}
function parse(argv) { const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) o[a.slice(2)] = argv[++i]; } return o; }

async function run(o) {
  const r = readRequest(), s = r.sets.find((x) => x.id === o.set); if (!s) throw new Error('no set ' + o.set);
  const m = /^(\d+)\/(\d+)$/.exec(o.shard || ''); if (!m || +m[2] !== s.shards || +m[1] < 1 || +m[1] > s.shards) throw new Error('--shard i/' + s.shards);
  const i = +m[1], n = +m[2];
  const started = new Date().toISOString(), m0 = machine();
  const checks = verify(r);
  const work = path.resolve(o.work), results = path.resolve(o.results), dir = path.join(results, s.id);
  fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(work, { recursive: true });
  const tree = extract(r, work);
  const out = path.join(dir, s.id + '-' + i + '.' + s.output), logFile = path.join(dir, s.id + '-' + i + '.log');
  if (s.resume && fs.existsSync(path.join(REPO, s.resume))) fs.copyFileSync(path.join(REPO, s.resume), out);
  const vars = { OUT: out, MWCLI: r.engines.mwcli ? path.join(REPO, r.engines.mwcli.file) : '', MWCLI535: r.engines.mwcli535 ? path.join(REPO, r.engines.mwcli535.file) : '' };
  const args = (s.args || []).map((a) => subst(a, vars));
  let ids = null;
  if (s.split === 'ids') { ids = s.ids.filter((_, j) => j % n === i - 1); args.push('--ids', ids.join(',')); }
  else if (s.split === 'shard') args.push('--shard', i + '/' + n);
  const timeoutMs = Math.round((s.timeoutMinutes || 330) * 60000);
  fs.writeFileSync(logFile, '[ci] ' + s.tool + ' ' + args.join(' ') + '\n');
  const t0 = Date.now(), res = await runTool(tree, s.tool, args, envOf(r), logFile, timeoutMs);
  const meta = { format: 'm65-study-shard', round: r.round, set: s.id, shard: i, n, tool: s.tool, args, ids, startedAt: started, endedAt: new Date().toISOString(), wallSeconds: Math.round((Date.now() - t0) / 100) / 10,
    exitCode: res.code, signal: res.signal, timedOut: res.timedOut, timeLimitMs: timeoutMs, sha256Checks: checks, machineStart: m0, machineEnd: machine(),
    github: { runId: process.env.GITHUB_RUN_ID || null, runAttempt: process.env.GITHUB_RUN_ATTEMPT || null, sha: process.env.GITHUB_SHA || null, ref: process.env.GITHUB_REF || null } };
  fs.writeFileSync(path.join(dir, s.id + '-' + i + '.meta.json'), JSON.stringify(meta, null, 1) + '\n');
  return res.code === 0 ? 0 : 1;
}

function keyOf(line, key) { if (!Array.isArray(key) || !key.length) return JSON.stringify(line); return key.map((k) => JSON.stringify(line[k])).join('|'); }
async function merge(o) {
  const r = readRequest(), inDir = path.resolve(o.in), outDir = path.resolve(o.out), work = path.resolve(o.work);
  fs.mkdirSync(outDir, { recursive: true });
  const files = []; (function walk(d) { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } })(inDir);
  const summary = { format: 'm65-study-summary', round: r.round, runId: process.env.GITHUB_RUN_ID || null, runAttempt: process.env.GITHUB_RUN_ATTEMPT || null, sha: process.env.GITHUB_SHA || null, sets: [] };
  let tree = null;
  for (const s of r.sets) {
    const setDir = path.join(outDir, s.id), shardDir = path.join(setDir, 'shards'); fs.mkdirSync(shardDir, { recursive: true });
    const mine = files.filter((f) => new RegExp('^' + s.id + '-\\d+\\.(jsonl|json|log|meta\\.json)$').test(path.basename(f)));
    const metas = [], outs = [];
    for (const f of mine) {
      const b = path.basename(f);
      if (b.endsWith('.meta.json')) { metas.push(JSON.parse(fs.readFileSync(f, 'utf8'))); fs.copyFileSync(f, path.join(shardDir, b)); }
      else if (b.endsWith('.log')) fs.copyFileSync(f, path.join(shardDir, b));
      else outs.push(f);
    }
    const found = metas.map((m) => m.shard).sort((a, b) => a - b), missing = [];
    for (let i = 1; i <= s.shards; i++) if (!found.includes(i)) missing.push(i);
    const st = { id: s.id, tool: s.tool, shards: s.shards, shardsFound: found.length, shardsMissing: missing, exitCodes: metas.map((m) => ({ shard: m.shard, exitCode: m.exitCode, timedOut: m.timedOut, wallSeconds: m.wallSeconds })).sort((a, b) => a.shard - b.shard), lines: null, report: null };
    if (s.output === 'jsonl') {
      const by = new Map();
      for (const f of outs.sort()) for (const l of fs.readFileSync(f, 'utf8').split('\n')) { if (!l.trim()) continue; let j; try { j = JSON.parse(l); } catch (e) { continue; } by.set(keyOf(j, s.key), l); }
      const merged = path.join(setDir, s.id + '.jsonl'); fs.writeFileSync(merged, [...by.values()].join('\n') + (by.size ? '\n' : ''));
      st.lines = by.size;
      if (s.report && Array.isArray(s.report.args)) {
        tree = tree || extract(r, work);
        const vars = { IN: merged, REPORT: path.join(setDir, s.id + '-report.json'), MD: path.join(setDir, s.id + '.md'), SETDIR: setDir, MWCLI: '', MWCLI535: '', OUT: merged };
        const res = await runTool(tree, s.tool, s.report.args.map((a) => subst(a, vars)), envOf(r), path.join(setDir, s.id + '-report.log'), 30 * 60000);
        st.report = { exitCode: res.code, timedOut: res.timedOut };
      }
    } else for (const f of outs) fs.copyFileSync(f, path.join(setDir, path.basename(f)));
    summary.sets.push(st);
  }
  fs.copyFileSync(REQUEST, path.join(outDir, 'm65-study-request.json'));
  fs.writeFileSync(path.join(outDir, 'SUMMARY.json'), JSON.stringify(summary, null, 1) + '\n');
  console.log(JSON.stringify(summary, null, 1));
  return 0;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2), o = parse(rest);
  if (cmd === 'plan') {
    const r = readRequest(), mx = matrix(r);
    const line = 'matrix=' + JSON.stringify(mx) + '\nmaxParallel=' + (r.maxParallel || 20) + '\nround=' + r.round + '\n';
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, line);
    console.log(JSON.stringify({ round: r.round, jobs: mx.include.length, sets: r.sets.map((s) => s.id + ' x' + s.shards) }, null, 1));
    return 0;
  }
  if (cmd === 'run') return run(o);
  if (cmd === 'merge') return merge(o);
  throw new Error('usage: plan | run --set S --shard i/n --work DIR --results DIR | merge --in DIR --out DIR --work DIR');
}
main().then((c) => process.exit(c), (e) => { console.error('[ci] ' + (e && e.stack || e)); process.exit(2); });
