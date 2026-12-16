#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package P, design 8.4): Wine FUNCTIONAL check of resume == uninterrupted for the
 * EightMax 5.1 rollback CLI (native/mwcli.exe). OFFLINE replay analysis tooling only; starts wine, never gameplay.
 *
 * For each pair (D1, D2): `mwcli.exe SPEC D1 1 a.state 512`, then `mwcli.exe SPEC D2 1 b.state 512 a.state` (resumed from a.state),
 * against `mwcli.exe SPEC D1+D2 1 one.state 512` (uninterrupted); the SHA-256 of b.state and one.state are compared.
 * This is FUNCTIONAL evidence under Wine (m65 design 0.2), NOT a Windows result: the Windows proof is the test "M6.6 P REAL Windows"
 * of tests/strategy-store-0370m66.test.cjs on the Windows CI.
 *
 *   node tests/fixtures/m66/store/wine51-resume-check.cjs --work DIR --wineprefix DIR [--exe native/mwcli.exe]
 *        [--spec tests/fixtures/m66/store/preflop-shared.spec.json] [--pairs 2000+4000,10000+20000] [--out FILE.json]
 * Wine runs in a minimal environment (HOME under --work, PATH /usr/bin:/bin, WINEDEBUG -all, WINEPREFIX as given), each run limited to
 * 300 s by timeout(1). Exit 0 when every pair is identical, 1 otherwise, 2 usage. The JSON names no local path (paths are relative to
 * the Workbench, or not recorded).
 * Package P review finding 6: the scratch helper that wrote evidence/0.37.0-m66/store/store-resume-wine-51-functional.json is now
 * this file; that evidence was written again by it. It is a TEST-SIDE helper (it starts wine), kept under tests/fixtures like the other
 * process-starting test helpers (tests/fixtures/m65/store-run-child.cjs), because Workbench tools start no process (isolation rule of
 * tests/isolation-0370m65.test.cjs). */
const cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const ROOT = path.join(__dirname, '..', '..', '..', '..');
const TOOL = 'tests/fixtures/m66/store/wine51-resume-check.cjs';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const rel = (f) => path.relative(ROOT, path.resolve(ROOT, f)).split(path.sep).join('/');

function parseArgs(argv) {
  const o = { exe: 'native/mwcli.exe', spec: 'tests/fixtures/m66/store/preflop-shared.spec.json', pairs: [[2000, 4000], [10000, 20000]] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw new Error(a + ' needs a value'); return argv[++i]; };
    if (a === '--work') o.work = path.resolve(next());
    else if (a === '--wineprefix') o.wineprefix = path.resolve(next());
    else if (a === '--exe') o.exe = next();
    else if (a === '--spec') o.spec = next();
    else if (a === '--out') o.out = path.resolve(next());
    else if (a === '--pairs') o.pairs = next().split(',').map((p) => p.split('+').map(Number));
    else throw new Error('unknown argument ' + a);
  }
  if (!o.work || !o.wineprefix) throw new Error('--work DIR and --wineprefix DIR are required');
  if (!o.pairs.length || o.pairs.some((p) => p.length !== 2 || !p.every((n) => Number.isInteger(n) && n > 0))) throw new Error('--pairs D1+D2[,D1+D2]');
  return o;
}

function main(argv) {
  let o; try { o = parseArgs(argv); } catch (e) { process.stderr.write('usage: ' + e.message + '\n'); return 2; }
  const exe = path.resolve(ROOT, o.exe), spec = path.resolve(ROOT, o.spec), dir = o.work;
  fs.mkdirSync(path.join(dir, 'home'), { recursive: true });
  const env = { HOME: path.join(dir, 'home'), PATH: '/usr/bin:/bin', WINEPREFIX: o.wineprefix, WINEDEBUG: '-all' };
  const run = (args) => { const r = cp.spawnSync('timeout', ['300', 'wine', exe].concat(args), { cwd: dir, env, encoding: 'utf8' }); return { status: r.status, out: (r.stdout || '').trim().split('\n').pop() }; };
  const J = (x) => { try { return JSON.parse(x.out); } catch (e) { return null; } };
  const clean = () => { for (const f of ['one.state', 'a.state', 'b.state']) fs.rmSync(path.join(dir, f), { force: true }); };
  const hashOr = (f) => (fs.existsSync(path.join(dir, f)) ? sha(path.join(dir, f)) : null);
  clean();
  const bid = run(['--build-id']).out, cases = [];
  for (const [d1, d2] of o.pairs) {
    const one = run([spec, String(d1 + d2), '1', 'one.state', '512']), a = run([spec, String(d1), '1', 'a.state', '512']), b = run([spec, String(d2), '1', 'b.state', '512', 'a.state']);
    const u = hashOr('one.state'), r = hashOr('b.state');
    cases.push({ firstDeals: d1, resumedDeals: d2, totalDeals: d1 + d2, exitCodes: [one.status, a.status, b.status], uninterrupted: u, resumed: r,
      resumedReportsTrainingDeals: (J(b) || {}).trainingDeals, identical: !!u && u === r });
    clean();
  }
  const out = { format: 'eightmax-store-resume-wine-functional', version: 1, label: 'Wine FUNCTIONAL evidence (m65-design 0.2), NOT a Windows PASS', program: rel(exe) + ' (EightMax 5.1 rollback)',
    programSha256: sha(exe), buildIdLine: bid, wine: (cp.spawnSync('wine', ['--version'], { env, encoding: 'utf8' }).stdout || '').trim() || null, spec: rel(spec), specSha256: sha(spec), threads: 1, memMiB: 512,
    command: 'mwcli.exe spec D1 1 a.state 512; mwcli.exe spec D2 1 b.state 512 a.state; vs mwcli.exe spec D1+D2 1 one.state 512',
    cases, allIdentical: cases.every((c) => c.identical), at: new Date().toISOString(), tool: TOOL };
  const text = JSON.stringify(out, null, 1) + '\n';
  if (o.out) fs.writeFileSync(o.out, text);
  process.stdout.write(text);
  return out.allIdentical ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = Object.freeze({ TOOL, parseArgs, main });
