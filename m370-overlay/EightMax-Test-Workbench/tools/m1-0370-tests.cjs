'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 1 - the test runner behind RUN-0370-MILESTONE1-TESTS.cmd (also runs on Linux for CI).
 *
 *   node tools/m1-0370-tests.cjs --mode startup|architecture|positions|compat|all [--out <results root>]
 *
 *   startup       simple startup verification: the application files and their SHA-256 (tools/release-integrity.cjs), the bundled
 *                 Node.js, every 0.37.0 module loads and validates its defaults, the dashboard page embeds the Game format panel, and
 *                 EightMax 5.24 is absent and not needed. About 1 minute. No window opens; the mouse does not move.
 *   architecture  the complete Milestone 1 architecture test: every tests/*-0370m1.test.cjs suite. About 1 minute.
 *   positions     configuration and position-mapping tests only. Under a minute.
 *   compat        backward compatibility: the Milestone 4.0 Node regression suites of the areas Milestone 1 touches or depends on (hand
 *                 ledger and tracking, tournament seats, solver mapping, simulator decisions, scheduler, recognition check, release
 *                 consistency). About 2-5 minutes. No window opens; the mouse does not move.
 *   all           startup + architecture + compat (positions is part of architecture).
 *
 * Results go OUTSIDE the application folder (default %LOCALAPPDATA%\EightMax-Test-Workbench\TestResults on Windows, the OS temp folder
 * elsewhere): a folder Milestone0.37.0-M1-<date>-<time>-<mode> with SUMMARY.txt (plain language), results.json, one TAP file per suite,
 * environment.txt, and a diagnostic ZIP beside them - written also when a test fails or the runner itself fails.
 * Exit codes: 0 PASS, 1 FAIL, 2 runner error.
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process'), zlib = require('node:zlib');

const APP = path.resolve(__dirname, '..');
const ARCH = ['tests/game-format-0370m1.test.cjs', 'tests/positions-0370m1.test.cjs', 'tests/game-state-0370m1.test.cjs', 'tests/engine-separation-0370m1.test.cjs', 'tests/release-0370m1.test.cjs'];
const POS = ['tests/game-format-0370m1.test.cjs', 'tests/positions-0370m1.test.cjs'];
const COMPAT = ['tests/hand-ledger.test.cjs', 'tests/hand-state.test.cjs', 'tests/hand-tracker.test.cjs', 'tests/tournament-0362m3.test.cjs', 'tests/seats-027.test.cjs', 'tests/seat-states-029.test.cjs',
  'tests/settlement.test.cjs', 'tests/round.test.cjs', 'tests/full-hand.test.cjs', 'tests/solver-service.test.cjs', 'tests/solver-tree.test.cjs', 'tests/multitable.test.cjs', 'tests/simulator-decision-036.test.cjs',
  'tests/fixture-dealer-0362m40.test.cjs', 'tests/scheduler-0362m40.test.cjs', 'tests/recognition-check-0362m40.test.cjs', 'tests/negative-0362m3.test.cjs', 'tests/release-consistency.test.cjs', 'tests/release-0362m40.test.cjs'];
const MODES = { startup: ['startup'], architecture: ['architecture'], positions: ['positions'], compat: ['compat'], all: ['startup', 'architecture', 'compat'] };

function args() {
  const a = process.argv.slice(2), o = { mode: 'all', out: null };
  for (let i = 0; i < a.length; i++) { if (a[i] === '--mode') o.mode = a[++i]; else if (a[i] === '--out') o.out = a[++i]; else if (a[i] === '--app') o.app = a[++i]; }
  if (!MODES[o.mode]) { console.error('Unknown mode ' + o.mode + ' (startup, architecture, positions, compat, all)'); process.exit(2); }
  return o;
}

function stampNow() { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }
function defaultRoot() { return process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'EightMax-Test-Workbench', 'TestResults') : path.join(os.tmpdir(), 'EightMax-Test-Workbench', 'TestResults'); }

/** The suites run as top-level node --test processes: NODE_TEST_CONTEXT (set when this runner itself runs under node --test, even when empty)
 *  would make the child skip its files, so it is removed. */
