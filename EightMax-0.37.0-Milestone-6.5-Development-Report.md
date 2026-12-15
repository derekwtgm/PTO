# EightMax Test Workbench 0.37.0 Milestone 6.5 and EightMax 5.36: final development report

**Summary.** Milestone 6.5 replaces the single hard-wired solver with an engine manager, and makes EightMax 5.36 (build
`7f8469d8a33cab7f`, Solver API 1.0.0) the default engine. 5.35 stays as the legacy engine and 5.1 as the rollback. Postflop decisions
now have their own routes:
- a multiway MCCFR postflop root;
- heads-up DCFR inside mwcli;
- a linked preflop -> postflop chain.

One-run quality checks are enforced by default.

Results:
- On the 134-cell sample, the cells usable by the Workbench rule (T rule) rose from 72 to 115.
- Under the enforced quality gate, 46 of the 134 cells are usable.
- Of the 62 decisions that 6.4 could not answer, 47 are now usable by the T rule and 40 pass the quality checks.
- The per-street targets are **not** reached, except turn under the T rule only.
- The largest fallback share is **not** reduced. The typical share fell.

5.36 fits 1.17x to 1.61x the deals of 5.35 at 2048 MiB (1.61x on the first-integration spot: 1,178,385 vs 731,132 deals; 1.17x on `C:c8:100bb:facing-4bet`; PERFORMANCE 11), and gives byte-identical results wherever 5.35 completes. Both packages are built:
- the Workbench ZIP (release candidate 2), SHA-256 `441582d5...4a65`, a combined standalone package;
- the 5.36 release ZIP, SHA-256 `5ebd7623...fe77`.

Release candidate 1 (`32db7fd7...426d`) is superseded by release candidate 2 (section 1). The second Linux-only rerun is INVALID (a workflow defect counted a cancelled test as passed). The third
Linux-only rerun (run 49655342971) is PASS by the workflow's rule with a WARNING, and every PC test is NOT RUN.

**Status:** development complete; release candidate 2 built. Acceptance is **open**:
- 5.36 self-test fix run 49527344216: self-tests fixed (all exit 0); regression job **FAIL** (898 passed, 24 failed, 112 skipped);
  in round 5 (run 49549142817) the regression job is still **FAIL** with 18 failures, classified with 0 attributed to 5.36
  (section 11.1);
- final validation run 49566816623 of the RC2 ZIP: every job PASS except `linux` (FAIL, workflow counting defect, fixed in
  c56aebe6, and solver-analysis-ui-0370m65 CANCELLED alone three times (600 s per-file timeout), not a pass) and the launcher I / V jobs (exit 1 by design, with NOT RUN items); the 4-hour Windows endurance in that run: **PASS** (240 min, 10667 jobs, 0 unexpected, orphans 0);
- the first Linux-only rerun, run 49595270742 (workflow fix c56aebe6): CANCELLED by the 150-minute job limit, not a test failure. 6.5 suite 1949 tests, 1895 pass, 0 fail, 2 cancelled (linked-analysis-0370m65 and solver-analysis-ui-0370m65 hit the 600 s per-file timeout under parallel load), 52 skipped; 6.4 suite 1718 tests, 1665 pass, 2 fail (capture-029 'host keeps ONE helper session per window', a JSON parse error, and the host-slots-0370m62 Mono desktop-host eight-slots test, 'condition not reached'; both files passed alone three times), 51 skipped; the raw runner log shows the 3 expected top-level RESULT: PASS lines (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes) and the engines mode's RESULT: FAIL for 2 NOT RUN items, as in run 49566816623; the workflow's own count did not run before the cancellation; re-run alone, capture-029, host-slots-0370m62 and linked-analysis-0370m65 passed three times each (cancelled 0); solver-analysis-ui-0370m65 was CANCELLED twice (5 pass, 1 cancelled: its real-engine 4K browser test hit the 600 s per-file timeout), not a pass, though the workflow logged it as pass; its third alone run was stopped by the job limit;
- the second Linux-only rerun, run 49627199083 (job limit raised to 270 minutes at 3a9e128b, nothing else changed): **INVALID**, not a pass: GitHub reports success, but the workflow judged a cancelled test as passed (workflow defect, fixed in dcf29f65). 6.5 suite 1950 tests, 1897 pass, 0 fail, 1 cancelled (solver-analysis-ui-0370m65), 52 skipped (0 for want of a real engine); 6.4 suite 1718 tests, 1666 pass, 1 fail (host-slots-0370m62 Mono eight-slots test), 51 skipped; host-slots-0370m62 passed alone three times in both trees; solver-analysis-ui-0370m65 alone was CANCELLED three times (5 pass, 1 cancelled each), wrongly logged as pass; the workflow's count read 3 of 3 top-level RESULT: PASS;
- the third Linux-only rerun, run 49655342971 (workflow fix dcf29f65: an alone pass needs exit 0, `# fail 0` and `# cancelled 0`; per-file timeout 1,800 s): **PASS** by the workflow's rule, with a WARNING (GitHub success; linux step exit 0). 6.5 suite 1950 tests, 1897 pass, 1 fail, 0 cancelled, 52 skipped (0 for want of the Linux engines set in CI, by the workflow's rule; 29 skip for want of the native engine EIGHTMAX_TEST_CLI, 6 for FFmpeg, 1 Windows only, the rest without a reason; skips are not passes); the real-engine 4K browser test of solver-analysis-ui-0370m65 (3840 x 2160 at 125 %) passed in the suite (ok 1515), the first CI pass of that test; the one failure is engine-manager-0370m65 'M6.5 timeout: a hanging engine and its child are killed by the bridge runner' (a killed process was still present at the check; the same failure as in run 49566816623), and that file passed alone three times (17 pass, 1 skipped (Windows only), 0 fail, 0 cancelled each); 6.4 suite 1718 tests, 1665 pass, 2 fail (capture-029 JSON parse error; http-029 'Address already in use'), 51 skipped; capture-029 and http-029 passed alone three times in both trees; the workflow's count read 3 of 3 top-level RESULT: PASS (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes); the engines mode printed RESULT: FAIL for 2 NOT RUN items, as in the earlier runs (outside the workflow's count). WARNING: the timeout test failed in 2 of the 4 CI suite runs under parallel load and in 0 of 360 local runs at 24-way parallelism; the test took 1,211 ms, so the bridge's 3,000 ms kill grace was never used, which means both processes had already closed their output pipes (a child left running would hold them open); the test's alive() already treats a zombie as gone, so the likely race is a process checked just before it became a zombie, or reaped between kill(pid, 0) and the /proc read (an ENOENT there counts as alive); the cause is not proven; a test fix (wait up to 2 s for the killed processes to go; a process that survives SIGKILL still fails) is written as EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch (the patched file passed locally, 15 pass, 3 skipped, 0 fail) and not applied, because it would change the RC2 ZIP;
- local evidence, not CI: the real-engine 4K browser test of solver-analysis-ui-0370m65 (3840 x 2160 at 125 %), run alone with no 600 s cap in the Linux development container (pinned Linux 5.35, Linux 5.36 build 7f8469d8a33cab7f, Playwright Chromium): pass 1, fail 0, cancelled 0, 631 s (10 min 31 s);
- PC tests S, E, G, V, T and D: **NOT RUN**.

