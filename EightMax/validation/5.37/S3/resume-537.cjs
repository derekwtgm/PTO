'use strict';
// EightMax 5.37 package S3, review finding MAJOR-1 (resume in the default schedule): evidence for the fix.
// (a) the reviewer's case, checkpoint=/resume= with the host schedule (checkEvery 0) or det=0: now refused (exit 2);
// (b) with checkEvery=5: an uninterrupted solve and a solve checkpointed at iteration 20 and resumed, at targets that
//     stop the solve after the resume point, on two trees, core gen, 2 threads: same stop iteration, checks, solution;
// (c) a checkpoint written at 1 thread and resumed at 2 threads (det=1): the uninterrupted bits;
// (d) a checkpoint resumed with another checkEvery: refused (exit 3) by the run field.
// usage: node resume-537.cjs --mwcli MWCLI --out OUT.json --work DIR
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const { CFGS } = require('./hu-cfgs-537.cjs');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const M = path.resolve(arg('mwcli')), OUT = path.resolve(arg('out')), WORK = path.resolve(arg('work'));
fs.mkdirSync(WORK, { recursive: true });
const run = (args) => cp.spawnSync(M, args, { cwd: WORK, encoding: 'utf8', maxBuffer: 1 << 26 });
const solve = (args) => { const r = run(['--hu-solve', ...args]); if (r.status !== 0) throw new Error(args.join(' ') + ': ' + r.stderr); return JSON.parse(r.stdout); };
const checks = (s) => s.checks.map((c) => [c.it, c.ex]);
for (const t of ['turn-16', 'turn-f32', 'flop-allin']) fs.writeFileSync(path.join(WORK, t + '.json'), JSON.stringify(CFGS[t]));
const res = { format: 'eightmax-537-hu-resume', tool: 'validation/5.37/S3/resume-537.cjs', build: run(['--build-id']).stdout.trim().replace(/^EightMaxBuild=/, ''), refused: [], target: [], threads: [], otherRun: null };
// (a)
for (const a of [['checkpoint=c.ck'], ['resume=c.ck'], ['checkpoint=c.ck', 'checkEvery=0'], ['checkpoint=c.ck', 'checkEvery=5', 'det=0']]) {
  const r = run(['--hu-solve', 'turn-16.json', 'o.husol', 'target=2.5', 'threads=2', 'core=gen', ...a]);
  res.refused.push({ args: a, exit: r.status, stdoutEmpty: r.stdout === '', stderr: r.stderr.trim().split('\n')[0] });
}
// (b)
for (const t of ['turn-16', 'turn-f32']) {
  const base = ['core=gen', 'threads=2', 'checkEvery=5'];
  const probe = solve([t + '.json', 'p.husol', 'target=0', 'maxIter=80', ...base]);
  for (const at of [25, 35, 45]) {
    const c = probe.checks.find((x) => x.it === at); const target = String(c.ex);
    const a = solve([t + '.json', 'a.husol', 'target=' + target, 'maxIter=80', ...base]);
    solve([t + '.json', 'c.husol', 'target=' + target, 'maxIter=20', ...base, 'checkpoint=c.ck']);
    const b = solve([t + '.json', 'b.husol', 'target=' + target, 'maxIter=80', ...base, 'resume=c.ck']);
    res.target.push({ tree: t, targetPct: target, uninterrupted: { iterations: a.iterations, sha256: a.solution.sha256 }, resumed: { from: b.resumedFrom.iterations, iterations: b.iterations, sha256: b.solution.sha256 },
      sameStop: a.iterations === b.iterations, sameSolution: a.solution.sha256 === b.solution.sha256,
      sameChecksAfter20: JSON.stringify(checks(b)) === JSON.stringify(checks(a).filter((x) => x[0] > 20)) });
  }
}
// (c)
for (const t of ['turn-16', 'flop-allin']) {
  const a = solve([t + '.json', 'a.husol', 'target=0', 'maxIter=40', 'checkEvery=5', 'threads=1']);
  solve([t + '.json', 'c.husol', 'target=0', 'maxIter=20', 'checkEvery=5', 'threads=1', 'checkpoint=c.ck']);
  const b = solve([t + '.json', 'b.husol', 'target=0', 'maxIter=40', 'checkEvery=5', 'threads=2', 'resume=c.ck']);
  res.threads.push({ tree: t, checkpointThreads: 1, resumeThreads: b.threads, sameSolution: a.solution.sha256 === b.solution.sha256, sha256: b.solution.sha256 });
}
// (d)
{ solve(['turn-16.json', 'c.husol', 'target=0', 'maxIter=20', 'checkEvery=5', 'checkpoint=d.ck']);
  const r = run(['--hu-solve', 'turn-16.json', 'o.husol', 'target=0', 'maxIter=40', 'checkEvery=10', 'resume=d.ck']);
  res.otherRun = { exit: r.status, stderr: r.stderr.trim(), namesTheRuns: /written by the run 'build=[0-9a-f]+;det=1;checkEvery=5'; this run is 'build=[0-9a-f]+;det=1;checkEvery=10'/.test(r.stderr) }; }
res.summary = { refusedExit2: res.refused.every((r) => r.exit === 2 && r.stdoutEmpty), targetCases: res.target.length,
  targetAllIdentical: res.target.every((r) => r.sameStop && r.sameSolution && r.sameChecksAfter20),
  threadsAllIdentical: res.threads.every((r) => r.sameSolution), otherRunRefusedExit3: res.otherRun.exit === 3 && res.otherRun.namesTheRuns };
for (const f of fs.readdirSync(WORK)) if (/\.(husol|ck)$/.test(f)) fs.rmSync(path.join(WORK, f), { force: true });
fs.writeFileSync(OUT, JSON.stringify(res, null, 1).split(WORK).join('<work>') + '\n');
console.log(JSON.stringify(res.summary));