function childEnv() { const e = { ...process.env, NODE_OPTIONS: '' }; delete e.NODE_TEST_CONTEXT; return e; }

/** Run one node --test suite; returns { file, pass, fail, skipped, tests, exitCode, seconds, tap }. */
function runSuite(file, dir) {
  const t0 = Date.now(), name = path.basename(file).replace(/\.test\.cjs$/, '');
  const r = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-timeout=600000', file], { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20, env: childEnv() });
  const tap = (r.stdout || '') + (r.stderr ? '\n# stderr\n' + r.stderr.split('\n').map((l) => '# ' + l).join('\n') : '');
  fs.writeFileSync(path.join(dir, 'tap-' + name + '.tap'), tap);
  const num = (k) => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(r.stdout || ''); return m ? Number(m[1]) : null; };
  const failed = [...(r.stdout || '').matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
  return { file, tests: num('tests'), pass: num('pass'), fail: num('fail'), skipped: num('skipped'), cancelled: num('cancelled'), exitCode: r.status, error: r.error ? String(r.error) : null, seconds: (Date.now() - t0) / 1000, failedTests: failed };
}

function startupChecks() {
  const checks = [], check = (name, fn) => { try { const d = fn(); checks.push({ name, ok: true, detail: d || '' }); } catch (e) { checks.push({ name, ok: false, detail: e.message }); } };
  const must = (x, m) => { if (!x) throw new Error(m); };
  check('application files present', () => { const need = ['START.html', 'dashboard.html', 'SHA256SUMS.txt', 'release-integrity-policy.json', 'release-0370-m1.json', 'src/game-format.js', 'src/seat-model.js', 'src/position-map.js', 'src/game-state.js', 'src/engine-adapter.js', 'src/game-format-ui.js', 'native/mwcli.exe']; const miss = need.filter((f) => !fs.existsSync(path.join(APP, f))); must(!miss.length, 'missing: ' + miss.join(', ')); return need.length + ' files'; });
  check('package integrity (SHA256SUMS.txt, tools/release-integrity.cjs)', () => { const r = cp.spawnSync(process.execPath, [path.join(APP, 'tools', 'release-integrity.cjs'), '--root', APP], { encoding: 'utf8' }); must(r.status === 0, 'release-integrity exit ' + r.status + ': ' + (r.stdout || r.stderr || '').trim().split('\n').slice(0, 3).join(' | ')); return (r.stdout || '').trim().split('\n')[0]; });
  check('bundled Node.js runtime', () => { const n = path.join(APP, 'runtime', 'node', 'node.exe'); must(fs.existsSync(n), 'runtime\\node\\node.exe missing'); return 'this run uses ' + process.execPath + ' (Node ' + process.version + ')'; });
  check('0.37.0 modules load and their defaults validate', () => {
    const GF = require(path.join(APP, 'src/game-format.js')), PM = require(path.join(APP, 'src/position-map.js')), SM = require(path.join(APP, 'src/seat-model.js')), GS = require(path.join(APP, 'src/game-state.js')), EA = require(path.join(APP, 'src/engine-adapter.js')), LG = require(path.join(APP, 'src/hand-ledger.js'));
    const out = [];
    for (const id of GF.FORMAT_IDS) {
      const c = GF.defaults(id), v = GF.validate(c); must(v.ok, id + ': ' + (v.errors[0] || {}).message);
      const asg = PM.assign(SM.fromFormat(c), c.dealerSeat); must(asg.positionOf[asg.bbSeat] === 'BB', id + ': big blind label');
      const L = new LG.HandLedger({ seats: c.maxSeats, button: 0, stacks: c.seats.map((s) => s.stack), sb: c.blinds.small, bb: c.blinds.big, ante: c.ante.amount });
      const st = GS.fromLedger(L, c, { tableId: 'startup', handId: 1, revision: 0 }); must(GS.validate(st, c).ok, id + ': opening state');
      out.push(id + ' pot ' + v.derived.startingPotBB + ' BB');
    }
    must(GF.startingPot(GF.defaults('tournament-8max')) === 230 && GF.startingPot(GF.defaults('tournament-6max')) === 210, 'starting pots 2.3 / 2.1 BB');
    must(EA.NATIVE_DECISION_EXECUTION === false, 'native decision execution must be disabled');
    return out.join('; ');
  });
  check('dashboard embeds the Game format panel (START.html)', () => { const h = fs.readFileSync(path.join(APP, 'START.html'), 'utf8'); for (const id of ['gf-nav', 'gf-panel', 'gf-format', 'gf-badges']) must(h.includes('id="' + id + '"'), id + ' missing'); must(h.includes('WorkbenchGameFormat') && h.includes('WorkbenchEngineAdapters'), 'modules not embedded'); return 'panel present'; });
  check('EightMax 5.24 absent and not needed; EightMax 5.1 unchanged', () => {
    const rel = JSON.parse(fs.readFileSync(path.join(APP, 'release-0370-m1.json'), 'utf8')); must(rel.eightMax524.shipped === false && rel.eightMax524.connected === false, 'release record');
    const h = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(APP, 'native', 'mwcli.exe'))).digest('hex'); must(h === 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72', 'native/mwcli.exe changed');
    return 'EightMax 5.1 build 7d08acc7eb4577ee byte-identical; 5.24 not shipped, not connected';
  });
  return checks;
}