CANCELLED, INVALID, PENDING, NOT RUN and SKIPPED are never counted as passes. The real-engine 4K browser test (the 6.5 Solver Analysis
panel at 3840 x 2160, ui65) passed in Linux CI for the first time in the 6.5 suite of run 49655342971 (1,800 s per-file limit; virtual display), besides the earlier local pass (631 s); on a real 4K monitor it is NOT RUN.

No result in this milestone is claimed to be game-theory optimal, and no percentage of GTO accuracy is stated anywhere. Every
analysis result carries `gtoClaim: false` and `accuracyVerified: false`. Percentages below are shares of cells or decisions that
met a stated rule, not accuracy.

**Sources.**
- Workbench development tree (`<repo>` = EightMax-Test-Workbench, branch master, head `b8d88a5`): `docs/*-0.37.0-M6.5.md`
  (COVERAGE, DECISIONS62, ENDURANCE, ENGINES, PERFORMANCE, POSTFLOP, QUALITY, SOLVER-ANALYSIS-UI, STRATEGY-STORE,
  TEST-EXPECTATION-CHANGES), `release-0370-m65.json`, `evidence/0.37.0-m65/` and the git log.
- 5.36 solver tree (`<dev>/em536/src`, head `8d5f383`): RELEASE-5.36.md, BUILD-5.36.md, SOLVER-API-1.0.md, CHANGELOG.md, README.txt.
- The Milestone 6.4 reports, for the "before" figures.
- CI results not stored in either tree (5.36 Windows CI, Workbench suites, endurance round 2, final validation runs 49540279653 and
  49566816623, Linux-only reruns 49595270742 and 49627199083), as recorded by the release team from the job logs and the raw TAP
  files on the results branches. Each is named as such where it is used.
- 5.36 Windows CI regression classification: `release-5.36/WINDOWS-CI-REGRESSION-5.36.md` on branch eightmax-5.36.

Companion reports:
- `EightMax-0.37.0-Milestone-6.5-Solver-API-and-Engines.md`
- `EightMax-0.37.0-Milestone-6.5-Compatibility-and-Rollback.md`
- `EightMax-0.37.0-Milestone-6.5-Coverage-Before-After.md`
- `EightMax-0.37.0-Milestone-6.5-62-Decisions.md`
- `EightMax-0.37.0-Milestone-6.5-Mathematical-Report.md`
- `EightMax-0.37.0-Milestone-6.5-CPU-GPU-Memory-Report.md` (deliverable 10)
- `EightMax-0.37.0-Milestone-6.5-Endurance-Report.md` (deliverable 11)
- `BUILD-IDENTITY-0.37.0-Milestone-6.5.json` and `DELIVERABLES-0.37.0-Milestone-6.5.sha256` (deliverable 14)
- `EightMax-0.37.0-Milestone-6.5-PC-Test-Instructions.md`

## 1. Deliverables

| application | file | SHA-256 | bytes | where |
|---|---|---|---:|---|
| EightMax Test Workbench 0.37.0 M6.5 | `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip` | `441582d54785c96cb0fd0047f36ac65096a1b743ca0faa05681e332934444a65` | 102,291,740 | PTO branch `workbench-0370-milestone-6.5`, commit `6f03ce7a` (RC2) |
| EightMax 5.36 | `EightMax-Windows-5.36.zip` | `5ebd762378bbb96bb5c34e6d1a4d444f41e9ef247b0f83d922ae6d0ee0f4fe77` | 101,463,402 | PTO branch `eightmax-5.36`, `release-5.36/` |
| EightMax 5.36 (files beside) | `EightMax-5.36-evidence-beside.zip` | `364ce9afb667700d8e818a3fbf82422d0d0fe3305942be8108d195444914fc84` | 10,813,942 | same |

All three hashes and sizes were recomputed from the files for this report.

**Release candidates.** RC1 (SHA-256 `32db7fd7f7a2f75d8c595cb619b85aa08de4c92d2d62e63188e06c681169426d`, commit `ed7c5a7a`) is
superseded. Its final validation run 49540279653 found defects in the endurance harness (orphan identity by process ID only) and in
one runner test (fake tool on another drive), and was cancelled (section 11). RC2 contains only those tool and test fixes; no analysis
or solver code changed.

The Workbench ZIP (RC2):
- has 2299 entries, the longest 120 characters;
- has 1798 files byte-identical to 6.4 and 501 new or changed;
- was verified by the release team after extraction into a path with spaces, and in run 49566816623 (2298 of 2298 files verified);
- bundles `solvers/eightmax-5.36/mwcli.exe` (byte-identical to the 5.36 release `mwcli.exe`, recomputed), the 5.35 legacy engine,
  the 5.1 rollback and its own Node runtime. It is therefore the **combined standalone package**: no Python or Node installation is
  needed.

5.36 programs (build `7f8469d8a33cab7f`; recomputed from the 5.36 ZIP and the 5.36 tree root):

