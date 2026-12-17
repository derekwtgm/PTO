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
  'RUN-SOLVER-ANALYSIS.cmd': 'W1 item 1: the engine manager by default (serve, analyze, identity, verify), the choice 5.35 for the pinned 5.35 program, the engine in effect printed; header for 6.6; review fix pass (n2, m5): analyze and verify print the engine choice on stderr, verify names the 5.35 recompute for a saved 6.4 result; package R-W1 (EightMax 5.37 bundled, docs/ENGINES-0.37.0-M6.6.md): the header names EightMax 5.37 as the default engine of this package (was 5.36)',
  'tools/solver-analysis-0370m64.cjs': 'W1 item 1: identity names the ACTIVE engine with --engine-manager (was the pinned 5.35 program), serve prints the engine in effect; help text',
  'analysis/mwcli-bridge.cjs': 'W1 item 2: killTree returns a promise (terminated = gone or zombie, 25 ms poll, cap 2 s), runProcess awaits it and reports leftoverPids; review fix pass: Windows lists the tree before taskkill and polls every listed pid (m1), a timeout or cancel after the engine ended kills the processes of its run that still hold its output (run tag, Linux; m2); package H (design 4 item 6): --hu-solve accepts a timeout up to HU_DEFAULTS.solveTimeoutMaxMs (14,400,000 ms, the 4 h ceiling of the resource-aware DCFR limit); the other verbs keep LIMITS.timeoutMs.max 7,200,000',
  'analysis/engine-manager.cjs': 'W1 item 2: the rejection of a failed --build-id / --capabilities run carries leftoverPids; release CI r4: install retries a Windows sharing error (EPERM/EACCES/EBUSY) on its folder renames a bounded number of times, each retry named in the steps (renameDir)',
  'analysis/analyzer.cjs': 'W1 item 1/3: with the engine manager and no usable engine the identity names no version (was the pinned 5.35 summary); progress texts; package Q (design 3.2 items 1-2): request options evTwoStage / evPolicy / rng (only when given: 6.5 requests unchanged), the EV policy from the capabilities (averageThenCurrent refused engine-feature-missing on engines without it), two-stage EV, fallbackByAction and the EV runs recorded',
  'src/solver-analysis-ui.js': 'W1 item 3: "Active solver" shows "none usable" for an engine manager without a usable engine; the offline note no longer says "pinned in this Workbench"; review fix pass (m6): the identity row names the reason when no engine is usable',
  'src/solver-analysis-ui-0370m65.js': 'W1 item 3: the note for a service without the engine manager names RUN-SOLVER-ANALYSIS.cmd 5.35; package Q (design 3.2 item 4): the result shows fallback by action and the EV runs (sa66-fallback-text, sa66-fallback-by-action, sa66-ev-runs-text, sa66-ev-runs); package H: the result shows the tree abstraction (sa66-abstraction-text, sa66-abstraction, sa66-abstraction-attempts) and the DCFR time limit (sa66-time-limit-text, sa66-time-limit); a stage on an abstracted tree is named in the stage table; package U (design 8.3): the active solver with how it was chosen (sa66-active-how), rejection codes explained (sa66-engine-explain), the ETA rows (sa66-eta), which EV run was judged (sa66-ev-judged), measured speed per stage (sa66-rates), the convergence summary (sa66-convergence-summary), the plain-language code table (sa66-explain), refusal messages with their explanation, compare rows for the EV run, policy, fallback, abstraction and exploitability, the class text of approximate-abstracted, and the strategy database part 7.9 (list, verify, export, import, prune, compare; the status line moved after it); package P review fix (finding 8): the verify line counts the kept states as in use or intact-but-incompatible (verify now keeps an intact entry whose key build the engine can reuse)',
  'dashboard.html': 'W1 item 3: the Solver Analysis heading names Milestone 6.6 and the banner the engine in effect; package U: loads src/solver-explain-0370m66.js and src/solver-analysis-view-0370m66.js before the report module; package R-W1 (EightMax 5.37 bundled, docs/ENGINES-0.37.0-M6.6.md): the Solver Analysis banner names the default engine EightMax 5.37 (was 5.36)',
  'START.html': 'built by tools/build.py from dashboard.html and the changed browser modules (W1 items 3 and 4); rebuilt again by tools/build.py for package Q (report and panel modules); rebuilt by tools/build.py for package H (report and panel modules, result module); rebuilt by tools/build.py for package U (the explanation table, the view helpers, the report and panel modules); package R-W1 (EightMax 5.37 bundled, docs/ENGINES-0.37.0-M6.6.md): rebuilt by tools/build.py after the dashboard banner text (default engine EightMax 5.37)',
  'ENGINES.cmd': 'W1 item 3: header 6.6; RUN-SOLVER-ANALYSIS.cmd now uses the selection (it said it did not); package R-W1 (EightMax 5.37 bundled, docs/ENGINES-0.37.0-M6.6.md): the select example lists eightmax-5.37 and names the default engine; the header points to docs/ENGINES-0.37.0-M6.6.md',
  'READ-ME-FIRST.txt': 'W1 item 3: sections for Milestone 6.6 and 6.5 (the file named Milestone 6.4 as current); package R-W1 (EightMax 5.37 bundled, docs/ENGINES-0.37.0-M6.6.md): the 6.6 section names EightMax 5.37 (solvers/eightmax-5.37, build 7f6da16c6019e6a4) as the default engine, 5.36 / 5.35 / 5.1 selectable, 5.37-only features refused engine-feature-missing, and docs/ENGINES-0.37.0-M6.6.md',
  'docs/CHANGELOG.md': 'W1 item 3: entries for Milestone 6.6 and 6.5 (the newest entry was Milestone 6.4); package R-W1 (EightMax 5.37 bundled, docs/ENGINES-0.37.0-M6.6.md): the 6.6 entry names the default engine EightMax 5.37 and the bundled folder',
  'docs/ENGINES-0.37.0-M6.5.md': 'W1 item 3: a note that RUN-SOLVER-ANALYSIS.cmd uses the engine manager since Milestone 6.6',
  'src/solver-analysis-result.js': 'W1 item 4: version 2 results made as 0.37.0-m6.6; the validator accepts the set {0.37.0-m6.5, 0.37.0-m6.6}; package Q: warning codes ev-second-run, ev-samples-capped, ev-second-run-failed, ev-second-seed-shared; the stable canonical form leaves out EV run times, the time cap derived from them and EV output hashes (measurements); package H (design 4 item 4): result class approximate-abstracted (ABSTRACTED, isAbstracted) with its validator rules (an abstracted native result must have it and list every mapping), warning codes abstracted-tree and hu-time-limit',
  'src/solver-analysis-report-0370m65.js': 'W1 item 4: analysis reports name 0.37.0-m6.6; package Q (design 3.2 item 4): the report sections Fallback by action and EV runs (row builders fallbackByActionRows, evRunRows shared with the panel); package H (design 4 items 4 and 6): abstractionRows / timeLimitRows (every mapping of an abstracted tree; the DCFR time limit), the report sections Tree abstraction and Heads-up DCFR time limit, the abstraction warning in the assumptions, the stage rows name an abstracted tree; package U (design 8.3): requires the explanation table and the view helpers; the report carries the active solver and how chosen, the judged EV run, the convergence summary, the measured speed per stage and the plain-language explanations of every code (additive fields, report version 1 unchanged); the compare sides carry the judged EV run, the EV policy, the largest action fallback share, abstraction and heads-up exploitability',
  'analysis/linked-analyzer.cjs': 'W1 item 4: linked results name the current Workbench version; package Q (design 3.2 items 1-4): two-stage EV and policy auto by default, explicit averageThenCurrent refused before training on engines without it, fallbackByAction / currentContinuation in every result, value-stability NOT RUN entry, reported checks never gate; package H (design 4 items 4 and 6): the resource-aware DCFR time limit (huTimeLimit, analysis/hu-time-limit-0370m66.cjs; stage.timeLimit, warning hu-time-limit, the solve exempt from limits.timeoutMs by default) and the opt-in labelled abstraction (abstractUpstreamWhenOverMemory / abstractLaterStreetsWhenOverMemory, default off; result class approximate-abstracted, every mapping listed); package U (design 8.3): progress events may carry a detail object; the heads-up solve reports its resource-aware limit and the time model prediction before it starts (for the panel ETA); no result field changes',
  'analysis/strategy-store.cjs': 'W1 item 4: the store names the current Workbench version (was the literal 0.37.0-m6.5); package U review fix (minor 2): get(key, {readOnly: true}) is a peek (full verification, no lease, no lastUsed / LRU update, a failing entry is reported and not removed) for store/compare; every other get is unchanged; package P (design 8.4): entry.history (deals and engine build per training segment; a continued entry inherits its parent\'s history, a 6.5 parent is one labelled segment), the mixed-build rule (put refuses cache-mixed-builds unless every segment build is reusable by the engine: same build or resultCompatibleWith), get/lookup/findResumable/verify/prune/import judge every history build, get removes an entry only when its KEY build is not reusable, compare(a, b) read-only API (key fields, histories, relation same-state / intermediate / unrelated); package P review fix: verify keeps (reports in kept) an intact entry whose key build is reusable but an older history build is not, as get does (finding 8); checkEntryDir checks that a history agrees with entry.json: last segment = key build, mixedBuilds = more than one build, every recorded chunk in a segment of its build (historyConsistency, finding 9); endurance round e4: a folder rename retries a Windows sharing error (EPERM/EACCES/EBUSY) a bounded number of times, removeEntry keeps the index record of a folder it could not remove, enforce tries the next LRU entry and reports notRemoved and an honest overLimit, get/put/verify/prune/remove/import report a failed removal, hashFile resolves after its file is closed, enforce indexes unindexed entry folders and removes unindexed ones without a valid entry.json (discarded), the staged folder of put/importBundle is renamed into entries/ under the index lock and a folder of the same key placed meanwhile is checked instead (put existed, import existed), the retries of one index lock hold are bounded (a quarter of lockWaitMs; one folder retried per hold), get/verify/import wait asynchronously, a removal outside the lock keeps the record of a folder placed meanwhile; results add notRemoved (put/prune/import), recovered/discarded (enforce), removeCode/removeRetries (docs/STRATEGY-STORE-0.37.0-M6.6.md section 9)',
  'tools/engine-manifest-0370m65.cjs': 'review fix pass (m7): option --workbench sets createdBy.workbench (a 5.37 manifest made by 6.6: --workbench 0.37.0-m6.6); the default stays 0.37.0-m6.5 so the bundled manifests regenerate byte for byte; package H review finding 8: opt-in --check-embedded-build (a program that is not started is scanned for EightMaxBuild=<hex16>, recorded in source.buildEmbeddedCheck; off by default, so the bundled manifests keep their bytes)',
  'analysis/service.cjs': 'W1 item 4: the service status names the running Workbench version (was the version 1 result format 0.37.0-m6.4); package U review fix (minor 1): the two 409 busy messages also name a hardware probe or a strategy database change (the 6.5 jobs are busy during those too); codes unchanged',
  // package U (design 8.3)
  'tools/build.py': 'package U: embeds src/solver-explain-0370m66.js and src/solver-analysis-view-0370m66.js (before the report module) in START.html',
  'analysis/service-0370m65.cjs': 'package U (design 8.3): job views carry progress.hu (the heads-up solve limit and its time model while it runs, for the ETA); the strategy database endpoints POST store/verify, store/prune, store/export, store/import, store/compare (refused while an engine run is active); review fix pass: a store change makes the service busy while it runs (no run, probe or other change starts meanwhile), compare is a read-only peek, import with no active engine is refused (409 engine-none-usable) unless all; package P (design 8.4): store/compare uses the store compare API (histories, relation) and marks reusableByActive',
  // package Q (design section 3.2)
  'analysis/quality.cjs': 'Q item 3: the check value-stability (Student-t 95 % prediction half width over >= 3 seeds of the node value and the action EVs vs the frozen 2 % of the pot), in REPORTED_CHECKS: classify never counts it; THRESHOLDS unchanged',
  'tools/solver-coverage-0370m65.cjs': 'Q item 1: runs keep the 6.5 one-run EV with policy average (evTwoStage false, evPolicy average) unless --ev-two-stage / --ev-policy is given (baseline B0 at 6.5 settings); package H (design 4 item 4): --abstract-upstream (labelled benchmark setting, default off); rows usableAbstracted / abstraction / time limit; abstracted results counted SEPARATELY (P.abstracted, a separate table column), never in usable; createdBy and the title name the current Workbench version (were 0.37.0-m6.5); package H review finding 1: --hu-time-exempt (labelled opt-in of huTimeLimit.analysisDeadline exempt; default cap), rows record huTimeDeadline; package B (design 6 items 1-2): --set-file (cells of the unseen set file, the recorded hand replayed at its own action index), --ev-time-budget-s (two-stage EV time budget), each row records set, settings (the analyze options and the request) and bench (tools/bench-row-0370m66.cjs: engine build, class, checks, EV runs, fallback by action, average/current shares); setCellsOf exported; package P (design 8.4): the analyze options of runCells are built by one exported function analyzeOptionsOf (unchanged options), which tools/hu-cfg-export-0370m66.cjs uses; budgetsOf exported',
  'tools/decisions62-0370m65.cjs': 'Q item 1: linked runs keep the 6.5 one-run EV with policy average unless --ev-two-stage / --ev-policy is given (baseline B0 at 6.5 settings); package H (design 4 item 4): --abstract-upstream (labelled benchmark setting, default off); rows usableAbstracted / abstraction / huTimeLimits; tallyAbstracted and its own report section, never in tally; createdBy and the title name the current Workbench version (were 0.37.0-m6.5); package H review finding 1: --hu-time-exempt (labelled opt-in of huTimeLimit.analysisDeadline exempt; default cap), rows record huTimeDeadline; package B (design 6 item 1): --ev-time-budget-s; the preflop-rooted study receives evTwoStage / evPolicy only when --ev-two-stage / --ev-policy is given (B0 requests unchanged); every entry records settings and bench (tools/bench-row-0370m66.cjs)',
  // package H (P1 leftover: tools still stamped 0.37.0-m6.5 as the current version)
  'tools/hu-budgets-0370m65.cjs': 'package H P1: createdBy.workbench and the report title name the running Workbench (R.WORKBENCH_CURRENT; was the literal 0.37.0-m6.5)',
  'tools/coverage-matrix-0370m65.cjs': 'package H P1: createdBy.workbench and the report title name the running Workbench (R.WORKBENCH_CURRENT; was the literal 0.37.0-m6.5)',
  'tools/ev-samples-0370m65.cjs': 'package H P1: createdBy.workbench and the report title name the running Workbench (R.WORKBENCH_CURRENT; was the literal 0.37.0-m6.5)',
  'tools/gpu-bench-0370m65.cjs': 'package H P1: createdBy.workbench and the report title name the running Workbench (R.WORKBENCH_CURRENT; was the literal 0.37.0-m6.5)',
  'tools/thread-sweep-0370m65.cjs': 'package H P1: createdBy.workbench and the report title name the running Workbench (R.WORKBENCH_CURRENT; was the literal 0.37.0-m6.5)',
  'tools/analyze-hand-0370m65.cjs': 'package H review finding 6: exit code 4 for the new result class approximate-abstracted (only produced by the opt-in abstraction settings; was 1, the error code), named on stderr; the other exit codes are unchanged',
  'tools/memory-bench-0370m65.cjs': 'package H P1: createdBy.workbench and the report title name the running Workbench (R.WORKBENCH_CURRENT; was the literal 0.37.0-m6.5)',
  // main thread, dev round 3 fixes (df306c6; listed here by package P's review fix pass, review finding 3)
  'tools/make-manifest.py': 'dev round 3 (df306c6): only the top-level SHA256SUMS.txt is left out of the manifest (a nested SHA256SUMS.txt, e.g. the engine-folder fixture eightmax-5.25-identity-only and evidence/0.37.0-m66/hu-cfgs, is a release file and was unlisted); test-results/ (runtime output) is left out too',
  'tools/package-0362m3.py': 'dev round 3 (df306c6): the unlisted-file check leaves out only the top-level SHA256SUMS.txt (was every file named SHA256SUMS.txt), as tools/make-manifest.py',
  'tools/release-manifest-0362.py': 'dev round 3 (df306c6): the manifest leaves out only the top-level SHA256SUMS.txt (was every file named SHA256SUMS.txt), as tools/make-manifest.py',
  // package P (design 8.4: strategy-store incremental training, crash recovery, compare)
  'analysis/training-runner.cjs': 'package P (design 8.4): chunks record the engine build; the stored entry gets its history (segments per session and build, parent history of a continued entry, fromStateSha256); start and resume check state load (engine-feature-missing); resume refuses (run-engine-incompatible) when a build of the run is not reusable by the resuming engine (mixing builds only where resultCompatibleWith allows it); endurance round e4: a completed run passes on the put\'s notRemoved and overLimit',
  'tools/strategy-store-0370m65.cjs': 'package P (design 8.4): verbs show KEY (entry with its training history) and compare KEY_A KEY_B; list shows segments and builds; endurance round e4: verify prints the kept entries (in use or not removable), prune prints the entries it could not remove (the over-limit note on the totals line); main(argv, io) accepts io.storeOptions (rename, platform, removeRetryDelaysMs only; tests)',
  // package E (design sections 7 and 8.2): endurance
  'tools/endurance-0370m65.cjs': 'package E (design 8.2): options --suite m66 / --profile 1h|4h|8h / --kinds / --engine-b; the Milestone 6.6 job kinds of tools/endurance-kinds-0370m66.cjs dispatched from the 6.5 job loop (engine-switch as a service operation); the per-kind verdict table in judgement.json (kinds) and summary.md; suite m66 adds the rule "every job kind of the cycle ran" (not judged when one is missing); the temp scan treats the empty run-jobs base folder m65-jobs as no leftover (a run folder in it is one). The default (suite m65, no --kinds) runs the 6.5 workload unchanged; review fixes: --kinds refused with --profile, a --kinds run records the rule "the whole cycle of the suite ran" as not judged (never PASS) and names kindsOnly in judgement.json / summary.md, the engine-switch data dir is temp-scanned; endurance round e3 (run 49928377328): on Windows a process created after its parent id was seen gone is not counted as an orphan of the run (pid reuse; a real orphan, created while its parent lived, still is); endurance round e4: diagnostics only (train-interrupt storePut, train-corrupt entryRemoval, temp.store indexEntries and unindexed); no rule or expected outcome changed',
  'docs/ENDURANCE-0.37.0-M6.5.md': 'package E review finding 11: a dated correction note in section 2.1 (the postflop, linked and heads-up routes were already reachable through the 6.5 run jobs of the service; the 6.5 workload did not use them); the rest of the document is unchanged',
  // package R-W1 (Workbench: EightMax 5.37 bundled; docs/ENGINES-0.37.0-M6.6.md)
  'solvers/TRUSTED-ENGINES.json': 'package R-W1: the EightMax 5.37 entry (eightmax-5.37, build 7f6da16c6019e6a4, API 1.2.0, status supported; manifest SHA-256 963ead82...b3dd, program SHA-256 15082670...8f96) added with tools/trusted-engines-0370m65.cjs --merge, and the note; the three Milestone 6.5 entries are unchanged (their manifests stay byte-identical, UNCHANGED below)',
  // package SP (P1: the solver-pool failure and hang under load; docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md)
  'src/solver-pool.js': 'package SP (P1): an initialisation failure of the first worker of a slot is recorded on the pool and never respawned, a replacement worker that fails before it is ready gets a bounded number of retries (replacementInitRetries, default 2) and stats.crashes counts only workers that had become ready (review findings 1 and 2) (the 6.5 pool counted the normal exit after initError as a crash and respawned the failing worker forever); ready() re-reads the current workers and rejects on an initialisation failure or a closed pool (it read the respawned record when initError and exit arrived in one turn, and resolved); decide() answers at once when every worker failed to initialise; close() answers running jobs and clears their timers; info().alive; injectable Worker class for deterministic tests',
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

