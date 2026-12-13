# Milestone 6.5 / EightMax 5.36: development checkpoints

Branches: Workbench `workbench-0370-milestone-6.5` (from 6.4 `96552943`), solver `eightmax-5.36` (orphan; first commit `49e01aef` =
the 5.35 release tree, restricted to source, documents and build info, byte for byte). Binding design: `DESIGN-0.37.0-M6.5.md`.

## Checkpoint 1 (2026-12-12): baseline and toolchain
- PC results of 6.4 received (`c7f9840e-results.zip`): startup, solver, solverperf, coverage, display, solver rerun, the standalone check
  and `--cuda-info` / `--opencl-info` (RTX 4060 Ti, compute 8.9, 8188 MiB; OpenCL 3.0 NVIDIA with double precision). Baseline as stated
  by the user: no repeat required.
- Windows toolchain reproduced: the 5.35 tree rebuilt here with `g++-mingw-w64-x86-64-posix` 13.2.0-6ubuntu1+26.1 gives EightMax.exe
  `931d54a3...`, mwcli.exe `621f81b1...a841`, eqtime.exe `e848839d...`, gpustress.exe `67eaab9e...`: 4 of 4 byte-identical to the
  shipped 5.35. Wine 9.0 runs mwcli.exe (`--build-id` -> `EightMaxBuild=2e68f567199245a4`) when started with a minimal environment.
- Feasibility of postflop roots with the unchanged 5.35 engine (Linux mwcli `28c32ebe...`): a hand-built heads-up flop-rooted spec
  (board Ks8d5h, pot 5.7 bb, uniform 1176-combo ranges, 3 flop sizes) trains 200,000 deals in 1.1 s (compact) / 1.9 s (exact cards);
  the hero hand has a row at the flop root; `--gain exact-hu` works. Exploitability (exact-hu, bb): compact 1.20 (200k), 0.94 (1M),
  0.85 (4M) - a plateau of the compact abstraction near 15 % of the pot; exact cards 4.64 at 200k (more below).
- 5.35 memory limit cause (source reading): the strategy table, row metadata and hash grow by doubling `std::pmr::vector`s charged to
  one ScratchBudget, so a growth step needs the old and the new block at once. The exact-card flop spec stopped at 2,792,726 of
  4,000,000 deals at 3072 MiB with a 1893 MiB table (rows 16,777,215 = the point where the row hash doubles).

## Checkpoint 2 (2026-12-12): first implementation round
Development trees are local; their commits are merged into the release branches at packaging. Figures below are from the package
summaries and their evidence files (to be copied into the release with the reports).
- Solver 5.36 package S (engine changes, build `683c99a5df15e7a1`, Linux and Windows rebuilt twice from clean copies with identical
  SHA-256 for all 8 programs). Reserved tables replace the doubling vectors: on the first-integration default tree at 2048 MiB,
  5.35 stops at 731,132 deals; 5.36 completes 1,000,000 deals with the same state SHA-256 (`97a6be23...`) that 5.35 gives at
  4096 MiB, and reaches 1,178,385 deals before the kept 5.35 logical hash rule stops it. New verbs `--capabilities`, `--ranges`,
  `--hardware`; SOLVER-API-1.0.md. Compatibility suite (10 specs, 43 requests): 5.36 Linux byte-identical to 5.35; under Wine the
  same after CRLF->LF (functional evidence only, not a Windows PASS). Regression suite: 884 PASS, 100 BLOCKED (need the HTTP host,
  not started by the package), 37 SKIPPED, 0 new failures against 5.35 (426 re-run tests, identical classes).
  Review: 1 major finding (S-R1: at very small memory settings reserved tables can stop earlier than 5.35, breaking the byte
  identity rule) and 7 minor ones. Fix pass in progress (interrupted once by a usage limit and restarted).
- Workbench package W (engine manager): manifests, SHA-256 trust store, engine selection, rollback, refusal of incompatible engines,
  fake-engine tests. Review findings W-1..W-10 handled; open: UI and launcher still use the pinned 5.35 (packages U and R), 7
  release-integrity tests fail until package R regenerates the manifest.
- Workbench package T (postflop translator, routing, linked analysis): routes preflop -> MCCFR, heads-up postflop -> DCFR,
  3-6 players postflop -> MCCFR rooted at the street; weighted ranges propagated across streets with a per-combo cross-check;
  side-pot layers, short antes refused (`unsupported-ante-side-pot`). Review findings T-1..T-10 fixed. Full suite: 1774 tests,
  1624 pass, 7 fail (the same release-manifest tests), 143 skipped. The real heads-up DCFR test is SKIPPED until package S2 adds
  the `--hu-*` verbs to mwcli. Scratch-harness measurement (not the release verbs): linked heads-up chain flop/turn/river reached
  0.45 / 0.41 / 0.46 % of the pot in 631 s; the flop stage 579 s and about 2.3 GB.
- Running: S fix pass then S2 (heads-up DCFR verbs); Q (quality, reference games, convergence) and P (strategy store,
  checkpointed training) in separate worktrees.

## Checkpoint 3 (2026-12-13): second round merged
- Workbench packages Q, P, R, U, E and C are implemented, reviewed, fixed and merged into the local 6.5 tree (record and manifest
  regenerated after every merge: 2153 payload files). 6.5 tests on the merged tree: 218, 192 pass, 0 fail, 26 skipped (real-engine
  and Windows-only tests).
  - Q: reference games (AKQ, clairvoyance, half-street, 5 bb push/fold); the engine's best response matches an independent one within
    2.4e-15 bb; 5.35 and 5.36 byte-identical on 250/250 runs.
  - P: strategy store and checkpointed training; a resumed state equals the uninterrupted one byte for byte.
  - R: release tool, ZIP paths at most 120 characters (61 entries relocated), Python exit 112 handled; the Windows workflows are
    written but NOT RUN yet.
  - U: engine panel and section 7 of the UI, 13 screenshots at 3072x1728 (scale 1.25).
  - E: endurance harness; a 10-minute Linux run passed (575 jobs). Idle RSS creep of 0.2-1.2 MB/min to be decided by the 1-hour run.
  - C: coverage matrix (2776 cells: 1974 exact, 706 approximate, 96 unsupported) and the quality gate, now `enforce` by default.
    At the 6.4 settings 82 of 84 run cells are insufficiently-trained by the gate (mostly the EV confidence interval at 2000 EV
    samples), so the gate is reported, not relaxed.
- Solver S2 (heads-up DCFR verbs `--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64`, build `5a3e3ca9760c913f`): review gave
  minor findings only (documentation scope of determinism claims, the load estimate of `--hu-node`, evidence gaps, test gaps for rake
  and ICM); fix pass running.
- Integration: the two real heads-up linked tests that failed with S2 were test set-up mismatches (fallback test needs an engine
  without `huSolver`; the DCFR flop stage needs about 2229 MiB). Fixed and documented; 4 of 4 pass on Linux.
- Running: S2 fix pass; package M1 (threads 1-24, memory, GPU equity measurements).