| program | SHA-256 |
|---|---|
| `mwcli.exe` | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` |
| `EightMax.exe` | `fd4e01a2bb93b33d3f5435e94973d458977a65115e681966addb9ede8bfdeb9b` |
| `gpustress.exe` | `8d4ad9113318c6b4d40ecd9439647b89428df6492f77c109d080ed567fca8c01` |
| `eqtime.exe` | `ee2ef0b80d54b0be66409467ca997538d1964505bd48e00bb68606094c2d2a0c` |
| Linux `mwcli` (`validation/5.36/linux-bin/mwcli`) | `66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34` |

No Workbench executable was rebuilt. The desktop host, input, test table, capture, WGC, `node.exe`, the 5.1 `native/mwcli.exe` and
the 5.35 `mwcli.exe` are byte-identical to Milestone 6.4 (`release-0370-m65.json`; recomputed from the ZIP).

## 2. Completed work

| package | what was delivered | main source |
|---|---|---|
| S, S2, S3, S4 (solver) | EightMax 5.36, summarised below | RELEASE-5.36.md, BUILD-5.36.md |
| W (engines) | engine manager, summarised below | docs/ENGINES |
| T (postflop) | routes by root street and live seats, summarised below | docs/POSTFLOP |
| C (coverage) | static coverage matrix; the 134-cell sample re-run with the 6.5 routes; the 62-decision study harness; one-run quality checks attached to every native result; quality gate `enforce` by default | docs/COVERAGE 1 to 8 |
| Q (quality) | `analysis/quality.cjs`, summarised below | docs/QUALITY |
| P (store) | content-addressed strategy store and checkpointed training runner (progress, pause, resume, cancel, interrupted recovery, corruption refusal) | docs/STRATEGY-STORE |
| M, M2 (measurements) | thread sweeps, memory and GPU benchmarks, measured hardware rule v2 (provisional), heads-up DCFR budgets, EV-sample default 200,000, table limits at 2048 / 4096 MiB, the 134 cells with `--run-hu`, the complete 62-decision study (978 entries, 0 NOT RUN) | docs/PERFORMANCE, COVERAGE 9, DECISIONS62 |
| U (UI) | Solver Analysis panel section 7, summarised below | docs/SOLVER-ANALYSIS-UI |
| E (endurance) | 1 / 4 / 8-hour harness with 11 judged rules | docs/ENDURANCE |
| R (release) | ZIP entries at most 120 characters, files under 100 MiB, verify step that extracts and checks every file; 61 long-path files relocated byte for byte (`evidence/RELOCATED-PATHS-0370m65.json`) | `release-0370-m65.json` |

**Package S, S2, S3, S4 (solver).** EightMax 5.36:
- reserved tables: no second copy is needed to grow;
- new verbs `--capabilities`, `--ranges`, `--hardware`;
- heads-up DCFR in mwcli: `--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64`;
- Solver API 1.0.0;
- `--hardware` rule v2;
- release build `7f8469d8a33cab7f`, and the release archive.

**Package W (engines).** Engine manager `analysis/engine-manager.cjs` with:
- one manifest per engine folder;
- a shipped trust store and a user trust store;
- verify, select, rollback and install / replace through `ENGINES.cmd`;
- a Linux development override.

**Package T (postflop).** Routes by root street and live seats: `preflop-mccfr` (the 6.4 translation, byte for byte),
`mw-mccfr-postflop` (3 to 6 live seats), `hu-dcfr` (2 live seats). The linked analysis `analyzeLinked` passes ranges from stage to stage.
Result format version 2. Independent Python reference `tools/standalone-spec-0370m65.py`.

**Package Q (quality).** `analysis/quality.cjs` with these checks: row-trained, visits, seed / budget stability, ev-ci95,
continuation and range fallback, hu-exploitability, multiway deviation gain (a lower bound). Reference games with independent answers
(AKQ, clairvoyance, half street, push/fold).

**Package U (UI).** Solver Analysis panel section 7: engines, hardware, run (pause / resume / cancel), progress, result, store,
compare, export (JSON and an offline HTML page).

## 3. Engine replacement

Sources: docs/ENGINES 3 and 7; `release-0370-m65.json`.

| engineId | build | status | program SHA-256 | role |
|---|---|---|---|---|
| `eightmax-5.36` | `7f8469d8a33cab7f` (API 1.0.0) | **supported, the default** | `3f50fa09...17bd` (5,188,608 bytes) | the unchanged 5.36 release program |
| `eightmax-5.35` | `2e68f567199245a4` | legacy (selectable, never competes for the default) | `621f81b1...a841` | regression comparisons |
| `eightmax-5.1-rollback` | `7d08acc7eb4577ee` | rollback (never the default) | `b3e675bf...2f72` (`native/mwcli.exe`, unchanged) | rollback |

- **Default.** The newest usable `supported` engine. If 5.36 is rejected (for example a changed file), the default falls back to
  5.35 and the rejection is listed with its code.
- **Result compatibility.** 5.36 lists 5.35 (`2e68f567199245a4`) in `resultCompatibleWith`. For every training 5.35 completes, 5.36
  gives the same states, node outputs, EV bits and gain bits (SOLVER-API-1.0.md 3.4; RELEASE-5.36.md, compatibility suite 70 of 70).
  A cached 5.35 state may therefore be reused by 5.36. The reverse is not true.
- **Install / replace / rollback without a Workbench rebuild.** The trust entry comes only from a trust file the user names
  (`engine-install/TRUSTED-ENGINES-ADDITION-eightmax-5.36-release.json`). Program pins are in the tests, never only in the trust store.
- **Still pinned to 5.35:** the 6.4 launcher `RUN-SOLVER-ANALYSIS.cmd` and the 6.4 verbs without `--engine-manager` still run the pinned
  EightMax 5.35 program, as in 6.4 (docs/ENGINES, introduction). The 6.5 entry points and the service use the manager.
- **On Windows with the real 5.36 release:** the engine install / rollback test is PC choice E, **NOT RUN**.

## 4. Per-street coverage, before and after (134-cell sample)

Sources: docs/COVERAGE 9.2. Evidence: `evidence/0.37.0-m65/m2-study/b1/` (CI study round b1, run 49079929385, 5.36 build
`4ad76a7d1c929d0c`, which computes the same bytes as the release build on every compared output, RELEASE-5.36.md S3/S4).

Two counts are used:
- "Usable (T rule)": a recommendation of class approximate.
- "With quality": usable and no one-run quality check failed. This is what the default gate (`enforce`) shows.

| street | cells | before: 6.4 PC usable | 6.4 settings on 5.36: usable / with quality | 6.5 defaults: usable (T rule) | 6.5 defaults: with quality | 6.5 target (usable) | target met? |
|---|---:|---:|---|---:|---:|---|---|
| preflop | 71 | 66 / 71 | 66 / 1 | 68 (95.8 %) | 6 (8.5 %) | 98 % | **FAIL** |
| flop | 22 | 6 / 22 | 6 / 2 | 15 (68.2 %) | 12 (54.5 %) | 90 % | **FAIL** |
| turn | 20 | 0 / 20 | 4 / 0 | 16 (80.0 %) | 12 (60.0 %) | 80 % | met under the T rule only; **FAIL** with quality |
| river | 21 | 0 / 21 | 5 / 1 | 16 (76.2 %) | 16 (76.2 %) | 80 % | **FAIL** |
| total | 134 | 72 / 134 | **81 / 4** | **115** | **46** | - | - |

The percentages are shares of cells that met the rule, not accuracy.

Failed quality checks at the 6.5 defaults:
- `ev-ci95` 64;
- `continuation-fallback` 53;
- `row-trained` 3.

Heads-up memory refusals at the 6.5 defaults: 16 cells (flop 7, turn 4, river 5). Their DCFR flop needs an estimated 6819.2 to
22,668.7 MiB, above the 6000 MiB of the 16 GB PC rule. Each is labelled `hu-memory-refused` and never substituted.

Budget step-down: 16 cells stepped from 500,000 to 250,000 deals at the table limit, each labelled.

Wall time for the 134 cells: 1002.1 s at the 6.4 settings, 29,572.6 s at the 6.5 defaults. The heads-up flops dominate.

## 5. Decisions resolved: the 62 decisions 6.4 could not answer

Source: docs/DECISIONS62; evidence `evidence/0.37.0-m65/decisions62/`. The study ran on CI (rounds b1 and b2) with 978 entries and 0
NOT RUN. Budgets were 100,000 to 4,000,000 deals, MCCFR at 4096 MiB, and DCFR at 6000 MiB with 4 threads.

By street (each decision on its 6.5 route):

| street | decisions | usable (T rule) at some budget | usable with quality checks at some budget | never usable with quality |
|---|---:|---:|---:|---:|
| preflop | 5 | 2 | 0 | 5 |
| flop | 16 | 13 | 11 | 5 |
| turn | 20 | 16 | 13 | 7 |
| river | 21 | 16 | 16 | 5 |
| **total** | **62** | **47** | **40** | **22** |

By study:

| study | decisions | usable with quality checks |
|---|---:|---:|
| hu-dcfr | 44 | 32 |
| postflop-rooted | 13 | 8 |
| preflop-rooted (the 6.4 analysis) | 62 | **0** (11 usable by the T rule) |

The 40 decisions usable with quality checks come from hu-dcfr (32) and postflop-rooted (8); none is preflop-rooted.

- **4,000,000 deals never fit at 4096 MiB.** Every 4M entry of every study reached the table limit.
- **hu-dcfr: 12 decisions are never usable.** Their DCFR flop needs 6773 to 22,668.7 MiB. 11 of them are above the solver guard maximum
  of 8192 MiB, so this engine cannot solve them at any setting.
- **DCFR solve cap.** 4 entries stopped at the 3600 s cap (`solver-timeout`). This is an open issue.
- **hu-mccfr comparison rows** (labelled, never counted as hu-dcfr): 39 of 44 with quality, but budget stability fails more often
  (55 of 80 pairs).

The 6.4 refusal "62 unsuccessful decisions" is therefore reduced to 22 decisions that are never usable with quality checks on the 6.5
route. Those 22 are listed by name in DECISIONS62 6.

## 6. Convergence

Sources: docs/QUALITY 5 (reference games, Linux, 5 seeds, single thread) and docs/DECISIONS62 4 and 8.

**Reference games.** These are exact best responses on games with known answers.
- The engine's exact best response equals an independent one to within 2.4e-15 bb on all 250 MCCFR runs of 5.36.
- 5.35 and 5.36 gave byte-identical states in 250 of 250 runs.
- MCCFR exploitability falls from 0.011 to 0.091 bb at 10,000 deals to 1.9e-6 to 0.005 bb at 5,120,000 deals. The endpoint slope is
  -0.46 to -0.58 on the rivers and -1.39 on push/fold.
- DCFR falls with an endpoint slope of -0.95 to -1.18 against iterations, to 4.9e-5 to 1.2e-3 bb at 5,120 iterations.
- These are exploitability figures of the solved models, not accuracy claims about real poker.

**Stability checks are conservative.** A small exploitability does not mean frequencies close to the answer. Push/fold at 80,000
deals has 0.0023 bb exploitability, yet its largest frequency distance is 0.21. On games with equilibrium sets (AKQ, clairvoyance,
half street), seed-stability fails at every budget. Every MCCFR result there stays `insufficiently-trained`. An equilibrium-invariant
measure is not implemented (open issue).

**Budget stability in the 62-decision study** (B vs 2B pairs where both entries are usable):

| study | PASS | FAIL |
|---|---:|---:|
| preflop-rooted | 8 | 7 |
| postflop-rooted | 25 | 7 |
| hu-dcfr | 29 | 32 |
| hu-mccfr | 25 | 55 |

**DCFR iterations to 0.5 % of the pot (study).** Every DCFR stage that ran reached the target:

| stage | stages | iterations | time |
|---|---:|---|---|
| flop | 123 | 10 / 90 / 320 (min / median / max) | 1.4 / 197.2 / 2897.3 s |
| turn | 90 | at most 140 | at most 5.9 s |
| river | 44 | at most 130 | at most 0.07 s |

Four entries hit the 3600 s cap before reaching it.

**Quality gate and EV samples.** The EV-sample default is now 200,000. At that size `ev-ci95` passes on 4 of 7 measured cells,
against 1 of 7 at 20,000 (PERFORMANCE 10). At 20,000 deals `ev-ci95` fails, so preflop-rooted results at that budget are
`insufficiently-trained` under the enforced gate (docs/COVERAGE 4, real 20,000-deal linked tests). One cell (`A:c8:100bb:BB:facing-co-open`)
would need about 24.3 million samples by the fitted law, above the engine maximum of 2,000,000. It cannot pass by samples alone.

## 7. Fallback reduction

Source: docs/COVERAGE 9.6.

| where | before | after (6.5 defaults) | reduced? |
|---|---|---|---|
| first-integration hand, largest action continuation-fallback share | 0.9976 at the 6.4 settings; 46.58 % in the 6.4 document's PC run | 0.4659 (class insufficiently-trained); 0.4388 at 1,000,000 deals | about the 6.4 PC figure: **not reduced** |
| 134 cells, largest continuation-fallback share | 1.0 | 1.0 (`C:c6:100bb:facing-4bet`) | **NOT reduced** |
| 134 cells, median over the same 79 cells | 0.86 | 0.359 (lower in 72 of 79 cells) | reduced |
| 134 cells, cells with share >= 0.25 (same 79) | 66 | 51 | reduced |
| 134 cells, largest stage-range fallback share | 0.855 (22 cells above 0.25) | 0.178 (0 cells above 0.25) | reduced below its threshold |

Every result above a threshold is classed `insufficiently-trained` and shown with its measured share. None is hidden.

## 8. CPU and GPU

Details: `EightMax-0.37.0-Milestone-6.5-CPU-GPU-Memory-Report.md` (from docs/PERFORMANCE).

- **Determinism.** One state SHA-256 at every thread count (1 to 8, automatic and fixed thread choice, 5.35 = 5.36). A checkpoint
  resumed on another thread count gives the uninterrupted state: PASS.
- **Clean scaling.** Only 2 threads on the 4-CPU development machine: deal stream 1.523x to 1.757x. A request for 4 threads ran on 2.
  The shared stream uses 1 thread.
- **Hardware rule v2 (provisional).** threadsShared 1, threadsDeal = min(logical, 2), batchDeals 8,
  memoryMiB = min(available x 0.5, 16384). Heads-up DCFR uses 4 threads and 6000 MiB on the 16 GB PC. The 24-thread sweep (PC
  choice T) is NOT RUN.
- **GPU.** CUDA is NOT RUN (no device here; PC choice G). OpenCL ran on a CPU implementation (pocl) only: 12 of 12 exact-hu agreements,
  which is not a GPU result. The engine has no GPU training path, and hand scoring (the only GPU-movable stage) is below 0.6 % of
  training time.

## 9. Memory and endurance

Details: the CPU-GPU-Memory report (section 6) and `EightMax-0.37.0-Milestone-6.5-Endurance-Report.md`.

**Table limit, first-integration spot (docs/PERFORMANCE 11):**

| memory argument | 5.35 | 5.36 |
|---:|---|---|
| 2048 MiB | 731,132 deals | 1,178,385 deals |
| 4096 MiB | 1,528,538 deals | 2,000,000 deals completed |

Why 5.35 stops at 731,132 is undetermined. 5.36 uses less peak RSS than 5.35 at equal deals.

**Endurance:**

| run | result |
|---|---|
| 10 min, Linux | PASS 3 of 3 |
| 1 h, Windows and Linux (CI round 2) | PASS, 11/11 rules each |
| 1 h, Windows, RC1 (run 49540279653) | FAIL on the "no orphan process" rule only (492 findings, all Windows system processes whose parent process ID had been reused from an ended engine process: a harness defect, fixed in RC2); every other rule passed, 636 jobs, 0 unexpected |
| 1 h, Linux, RC1 (run 49540279653) | PASS |
| 1 h, Windows, RC2 (run 49566816623) | PASS: 60 min, 5.36 build `7f8469d8a33cab7f`; 2151 jobs, 0 unexpected, 0 skipped; working set +3.2 MB (allowed 85.1), private bytes +11.4 MB (allowed 92), handles -0.3 (allowed 64), threads -0.5 (allowed 4); orphans 0, temp files 0; calc-ref drift 1880.8 -> 2060.9 ms (limit 3071.2) |
| 1 h, Linux, RC2 (run 49566816623) | PASS: 60 min, 5.36 Linux build (dev-override); 3979 jobs, 0 unexpected; RSS +10.5 MB (allowed 99.2), fds and threads 0 change; orphans 0, temp 0; drift 1416.7 -> 1417 ms |
| 4 h, Windows, RC2 (run 49566816623) | PASS: 240 min, 5.36 build `7f8469d8a33cab7f`; 10667 jobs, 0 unexpected, 0 skipped; working set +6.2 MB (allowed 87.7), private bytes +8.4 MB (allowed 96), handles -0.1 (allowed 64), threads -0.2 (allowed 4); orphans 0, temp files 0; calc-ref drift 1441.3 -> 1644.3 ms (limit 2412) |
| 8 h (PC choice D) | **NOT RUN** |

No leak was confirmed. Orphan processes and temp files: 0 real findings (the 492 RC1 findings were reused process IDs, not orphans). Handles / fds and threads: bounded. The stepwise idle RSS floor
(0.2 to 1.2 MB/min over 10 minutes): the 4-hour Windows run (run 49566816623) showed no such creep: working set slope 0.02 MB/min, growth 6.2 MB of 87.7 allowed over 240 min; the 8-hour PC run (NOT RUN) remains.

## 10. Defects fixed and remaining

### 10.1 Fixed in this milestone

| defect | fix | source |
|---|---|---|
| 6.4 ZIP: 61 entries longer than 120 characters (longest 178), so Windows Explorer failed in a deep folder ("Path too long") | files relocated byte for byte; entries limited to 120 characters; verify step | `release-0370-m65.json` `zipLimits` |
| solver DCFR allocation guard `EIGHTMAX_MEMORY_MIB` (default 4096) refused every flop above 4096 MiB whatever the memory argument | the bridge sets it to min(memMiB, 8192) per heads-up child | PERFORMANCE 9.4 |
| hardware rule v1 extrapolated a 5-thread "knee" from one point | v2 recommends measured counts only | PERFORMANCE 4 (M1-R1) |
| thread-sweep reference default (2,000,000 deals) was above the 2048 MiB limit | default 1,000,000 and a fit check | PERFORMANCE 7 (M1-R3) |
| memory benchmark reported an estimate-vs-peak PASS without a comparison | compares only above the process floor; NOT RUN otherwise | PERFORMANCE 5 (M1-R8) |
| ICM `--ev` ci95 (payout units) compared with a bb threshold | ev-ci95 NOT RUN for ICM, with the reason | COVERAGE 4 (C-R1) |
| study tools: preflop-rooted rows refused `unknown limit hu`; hu-mccfr rows took the DCFR route | fixed in `5f81eca`; affected rows re-run in round b2 | DECISIONS62 1 |
| Windows: fsync needed a writable handle (runner, store); endurance judgement key under PowerShell 5.1 | fixed | commit `81cb28a` |
| endurance: pin leak (Linux CI); Ctrl+C reaching the service; temp folder left by a killed harness; end-of-run race | fixed, with real tests | commit `f54491d`; ENDURANCE 5 |
| runner: endurance exit 5 reason; thread-sweep NOT RUN parts could read as PASS | fixed (merge review R-1, R-2) | commit `b8d88a5` |
| 5.36: intermittent v510 test FAIL (the test asked two processes to agree on a timing-driven decision) | test checks the scheduler rule per process; 30 of 30 runs passed | RELEASE-5.36.md, package S4 |
| endurance Windows (found by run 49540279653): the orphan check identified a process by its ID only, so Windows system processes with a reused parent ID were reported (492 findings) | process identity = ID + creation time; a reused ID is dropped; a new test covers the reused-ID and the real-orphan case | RC2, commit `6f03ce7a` |
| runner R-1/R-2 test (found by run 49540279653, full m65: 1817 passed, 1 failed): its fake tool was put in the temp folder on C: while the app was on D:, where no relative path exists | the test creates its fake tool inside the app folder when temp is on another drive | RC2, commit `6f03ce7a` |
| workflow `ui` gate (run 49540279653): a skipped test was counted by its name | fixed; the tests themselves had 0 failures | commit `28578ba8` |
| workflow `clean` job (run 49540279653): a PowerShell function returned an array | fixed; the tests themselves had 0 failures | commit `28578ba8` |
| workflow `linux` job limit of 150 minutes too short (run 49595270742 cancelled while re-running failed files alone) | limit 270 minutes; no test, per-test timeout or rule changed | commit `3a9e128b` |
| workflow `linux` job (runs 49540279653 and 49566816623): `RESULT: PASS` lines counted with grep -c, including the indented nested 6.4/6.3 runner lines (6 of 3) | counts top-level `^RESULT: PASS` lines only; a rerun of a failed file absent from the 6.4 ZIP is recorded as "absent" | commit `c56aebe6` (first Linux-only rerun of RC2 (run 49595270742) CANCELLED at the 150-minute job limit (not a test failure); second (run 49627199083, limit 270 min) **INVALID**) |
| workflow `linux` job (runs 49540279653, 49566816623, 49595270742 and 49627199083): an alone rerun of a failed file, and the 6.5 suite, were judged by `# fail 0` only; Node reports a test killed by --test-timeout as cancelled, so a cancelled test (solver-analysis-ui-0370m65) counted as a pass | an alone pass needs exit 0, `# fail 0` and `# cancelled 0`; the suite needs `# fail 0` and `# cancelled 0`; per-file --test-timeout 1,800 s (was 600 s), the largest per-test limit any test declares | commit `dcf29f65` (found after run 49627199083; third Linux-only rerun, run 49655342971, **PASS** by the workflow's rule with a WARNING) |

