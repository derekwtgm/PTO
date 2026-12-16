# M6.6 recon: completeness critique of quality.md, solver.md, regress.md, workbench.md

Read-only. I checked claims by reading the files, by recomputing from the cov134 jsonl, and with 4 `--hu-estimate` runs of the
Linux 5.36 mwcli (`<em536>/build/linux/mwcli`, `--build-id` 7f8469d8a33cab7f, under 1 s each, no allocation).
Labels: **[V]** I verified it myself. **[H]** hypothesis. Paths without a prefix: Workbench = `<dev65>`,
native = `<em536>/source/native`.

## 1. Spot checks of the 10 most important claims

| # | Claim (report) | What I checked | Result |
|---|---|---|---|
| 1 | Quality gate: `ev-ci95` half-width <= 2 % of the starting pot, max over all actions; status != completed is FAIL; `continuation-fallback` FAILs at **>= 0.25** (quality.md 1.1) | `analysis/quality.cjs:41-53` (THRESHOLDS), `:131-150` (checkEvCi95: `ev.status !== 'completed'` gives FAIL, `Math.max(...widths)`), `:152-159` (`share < 0.25` gives PASS); `analysis/analyzer.cjs:71` `FALLBACK_HIGH = 0.25` | **Holds [V]** |
| 2 | 46 approved / 69 produced but failed / 19 refused; ev-ci95 64, fallback 53, 48 fail both, 16 ev-ci95 only, 5 fallback only; median fallback 0.3609 over 81 cells, max 1.0 (quality.md 2) | Re-ran `m66recon/tab.py` on `evidence/0.37.0-m65/m2-study/b1/cov134-m65/cov134-m65.jsonl.gz` | **Holds [V]**: the same counts; `row-trained` FAIL 3; median 0.360945; 53 at or above 0.25; 16 cells stepped down |
| 3 | Engine EV: `samples` 16..2,000,000; `maxVisits` default 20,000,000; `ci95 = ev ± 1.96·se` unadjusted; `fallbackSevereShare` 0.25 (quality.md 1.3, solver.md 1.3) | `action_ev.hpp:1103` (EvParams), `:1123`, `:1125`, `:1139`, `:1278`, `:1509-1510` | **Holds [V]** |
| 4 | Fallback mechanism (b): the average increment is `avgStep*own*s[a]/sp`, so a frequency-0 action gives no average weight below it; `averageOf()` returns false when the row sum is not > 0; opponents explore with `0.9·s + 0.1/k` (quality.md 3) | `mw_es_impl.hpp:291-293`, `:357-360`; `explorer.hpp:63-68` | **Holds [V]** (code). That it explains the 1.0 cells is plausible but not demonstrated per action [H] |
| 5 | The DCFR guard `EIGHTMAX_MEMORY_MIB`: default 4096, accepted 32..8192 (solver.md 2.5) | `solver.c:592-597` (`memory_limit_mb`), `:598-601` (`s_alloc`); `analysis/mwcli-bridge.cjs:58-72` (HU_GUARD, huGuardMiB) | **Holds [V]** |
| 6 | 16-bit storage above `compressAboveMB` 4000; float32 doubles the reference flop 2568.0 to 5087.4 MiB; turn root 26.1 MiB; 100 bb-like tree 11,490.2 MiB (solver.md 2.3-2.4) | `solver.c:556-562` (`decide_comp`), `cfg.c:61`; re-ran `--hu-estimate` on `m66recon/cfg/{base,c0,turnroot,deep}.json` | **Holds [V]**: memMB 2568 / 5087.4 / 26.1 / 11490.2 |
| 7 | The 3600 s limit is the Workbench bridge, not native: `HU_DEFAULTS.timeoutMs.huSolve 3600000` (solver.md headline 4) | `analysis/mwcli-bridge.cjs:58` | **Holds [V]** |
| 8 | A loaded DCFR solution is view-only: no regrets, no resume (solver.md 1.5, cited as `solver.c:1782`) | `solver.c:1784` `g->viewOnly = 1`; `:1354` `if (g->viewOnly) return;` in the iterate path | **Holds, wrong line [V]**: 1782 is the memory guard on load; the view-only flag is at :1784 |
| 9 | Windows regression: the classification doc says c1d520 is "the same value as on Linux", which is false; Linux 5.36 PASSES; the prepared patch comments out the v514 refusal checks (regress.md 1, 2, 3.1) | `WINDOWS-CI-REGRESSION-5.36.md:35`; `validation/5.36/S4/regression/regression-5.36.tap:4071` (`ok 654 ... c1d520 ... every check passes`); patch sha256 `fd360e6b…646d`, patch lines 54-55 and patched `tree/source/tests/v514.test.js:107` (the `for (...) assert.equal(q(a).status, 2)` sits after `//`) | **Holds [V]** (all three) |
| 10 | The launcher runs the 6.4 path without `--engine-manager`; `identity` prints `SI.PINNED` (5.35) whatever the engine; the result validator needs `createdBy.workbench === '0.37.0-m6.5'`; the 6.5 workflow never sets `EIGHTMAX_TEST_CLI`; `alive()` treats a failed /proc read as alive (workbench.md 1.1, 1.4, 2.3, 3, 4.2) | `RUN-SOLVER-ANALYSIS.cmd:24` (EM_TOOL; no `engine-manager` anywhere in the file); `tools/solver-analysis-0370m64.cjs:148`; `src/solver-analysis-result.js:63,214` (and `:55,:257` for 6.4); `grep -c EIGHTMAX_TEST_CLI <pto>/.github/workflows/windows-0370-m65.yml` = 0; `tests/engine-manager-0370m65.test.cjs:20-21`; `analysis/mwcli-bridge.cjs:185-199` (killTree returns nothing) | **Holds [V]** (EM_TOOL is on line 24, not 23) |
| 11 | 6.5 suite run 49655342971: 1950 tests, 1897 pass, 1 fail, 52 skipped (workbench.md 3) | tail of `<scratch>/rr3/suite-M65.tap` | **Holds [V]** |
| 12 | Hardware rule: HU memMiB 6000 on the 16 GB PC; floor 3072, reserve 2048, engine maximum 8192 (solver.md 2.5) | `analysis/hardware-rule-0370m65.cjs:186-212` | **Holds [V]** |

