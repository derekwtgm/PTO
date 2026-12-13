'use strict';
// 0.37.0 Milestone 6.5 (package R fix pass, review finding R-1): the HAND-WRITTEN list of the Milestone 6.4 files that Milestone 6.5 may
// change. This list is not generated. `tools/make-release-0370m65.py record` writes changedModules of release-0370-m65.json from the
// actual difference to the frozen 6.4 manifest, so a check against the record alone always holds. The release tests compare that
// difference with THIS list instead:
//   - a changed tests/ file must be named (in backticks) in docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md and carry the marker comment;
//   - any other changed file must be a key of SOURCES below, with its reason;
//   - every key of SOURCES must really be changed (no stale entry) and be a Milestone 6.4 file;
//   - no gameplay, capture, input, simulator or desktop-host file is changed (PROTECTED), whatever this list says;
//   - the files in UNCHANGED keep their Milestone 6.4 SHA-256 (design section 3: the 535 translation stays unchanged).
// A merge that changes another Milestone 6.3 or 6.4 file fails until the file is added here with its reason (or to the
// test-expectation document for a test).
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const SOURCES = Object.freeze({
  'START.html': 'built by tools/build.py from the module list; the 6.5 browser module src/solver-translate-536.js is embedded (package T)',
  'dashboard.html': 'loads src/solver-translate-536.js (package T); 2 added lines',
  'tools/build.py': 'names src/solver-translate-536.js for START.html, as it names solver-translate-535.js (package T)',
  'analysis/mwcli-bridge.cjs': 'additive verbs VERBS_65 (--capabilities/--hardware/--ranges, package W) and VERBS_HU (package T); the 6.4 VERBS unchanged',
  'analysis/analyzer.cjs': 'engine mode createAnalyzer65 and a build-aware cache (package W); createAnalyzer/analyze unchanged',
  'analysis/service.cjs': 'createService65 with the engine endpoints under api/analysis/ (package W); cfg.hardwareLimits passed to the 6.5 jobs (package M fix pass M1-R4); createService unchanged',
  'src/solver-analysis-result.js': 'result version 2 (route, rootStreet, resultClass, linked; package T); version 1 unchanged',
  'src/decision-validator.js': 'opts.rootStreet for postflop roots (package T)',
  'tools/solver-analysis-0370m64.cjs': 'opt-in --engine-manager [--data-dir] (package W fix pass W-1); serve --hw-max-threads / --hw-mem-cap-mib (package M fix pass M1-R4)',
  'tools/standalone-run-0370m64.cjs': 'Python detection: py.exe exit 112 / Store alias exit 9009 are "Python not installed" (package R)',
  'tools/first-integration-0370m64.cjs': 'shows the reason "Python not installed" (package R)',
  'src/solver-analysis-ui.js': 'the identity row names the active engine of the engine manager, and the panel object exposes its same-origin request function as api for section 7 (package U); 2 changed lines, no new request',
  'examples/engine-fixtures/README.md':'names the renamed 5.24 fixture folder eightmax-5.24-repo (120-character limit, package R)',
});

// Milestone 6.4 files that must keep their Milestone 6.4 SHA-256 (checked against the frozen 6.4 manifest as well)
const UNCHANGED = Object.freeze({
  'src/solver-translate-535.js': '92caada530a48f93464a918636feaba93afc23ad4a9668ad845e4cbfb66767ca',
});

const PROTECTED = /^(src\/(engine\.js|sim-[^/]+\.js|fixture-dealer\.js|hand-ledger\.js|game-state\.js|input-[^/]+\.js|simulator-[^/]+\.js|capture-[^/]+\.js|desktop-host\.js)|desktop\/.+|windows\/.+)$/;
const MARK = '0.37.0 Milestone 6.5 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md)';
const DOC = 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md';
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/** tests/ files named in backticks by the test-expectation document. */
function justifiedTests(root) {
  return new Set([...fs.readFileSync(path.join(root, DOC), 'utf8').matchAll(/`(tests\/[^`]+)`/g)].map((m) => m[1]));
}

/** Problems of ONE file whose bytes differ from Milestone 6.4 (an empty list when the change is allowed). */
function fileProblems(root, f, tests = justifiedTests(root)) {
  const out = [];
  if (PROTECTED.test(f)) out.push(f + ': a gameplay, capture, input, simulator or desktop-host file changed');
  if (UNCHANGED[f]) out.push(f + ': must stay byte-identical to Milestone 6.4');
  if (f.startsWith('tests/')) {
    if (!tests.has(f)) out.push(f + ': a changed test that ' + DOC + ' does not name');
    else if (!fs.existsSync(path.join(root, f)) || !fs.readFileSync(path.join(root, f), 'utf8').includes(MARK)) out.push(f + ': a changed test without the marker comment');
  } else if (!Object.prototype.hasOwnProperty.call(SOURCES, f)) out.push(f + ': a changed Milestone 6.4 file that is not on the hand-written list');
  return out;
}

/** Problems of `changed` (every Milestone 6.4 file whose bytes differ, against the frozen manifest `m64`: Map path -> sha256). */
function problems(root, changed, m64) {
  const tests = justifiedTests(root), ch = new Set(changed), out = changed.flatMap((f) => fileProblems(root, f, tests));
  for (const f of Object.keys(SOURCES)) {
    if (!m64.has(f)) out.push(f + ': listed, but not a Milestone 6.4 file');
    else if (!ch.has(f)) out.push(f + ': listed, but not changed (remove it from the list)');
  }
  for (const [f, h] of Object.entries(UNCHANGED)) {
    if (m64.get(f) !== h) out.push(f + ': the pinned SHA-256 is not the Milestone 6.4 one');
    if (!fs.existsSync(path.join(root, f)) || sha(path.join(root, f)) !== h) out.push(f + ': changed or missing (pinned ' + h.slice(0, 12) + '...)');
  }
  return out;
}

module.exports = { SOURCES, UNCHANGED, PROTECTED, MARK, DOC, justifiedTests, fileProblems, problems };
