# EightMax Test Workbench 0.37.0 Milestone 6.6 and EightMax Solver 5.37 - Development Report

**Summary.** Milestone 6.6 starts from Workbench 6.5 release candidate 2 (ZIP `441582d5...4a65`, dev commit 199bf55) and
from EightMax 5.36 (release build `7f8469d8a33cab7f`). It delivers EightMax 5.37 (build `7f6da16c6019e6a4`, Solver API
1.2.0) as the bundled default engine of the offline solver analysis. 5.36 (supported), 5.35 (legacy) and the 5.1 rollback
stay selectable. The milestone adds:
- two-stage EV and the opt-in `averageThenCurrent` EV policy;
- fallback by action and a value-stability measure (reported, not gating);
- a compact heads-up DCFR layout, a memory model and checkpoints;
- a resource-aware heads-up time limit and labelled abstraction;
- sharded benchmarks;
- UI explanations, ETA and a strategy database page;
- nine new endurance job kinds;
- strategy-store training history and crash recovery;
- a release CI with a compatibility matrix and a final verdict job.

Results on the 134-cell sample (B0 = Workbench 6.5 with 5.36, B1 = Workbench 6.6 with 5.37):
- quality-approved rose from 46 to 76 of 134 (preflop 6 to 31);
- availability did not change (115 of 134);
- the median continuation-fallback share fell from 36.1 % to 23.9 %.

**Every availability and quality development target is missed on the 134 cells and on the unseen set.** The B1 run itself is
INCOMPLETE (sources: `dev-records-0.37.0-M6.6/bench-b1/README.md`, `EightMax-0.37.0-Milestone-6.6-Coverage-Before-After.md`).

**Status: development complete; the release is NOT fully accepted.**
- The release CI has run four rounds. None passed: r1 FAIL, r2 FAIL, r3 CANCELLED, r4 FAIL. Round r5 is to follow on the
  fixed tree (dev commit f8bfb9b) and is PENDING; the committed request file still names round r4 (section 7).
- Windows endurance has no PASS yet: e1 NOT RUN, e2 NOT RUN, e3 FAIL / CANCELLED. Round e4 runs with the fixed harness
  (section 6).
- c1d520 is an **OPEN FAIL** on Windows: raked difference 8.674e-3 against the bound 6.450e-3. The bound was not widened.
- Hardware tests on the target PC are **NOT RUN**: 8-hour endurance, GPU on the RTX 4060 Ti, the 24-thread sweep, the Windows
  heads-up identity of the shipped `mwcli.exe`, and the 4K UI check.
- The trained run of the 2,776-situation matrix (about 185 machine hours) is NOT RUN.
- 14 heads-up cells need more than 8192 MiB.
- Thread defaults are provisional.

No result is claimed to be game-theory optimal, and no GTO accuracy percentage is stated. Every analysis result carries
`gtoClaim: false` and `accuracyVerified: false`. Percentages below are shares of cells or decisions that met a stated rule.
NOT RUN, SKIPPED, BLOCKED, CANCELLED, TIMED OUT, INCOMPLETE and PENDING are never counted as passes.

**Sources.**
- PTO branch `workbench-0370-milestone-6.6`: `dev-records-0.37.0-M6.6/**`, the six 6.6 reports at the root,
  `m66-endurance-request.json`, `ci-request-0370m66.json` and the git log (head `665ac61b`).
- Workbench dev tree (branch `dev-m66`, head `f8bfb9b`, 57 commits after 199bf55): `docs/*-0.37.0-M6.6.md`,
  `release-0370-m66.json`, `evidence/0.37.0-m66/` and the git log.
- EightMax 5.37 dev tree (branch `dev-5.37`, head `8ed533e`, 47 commits after 8d5f383): `RELEASE-5.37.md`, `CHANGELOG.md`,
  `validation/5.37/release-inputs-537.json`, `WINDOWS-CI-5.37-ROUND-3.md` / `-4.md`, `HU-CELLS-5.37-ROUND-2.md`,
  `validation/5.37/**`.

Companion reports (PTO root): `EightMax-0.37.0-Milestone-6.6-Mathematical-Report.md`, `-Coverage-Before-After.md`,
`-Investigation-Unsuccessful-Decisions-and-Regressions.md`, `-CPU-GPU-Memory-Report.md`, `-API-and-Compatibility.md`,
`-PC-Test-Instructions.md`.

## 1. Scope and priorities

Sources: `dev-records-0.37.0-M6.6/DESIGN-0.37.0-M6.6-and-5.37.md` (written 2026-12-16, binding for every package),
`dev-records-0.37.0-M6.6/recon/critique.md` section 3 (priorities P1 to P11), `dev-records-0.37.0-M6.6/recon/*.md`; Workbench
git log 199bf55..f8bfb9b and 5.37 git log 8d5f383..8ed533e. The design defines packages S1, S2+Q, S3+H, W1, B and U/E/R;
packages T, P, SP, I, R-W1, R-W2 and R-S come from the git logs, not from the design.

