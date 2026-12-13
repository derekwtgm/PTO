'use strict';
// 0.37.0 Milestone 6.5 (package R): the files Milestone 6.5 moved, byte for byte, so that every ZIP entry is at most 120 characters
// (top folder EightMax-Test-Workbench/ included). The mapping evidence/RELOCATED-PATHS-0370m65.json is written by
// tools/make-release-0370m65.py relocate. A relocated file is the SAME file as its original: the earlier isolation tests do not count it as
// a new file, but only when all of this holds:
//   - the original path is listed in the manifest the test compares with, with exactly the SHA-256 the mapping records;
//   - the relocated file exists here with that SHA-256, and the original path no longer exists;
//   - the relocated path lies under evidence/0.36.2-m3/relocated/ or is the renamed engine fixture folder the mapping names, and fits.
// Anything else (an unknown path, a changed byte, a file that is merely listed) is not accepted and stays "new".
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const MAPPING = 'evidence/RELOCATED-PATHS-0370m65.json', MAX_ENTRY = 120, TOP = 'EightMax-Test-Workbench/';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function load(root) {
  const p = path.join(root, MAPPING);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}
function allowedTarget(rel, doc) {
  if (/^evidence\/0\.36\.2-m3\/relocated\/[0-9]+\/(r|h|c1|c2)\/[^/]+$/.test(rel)) return true;
  return (doc.renamedFolders || []).some((x) => rel.startsWith(x.relocated + '/'));
}
/** Map relocatedPath -> originalPath of every accepted relocation, against `manifest` (Map path -> sha256). Problems are listed. */
function accepted(root, manifest) {
  const doc = load(root), ok = new Map(), problems = [];
  if (!doc) return { ok, problems: [] };
  for (const e of doc.entries || []) {
    const rel = e.relocated, full = path.join(root, rel);
    if (!manifest.has(e.original)) { problems.push(e.original + ' is not in the manifest'); continue; }
    if (manifest.get(e.original) !== e.sha256) { problems.push(e.original + ': the mapping SHA-256 is not the manifest one'); continue; }
    if (!fs.existsSync(full) || sha(full) !== e.sha256) { problems.push(rel + ' is missing or differs'); continue; }
    if (fs.existsSync(path.join(root, e.original))) { problems.push(e.original + ' still exists'); continue; }
    if (!allowedTarget(rel, doc) || (TOP + rel).length > MAX_ENTRY) { problems.push(rel + ' is not an allowed relocation target'); continue; }
    ok.set(rel, e.original);
  }
  return { ok, problems };
}
module.exports = { MAPPING, MAX_ENTRY, TOP, load, accepted };
