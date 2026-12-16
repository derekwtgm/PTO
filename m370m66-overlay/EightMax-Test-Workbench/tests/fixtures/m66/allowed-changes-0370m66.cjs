'use strict';
// 0.37.0 Milestone 6.6: the HAND-WRITTEN list of the Milestone 6.5 files that Milestone 6.6 may change (the same rule as
// tests/fixtures/m65/allowed-changes-0370m65.cjs for Milestone 6.5). The Milestone 6.5 payload is the frozen manifest
// evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt (the SHA256SUMS.txt of EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip, SHA-256
// 441582d5...4a65). The release tests compare the working tree with that manifest and this list:
//   - a changed tests/ file must be named (in backticks) in docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md and carry the marker comment;
//   - any other changed file must be a key of SOURCES below, with its reason;
//   - every key of SOURCES must really be changed (no stale entry) and be a Milestone 6.5 file;
//   - no gameplay, capture, input, simulator or desktop-host file is changed (PROTECTED), whatever this list says;
//   - the files in UNCHANGED keep their Milestone 6.5 SHA-256.
// SHA256SUMS.txt (the manifest of the tree, regenerated) is not judged here. A package that changes another Milestone 6.5 file fails
// until the file is added here with its reason (or to the test-expectation document for a test).
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const SOURCES = Object.freeze({
  // package W1 (design section 5)
  'RUN-SOLVER-ANALYSIS.cmd': 'W1 item 1: the engine manager by default (serve, analyze, identity, verify), the choice 5.35 for the pinned 5.35 program, the engine in effect printed; header for 6.6; review fix pass (n2, m5): analyze and verify print the engine choice on stderr, verify names the 5.35 recompute for a saved 6.4 result',
  'tools/solver-analysis-0370m64.cjs': 'W1 item 1: identity names the ACTIVE engine with --engine-manager (was the pinned 5.35 program), serve prints the engine in effect; help text',
  'analysis/mwcli-bridge.cjs': 'W1 item 2: killTree returns a promise (terminated = gone or zombie, 25 ms poll, cap 2 s), runProcess awaits it and reports leftoverPids; review fix pass: Windows lists the tree before taskkill and polls every listed pid (m1), a timeout or cancel after the engine ended kills the processes of its run that still hold its output (run tag, Linux; m2)',
  'analysis/engine-manager.cjs': 'W1 item 2: the rejection of a failed --build-id / --capabilities run carries leftoverPids',
  'analysis/analyzer.cjs': 'W1 item 1/3: with the engine manager and no usable engine the identity names no version (was the pinned 5.35 summary); progress texts; package Q (design 3.2 items 1-2): request options evTwoStage / evPolicy / rng (only when given: 6.5 requests unchanged), the EV policy from the capabilities (averageThenCurrent refused engine-feature-missing on engines without it), two-stage EV, fallbackByAction and the EV runs recorded',
  'src/solver-analysis-ui.js': 'W1 item 3: "Active solver" shows "none usable" for an engine manager without a usable engine; the offline note no longer says "pinned in this Workbench"; review fix pass (m6): the identity row names the reason when no engine is usable',
  'src/solver-analysis-ui-0370m65.js': 'W1 item 3: the note for a service without the engine manager names RUN-SOLVER-ANALYSIS.cmd 5.35; package Q (design 3.2 item 4): the result shows fallback by action and the EV runs (sa66-fallback-text, sa66-fallback-by-action, sa66-ev-runs-text, sa66-ev-runs)',
  'dashboard.html': 'W1 item 3: the Solver Analysis heading names Milestone 6.6 and the banner the engine in effect',
  'START.html': 'built by tools/build.py from dashboard.html and the changed browser modules (W1 items 3 and 4); rebuilt again by tools/build.py for package Q (report and panel modules)',
  'ENGINES.cmd': 'W1 item 3: header 6.6; RUN-SOLVER-ANALYSIS.cmd now uses the selection (it said it did not)',
  'READ-ME-FIRST.txt': 'W1 item 3: sections for Milestone 6.6 and 6.5 (the file named Milestone 6.4 as current)',
  'docs/CHANGELOG.md': 'W1 item 3: entries for Milestone 6.6 and 6.5 (the newest entry was Milestone 6.4)',
  'docs/ENGINES-0.37.0-M6.5.md': 'W1 item 3: a note that RUN-SOLVER-ANALYSIS.cmd uses the engine manager since Milestone 6.6',
  'src/solver-analysis-result.js': 'W1 item 4: version 2 results made as 0.37.0-m6.6; the validator accepts the set {0.37.0-m6.5, 0.37.0-m6.6}; package Q: warning codes ev-second-run, ev-samples-capped, ev-second-run-failed, ev-second-seed-shared; the stable canonical form leaves out EV run times, the time cap derived from them and EV output hashes (measurements)',
  'src/solver-analysis-report-0370m65.js': 'W1 item 4: analysis reports name 0.37.0-m6.6; package Q (design 3.2 item 4): the report sections Fallback by action and EV runs (row builders fallbackByActionRows, evRunRows shared with the panel)',
  'analysis/linked-analyzer.cjs': 'W1 item 4: linked results name the current Workbench version; package Q (design 3.2 items 1-4): two-stage EV and policy auto by default, explicit averageThenCurrent refused before training on engines without it, fallbackByAction / currentContinuation in every result, value-stability NOT RUN entry, reported checks never gate',
  'analysis/strategy-store.cjs': 'W1 item 4: the store names the current Workbench version (was the literal 0.37.0-m6.5)',
  'tools/engine-manifest-0370m65.cjs': 'review fix pass (m7): option --workbench sets createdBy.workbench (a 5.37 manifest made by 6.6: --workbench 0.37.0-m6.6); the default stays 0.37.0-m6.5 so the bundled manifests regenerate byte for byte',
  'analysis/service.cjs': 'W1 item 4: the service status names the running Workbench version (was the version 1 result format 0.37.0-m6.4)',
  // package Q (design section 3.2)
  'analysis/quality.cjs': 'Q item 3: the check value-stability (Student-t 95 % prediction half width over >= 3 seeds of the node value and the action EVs vs the frozen 2 % of the pot), in REPORTED_CHECKS: classify never counts it; THRESHOLDS unchanged',
  'tools/solver-coverage-0370m65.cjs': 'Q item 1: runs keep the 6.5 one-run EV with policy average (evTwoStage false, evPolicy average) unless --ev-two-stage / --ev-policy is given (baseline B0 at 6.5 settings)',
  'tools/decisions62-0370m65.cjs': 'Q item 1: linked runs keep the 6.5 one-run EV with policy average unless --ev-two-stage / --ev-policy is given (baseline B0 at 6.5 settings)',
});

