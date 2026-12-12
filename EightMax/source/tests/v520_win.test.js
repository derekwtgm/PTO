'use strict';
// EightMax 5.20: the Windows validation of 5.20 (tools/validate_windows520.ps1), its two launchers and the workflow.
//   - the script keeps every section of validate_windows519.ps1 byte for byte and adds "cash 5.20"; outside that
//     section and its plan only the release names change; it is what launchers/make_script520.py writes from the 5.19
//     script and the 5.19 launchers (EM_TEST_LAUNCHERS519, default the release root, then /home/user/dev);
//   - section "cash 5.20": its plan, the focused list, the built-in checks it expects against the source of
//     mwcli --selftest520; on a copy of the cases (EM_TEST_CASES520_DIR, default /home/user/w20/int1/cases) with the
//     Linux mwcli (EM_TEST_MWCLI): the checks the script expects are exactly the checks the self-test reports, and
//     the states written in the script (frozen batches) are those of the Linux mwcli;
//   - the launchers (launchers/ of the source tree, or the release root): ASCII, CRLF, the steps of 5.19 and
//     mwcli --selftest520, the 5.20 script and report names;
//   - the workflow: the 5.20 self-test, the 5.20 script and its reports, the 5.20 test files;
//   - static checks of the script (tools/ps_balance.py, tools/ps_lint571.py): PowerShell is not run here.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const src = path.resolve(__dirname, '..'), root = path.resolve(src, '..');
const PS = path.join(src, 'tools/validate_windows520.ps1'), PS519 = path.join(src, 'tools/validate_windows519.ps1');
const read = (f) => fs.readFileSync(f, 'utf8'), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'em520w-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const py = ['python3', 'python'].find((p) => cp.spawnSync(p, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)']).status === 0);
const FULL = 'Run 5.20 Windows validation.bat', FOCUSED = 'Run 5.20 focused validation.bat';
const launcherDir = [path.join(root, 'launchers'), root].find((d) => fs.existsSync(path.join(d, FULL)) && fs.existsSync(path.join(d, FOCUSED)));
const old519 = [process.env.EM_TEST_LAUNCHERS519, root, '/home/user/dev'].find((d) => d && fs.existsSync(path.join(d, 'Run 5.19 Windows validation.bat')) && fs.existsSync(path.join(d, 'Run 5.19 focused validation.bat')));
const CASES = process.env.EM_TEST_CASES520_DIR || '/home/user/w20/int1/cases';
const MWCLI = process.env.EM_TEST_MWCLI && fs.existsSync(process.env.EM_TEST_MWCLI) ? process.env.EM_TEST_MWCLI : null;
const linuxSkip = !MWCLI ? 'EM_TEST_MWCLI (the Linux mwcli of this source) is not set' : !fs.existsSync(path.join(CASES, 'recorded.json')) ? 'no cases with recorded.json at ' + CASES + ' (set EM_TEST_CASES520_DIR)' : false;
const sections = (s) => [...s.matchAll(/^Run-Section '([^']+)' \{/gm)].map((m) => m[1]);
// a section's block: from its Run-Section line to the closing brace at the start of a line
function block(s, name) { const a = s.indexOf("\nRun-Section '" + name + "' {\n"); assert.ok(a >= 0, name); const b = s.indexOf('\n}\n', a + 1); return s.slice(a + 1, b + 3); }
const cash = () => block(read(PS), 'cash 5.20');
// the built-in checks the script expects (its list) and those the source of mwcli --selftest520 defines
function scriptBuiltins(s) { const m = /foreach \(\$b in @\(([\s\S]*?)\)\) \{ \$expected\.Add\('built-in ' \+ \$b\) \}/.exec(s); assert.ok(m, 'the built-in list'); return [...m[1].matchAll(/'((?:[^']|'')*)'/g)].map((x) => x[1].replace(/''/g, "'")); }
function sourceBuiltins() {
  const h = read(path.join(src, 'native/mwcli_selftest520.hpp')), uses = new Map();
  for (const m of h.matchAll(/(out\.check|refused|refusedState|translated)\("built-in ([^"]+)",\s*(false)?/g)) { const u = uses.get(m[2]) || []; u.push(m[1] === 'out.check' && m[3] === 'false'); uses.set(m[2], u); }
  const ids = [...uses].filter(([, u]) => u.some((onlyFail) => !onlyFail)).map(([id]) => id);   // "built-in refusals" exists only as a failure
  const rates = /for \(const char \*rate : \{([^}]*)\}\) refused\(std::string\("built-in rake rate "\) \+ rate/.exec(h); assert.ok(rates, 'the rate loop of the self-test');
  for (const r of rates[1].split(',')) ids.push('rake rate ' + JSON.parse(r.trim()));
  return ids;
}
// the checks the script expects of a cases folder: its rule, written again here
function expectedIds(cases, builtins) {
  const t = JSON.parse(read(path.join(cases, 'tables.json'))), rec = JSON.parse(read(path.join(cases, 'recorded.json'))), ids = [];
  for (const r of t.rake || []) ids.push('tables rake ' + r.name);
  for (const r of t.straddle || []) ids.push('tables straddle ' + r.name);
  for (const f of fs.readdirSync(path.join(cases, 'refuse')).filter((f) => f.endsWith('.json')).sort()) ids.push('refuse ' + f.slice(0, -5));
  for (const c of rec.cases) {
    ids.push('invariant ' + c.name, 'state ' + c.name);
    if (typeof c.method === 'string' && c.method) {
      ids.push(c.method + ' ' + c.name);
      if (c.method === 'exact-hu') { const sp = JSON.parse(read(path.join(cases, 'specs', c.file))); if (sp.cash && sp.cash.rake != null) ids.push('exploitability ' + c.name); }
    }
  }
  return ids.concat(builtins.map((b) => 'built-in ' + b));
}
// the studies of part (d) as the script writes them
function studies(s) { return [...s.matchAll(/\[pscustomobject\]@\{ name = '([^']+)'; specSha256 = '([0-9a-f]{64})'; batchUpdates = (\d+); batchStateSha256 = '([0-9a-f]{64})' \}/g)].map((m) => ({ name: m[1], specSha256: m[2], batchUpdates: +m[3], batchStateSha256: m[4] })); }
function frozenForm(text) {   // the script's text edit, step by step
  const key = '"batchDeals":1,'; assert.equal(text.split(key).length, 2); assert.ok(!text.includes('trainingStreams'));
  let fb = text.split(key).join('"batchDeals":64,').split('"actionStreams":"shared"').join('"actionStreams":"deal"'); const at = fb.indexOf('{');
  return fb.slice(0, at + 1) + '"trainingStreams":"philox64",' + fb.slice(at + 1);
}
function train(dir, specText, updates, threads, extraEnv = {}) {
  const spec = path.join(dir, 'spec-' + threads + '-' + Math.random().toString(36).slice(2) + '.json'), state = spec.replace(/\.json$/, '.state'); fs.writeFileSync(spec, specText);
  const r = cp.spawnSync(MWCLI, [spec, String(updates), String(threads), state, '2048'], { encoding: 'utf8', env: { ...process.env, EIGHTMAX_THREAD_CHOICE: 'fixed', ...extraEnv }, maxBuffer: 1 << 26 });
  assert.equal(r.status, 0, r.stderr); return { sha: sha(fs.readFileSync(state)), info: JSON.parse(r.stdout) };
}

test('5.20 Windows validation: the script keeps every section of the 5.19 script byte for byte and adds "cash 5.20"; only the release names change elsewhere', (t) => {
  const ps = read(PS), ps519 = read(PS519);
  assert.match(ps, /^\$Release = '5\.20'$/m); assert.match(ps, /tool = 'validate_windows520\.ps1'/); assert.match(ps519, /\$Release = '5\.19'/);
  assert.ok(!/[^\x00-\x7f]/.test(ps), 'the script is ASCII'); assert.equal(ps.includes('\r\n'), ps519.includes('\r\n'), 'the line ends of the 5.19 script');
  const before = sections(ps519), now = sections(ps);
  assert.equal(before.length, 35); assert.equal(now.length, 36); assert.equal(new Set(now).size, 36);
  assert.deepEqual(now.filter((s) => before.includes(s)), before); assert.deepEqual(now.filter((s) => !before.includes(s)), ['cash 5.20']);
  assert.equal(now[now.indexOf('preflop 5.19') + 1], 'cash 5.20'); assert.equal(now[now.indexOf('cash 5.20') + 1], 'configuration');
  for (const s of before) assert.equal(block(ps, s), block(ps519, s), 'section kept as it is: ' + s);
  // everything from param( on, without the new section and its plan, with the names of 5.19: the 5.19 script
  let body = ps.slice(ps.indexOf('\nparam(')).replace(block(ps, 'cash 5.20') + '\n', '').replace(/^Plan 'cash 5\.20' .*\n/gm, '');
  for (const [a, b] of [["$Release = '5.20'", "$Release = '5.19'"], ["tool = 'validate_windows520.ps1'", "tool = 'validate_windows519.ps1'"], ["'preflop 5.19', 'cash 5.20')", "'preflop 5.19')"],
    ['focused Windows validation (the cash rules of 5.20: rake and straddle; ', 'focused Windows validation (']]) { assert.equal(body.split(a).length, 2, a); body = body.replace(a, b); }
  assert.equal(body, ps519.slice(ps519.indexOf('\nparam(')));
  // the header: a 5.20 paragraph in front of the 5.19 header, whose list of sections gains line 36
  const h520 = ps.slice(0, ps.indexOf('\nparam(')), h519 = ps519.slice(0, ps519.indexOf('\nparam('));
  assert.ok(h520.startsWith('# EightMax 5.20 validation on a Windows PC.') && h520.includes('# WHAT 5.20 ADDS TO THIS SCRIPT. Every section of validate_windows519.ps1 is kept.'));
  const tail = h520.slice(h520.indexOf('# WHAT 5.19 ADDED TO THIS SCRIPT.')).replace(/^# {2}36 {2}cash 5\.20 .*\n(?:# {23}.*\n)*/m, '').replace('and 20 to 36 only', 'and 20 to 35 only').replace('everything 5.11 to 5.20 added', 'everything 5.11 to 5.19 added');
  // 5.21: the status paragraph and report names (stale since 5.10 in both scripts) were corrected in validate_windows520.ps1
  // only; the comparison leaves that one paragraph out
  const noStatus = (x) => x.replace(/# STATUS OF THIS SCRIPT[\s\S]*?Windows-focused-validation-5\.\d+\.txt\n/, '');
  assert.match(tail, /# STATUS OF THIS SCRIPT \(corrected in 5\.21:[\s\S]*?Windows-focused-validation-5\.20\.txt\n/);
  assert.equal(noStatus(tail), noStatus(h519.slice(h519.indexOf('# WHAT 5.19 ADDS TO THIS SCRIPT.')).replace('# WHAT 5.19 ADDS TO THIS SCRIPT.', '# WHAT 5.19 ADDED TO THIS SCRIPT.')));
  // the generator writes exactly these files from the 5.19 script and launchers
  if (!py) { t.diagnostic('no python: make_script520.py was not run'); return; }
  if (!old519 || !launcherDir) { t.diagnostic('the 5.19 launchers or the 5.20 launchers are not here: make_script520.py was not run'); return; }
  const d = tmp(t); fs.mkdirSync(path.join(d, 'source/tools'), { recursive: true }); fs.copyFileSync(PS519, path.join(d, 'source/tools/validate_windows519.ps1'));
  const r = cp.spawnSync(py, ['-I', path.join(root, 'launchers/make_script520.py'), d, old519, path.join(d, 'l')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(fs.readFileSync(path.join(d, 'source/tools/validate_windows520.ps1')).equals(fs.readFileSync(PS)), 'validate_windows520.ps1 is the output of make_script520.py');
  for (const f of [FULL, FOCUSED]) assert.ok(fs.readFileSync(path.join(d, 'l', f)).equals(fs.readFileSync(path.join(launcherDir, f))), f + ' is the output of make_script520.py');
});

test('5.20 Windows validation: section "cash 5.20" plans and records every check, runs in -Focused, and expects the built-in checks of mwcli --selftest520', () => {
  const ps = read(PS), ps519 = read(PS519), sec = cash();
  const plans = [...ps.matchAll(/^Plan '([^']+)' '([^']+)' '([^']+)'/gm)].filter((p) => p[1] === 'cash 5.20');
  assert.equal(plans.length, 12);
  for (const p of plans) { assert.equal(plans.filter((q) => q[2] === p[2]).length, 1, 'planned once: ' + p[2]); assert.ok(sec.includes("Check 'cash 5.20' '" + p[2] + "' ") || sec.includes("Add-Check 'cash 5.20' '" + p[2] + "' "), 'planned but never recorded: ' + p[2]); }
  assert.deepEqual(plans.map((p) => p[3]).filter((c) => c !== 'gate'), ['information']);
  const focus = (s) => /\$focusSections = @\(([^)]*)\)/.exec(s)[1].split(',').map((x) => x.trim());
  assert.deepEqual(focus(ps), focus(ps519).concat(["'cash 5.20'"]));
  for (const s of ["'--selftest520', $cases, $dir, 'all'", "Join-Path $Root 'validation\\5.20\\windows\\cash'", "Add-Check 'cash 5.20 (self-test)' ([string]$c.id) $status", "Join-Path $dir 'selftest520.json'",
    "'EM.DEEP_LIB520'", "'cash-5.20-v1'", "'source/web/lib_deeplib520.js'", "'SHA256SUMS.txt'", "Start-ChildWith $hostExe", 'USERPROFILE = $profile520', '"rake":{"rate":0.25}', "('EM8SOL3' + [char]0)",
    "'/api/save'", "'/api/load'", "-le 0.015", 'EIGHTMAX_THREAD_CHOICE', "@(1, 2, 4, $logical)", "@('cpu', 'auto', 'hybrid', 'gpu')"]) assert.ok(sec.includes(s), s);
  // the closed form the section computes: c = (P - R0) / (P + B - R0), b = B / (P + B - R1), R0 = r P, R1 = r (P + 2 B)
  assert.ok(sec.includes('$P = 10.0; $B = 10.0; $rate = 0.25; $R0 = $rate * $P; $R1 = $rate * ($P + 2 * $B); $wantCall = ($P - $R0) / ($P + $B - $R0); $wantBluff = $B / ($P + $B - $R1)'));
  const P = 10, B = 10, r = 0.25; assert.ok(Math.abs((P - r * P) / (P + B - r * P) - 0.428571) < 1e-6 && Math.abs(B / (P + B - r * (P + 2 * B)) - 0.8) < 1e-12);
  // a check the self-test always makes is expected by name; a check of the cases is expected from the files
  assert.deepEqual(scriptBuiltins(sec).slice().sort(), sourceBuiltins().sort());
  assert.equal(studies(sec).length, 2);
});

test('5.20 Windows validation: on a copy of the cases the checks the script expects are exactly the checks mwcli --selftest520 reports, all passed', { skip: linuxSkip, timeout: 600000 }, (t) => {
  const d = tmp(t), cases = path.join(d, 'cash'); fs.cpSync(CASES, cases, { recursive: true });
  const r = cp.spawnSync(MWCLI, ['--selftest520', cases, path.join(d, 'work'), 'all'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const doc = JSON.parse(read(path.join(d, 'work/selftest520.json')));
  assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => l.startsWith('FAIL')).join('\n'));
  assert.equal(doc.model, 'cash-5.20-v1'); assert.equal(doc.failed, 0); assert.equal(doc.passed, doc.checks.length);
  const got = doc.checks.map((c) => c.id), want = expectedIds(cases, scriptBuiltins(cash()));
  assert.equal(new Set(got).size, got.length, 'the ids are unique');
  assert.deepEqual(want.filter((id) => !got.includes(id)), [], 'expected by the script, not reported');
  assert.deepEqual(got.filter((id) => !want.includes(id)), [], 'reported, not expected by the script');
  t.diagnostic(got.length + ' checks');
});

test('5.20 Windows validation: the raked multiway studies of the section train to the recorded states and, in frozen batches, to the states written in the script', { skip: linuxSkip, timeout: 600000 }, (t) => {
  const d = tmp(t), rec = JSON.parse(read(path.join(CASES, 'recorded.json'))), list = studies(cash());
  assert.equal(list.length, 2);
  for (const s of list) {
    const c = rec.cases.find((x) => x.name === s.name); assert.ok(c, s.name + ' is in recorded.json'); assert.equal(c.base, 4);
    const text = read(path.join(CASES, 'specs', c.file)), spec = JSON.parse(text);
    assert.equal(sha(Buffer.from(text)), s.specSha256, s.name + ': the spec the frozen-batch state was recorded from');
    assert.ok(spec.n >= 3 && spec.cash && spec.cash.rake, s.name + ': a raked multiway study');
    const a = train(d, text, c.updates, 2); assert.equal(a.sha, c.stateSha256, s.name + ': the recorded state'); assert.equal(a.info.payoffModel, 'cash-5.20-v1');
    const fb = frozenForm(text);
    for (const n of [1, 4]) { const b = train(d, fb, s.batchUpdates, n); assert.equal(b.sha, s.batchStateSha256, s.name + ' in frozen batches, ' + n + ' threads'); assert.equal(b.info.threads, n, 'threads used as offered'); }
    const m = train(d, fb.replace('"device":"cpu"', '"device":"auto"'), s.batchUpdates, 4); assert.equal(m.sha, s.batchStateSha256, s.name + ': processing mode auto');
  }
});

test('5.20 Windows validation: the launchers run the self-tests of 5.19 and mwcli --selftest520, then the 5.20 script', (t) => {
  if (!launcherDir) { t.skip('the 5.20 launchers are not here (launchers/ or the release root)'); return; }
  const full = fs.readFileSync(path.join(launcherDir, FULL)).toString('latin1'), foc = fs.readFileSync(path.join(launcherDir, FOCUSED)).toString('latin1');
  for (const [name, text] of [[FULL, full], [FOCUSED, foc]]) {
    assert.ok(!/[^\x00-\x7f]/.test(text), name + ' is ASCII'); assert.ok(!/[^\r]\n/.test(text), name + ' has CRLF line ends'); assert.match(text, /exit \/b %eightmax_result%\r\n$/);
    assert.ok(!text.includes('5.19.json') && !text.includes('5.19.txt') && !text.includes('validate_windows519'), name + ' writes 5.20 reports and runs the 5.20 script');
    // a % in an echo line that is not a variable would be taken for one by cmd.exe
    for (const l of text.split('\r\n').filter((x) => x.startsWith('echo '))) assert.ok(!l.replace(/%~dp0|%[A-Za-z0-9_]+%/g, '').includes('%'), name + ': ' + l);
  }
  const selftests = [['--selftest57 "validation\\5.7\\fixtures"', 1], ['--selftest571 "studies"', 2], ['--selftest58 "studies"', 3], ['--selftest59 "studies"', 4], ['--selftest510 "studies"', 5], ['--selftest511 "studies"', 6],
    ['--selftest512 "studies"', 7], ['--selftest513 "studies"', 8], ['--selftest514 "studies"', 9], ['--selftest515 "studies"', 10], ['--selftest516 "studies"', 11], ['--selftest517 "validation\\5.17\\windows\\brhu" "studies"', 12],
    ['--selftest518 "validation\\5.18\\windows\\offtree"', 13], ['--selftest520 "validation\\5.20\\windows\\cash" "%em_st14%" all', 14]];
  for (const [cmd, step] of selftests) { assert.ok(full.includes('\r\nmwcli.exe ' + cmd), FULL + ': ' + cmd); assert.match(full, new RegExp('echo Step ' + step + ' of 15: mwcli\\.exe ')); }
  for (const s of ['echo Step 15 of 15: the validation script', 'validate_windows520.ps1" %*', 'Windows-selftest520-5.20.json', 'Windows-validation-5.20.json', 'Windows-validation-5.20.txt',
    'if not "%selftest520_result%"=="0" if "%eightmax_result%"=="0" set "eightmax_result=1"', 'The self-test results of steps 1 to 14 stand on their own.']) assert.ok(full.includes(s), FULL + ': ' + s);
  assert.equal(full.split('echo Step ').length - 1, 15);
  for (const s of ['echo Step 1 of 2: mwcli.exe --selftest520', 'mwcli.exe --selftest520 "validation\\5.20\\windows\\cash" "%em_st%" all', 'echo Step 2 of 2: the validation script, focused mode', 'validate_windows520.ps1" -Focused %*',
    'Windows-selftest520-5.20.json', 'Windows-focused-validation-5.20.json', 'Windows-focused-validation-5.20.txt', 'echo EightMax 5.20 focused validation']) assert.ok(foc.includes(s), FOCUSED + ': ' + s);
  assert.ok(!foc.includes('selftest518'), FOCUSED + ': --selftest518 runs inside the script');
  // the 5.19 launchers with the 5.20 names: every line of the 5.19 full launcher is there, renamed, apart from the step numbers
  if (!old519) { t.diagnostic('the 5.19 launchers are not here: not compared line by line'); return; }
  const names = (l) => l.replace(/5\.19/g, '5.20').replace(/validate_windows519/g, 'validate_windows520').replace(/ of 14:/g, ' of 15:').replace('Step 14 of 15: the validation script', 'Step 15 of 15: the validation script').replace('steps 1 to 13 stand', 'steps 1 to 14 stand');
  const lines = new Set(full.split('\r\n'));
  for (const l of fs.readFileSync(path.join(old519, 'Run 5.19 Windows validation.bat'), 'latin1').split('\r\n')) assert.ok(lines.has(names(l)), 'from the 5.19 launcher: ' + l);
});

test('5.20 Windows validation: the workflow runs mwcli --selftest520 and validate_windows520.ps1 and the 5.20 tests', () => {
  const wf = path.join(root, '.github/workflows/windows.yml'), y = read(wf);
  // 5.21: from 5.21 on the workflow runs the script of the release (validate_windows521.ps1), which keeps every section of this one
  const ver = fs.readFileSync(path.join(src, 'VERSION'), 'utf8').trim(), cur = ver === '5.20' ? '520' : ver === '5.21' ? '521' : ver === '5.22' ? '522' : ver === '5.23' ? '523' : ver === '5.24' ? '524' : ver === '5.25' ? '525' : ver === '5.26' ? '526' : ver === '5.27' ? '527' : ver === '5.28' ? '528' : ver === '5.29' ? '529' : ver === '5.30' ? '530' : ver === '5.31' ? '531' : ver === '5.32' ? '532' : ver === '5.33' ? '533' : ver === '5.34' ? '534' : '535', curV = cur === '520' ? '5.20' : cur === '521' ? '5.21' : cur === '522' ? '5.22' : cur === '523' ? '5.23' : cur === '524' ? '5.24' : cur === '525' ? '5.25' : cur === '526' ? '5.26' : cur === '527' ? '5.27' : cur === '528' ? '5.28' : cur === '529' ? '5.29' : cur === '530' ? '5.30' : cur === '531' ? '5.31' : cur === '532' ? '5.32' : cur === '533' ? '5.33' : cur === '534' ? '5.34' : '5.35';   // 5.22: validate_windows522.ps1; 5.23: validate_windows523.ps1; 5.24: validate_windows524.ps1; 5.25: validate_windows525.ps1; 5.26: validate_windows526.ps1
  for (const s of ['--selftest520 validation/5.20/windows/cash', 'windows-selftest520.json', 'validate_windows' + cur + '.ps1 -Root', 'Windows-validation-' + curV + '.json', 'Windows-validation-' + curV + '.txt', "'validate_windows" + cur + ".ps1 wrote no report'",
    'source/tests/v520_win.test.js', 'source/tests/v520_native.test.js', 'source/tests/v520_js.test.js', 'source/tests/v520_hu.test.js', 'source/tests/v520_chart.test.js', 'source/tests/v520_py.test.js']) assert.ok(y.includes(s), 'workflow: ' + s);
  assert.ok(!y.includes('validate_windows519.ps1 -Root') && !y.includes('Windows-validation-5.19'), 'the workflow runs the 5.20 script only');
  for (const m of y.matchAll(/source\/tests\/([\w.]+\.test\.js)/g)) assert.ok(fs.existsSync(path.join(src, 'tests', m[1])), 'the workflow names ' + m[1]);
  // the 5.20 self-test is a step of the Windows job, after the 5.18 one, before the script
  const i518 = y.indexOf("- name: '5.18 self-test on Windows"), i520 = y.indexOf("- name: '5.20 self-test on Windows"), iScript = y.indexOf('validate_windows' + cur + '.ps1 -Root');
  assert.ok(i518 > 0 && i520 > i518 && iScript > i520);
  // the file is YAML (5.20: the step names with ': ' in them, since 5.11, are quoted; unquoted, YAML refuses the file)
  for (const l of y.split('\n')) { const m = /^\s*- name: (.*)$/.exec(l); if (m) assert.ok(!m[1].includes(': ') || /^'[^']*'$/.test(m[1]), 'a step name with ": " is quoted: ' + l.trim()); }
  if (py && cp.spawnSync(py, ['-c', 'import yaml']).status === 0) {
    const r = cp.spawnSync(py, ['-c', 'import sys, yaml, json; d = yaml.safe_load(open(sys.argv[1])); print(json.dumps([s.get("name") for s in d["jobs"]["windows"]["steps"]]))', wf], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); const steps = JSON.parse(r.stdout);
    assert.ok(steps.some((n) => n && n.startsWith('5.20 self-test on Windows')), 'the step parses as a step of the Windows job');
  }
});

test('5.20 Windows validation: static checks of the script (balance, syntax older PowerShell lacks, undefined commands and variables)', (t) => {
  if (!py) { t.skip('no python'); return; }
  for (const tool of ['ps_balance.py', 'ps_lint571.py']) { const r = cp.spawnSync(py, ['-I', path.join(src, 'tools', tool), PS], { encoding: 'utf8' }); assert.equal(r.status, 0, tool + ': ' + r.stdout + r.stderr); }
});
