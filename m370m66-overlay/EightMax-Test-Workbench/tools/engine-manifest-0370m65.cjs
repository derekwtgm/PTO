'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5: writes an engine manifest (ENGINE-MANIFEST.json, design 2.3) for an engine folder.
 *
 *   node tools/engine-manifest-0370m65.cjs <folder> --engine-id ID --version V [--program mwcli.exe] [--platform windows-x64]
 *        [--build HEX16] [--api-version 1.0.0|null] [--result-compatible-with B1,B2] [--source-json FILE] [--source-note TEXT]
 *        [--files-relative-to folder|application --file REL ...] [--root APP] [--out FILE | --stdout] [--no-run] [--json]
 *        [--workbench 0.37.0-m6.6]   (createdBy.workbench; default 0.37.0-m6.5, the stamp of the bundled manifests - 0.37.0 M6.6 fix pass)
 *        [--check-embedded-build]    (0.37.0 M6.6 package H review finding 8, opt-in: a program that is NOT started here - e.g. a Windows
 *                                    mwcli.exe on Linux - is scanned for the string EightMaxBuild=<hex16> the engine embeds; one distinct
 *                                    id equal to --build is recorded in source.buildEmbeddedCheck, a different or ambiguous id is refused
 *                                    build-mismatch, none found is refused build-not-embedded; the API version cannot be read statically)
 *
 * files: every file under <folder> (sorted, '/' paths, the manifest itself excluded; links refused), each with bytes and SHA-256; or, with
 *        --files-relative-to application, exactly the --file paths relative to the application folder (the 5.1 rollback: native/mwcli.exe
 *        stays where it is, byte-identical).
 * build: read by running `program --build-id` through analysis/mwcli-bridge.cjs when the program runs on this computer (the manifest
 *        platform is this platform); otherwise --build is required. Both given: they must agree.
 * apiVersion: from `--capabilities` when the program runs here and answers it (resultCompatibleWith then defaults to its list), else
 *        --api-version (null for a legacy engine without --capabilities).
 * resultCompatibleWith: --result-compatible-with, else the list --capabilities printed here; an API engine (apiVersion not null) whose
 *        list was not read here needs --result-compatible-with (refused rcw-required: the manager compares it with --capabilities).
 * Exit codes: 0 written, 1 refused (a check failed, rcw-required), 2 usage. The manifest has no time stamp: the same folder gives the same bytes. */
const fs = require('node:fs'), path = require('node:path');
const MB = require('../analysis/mwcli-bridge.cjs'), EM = require('../analysis/engine-manager.cjs');

const TOOL = 'tools/engine-manifest-0370m65.cjs';
const no = (code, message, extra) => Object.assign({ ok: false, code, message }, extra || {});

function listFiles(folder) {
  const out = [], problems = [];
  const walk = (rel) => {
    const abs = rel ? path.join(folder, ...rel.split('/')) : folder;
    for (const e of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const p = rel ? rel + '/' + e.name : e.name;
      if (e.isSymbolicLink()) problems.push(p + ' is a link (refused)');
      else if (e.isDirectory()) walk(p);
      else if (e.isFile() && p !== EM.MANIFEST_FILE) out.push(p);
    }
  };
  walk('');
  return { files: out, problems };
}

