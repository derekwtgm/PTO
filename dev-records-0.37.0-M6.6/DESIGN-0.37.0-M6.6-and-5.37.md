# Milestone 6.6 / EightMax 5.37 design (binding for every implementation agent)

Workbench: EightMax Test Workbench 0.37.0 Milestone 6.6 (from 6.5 RC2, ZIP `441582d5...4a65`, dev commit 199bf55).
Solver: EightMax 5.37 (from 5.36 release build `7f8469d8a33cab7f`, dev commit 8d5f383). Written 2026-12-16.
Reconnaissance (facts with file:line, read before you start): `<work>/m66recon/{quality,solver,regress,workbench,critique,fails}.md`.
The 6.5 design `<work>/m65-design.md` sections 0.2-0.5 (machine, honesty, style, units) and 2 (Solver API 1.0, manifests,
trust store, result compatibility) STAY BINDING; read them. Everything below adds to or overrides them.

## 0. Ground rules

### 0.1 Trees
| Tree | Path | Rules |
|---|---|---|
| Workbench dev | `<dev66>` (local git, branch `dev-m66`, from 199bf55) | Edit Workbench code ONLY here; commit to the local git (never push). |
| Solver dev | `<em537>` (local git, branch `dev-5.37`, from 8d5f383) | Edit solver code ONLY here; commit locally. |
| 5.36 Windows test patch | `<work>/em536fix/em536-windows-test-portability.patch` (+ `tree/`) | input for package S1; read only |
| PTO worktrees | `<pto-6.6>` (branch workbench-0370-milestone-6.6), `<pto-5.37>` (eightmax-5.37) | ONLY the main thread commits/pushes there. Agents never touch them. |
Read only: `<work>/dev65`, `<work>/em536`, `<pto>`, `<pto-5.36>`. Never touch `<home>/pie*`,
`<work>/{em535,wb63,dev64}`.

### 0.2 Machine and concurrency
4 CPUs, 15 GiB, shared by 2 agents and the main thread. Solver runs: threads <= 2 (unless measuring threads), wrap in `timeout`,
memory <= 4096 MiB (unless measuring memory; never above 6000), scratch under `<scratch>/<pkg>/`; delete
states > 50 MB when done. Long measurements (> 20 min) are NOT run locally: write the tool and its CI job; the main thread runs them on
GitHub Actions. Linux build of the solver: `node build.js && sh source/native/build.sh linux` (about 2 min); Windows:
`CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix sh source/native/build.sh windows`. Wine only with the minimal
environment of m65-design 0.2; Wine results are functional evidence, never "Windows PASS".

### 0.3 Honesty (unchanged, restated)
No fabricated result; every number from a file you produced (name it). Classes PASS, FAIL, WARNING, BLOCKED, SKIPPED, CANCELLED,
TIMED OUT, NOT RUN; only PASS is a pass. No GTO-accuracy percentage; `gtoClaim:false`, `accuracyVerified:false` stay. Result classes:
exact / approximate / approximate-abstracted (NEW, section 4) / precomputed / insufficiently-trained / unsupported. Never substitute a
strategy silently. Never raise a tolerance or lower a threshold to get green: quality thresholds in `analysis/quality.cjs` (EV CI95
half-width 2 % of pot, continuation fallback 0.25, HU exploitability 1 %, ...) are FROZEN. A test expectation change needs a written
mathematical or technical reason in `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md` (Workbench) or `TEST-EXPECTATION-CHANGES-5.37.md`
(solver). Gameplay isolation rules of m65-design 0.3.4 unchanged.

### 0.4 Compatibility
5.37 must produce byte-identical states, node outputs, EV bits and gain bits to 5.36 for every request 5.36 completes with the same
options (proved by the 6.5 compat suite `tests/fixtures/m65/compat/` plus additions). New behaviour only behind NEW request options or
NEW verbs; defaults unchanged. 5.37 `resultCompatibleWith` = [7f8469d8a33cab7f, 2e68f567199245a4] only if the compat suite proves it.
The Workbench 6.6 must keep working with 5.36, 5.35 (legacy) and 5.1 (rollback) through capabilities; features that need 5.37 are
refused with `engine-feature-missing` on older engines, never emulated silently.

