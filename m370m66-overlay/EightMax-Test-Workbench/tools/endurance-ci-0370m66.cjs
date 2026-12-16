#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package E, design sections 7 and 8.2): the CI side of the endurance runs
 * (ci-drafts/m66-endurance.yml). Three verbs:
 *
 *   node tools/endurance-ci-0370m66.cjs plan --request m66-endurance-request.json [--github-output FILE]
 *       checks the request (format m66-endurance-request v1) and writes the matrix: one entry per {os, profile} that CAN run on a
 *       GitHub-hosted runner (1h, 4h); an 8h entry is BLOCKED (hosted jobs stop at 6 h), listed in blocked, never run.
 *   node tools/endurance-ci-0370m66.cjs run --os linux|windows --profile 1h|4h --out DIR [--threads 2] [--mem-mib 1024]
 *        [--engine ABS --engine-sha256 HEX] [--engine-b ABS] [--smoke-minutes 3] [--margin-minutes 20]
 *       writes DIR/STARTED.json, runs the 3-minute smoke of the suite m66 (must end NOT JUDGED, exit 5, with every judged rule passed),
 *       then the profile run (tools/endurance-0370m65.cjs --profile P), each through the bridge's runner with its own time limit
 *       (duration + margin): a run stopped by that limit is TIMED OUT. Writes DIR/EXIT.json and the console logs. Exit 0 only when the
 *       profile run ended PASS (exit 0).
 *   node tools/endurance-ci-0370m66.cjs verdict --request FILE --in DIR --out DIR
 *        [--engine-result success|failure|skipped|cancelled (the Linux engine job)]
 *       one row per requested {os, profile}: PASS / FAIL / WARNING / BLOCKED / SKIPPED / NOT JUDGED / CANCELLED / TIMED OUT / NOT RUN, from
 *       <in>/m66-endurance-<os>-<profile>/ (EXIT.json, STARTED.json, run/judgement.json). Writes VERDICT.json and VERDICT.md.
 *       Exit 0 only when every row is PASS.
 * Classes (never a pass unless PASS): exit 0 PASS; exit 1 or 2 FAIL; exit 3 BLOCKED (no usable engine / the service did not start);
 * exit 5 (the run ran, but a rule was only recorded; the rules are listed): SKIPPED when a job was skipped, else NOT JUDGED;
 * smoke not passed: FAIL (the profile run NOT RUN); Linux item without files after a failed engine job: BLOCKED (the engine job named);
 * stopped by its own time limit: TIMED OUT; STARTED.json without EXIT.json (the job was cancelled or stopped by the job limit before the
 * tool wrote its result): CANCELLED; no files: NOT RUN; 8h on CI: BLOCKED.
 * Process starts only through analysis/mwcli-bridge.cjs runProcess. */
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
const MB = require('../analysis/mwcli-bridge.cjs'), E = require('./endurance-0370m65.cjs'), K = require('./endurance-kinds-0370m66.cjs');

const TOOL = 'tools/endurance-ci-0370m66.cjs', REQUEST_FORMAT = 'm66-endurance-request';
const OSES = Object.freeze(['linux', 'windows']), CI_PROFILES = Object.freeze(['1h', '4h']), PC_PROFILES = Object.freeze(['8h']);
const HOSTED_LIMIT_MIN = 360;   // GitHub-hosted jobs stop at 6 h
const CLASSES = Object.freeze(['PASS', 'FAIL', 'WARNING', 'BLOCKED', 'SKIPPED', 'NOT JUDGED', 'CANCELLED', 'TIMED OUT', 'NOT RUN']);
const DEF = Object.freeze({ threads: 2, memMiB: 1024, smokeMinutes: 3, marginMinutes: 20 });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const usage = (m) => Object.assign(new Error(m), { usage: true });

/** The job time limit (minutes) of a profile on CI: the smoke + the profile + margins (must stay under the hosted 6 h). */
function jobMinutes(profile, o) {
  const x = Object.assign({}, DEF, o || {}), d = E.parseDuration(K.PROFILES[profile].duration) / 60000;
  return Math.ceil(x.smokeMinutes + x.marginMinutes + d + x.marginMinutes + 15);
}