// Milestone 6.5 files that must keep their Milestone 6.5 SHA-256: the 535 translation (unchanged since 6.4) and the manifests of the
// three bundled engines (a new engine, e.g. 5.37, is added as a new folder and trust entry; the bundled ones are not rewritten)
const UNCHANGED = Object.freeze({
  'src/solver-translate-535.js': '92caada530a48f93464a918636feaba93afc23ad4a9668ad845e4cbfb66767ca',
  'solvers/eightmax-5.36/ENGINE-MANIFEST.json': '5fb4f5e67040b028255f6251cf88e837de7277df6cf26f2a41c1e81cd32caa71',
  'solvers/eightmax-5.35/ENGINE-MANIFEST.json': '7d17eb05171a5abbc93561adc6bb51d5277e7ee29826daf7c32ee9720844adeb',
  'solvers/eightmax-5.1-rollback/ENGINE-MANIFEST.json': '7187afa1c7491887fac78445d2bcd47e644ed9a9e95c2789b911642324d1d0f6',
});

const PROTECTED = /^(src\/(engine\.js|sim-[^/]+\.js|fixture-dealer\.js|hand-ledger\.js|game-state\.js|input-[^/]+\.js|simulator-[^/]+\.js|capture-[^/]+\.js|desktop-host\.js)|desktop\/.+|windows\/.+)$/;
const MARK = '0.37.0 Milestone 6.6 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md)';
const DOC = 'docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md';
const M65_SUMS = 'evidence/0.37.0-m66/milestone-6.5-SHA256SUMS.txt', M65_SUMS_SHA = '0fcf91a83eb011ada753819b0845fa69750f98164860baae43d20846aa82c960';
const M65_ZIP = Object.freeze({ archive: 'EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip', sha256: '441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65' });
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/** The frozen Milestone 6.5 manifest: Map path -> sha256 (throws when its SHA-256 is not the pinned one). */
function m65Sums(root) {
  const f = path.join(root, M65_SUMS);
  if (sha(f) !== M65_SUMS_SHA) throw new Error(M65_SUMS + ' is not the frozen Milestone 6.5 manifest');
  return new Map(fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(66), l.slice(0, 64)]));
}