### 10.2 Remaining (open)

| issue | effect | source |
|---|---|---|
| DCFR solve cap 3600 s is not enough for every range (4 study entries `solver-timeout`) | those analyses end refused; no sufficient cap was measured | PERFORMANCE 9.5, DECISIONS62 8 |
| heads-up trees above 6000 MiB (16 GB PC) or above 8192 MiB (the engine maximum) | 16 of 134 cells and 12 of 62 decisions refused (`hu-memory-refused`) | COVERAGE 9.2, DECISIONS62 8 |
| preflop-rooted analysis of postflop decisions: 0 of 62 with quality | the linked route is needed for postflop | DECISIONS62 8 |
| largest continuation fallback share not reduced (1.0 in at least one cell) | such results are `insufficiently-trained` | COVERAGE 9.6 |
| per-street targets not met (section 4) | - | COVERAGE 9.2 |
| `ev-ci95` fails in 64 of 134 cells at 200,000 samples; one cell cannot pass by samples | - | COVERAGE 9.4, PERFORMANCE 10 |
| seed / budget stability cannot tell an equilibrium set from undertraining | conservative false alarms | QUALITY 5.3, 9 |
| why 5.35 stops at 731,132 deals | undetermined (instrumented run NOT RUN) | DECISIONS62 7 |
| endurance workload covers preflop only | postflop / linked / DCFR routes not soaked | ENDURANCE 2.1 |
| `RUN-SOLVER-ANALYSIS.cmd` and the 6.4 verbs still use the pinned 5.35 | 5.36 only through the 6.5 entry points | ENGINES introduction |
| no timing re-measured with the final build `7f8469d8a33cab7f`; the CI performance job (`ci-perf-job.yml`) NOT RUN | timings belong to the measured builds | PERFORMANCE 8 |
| idle RSS floor creep (0.2 to 1.2 MB/min over 10 min) | not seen in the 4-hour Windows run (slope 0.02 MB/min, 6.2 MB of 87.7 allowed); the 8-hour PC run (NOT RUN) remains | ENDURANCE 5.3 |
| 5.36 Windows CI regression job FAIL: 18 failures, of which 16 test defects, 1 known pre-existing (c1d520), 1 open warning (v52 native host study, cause not established); 0 attributed to 5.36 | the tests are not corrected in 5.36 because that changes the build id; a patch is prepared for the next solver release | `release-5.36/WINDOWS-CI-REGRESSION-5.36.md` (branch eightmax-5.36) |
| Linux suites under parallel load in run 49566816623: 6.5 suite 1 fail, 1 cancelled and 6.4 suite 1 fail (files engine-manager-0370m65, host-slots-0370m62, solver-analysis-ui-0370m65) | engine-manager-0370m65 and host-slots-0370m62 passed alone three times (load-sensitive); solver-analysis-ui-0370m65 was CANCELLED alone in runs 49566816623 to 49627199083 (its real-engine 4K test needs about 631 s, above the old 600 s per-file cap); in run 49655342971 (1,800 s cap) it passed in the suite and was not rerun alone; engine-manager-0370m65's timeout test failed again in that suite (WARNING, cause not proven; test fix written as EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch, not applied) and passed alone three times | runs 49566816623 to 49655342971 |