/** Checks a request; {ok, problems, matrix, blocked, round, linux}. */
function checkRequest(req) {
  const p = [];
  if (!isObj(req) || req.format !== REQUEST_FORMAT || req.version !== 1) p.push('format must be ' + REQUEST_FORMAT + ' version 1');
  const r = isObj(req) ? req : {};
  if (typeof r.round !== 'string' || !/^[a-z0-9-]{1,24}$/.test(r.round)) p.push('round must be 1..24 of a-z 0-9 -');
  if (!isObj(r.tree) || typeof r.tree.file !== 'string' || !/^m66-endurance\/[A-Za-z0-9._-]+\.tar\.gz$/.test(r.tree.file) || !/^[0-9a-f]{64}$/.test(String(r.tree.sha256))) p.push('tree {file: m66-endurance/*.tar.gz, sha256} is required');
  const runs = Array.isArray(r.runs) ? r.runs : [];
  if (!runs.length) p.push('runs must list {os, profile}');
  const matrix = [], blocked = [], seen = new Set();
  for (const x of runs) {
    if (!isObj(x) || !OSES.includes(x.os) || ![...CI_PROFILES, ...PC_PROFILES].includes(x.profile)) { p.push('run ' + JSON.stringify(x) + ': os ' + OSES.join('|') + ', profile ' + CI_PROFILES.concat(PC_PROFILES).join('|')); continue; }
    const id = x.os + '-' + x.profile; if (seen.has(id)) { p.push('run ' + id + ' twice'); continue; } seen.add(id);
    if (PC_PROFILES.includes(x.profile)) { blocked.push({ os: x.os, profile: x.profile, id, why: 'GitHub-hosted jobs stop at 6 h; the ' + x.profile + ' profile is a PC test (RUN-ENDURANCE-0370M66.cmd)' }); continue; }
    const mins = jobMinutes(x.profile, r);
    if (mins >= HOSTED_LIMIT_MIN) { p.push('run ' + id + ': ' + mins + ' minutes is not below the hosted limit ' + HOSTED_LIMIT_MIN); continue; }
    matrix.push({ os: x.os, profile: x.profile, id, runner: x.os === 'windows' ? 'windows-latest' : 'ubuntu-latest', timeoutMinutes: mins });
  }
  const threads = r.threads === undefined ? DEF.threads : r.threads, memMiB = r.memMiB === undefined ? DEF.memMiB : r.memMiB;
  if (!Number.isInteger(threads) || threads < 1 || threads > 4) p.push('threads must be 1..4 (hosted runners have 4 CPUs; the endurance runs one job at a time)');
  if (!Number.isInteger(memMiB) || memMiB < 256 || memMiB > 4096) p.push('memMiB must be 256..4096');
  const lin = isObj(r.linux) ? r.linux : null;
  if (matrix.some((m) => m.os === 'linux')) {
    if (!lin || !isObj(lin.engine) || !['build-537', 'release-536'].includes(lin.engine.select)) p.push('linux.engine.select must be build-537 or release-536');
    else if (lin.engine.select === 'build-537' && !/^[0-9a-f]{40}$/.test(String(lin.engine.commit))) p.push('linux.engine.commit must be a full commit id for build-537');
    else if (lin.engine.select === 'release-536' && !(typeof lin.engine.file === 'string' && /^m66-endurance\/bin\/[A-Za-z0-9._-]+$/.test(lin.engine.file) && /^[0-9a-f]{64}$/.test(String(lin.engine.sha256)))) p.push('linux.engine {file: m66-endurance/bin/*, sha256} for release-536');
    // engineB is required: without a second engine engine-switch is SKIPPED, the rule "no skipped job" is only recorded, and the 1 h / 4 h
    // run could never end PASS (it would spend its hours to end NOT JUDGED)
    if (!lin || !(isObj(lin.engineB) && /^m66-endurance\/bin\/[A-Za-z0-9._-]+$/.test(String(lin.engineB.file)) && /^[0-9a-f]{64}$/.test(String(lin.engineB.sha256)))) p.push('linux.engineB {file: m66-endurance/bin/*, sha256} is required for Linux runs (the second engine of engine-switch; without it engine-switch is SKIPPED and the run can never PASS)');
  }
  return { ok: p.length === 0, problems: p, matrix, blocked, round: r.round, threads, memMiB, linux: lin };
}

