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