| priority | scope stated in the reconnaissance | packages |
|---|---|---|
| P1 Defects | launcher bypassed the engine manager; engine-manager timeout race (failed 2 of 4 6.5 CI suite runs); the 18 Windows regression failures of 5.36; the prepared 5.36 test patch | W1, S1, SP |
| P2 Mathematical accuracy of MCCFR/EV | no accuracy measure for multiway MCCFR results; no equilibrium-invariant stability measure; DCFR 16-bit error | S2, Q |
| P3 Fallback reduction | continuation fallback above 0.25 in 53 of 81 measured B0 cells, maximum 1.0 | S2, Q |
| P4 Heads-up DCFR memory | 16 heads-up refusals (estimates 6,819 to 22,669 MiB above 6000 MiB); 3,600 s solve limit; no resume | S3, H |
| P5 Postflop and multiway | every measured multiway postflop cell has 3 live seats | H, B |
| P6 Coverage benchmarks | 6.5 figures came from the superseded build 4ad76a7d; no unseen set | B |
| P7 Performance and threads | thread rules provisional; CI performance job NOT RUN | T |
| P8 Store | DCFR solutions not stored; mixed builds; `WORKBENCH_65` equality | P |
| P9 UI | no ETA; codes instead of plain language; section 7 unreachable from the shipped launcher | U, W1 |
| P10 Endurance | 8-hour PC run NOT RUN; postflop, linked and heads-up routes not in the workload | E |
| P11 CI classification and release | no verdict job; PC tests S, E, G, V, T, D NOT RUN; release gating rule for a 5.37 engine | R-W1, R-W2, R-S |

The design restates the 6.5 honesty rules unchanged (section 0.3) and adds the 5.37 compatibility rule (section 0.4):
- quality thresholds are frozen: `ev-ci95` 2 % of the pot, continuation fallback 0.25, heads-up exploitability 1 %;
- 5.37 must give byte-identical results to 5.36 for every request 5.36 completes;
- new behaviour only behind new options or verbs;
- a test expectation change needs a written reason.

## 2. Deliverables and builds

Sources: Workbench dev tree `release-0370-m66.json`, `docs/ENGINES-0.37.0-M6.6.md`; 5.37 tree `RELEASE-5.37.md`,
`validation/5.37/release-inputs-537.json`; `dev-records-0.37.0-M6.6/release-ci-r4/README.md`.

| item | identity | state |
|---|---|---|
| EightMax 5.37 | build `7f6da16c6019e6a4`, API 1.2.0, `resultCompatibleWith` [`7f8469d8a33cab7f`, `2e68f567199245a4`] | released, **not fully accepted** (c1d520 OPEN on Windows) |
| `EightMax-Windows-5.37.zip` | SHA-256 `99363813d434a2aa373ced99b5d188de09aa0892a30e7ffc6d5c15e9ffd44f01`, 103,575,837 bytes; beside archive `35e32626...cd5b` | built (branch `eightmax-5.37`, `release-5.37/`) |
| 5.37 `mwcli.exe` | `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96` | bundled as `solvers/eightmax-5.37/mwcli.exe` |
| 5.37 Linux `mwcli` | `f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3` | pinned gcc-13 13.3.0 toolchain |
| Workbench 6.6 ZIP | release CI r4 built `ee9fa98f570bf7a8ad94195d1d5eb8d36df9c2d25ad3fdf95a29df80b1e7f466` twice from tree cd5aeb7; combined package `1bd4d958...4f73` | **not the deliverable**: the r4 fix f8bfb9b changes the package; the deliverable comes from round r5 |

No Workbench executable was rebuilt. The desktop host, capture tool, input driver, test table, `EightMaxWgc.exe`,
`node.exe` and the 5.1 engine are byte-identical to 6.5, and `src/engine.js` is unchanged (`release-0370-m66.json`). The
superseded 5.37 package builds include `bb17b5fe2b7fc0b3` (S1), `94e4ca4f56a7eba9` (S2), `e8192df0b53af998` (S3) and
`247e956fd84faaab` (first T build).

## 3. Implemented work, by priority

Sources: Workbench dev git log 199bf55..f8bfb9b; 5.37 dev git log 8d5f383..8ed533e; `RELEASE-5.37.md`; Workbench
`docs/*-0.37.0-M6.6.md`; `EightMax-0.37.0-Milestone-6.6-Investigation-Unsuccessful-Decisions-and-Regressions.md` section 5.

**P1 Defects.**

