/* EightMax Test Workbench 0.37.0 Milestone 4: static inspection of a local engine folder.
 *
 * The user picks a folder (the dashboard's folder picker, or a path given to the command-line runner). This module reads it as DATA:
 * it never starts a program, loads a library, opens a port or writes into the folder. It works on a virtual file list so the same code
 * runs in the browser (File objects from <input webkitdirectory>) and in Node (tools/engine-inspect-0370m4.cjs):
 *
 *   files:   [{ path: 'EightMax/mwcli.exe', size: 4819456, read: async () => Uint8Array }]
 *   options: { sha256: async (Uint8Array) => hex, catalog: ProfileCatalog, deep: false }
 *
 * It recognises three layouts:
 *   windows-release     an unpacked EightMax Windows release (EightMax.exe, mwcli.exe, BUILD-INFO.json, SHA256SUMS.txt, source/VERSION)
 *   repository-release  a release folder of the solver repository (EightMax-Windows-X.Y.zip beside EightMax-Windows-X.Y.identity.json):
 *                       the archive is hashed and compared with its identity record; it is NOT unpacked
 *   embedded-native     a folder with mwcli.exe only (the Workbench's own native/ folder: the embedded 5.1 engine)
 *
 * Identity evidence (version from source/VERSION, BUILD-INFO.json and the identity record; build from BUILD-INFO.json, the identity
 * record and the EightMaxBuild= string inside each program; program SHA-256) goes to engine-compat.js identify(), which verifies it.
 * Integrity: every program, BUILD-INFO.json and source/VERSION is checked against SHA256SUMS.txt; with deep: true every listed file is.
 * Strategy databases in the folder are listed (by name, then confirmed by their first bytes) for strategy-import.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine-compat.js'));
  else root.WorkbenchEngineInspector = factory(root.WorkbenchEngineCompat);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EC) {
  'use strict';

  const PROGRAMS = Object.freeze(['EightMax.exe', 'mwcli.exe', 'eqtime.exe', 'gpustress.exe']);
  const BUILD_RE = /EightMaxBuild=([0-9a-f]{16})/g;
  const STRATEGY_NAME_RE = /(\.result\.json|\.emfix\.json|\.state|\.emz|\.emstudy|(^|\/)manifest(\.prev)?\.json|(^|\/)analytics[^/]*\.json)$/i;
  const MAX_TEXT = 64 << 20;
  const td = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: false }) : null;
  const text = (bytes) => td ? td.decode(bytes) : Buffer.from(bytes).toString('utf8');

  /** Strip the folder name the picker puts in front of every path, and use forward slashes. */
  function normalise(files) {
    const list = (files || []).filter((f) => f && typeof f.path === 'string').map((f) => ({ ...f, path: f.path.replace(/\\/g, '/').replace(/^\.\//, '') }));
    const tops = new Set(list.map((f) => f.path.split('/')[0]));
    const strip = tops.size === 1 && list.every((f) => f.path.includes('/')) ? [...tops][0] + '/' : '';
    return { files: list.map((f) => ({ ...f, rel: strip ? f.path.slice(strip.length) : f.path })), folderName: strip ? strip.slice(0, -1) : null };
  }

  /** The EightMaxBuild= strings inside a program's bytes (latin-1 scan; a program has exactly one). */
  function buildStrings(bytes) {
    const out = new Set(); let s = '';
    const CH = 1 << 20;   // decode in chunks with an overlap so a string across a boundary is not missed
    for (let i = 0; i < bytes.length; i += CH) { s = latin1(bytes, Math.max(0, i - 40), Math.min(bytes.length, i + CH)); let m; BUILD_RE.lastIndex = 0; while ((m = BUILD_RE.exec(s))) out.add(m[1]); }
    return [...out];
  }
  function latin1(bytes, a, b) { let s = ''; for (let i = a; i < b; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(b, i + 8192))); return s; }

  /** Parse SHA256SUMS.txt ("<hex>  <path>" per line). */
  function parseSums(t) {
    const map = new Map(), bad = [];
    t.split(/\r?\n/).forEach((line, i) => { if (!line.trim()) return; const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line); if (m) map.set(m[2].replace(/\\/g, '/').replace(/^\.\//, ''), m[1]); else bad.push(i + 1); });
    return { map, bad };
  }

  /**
   * Inspect a folder. Returns a report:
   * { schema, layout, folderName, fileCount, totalBytes, evidence, identity (engine-compat identify), profile summary or null,
   *   programs, integrity {listed, checked, ok, mismatched, missing, unlisted, malformedLines}, strategyDatabases, problems, warnings,
   *   executed: false, executionEnabled: false }
   */
  async function inspectFolder(files, options = {}) {
    const sha256 = options.sha256; if (typeof sha256 !== 'function') throw new EC.CompatError('no-hash-function', 'inspectFolder needs options.sha256');
    const catalog = options.catalog; if (!catalog) throw new EC.CompatError('no-catalog', 'inspectFolder needs options.catalog');
    const { files: list, folderName } = normalise(files);
    const byRel = new Map(list.map((f) => [f.rel, f]));
    const problems = [], warnings = [], prob = (code, message) => problems.push({ code, message }), warn = (code, message) => warnings.push({ code, message });
    const readText = async (rel) => { const f = byRel.get(rel); if (!f) return null; if (f.size > MAX_TEXT) { prob('file-too-large', rel + ' is larger than expected'); return null; } return text(await f.read()); };
    const readJson = async (rel) => { const t = await readText(rel); if (t === null) return null; try { return JSON.parse(t); } catch (e) { prob('corrupted-file', rel + ' is not valid JSON (' + e.message + ')'); return undefined; } };
    const evidence = { family: 'EightMax', versions: [], builds: [], programs: {} };
    const report = { schema: 'eightmax-engine-inspection', schemaVersion: 1, folderName, fileCount: list.length, totalBytes: list.reduce((n, f) => n + (f.size || 0), 0), layout: 'unknown', evidence, programs: [], integrity: null, strategyDatabases: [], problems, warnings, executed: false, executionEnabled: false };
    if (!list.length) { prob('empty-folder', 'The folder is empty'); report.identity = EC.identify(evidence, catalog); return finish(report, catalog); }

    // ---- layout ----
    const idDocs = list.filter((f) => /(^|\/)EightMax-Windows-(\d+\.\d+(\.\d+)?)\.identity\.json$/.test(f.rel));
    const hasPrograms = PROGRAMS.filter((p) => byRel.has(p));
    if (byRel.has('BUILD-INFO.json') || (byRel.has('EightMax.exe') && byRel.has('mwcli.exe'))) report.layout = 'windows-release';
    else if (idDocs.length) report.layout = 'repository-release';
    else if (hasPrograms.length === 1 && hasPrograms[0] === 'mwcli.exe') report.layout = 'embedded-native';
    else if (hasPrograms.length) report.layout = 'windows-release';
    else { prob('not-an-engine-folder', 'No EightMax program, BUILD-INFO.json or release identity record was found in this folder'); }

    // ---- identity sources ----
    const ver = await readText('source/VERSION'); if (ver !== null) { const v = ver.trim(); if (/^\d+(\.\d+){1,2}$/.test(v)) evidence.versions.push({ source: 'source/VERSION', value: v }); else prob('corrupted-file', 'source/VERSION does not hold a version number'); }
    const bi = await readJson('BUILD-INFO.json');
    if (bi) { if (bi.version) evidence.versions.push({ source: 'BUILD-INFO.json', value: String(bi.version) }); if (bi.build) evidence.builds.push({ source: 'BUILD-INFO.json', value: String(bi.build) }); report.buildInfo = { version: bi.version || null, build: bi.build || null, sourceFiles: Array.isArray(bi.files) ? bi.files.length : null }; }
    else if (report.layout === 'windows-release') warn('missing-file', 'BUILD-INFO.json is missing');
    for (const d of idDocs) {
      const doc = await readJson(d.rel); if (!doc) continue;
      if (doc.version) evidence.versions.push({ source: d.rel, value: String(doc.version) }); if (doc.build) evidence.builds.push({ source: d.rel, value: String(doc.build) });
      report.identityRecord = { path: d.rel, version: doc.version || null, build: doc.build || null, archive: doc.archive || null, archiveSha256: doc.archiveSha256 || null, archiveBytes: doc.archiveBytes || null };
      const zipRel = d.rel.replace(/\.identity\.json$/, '.zip'), zip = byRel.get(zipRel);
      if (!zip) prob('missing-file', 'The archive ' + zipRel + ' named by ' + d.rel + ' is not in the folder');
      else {
        const h = await sha256(await zip.read());
        report.identityRecord.archiveCheck = { path: zipRel, bytes: zip.size, sha256: h, ok: h === doc.archiveSha256 && (!doc.archiveBytes || zip.size === doc.archiveBytes) };
        if (!report.identityRecord.archiveCheck.ok) prob('archive-hash-mismatch', zipRel + ' does not match its identity record (SHA-256 ' + h + ')');
        const hit = doc.build ? catalog.byBuild(doc.build) : null;
        if (hit && hit.build.archive && hit.build.archive.sha256 !== h) prob('archive-hash-mismatch', zipRel + ' is not the verified archive of build ' + doc.build);
        if (doc.executables && typeof doc.executables === 'object') for (const [name, e] of Object.entries(doc.executables)) if (e && e.sha256) evidence.programs[name] = { sha256: e.sha256, bytes: e.bytes || null, buildString: null, from: 'identity record' };
      }
    }

    // ---- programs ----
    for (const name of PROGRAMS) {
      const f = byRel.get(name); if (!f) continue;
      const bytes = await f.read(), h = await sha256(bytes), bs = buildStrings(bytes);
      const entry = { name, bytes: f.size, sha256: h, buildStrings: bs, isPE: bytes[0] === 0x4d && bytes[1] === 0x5a };
      if (!entry.isPE) prob('corrupted-program', name + ' is not a Windows program (no MZ header)');
      if (bs.length === 1) evidence.builds.push({ source: name, value: bs[0] });
      else if (bs.length > 1) prob('conflicting-identity', name + ' carries several build strings: ' + bs.join(', '));
      else warn('no-build-string', name + ' has no EightMaxBuild= string');
      evidence.programs[name] = { sha256: h, bytes: f.size, buildString: bs.length === 1 ? bs[0] : null, from: 'folder' };
      report.programs.push(entry);
    }
    if (report.layout === 'windows-release') for (const p of PROGRAMS) if (!byRel.has(p)) warn('missing-file', p + ' is missing from the release folder');

    // ---- integrity against SHA256SUMS.txt ----
    const sumsText = await readText('SHA256SUMS.txt');
    if (sumsText !== null) {
      const { map, bad } = parseSums(sumsText);
      const want = options.deep ? [...map.keys()] : [...PROGRAMS, 'BUILD-INFO.json', 'source/VERSION'].filter((p) => map.has(p) || byRel.has(p));
      const integ = { listed: map.size, checked: 0, ok: 0, mismatched: [], missing: [], unlisted: [], malformedLines: bad, deep: !!options.deep };
      for (const rel of want) {
        const f = byRel.get(rel), exp = map.get(rel);
        if (!exp) { if (f) integ.unlisted.push(rel); continue; }
        if (!f) { integ.missing.push(rel); continue; }
        integ.checked++; const h = evidence.programs[rel] && evidence.programs[rel].from === 'folder' ? evidence.programs[rel].sha256 : await sha256(await f.read());
        if (h === exp) integ.ok++; else integ.mismatched.push(rel);
      }
      if (bad.length) prob('corrupted-file', 'SHA256SUMS.txt has ' + bad.length + ' malformed line(s)');
      if (integ.mismatched.length) prob('integrity-mismatch', integ.mismatched.length + ' file(s) differ from SHA256SUMS.txt: ' + integ.mismatched.slice(0, 5).join(', '));
      if (integ.missing.length) prob('missing-file', integ.missing.length + ' file(s) listed in SHA256SUMS.txt are missing: ' + integ.missing.slice(0, 5).join(', '));
      report.integrity = integ;
    } else if (report.layout === 'windows-release') warn('missing-file', 'SHA256SUMS.txt is missing: file integrity cannot be checked');

    // ---- strategy databases ----
    for (const f of list) {
      if (!STRATEGY_NAME_RE.test(f.rel)) continue;
      let magic = null; try { const head = (await f.read()).subarray(0, 8); magic = latin1(head, 0, head.length).replace(/\0+$/, ''); } catch (e) { magic = null; }
      report.strategyDatabases.push({ path: f.rel, bytes: f.size, kind: kindOf(f.rel, magic) });
    }

    report.identity = EC.identify(evidence, catalog);
    return finish(report, catalog);
  }

  function kindOf(rel, magic) {
    if (/^EM(MW|MC)[134G]$/.test(magic || '') || /^EMZ1/.test(magic || '') || /^EMCP/.test(magic || '')) return 'native-state:' + magic;
    if (/\.result\.json$/i.test(rel)) return 'study-result'; if (/\.emfix\.json$/i.test(rel)) return 'study-fixture';
    if (/manifest(\.prev)?\.json$/i.test(rel)) return 'study-checkpoint'; if (/\.emstudy$/i.test(rel)) return 'training';
    if (/analytics[^/]*\.json$/i.test(rel)) return 'analytics'; return 'unrecognised';
  }

  function finish(report, catalog) {
    const id = report.identity, p = id && id.profileId ? catalog.get(id.profileId) : null;
    report.profile = p ? EC.summarize(p) : null;
    if (id && id.status !== 'verified') report.problems.push({ code: id.code, message: id.message });
    const fatal = report.problems.filter((x) => !['file-too-large'].includes(x.code));
    report.verdict = id && id.status === 'verified' && !fatal.length ? 'verified' : id && id.status === 'verified' ? 'verified-with-problems' : 'rejected';
    report.summary = report.verdict === 'verified' ? id.message : (report.verdict === 'verified-with-problems' ? id.message + '; ' + fatal.length + ' problem(s) found' : (fatal[0] || { message: 'Not identified' }).message);
    return report;
  }

  /** Node helper: a virtual file list for a folder on disk (read lazily). Used by the command-line runner and the tests only. */
  function nodeFileList(dir) {
    const fs = require('fs'), path = require('path'), out = [];
    (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) { const st = fs.statSync(p); out.push({ path: path.relative(path.dirname(dir), p).split(path.sep).join('/'), size: st.size, read: async () => new Uint8Array(fs.readFileSync(p)) }); } } })(dir);
    return out;
  }
  const nodeSha256 = async (bytes) => require('crypto').createHash('sha256').update(bytes).digest('hex');

  return Object.freeze({ PROGRAMS, normalise, buildStrings, parseSums, inspectFolder, nodeFileList, nodeSha256, kindOf });
});
