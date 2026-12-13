'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package R): Python detection of the standalone solver run.
// On the operator PC (no Python installed) the Python launcher py.exe printed "No installed Python found!" and exited 112; Milestone 6.4
// took that for a failed reference spec and the first integration test (option N) failed. Milestone 6.5: a candidate that answers so (or
// the Windows Store alias python.exe: "Python was not found", exit 9009) is "Python not installed", reported as such, and the committed
// reference output (bundled, written by the Python reference on a machine with Python) is used and compared with the Workbench
// JavaScript translation. A Python that IS installed but is unusable (Python 2, a failing or hanging --version) or whose reference run
// fails is still a failure; only --spec-from committed (explicit) uses the committed reference then.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process');
const ROOT = path.join(__dirname, '..'), TOOL = path.join(ROOT, 'tools', 'standalone-run-0370m64.cjs');
const SR = require(TOOL), REC = path.join(ROOT, 'examples', 'solver-analysis', 'hands', 'first-integration-bb-vs-co-open-2.5.jsonl');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'em65-py-'));
const res = (status, stdout, stderr, error) => ({ status, stdout: Buffer.from(stdout || ''), stderr: stderr || '', error: error || null });

test('M6.5 R: "No installed Python found!" (exit 112), the Store alias (exit 9009) and a missing program are "Python not installed"', () => {
  assert.match(SR.pythonNotInstalled(res(112, '', 'No installed Python found!\r\n')), /No installed Python found!.*exit 112/);
  assert.match(SR.pythonNotInstalled(res(112, '', '')), /exit 112/, 'exit 112 alone (py.exe without its message)');
  assert.match(SR.pythonNotInstalled(res(1, '', 'No installed Python found!')), /No installed Python found/, 'the message alone');
  assert.match(SR.pythonNotInstalled(res(9009, '', 'Python was not found; run without arguments to install from the Microsoft Store, or disable this shortcut from Settings > Apps > Advanced app settings > App execution aliases.')), /Store alias/);
  assert.equal(SR.pythonNotInstalled(res(null, '', '', 'spawnSync py ENOENT')), 'not found');
  assert.equal(SR.pythonNotInstalled(res(0, 'Python 3.13.1\n', '')), null, 'an installed Python');
  assert.equal(SR.pythonNotInstalled(res(2, '', 'some other error')), null, 'any other failure is not "not installed"');
});

