'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5: writes a trust store (solvers/TRUSTED-ENGINES.json) or a release's trust addition
 * (TRUSTED-ENGINES-ADDITION.json, the file a user gives to `install --trust`) from engine manifests (design 2.3).
 *
 *   node tools/trusted-engines-0370m65.cjs --out FILE --manifest M1 --status supported|rollback|legacy [--manifest M2 --status S2 ...]
 *        [--merge] [--note TEXT] [--json]
 *
 * Each entry: {engineId, engineVersion, build, manifestSha256 (SHA-256 of the manifest FILE bytes), programSha256, platform, apiVersion,
 * status}. --merge keeps the entries of FILE for other engine ids (the same engine id is replaced). The manifests are checked
 * (analysis/engine-manager.cjs checkManifest) and every file they list is hashed again before an entry is written.
 * Exit codes: 0 written, 1 refused, 2 usage. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const MB = require('../analysis/mwcli-bridge.cjs'), EM = require('../analysis/engine-manager.cjs');

const TOOL = 'tools/trusted-engines-0370m65.cjs';
const no = (code, message) => ({ ok: false, code, message });

/** makeTrust([{manifest: absPath, status}], {merge: existingObject|null, root, note}) -> Promise<{ok, value, text} | {ok:false}>. */
async function makeTrust(items, opts) {
  try {
    const o = opts || {}, root = path.resolve(o.root || EM.APP_ROOT), entries = [];
    if (!Array.isArray(items) || !items.length) return no('usage', 'at least one --manifest with --status');
    for (const it of items) {
      if (!EM.STATUSES.includes(it.status)) return no('usage', 'status must be ' + EM.STATUSES.join('|') + ' (' + it.manifest + ')');
      let bytes; try { bytes = fs.readFileSync(it.manifest); } catch (e) { return no('manifest-unreadable', it.manifest + ': ' + e.message); }
      let m; try { m = JSON.parse(bytes.toString('utf8')); } catch (e) { return no('manifest-invalid', it.manifest + ' is not JSON'); }
      const p = EM.checkManifest(m); if (p.length) return no('manifest-invalid', it.manifest + ': ' + p.join('; '));
      const base = m.filesRelativeTo === 'application' ? root : path.dirname(path.resolve(it.manifest));
      for (const f of m.files) {
        const h = await MB.sha256File(path.join(base, ...f.path.split('/')));
        if (!h.ok || h.sha256 !== f.sha256 || h.bytes !== f.bytes) return no('file-mismatch', it.manifest + ': ' + f.path + (h.ok ? ' has SHA-256 ' + h.sha256 + ' (' + h.bytes + ' bytes), the manifest says ' + f.sha256 : ' is missing'));
      }
      entries.push(EM.trustEntryFor(m, crypto.createHash('sha256').update(bytes).digest('hex'), it.status));
    }
    const ids = new Set(entries.map((e) => e.engineId));
    if (ids.size !== entries.length) return no('usage', 'an engine id is given twice');
    const kept = o.merge && Array.isArray(o.merge.engines) ? o.merge.engines.filter((e) => !ids.has(e.engineId)) : [];
    const value = { format: EM.FORMATS.trust, version: 1 };
    if (o.note) value.note = o.note;
    value.engines = kept.concat(entries);
    const p = EM.checkTrust(value); if (p.length) return no('trust-invalid', p.join('; '));
    return { ok: true, value, text: JSON.stringify(value, null, 1) + '\n' };
  } catch (e) { return no('error', 'makeTrust failed: ' + (e && e.message ? e.message : String(e))); }
}

async function main(argv) {
  const a = argv.slice(), items = []; let out = null, merge = false, note = null, json = false, root = null;
  try {
    while (a.length) {
      const k = a.shift(), v = () => { const x = a.shift(); if (x === undefined) throw new Error(k + ' needs a value'); return x; };
      if (k === '--out') out = path.resolve(v()); else if (k === '--manifest') items.push({ manifest: path.resolve(v()), status: null });
      else if (k === '--status') { if (!items.length || items[items.length - 1].status) throw new Error('--status follows its --manifest'); items[items.length - 1].status = v(); }
      else if (k === '--merge') merge = true; else if (k === '--note') note = v(); else if (k === '--json') json = true; else if (k === '--root') root = path.resolve(v());
      else throw new Error('unknown option ' + k);
    }
    if (!out || !items.length) throw new Error('usage: trusted-engines-0370m65.cjs --out FILE --manifest M --status S [...] [--merge] [--note TEXT]');
  } catch (e) { process.stderr.write(e.message + '\n'); return 2; }
  let existing = null;
  if (merge && fs.existsSync(out)) { try { existing = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { process.stderr.write('--merge: ' + out + ' is not JSON\n'); return 1; } }
  const r = await makeTrust(items, { merge: existing, note, root });
  if (!r.ok) { process.stdout.write(json ? JSON.stringify(r) + '\n' : 'REFUSED (' + r.code + '): ' + r.message + '\n'); return r.code === 'usage' ? 2 : 1; }
  fs.writeFileSync(out, r.text);
  process.stdout.write(json ? JSON.stringify({ ok: true, file: out, engines: r.value.engines.map((e) => e.engineId + ' ' + e.status) }) + '\n'
    : 'Wrote ' + out + ' (' + r.value.engines.length + ' engines: ' + r.value.engines.map((e) => e.engineId + ' ' + e.status).join(', ') + ')\n');
  return 0;
}

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
module.exports = Object.freeze({ TOOL, makeTrust, main });
