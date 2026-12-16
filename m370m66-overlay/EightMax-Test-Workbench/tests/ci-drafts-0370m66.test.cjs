'use strict';
// 0.37.0 Milestone 6.6 (package R-W2): the release CI draft ci-drafts/windows-0370-m66.yml (static checks; the YAML is parsed with
// Python's yaml module when it is installed, otherwise that part is SKIPPED with the reason) and the judges of tools/ci-verdict-0370m66.cjs
// on fixtures. The honesty rules: only PASS is a pass; a cancelled or timed-out job is never PASS; a missing result is NOT RUN.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const V = require('../tools/ci-verdict-0370m66.cjs');
const Y = 'ci-drafts/windows-0370-m66.yml';

/** The text of one top-level job of the workflow (from "  name:" to the next job). */
function job(y, name) { const m = new RegExp('^  ' + name + ':\\n([\\s\\S]*?)(?=^  [a-z][a-z0-9_-]*:\\n|(?![\\s\\S]))', 'm').exec(y); assert.ok(m, 'job ' + name); return m[1]; }

test('M6.6 release CI: trigger, jobs, runners and limits (static)', () => {
  const y = read(Y);
  assert.match(y, /^on:\n  workflow_dispatch:\n  push:\n    branches: \[workbench-0370-milestone-6\.6\]\n    paths: \['ci-request-0370m66\.json'\]/m, 'started by ci-request-0370m66.json on workbench-0370-milestone-6.6');
  for (const f of ['ci-request-0370m64.json', 'defender-request-0370m64.json']) {
    for (const line of y.split('\n').filter((l) => l.includes(f))) assert.match(line, /^#/, f + ' is only named in a comment (never edited, never a trigger)');
  }
  assert.doesNotMatch(y.replace(/^\s*#.*$/gm, ''), /0370m64\.json/);
  for (const [j, runner, min] of [['plan', 'ubuntu-latest', 10], ['package', 'windows-latest', 60], ['clean', 'windows-latest', 300], ['matrix', 'windows-latest', 60], ['verdict', 'ubuntu-latest', 15]]) {
    const t = job(y, j); assert.match(t, new RegExp('runs-on: ' + runner), j); assert.match(t, new RegExp('timeout-minutes: ' + min + '\\n'), j);
  }
  assert.match(job(y, 'verdict'), /needs: \[plan, package, clean, matrix\]\n    if: always\(\)/, 'the verdict always runs, after every job');
  assert.match(job(y, 'matrix'), /if: always\(\) && needs\.plan\.result == 'success'/); assert.match(job(y, 'matrix'), /fail-fast: false/);
  assert.match(job(y, 'clean'), /needs: \[plan, package\]/);
  assert.doesNotMatch(y, /\bsecrets\.(?!GITHUB_TOKEN)/, 'no secret beyond the run token');
});

test('M6.6 release CI: the plan refuses a request for another tree; five matrix cells (WB6.5+5.36, WB6.6+5.36/5.37/5.35/5.1) with their builds', () => {
  const y = read(Y), plan = job(y, 'plan');
  assert.match(plan, /if d\.get\('workbenchCommit'\) != head:\n\s+raise SystemExit\('request refused/);
  const cells = [...plan.matchAll(/'(wb6[56]-5\d+)':\s+\{'wb': '(6\.[56])', 'engineId': '([^']+)', 'build': '([0-9a-f]{16})', 'expect': '([^']+)', 'identityFrom': '([^']+)'\}/g)].map((m) => m.slice(1));
  assert.deepEqual(cells, [
    ['wb65-536', '6.5', 'eightmax-5.36', '7f8469d8a33cab7f', 'result', 'tool'],
    ['wb66-536', '6.6', 'eightmax-5.36', '7f8469d8a33cab7f', 'result', 'launcher'],
    ['wb66-537', '6.6', 'eightmax-5.37', '7f6da16c6019e6a4', 'result', 'launcher'],
    ['wb66-535', '6.6', 'eightmax-5.35', '2e68f567199245a4', 'result', 'launcher'],
    ['wb66-51', '6.6', 'eightmax-5.1-rollback', '7d08acc7eb4577ee', 'result-or-refusal', 'launcher']]);
  const trust = JSON.parse(read('solvers/TRUSTED-ENGINES.json')).engines;
  for (const c of cells) assert.equal(trust.find((e) => e.engineId === c[2]).build, c[3], c[0] + ': the build of the trust store');
  // the 6.5 cell uses the Milestone 6.5 RC2 ZIP, pinned by its SHA-256
  assert.match(y, /441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65/);
  const req = JSON.parse(read('ci-drafts/m66-release-request.json'));
  assert.deepEqual(Object.keys(req).sort(), ['clean', 'combined', 'matrix', 'purpose', 'workbenchCommit']); assert.equal(req.matrix, 'ALL');
  assert.doesNotMatch(req.workbenchCommit, /^[0-9a-f]{40}$/, 'the draft request is a placeholder: the plan refuses it until the main thread names the overlay head');
});

test('M6.6 release CI: build twice and compare; clean folder with no Node.js / Python on PATH and the bundled runtime only; the cells run the launchers', () => {
  const y = read(Y), pkg = job(y, 'package'), clean = job(y, 'clean'), mx = job(y, 'matrix');
  assert.match(pkg, /tool="\$TREE\/tools\/make-release-0370m66\.py"/);
  for (const k of ['a', 'b']) assert.ok(pkg.includes('python -I "$tool" package "$out/' + k + '/$M66_ZIP" --tree "$TREE" --workbench-commit "$HEAD_COMMIT"'), 'build ' + k);
  for (const k of ['ca', 'cb']) assert.ok(pkg.includes('python -I "$tool" combined "$out/' + k + '/$COMBINED_ZIP" --solver-docs "$docs" --tree "$TREE"'), 'combined ' + k);
  assert.match(pkg, /if not ha or ha != hb: reasons\.append\('the two builds differ/); assert.match(pkg, /if not ea or ea != eb:/); assert.match(pkg, /if not ia or ia != ib:/);
  assert.match(pkg, /python -I "\$tool" verify "\$out\/a\/\$M66_ZIP" "\$out\/a\/\$M66_IDENTITY"/); assert.match(pkg, /"\$out\/a\/\$M66_BESIDE" "\$out\/zips\/"/, 'the evidence-beside archive is published with the ZIP');
  assert.match(clean, /\$env:PATH = \(@\("\$env:SystemRoot\\System32", \$env:SystemRoot, "\$env:SystemRoot\\System32\\Wbem", "\$env:SystemRoot\\System32\\WindowsPowerShell\\v1\.0"\) -join ';'\)/);
  assert.match(clean, /'node', 'npm', 'npx', 'python', 'python3', 'py', 'pyw', 'git'/); assert.match(clean, /if \(\$left\.Count\)/);
  assert.match(clean, /\$node = Join-Path \$env:APP 'runtime\\node\\node\.exe'/); assert.match(clean, /WaitForExit\(270 \* 60000\)/); assert.match(clean, /timeout\.txt/);
  assert.match(clean, /CLI-SKIP/, 'a test skipped for want of the native CLI while EIGHTMAX_TEST_CLI is set fails the gate');
  assert.match(clean, /ExtractToDirectory/); assert.match(clean, /\[char\]0x00e9/, 'a folder name with a space and a non-ASCII letter');
  assert.match(mx, /RUN-SOLVER-ANALYSIS\.cmd/); assert.match(mx, /identity/); assert.match(mx, /analyze/); assert.match(mx, /--threads 2/); assert.match(mx, /ci-verdict-0370m66\.cjs" cell|ci-verdict-0370m66\.cjs cell|VERDICT_TOOL" cell/);
  // review R-W2 MINOR-4: the evidence-beside archive is checked against the record and the tree manifest; its failure fails the package item
  assert.match(pkg, /python -I "\$tool" verify-beside "\$out\/a\/\$M66_BESIDE" "\$out\/a\/\$M66_ZIP" "\$out\/a\/\$M66_IDENTITY"/); assert.match(pkg, /if rbv != '0': reasons\.append\('verify-beside exit/);
  assert.match(pkg, /python -I "\$tool" fullsize --tree "\$TREE"/, 'the size behind the split is measured on the runner');
  // review R-W2 MINOR-2: each leg writes its own end marker (the cell step outcome) beside its cell-result.json, before the upload
  assert.match(mx, /printf '\{"cellStep":"%s","judgeExit":%s\}\\n' "\$\{\{ steps\.cell\.outcome \}\}" "\$je" > "\$d\/job-end\.json"/);
  assert.ok(mx.indexOf('job-end.json') < mx.indexOf('actions/upload-artifact'), 'the end marker is written before the artifact upload');
  assert.match(mx, /solver-analysis-0370m64\.cjs/, 'the 6.5 cell selects the engine through the engine manager tool (its launcher checks only the pinned 5.35 program)');
});

test('M6.6 release CI: results branches m66-0370-results/<run id>[-attempt-N]-<part>, a push loop of four tries that then fails; the verdict table', () => {
  const y = read(Y), pushes = y.split('\n').filter((l) => /for i in 1 2 3 4; do git push/.test(l));
  assert.equal(pushes.length, 4, 'package, clean, matrix and verdict push their results');
  assert.equal((y.match(/\[ "\$ok" = 1 \] \|\| \{ echo "results push FAILED \(four tries\)"; exit 1; \}/g) || []).length, 4);
  assert.equal((y.match(/b="m66-0370-results\/\$GITHUB_RUN_ID\$\(\[ "\$GITHUB_RUN_ATTEMPT" = "1" \] \|\| echo "-attempt-\$GITHUB_RUN_ATTEMPT"\)-\$part"/g) || []).length, 4);
  for (const p of ['package', 'clean', 'verdict']) assert.match(y, new RegExp('part=' + p + ';'));
  assert.match(job(y, 'matrix'), /part=matrix-\$\{\{ matrix\.cell \}\}|part="matrix-/);
  const v = job(y, 'verdict');
  assert.match(v, /pattern: m66-res-\*/); assert.match(v, /GITHUB_STEP_SUMMARY/); assert.match(v, /run: '\[ "\$\{\{ steps\.v\.outputs\.rc \}\}" = "0" \]'/);
  assert.match(v, /NEEDS: \$\{\{ toJSON\(needs\) \}\}/);
});

test('M6.6 release CI: every bash step of the workflow parses (bash -n); a lost quote stopped the package step of run 49923812397', (t) => {
  const py = ['python3', 'python'].find((p) => cp.spawnSync(p, ['-I', '-c', 'import yaml'], { encoding: 'utf8' }).status === 0);
  if (!py) { t.skip('NOT RUN: no Python 3 with the yaml module on this machine'); return; }
  const sh = cp.spawnSync('bash', ['--version'], { encoding: 'utf8' });
  if (sh.status !== 0) { t.skip('NOT RUN: no bash on this machine'); return; }
  const r = cp.spawnSync(py, ['-I', '-c', 'import sys, yaml, json; d = yaml.safe_load(open(sys.argv[1], encoding="utf-8")); print(json.dumps([[j, i, s["run"]] for j, v in d["jobs"].items() for i, s in enumerate(v.get("steps", [])) if "run" in s and (s.get("shell") or v.get("defaults", {}).get("run", {}).get("shell") or "bash") == "bash"]))', path.join(ROOT, Y)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const steps = JSON.parse(r.stdout);
  assert.ok(steps.length >= 4, 'bash steps found: ' + steps.length);
  for (const [job, i, run] of steps) {
    const c = cp.spawnSync('bash', ['-n'], { input: run, encoding: 'utf8' });
    assert.equal(c.status, 0, job + ' step ' + i + ': ' + c.stderr);
  }
  // GitHub's bash shell is "bash -e": a step that records an exit code with $? must switch -e off before it, or a failing command
  // ends the step before its result is written (run 49923812397: the judge FAIL left no end marker)
  for (const [job, i, run] of steps) {
    const cap = run.search(/=\$\?/);
    if (cap < 0) continue;
    const off = run.search(/set \+e/);
    assert.ok(off >= 0 && off < cap, job + ' step ' + i + ' records an exit code with $? but does not run "set +e" first');
  }
  const mut = cp.spawnSync('bash', ['-n'], { input: 'echo "fullsize exit $?\nif a and b; then :; fi\n', encoding: 'utf8' });
  assert.notEqual(mut.status, 0, 'the check finds an unterminated quote');
});

test('M6.6 release CI: the workflow parses as YAML (Python yaml, isolated mode)', (t) => {
  const py = ['python3', 'python'].find((p) => cp.spawnSync(p, ['-I', '-c', 'import yaml'], { encoding: 'utf8' }).status === 0);
  if (!py) { t.skip('NOT RUN: no Python 3 with the yaml module on this machine'); return; }
  const r = cp.spawnSync(py, ['-I', '-c', 'import sys, yaml, json; d = yaml.safe_load(open(sys.argv[1], encoding="utf-8")); print(json.dumps({"jobs": sorted(d["jobs"]), "on": d[True] if True in d else d.get("on")}))', path.join(ROOT, Y)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); const o = JSON.parse(r.stdout);
  assert.deepEqual(o.jobs, ['clean', 'matrix', 'package', 'plan', 'verdict']);
  assert.deepEqual(o.on, { workflow_dispatch: null, push: { branches: ['workbench-0370-milestone-6.6'], paths: ['ci-request-0370m66.json'] } });
});

// ---- the judges on fixtures ----
function cellDir(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em66-cell-'));
  for (const [k, v] of Object.entries(files)) fs.writeFileSync(path.join(d, k), typeof v === 'string' ? v : JSON.stringify(v));
  return d;
}
const P537 = { item: 'matrix wb66-537', workbench: '6.6', engineId: 'eightmax-5.37', build: '7f6da16c6019e6a4', expect: 'result', identityFrom: 'launcher' };
const ID537 = 'VERIFIED EightMax 5.37 build 7f6da16c6019e6a4 - mwcli.exe SHA-256 checked\nActive engine: eightmax-5.37 (EightMax 5.37, build 7f6da16c6019e6a4, supported) - chosen: default\n';
const AN537 = { source: { kind: 'native-calculation' }, solver: { build: '7f6da16c6019e6a4', engineId: 'eightmax-5.37' }, errors: [], validation: { ok: true } };
const good = () => ({ 'params.json': P537, 'select.exit': '0', 'identity.exit': '0', 'identity.out.txt': ID537, 'analyze.exit': '0', 'analyze.json': AN537 });
const judge = (files) => { const d = cellDir(files); try { return V.judgeCell(d); } finally { fs.rmSync(d, { recursive: true, force: true }); } };

test('M6.6 CI judges: a compatibility cell - PASS only with the right identity and a native result; timer = TIMED OUT; missing step = NOT RUN', () => {
  assert.deepEqual(V.CLASSES, ['PASS', 'FAIL', 'WARNING', 'BLOCKED', 'SKIPPED', 'CANCELLED', 'TIMED OUT', 'NOT RUN']);
  assert.deepEqual(V.parseIdentityText(ID537), { verified: true, version: '5.37', build: '7f6da16c6019e6a4', engineId: 'eightmax-5.37' });
  assert.equal(judge(good()).class, 'PASS');
  assert.equal(judge(Object.assign(good(), { 'timeout.txt': 'analyze: 15 minutes' })).class, 'TIMED OUT');
  assert.equal(judge(Object.assign(good(), { 'not-run.txt': 'the Workbench ZIP is not available' })).class, 'BLOCKED');
  const noAn = good(); delete noAn['analyze.exit']; delete noAn['analyze.json']; assert.equal(judge(noAn).class, 'NOT RUN');
  const noSel = good(); delete noSel['select.exit']; assert.equal(judge(noSel).class, 'NOT RUN');
  assert.equal(judge({}).class, 'NOT RUN');
  assert.equal(judge(Object.assign(good(), { 'identity.out.txt': ID537.replace(/7f6da16c6019e6a4/g, '7f8469d8a33cab7f') })).class, 'FAIL', 'another build');
  assert.equal(judge(Object.assign(good(), { 'select.exit': '1' })).class, 'FAIL');
  assert.equal(judge(Object.assign(good(), { 'analyze.json': Object.assign({}, AN537, { source: { kind: 'none' } }) })).class, 'FAIL', 'no native calculation');
  assert.equal(judge(Object.assign(good(), { 'analyze.json': Object.assign({}, AN537, { errors: [{ code: 'engine-feature-missing' }] }), 'analyze.exit': '1' })).class, 'FAIL', 'a refusal is not a pass for an engine that must give a result');
  assert.equal(judge(Object.assign(good(), { 'params.json': Object.assign({}, P537, { build: 'x' }) })).class, 'FAIL');
  // UTF-16 output of PowerShell (BOM) is read
  assert.equal(judge(Object.assign(good(), { 'identity.out.txt': Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(ID537, 'utf16le')]).toString('latin1') })).class, 'FAIL', 'a latin1-mangled file is not taken as valid');
});

test('M6.6 CI judges: the 5.1 rollback cell - a documented engine-* refusal is PASS (refused as designed); any other failure is FAIL; the 6.5 cell judges the engine-manager identity', () => {
  const p51 = Object.assign({}, P537, { item: 'matrix wb66-51', engineId: 'eightmax-5.1-rollback', build: '7d08acc7eb4577ee', expect: 'result-or-refusal' });
  const id51 = 'VERIFIED EightMax 5.1 build 7d08acc7eb4577ee - native\\mwcli.exe\nActive engine: eightmax-5.1-rollback (EightMax 5.1, build 7d08acc7eb4577ee, rollback) - chosen: user\n';
  const base = { 'params.json': p51, 'select.exit': '0', 'identity.exit': '0', 'identity.out.txt': id51 };
  const refused = judge(Object.assign({}, base, { 'analyze.exit': '1', 'analyze.json': { source: { kind: 'none' }, solver: {}, errors: [{ code: 'engine-feature-missing' }], validation: { ok: true } } }));
  assert.equal(refused.class, 'PASS'); assert.match(refused.reasons.join(' '), /refused as designed: engine-feature-missing/);
  assert.equal(judge(Object.assign({}, base, { 'analyze.exit': '0', 'analyze.json': Object.assign({}, AN537, { solver: { build: '7d08acc7eb4577ee', engineId: 'eightmax-5.1-rollback' } }) })).class, 'PASS');
  assert.equal(judge(Object.assign({}, base, { 'analyze.exit': '1', 'analyze.json': { source: { kind: 'none' }, solver: {}, errors: [{ code: 'solver-crashed' }], validation: { ok: true } } })).class, 'FAIL', 'not an engine-* refusal');
  assert.equal(judge(Object.assign({}, base, { 'analyze.exit': '2', 'analyze.json': { source: { kind: 'none' }, solver: {}, errors: [{ code: 'engine-feature-missing' }], validation: { ok: true } } })).class, 'FAIL', 'a refusal ends with exit 1');
  const p65 = Object.assign({}, P537, { item: 'matrix wb65-536', workbench: '6.5', engineId: 'eightmax-5.36', build: '7f8469d8a33cab7f', identityFrom: 'tool' });
  const an536 = Object.assign({}, AN537, { solver: { build: '7f8469d8a33cab7f', engineId: 'eightmax-5.36' } });
  const t65 = { 'params.json': p65, 'select.exit': '0', 'identity.exit': '0', 'identity.out.txt': 'VERIFIED EightMax 5.35 build 2e68f567199245a4\n', 'identity-tool.exit': '0',
    // the shape of the tool's real output (CI run 49923812397, matrix wb65-536, identity-tool.json): the engine id is solver.engineId
    'identity-tool.json': { ok: true, code: null, message: 'verified', solver: { name: 'EightMax', version: '5.36', build: '7f8469d8a33cab7f', engineId: 'eightmax-5.36', identityVerified: true, status: 'supported', apiVersion: '1.0.0' } }, 'analyze.exit': '0', 'analyze.json': an536 };
  assert.equal(judge(t65).class, 'PASS');
  const wrongEngine = Object.assign({}, t65, { 'identity-tool.json': { ok: true, solver: { version: '5.35', build: '7f8469d8a33cab7f', engineId: 'eightmax-5.35' } } });
  assert.equal(judge(wrongEngine).class, 'FAIL', 'another engine id in solver.engineId is a FAIL');
  const noEngine = Object.assign({}, t65, { 'identity-tool.json': { ok: true, engine: { engineId: 'eightmax-5.36' }, solver: { build: '7f8469d8a33cab7f', version: '5.36' } } });
  assert.equal(judge(noEngine).class, 'FAIL', 'an engine id outside solver.engineId is not accepted');
  assert.equal(judge(Object.assign({}, t65, { 'identity.exit': '1' })).class, 'FAIL', 'the 6.5 launcher identity must still pass');
  const noTool = Object.assign({}, t65); delete noTool['identity-tool.exit']; assert.equal(judge(noTool).class, 'NOT RUN');
});

test('M6.6 CI judges: the suite - failures, gate lines, cancelled, timer, missing totals; skips are noted, never counted as passes', () => {
  const tap = (o) => ['TAP version 13', 'ok 1 - a', ...Object.entries(o).map(([k, v]) => '# ' + k + ' ' + v)].join('\n') + '\n';
  const s = (files) => { const d = cellDir(files); try { return V.judgeSuite(d, 'clean'); } finally { fs.rmSync(d, { recursive: true, force: true }); } };
  const T = { tests: 10, suites: 0, pass: 8, fail: 0, cancelled: 0, skipped: 2, todo: 0 };
  assert.deepEqual(V.tapTotals(tap(T)), { tests: 10, pass: 8, fail: 0, cancelled: 0, skipped: 2, todo: 0 });
  const ok = s({ 'tests.tap': tap(T), 'tests.exit': '0' }); assert.equal(ok.class, 'PASS'); assert.match(ok.reasons.join(' '), /2 test\(s\) SKIPPED.*not passes/);
  assert.equal(s({ 'tests.tap': tap(Object.assign({}, T, { fail: 1 })), 'tests.exit': '1' }).class, 'FAIL');
  assert.equal(s({ 'tests.tap': tap(T), 'tests.exit': '0', 'gate.txt': 'CLI-SKIP: 3 test(s)\n' }).class, 'FAIL');
  // a gate that stopped the step before the suite is a FAIL with its own text, not NOT RUN (review R-W2 MINOR-3)
  const unclean = s({ 'gate.txt': 'the folder is not clean: C:\\node.exe\n' }); assert.equal(unclean.class, 'FAIL'); assert.match(unclean.reasons.join(' '), /gate: the folder is not clean: C:\\node\.exe/);
  const cli = s({ 'gate.txt': 'native\\mwcli.exe is not the shipped 5.1 CLI\n' }); assert.equal(cli.class, 'FAIL'); assert.match(cli.reasons.join(' '), /not the shipped 5\.1 CLI/);
  const partial = s({ 'tests.tap': 'TAP version 13\nok 1 - a\n', 'tests.exit': '1', 'gate.txt': 'CLI-SKIP: 1 test(s)\n' }); assert.equal(partial.class, 'FAIL'); assert.match(partial.reasons.join(' '), /no suite totals/);
  assert.equal(s({ 'tests.tap': tap(Object.assign({}, T, { cancelled: 1 })), 'tests.exit': '1' }).class, 'CANCELLED');
  assert.equal(s({ 'tests.tap': tap(T), 'tests.exit': '-1', 'timeout.txt': 'longer than 270 minutes' }).class, 'TIMED OUT');
  assert.equal(s({ 'tests.tap': 'TAP version 13\nok 1 - a\n', 'tests.exit': '-1' }).class, 'NOT RUN', 'no totals: the run did not finish');
  assert.equal(s({}).class, 'NOT RUN');
  assert.equal(s({ 'tests.tap': tap(T), 'tests.exit': '3' }).class, 'FAIL', 'a non-zero exit is never a pass');
  assert.equal(s({ 'tests.tap': tap(Object.assign({}, T, { tests: 0, pass: 0, skipped: 0 })), 'tests.exit': '0' }).class, 'NOT RUN');
});

test('M6.6 CI judges: the verdict - cancelled is never PASS, a missing file is NOT RUN, a skipped job behind a failed one is BLOCKED; one table', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em66-verdict-'));
  try {
    const put = (f, doc) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), JSON.stringify(doc)); };
    const items = [
      { item: 'package', job: 'package', file: 'm66-res-package/package-result.json', requested: true },
      { item: 'combined', job: 'package', file: 'm66-res-package/combined-result.json', requested: false },
      { item: 'clean', job: 'clean', file: 'm66-res-clean/suite-result.json', requested: true, dependsOn: ['package'] },
      { item: 'matrix wb66-537', job: 'matrix', file: 'm66-res-matrix-wb66-537/cell-result.json', requested: true, matrix: true, dependsOn: ['package'] },
      { item: 'matrix wb66-51', job: 'matrix', file: 'm66-res-matrix-wb66-51/cell-result.json', requested: true, matrix: true, dependsOn: ['package'] }];
    put('m66-res-package/package-result.json', { class: 'PASS', reasons: [] }); put('m66-res-clean/suite-result.json', { class: 'PASS', reasons: [] });
    put('m66-res-matrix-wb66-537/cell-result.json', { class: 'PASS', reasons: [] }); put('m66-res-matrix-wb66-51/cell-result.json', { class: 'PASS', reasons: ['refused as designed: engine-feature-missing'] });
    // the end marker of each matrix leg (written by its judge step): a cell PASS stands only with cellStep success
    put('m66-res-matrix-wb66-537/job-end.json', { cellStep: 'success', judgeExit: 0 }); put('m66-res-matrix-wb66-51/job-end.json', { cellStep: 'success', judgeExit: 0 });
    const all = { plan: { result: 'success' }, package: { result: 'success' }, clean: { result: 'success' }, matrix: { result: 'success' } };
    let v = V.verdict({ items }, all, d);
    assert.equal(v.overall, 'PASS'); assert.deepEqual(v.rows.map((r) => r.class), ['PASS', 'NOT RUN', 'PASS', 'PASS', 'PASS']); assert.match(v.rows[1].detail, /not requested/);
    // a cancelled job is never PASS, even when its file says PASS
    v = V.verdict({ items }, Object.assign({}, all, { clean: { result: 'cancelled' } }), d); assert.equal(v.rows[2].class, 'CANCELLED'); assert.equal(v.overall, 'NOT PASS');
    // a file that says PASS from a job that failed
    v = V.verdict({ items }, Object.assign({}, all, { package: { result: 'failure' } }), d); assert.equal(v.rows[0].class, 'FAIL'); assert.equal(v.overall, 'FAIL');
    // a matrix leg (review R-W2 MINOR-2): the matrix job's result is that of all legs, so each leg's own end marker decides
    v = V.verdict({ items }, Object.assign({}, all, { matrix: { result: 'failure' } }), d); assert.deepEqual([v.rows[3].class, v.rows[4].class], ['PASS', 'PASS'], 'another leg failed: these legs ended success');
    put('m66-res-matrix-wb66-537/job-end.json', { cellStep: 'cancelled', judgeExit: 0 });
    v = V.verdict({ items }, all, d); assert.equal(v.rows[3].class, 'CANCELLED', 'a cancelled leg is never PASS, whatever its file says'); assert.equal(v.overall, 'NOT PASS');
    put('m66-res-matrix-wb66-537/job-end.json', { cellStep: 'failure', judgeExit: 0 });
    v = V.verdict({ items }, Object.assign({}, all, { matrix: { result: 'failure' } }), d); assert.equal(v.rows[3].class, 'FAIL'); assert.match(v.rows[3].detail, /cell step of this leg ended failure/);
    fs.rmSync(path.join(d, 'm66-res-matrix-wb66-537/job-end.json'));
    v = V.verdict({ items }, Object.assign({}, all, { matrix: { result: 'cancelled' } }), d); assert.equal(v.rows[3].class, 'CANCELLED', 'no end marker in a cancelled job');
    v = V.verdict({ items }, Object.assign({}, all, { matrix: { result: 'failure' } }), d); assert.equal(v.rows[3].class, 'FAIL', 'no end marker: a PASS file is not enough'); assert.match(v.rows[3].detail, /no end marker/);
    v = V.verdict({ items }, all, d); assert.equal(v.rows[3].class, 'FAIL');
    put('m66-res-matrix-wb66-537/job-end.json', { cellStep: 'success', judgeExit: 0 });
    // missing files
    fs.rmSync(path.join(d, 'm66-res-matrix-wb66-51'), { recursive: true });
    v = V.verdict({ items }, all, d); assert.equal(v.rows[4].class, 'NOT RUN'); assert.equal(v.overall, 'NOT PASS');
    v = V.verdict({ items }, Object.assign({}, all, { matrix: { result: 'cancelled' } }), d); assert.equal(v.rows[4].class, 'CANCELLED');
    fs.rmSync(path.join(d, 'm66-res-clean'), { recursive: true });
    v = V.verdict({ items }, Object.assign({}, all, { package: { result: 'failure' }, clean: { result: 'skipped' } }), d); assert.equal(v.rows[2].class, 'BLOCKED'); assert.match(v.rows[2].detail, /blocked by package failure/);
    v = V.verdict({ items }, Object.assign({}, all, { clean: { result: 'skipped' } }), d); assert.equal(v.rows[2].class, 'SKIPPED');
    v = V.verdict({ items }, { plan: { result: 'success' } }, d); assert.ok(v.rows.filter((r, i) => items[i].requested).every((r) => r.class === 'NOT RUN'));
    put('m66-res-clean/suite-result.json', { class: 'GREEN', reasons: [] }); v = V.verdict({ items }, all, d); assert.equal(v.rows[2].class, 'FAIL', 'an unknown class is a FAIL');
    v = V.verdict({ items: [] }, all, d); assert.equal(v.overall, 'NOT RUN');
    const md = V.table(V.verdict({ items }, all, d));
    assert.match(md, /^\| Item \| Class \| Job \(result\) \| Detail \|$/m); assert.match(md, /Only PASS is a pass\./); assert.equal(md.split('\n').filter((l) => /^\| (?!Item|---)/.test(l)).length, items.length);
    // the command line: exit 0 only for an overall PASS; verdict.json and verdict.md written
    fs.writeFileSync(path.join(d, 'plan.json'), JSON.stringify({ items })); fs.writeFileSync(path.join(d, 'needs.json'), JSON.stringify(all));
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools', 'ci-verdict-0370m66.cjs'), 'verdict', '--plan', path.join(d, 'plan.json'), '--needs', path.join(d, 'needs.json'), '--results', d, '--out', path.join(d, 'out')], { encoding: 'utf8' });
    assert.equal(r.status, 1, 'not every requested item is PASS'); assert.ok(fs.existsSync(path.join(d, 'out', 'verdict.json')) && fs.existsSync(path.join(d, 'out', 'verdict.md')));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