## 11. Tests and CI

| run / suite | result | source |
|---|---|---|
| 5.36 Windows CI run 49526134330 | `test_windows.ps1` 126 passed, 0 failed, 0 skipped; host tests all pass (multiway bit-identical to JavaScript); compatibility vs 5.35: success; `build-linux` on a clean runner rebuilt all four Windows programs byte-identical | CI record (release team) |
| 5.36 self-test fix, run 49527344216 (round 4, head 3c8b07e2) | build-windows PASS, build-linux PASS (Windows programs rebuilt byte-identical), compat PASS; self-tests 47/48/49/57/571 all exit 0 (fix worked); `test_windows.ps1` 126 passed, 0 failed, 0 skipped; regression **FAIL**: 898 passed, 24 failed, 112 skipped (hardware-dependent: 48 ran, 43 skipped) | CI record (job logs) |
| 5.36 Windows CI round 5, run 49549142817 (head 4edb3d77, CI environment only) | build, self-tests, `test_windows.ps1` (126/0/0) and compat PASS; regression **FAIL**: 904 passed, 18 failed, 112 skipped; classified in section 11.1 | CI record (job logs) |
| 5.36 package S4 full regression with the host tests (Linux, release build) | 1033 top-level tests: 995 PASS, 0 FAIL, 38 SKIPPED | RELEASE-5.36.md, package S4 (g) |
| 5.36 package S4 checks | compatibility suite 70 of 70; self-tests 247 passed; heads-up paths 7 of 7 solutions, 42 of 42 node outputs identical | RELEASE-5.36.md |
| Workbench full Node suite (Linux, development container, earlier tree before RC2) | 1949 tests: 1830 pass, 0 fail, 119 skipped | CI record (release team) |
| Workbench development CI round 3, Linux | 254 tests: 249 pass, 0 fail, 5 skipped | CI record |
| endurance round 2, 1 h, Windows and Linux | PASS, 11/11 rules each | CI record |
| final validation of RC1, run 49540279653 (cancelled after its defects were found) | PASS: plan, package, pin536, launcher S, launcher 64N, launcher 64I, profile, startup, dialog, full (m64), endurance Linux 1 h. FAIL: ui and clean (workflow defects only, tests 0 failures; fixed in `28578ba8`); full (m65) 1817 passed, 1 failed (runner test defect); endurance Windows 1 h (orphan rule only, harness defect); linux (workflow counting defect; solver-analysis-ui-0370m65 re-run alone was CANCELLED three times, not a pass). Launcher V and I: NOT RUN by design | CI record (job logs) |
| Linux suite of RC2 (local container) | 1950 tests: 1786 passed, 0 failed, 164 skipped (engine variables unset) | release team |
| final validation of RC2, run 49566816623: package | PASS: 2298 of 2298 files verified after extraction | CI record (job logs); request `ci-request-0370m65.json` |
| run 49566816623: pin536 | PASS: EightMaxBuild=7f8469d8a33cab7f on Windows; program SHA-256 matches | CI record |
| run 49566816623: ui | PASS: 35 tests, 31 pass, 0 fail, 4 skipped | CI record |
| run 49566816623: clean | PASS: 5.35 standalone and 5.36 standalone RESULT OK; the engine-install item NOT RUN (no engine folder on a clean machine) | CI record |
| run 49566816623: dialog, startup, profile | dialog PASS; startup PASS (115 passed, 0 failed, 5 skipped); profile PASS | CI record |
| run 49566816623: full (m65) | PASS: 144 checks passed, 0 failed, 5 skipped; unit suite 1819 passed, 0 failed, 131 skipped | CI record |
| run 49566816623: full (m64) | PASS: 144 checks passed, 0 failed, 5 skipped; unit suite 1649 passed, 0 failed, 69 skipped | CI record |
| run 49566816623: launcher S, 64N, 64I | PASS (S: 5.35 alone and 5.36 alone reproduce the committed expectations, build ids 2e68f567199245a4 and 7f8469d8a33cab7f) | CI record |
| run 49566816623: launcher I | job exit 1 by design: startup PASS, suites PASS (62 tests skipped); choice E "install an engine folder" NOT RUN (PC test) | CI record |
| run 49566816623: launcher V (3840x2160 at 125 %, virtual display) | job exit 1 by design: only ui65 (4K Solver Analysis panel test) NOT RUN; it needs Playwright and the Linux engine builds; in the Linux job it was cancelled at the 600 s per-file timeout in runs 49566816623 to 49627199083 and passed in the 6.5 suite of run 49655342971 (1,800 s limit, virtual display); local pass (631 s) | CI record |
| run 49566816623: endurance 1 h, Windows and Linux | PASS, both (section 9) | CI record |
| run 49566816623: linux | **FAIL** by the workflow counting defect (6 of 3 RESULT lines); also a real non-pass: solver-analysis-ui-0370m65 CANCELLED alone three times (see below). 6.5 suite: 1950 tests, 1896 pass, 1 fail, 1 cancelled, 52 skipped (0 for want of a real engine); 6.4 suite: 1718 tests, 1666 pass, 1 fail, 51 skipped. Re-run alone three times: engine-manager-0370m65 (17 pass, 1 skipped, 0 cancelled) and host-slots-0370m62 passed (load-sensitive, not hidden); solver-analysis-ui-0370m65 was CANCELLED each time (5 pass, 1 cancelled: the real-engine 4K test hit the 600 s per-file timeout), not a pass. Runner startup / suites / m64:all top-level RESULT: PASS | CI record |
| run 49566816623: endurance Windows 4 h | PASS (240 min, 10667 jobs, 0 unexpected, 11 of 11 rules; section 9) | CI record |
| first Linux-only rerun of RC2, run 49595270742 (`c56aebe6`) | **CANCELLED** at the 150-minute job limit (not a test failure); 6.5 suite 1949/1895/0 fail/2 cancelled (600 s timeouts under load)/52; 6.4 suite 1718/1665/2 fail/51; the raw runner log shows the 3 expected top-level RESULT: PASS lines (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes) and the engines mode's RESULT: FAIL for 2 NOT RUN items, as in run 49566816623; the workflow's own count did not run before the cancellation; re-run alone, capture-029, host-slots-0370m62 and linked-analysis-0370m65 passed three times each; solver-analysis-ui-0370m65 was CANCELLED twice (600 s per-file timeout), not a pass | CI record |
| second Linux-only rerun of RC2, run 49627199083 (`3a9e128b`, job limit 270 min) | **INVALID**, not a pass: GitHub reports success, but the workflow judged a cancelled test as passed (workflow defect, fixed in dcf29f65). 6.5 suite 1950 tests, 1897 pass, 0 fail, 1 cancelled (solver-analysis-ui-0370m65), 52 skipped (0 for want of a real engine); 6.4 suite 1718 tests, 1666 pass, 1 fail (host-slots-0370m62 Mono eight-slots test), 51 skipped; host-slots-0370m62 passed alone three times in both trees; solver-analysis-ui-0370m65 alone was CANCELLED three times (5 pass, 1 cancelled each), wrongly logged as pass; the workflow's count read 3 of 3 top-level RESULT: PASS | CI record (job log, raw TAP files) |
| third Linux-only rerun of RC2, run 49655342971 (`dcf29f65`) | **PASS** by the workflow's rule, with a WARNING (GitHub success; linux step exit 0). 6.5 suite 1950 tests, 1897 pass, 1 fail, 0 cancelled, 52 skipped (0 for want of the Linux engines set in CI, by the workflow's rule; 29 skip for want of the native engine EIGHTMAX_TEST_CLI, 6 for FFmpeg, 1 Windows only, the rest without a reason; skips are not passes); the real-engine 4K browser test of solver-analysis-ui-0370m65 (3840 x 2160 at 125 %) passed in the suite (ok 1515), the first CI pass of that test; the one failure is engine-manager-0370m65 'M6.5 timeout: a hanging engine and its child are killed by the bridge runner' (a killed process was still present at the check; the same failure as in run 49566816623), and that file passed alone three times (17 pass, 1 skipped (Windows only), 0 fail, 0 cancelled each); 6.4 suite 1718 tests, 1665 pass, 2 fail (capture-029 JSON parse error; http-029 'Address already in use'), 51 skipped; capture-029 and http-029 passed alone three times in both trees; the workflow's count read 3 of 3 top-level RESULT: PASS (startup, suites, m64:all; with 1 SKIPPED and 1 NOT RUN item, not passes); the engines mode printed RESULT: FAIL for 2 NOT RUN items, as in the earlier runs (outside the workflow's count). WARNING: the timeout test failed in 2 of the 4 CI suite runs under parallel load and in 0 of 360 local runs at 24-way parallelism; the test took 1,211 ms, so the bridge's 3,000 ms kill grace was never used, which means both processes had already closed their output pipes (a child left running would hold them open); the test's alive() already treats a zombie as gone, so the likely race is a process checked just before it became a zombie, or reaped between kill(pid, 0) and the /proc read (an ENOENT there counts as alive); the cause is not proven; a test fix (wait up to 2 s for the killed processes to go; a process that survives SIGKILL still fails) is written as EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch (the patched file passed locally, 15 pass, 3 skipped, 0 fail) and not applied, because it would change the RC2 ZIP | CI record (job log, raw TAP files on branch m65-0370-results/49655342971-linux) |
| real-engine 4K browser test alone (Linux development container, no 600 s cap) | local evidence, not CI: pass 1, fail 0, cancelled 0, 631 s | local run |

