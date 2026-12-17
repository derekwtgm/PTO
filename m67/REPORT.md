# EightMax Workbench 0.37.0 M6.7 and Solver 5.38 development preview

17 December 2026 • Partial implementation, acceptance pending

## What runs

Open River.html for the self-contained heads-up simulator. The EightMax JavaScript solver runs in background workers. It builds a river game from the current board, solves for both uniform ranges, reads the acting combination at the current path and samples its strategy. Only the acting player's hole cards enter that request. The session applies the action to the pot, stacks and turn, evaluates the showdown or fold and deals again. Winners are displayed per hand. Each new hand resets stacks. This is an isolated river exercise with 10 BB in the pot and 10 BB behind. Both players may check or shove when unopened and fold or call facing the shove.

The existing Workbench desktop, recognition, capture, engine manager, mouse controls and stored analysis paths remain unchanged. No connection from those paths to this simulator or to live desktop tables has been implemented. The simulator uses its own state. No external environment was specified with verifiable authorization. No external control adapter, tests, or external results. No system-wide emergency hotkey. Only the simulator has automatic execution enabled after Start.

## Execution evidence

The Linux Node 24.24 harness evaluates the packaged HTML scripts using worker threads and a minimal DOM substitute. It runs one table first, then ten, about 38 active seconds each. This exercises actual solver calls and the session state machine. Browser layout, OS events, browser worker startup and native Windows operation are unverified. The Chromium launcher lacked its browser executable. test.py is an unrun browser test for an environment with Playwright and Chromium installed.

| Tables | Applied | Terminals | Cache hits | Median ms | p95 ms | Max ms | Rejected |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 50 | 22 | 26 | 2.23 | 215.34 | 277.41 | 0 |
| 10 | 466 | 195 | 262 | 1.38 | 291.95 | 471.47 | 0 |

Timing starts at worker dispatch and excludes queue wait and deliberate display delay. All applied actions were inside a local 5-second dispatch limit. No claim about external deadlines. The median includes cached node lookups. Up to three workers own fixed table subsets. Each keeps at most ten board solutions. The cache assumes this exact game and must include any new settings if generalized. No GPU, peak RAM or target-PC profiling.

Initial ten-table run logged 101 actions and 3 refusals above the local 0.005 percent pot exploitability limit after 500 iterations. Retained as initial-10.json. The revision checks every 500 iterations to a maximum of 5,000 with the same cutoff and uses worker affinity. Eleven ten-table decisions used a 1,000-iteration solution. This model-specific threshold does not give Workbench quality approval.

The final logs contain 516 unique table/hand/decision indexes. The harness checked legal paths, positive selected frequency, unique request IDs, stack plus pot conservation, pause, resume and Escape. No failures on these checks. guards.cjs rejected 13 invalid, stale, paused, expired or duplicate submissions and accepted one valid control. No independent proof of strategic correctness or exhaustive validation of payouts. Logs include both simulated hands. No real player data.

## Mathematical and speed checks

The candidate adds -ffp-contract=off to both native AVX2 builds while retaining AVX2. It also changes source/VERSION. Linux standalone C harness, Ks7d2c, 100 iterations, one thread, 6 BB pot, 40 BB stacks, no rake and 5% capped at 1. Preset and range generation come from source/tools/c1d520.js. The comparison uses the original exploitability rule, raked absolute difference at most twice the plain difference plus 0.0001 points.

| Compared to JS | Plain difference | Raked difference | Bound | Result |
|---|---:|---:|---:|---|
| Previous AVX2 flags | 0.003175 | 0.008674 | 0.006450 | Fail |
| Candidate AVX2 | 0.001556 | 0.001244 | 0.003212 | Pass |

The candidate also passed this comparison against SIMD and scalar WASM and exactly matched generic x86-64 on both numbers. The scalar test loads the scalar bytes in the first module slot, so the loader prints wasm-simd for both. comparison.json contains the full numbers. An exploratory two-thread run produced different values across cores and is preserved separately. The upstream check specifies one thread. Early setup attempts with numeric size arrays failed native config parsing. Final inputs use the original text sizes. This is an isolated reproduction of one check. Other c1d520 checks, host serialization and Windows regression remain unverified.

Ten separate river boards at 500 iterations, three process launches per board per build, one thread. Median including process startup was 50.84 ms before and 50.77 ms after. Too little evidence of a speed change. Per-board raw output hashes repeated on 10/10 for both builds. Generic-core output matched 0/10 before and 10/10 after. Worst root exploitability was 0.00211029% before and 0.00211485% after. No general accuracy gain inferred.

## Big blind coverage and open work

BB.html computes chip EV for a single matched jam with action closed, eight individual 0.1 BB antes, weighted opponent hand classes, card removal and half ties. Call cost equals matched wager minus one. Final pot equals twice the wager plus 0.8 and a further 0.5 when the SB folded. The table uses existing quantized exhaustive equities. The test compares all 169 classes at 96 integer depths and two blind cases against the same library's random-hand equity and pot formula, 32,448 cases, plus invalid inputs and a blocker example. No independent enumeration. This is a conditional response to a supplied range. Open raises, limps, multiway action and ICM are outside this study.

The prior 6.6 report gives 115/134 available, 76/134 approved, 17/64 unseen available and 10/64 unseen approved. Neither benchmark was rerun. The new studies do not count toward those figures. No evidence of meeting 95% availability, 75% approval, 80% preflop approval, below 15% continuation fallback or zero regression failures. Multiway improvements, unresolved benchmarks, endurance tests, desktop integration, full Windows packaging and PC validation remain open.

## Development and reproduction

PTO branches workbench-0370-milestone-6.7 and eightmax-5.38 descend from 6.6 and 5.37. No merge or previous release replacement. Review covered release records, build workflows, analyzer and result contracts, native build, solver sources and c1d520. Open issue search returned no entries. Direct Git checkout and full base ZIP transfer were unavailable. Individual source files were fetched through GitHub. Both new Windows workflows were committed. No runs or downloadable Windows artifacts were returned for their commits. The Workbench workflow assembles the previous desktop tree alongside m67. It leaves its original solver selection intact. Native binaries are built separately by the solver workflow. Neither workflow is verified.

The ZIP includes study source, tests, logs and workflow copies. Full prior trees remain on GitHub. Run python3 build.py to regenerate the HTML, node harness.cjs 35 for a fresh random run, node guards.cjs and node bb-test.cjs for checks. Run sh replay-native.sh in a disposable extracted copy on Linux x86-64 with AVX2/FMA, GCC, Python and Node to regenerate native comparisons. These tests overwrite logs. The build symbol suffix avx2 is used for all three standalone drivers, including generic, to keep the same harness. Compiler flags distinguish them. The release binaries were not built here.