/** makeManifest(folder, opts) -> Promise<{ok, manifest, text, buildSource, apiSource, problems} | {ok:false, code, message}>. Never rejects. */
async function makeManifest(folder, opts) {
  try {
    const o = opts || {}, root = path.resolve(o.root || EM.APP_ROOT), host = EM.hostPlatform(o.hostPlatform, o.hostArch);
    if (typeof folder !== 'string' || !path.isAbsolute(folder) || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return no('bad-folder', 'The engine folder must be an existing absolute directory');
    const rel = o.filesRelativeTo || 'folder';
    if (rel !== 'folder' && rel !== 'application') return no('usage', '--files-relative-to must be folder or application');
    const base = rel === 'application' ? root : path.resolve(folder);
    let names;
    if (rel === 'application') {
      names = (o.files || []).slice();
      if (!names.length) return no('usage', '--files-relative-to application needs --file paths');
    } else {
      const l = listFiles(path.resolve(folder)); if (l.problems.length) return no('bad-folder', l.problems.join('; '));
      names = l.files.filter((f) => !(o.exclude || []).includes(f));
    }
    const files = [];
    for (const n of names) {
      if (!EM.safeRel(n)) return no('bad-path', 'Not a safe relative path: ' + n);
      const h = await MB.sha256File(path.join(base, ...n.split('/')));
      if (!h.ok) return no('bad-path', 'Cannot read ' + n + ': ' + h.message);
      files.push({ path: n, sha256: h.sha256, bytes: h.bytes });
    }
    const program = o.program || 'mwcli.exe', platform = o.platform || 'windows-x64';
    if (!files.some((f) => f.path === program)) return no('bad-program', 'The program ' + program + ' is not among the files');
    const programAbs = path.join(base, ...program.split('/'));
    const runnable = o.run !== false && platform === host;
    let build = o.build || null, buildSource = build ? 'given (--build)' : null, apiVersion = o.apiVersion, apiSource = apiVersion !== undefined ? 'given (--api-version)' : null;
    let rcw = Array.isArray(o.resultCompatibleWith) ? o.resultCompatibleWith.slice() : null, caps = null;
    const runLog = [];
    let embedded = null;
    if (runnable) {
      const b = MB.create({ program: programAbs, env: o.childEnv || {}, appRoot: root });
      const bi = await b.buildId({ timeoutMs: o.timeoutMs || 10000 });
      if (!bi.ok) return no('build-id-failed', 'The program runs on this platform but --build-id failed: ' + bi.code + ' ' + bi.message);
      if (build && build !== bi.build) return no('build-mismatch', '--build ' + build + ' but the program prints ' + bi.build);
      build = bi.build; buildSource = 'program --build-id (' + bi.buildIdLine + ')'; runLog.push('--build-id: ' + bi.buildIdLine);
      if (apiVersion === undefined) {
        if (EM.LEGACY_PROFILES[build]) { apiVersion = null; apiSource = 'known legacy build ' + build + ' (no --capabilities)'; }
        else {
          const c = await b.capabilities({ timeoutMs: o.timeoutMs || 10000 });
          if (!c.ok) return no('capabilities-failed', 'The program runs here but --capabilities failed (' + c.code + ': ' + c.message + '); give --api-version');
          caps = c.info; apiVersion = caps.apiVersion; apiSource = 'program --capabilities'; runLog.push('--capabilities: apiVersion ' + caps.apiVersion + ', version ' + caps.version);
          if (caps.build !== build) return no('capabilities-mismatch', '--capabilities build ' + caps.build + ' != --build-id ' + build);
          if (caps.version !== o.engineVersion) return no('capabilities-mismatch', '--capabilities version ' + caps.version + ' != --version ' + o.engineVersion);
          if (caps.platform !== platform) return no('capabilities-mismatch', '--capabilities platform ' + caps.platform + ' != --platform ' + platform);
          if (rcw === null) rcw = caps.resultCompatibleWith.slice();
        }
      }
    } else {
      if (!build) return no('build-required', 'The program does not run on this computer (' + platform + ' on ' + host + (o.run === false ? ', --no-run' : '') + '): give --build');
      if (apiVersion === undefined) return no('api-required', 'The program does not run on this computer: give --api-version (null for a legacy engine)');
      // host-independent wording: the same folder and arguments give the same manifest bytes on every computer
      buildSource = buildSource + ': the program was not started by the tool'; runLog.push('not started: ' + (o.run === false ? '--no-run' : platform + ' program on ' + host));
      if (o.checkEmbeddedBuild) {
        const ids = [...new Set([...fs.readFileSync(programAbs).toString('latin1').matchAll(/EightMaxBuild=([0-9a-f]{16})(?![0-9a-f])/g)].map((m) => m[1]))];
        if (!ids.length) return no('build-not-embedded', 'The program file holds no EightMaxBuild=<hex16> string (--check-embedded-build)');
        if (ids.length !== 1 || ids[0] !== build) return no('build-mismatch', '--build ' + build + ' but the program file embeds EightMaxBuild=' + ids.join(', '));
        embedded = 'the program file embeds exactly one build string, EightMaxBuild=' + build + ' (static check, --check-embedded-build; the program was not started; the API version is not checked statically)';
        runLog.push('embedded: EightMaxBuild=' + build);
      }
    }
    // an API engine (apiVersion not null) is accepted by the manager only when its --capabilities resultCompatibleWith equals the manifest
    // exactly: when it was not read from the program here, it must be given (never written as [] silently, e.g. a Windows engine on Linux)
    if (apiVersion !== null && apiVersion !== undefined && rcw === null) return no('rcw-required', 'resultCompatibleWith was not read from the program (' + (runnable ? '--api-version given' : 'the program does not run here') + '): give --result-compatible-with B1,B2 (exactly the list its --capabilities prints; an empty value for none)');
    const manifest = { format: EM.FORMATS.manifest, version: 1, engineId: o.engineId, engineVersion: o.engineVersion, build, apiVersion: apiVersion === undefined ? null : apiVersion,
      program, platform };
    if (rel === 'application') manifest.filesRelativeTo = 'application';
    Object.assign(manifest, { files, resultCompatibleWith: rcw || [], source: Object.assign({ buildIdFrom: buildSource }, embedded ? { buildEmbeddedCheck: embedded } : {}, { apiVersionFrom: apiSource }, o.source || {}), createdBy: { tool: TOOL, workbench: o.workbench || '0.37.0-m6.5' } });   // 0.37.0 M6.6 fix pass (review m7): --workbench names the Workbench that makes the manifest (a 5.37 manifest made by 6.6: --workbench 0.37.0-m6.6); the default stays 0.37.0-m6.5, the stamp of the three bundled manifests, which tests/engine-manager-0370m65.test.cjs regenerates byte for byte
    const p = EM.checkManifest(manifest);
    if (p.length) return no('manifest-invalid', 'The manifest would be invalid: ' + p.join('; '), { problems: p });
    if (manifest.engineId !== path.basename(path.resolve(folder))) return no('manifest-invalid', 'engineId ' + manifest.engineId + ' must be the folder name ' + path.basename(path.resolve(folder)));
    return { ok: true, manifest, text: JSON.stringify(manifest, null, 1) + '\n', buildSource, apiSource, runLog, capabilities: caps };
  } catch (e) { return no('error', 'makeManifest failed: ' + (e && e.message ? e.message : String(e))); }
}

function parseArgs(argv) {
  const o = { files: [], exclude: [] }, a = argv.slice();
  const need = (k) => { const v = a.shift(); if (v === undefined) throw new Error(k + ' needs a value'); return v; };
  while (a.length) {
    const k = a.shift();
    if (k === '--engine-id') o.engineId = need(k); else if (k === '--version') o.engineVersion = need(k);
    else if (k === '--program') o.program = need(k); else if (k === '--platform') o.platform = need(k);
    else if (k === '--build') o.build = need(k); else if (k === '--api-version') { const v = need(k); o.apiVersion = v === 'null' ? null : v; }
    else if (k === '--result-compatible-with') { const v = need(k); o.resultCompatibleWith = v ? v.split(',').filter(Boolean) : []; }
    else if (k === '--source-json') o.sourceJson = need(k); else if (k === '--source-note') o.sourceNote = need(k);
    else if (k === '--files-relative-to') o.filesRelativeTo = need(k); else if (k === '--file') o.files.push(need(k));
    else if (k === '--exclude') o.exclude.push(need(k));
    else if (k === '--workbench') { const v = need(k); if (!/^0\.\d+\.\d+(-m\d+(\.\d+)?)?$/.test(v)) throw new Error('--workbench must look like 0.37.0-m6.6'); o.workbench = v; }   // 0.37.0 M6.6 fix pass (review m7)
    else if (k === '--root') o.root = path.resolve(need(k)); else if (k === '--out') o.out = path.resolve(need(k));
    else if (k === '--check-embedded-build') o.checkEmbeddedBuild = true;   // 0.37.0 M6.6 package H review finding 8 (opt-in)
    else if (k === '--stdout') o.stdout = true; else if (k === '--no-run') o.run = false; else if (k === '--json') o.json = true;
    else if (k.startsWith('--')) throw new Error('unknown option ' + k);
    else if (!o.folder) o.folder = path.resolve(k); else throw new Error('one folder only');
  }
  if (!o.folder || !o.engineId || !o.engineVersion) throw new Error('usage: engine-manifest-0370m65.cjs <folder> --engine-id ID --version V [options]');
  return o;
}

async function main(argv) {
  let o;
  try { o = parseArgs(argv); } catch (e) { process.stderr.write(e.message + '\n'); return 2; }
  let source = {};
  if (o.sourceJson) { try { source = JSON.parse(fs.readFileSync(o.sourceJson, 'utf8')); } catch (e) { process.stderr.write('--source-json: ' + e.message + '\n'); return 2; } }
  if (o.sourceNote) source.note = o.sourceNote;
  const r = await makeManifest(o.folder, Object.assign({}, o, { source }));
  if (!r.ok) { process.stdout.write(o.json ? JSON.stringify(r) + '\n' : 'REFUSED (' + r.code + '): ' + r.message + '\n'); return r.code === 'usage' ? 2 : 1; }
  if (o.stdout) { process.stdout.write(r.text); return 0; }
  const out = o.out || path.join(o.folder, EM.MANIFEST_FILE);
  fs.writeFileSync(out, r.text);
  const sha = require('node:crypto').createHash('sha256').update(r.text).digest('hex');
  process.stdout.write(o.json ? JSON.stringify({ ok: true, file: out, manifestSha256: sha, build: r.manifest.build, apiVersion: r.manifest.apiVersion, files: r.manifest.files.length, buildSource: r.buildSource }) + '\n'
    : 'Wrote ' + out + '\n  manifest SHA-256 ' + sha + '\n  ' + r.manifest.engineId + ' ' + r.manifest.engineVersion + ' build ' + r.manifest.build + ' apiVersion ' + r.manifest.apiVersion + ', ' + r.manifest.files.length + ' files\n  build: ' + r.buildSource + '\n');
  return 0;
}

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
module.exports = Object.freeze({ TOOL, makeManifest, listFiles, main, parseArgs });