test('M6.5 R: findPython asks every candidate for its version; the first Python 3 is used; otherwise what each answered is reported', () => {
  const answers = { py: res(112, '', 'No installed Python found!'), python: res(9009, '', 'Python was not found; run without arguments to install from the Microsoft Store'), python3: res(null, '', '', 'spawnSync python3 ENOENT') };
  const calls = [], runner = (file, argv) => { calls.push([file, ...argv]); return answers[file]; };
  const cands = SR.pythonCandidates({});
  const f = SR.findPython({}, runner);
  assert.ok(f.missing, 'no Python found');
  assert.match(f.missing, /^Python not installed \(/);
  assert.equal(f.tried.length, cands.length, 'every candidate asked');
  for (const c of calls) assert.equal(c[c.length - 1], '--version', 'only --version is asked: ' + c.join(' '));
  if (process.platform === 'win32') { assert.deepEqual(calls[0], ['py', '-3', '--version']); assert.match(f.missing, /py -3: the Python launcher answered "No installed Python found!" \(exit 112\)/); }
  const ok = SR.findPython({}, (file) => (file === cands[cands.length - 1][0] ? res(0, 'Python 3.12.4\n') : res(112, '', 'No installed Python found!')));
  assert.equal(ok.missing, undefined); assert.equal(ok.py, cands[cands.length - 1][0]); assert.match(ok.version, /Python 3\.12\.4/);
  // review finding R-5: an INSTALLED but unusable interpreter is not "not installed" - it is reported as unusable (a failure)
  const py2 = SR.findPython({ python: 'python2' }, () => res(0, 'Python 2.7.18\n'));
  assert.equal(py2.missing, undefined, 'Python 2 is not "Python not installed"');
  assert.match(py2.unusable, /^Python present but unusable \(python2: present but not usable \(exit 0, "Python 2\.7\.18"\)\)/);
  const bad = SR.findPython({ python: 'python3' }, () => res(1, '', 'Fatal Python error: init_fs_encoding'));
  assert.match(bad.unusable, /python3: present but not usable \(exit 1, "Fatal Python error/, 'a non-zero exit of --version');
  const hung = SR.findPython({ python: 'python3' }, () => res(null, '', '', 'spawnSync python3 ETIMEDOUT'));
  assert.match(hung.unusable, /python3: present but not usable \(exit null, spawnSync python3 ETIMEDOUT\)/, 'a --version timeout');
  // mixed: one candidate not installed, one unusable, none usable -> unusable (the installed one decides)
  const mixed = SR.findPython({}, (file) => (file === cands[0][0] ? res(112, '', 'No installed Python found!') : res(0, 'Python 2.7.18\n')));
  assert.equal(mixed.missing, undefined); assert.match(mixed.unusable, /^Python present but unusable \(/);
});

// review finding R-5: the whole standalone run with an installed but unusable interpreter; needs the Linux build of the 5.35 mwcli
const MW0 = process.env.EIGHTMAX_M64_MWCLI;
const skip0 = process.platform === 'win32' ? 'the fake interpreter is a POSIX shell script'
  : !MW0 || !fs.existsSync(MW0) ? 'EIGHTMAX_M64_MWCLI (Linux build of the EightMax 5.35 mwcli) not set: NOT RUN' : false;
test('M6.5 R: the standalone run FAILS (exit 1) with an installed but unusable Python (Python 2); --spec-from committed is the explicit opt-in', { skip: skip0, timeout: 300000 }, () => {
  const d = tmp(), fake = path.join(d, 'python2'), out = path.join(d, 'out');
  try {
    fs.writeFileSync(fake, '#!/bin/sh\necho "Python 2.7.18"\nexit 0\n', { mode: 0o755 });
    const r = cp.spawnSync(process.execPath, [TOOL, '--spec-from', 'auto', '--record', REC, '--hand', '1', '--action', '7', '--python', fake, '--mwcli', MW0, '--out', out, '--deals', '3000'], { encoding: 'utf8', timeout: 60000 });
    const s = JSON.parse(fs.readFileSync(path.join(out, 'summary.json'), 'utf8'));
    assert.equal(r.status, 1, r.stdout + r.stderr); assert.equal(s.ok, false);
    assert.ok(s.problems.some((p) => /^Python 3 available: Python present but unusable \(.*Python 2\.7\.18/.test(p)), JSON.stringify(s.problems));
    assert.ok(!s.steps.some((x) => x.name.startsWith('committed spec')), 'the committed reference was NOT used silently');
    const r2 = cp.spawnSync(process.execPath, [TOOL, '--spec-from', 'committed', '--record', REC, '--hand', '1', '--action', '7', '--python', fake, '--mwcli', MW0, '--out', path.join(d, 'out2'),
      '--deals', '3000', '--threads', '1', '--mem-mib', '256', '--ev-samples', '200'], { encoding: 'utf8', timeout: 280000 });
    const s2 = JSON.parse(fs.readFileSync(path.join(d, 'out2', 'summary.json'), 'utf8'));
    assert.equal(r2.status, 0, r2.stdout + r2.stderr); assert.equal(s2.input.specFrom, 'committed'); assert.equal(s2.pythonProbe, undefined, 'Python is not asked');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// the whole standalone run with a fake "py" that answers like py.exe on the operator PC; needs the Linux build of the 5.35 mwcli
const MW = process.env.EIGHTMAX_M64_MWCLI;
const skip = process.platform === 'win32' ? 'the fake launcher is a POSIX shell script (Windows: the CI clean-machine job runs option N without Python)'
  : !MW || !fs.existsSync(MW) ? 'EIGHTMAX_M64_MWCLI (Linux build of the EightMax 5.35 mwcli) not set: NOT RUN' : false;
test('M6.5 R: the standalone run with a Python launcher that answers "No installed Python found!" (exit 112) uses the committed reference and passes', { skip, timeout: 300000 }, () => {
  const d = tmp(), fake = path.join(d, 'py'), out = path.join(d, 'out');
  try {
    fs.writeFileSync(fake, '#!/bin/sh\necho "No installed Python found!" >&2\nexit 112\n', { mode: 0o755 });
    const r = cp.spawnSync(process.execPath, [TOOL, '--spec-from', 'auto', '--record', REC, '--hand', '1', '--action', '7',
      '--python', fake, '--mwcli', MW, '--out', out, '--deals', '3000', '--threads', '1', '--mem-mib', '256', '--ev-samples', '200'], { encoding: 'utf8', timeout: 280000 });
    const s = JSON.parse(fs.readFileSync(path.join(out, 'summary.json'), 'utf8'));
    assert.equal(r.status, 0, r.stdout + r.stderr); assert.equal(s.ok, true, JSON.stringify(s.problems));
    assert.equal(s.input.specFrom, 'committed', 'the committed reference output was used');
    assert.match(s.pythonMissing, /^Python not installed \(.*No installed Python found!.*exit 112/);
    assert.match(r.stdout, /Python not installed .*: the committed reference spec is used \(Python is not needed\)/);
    assert.ok(s.steps.some((x) => x.name.startsWith('committed spec and node request') && x.ok && /Python not installed/.test(x.detail)));
    assert.ok(!s.steps.some((x) => x.name.startsWith('Python reference spec')), 'the reference was not run');
    assert.equal(s.stateDeleted, true);
    // --spec-from python insists on Python: the same launcher is a failure, with the reason
    const r2 = cp.spawnSync(process.execPath, [TOOL, '--spec-from', 'python', '--record', REC, '--hand', '1', '--action', '7',
      '--python', fake, '--mwcli', MW, '--out', path.join(d, 'out2'), '--deals', '3000'], { encoding: 'utf8', timeout: 120000 });
    assert.equal(r2.status, 1); const s2 = JSON.parse(fs.readFileSync(path.join(d, 'out2', 'summary.json'), 'utf8'));
    assert.ok(s2.problems.some((p) => /^Python 3 available: Python not installed/.test(p)), JSON.stringify(s2.problems));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