// package R-W2 (docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md): the EVIDENCE-BESIDE split of the release ZIP. With EightMax 5.37 bundled
// the payload compresses above GitHub's 100 MiB file limit, so tools/make-release-0370m66.py ships the screenshots and compressed run
// logs of the 6.5 / 6.6 development evidence (BESIDE_RULE; read by no program, test or tool) in a second archive beside the ZIP. In an
// EXTRACTED RELEASE ZIP such a Milestone 6.5 file is therefore absent; it is accepted as absent ONLY when it matches BESIDE_RULE (a
// hand-written rule HERE, not taken from the record), the release record names it in evidenceBeside with its Milestone 6.5 SHA-256 and
// the tree's SHA256SUMS.txt does not list it (the ZIP form). In the development tree the files are present and judged as before.
const BESIDE_RULE = /^evidence\/0\.37\.0-m6[56]\/.+\.(png|gz)$/;
function besideAccepted(root, m65) {
  const rec = path.join(root, 'release-0370-m66.json'), sums = path.join(root, 'SHA256SUMS.txt');
  if (!fs.existsSync(rec)) return new Set();
  const listed = new Set(fs.existsSync(sums) ? fs.readFileSync(sums, 'utf8').split('\n').filter(Boolean).map((l) => l.slice(66)) : []);
  const files = ((JSON.parse(fs.readFileSync(rec, 'utf8')).evidenceBeside || {}).files) || [];
  return new Set(files.filter((f) => BESIDE_RULE.test(f.path) && m65.get(f.path) === f.sha256 && !listed.has(f.path)).map((f) => f.path));
}

/** The working tree against the frozen 6.5 manifest: {changed, removed, problems}. */
function treeProblems(root) {
  const m65 = m65Sums(root), tests = justifiedTests(root), changed = [], removed = [], beside = besideAccepted(root, m65);   // package R-W2: the evidence-beside split
  for (const [f, h] of m65) { const p = path.join(root, f); if (!fs.existsSync(p)) { if (!beside.has(f)) removed.push(f); } else if (sha(p) !== h) changed.push(f); }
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

module.exports = { SOURCES, UNCHANGED, PROTECTED, MARK, DOC, M65_SUMS, M65_SUMS_SHA, M65_ZIP, BESIDE_RULE, m65Sums, justifiedTests, fileProblems, besideAccepted, treeProblems };