## 1. Versions and deliverables
Workbench `0.37.0-m6.6` "0.37.0 Milestone 6.6", ZIP `EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip`, branch
workbench-0370-milestone-6.6, overlay folder `m370m66-overlay/`, CI request files `ci-dev-request-0370m66.json`, `ci-request-0370m66.json`.
Solver `5.37`, `EightMax-Windows-5.37.zip`, branch eightmax-5.37 (layout of eightmax-5.36: `EightMax/` tree, `release-5.37/`).
ZIP entries <= 120 characters, files < 100 MiB.

## 2. Package S1 (solver): the 18 Windows regression failures
Start from the 5.36 patch (`em536fix`). Fix its known bug (v514.test.js:107: the inserted comment disables the bad-usage refusal loop).
Fix #18 (v55 desktop: the Windows host saves under `%USERPROFILE%\Documents\EightMax`, `server.c:228-240`; the test must look where the
program saves, decided by the same rule). Fix v52 by consuming or cancelling every response body in `tests/checkpoint_host.js`.
#2-4 (archived 5.16/5.17 programs are Linux ELF): the test must run the matching Windows programs if they exist in the release history,
else SKIP with that exact reason (a skip is not a pass; count it). #15-17 cascade: probeExe set only after a successful build.
c1d520: ESTABLISH THE CAUSE (Windows host picks the AVX2+FMA HU core, Linux `gen`; reproducible under Wine bit for bit). Add a host
override `EIGHTMAX_HU_CORE=gen|avx2|auto` (default auto = unchanged behaviour) to the product, document it, and make the test run the
check with `gen` (must then equal Linux bit for bit) AND with the auto core judged by the SAME bound; if the auto core still fails the
bound, keep it FAILING, investigate whether the AVX2 core is numerically wrong (compare its iterates with gen over 1..1000 iterations,
exploitability trajectory, final exploitability) and report; do NOT loosen the bound. Every fix listed per failure in
`WINDOWS-REGRESSION-FIXES-5.37.md` with evidence. Then `source/VERSION` 5.37 (do this in S1 so all later builds are 5.37), rebuild, run
the self-tests and the Linux regression subset that covers the touched tests.

## 3. Package S2 (solver) + Q (Workbench): EV accuracy and fallback
### 3.1 Engine (5.37, all behind new options of the `--ev` request; defaults unchanged)
1. `samples` cap raised from 2,000,000 to 64,000,000 (`action_ev.hpp:1123`), and `minSamples` semantics unchanged.
2. Policy `"averageThenCurrent"` (new value of `policy`): per info set, the normalized average strategy where its row sum > 0; else the
   regret-matched CURRENT strategy of that row where the row exists and has any positive regret (or the uniform regret-matching rule
   where all regrets <= 0 - this is standard regret matching, it is the trained current strategy, not a fallback); else the fallback
   policy (row missing). Report per action and per hand three probability-weighted shares: `averageShare`, `currentShare`,
   `fallbackShare` (fallback = row missing or no usable data, as today). The `coverage` object keeps `maxActionFallbackShare` with the
   SAME meaning (true fallback only) and adds `maxActionCurrentShare`. Mathematical justification (write it in the docs): below an
   action the hero never takes, the hero's own reach is 0, the average strategy there is 0/0 and undefined
   (`mw_es_impl.hpp:357-360`); external sampling still updates the traverser's regrets there (weighted by opponent reach), so the
   regret-matched strategy is the trained response at those nodes. Validate on reference games with known off-path values (AKQ, a small
   exhaustively solvable tree): EV of a frequency-0 action under averageThenCurrent vs the exact EV under the equilibrium continuation
   and vs the best-response continuation; report the errors. If validation shows it is worse than the fallback, report and do not use.