None of the claims I checked is false. Two citations point at the wrong line (#8, #10).

## 2. Contradictions and inconsistencies

1. **The build behind the quality figures.** quality.md (line 7) uses the b1 data of build `4ad76a7d1c929d0c`. That build is
   superseded: `BUILD-IDENTITY-0.37.0-Milestone-6.5.json` `solver.supersededBuilds`. solver.md and regress.md work on the
   release build `7f8469d8a33cab7f`. None of the four reports says that the 46/134, 64/53 and 62-decision figures were **never
   produced with the release build**. Coverage-Before-After.md:24-25 and :172, and 62-Decisions.md:28 and :281, say so explicitly.
   Development Report :368 adds that no timing was re-measured with 7f8469d8. A 6.6 baseline has to be re-run on the release build,
   or on the 6.6 build.
2. **A code comment against the data on postflop EV.** `analysis/linked-analyzer.cjs` DEFAULTS (evSamples comment, l.74-78)
   justifies 200k postflop samples with "every measured postflop cell passes ev-ci95 there". In cov134-m65, 4 of the 13
   mw-mccfr-postflop cells FAIL `ev-ci95`: c6/c8 100 bb flop first 0.196 and 0.243 vs 0.16, and turn facing-bet 0.192 and 0.162 vs
   0.16 [V]. quality.md's counts are consistent with this (4 = 2 + 2), but it does not point out that the default's rationale is
   stale.
3. **What the HU refusals are.** quality.md 5, last row, says the HU refusals are "Not a quality lever. 15 of 16 ... need a smaller
   DCFR tree ... or a guard change". solver.md 2.6-2.7 shows that 9 of the 16 are turn or river cells, refused at **Stage 1
   (flop)**. A turn-root tree is about 1 % of the size (26.1 vs 2568 MiB [V]), so a chain change fixes them without any guard
   change. These cells count in the 134 denominator, so they are a coverage lever (up to +16) even if they are not a quality lever.
   A 6.6 plan should follow solver.md here.
4. **6819.2 MiB.** quality.md states that this cell is below 8192 as a fact. solver.md 2.6 says the message is cut in the record and
   the status is inferred. **Settled [V]:** the jsonl field `huMemoryRefusal` for `B:c8:100bb:flop:3bet:facing-bet` is
   `{estimateMiB 6819.2, memMiB 6000, engineGuardMiB 6000, aboveEngineMaximum false}`. quality.md is right. This is the one cell a
   hardware-rule change (memMiB 7000 to 8192) alone would unblock, on a PC with enough free memory.
5. **Thread count in the EV time.** quality.md 4 gives "about 580 s on 1 thread" for 2M samples, against the 600 s
   `evTimeLimitMs`. The analyzer default is `limits.threads: 2` (`analysis/analyzer.cjs` DEFAULTS.limits), and the EV threads
   parallelise the blocks (solver.md 1.3, action_ev header). So the default run would take about 290-300 s [H]. The risk is smaller
   than quality.md says, but nobody measured it.
6. **DCFR determinism.** solver.md 1.4 says the solution is bit-identical at 1, 2 and 4 threads with `checkEvery`. The live constant
   `DCFR_REPRO` in `analysis/linked-analyzer.cjs:88` still says "bit-for-bit repeatable only with 1 thread ... with 2 or 4
   threads a solve with chance nodes differs". The comment right below it says that the S2 build fixes this. The constant is stale
   user-visible text and may reach results. Neither report flags it.
7. **Skip counts.** workbench.md 3 counts 44 CLI-gated skips. Development Report :402 says 29. workbench.md explains why (29 counts
   only skips that give a reason). The release reports should be corrected in 6.6.
8. **Regression totals.** regress.md: Windows run 904 + 18 + 112 = 1034 top-level tests. solver.md and regress.md 5: Linux release
   record 1033 (995 PASS, 38 SKIPPED). The off-by-one is unexplained (maybe a test that is Windows-only or added by the runner).
   Minor, but a CI classifier that compares the two needs it explained.
9. **Endurance doc.** workbench.md 4.4 says ENDURANCE doc :88-93 ("postflop routes are not reached through service.cjs yet") is
   stale, because `jobs65` exists. Endurance Report :162,209 and Development Report (ENDURANCE 2.1) still give that reason. This is
   not a contradiction between the four reports, but the 6.5 reports need a correction.

## 3. What is missing for a Milestone 6.6 plan (by priority)

### P1 Defects
- **Windows UI test CANCELLED.** `solver-analysis-ui-0370m65` was CANCELLED alone three times at the 600 s per-file timeout in the
  final RC2 run 49566816623 (BUILD-IDENTITY status; Development Report :31). It passed only on Linux with 1800 s (run 49655342971). No
  report covers it: cause, Windows timeout, runtime budget.
- 6.5 suite under parallel load: `host-slots-0370m62` also failed once (Development Report, last table row). workbench.md covers only
  engine-manager-0370m65.
- regress.md has no owner or release vehicle for the 5.37 test fixes. Any fix changes the fingerprint, so it needs a new build id, a
  new manifest and new trust entries, and the Workbench pins mwcli.exe `3f50fa09…`. A decision is missing: ship 5.37 with test-only
  fixes, or keep 5.36 and record the 18 as classified.
- The prepared patch exists only in the scratchpad (regress.md 2). Making it durable is a P1 action, and nothing is planned for it.

### P2 Mathematical accuracy of MCCFR/EV
- **No accuracy measure for multiway MCCFR results in production.** `hu-exploitability` is "MCCFR: NOT RUN (needs --gain)"
  (`linked-analyzer.cjs:119`), and `multiway-deviation-gain` is NOT RUN in one analysis (quality.md 1.1). So "approved" for MCCFR
  means only that the EV sampling error is small and fallback is low; it does not mean low exploitability. None of the reports puts a
  number on what `--gain` would cost per cell.
- **Equilibrium-invariant stability measure** is open (Development Report section 6: seed-stability fails on AKQ, clairvoyance and half
  street at every budget). Not in the four reports.
- **DCFR 16-bit quantisation accuracy.** Every refused tree, and every tree above 4000 MB at float32, runs with i16 regrets and u16
  sums, re-quantised per node on every update (`solver.c:866-871`, `:887-891`). solver.md proposes 8-bit sums but gives no
  measurement of the 16-bit error against float32 on the same tree (exploitability / `--hu-check64`). That baseline is needed before
  any further compression.
- **What "approved" means for DCFR.** 34 of the 46 approved cells are hu-dcfr [V: `Counter((route, usableWithQuality))` gives
  hu-dcfr True 34, preflop 6, mw-postflop 6]. Their ev-ci95 is PASS with measured 0 ("exact within the tree"). Not quantified: the
  bet-abstraction error and the error of the preflop-MCCFR ranges fed into them (range-fallback never failed, but range accuracy is
  not measured). The headline 46/134 is therefore mostly a DCFR result. A plan that targets preflop has to say this.
- Per-action fallback and stdErr are not in the cov134 jsonl (quality.md 6). A re-run with per-action output is needed to confirm
  mechanism (b) on the 1.0 cells.
- The 5.35 table stop at 731,132 deals is "undetermined (instrumented run NOT RUN)" (Development Report :365). Not covered.

### P3 Fallback reduction
- quality.md ranks the levers but gives no **experiment design**: which cells, which budgets, and the acceptance numbers for lever 5
  (own-reach floor, coverage-directed deals, light menus). The light-menu row counts are measured; their effect on the share is
  not.
- The postflop-rooted turn facing-bet cells also fail fallback (0.32 to 0.57 [V], cov134). So lever 2 (re-solve with the linked
  postflop roots) does not clear fallback on its own for turn spots. quality.md cites only the river and median figures.

### P4 HU DCFR memory
- solver.md is thorough on memory. What it lacks:
  - the **time** side: 4 study entries hit the 3600 s `solver-timeout` (Development Report :223 and :357). solver.md only projects
    iterations per hour;
  - the **missing resume**: a solution is view-only, so a timed-out solve is lost;
  - **range pruning**: the effect is not quantified;
  - **per-cell board / range / cfg**: not recorded in the jsonl (solver.md 2.6), so the 16 trees cannot be re-estimated as they
    were. 6.6 needs the cov134 tool to record the HU cfg (or its SHA-256 plus the file).

### P5 Postflop and multiway
- **Every one of the 13 mw-postflop cells has exactly 3 live seats [V].** No 4, 5 or 6-way postflop cell is measured. So the
  `MAX_POSTFLOP_SEATS = 6` (`src/solver-translate-536.js:57`) region from 4 to 6 seats has no quality evidence, and 7-8 has no
  rationale (solver.md 4). The 36 refused `unsupported-players` cells and the 26 `engine-feature-missing` cells (ICM postflop,
  straddles, flop-drop rake) have no cost estimate.

### P6 Coverage benchmarks
- Not covered: a definition of the 6.6 benchmark set (keep the 134 + 62, add 4-6-way postflop and HU deep cells?), and the
  per-street targets that were "not met" (Development Report table: COVERAGE 9.2). No report repeats the targets themselves or
  states what 6.6 must reach. The wall time for the 134 cells (29,572.6 s at the 6.5 defaults, dominated by HU flops; Development
  Report section 4) is the CI-budget constraint for any re-run. None of the four reports mentions it.

### P7 Performance and threads
- No report covers the thread rules end to end:
  - MCCFR training is 1 thread with `shared` streams (`analyzer.cjs:56-60`);
  - EV threads;
  - DCFR threads auto 4 (`hardware-rule-0370m65.cjs` recommendHuThreads);
  - the provisional hardware rule v2.
- Also missing: the CI performance job (`ci-perf-job.yml`) NOT RUN, and no timing on 7f8469d8 (Development Report :368).

### P8 Store
- **The store is unmapped.** None of the four reports covers `analysis/strategy-store.cjs` (708 lines). Facts I checked:
  - **DCFR solutions and 6.4-path preflop decisions are not stored** (`analysis/linked-analyzer.cjs:43`). The most expensive stages
    (HU flops) are therefore recomputed every time.
  - States are stored raw, without EMZ1 compression (`strategy-store.cjs:10`).
  - The default limits are 8 GiB and 1000 entries, with LRU eviction (`:28-29`, `:44`).
  - The key includes `engineBuild`, and reuse depends on `resultCompatibleWith` (`:18-27`, `:118`). A 6.6 engine build therefore
    invalidates every stored state unless its manifest lists 7f8469d8.
  - `WORKBENCH_65` equality in the result validator (workbench.md 4.2) is the same kind of compatibility trap for saved results.

### P9 UI
- workbench.md covers it well: no ETA, codes only, section 7 unreachable. Missing:
  - the Windows ui65 cancellation (P1);
  - the real 4K monitor check, NOT RUN;
  - a user guide for 6.4/6.5 (workbench.md 1.5 notes that none exists, but does not plan it).

### P10 Endurance
- Covered in detail (workbench.md 4.4). Missing: the **8-hour PC run (choice D), NOT RUN**, and the open idle-RSS creep item
  (Development Report :369).

### P11 CI classification and release
- workbench.md proposes a verdict job. Missing:
  - the **PC tests S, E, G, V, T, D, all NOT RUN** (Development Report :36, :443-450): 6.6 acceptance has to schedule or re-scope
    them;
  - CUDA NOT RUN (PC choice G);
  - the Windows engine install (choice E) NOT RUN;
  - the release gating rule for a 5.37 engine (see P1).

## 4. Summary of report quality
- quality.md and solver.md are accurate. Their figures reproduce, and they mark hypotheses.
- regress.md's key corrections are confirmed: c1d520 "same value" is false, and the patch defect at v514:107 is real.
- workbench.md is accurate. Two line numbers are off by one.
- Gaps, in order of how much they matter:
  1. no report says that the coverage baseline uses a superseded build;
  2. the strategy store is unmapped (no DCFR caching);
  3. there is no accuracy measure for approved MCCFR results (`--gain` not run);
  4. multiway evidence exists only for 3 live seats;
  5. the Windows ui65 cancellation, the 3600 s DCFR timeouts and the PC tests that were NOT RUN are omitted.