Workbench, package W1:
- launcher uses the engine manager by default, keeps a 5.35 choice and prints the active engine (0454095);
- timeout race: `killTree` is awaited, `runProcess` reports `leftoverPids`, and the test's `alive()` treats ENOENT as gone
  (5fa0d68, which records 43 of 360). Stress re-run on the final test: 64 of 360 runs failed on the 6.5 bridge, 360 of 360
  passed on 6.6 (0454095; `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, W1 item 2);
- stale texts (d533edc); version 0.37.0-m6.6 with a set-based result check (8e73d00); release chain with a frozen 6.5
  manifest (7f6df0c); skipped-tests list (735cac6); review fix passes (f050891, f79f6c7).

Workbench, package SP (713144e, 4f8e5dc, merged in 35d5e71): the solver-pool init-failure race and its respawn loop. The
subtest alone under load failed in 12 of 150 runs before the fix and passed 150 of 150 after it
(`docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md`).

Solver, package S1 (3b6a712 to 68a4434): the prepared 5.36 patch applied, with its v514 defect fixed (8e46621); host
setting `EIGHTMAX_HU_CORE=gen|avx2|auto` (1af28a1); c1d520 run with the automatic core and with `gen` under one unchanged
bound (560c3fc); old programs SKIP with a reason (d964e68); host tests read every response body (8f26f17); `source/VERSION`
5.37 (f641de2).

**P2 / P3 Accuracy and fallback.**

Solver, package S2 (3036d21, f1f6370, 2fbfb15, 832f167, 5181bd9; API 1.1.0): `--ev` `samples` up to 64,000,000; policy
`averageThenCurrent`, with average, current and fallback shares.

Validation on reference games, against each policy's own best-response continuation:
- deep: mean error 24.65 % to 6.15 % of the pot;
- ladder: 4.05 % to 2.94 %, about even;
- against the equilibrium-continuation reference: about even.

Variance reduction was not implemented (`RELEASE-5.37.md`, package S2).

Workbench, package Q (9f86b6c, review fixes 364afb1, a8c1703, 206cb76, 10075b2): two-stage EV (an independent second run,
judged alone); policy choice by capability; `fallbackByAction`; `tools/stability-0370m66.cjs` and the `value-stability`
check, reported, not gating (`docs/EV-AND-FALLBACK-0.37.0-M6.6.md`).

**P4 / P5 Heads-up memory, postflop.**

Solver, package S3 (a023c75 to 18105b1; API 1.2.0):
- `layout=compact`, bit-identical to 5.36 (40 cases, 120 comparisons), saving 3.31 % to 7.40 % on the measured trees;
- memory model: large trees within 0.18 %; the small band (< 10 MiB) **FAIL**, 3 of 6 runs within 5 %;
- `sums8=1` **FAILED** its validation (8 of 11 trees within the rule, 3 not) and ships disabled;
- EM8SOL4 checkpoints, resumed bit-identical with a fixed check schedule.

Workbench, package H (7aa5997, 02f3d56, 768e827, 8da0335, 0c4e2dc):
- a resource-aware heads-up time limit: 1.5 x a measured prediction, floor 3,600 s, ceiling 14,400 s, capped by the analysis
  limit by default;
- labelled abstraction with the result class `approximate-abstracted`, counted separately
  (`docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md`).

**P6 Benchmarks.** Package B (d61bdd1, df2f4cc): per-cell settings and bench rows; the unseen set (64 decisions); a sharded
CI workflow, a merge tool and a report (`docs/BENCHMARKS-0.37.0-M6.6.md`).

**P7 Threads and performance.** Package T (be0eaf7 to 559fd0d): thread, checkpoint and GPU tools; a CI job and a PC
launcher; `resultCompatibleWith` lists the 5.36 release build; the T job is pinned to gcc-13, because the AVX2 core depends
on the compiler version.

**P8 Store.** Package P (93d171d, review fixes 7356696, be7b7aa, 74eaef6, 54451f2): training history per segment and build;
the mixed-build rule; crash recovery and compare; heads-up cfg export (`docs/STRATEGY-STORE-0.37.0-M6.6.md`).

**P9 UI.** Package U (c670394, dc13ccc, f3b81da): one plain-language explanation table; ETA; strategy database page and
endpoints; active-engine identity; 3840 x 2160 at 125 % screenshots on a virtual display (`docs/UI-0.37.0-M6.6.md`).

**P10 Endurance.** Package E (6fd5b82, 7ee8fa3, 77e14e0, 6e06b82, merged in 2972d2a): nine new job kinds (22 jobs per
cycle); 1 h / 4 h / 8 h profiles; per-kind verdicts; a CI draft and a PC launcher (`docs/ENDURANCE-0.37.0-M6.6.md`).

**P11 CI and release.**
- Package I integrated the final 5.37 build (c706edb, 1b8d64b, a292df7).
- Package R-W1 bundled 5.37 as the default engine (2205993, dc816f7, 76be66a).
- Package R-W2 added the release tool `tools/make-release-0370m66.py`, the release record, a PC launcher and the
  final-package CI (a6917ac, 5b22011, 492c86b, 2625020).
- 5.37 package R-S added the release script `release537.py`, the build identity and API compatibility (029d257 to 25582e5),
  and the full Linux regression record (faeec60).

## 4. Rounds, in order

Sources: PTO git log; the records named in each row.

| # | round | run | result | record |
|---|---|---|---|---|
| 1 | reconnaissance and design | - | design binding; 6.5 coverage baseline found to use superseded build 4ad76a7d | `recon/`, `DESIGN-...md` |
| 2 | B0 baseline (6.5 tools, 5.36 `7f8469d8a33cab7f`) | 49688348770 attempt 2 | complete; attempt 1 lost a runner (shard decisions62-13), not used | `b0/README.md` |
| 3 | dev CI round 1 (W1) | 49712338410 | success: Windows 1971 / 1843 / 0 / 0 / 128, Linux 1971 / 1925 / 0 / 0 / 46 | `DEV-CI-ROUND-1.md` |
| 4 | dev CI round 2 (W1 + Q) | 49736053984 | success: Windows 1996 / 1861 / 0 / 0 / 135, Linux 1996 / 1949 / 0 / 0 / 47 | `DEV-CI-ROUND-2.md` |
| 5 | dev CI round 3 (overlay df2f4cc) | 49765498500 | **FAIL**: Windows 2037 / 1891 / 1 FAIL / 1 cancelled / 144; Linux 2036 / 1986 / 1 FAIL / 0 / 49 | `DEV-CI-ROUND-3.md` |
| 6 | B0 on the unseen set | 49765498716 | 8 of 8 shards; produced 17 / 64, approved 6 / 64 | `b0-unseen/README.md` |
| 7 | real 5.37 tests and value stability r1 (build e8192df0b53af998) | 49765498724 | 37 pass, **2 FAIL** (harness: evidence/ not packed); stability PASS 2, FAIL 2, NOT RUN 2 | `q537-r1/README.md` |
| 8 | benchmark B1 (5.37 build e8192df0b53af998) | 49765619767 | **INCOMPLETE**: 185 of 188 jobs; `d62-b1` shards 13 and 15 unfinished | `bench-b1/README.md` |
| 9 | endurance e1 (tree 2972d2a) | 49815970913 | Linux 1 h PASS, 4 h PASS; Windows 1 h / 4 h NOT RUN; 8 h BLOCKED | `endurance-e1/README.md` |
| 10 | dev CI round 4 (overlay 075a79a) | 49850386087 | success: Windows 2098 / 1946 / 0 / 0 / 152, Linux 2095 / 2042 / 0 / 0 / 53 | `DEV-CI-ROUND-4.md` |
| 11 | real 5.37 tests and value stability r2 (build 7f6da16c6019e6a4) | 49850386199 | 39 PASS, 0 FAIL, 0 SKIPPED; stability PASS 2, FAIL 2, NOT RUN 2 | `q537-r2/README.md` |
| 12 | store resume proofs r1 | 49850387900 | 21 tests: PASS 20, FAIL 0, SKIPPED 1 (Windows-only); 4 required REAL tests PASS | `STORE-PROOF-ROUND-1.md` |
| 13 | endurance e2 (tree 075a79a) | 49878968193 | Windows 1 h / 4 h NOT RUN (runner lost); 8 h BLOCKED | `endurance-e2/README.md` |
| 14 | release CI r1 (overlay 53e8c48) | 49923812397 | **FAIL**: FAIL 1, BLOCKED 5, NOT RUN 2, PASS 0 | `release-ci-r1/README.md` |
| 15 | release CI r2 (overlay 46a842a) | 49925284770 | **FAIL**: PASS 7, FAIL 1 | `release-ci-r2/README.md` |
| 16 | endurance e3 (tree 46a842a) | 49928377328 | Windows 1 h **FAIL** (harness), 4 h **CANCELLED**, 8 h BLOCKED | `endurance-e3/README.md` |
| 17 | release CI r3 (overlay cbcb9dd) | 49930959218 | **CANCELLED** by hand | `release-ci-r3/README.md` |
| 18 | release CI r4 (overlay cd5aeb7) | 49939472685 | **FAIL**: PASS 7, FAIL 1 | `release-ci-r4/README.md` |
| 19 | endurance e4 (tree 7120f32) | - | requested (Windows 1 h, 4 h; 8 h BLOCKED by plan); **PENDING** | `m66-endurance-request.json` |
| 20 | release CI r5 (overlay f8bfb9b) | - | **PENDING** | section 7 |

Test counts in this table are tests / pass / fail / cancelled / skipped.

Solver CI rounds of 5.37 (5.37 tree `RELEASE-5.37.md`, `WINDOWS-CI-5.37-ROUND-3.md` / `-4.md`; rounds 1 and 2 from the
Investigation report section 4.1):

| round | run | build | result |
|---|---|---|---|
| Windows CI 1 | 49712095501 | `bb17b5fe2b7fc0b3` | regression 922 passed, 1 failed, 112 skipped, 0 timed out; 17 of the 18 PASS, c1d520 FAIL |
| Windows CI 2 | 49735825938 | `94e4ca4f56a7eba9` | 926 passed, 1 failed (c1d520), 112 skipped |
| Windows CI 3 | 49765130678 | `e8192df0b53af998` | 933 passed, 1 failed (c1d520), 113 skipped |
| Windows CI 4 | 49815438673 | `7f6da16c6019e6a4` | build byte-identical; compat exit 0; 933 passed, **1 failed** (c1d520, OPEN), 113 skipped, 0 timed out |
| T round 2 | 49826063202 | `7f6da16c6019e6a4` | PASS 20, BLOCKED 9, FAIL 1: threads, checkpoints, compat 70/70, `--ev` identity PASS; heads-up identity **FAIL** (runner gcc 15.2); GPU **BLOCKED** |
| T round 3 | 49849110349 | `7f6da16c6019e6a4` | **PASS 21, BLOCKED 9 (GPU), FAIL 0**; heads-up identity PASS on Linux (40 cases, 120 comparisons) |
| heads-up cells 1 and 2 | 49851343674, 49859825018 | `7f6da16c6019e6a4` | 2 of 16 measured; **14 NOT RUN** (compact estimate 8722.7 to 21863.9 MiB, above 8192) |
| full Linux regression | local, 2026-12-16 | `7f6da16c6019e6a4` | 1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED (the release record; Linux only) |

## 5. Benchmark results (B0 against B1)

Sources: `dev-records-0.37.0-M6.6/b0/README.md`, `b0-unseen/README.md`, `bench-b1/README.md`, `bench-b1/BENCH-REPORT.md`;
`EightMax-0.37.0-Milestone-6.6-Coverage-Before-After.md`.

B1 ran the S3 build `e8192df0b53af998`. It differs from the release build `7f6da16c6019e6a4` only in the
`resultCompatibleWith` list and in documentation. This was established by comparing the source, not by re-running B1.

| 134-cell sample | B0 (6.5, 5.36) | B1 (6.6, 5.37) | development target | met? |
|---|---:|---:|---|---|
| produced (exact tree) | 115 / 134 (85.8 %) | 115 / 134 (85.8 %) | >= 95 % | **missed** |
| quality-approved | 46 / 134 (34.3 %) | 76 / 134 (56.7 %) | >= 75 % | **missed** |
| approved, preflop | 6 / 71 (8.5 %) | 31 / 71 (43.7 %) | >= 80 % | **missed** |
| approved, flop | 12 / 22 (54.5 %) | 15 / 22 (68.2 %) | >= 75 % | **missed** |
| approved, turn | 12 / 20 (60 %) | 14 / 20 (70 %) | >= 75 % | **missed** |
| approved, river | 16 / 21 (76.2 %) | 16 / 21 (76.2 %) | >= 90 % | **missed** |
| median continuation fallback (81 decisions) | 36.1 % | 23.9 % | < 15 % | **missed** |
| refused / approximate-abstracted | 19 / 0 | 16 / 3 | - | - |
| analysis seconds | 32,128 | 90,858 | - | - |

No decision moved down. 30 moved from produced to quality-approved.

B1 refusals:
- 7 `hu-memory-refused` (all flop);
- 6 `solver-timeout` at 7,200 s (3 turn, 3 river);
- 2 `no-strategy-row` and 1 `strategy-not-trained`, both unchanged from B0.

**Discrepancy:** the B1 README attributes the 9 heads-up cells that now start to "the larger memory limit". The
Investigation report (section 2.3) notes that the B1 request passes `--hu-mem 6000`, the same limit as B0, and that the
labelled upstream abstraction fits the record better. The statement awaits a correction or an explanation.

| unseen set (64) | B0 | B1 | target | met? |
|---|---:|---:|---|---|
| produced | 17 / 64 (26.6 %) | 17 / 64 (26.6 %) | >= 95 % | **missed** |
| quality-approved | 6 / 64 (9.4 %) | 10 / 64 (15.6 %) | >= 75 % | **missed** |
| approved by street (preflop, flop, turn, river) | 0, 2, 1, 3 of 16 | 1, 3, 1, 5 of 16 | 80 / 75 / 75 / 90 % | **missed** on every street |
| median continuation fallback | 41.7 % (35 decisions) | 13.6 % (35 decisions) | < 15 % | met |

13 unseen decisions are NOT RUN by design: postflop decisions with 7 or 8 live seats (`unsupported-players`). They stay in
the denominator. The 134-cell improvement does not yet generalise to unseen decisions.

**62-decision study (B1).** The median fallback is 6.5 %, 2.6 %, 1.6 %, 1.0 % and 0.5 % at 100,000 to 2,000,000 deals. That
meets the < 15 % target at every budget with a measured value. Availability falls at the larger budgets because training
reaches the table budget (`solver-training-incomplete`). Preflop is 0 of 5 approved at every budget. 4 own-route entries
(2 at 100,000, 2 at 500,000) are NOT RUN (INCOMPLETE shards).

**2,776-situation matrix** (static classes): exact 2,631, approximate 34, unsupported 111, the same in B0 and B1. The trained
run (about 185 machine hours) is NOT RUN.

**Value stability (B1, 198 planned decisions).** PASS 10, FAIL 90, NOT RUN 98 (preflop 4 / 64 / 19). It is reported and not
gating. It measures stability between runs, not accuracy.

## 6. Endurance

Sources: `dev-records-0.37.0-M6.6/endurance-e1/README.md`, `VERDICT.md`, `linux-1h-summary.md`, `linux-4h-summary.md`;
`endurance-e2/README.md`, `VERDICT.md`; `endurance-e3/README.md`; `m66-endurance-request.json`.

| round | run | tree | item | class | detail |
|---|---|---|---|---|---|
| e1 | 49815970913 | 2972d2a (5.37 + 5.36 as engine B) | Linux 1 h | PASS | 1397 jobs, 0 unexpected; RSS growth 52.7 MB (allowed 104.6), slope 1.275 MB/min, within the rule (about half the allowance) |
| e1 | | | Linux 4 h | PASS | 240 min, 7269 jobs of 20 kinds, 0 unexpected; RSS growth 12.4 MB (allowed 123.5), slope 0.005 MB/min; no orphan, no temp file |
| e1 | | | Windows 1 h, 4 h | NOT RUN | workflow defect: Git Bash `tar` read the runner's `D:\` temp path as a remote host |
| e2 | 49878968193 | 075a79a (5.36 default) | Windows 1 h, 4 h | NOT RUN | "The hosted runner lost communication with the server" after 69 min / 244 min; no log or artifact survived; cause unknown |
| e3 | 49928377328 | 46a842a (5.37 default) | Windows 1 h | **FAIL** | 60.1 min, 860 jobs, 0 unexpected; one rule failed, "no orphan process", 228 findings, all the heartbeat's own `sleep.exe` (process-id reuse); harness defect |
| e3 | | | Windows 4 h | **CANCELLED** | by hand at about 70 min (964 jobs, 0 unexpected), because the same false orphans were already in its window |
| e1 to e3 | | | Windows 8 h | BLOCKED | hosted jobs stop at 6 h; the 8 h run is a PC test (`RUN-ENDURANCE-0370M66.cmd`) |

Notes:
- The e1 1 h RSS slope is consistent with warm-up, but this is not proven.
- The e3 harness defect is fixed in dev commit 7120f32: a process created after its parent id was seen gone is not counted as
  the run's child. The rule itself is unchanged, and a test with a real-orphan control was added.
- Round e4 (Windows 1 h and 4 h, tree 7120f32, heartbeat on) is requested. No Windows endurance run has passed yet.

<!-- ENDURANCE: filled after round e4 -->

## 7. Release CI

Sources: `dev-records-0.37.0-M6.6/release-ci-r1/README.md` and `verdict.md`, `release-ci-r2/README.md` and `verdict.md`,
`release-ci-r3/README.md`, `release-ci-r4/README.md` and `verdict.md`; `ci-request-0370m66.json`.

The release workflow `windows-0370-m66.yml` has these jobs:
- package: the 6.6 ZIP built twice and verified;
- the combined package;
- a clean-folder full suite with the bundled runtime only;
- a compatibility matrix: WB 6.5 + 5.36, WB 6.6 + 5.36, WB 6.6 + 5.37, WB 6.6 + 5.35 legacy, WB 6.6 + 5.1 rollback;
- a verdict job.

| round | run | overlay | verdict | what failed and the fix |
|---|---|---|---|---|
| r1 | 49923812397 | 53e8c48 | **FAIL** (FAIL 1, BLOCKED 5, NOT RUN 2) | (a) package NOT RUN: `echo "fullsize exit $?` lost its closing quote, so bash stopped before any result file was written (the ZIP itself built twice identical, `7cc2d14f...034c`); fixed in e358604, with a new test that runs `bash -n` on every bash step; (b) matrix wb65-536 FAIL: the judge read `engine.engineId`, a field the tool does not write, instead of `solver.engineId`; the judge now reads `solver.engineId`; its test fixture, which had the same invented shape, was replaced by the real output, with two negative cases (e358604); (c) lost end markers: GitHub's `bash -e` ended a failing step before `job-end.json`; `set +e` in the four recording steps (46a842a). The other 4 matrix cells and clean were BLOCKED |
| r2 | 49925284770 | 46a842a | **FAIL** (PASS 7, FAIL 1) | ZIP `1babc4db...bab4` and combined package `ffdd41ac...558c` built twice identical; matrix 5 of 5 PASS. Clean folder 2129 tests, 1945 pass, **1 fail**, 183 skipped: `release-consistency` started `tools/build.py` with `spawnSync python3` and got ENOENT on a folder with no Python by design. Fix: without Python 3 the test is SKIPPED as "NOT RUN: no Python 3 on this machine" (cbcb9dd) |
| r3 | 49930959218 | cbcb9dd | **CANCELLED** | cancelled by hand: the local full suite (2125 / 1976 / **3 fail** / 146) showed the release record did not name the changed test and the test lacked its 6.6 marker comment; fixed in cd5aeb7 (record entry, marker comment, manifest) |
| r4 | 49939472685 | cd5aeb7 | **FAIL** (PASS 7, FAIL 1) | ZIP `ee9fa98f...f466` and combined `1bd4d958...4f73`, both equal to the local builds; matrix 5 of 5 PASS. Clean folder 2129 tests, 1944 pass, **1 fail**, 184 skipped: the 5.36 install test was refused `engine-install-failed` with `EPERM ... rename` after "copy verified", then rolled back correctly |

The r4 failure is a **product defect**. On Windows, a folder holding a program copied a moment ago can be held open briefly
(typically by the virus scanner), so a user's install could fail the same way.

The fix is in dev commit f8bfb9b (`analysis/engine-manager.cjs` `renameDir`, `docs/ENGINES-0.37.0-M6.6.md` section 7):
- on Windows only, a folder rename that fails with EPERM, EACCES or EBUSY is retried after 50 to 2000 ms;
- at most 9 attempts, about 6 s;
- every retry is recorded as a line of the install steps;
- any other error, and a failure of the last attempt, is refused and rolled back as before.

No check was weakened. Two new tests fail without the fix. No round r1 to r4 is a pass, and none of their ZIPs is the
deliverable.

<!-- RELEASE-CI: filled after round r5 -->

## 8. Defects found and fixed during development

Sources: the round records above; `EightMax-0.37.0-Milestone-6.6-Investigation-Unsuccessful-Decisions-and-Regressions.md`
sections 4 and 5; Workbench `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, `docs/SOLVER-POOL-TIMEOUT-0.37.0-M6.6.md`;
5.37 tree `RELEASE-5.37.md`.

**Product defects (Workbench).**

| defect | found by | fix |
|---|---|---|
| launcher ran the pinned 5.35 program and could not reach section 7 | reconnaissance | 0454095 |
| `killTree` did not wait for killed processes (timeout race) | 6.5 CI (2 of 4 runs) | 5fa0d68; `leftoverPids` |
| solver pool counted an init failure as a crash and respawned forever (about 43 respawns/s); file hung | local full suites under load | 713144e, 4f8e5dc |
| `tools/make-manifest.py` left out every `SHA256SUMS.txt`, not only the top-level one | dev CI round 3, Linux scenario M | df306c6 |
| heads-up time limit default `exempt` silently lifted the analysis limit | package H review, finding 1 | default `cap` |
| Windows install rename EPERM | release CI r4 | f8bfb9b |

**Product defects (solver).** Package S1 established the cause of c1d520: FMA contraction in the AVX2 core. It is not fixed,
by decision: the bound is not widened, and changing the AVX2 flags would change the Windows heads-up bits of every solve
against 5.36. The heads-up identity with 5.36 holds only for the pinned gcc 13 toolchain; a gcc 15.2 build differs (T round 2).

**Defects in the test, CI and endurance harnesses.**
- Dev CI: re-run results could not be pushed (branch per attempt; a failed push now fails the step).
- q537 r1: `evidence/` was not packed (2 ENOENT failures).
- Endurance e1:
  - Git Bash `tar` read the `D:\` path as a remote host;
  - bash expanded `$_` in the PowerShell cleanup step.
- Endurance e2: runner lost, cause unknown; a 5-minute progress heartbeat was added for e3.
- Endurance e3: false orphans from process-id reuse (7120f32).
- Release CI rounds r1 to r3 (section 7):
  - the missing quote;
  - `engine.engineId` read instead of `solver.engineId`;
  - end markers lost under `bash -e`;
  - no Python in the clean folder, so the test is now NOT RUN (skip);
  - the release-record entry and marker comment were missing.

**Defects in tests.**
- 5.36 patch: v514's bad-usage refusal loop had been turned into a comment.
- Three silent passes when an old program was missing (v515, v516, v518) now SKIP with a reason.
- Seven assertion groups hidden after `//` run again.
- The 6.6 UI test race on a table redraw (expected count unchanged).
- R-W1 run 1 had 11 failures from a stray `.pyc` (INVALID; file removed).
- Input-driver tests now end their driver on failure. The cause of the round 3 8 s timeout is not established, and the
  8,000 ms bound was not raised.

No tolerance, threshold or bound was raised (Investigation report section 6).

## 9. Test-suite totals

Sources: Workbench `evidence/0.37.0-m66/integration-537/full-suite-summary*.txt`, `docs/SKIPPED-TESTS-0.37.0-M6.6.md`, dev
commit dc816f7; PTO commits 6a57d612 and 2ea9d5ea; the round records; 5.37 `RELEASE-5.37.md`.

Workbench full unit suite, Linux, local (tests / pass / fail / cancelled / skipped):

| tree | result | class |
|---|---|---|
| 2972d2a + package I changes (real 5.36 and 5.37) | 2084 / 1939 / 0 / 0 / 145 | PASS of every test that ran |
| 1b8d64b | 2085 / 1938 / 1 / 1 / 145 | **FAIL** (solver-pool) |
| 35d5e71 (after SP merge) | 2095 / 1950 / 0 / 0 / 145 | PASS of every test that ran |
| 2205993 (run 2) | 2104 / 1957 / 1 / 0 / 146 | **FAIL** (UI table race, fixed in 76be66a) |
| 5701d3b | 2124 / 1978 / 0 / 0 / 146 | PASS of every test that ran |
| cbcb9dd | 2125 / 1976 / 3 / - / 146 | **FAIL** (release-record checks) |
| cd5aeb7 | 2125 / 1979 / 0 / 0 / 146 | PASS of every test that ran |

Workbench CI:
- Dev CI round 4: Windows 2098 / 1946 / 0 / 0 / 152; Linux 2095 / 2042 / 0 / 0 / 53.
- Release CI clean folder: r2 2129 / 1945 / 1 / - / 183; r4 2129 / 1944 / 1 / - / 184.

Real-engine sets:
- q537 r2: 39 PASS, 0 FAIL, 0 SKIPPED.
- Store proof: 20 PASS, 0 FAIL, 1 SKIPPED.

EightMax 5.37:
- full Linux regression 1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED (host suite v520_js 29 PASS, 3 SKIPPED);
- Windows CI round 4: 933 passed, 1 failed, 113 skipped, 0 timed out;
- compatibility suite 70 of 70 on Linux and on Windows (MSYS2 runner build).

Skips are not passes. Each skip reason is listed in `docs/SKIPPED-TESTS-0.37.0-M6.6.md`.

## 10. Outstanding

Sources: 5.37 `RELEASE-5.37.md` "Release state"; `EightMax-0.37.0-Milestone-6.6-CPU-GPU-Memory-Report.md` section 7;
`EightMax-0.37.0-Milestone-6.6-PC-Test-Instructions.md`; the Investigation report section 7; `bench-b1/README.md`.

| item | class |
|---|---|
| release CI round r5 on f8bfb9b | PENDING |
| endurance round e4, Windows 1 h and 4 h | PENDING; no Windows endurance PASS exists |
| 8-hour endurance (PC) | NOT RUN (BLOCKED on hosted CI) |
| GPU (CUDA, OpenCL) on the RTX 4060 Ti | NOT RUN; BLOCKED on CI; no GPU result exists for 5.37 |
| 1-to-24-thread sweep on the i7-13700F | NOT RUN; thread defaults unchanged from 5.36 and **provisional** |
| heads-up identity with 5.36 of the shipped Windows `mwcli.exe` | NOT RUN |
| 4K UI check on a real 3840 x 2160 monitor | NOT RUN (virtual display only) |
| c1d520, Windows automatic AVX2 core (8.674e-3 vs bound 6.450e-3) | **FAIL, OPEN**; bound not widened |
| 14 of the 16 heads-up cells B0 refused (compact estimate 8722.7 to 21863.9 MiB) | NOT RUN, above 8192 MiB |
| B1: 7 flop `hu-memory-refused`, 6 `solver-timeout` at 7,200 s | open (P4 / P5) |
| B1: 4 own-route entries of `d62-b1` | NOT RUN (INCOMPLETE run) |
| trained run of the 2,776-situation matrix (about 185 machine hours) | NOT RUN |
| every availability / quality target on the 134 cells and the unseen set | missed |
| heads-up memory model below 10 MiB (3 of 6 runs within 5 %) | FAIL |
| memory model above 4096 MiB: m-f (4,402.2 MiB) measured on CI, error -0.11 % in both layouts; m-g (estimate 10,513 MiB) above the 8,192 MiB engine maximum | m-f measured; m-g NOT RUN |
| memory model at 4 threads (m-a, m-b, m-e): CI job ran with result success, not judged against the model in the records | not judged |
| launcher naming the bundled 5.37 on Windows; Windows branch of `killTree` locally | NOT RUN |
| cause of the e2 runner losses; cause of the round 3 input-driver timeout | not established |
| B1 README "larger memory limit" statement | needs correction or explanation |

## 11. Index of records

All paths are on PTO branch `workbench-0370-milestone-6.6` unless named otherwise.

| record | content |
|---|---|
| `dev-records-0.37.0-M6.6/DESIGN-0.37.0-M6.6-and-5.37.md` | binding design |
| `dev-records-0.37.0-M6.6/recon/{critique,quality,regress,solver,workbench,fails}.md` | reconnaissance; P1 to P11 |
| `dev-records-0.37.0-M6.6/DEV-CI-ROUND-1.md` to `-4.md` | dev CI rounds 1 to 4 |
| `dev-records-0.37.0-M6.6/b0/`, `b0-unseen/`, `bench-b1/` | B0 baseline, B0 on the unseen set, benchmark B1 |
| `dev-records-0.37.0-M6.6/q537-r1/`, `q537-r2/`, `STORE-PROOF-ROUND-1.md` | real 5.37 tests, value stability, store proofs |
| `dev-records-0.37.0-M6.6/endurance-e1/` to `endurance-e3/` | endurance rounds; VERDICT files for e1 and e2 only (e3: README and heartbeat copies) |
| `dev-records-0.37.0-M6.6/release-ci-r1/` to `release-ci-r4/` | release CI rounds and verdicts |
| `ci-request-0370m66.json`, `ci-dev-request-0370m66.json`, `m66-*-request.json` | CI requests |
| `EightMax-0.37.0-Milestone-6.6-*.md` (six reports) | companion reports |
| Workbench dev tree: `release-0370-m66.json`, `docs/*-0.37.0-M6.6.md`, `evidence/0.37.0-m66/` | release record, package docs, evidence |
| 5.37 tree: `RELEASE-5.37.md`, `CHANGELOG.md`, `BUILD-IDENTITY-5.37.md`, `API-COMPATIBILITY-5.37.md`, `MATHEMATICAL-VALIDATION-5.37.md`, `WINDOWS-REGRESSION-FIXES-5.37.md`, `WINDOWS-CI-5.37-ROUND-3.md` / `-4.md`, `T-CI-5.37-ROUND-1.md` to `-3.md`, `HU-CELLS-5.37-ROUND-1.md` / `-2.md`, `PC-TESTS-5.37.md`, `validation/5.37/` | solver records |