// ---------- a small ZIP writer (deflate, CRC-32 from zlib) so the diagnostic ZIP needs no external tool ----------
function crc32(buf) { if (zlib.crc32) return zlib.crc32(buf) >>> 0; let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function writeZip(zipPath, dir) {
  const files = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()), parts = [], central = []; let off = 0;
  for (const f of files) {
    const data = fs.readFileSync(path.join(dir, f)), comp = zlib.deflateRawSync(data, { level: 9 }), name = Buffer.from(path.basename(dir) + '/' + f, 'utf8'), crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    parts.push(h, name, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, name); off += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  fs.writeFileSync(zipPath, Buffer.concat([...parts, cd, e]));
}

function main() {
  const o = args(); const root = o.out || defaultRoot();
  const dir = path.join(root, 'Milestone0.37.0-M1-' + stampNow() + '-' + o.mode); fs.mkdirSync(dir, { recursive: true });
  const rel = path.relative(APP, dir); if (!rel.startsWith('..') && !path.isAbsolute(rel)) { console.error('Refusing to write results inside the application folder: ' + dir); process.exit(2); }
  const res = { format: 'eightmax-0370m1-test-results', version: 1, release: '0.37.0 Milestone 1', mode: o.mode, started: new Date().toISOString(), app: APP, platform: process.platform + ' ' + os.release() + ' ' + process.arch, node: process.version, cpus: os.cpus().length, memoryGiB: +(os.totalmem() / 2 ** 30).toFixed(1), parts: {} };
  fs.writeFileSync(path.join(dir, 'environment.txt'), ['application ' + APP, 'platform ' + res.platform, 'node ' + process.execPath + ' ' + process.version, 'cpus ' + res.cpus + ' (' + (os.cpus()[0] || {}).model + ')', 'memory ' + res.memoryGiB + ' GiB', 'started ' + res.started].join('\n') + '\n');
  const log = (t) => { process.stdout.write(t + '\n'); fs.appendFileSync(path.join(dir, 'progress.log'), new Date().toISOString() + ' ' + t + '\n'); };
  let runnerError = null;
  try {
    for (const part of MODES[o.mode]) {
      if (part === 'startup') {
        log('[startup] Simple startup verification ...');
        const c = startupChecks(); res.parts.startup = { ok: c.every((x) => x.ok), checks: c };
        for (const x of c) log('  ' + (x.ok ? 'PASS ' : 'FAIL ') + x.name + (x.detail ? ' - ' + x.detail : ''));
      } else {
        const list = part === 'architecture' ? ARCH : part === 'positions' ? POS : COMPAT, label = { architecture: 'Milestone 1 architecture test', positions: 'Configuration and position-mapping test', compat: 'Backward-compatibility regression (Milestone 4.0 suites)' }[part];
        log('[' + part + '] ' + label + ': ' + list.length + ' suites');
        const suites = [];
        list.forEach((f, i) => {
          if (!fs.existsSync(path.join(APP, f))) { suites.push({ file: f, missing: true, fail: 1 }); log('  (' + (i + 1) + '/' + list.length + ') MISSING ' + f); return; }
          log('  (' + (i + 1) + '/' + list.length + ') ' + f + ' ...');
          const r = runSuite(f, dir); suites.push(r);
          log('      ' + (r.fail === 0 && r.exitCode === 0 ? 'PASS' : 'FAIL') + '  ' + r.pass + ' passed, ' + r.fail + ' failed, ' + r.skipped + ' skipped (' + r.seconds.toFixed(1) + ' s)' + (r.failedTests.length ? '\n      failed: ' + r.failedTests.join('\n              ') : ''));
        });
        const sum = (k) => suites.reduce((a, s) => a + (s[k] || 0), 0);
        res.parts[part] = { ok: suites.every((s) => !s.missing && s.fail === 0 && s.exitCode === 0), suites, tests: sum('tests'), pass: sum('pass'), fail: sum('fail'), skipped: sum('skipped') };
      }
    }
  } catch (e) { runnerError = e.stack || String(e); log('RUNNER ERROR: ' + runnerError); }
  res.finished = new Date().toISOString(); res.runnerError = runnerError;
  res.result = runnerError ? 'ERROR' : Object.values(res.parts).every((p) => p.ok) ? 'PASS' : 'FAIL';
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(res, null, 1) + '\n');
  const lines = ['EightMax Test Workbench 0.37.0 Milestone 1 - test results (' + o.mode + ')', '', 'RESULT: ' + res.result, ''];
  for (const [k, p] of Object.entries(res.parts)) {
    if (k === 'startup') { lines.push('Startup verification: ' + (p.ok ? 'PASS' : 'FAIL')); for (const c of p.checks) lines.push('  ' + (c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ': ' + c.detail)); }
    else { lines.push(k + ': ' + (p.ok ? 'PASS' : 'FAIL') + ' - ' + p.pass + ' passed, ' + p.fail + ' failed, ' + p.skipped + ' skipped in ' + p.suites.length + ' suites'); for (const s of p.suites.filter((x) => x.missing || x.fail || x.exitCode)) lines.push('  FAILED ' + s.file + (s.failedTests ? ': ' + s.failedTests.join('; ') : ' (missing)')); }
    lines.push('');
  }
  if (runnerError) lines.push('The test runner itself failed: ' + runnerError.split('\n')[0], '');
  lines.push('What this tested: the 0.37.0 game-format architecture (formats, seats, positions, game states, engine separation) and the Milestone 4.0', 'regression suites of the areas it touches. No window was opened and the mouse was not moved. Results folder:', '  ' + dir);
  fs.writeFileSync(path.join(dir, 'SUMMARY.txt'), lines.join('\r\n') + '\r\n');
  const zip = dir + '.zip'; try { writeZip(zip, dir); log('Diagnostic ZIP: ' + zip); } catch (e) { log('The diagnostic ZIP could not be written: ' + e.message); }
  fs.writeFileSync(path.join(root, 'last-0370m1-run.txt'), dir + '\r\n' + zip + '\r\n' + res.result + '\r\n');
  log('RESULT: ' + res.result);
  process.exit(res.result === 'PASS' ? 0 : res.result === 'FAIL' ? 1 : 2);
}

if (require.main === module) main();
module.exports = { ARCH, POS, COMPAT, MODES, writeZip, startupChecks };