The skipped, cancelled and INVALID results are not passes. The test expectation changes of this milestone are listed with reasons in
docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md: no test was disabled, skipped or removed, and no acceptance threshold changed.

**Milestone 6.4 baseline (PC):**
- 208 solver tests passed, 0 failed, 10 skipped;
- first integration 23/23 independent comparisons, 19/19 reconstructed facts, 12/12 precomputed;
- 39/39 fault tests;
- CUDA and OpenCL detected.

Milestone 6.5 has not yet been run on the PC.

### 11.1 EightMax 5.36 Windows CI (rounds 4 and 5)

Branch eightmax-5.36, workflow `.github/workflows/eightmax-5.36-windows.yml`. The build is `7f8469d8a33cab7f` in every run, and the
Windows `mwcli.exe` SHA-256 is `3f50fa09...17bd`.

- Round 4, run 49527344216: the self-test fix worked (self-tests 47/48/49/57/571 exit 0); build, compat and `test_windows.ps1`
  (126/0/0) PASS; regression FAIL with 898 passed, 24 failed, 112 skipped.
- Round 5, run 49549142817: CI environment only, outside the build fingerprint (the delivered Windows 5.13/5.14/5.15 `mwcli.exe`
  with pinned SHA-256, LF line endings on Python's streams, an empty `libdl.a` link shim, a diagnostics step). Build, self-tests,
  `test_windows.ps1` (126/0/0) and compat PASS; regression FAIL with 904 passed, 18 failed, 112 skipped.

The 18 round-5 failures are classified in `release-5.36/WINDOWS-CI-REGRESSION-5.36.md` on branch eightmax-5.36:
- 16 test-portability or test-assumption defects (CRLF, a program copied without `.exe`, the MinGW `--gc-sections` probe link, avx2
  auto-selection by the dual-core build, the v55 desktop test missing `Documents` in the Windows save path); most are pre-existing in
  5.35;
- 1 known and pre-existing: the c1d520 native/js exploitability check, 8.674e-3 > bound 6.4495e-3, the same value as on Linux (29 of
  30 checks passed);
- 1 open WARNING: the v52 native host study; `assert(!this.paused)` fires inside Node's own HTTP client (undici). The host's HTTP and
  study code are unchanged from 5.35. The cause is not established;
- 0 attributed to the 5.36 program.

The tests were not corrected in 5.36: they are part of the build fingerprint, and correcting them would give build
`90ac14308d948018`. A patch is prepared for the next solver release. The regression job stays **FAIL**; it is documented and never
counted as a pass.

## 12. Remaining PC tests

From `EightMax-0.37.0-Milestone-6.5-PC-Test-Instructions.md`. All are **NOT RUN**.

| # | choice | what | time (instructions) |
|---|---|---|---|
| 1 | S | 5.36 and 5.35 standalone on the i7-13700F, bit for bit against the committed expectations | 1 to 3 min |
| 2 | E | engine install / rollback on Windows 11 with the real 5.36 release | 2 to 10 min |
| 3 | G | GPU benchmark: CPU, CUDA, OpenCL on the RTX 4060 Ti, hybrid, agreement | 10 to 60 min |
| 4 | V | 4K display check at 3840 x 2160, 125 % (the 6.5 panel part is NOT RUN on Windows by design; it passed in Linux CI in run 49655342971 on a virtual display; the real 4K monitor is NOT RUN) | 35 to 60 min |
| 5 | T | thread sweep 1 to 24 threads | 1 to 6 h |
| 6 | D | 8-hour endurance | about 8 h 30 min |

## 13. Estimates

These are taken from the sources; none is a promise.

| item | estimate | basis |
|---|---|---|
| PC runs S, E, G, V | about 2 h together | PC instructions |
| PC run T | 1 to 6 h (runner limit 360 min) | PC instructions; PERFORMANCE 7 |
| PC run D | about 8 h 30 min (runner limit 9 h) | PC instructions; ENDURANCE 4 |
| one analysis at the 6.5 defaults (CI runner) | measured per study entry, median / max: preflop-rooted 69.2 / 167.3 s, postflop-rooted 90.0 / 336.3 s, hu-dcfr 105.7 / 3697.5 s; one heads-up DCFR stage took up to 2897.3 s; larger budgets were refused at the table limit or timed out | DECISIONS62 5, 8 |
| 134-cell sample at the 6.5 defaults | 29,572.6 s of analysis on CI runners | COVERAGE 9.2 |
| hardware rule on the PC | expected deal-stream speed-up about 1.5x at 2 threads, until the sweep | PERFORMANCE 4 |

## 14. Next objectives

1. Close the release:
   - apply the fix written in EightMax-0.37.0-Milestone-6.5-proposed-fix-engine-manager-timeout-test.patch to the engine-manager-0370m65 timeout test (wait up to 2 s for killed processes) and
     establish its cause; it failed in 2 of 4 CI suite runs under load (WARNING in run 49655342971);
   - correct the 16 5.36 test defects in the next solver release, and establish the cause of the v52 warning;
   - run the PC tests S, E, G, V, T and D.
2. Re-derive the hardware rule from the PC thread sweep, and make it non-provisional only when every useful count is measured cleanly.
3. Measure CUDA and OpenCL on the RTX 4060 Ti (agreement first, then timings).
4. Decide the DCFR solve cap from a measurement, and find a way to handle heads-up trees above 6000 / 8192 MiB (for example a smaller
   labelled bet-size tree as an explicit opt-in). No silent substitution.
5. Reduce the continuation-fallback share where it stays at 1.0, and the `ev-ci95` failures (larger budgets where memory allows,
   linked postflop roots).
6. Add an equilibrium-invariant stability measure to the quality checks.
7. Extend the endurance workload to the postflop, linked and heads-up DCFR routes. Move `RUN-SOLVER-ANALYSIS.cmd` to the engine manager.
8. Re-measure the timings with the final build `7f8469d8a33cab7f` (CI performance job), and determine why 5.35 stops at 731,132 deals
   (instrumented run; low priority).
