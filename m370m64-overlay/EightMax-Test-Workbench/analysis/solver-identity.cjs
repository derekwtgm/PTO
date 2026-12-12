'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: identity of the bundled EightMax 5.35 solver (Node only, offline analysis).
 *
 * The identity is pinned twice: in the constants below AND in solvers/eightmax-5.35/IDENTITY.json. They must agree, otherwise
 * everything is refused (identity-record-mismatch). verify() hashes the program (streamed SHA-256) BEFORE it is ever started; a
 * program with an unknown hash is never run. Only then `mwcli --build-id` runs (through analysis/mwcli-bridge.cjs, short timeout)
 * and must print EightMaxBuild=2e68f567199245a4.
 *
 * locate(): Windows -> a user's extracted 5.35 folder (EightMax/mwcli.exe, same SHA-256) when given, else the bundled
 * solvers/eightmax-5.35/mwcli.exe. Other OS -> EIGHTMAX_M64_MWCLI (a Linux mwcli built from the 5.35 source, its own pinned
 * SHA-256; CI/development only, never bundled). locate() never uses a test program.
 * Every function returns an object (async ones resolve one) and never throws. */
const fs = require('node:fs'), path = require('node:path');
const MB = require('./mwcli-bridge.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const FOLDER = 'solvers/eightmax-5.35';
const IDENTITY_FILE = FOLDER + '/IDENTITY.json';
const ENV_LINUX = 'EIGHTMAX_M64_MWCLI';

const f = (p, bytes, sha256) => Object.freeze({ path: p, bytes, sha256 });
const PINNED = Object.freeze({
  name: 'EightMax', version: '5.35', build: '2e68f567199245a4', buildIdLine: 'EightMaxBuild=2e68f567199245a4',
  folder: FOLDER, identityFile: IDENTITY_FILE,
  archive: Object.freeze({ name: 'EightMax-Windows-5.35.zip', bytes: 103834382, sha256: '62a8789ae4afeecdd7bb9dd3f065a0494c75be374d51c2fa5f207d7d9bc75a21' }),
  repository: Object.freeze({ name: 'derekwtgm/pie', branch: 'ccr-41954eea-d8hzru', head: '391449c111c0ba7901674abf3d6a97929a2a6e02', buildCommit: 'c70092b' }),
  windowsMwcli: f('mwcli.exe', 4821504, '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841'),
  linuxMwcli: Object.freeze({ sha256: '28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58', bundled: false }),
  rollback51: Object.freeze({ path: 'native/mwcli.exe', version: '5.1', build: '7d08acc7eb4577ee', bytes: 2553344, sha256: 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72' }),
  notBundled: Object.freeze([
    f('EightMax/EightMax.exe', 7241728, '931d54a3d41527ce3b6d8bd8ef112b94a33c1f36d7a78b5cdf9a647098128452'),
    f('EightMax/eqtime.exe', 2967552, 'e848839deaf028368557eb69bd459a7e9ab3bd111981e7927469e063d97db525'),
    f('EightMax/gpustress.exe', 2819584, '67eaab9e58ef048ec17dc1dec0f71ef1752d22683aed6b934b6d65be07f70c2b'),
  ]),
  bundled: Object.freeze([
    f('mwcli.exe', 4821504, '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841'),
    f('web/lib_cards.js', 6993, '3596a30a64b6151a2207df7846565678cdcd5e8c1f45be489d8a8344a26f9ba4'),
    f('web/lib_charts.js', 137346, '807840ea7f3eff14b1075d271ea895aa226db31c766ea233030fbc30be73e319'),
    f('web/lib_charts6.js', 79037, '6359168c0d6c506114c2749f4f6ed1a1549379d7dfb6c44eea95ef7f8a069705'),
    f('web/lib_deep.js', 52379, '933fcf5342cd0cae6033e70946f8d8238a03001ebaa6ff170f4ed287ffd84374'),
    f('web/lib_deeplib.js', 263384, '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'),
    f('web/lib_deeplib519.js', 636894, '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'),
    f('web/lib_deeplib520.js', 200189, '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'),
    f('web/lib_deeplib528.js', 202689, '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928'),
    f('web/lib_deeplib531.js', 34099, '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772'),
    f('web/lib_deeplib535.js', 34993, 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697'),
    f('web/lib_deeplib6.js', 135560, '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'),
    f('web/lib_eqdata.js', 76803, '262739adae5c9b729a3ee4e06f32fc7d25e97619cae988dce06a7eb5fad1ac5f'),
    f('web/lib_icm.js', 19226, '70188196e231565e8e6bc07929da39c390354600ee90a3ec7b8d08becadc21c7'),
    f('web/lib_pots.js', 6070, '0960700b71c9c906a6cf5cbde47eeda12c8eb521bc1a02ea3363a39585a4dd9b'),
    f('web/lib_pushfold.js', 19069, '5bcbadf3ccab23523a0f35e6b1a3cbfe9e554041761f32295e0bbc8a62168191'),
  ]),
  recordFiles: Object.freeze(['IDENTITY.json', 'README.txt']),
});

const CODES = Object.freeze({
  recordMissing: 'identity-record-missing', recordMismatch: 'identity-record-mismatch', notAvailable: 'solver-not-available',
  programMissing: 'solver-program-missing', shaMismatch: 'solver-sha256-mismatch', buildMismatch: 'solver-build-mismatch',
  notRunnable: 'solver-not-runnable-here', bundledMismatch: 'bundled-file-mismatch',
});
const no = (code, message, extra) => Object.assign({ ok: false, code, message }, extra || {});

/** Reads IDENTITY.json and cross-checks it with the pinned constants. {ok, record, problems[]} | {ok:false, code, problems[]}. */
function readIdentityRecord(opts) {
  const root = path.resolve((opts && opts.root) || APP_ROOT), file = path.join(root, IDENTITY_FILE);
  let rec;
  try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return no(CODES.recordMissing, 'Cannot read ' + IDENTITY_FILE + ': ' + e.message, { file, problems: [e.message] }); }
  const p = crossCheck(rec);
  return p.length ? no(CODES.recordMismatch, 'IDENTITY.json does not match the pinned identity: ' + p.slice(0, 4).join('; '), { file, problems: p }) : { ok: true, file, record: rec, problems: [] };
}

/** Problems between a parsed IDENTITY.json and PINNED (empty = identical where it matters). */
function crossCheck(rec) {
  const p = [], P = PINNED, eq = (label, a, b) => { if (a !== b) p.push(label + ': ' + JSON.stringify(a) + ' != pinned ' + JSON.stringify(b)); };
  if (!rec || typeof rec !== 'object') return ['the record is not an object'];
  eq('format', rec.format, 'eightmax-workbench-solver-identity'); eq('formatVersion', rec.formatVersion, 1);
  eq('version', rec.version, P.version); eq('build', rec.build, P.build);
  const s = rec.solver || {}; eq('solver.version', s.version, P.version); eq('solver.build', s.build, P.build); eq('solver.buildIdLine', s.buildIdLine, P.buildIdLine);
  eq('sourceFingerprint.build', (rec.sourceFingerprint || {}).build, P.build);
  const a = rec.archive || {}; eq('archive.name', a.name, P.archive.name); eq('archive.bytes', a.bytes, P.archive.bytes); eq('archive.sha256', a.sha256, P.archive.sha256);
  const r = rec.repository || {}; eq('repository.name', r.name, P.repository.name); eq('repository.branch', r.branch, P.repository.branch); eq('repository.head', r.head, P.repository.head); eq('repository.buildCommit', r.buildCommit, P.repository.buildCommit);
  eq('linuxReproducibleBuild.sha256', (rec.linuxReproducibleBuild || {}).sha256, P.linuxMwcli.sha256);
  eq('linuxReproducibleBuild.bundled', (rec.linuxReproducibleBuild || {}).bundled, false);
  const rb = rec.rollback || {}; eq('rollback.path', rb.path, P.rollback51.path); eq('rollback.sha256', rb.sha256, P.rollback51.sha256); eq('rollback.bytes', rb.bytes, P.rollback51.bytes);
  const b = Array.isArray(rec.bundledFiles) ? rec.bundledFiles : [];
  if (b.length !== P.bundled.length) p.push('bundledFiles has ' + b.length + ' files, pinned ' + P.bundled.length);
  for (const pf of P.bundled) {
    const x = b.find((y) => y && y.path === pf.path);
    if (!x) { p.push('bundled ' + pf.path + ' missing from the record'); continue; }
    eq('bundled ' + pf.path + ' sha256', x.sha256, pf.sha256); eq('bundled ' + pf.path + ' bytes', x.bytes, pf.bytes);
  }
  const nb = Array.isArray(rec.notBundled) ? rec.notBundled : [];
  for (const pf of P.notBundled) {
    const x = nb.find((y) => y && y.path === pf.path);
    if (!x) p.push('notBundled ' + pf.path + ' missing from the record'); else eq('notBundled ' + pf.path + ' sha256', x.sha256, pf.sha256);
  }
  return p;
}

/** Hashes every bundled file and compares with PINNED (and the record). Resolves {ok, files[], problems[], ms}. */
async function checkBundledFiles(opts) {
  const t0 = Date.now(), root = path.resolve((opts && opts.root) || APP_ROOT), files = [], problems = [];
  try {
    const rec = readIdentityRecord({ root });
    if (!rec.ok) problems.push(rec.code + ': ' + rec.message);
    for (const pf of PINNED.bundled) {
      const file = path.join(root, FOLDER, pf.path), h = await MB.sha256File(file);
      const ok = h.ok && h.sha256 === pf.sha256 && h.bytes === pf.bytes;
      files.push({ path: FOLDER + '/' + pf.path, bytes: h.ok ? h.bytes : null, sha256: h.ok ? h.sha256 : null, expectedSha256: pf.sha256, expectedBytes: pf.bytes, ok });
      if (!ok) problems.push(FOLDER + '/' + pf.path + (h.ok ? ' has SHA-256 ' + h.sha256 + ' (' + h.bytes + ' bytes)' : ' is missing'));
    }
  } catch (e) { problems.push('check failed: ' + e.message); }
  return problems.length ? { ok: false, code: CODES.bundledMismatch, files, problems, ms: Date.now() - t0 } : { ok: true, files, problems, ms: Date.now() - t0 };
}

function isFile(p) { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }

/** Where the 5.35 mwcli is. opts: {root, env, platform, userFolder}. {ok, program, kind, expectedSha256, source} | {ok:false, code, message}. */
function locate(opts) {
  try {
    const o = opts || {}, root = path.resolve(o.root || APP_ROOT), env = o.env || process.env, platform = o.platform || process.platform;
    if (o.userFolder !== undefined && o.userFolder !== null) {
      if (typeof o.userFolder !== 'string' || !path.isAbsolute(o.userFolder)) return no(CODES.notAvailable, 'The EightMax 5.35 folder must be an absolute path');
      const c = [path.join(o.userFolder, 'EightMax', 'mwcli.exe'), path.join(o.userFolder, 'mwcli.exe')].find(isFile);
      if (!c) return no(CODES.notAvailable, 'No EightMax/mwcli.exe in ' + o.userFolder);
      return { ok: true, program: c, kind: 'external-5.35-folder', expectedSha256: PINNED.windowsMwcli.sha256, runnable: platform === 'win32', source: 'user folder' };
    }
    if (platform === 'win32') {
      const p = path.join(root, FOLDER, 'mwcli.exe');
      if (!isFile(p)) return no(CODES.notAvailable, 'The bundled ' + FOLDER + '/mwcli.exe is missing');
      return { ok: true, program: p, kind: 'bundled-windows', expectedSha256: PINNED.windowsMwcli.sha256, runnable: true, source: 'bundled' };
    }
    const lp = env[ENV_LINUX];
    if (!lp) return no(CODES.notAvailable, 'No runnable EightMax 5.35 mwcli on ' + platform + ': the bundled mwcli.exe is a Windows program; set ' + ENV_LINUX + ' to a Linux mwcli built from the 5.35 source (SHA-256 ' + PINNED.linuxMwcli.sha256 + ')');
    if (!path.isAbsolute(lp)) return no(CODES.notAvailable, ENV_LINUX + ' must be an absolute path');
    if (!isFile(lp)) return no(CODES.notAvailable, ENV_LINUX + ' does not name a file: ' + lp);
    return { ok: true, program: lp, kind: 'linux-reproducible-build', expectedSha256: PINNED.linuxMwcli.sha256, runnable: true, source: ENV_LINUX };
  } catch (e) { return no(CODES.notAvailable, 'locate failed: ' + e.message); }
}

/** verify(program, opts) -> Promise<{ok, identityVerified, program, kind, sha256, bytes, build, buildIdLine, version, checks, ms, code?, message?}>.
 *  program: an absolute path or a locate() result. opts: {root, platform, timeoutMs (build-id, default 10000)}.
 *  Tests only: {testProgram:true, expectedSha256, runner, programArgsPrefix, env} verifies a fake; its identityVerified is always false. */
async function verify(program, opts) {
  const t0 = Date.now(), o = opts || {}, platform = o.platform || process.platform;
  const prog = program && typeof program === 'object' ? program.program : program;
  const checks = { record: 'not-run', sha256: 'not-run', buildId: 'not-run' }, ms = { sha256: null, buildId: null, total: null };
  const done = (r) => { ms.total = Date.now() - t0; return Object.assign({ ok: false, identityVerified: false, program: prog || null, version: PINNED.version, expected: { build: PINNED.build }, checks, ms }, r); };
  try {
    const rec = readIdentityRecord({ root: o.root });
    if (!rec.ok) { checks.record = 'failed'; return done({ code: rec.code, message: rec.message, problems: rec.problems }); }
    checks.record = 'ok';
    if (typeof prog !== 'string' || !path.isAbsolute(prog)) return done({ code: CODES.programMissing, message: 'The solver program must be an absolute path' });
    if (!isFile(prog)) return done({ code: CODES.programMissing, message: 'No solver program at ' + prog });
    const t1 = Date.now(), h = await MB.sha256File(prog); ms.sha256 = Date.now() - t1;
    if (!h.ok) { checks.sha256 = 'failed'; return done({ code: CODES.programMissing, message: 'Cannot read ' + prog + ': ' + h.message }); }
    let kind = null, expectedSha256 = null;
    if (o.testProgram === true) { kind = 'test'; expectedSha256 = o.expectedSha256; }
    else if (h.sha256 === PINNED.windowsMwcli.sha256 && h.bytes === PINNED.windowsMwcli.bytes) { kind = 'windows-5.35'; expectedSha256 = h.sha256; }
    else if (h.sha256 === PINNED.linuxMwcli.sha256) { kind = 'linux-5.35'; expectedSha256 = h.sha256; }
    const base = { sha256: h.sha256, bytes: h.bytes, kind };
    if (!expectedSha256 || h.sha256 !== expectedSha256) {
      checks.sha256 = 'failed';
      return done(Object.assign(base, { code: CODES.shaMismatch, message: 'Refused: ' + prog + ' has SHA-256 ' + h.sha256 + ', which is not the pinned EightMax 5.35 mwcli (' + PINNED.windowsMwcli.sha256 + ' Windows, ' + PINNED.linuxMwcli.sha256 + ' Linux); it was not started' }));
    }
    checks.sha256 = 'ok';
    if (kind === 'windows-5.35' && platform !== 'win32') return done(Object.assign(base, { code: CODES.notRunnable, message: 'The file is the pinned Windows mwcli.exe; it cannot run on ' + platform + ' (build id not checked)' }));
    const bridge = MB.create(o.testProgram === true ? { program: prog, runner: o.runner, programArgsPrefix: o.programArgsPrefix, env: o.env } : { program: prog });
    const b = await bridge.buildId({ timeoutMs: o.timeoutMs || 10000 }); ms.buildId = b.ms;
    if (!b.ok) { checks.buildId = 'failed'; return done(Object.assign(base, { code: b.code, message: 'mwcli --build-id failed: ' + b.message })); }
    if (b.build !== PINNED.build) { checks.buildId = 'failed'; return done(Object.assign(base, { build: b.build, buildIdLine: b.buildIdLine, code: CODES.buildMismatch, message: 'Refused: build ' + b.build + ' is not the pinned EightMax 5.35 build ' + PINNED.build })); }
    checks.buildId = 'ok';
    return done(Object.assign(base, { ok: true, identityVerified: kind !== 'test', build: b.build, buildIdLine: b.buildIdLine, testProgram: kind === 'test' }));
  } catch (e) { return done({ code: CODES.programMissing, message: 'verify failed: ' + e.message }); }
}

/** The program as it may appear in a result that is exported or shared: relative to the application folder with '/'
 *  (e.g. solvers/eightmax-5.35/mwcli.exe), or, for a program outside it, only its file name after '<outside the application folder>/'.
 *  An absolute path would put the user's folder names (often their user name) into every exported result. */
function displayProgram(p, root) {
  if (!p) return null;
  const base = path.resolve(root || APP_ROOT), abs = path.resolve(String(p)), rel = path.relative(base, abs);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
  return '<outside the application folder>/' + path.basename(abs);
}

/** Short identity summary for results (solver block of the analysis result). The program path is shown app-relative (displayProgram). */
function summary(v, root) {
  return Object.freeze({ name: PINNED.name, version: PINNED.version, build: PINNED.build, program: displayProgram(v && v.program, root), programSha256: v && v.sha256 || null,
    kind: v && v.kind || null, identityVerified: !!(v && v.identityVerified) });
}

module.exports = Object.freeze({ PINNED, CODES, FOLDER, IDENTITY_FILE, ENV_LINUX, APP_ROOT, readIdentityRecord, crossCheck, checkBundledFiles, locate, verify, summary, displayProgram });
