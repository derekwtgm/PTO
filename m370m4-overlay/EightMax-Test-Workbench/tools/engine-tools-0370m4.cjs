'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 4 - command-line engine and strategy tools (offline; nothing is executed or connected).
 *
 *   node tools/engine-tools-0370m4.cjs inspect-engine <folder> [--deep] [--profile extra-profile.json ...] [--out report.json]
 *        Static inspection of an engine folder: identity, build verification, integrity, capabilities, strategy databases.
 *   node tools/engine-tools-0370m4.cjs import-strategies <file|folder> ... --library <dir> [--engine <profileId>]
 *        Copies each original BYTE FOR BYTE into <library>/originals/<sha256>/<name> (verifies the copy's SHA-256), inspects and validates
 *        it, and writes <library>/reports/<sha256>.inspection.json, .validation.json and .validation.txt plus <library>/index.json.
 *        The source files are only read. Companion .spec.json files are paired with .state files by name.
 *   node tools/engine-tools-0370m4.cjs validate <file|folder> ... [--engine <profileId>] [--out <dir>]
 *        Inspect and validate without copying; prints one line per file and writes the reports when --out is given.
 * Exit codes: 0 = done (and, for validate, every file structurally valid or valid with warnings), 1 = a file is invalid or an engine was
 * rejected, 2 = usage or runner error.
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const EC = require('../src/engine-compat.js'), EI = require('../src/engine-inspector.js'), SI = require('../src/strategy-import.js'), SV = require('../src/strategy-validate.js');
const sha256 = async (b) => crypto.createHash('sha256').update(b).digest('hex');

function catalog(extra) {
  const c = new EC.ProfileCatalog();
  for (const f of fs.readdirSync(path.join(ROOT, 'engine-profiles')).filter((f) => f.endsWith('.json')).sort()) c.add(JSON.parse(fs.readFileSync(path.join(ROOT, 'engine-profiles', f), 'utf8')), 'embedded');
  for (const f of extra || []) c.add(fs.readFileSync(f, 'utf8'), 'imported');
  return c;
}
function walk(p, out = []) { const st = fs.statSync(p); if (st.isDirectory()) for (const e of fs.readdirSync(p).sort()) walk(path.join(p, e), out); else if (st.isFile()) out.push(p); return out; }
function parse(argv) { const o = { _: [], deep: false, profile: [], out: null, library: null, engine: null }; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--deep') o.deep = true; else if (a === '--profile') o.profile.push(argv[++i]); else if (a === '--out') o.out = argv[++i]; else if (a === '--library') o.library = argv[++i]; else if (a === '--engine') o.engine = argv[++i]; else o._.push(a); } return o; }
const STRATEGY_FILE = /\.(result\.json|emfix\.json|spec\.json|state|emz|emstudy|json)$/i;

async function inspectFiles(paths, cat, engine) {
  const files = paths.flatMap((p) => walk(p)).filter((f) => STRATEGY_FILE.test(f)).map((f) => ({ path: f, name: path.basename(f), bytes: new Uint8Array(fs.readFileSync(f)) }));
  const ins = await SI.inspectBatch(files, { sha256 });
  const prof = engine ? cat.get(engine) : null; if (engine && !prof) throw new Error('No engine profile ' + engine);
  return files.map((f, i) => ({ file: f, ins: ins[i], rep: SV.validate(ins[i], { catalog: cat, profile: prof, now: new Date().toISOString() }) }));
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2), o = parse(rest);
  if (cmd === 'inspect-engine') {
    if (o._.length !== 1) throw new Error('inspect-engine needs one folder');
    const rep = await EI.inspectFolder(EI.nodeFileList(path.resolve(o._[0])), { sha256: EI.nodeSha256, catalog: catalog(o.profile), deep: o.deep });
    const text = JSON.stringify(rep, null, 1); if (o.out) fs.writeFileSync(o.out, text + '\n');
    console.log(rep.verdict.toUpperCase() + ': ' + rep.summary); console.log('layout ' + rep.layout + ', version ' + (rep.identity.version || '?') + ', build ' + (rep.identity.build || '?') + ', ' + rep.strategyDatabases.length + ' strategy database(s), programs executed: none');
    for (const p of rep.problems) console.log('  problem: ' + p.code + ': ' + p.message); for (const w of rep.warnings) console.log('  warning: ' + w.code + ': ' + w.message);
    return rep.verdict === 'rejected' ? 1 : 0;
  }
  if (cmd === 'import-strategies') {
    if (!o.library || !o._.length) throw new Error('import-strategies needs files and --library <dir>');
    const cat = catalog(o.profile), lib = path.resolve(o.library), results = await inspectFiles(o._, cat, o.engine);
    fs.mkdirSync(path.join(lib, 'originals'), { recursive: true }); fs.mkdirSync(path.join(lib, 'reports'), { recursive: true });
    const idxPath = path.join(lib, 'index.json'), index = fs.existsSync(idxPath) ? JSON.parse(fs.readFileSync(idxPath, 'utf8')) : { schema: 'eightmax-strategy-library', schemaVersion: 1, entries: [] };
    let bad = 0;
    for (const { file, ins, rep } of results) {
      const h = ins.original.sha256, dst = path.join(lib, 'originals', h, file.name);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      if (!fs.existsSync(dst)) fs.copyFileSync(file.path, dst, fs.constants.COPYFILE_EXCL);
      const copyHash = await sha256(fs.readFileSync(dst)), srcHash = await sha256(fs.readFileSync(file.path));
      if (copyHash !== h || srcHash !== h) throw new Error('Preservation check failed for ' + file.path + ' (source ' + srcHash + ', copy ' + copyHash + ', inspected ' + h + ')');
      fs.writeFileSync(path.join(lib, 'reports', h + '.inspection.json'), JSON.stringify(ins, (k, v) => (k === 'rows' ? undefined : v), 1) + '\n');
      fs.writeFileSync(path.join(lib, 'reports', h + '.validation.json'), JSON.stringify(rep, null, 1) + '\n');
      fs.writeFileSync(path.join(lib, 'reports', h + '.validation.txt'), SV.toText(rep));
      if (!index.entries.some((e) => e.sha256 === h)) index.entries.push({ sha256: h, name: file.name, bytes: ins.original.bytes, formatId: ins.formatId, engine: ins.engine.version || ins.engine.build ? { version: ins.engine.version, build: ins.engine.build } : null, verdict: rep.verdict, importedAt: new Date().toISOString(), original: path.relative(lib, dst).split(path.sep).join('/') });
      if (rep.verdict === 'structurally-invalid') bad++;
      console.log(rep.verdict.padEnd(34) + file.name + '  -> originals/' + h.slice(0, 12) + '.../' + file.name + ' (copy verified)');
    }
    fs.writeFileSync(idxPath, JSON.stringify(index, null, 1) + '\n');
    console.log(results.length + ' file(s) imported into ' + lib + '; originals preserved byte for byte. Structural validation only: not a measure of accuracy, and not a claim that any strategy is GTO.');
    return bad ? 1 : 0;
  }
  if (cmd === 'validate') {
    if (!o._.length) throw new Error('validate needs files');
    const results = await inspectFiles(o._, catalog(o.profile), o.engine); let bad = 0;
    if (o.out) fs.mkdirSync(o.out, { recursive: true });
    for (const { file, ins, rep } of results) {
      console.log(rep.verdict.padEnd(34) + file.name + '  ' + JSON.stringify(rep.counts));
      if (o.out) { fs.writeFileSync(path.join(o.out, file.name + '.validation.json'), JSON.stringify(rep, null, 1) + '\n'); fs.writeFileSync(path.join(o.out, file.name + '.validation.txt'), SV.toText(rep)); }
      if (rep.verdict === 'structurally-invalid') bad++;
    }
    console.log(SV.DISCLAIMER);
    return bad ? 1 : 0;
  }
  console.error('Usage: node tools/engine-tools-0370m4.cjs inspect-engine <folder> | import-strategies <files> --library <dir> | validate <files>'); return 2;
}
if (require.main === module) main().then((c) => process.exit(c), (e) => { console.error('engine-tools: ' + e.message); process.exit(2); });
module.exports = { main, inspectFiles, catalog };