function parse(argv) {
  const a = argv.slice(), verb = a.shift(), o = {};
  const known = ['--request', '--github-output', '--os', '--profile', '--out', '--threads', '--mem-mib', '--engine', '--engine-sha256', '--engine-b', '--smoke-minutes', '--margin-minutes', '--in', '--engine-result'];
  while (a.length) { const k = a.shift(); if (!known.includes(k)) throw usage('unknown argument ' + k); if (!a.length) throw usage(k + ' needs a value'); o[k.slice(2)] = a.shift(); }
  return { verb, o };
}

// ------------------------------------------------------------------------------------------------------------- run
async function runOne(args, out, limitMs, log) {
  const t0 = Date.now();
  const r = await MB.runProcess({ program: process.execPath, args: [path.join(ROOT, 'tools', 'endurance-0370m65.cjs'), ...args, '--out', out], timeoutMs: limitMs, maxStdoutBytes: 16 * 1024 * 1024, maxStderrBytes: 1024 * 1024, ownProcessGroup: true });
  fs.writeFileSync(log, String(r.stdout || '') + (r.stderr ? '\n--- stderr ---\n' + r.stderr : ''));
  return { exitCode: Number.isInteger(r.exitCode) ? r.exitCode : null, timedOut: r.code === MB.CODES.timeout, code: r.code, signal: r.signal || null, wallSeconds: Math.round((Date.now() - t0) / 1000), limitMinutes: Math.round(limitMs / 60000) };
}
/** The smoke passes when it ends NOT JUDGED (exit 5) with no failing judged rule and no unexpected job. */
function smokeOk(x, j) { return x.exitCode === 5 && !x.timedOut && isObj(j) && j.verdict === 'NOT JUDGED' && Array.isArray(j.failing) && j.failing.length === 0 && j.jobs && j.jobs.unexpected.length === 0; }
async function run(o) {
  if (!OSES.includes(o.os) || !CI_PROFILES.includes(o.profile)) throw usage('--os linux|windows and --profile ' + CI_PROFILES.join('|') + ' (8h is a PC test)');
  if (!o.out) throw usage('--out DIR');
  if (o.os === 'linux' && !o['engine-b']) throw usage('--engine-b ABS is required on Linux (the second engine of engine-switch; without it the run can never PASS)');
  const out = path.resolve(o.out); fs.mkdirSync(out, { recursive: true });
  const threads = o.threads ? Number(o.threads) : DEF.threads, mem = o['mem-mib'] ? Number(o['mem-mib']) : DEF.memMiB;
  const smokeMin = o['smoke-minutes'] ? Number(o['smoke-minutes']) : DEF.smokeMinutes, margin = o['margin-minutes'] ? Number(o['margin-minutes']) : DEF.marginMinutes;
  const eng = [];
  if (o.engine) eng.push('--engine', path.resolve(o.engine)); if (o['engine-sha256']) eng.push('--engine-sha256', o['engine-sha256']); if (o['engine-b']) eng.push('--engine-b', path.resolve(o['engine-b']));
  const common = ['--threads', String(threads), '--mem-mib', String(mem), ...eng];
  fs.writeFileSync(path.join(out, 'STARTED.json'), JSON.stringify({ tool: TOOL, os: o.os, profile: o.profile, startedAt: new Date().toISOString(), threads, memMiB: mem, smokeMinutes: smokeMin, marginMinutes: margin, platform: process.platform, node: process.version }, null, 1) + '\n');
  const res = { tool: TOOL, os: o.os, profile: o.profile, smoke: null, run: null };
  const sx = await runOne(['--suite', 'm66', '--duration', smokeMin + 'm', ...common], path.join(out, 'smoke'), (smokeMin + margin) * 60000, path.join(out, 'smoke-console.log'));
  const sj = readJson(path.join(out, 'smoke', 'judgement.json'));
  res.smoke = Object.assign(sx, { ok: smokeOk(sx, sj), verdict: sj ? sj.verdict : null, failing: sj ? sj.failing : null });
  if (!res.smoke.ok) { res.run = { notRun: true, why: 'the smoke did not end NOT JUDGED (exit 5) with every judged rule passed' }; fs.writeFileSync(path.join(out, 'EXIT.json'), JSON.stringify(res, null, 1) + '\n'); return 1; }
  const dMs = E.parseDuration(K.PROFILES[o.profile].duration);
  res.run = await runOne(['--profile', o.profile, ...common], path.join(out, 'run'), dMs + margin * 60000, path.join(out, 'run-console.log'));
  if (res.run.timedOut && fs.existsSync(path.join(out, 'run', 'run.json'))) { try { E.judgeDir(path.join(out, 'run')); res.run.judgedAfterTimeout = true; } catch (e) { res.run.judgedAfterTimeout = false; } }
  fs.writeFileSync(path.join(out, 'EXIT.json'), JSON.stringify(res, null, 1) + '\n');
  return res.run.exitCode === 0 && !res.run.timedOut ? 0 : 1;
}