3. Variance reduction (optional, only with demonstrated unbiasedness and benefit): e.g. per-sample enumeration of the actor-relevant
   runouts for small remaining decks, or antithetic/stratified opponent sampling. Must keep the block-seeded determinism. Prove
   unbiasedness with a test against the exact method on small trees (difference within 3 standard errors over many seeds) and measure
   the variance ratio. Skip if not demonstrated.
### 3.2 Workbench (package Q)
1. Two-stage EV (no threshold change): run the 6.5 default samples; if `ev-ci95` fails, compute the samples needed
   N2 = ceil(N1 * (halfWidth/threshold)^2 * 1.2), capped by the engine maximum (2M on 5.36, 64M on 5.37) and by a time budget; run an
   INDEPENDENT second EV with a different seed and N2 samples; the second run alone is judged (never pooled with the first: no optional
   stopping bias). Record both runs. Time limit configurable; if the needed N2 exceeds the cap, record `ev-ci95` FAIL with the needed N.
2. Use `policy:"averageThenCurrent"` on engines that support it (capability `evPolicies` contains it); report average/current/fallback
   shares per action in the result and UI. The `continuation-fallback` check stays on the true fallback share with the frozen 0.25.
   Add a reported (not gating) `current-continuation` figure. On older engines: `average` as in 6.5, labelled.
3. Equilibrium-invariant stability (NEW measurement, reported, gating only where stated): for a decision, across >= 3 independent seeds,
   (a) the spread of the node VALUE per hero hand and of the EV of every action whose average frequency >= 0.05 (in two-player zero-sum
   these values are unique across equilibria even when strategies are not); (b) for HU DCFR, exploitability; (c) for multiway, the same
   value spreads labelled "multiway: no uniqueness theorem; stability, not accuracy". Keep the 6.5 seed-stability (strategy) measurement
   for comparison. Implement as `tools/stability-0370m66.cjs` + quality.cjs `value-stability` check (threshold: 95 % half-width of the
   seed spread <= the frozen EV CI threshold, 2 % of pot) - reported in benchmarks, NOT added to the gate (the gate stays as in 6.5).
4. Per-action fallback contribution in every result (`fallbackByAction`), shown in the UI and reports.

## 4. Package S3 (solver) + H (Workbench): heads-up DCFR memory and the 16 refusals
1. Exact memory savings in the HU DCFR (`solver.c`): store per-node arrays only for hands not blocked by the node's board (indexing
   map shared per board), when it is exact (no numeric change: results must be bit-identical to 5.36 for the same tree; prove on the
   compat specs). Measure with `--hu-estimate` and real solves (small trees locally; the 16 cells on CI).
2. Better estimator: `--hu-estimate` must predict within 5 % of the measured peak RSS (measure on 6 trees of different sizes).
3. Reduced precision beyond the existing 16-bit (e.g. 8-bit strategy sums) ONLY with independent numerical validation (exploitability
   of the final average vs 16-bit/float32 on >= 10 trees, difference reported); default off; labelled.
4. Labelled abstraction for range propagation (Workbench H + solver if needed): a turn or river decision whose linked flop stage does
   not fit memory may propagate ranges through an EXPLICITLY ABSTRACTED flop tree (fewer bet sizes / raise cap, every mapping listed,
   opt-in setting `abstractUpstreamWhenOverMemory`, default ON in the benchmark only when labelled), then solve the decision's own street
   tree exactly. Result class `approximate-abstracted`, quality checks computed as usual, reported SEPARATELY from exact-tree results in
   every coverage table. A flop-root decision whose own tree does not fit: optional abstraction of LATER streets (river bet sizes), same
   labelling; never silent.
5. Resumable DCFR (if time permits): checkpoint regrets+sums (EM8SOL4), resume bit-identical to uninterrupted.
6. The 3,600 s bridge limit: replace with a resource-aware limit = predicted time from a measured iterations/s model x safety 1.5,
   configurable, floor 3,600 s, ceiling 4 h; record the model.

