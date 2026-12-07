'use strict';
// 0.36.2 Milestone 4.0 test helper: executables that a LATER milestone rebuilt on Windows (its release record lists them under
// rebuiltExecutables, each with the SHA-256 it replaces and the CI build run). A release test of an earlier milestone checks the chain - the
// later rebuild replaced exactly the binary that milestone shipped - and leaves the file on disk to the later milestone's own release test.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
/** {exe: {replaces, sha256, ciRun, sources, milestone}} from the release records of milestones after `after` (Milestone 4.0; 0.37.0
 *  Milestones 6, 6.1 and 6.2 each rebuilt the host, the input driver and the test table; Milestone 6.3 the host and the capture tool). The FIRST later rebuild of an executable is returned: it must replace
 *  exactly the binary the earlier milestone shipped; each later rebuild is checked against its predecessor by its own release test. */
function laterRebuilds(after) {
  const order = ['release-0362-m3.json', 'release-0362-m31.json', 'release-0362-m32.json', 'release-0362-m40.json', 'release-0370-m1.json', 'release-0370-m2.json', 'release-0370-m3.json',
    'release-0370-m4.json', 'release-0370-m5.json', 'release-0370-m6.json', 'release-0370-m61.json', 'release-0370-m62.json', 'release-0370-m63.json'], i = order.indexOf(after), out = {};
  for (const f of order.slice(i + 1)) {
    if (!fs.existsSync(path.join(ROOT, f))) continue; const r = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    for (const [exe, v] of Object.entries(r.rebuiltExecutables || {})) if (!out[exe]) out[exe] = { ...v, milestone: f };
  }
  return out;
}
/** The chain of rebuilds of one executable after `after`, in milestone order: [{milestone, replaces, sha256, ciRun}]. */
function rebuildChain(exe, after) {
  const order = ['release-0362-m3.json', 'release-0362-m31.json', 'release-0362-m32.json', 'release-0362-m40.json', 'release-0370-m1.json', 'release-0370-m2.json', 'release-0370-m3.json', 'release-0370-m4.json', 'release-0370-m5.json', 'release-0370-m6.json', 'release-0370-m61.json', 'release-0370-m62.json', 'release-0370-m63.json'], out = [];
  for (const f of order.slice(order.indexOf(after) + 1)) {
    if (!fs.existsSync(path.join(ROOT, f))) continue; const r = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')), v = (r.rebuiltExecutables || {})[exe];
    if (v) out.push({ ...v, milestone: f });
  }
  return out;
}
module.exports = { laterRebuilds, rebuildChain };