// ------------------------------------------------------------------------------------------------------------- verdict
/** The class of one item from its folder (pure apart from reading the folder). */
function classify(dir, ctx) {
  const c = ctx || {};
  const started = readJson(path.join(dir, 'STARTED.json')), ex = readJson(path.join(dir, 'EXIT.json')), j = readJson(path.join(dir, 'run', 'judgement.json'));
  const kinds = j && Array.isArray(j.kinds) ? j.kinds.map((k) => ({ kind: k.kind, verdict: k.verdict, jobs: k.jobs, ok: k.ok, unexpected: k.unexpected, skipped: k.skipped })) : null;
  if (!started && !ex && c.os === 'linux' && c.engineResult && c.engineResult !== 'success') return { cls: 'BLOCKED', why: 'the Linux engine job ended ' + c.engineResult + ': no Linux engine, the endurance job did not run', kinds };
  if (!started && !ex) return { cls: 'NOT RUN', why: 'no result files (the job did not start the tool)' + (c.endurance ? '; endurance job result: ' + c.endurance : ''), kinds };
  if (!ex) return { cls: 'CANCELLED', why: 'STARTED.json without EXIT.json: the job was cancelled or stopped by its job limit before the tool wrote its result', kinds };
  if (!ex.smoke || !ex.smoke.ok) return { cls: 'FAIL', why: 'smoke not passed (exit ' + (ex.smoke ? ex.smoke.exitCode : '?') + (ex.smoke && ex.smoke.timedOut ? ', timed out' : '') + ', verdict ' + (ex.smoke ? ex.smoke.verdict : '?') + '); the profile run NOT RUN', kinds };
  const r = ex.run || {};
  if (r.timedOut) return { cls: 'TIMED OUT', why: 'the profile run was stopped by its own limit of ' + r.limitMinutes + ' min' + (j ? ' (judged from its files: ' + j.verdict + ')' : ''), kinds };
  if (r.exitCode === 0 && j && j.verdict === 'PASS') return { cls: 'PASS', why: 'every rule judged and passed', kinds };
  if (r.exitCode === 1 || r.exitCode === 2) return { cls: 'FAIL', why: j && j.failing && j.failing.length ? j.failing.slice(0, 5).join('; ') : 'exit ' + r.exitCode, kinds };
  if (r.exitCode === 3) return { cls: 'BLOCKED', why: 'no usable engine or the service did not start (exit 3)', kinds };
  // exit 5: the run ran to its end but a rule was only recorded; a skipped job makes it SKIPPED, anything else NOT JUDGED (never NOT RUN)
  const skippedJobs = j && j.jobs && Number.isInteger(j.jobs.skippedCount) ? j.jobs.skippedCount : j && Array.isArray(j.notJudged) && j.notJudged.some((x) => /^no skipped job/.test(x)) ? 1 : 0;
  if (r.exitCode === 5) return { cls: skippedJobs > 0 ? 'SKIPPED' : 'NOT JUDGED', why: 'NOT JUDGED (the run ran ' + (r.wallSeconds ? Math.round(r.wallSeconds / 60) + ' min' : 'to its end') + '): ' + (j && j.notJudged ? j.notJudged.slice(0, 5).join('; ') : 'a rule was only recorded'), kinds };
  return { cls: 'FAIL', why: 'unexpected exit ' + r.exitCode + ' (' + r.code + ')', kinds };
}
function verdict(o) {
  const req = readJson(path.resolve(o.request)), c = checkRequest(req);
  if (!o.in || !o.out) throw usage('--request FILE --in DIR --out DIR');
  const rows = [];
  for (const b of c.blocked) rows.push({ id: 'endurance-' + b.id, os: b.os, profile: b.profile, cls: 'BLOCKED', why: b.why, kinds: null });
  for (const m of c.matrix) { const x = classify(path.join(path.resolve(o.in), 'm66-endurance-' + m.id), { os: m.os, engineResult: o['engine-result'] || null }); rows.push(Object.assign({ id: 'endurance-' + m.id, os: m.os, profile: m.profile }, x)); }
  const counts = Object.fromEntries(CLASSES.map((k) => [k, rows.filter((r) => r.cls === k).length]));
  const v = { format: 'm66-endurance-verdict', version: 1, tool: TOOL, round: c.round, requestProblems: c.problems, rows, counts, allPass: rows.length > 0 && rows.every((r) => r.cls === 'PASS') };
  fs.mkdirSync(path.resolve(o.out), { recursive: true });
  fs.writeFileSync(path.join(path.resolve(o.out), 'VERDICT.json'), JSON.stringify(v, null, 1) + '\n');
  const L = ['# Endurance verdict (' + TOOL + ', round ' + c.round + ')', '', '| item | class | reason |', '|---|---|---|'];
  for (const r of rows) L.push('| ' + r.id + ' | ' + r.cls + ' | ' + String(r.why).replace(/\|/g, '/') + ' |');
  L.push('', 'Counts: ' + CLASSES.map((k) => k + ' ' + counts[k]).join(', ') + '. Only PASS is a pass.');
  for (const r of rows.filter((x) => x.kinds)) { L.push('', '## ' + r.id + ' per kind', '', '| kind | verdict | jobs | ok | unexpected | skipped |', '|---|---|---|---|---|---|'); for (const k of r.kinds) L.push('| ' + [k.kind, k.verdict, k.jobs, k.ok, k.unexpected, k.skipped].join(' | ') + ' |'); }
  fs.writeFileSync(path.join(path.resolve(o.out), 'VERDICT.md'), L.join('\n') + '\n');
  process.stdout.write(L.slice(0, 4 + rows.length + 2).join('\n') + '\n');
  return v.allPass && !c.problems.length ? 0 : 1;
}