## 5. Package W1 (Workbench): defects
1. `RUN-SOLVER-ANALYSIS.cmd` launches the engine-managed service (`--engine-manager`) by default; keep a `5.35` choice; the window
   prints active engine id, version, build and how chosen. `tools/solver-analysis-0370m64.cjs:148` identity uses the active engine.
2. Timeout race: product fix - `killTree` returns a promise that resolves when every killed pid is gone or a zombie (poll, cap 2 s,
   report leftovers in the result `leftoverPids`), `runProcess` awaits it before resolving; test fix - the 6.5 patch plus `alive()`
   treating ENOENT on the /proc read as gone. Stress: 360 local runs at 24-way parallel, 0 failures required.
3. Stale texts: READ-ME-FIRST, CHANGELOG, dashboard/START headings, `ENGINES.cmd`, docs naming 6.4/5.35 as current.
4. Version bump to 0.37.0-m6.6 with a SET-based `WORKBENCH_65` check (`solver-analysis-result.js:214`) accepting 6.5 and 6.6 results.
5. Skipped tests: enable FFmpeg tests on Linux CI (apt ffmpeg), set `EIGHTMAX_TEST_CLI` on Windows CI; list every remaining skip with
   its reason in `docs/SKIPPED-TESTS-0.37.0-M6.6.md`.

## 6. Package B (Workbench): benchmarks (tools + CI, the main thread runs them)
1. Re-run the 6.5 134-cell benchmark with the FINAL 5.36 build 7f8469d8 at 6.5 settings (the 6.5 numbers came from superseded build
   4ad76a7d) = baseline B0; then 6.6+5.37 = B1. Identical recorded hands and comparable settings; settings recorded per cell.
2. The 62 decisions, the 2,776-situation matrix, and a NEW unseen validation set: >= 60 decisions drawn with a fixed seed from recorded
   hand files NOT used by the 134/62 sets (list sources and the exclusion rule), stratified by street and format, 8-max tournaments
   first. Same tool, same settings as B1.
3. A sharded CI workflow (`linux` matrix, N shards, each <= 5 h) that runs a benchmark list and pushes JSONL results to
   `m66-0370-results/<run>-<job>`; a merge tool builds the tables. Per-cell: class, checks, fallback by action, average/current shares,
   EV CI, deals, samples, seconds, memory, engine build.
4. Reports separate: produced / quality-approved / approximate-abstracted / refused, per street, B0 vs B1, plus the unseen set.

## 7. Package U/E/R (Workbench): UI, endurance, CI, release
- UI: ETA from dealsPerSecond and target; plain-language explanations for every warning/refusal code (one table in
  `src/solver-explain-0370m66.js`); strategy database page (list, verify, export/import, prune, compare); engine panel shows active
  build. 4K at 125 % layout test extended.
- Endurance: new job kinds (postflop-root MCCFR, HU DCFR small tree, 3-way postflop, linked, cached vs uncached, engine switch,
  checkpoint resume, cancel, memory pressure); 1 h and 4 h on CI (Windows and Linux); 8 h: GitHub-hosted jobs stop at 6 h, so 8 h is
  BLOCKED on CI and stays a PC test.
- CI: a final `verdict` job reads every job's outcome and result files and prints one table with PASS / FAIL / WARNING / BLOCKED /
  SKIPPED / CANCELLED / TIMED OUT / NOT RUN per item; a cancelled or timed-out job is never PASS.
- Compatibility matrix in CI: WB 6.5 + 5.36, WB 6.6 + 5.36, WB 6.6 + 5.37, WB 6.6 + 5.35 (legacy) and 5.1 (rollback).
- Release: `tools/make-release-0370m66.py` (from the m65 tool), 6.6 ZIP, clean-directory extraction test on Windows, no runtime installs.