/** tests/ files named in backticks by the test-expectation document. */
function justifiedTests(root) {
  const f = path.join(root, DOC);
  return new Set(fs.existsSync(f) ? [...fs.readFileSync(f, 'utf8').matchAll(/`(tests\/[^`]+)`/g)].map((m) => m[1]) : []);
}

/** Problems of ONE file whose bytes differ from Milestone 6.5 (an empty list when the change is allowed). */
function fileProblems(root, f, tests = justifiedTests(root)) {
  const out = [];
  if (PROTECTED.test(f)) out.push(f + ': a gameplay, capture, input, simulator or desktop-host file changed');
  if (UNCHANGED[f]) out.push(f + ': must stay byte-identical to Milestone 6.5');
  if (f.startsWith('tests/')) {
    if (!tests.has(f)) out.push(f + ': a changed test that ' + DOC + ' does not name');
    else if (!fs.existsSync(path.join(root, f)) || !fs.readFileSync(path.join(root, f), 'utf8').includes(MARK)) out.push(f + ': a changed test without the marker comment');
  } else if (!Object.prototype.hasOwnProperty.call(SOURCES, f)) out.push(f + ': a changed Milestone 6.5 file that is not on the hand-written list');
  return out;
}

/** The working tree against the frozen 6.5 manifest: {changed, removed, problems}. */
function treeProblems(root) {
  const m65 = m65Sums(root), tests = justifiedTests(root), changed = [], removed = [];
  for (const [f, h] of m65) { const p = path.join(root, f); if (!fs.existsSync(p)) removed.push(f); else if (sha(p) !== h) changed.push(f); }
  const out = removed.map((f) => f + ': a Milestone 6.5 file is removed').concat(changed.flatMap((f) => fileProblems(root, f, tests)));
  const ch = new Set(changed);
  for (const f of Object.keys(SOURCES)) {
    if (!m65.has(f)) out.push(f + ': listed, but not a Milestone 6.5 file');
    else if (!ch.has(f)) out.push(f + ': listed, but not changed (remove it from the list)');
  }
  for (const [f, h] of Object.entries(UNCHANGED)) {
    if (m65.get(f) !== h) out.push(f + ': the pinned SHA-256 is not the Milestone 6.5 one');
    if (!fs.existsSync(path.join(root, f)) || sha(path.join(root, f)) !== h) out.push(f + ': changed or missing (pinned ' + h.slice(0, 12) + '...)');
  }
  return { changed, removed, problems: out };
}

module.exports = { SOURCES, UNCHANGED, PROTECTED, MARK, DOC, M65_SUMS, M65_SUMS_SHA, M65_ZIP, m65Sums, justifiedTests, fileProblems, treeProblems };