async function main(argv) {
  const { verb, o } = parse(argv);
  if (verb === 'plan') {
    if (!o.request) throw usage('--request FILE');
    const c = checkRequest(readJson(path.resolve(o.request)));
    if (!c.ok) { process.stderr.write('request refused:\n  ' + c.problems.join('\n  ') + '\n'); return 1; }
    const lin = c.matrix.filter((m) => m.os === 'linux'), win = c.matrix.filter((m) => m.os === 'windows');
    const lines = ['matrix=' + JSON.stringify({ include: c.matrix }), 'matrixLinux=' + JSON.stringify({ include: lin }), 'matrixWindows=' + JSON.stringify({ include: win }), 'windows=' + (win.length ? 'true' : 'false'),
      'items=' + c.matrix.map((m) => m.id).concat(c.blocked.map((b) => b.id)).join(' '), 'blocked=' + JSON.stringify(c.blocked), 'round=' + c.round, 'linux=' + (lin.length ? 'true' : 'false'),
      'engineSelect=' + (c.linux && c.linux.engine ? c.linux.engine.select : ''), 'engineCommit=' + (c.linux && c.linux.engine && c.linux.engine.commit ? c.linux.engine.commit : ''), 'threads=' + c.threads, 'memMiB=' + c.memMiB];
    if (o['github-output']) fs.appendFileSync(o['github-output'], lines.join('\n') + '\n');
    process.stdout.write(lines.join('\n') + '\n');
    return 0;
  }
  if (verb === 'run') return run(o);
  if (verb === 'verdict') return verdict(o);
  throw usage('verb plan | run | verdict');
}
module.exports = Object.freeze({ TOOL, REQUEST_FORMAT, OSES, CI_PROFILES, PC_PROFILES, CLASSES, HOSTED_LIMIT_MIN, DEF, jobMinutes, checkRequest, classify, smokeOk, verdict, main });
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write((e.usage ? 'usage: ' : 'error: ') + (e.stack && !e.usage ? e.stack : e.message) + '\n'); process.exitCode = 2; });
