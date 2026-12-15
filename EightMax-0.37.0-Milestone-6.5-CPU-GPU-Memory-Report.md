# EightMax Test Workbench 0.37.0 Milestone 6.5 / EightMax 5.36: CPU, GPU and memory report (deliverable 10)

**Summary.** EightMax 5.36 trains the same states as 5.35 at every thread count, and a checkpoint resumed on another thread count
gives the uninterrupted state. Only one clean thread measurement beyond one thread exists: 2 threads gave a 1.52x to 1.76x speed-up
on the deal stream (4-CPU development machine). Asked for 4 threads, the engine itself chose 2, so there is no 4-thread figure. The
12/16/24-thread points need the PC sweep (choice T). The recommended configuration for the i7-13700F PC is therefore **provisional**:
threadsShared 1, threadsDeal 2, batchDeals 8, memoryMiB = min(available x 0.5, 16384). In this round no GPU was measured. CUDA is
NOT RUN (no NVIDIA device here). OpenCL ran only on a CPU implementation (pocl), so it proves the code path and agreement, not GPU
speed. The engine has no GPU training path. Memory is the clearest gain: at 2048 MiB, 5.36 trains up to 1,178,385 deals on the
first-integration spot, where 5.35 stops at 731,132. At 4096 MiB, 5.36 completes 2,000,000.

**Status:** threads 1 to 4 on Linux: MEASURED (2 threads clean; 4 threads ran on 2 threads). Threads 6 to 24 on the PC: NOT RUN (PC
choice T). Determinism and checkpoint continuation: PASS. CPU vs CUDA vs hybrid on a GPU: NOT RUN (PC choice G). OpenCL on CPU
(pocl): PASS, 12 of 12 (not a GPU). Memory limits at 2048 and 4096 MiB: MEASURED. The recommendation is provisional until the PC
sweep.

Every figure below is copied from the Workbench document `docs/PERFORMANCE-0.37.0-M6.5.md` (named "PERFORMANCE" below, with its
section) and from the evidence that document names under `evidence/0.37.0-m65/perf/` and `evidence/0.37.0-m65/m2-study/`. These are
timings and resource figures, not accuracy claims. No percentage of GTO accuracy is stated or implied. Every analysis result keeps
`gtoClaim: false` and `accuracyVerified: false`.

## 1. Machines, engines and what "clean" means

| machine | what ran there | source |
|---|---|---|
| Development machine: Intel Xeon, 4 logical CPUs, 16087 MiB, Linux 6.18, Node 22, no GPU, shared with other work | thread sweeps, memory benchmark, OpenCL on pocl | PERFORMANCE 2 |
| GitHub Actions `ubuntu-latest`: 4 vCPU, 16 GB, dedicated runner, not under load | heads-up DCFR budgets and thread sweep, EV samples, table limits at 2048 and 4096 MiB | PERFORMANCE 9 to 11 |
| The i7-13700F PC (24 logical, 16 GB, RTX 4060 Ti), Milestone 6.4 run | the 6.4 baseline: 1 -> 2 threads 1.641x on 5.35, no load evidence | `evidence/0.37.0-m65/perf/pc-6.4/performance.md` |
| The i7-13700F PC, Milestone 6.5 | thread sweep 1 to 24 (choice T), GPU benchmark (choice G) | **NOT RUN** (PC tests) |

**Engine builds.** The final EightMax 5.36 release build is `7f8469d8a33cab7f`, with Windows `mwcli.exe` SHA-256
`3f50fa09...17bd` and Linux `mwcli` SHA-256 `66869303...3a34`. **None of the timings here were made with that build.** The
development figures (PERFORMANCE 1 to 8) were measured with the S2 build `5a3e3ca9760c913f`. The CI figures (PERFORMANCE 9 to 11)
were measured with `4ad76a7d1c929d0c`. PERFORMANCE 8 and the 5.36 release notes (RELEASE-5.36.md, packages S3 and S4) record why the
computed results carry over: every compared state, node output, EV, gain and heads-up solution of the final build is
byte-identical to those of the measured builds, with one qualification: the step from `5a3e3ca9760c913f` to `4ad76a7d1c929d0c` (the S2
fix pass) changed program source (`solver.c` / `solver.h` `load_mem_mb`, `mwcli_hu536.hpp`). Its equal results rest on the S2 fix-pass
records in RELEASE-5.36.md (compatibility suite 70 of 70, heads-up solve bytes unchanged) and were not re-checked by package M
(PERFORMANCE 8). The only program change after `4ad76a7d1c929d0c` is `--hardware` (its `threadsDeal`
and basis text), and no measuring tool reads it. Timings and peak memory belong to the build and machine they were measured on.
They were not repeated with `7f8469d8a33cab7f`.

**Timing rule (PERFORMANCE 2).** A timing counts as clean only when all of these held:
- the load average before the run was 1.5 or less;
- no more than 1.5 CPUs were busy with other work before or during the run;
- the run did not exceed the CPU count (more threads than logical CPUs are labelled OVERSUBSCRIBED).

Timings labelled under load or OVERSUBSCRIBED are never used for a scaling claim or a recommendation.

## 2. Threads 1 to 24: benchmark status

| thread count | development machine (Linux, 5.36) | CI (Linux, 4 vCPU) | i7-13700F PC |
|---|---|---|---|
| 1 | clean (fix-pass sweep `thread-sweep-3.json`) | DCFR: measured (PERFORMANCE 9.3); the MCCFR study runs at 1 thread, MCCFR scaling NOT MEASURED | 6.4: measured (5.35) |
| 2 | **clean**: deal8 1.523x, deal16 1.54x, deal32 1.757x (one clean run) | DCFR only: S(2) 1.802 to 1.938 (PERFORMANCE 9.3); MCCFR NOT MEASURED | 6.4: 1.641x (5.35, one run, no load evidence) |
| 4 | requested 4, but the engine's own choice ran 99.6 % or more of the batches on 2 threads: **no 4-thread figure exists** | DCFR only: S(4) 2.165 to 2.522 | NOT RUN |
| 6, 8 | OVERSUBSCRIBED (4 CPUs): observation only, never used | NOT MEASURED | NOT RUN |
| 12, 16, 24 | not possible (4 CPUs) | NOT MEASURED | **NOT RUN** (PC choice T: `--threads 1,2,4,6,8,12,16,24`) |
| 3 | not in the thread list; observed only under OVERSUBSCRIBED 6-thread requests | - | NOT RUN |

### 2.1 Clean fix-pass sweep (development machine, 5.36, 200,000 deals, 2048 MiB, 2 repeats)

Source: PERFORMANCE 3.1, `evidence/0.37.0-m65/perf/dev-linux/thread-sweep-3.json`. 23 of 40 timings are clean. About one CPU was
busy with other work throughout, so "clean" here means about 3 free CPUs of 4.

| configuration | wall s at 1 / 2 / 4 threads (median) | speed-up at 2 threads (clean) | CPU % at 1 / 2 / 4 | share of updates at the requested count (1 / 2 / 4) |
|---|---|---|---|---|
| shared stream | 6.901 / 7.030 / 6.940 | 0.982 (one traversal thread) | 98.7 / 98.5 / 99.1 | one thread only |
| deal, batch 8 | 6.893 / 4.526 / 4.260 | **1.523** | 98.5 / 180.2 / 180.9 | 1 / 0.9919 / 0.0018 |
| deal, batch 16 | 7.228 / 4.693 / 4.440 | **1.54** | 99.1 / 181.0 / 179.9 | 1 / 0.9974 / 0.0026 |
| deal, batch 32 | 7.609 / 4.516 / 4.479 | **1.757** (1 of 2 runs clean) | 99.0 / 181.0 / 179.5 | 1 / 0.9962 / 0.0038 |

The 4-thread wall times measure the 2-thread setting, because the engine chose 2 threads, so they are rejected as 4-thread points.
With `EIGHTMAX_THREAD_CHOICE=fixed` (every update at the requested count, 16,000 deals), 4 threads were far slower than 2 while one CPU
was busy elsewhere: deal8 took 2.37 s against 0.33 s. That run was labelled under load and is used for determinism only.

The **shared stream trains on one thread** whatever the threads argument says (5.35 and 5.36), as the PC showed in 6.4.

The earlier sweeps (`thread-sweep.json`, `thread-sweep-2.json`) ran without cool-down, under load average 1.66 to 9.58. They are
**NOT MEASURED CLEANLY** and are not used (PERFORMANCE 3).

### 2.2 Heads-up DCFR threads (CI, not under load)

Source: PERFORMANCE 9.3. 20 iterations, 3 runs per count, median seconds per iteration.

| configuration | 1 thread | 2 threads | 4 threads | S(2) | S(4) | solution at 1 / 2 / 4 threads |
|---|---:|---:|---:|---:|---:|---|
| flop-weighted (round a2) | 9.4866 | 4.8954 | 3.7614 | 1.938 | 2.522 | one SHA-256 |
| flop-uniform (a2) | 11.5557 | 5.9869 | 4.5956 | 1.930 | 2.515 | one SHA-256 |
| turn-2c (a2) | 0.0236 | 0.0131 | 0.0109 | 1.802 | 2.165 | one SHA-256 |

DCFR rule: use 4 threads where 4 or more logical processors exist. 6, 8, 12, 16 and 24 DCFR threads are NOT MEASURED.

## 3. Recommended configuration (hardware rule v2, provisional)

Source: PERFORMANCE 4, `evidence/0.37.0-m65/perf/dev-linux/rule-derivation.json`.

Rule v2 recommends only thread counts with a **measured** speed-up. Version 1 extrapolated a 5-thread "knee" from one point; that was
withdrawn (review finding M1-R1). The two measured 2-thread points are:
- 1.641x on the PC (6.4, 5.35, one run, no load evidence);
- 1.523x on the development machine (clean).

No other count has a usable measurement.

| setting | value for the i7-13700F PC (24 logical, 16 GB) | basis |
|---|---|---|
| threadsShared | 1 | the shared stream uses one traversal thread (measured) |
| threadsDeal | **2** (= min(2, logical processors)) | the only measured useful count; expected deal-stream speed-up about 1.5x |
| batchDeals | 8 | larger batches were not measured to converge better per deal |
| memoryMiB (MCCFR) | min(available x 0.5, 16384); 6000 MiB with 12,000 MiB available | rule text in PERFORMANCE 4 |
| heads-up DCFR threads | 4 | PERFORMANCE 9.3 |
| heads-up DCFR memory | min(max(rule, min(3072, ceiling)), 8192); 6000 MiB on the 16 GB PC | PERFORMANCE 9.2 |
| EV samples | 200,000 (preflop and postflop) | PERFORMANCE 10 |
| DCFR target / maxIter / checkEvery / solve cap | 0.5 % of the pot / 1000 / 10 / 3600 s | PERFORMANCE 9.5 (the cap is an open issue, section 6) |

The rule is **provisional** until the PC sweep (choice T) measures every useful count. The 5.36 release build prints the same rule
through `mwcli --hardware` (RELEASE-5.36.md, package S3/S4: `threadsDeal` = min(2, logical processors)). The Workbench applies none of
this automatically: it is advice only. The service's default maximum (2 threads, 2048 MiB) caps what the panel shows unless `serve`
is started with higher limits.

Still unknown until the PC sweep:
- whether 3, 4 or 8 threads gain on the PC;
- whether the E-cores change the result;
- whether batch 16 or 32 scales better.

## 4. Deterministic training and checkpoint continuation

Sources: PERFORMANCE 1 and 3, `thread-sweep.json`, `thread-sweep-3.json`, `memory-bench.json`.

| check | result |
|---|---|
| one state SHA-256 across threads 1 to 8 and 2 repeats (shared, deal8, deal16, deal32; 5.35 and 5.36) | **PASS** |
| 5.35 state = 5.36 state at equal settings | **PASS** |
| continuation: D/2 deals at 1 thread, resumed to D at 4 threads, = the uninterrupted state (automatic thread choice) | **PASS** (4 of 4 configurations, 5.35 and 5.36) |
| fixed thread choice (`EIGHTMAX_THREAD_CHOICE=fixed`): one state at 1, 2, 4, 6 and 8 threads | **PASS** (deal8, deal16, deal32) |
| continuation with the fixed choice | **PASS** (3 of 3) |
| cross-platform: Linux 5.35/5.36 states at 100,000 and 500,000 deals = the states the PC computed with Windows 5.35 in 6.4 | **PASS** |
| heads-up DCFR: one solution SHA-256 at 1, 2 and 4 threads (checkEvery set) | **PASS** (PERFORMANCE 9.3) |

State SHA-256 at 200,000 deals (both engines, every thread count):

| configuration | state SHA-256 |
|---|---|
| shared | `cd7b26b8...03c1` |
| deal8 | `c35e5eab...c9c0` |
| deal16 | `10960464...a864` |
| deal32 | `7162999f...0014` |

The training runner of the Workbench (`analysis/training-runner.cjs`) trains in checkpointed chunks with pause, resume and cancel.
Endurance covers it under load (see the Endurance report). In the final validation run 49566816623 on the release ZIP RC2, the
1-hour endurance passed on both systems with the 5.36 build:
- Windows (bundled build `7f8469d8a33cab7f`): 2151 jobs, 0 unexpected, working set +3.2 MB (allowed 85.1), private bytes +11.4 MB
  (allowed 92), handles -0.3 (allowed 64), threads -0.5 (allowed 4), orphans 0, temp files 0;
- Linux (5.36 Linux build, dev-override): 3979 jobs, 0 unexpected, RSS +10.5 MB (allowed 99.2), fds and threads unchanged, orphans 0,
  temp 0.

The 4-hour Windows endurance in run 49566816623 is **PASS**: 240 min, 10667 jobs, 0 unexpected; service working set +6.2 MB (allowed 87.7), private bytes +8.4 MB (allowed 96), handles -0.1, threads -0.2, orphans 0, temp files 0. The 8-hour endurance on the PC (choice D) is NOT RUN.
These are endurance limits, not timings for this report.

## 5. CPU vs CUDA vs OpenCL vs hybrid

Source: PERFORMANCE 6, `evidence/0.37.0-m65/perf/dev-linux/gpu-bench.json`.

| path | development machine | PC |
|---|---|---|
| CPU-only training (requestedDevice cpu, gpuBufferPeakBytes 0) | **PASS** (5.35 and 5.36) | 6.4: all training on the CPU |
| `--equity`: 24 cases, CPU 1 thread = CPU 2 threads = independent JavaScript enumeration (18 cases with a board) | **PASS** 24 of 24 | NOT RUN in 6.5 |
| CUDA equity (device gpu) and hybrid (device both) | **NOT RUN** (no NVIDIA driver) | **NOT RUN** (choice G) |
| `--gain exact-hu` on the CPU, 12 studies, bits = recorded Linux bits | **PASS** 12 of 12 | NOT RUN |
| `--gain exact-hu` on **OpenCL on CPU (pocl), not a GPU**, device gpu and both: aggregate bits = CPU | **PASS** 12 of 12 (path and agreement only, never GPU speed) | OpenCL on the RTX 4060 Ti: **NOT RUN** (choice G) |
| `gpustress` (5.36, 2 rounds) | PASS (functional only, device cpu) | NOT RUN |

Device detection. In 6.4 the PC reported CUDA available: "NVIDIA GeForce RTX 4060 Ti", compute capability 8.9, 8188 MiB
(`pc-6.4/performance.md`, which records only the `--cuda-info` output). OpenCL was also detected on the PC in 6.4, as recorded in
the 6.4 PC baseline by the release team; that OpenCL detection is not in a workbench evidence file. No 6.5 run used a GPU.

**GPU training.** It cannot be claimed or recommended.
- The 5.36 capabilities list `features.gpu.training: false`. CUDA and OpenCL serve equity and best response only
  (`capabilities-5.36.json`).
- The only training stage a GPU could take over is hand scoring. It was 0.18 % to 0.53 % of training time in every memory-benchmark run
  (`gpuStageBound.scoringShare`). By Amdahl's law the gain would be below 0.6 % before any transfer cost.
- A GPU would matter only for a new vectorised heads-up trainer. That would have to be measured against the CPU DCFR at equal
  exploitability (PERFORMANCE 6.4).

## 6. Memory limits

### 6.1 MCCFR table limit (first-integration spot, 1 thread)

Sources: PERFORMANCE 5 (development machine) and PERFORMANCE 11 / DECISIONS62 7 (CI round a1, `m2-study/a1/limit-2048/`,
`limit-4096/`).

| memory argument | engine | deals reached | table limit | rows | table MiB | peak RSS MiB |
|---:|---|---:|---|---:|---:|---:|
| 2048 | 5.35 | 731,132 | yes | 10,632,932 | 1157.5 | 1312.3 |
| 2048 | 5.36 | 1,178,385 | yes | 16,777,208 (2^24 - 8) | 1590.1 | 1638.8 |
| 4096 | 5.35 | 1,528,538 | yes | 21,359,965 | 2295.7 | 2543.5 |
| 4096 | 5.36 | 2,000,000 (completed) | no | 27,391,402 | 2718.6 | 2765.0 |

At 2048 MiB, 5.36 completes 1,000,000 deals (peak RSS 1468.4 MiB) where 5.35 stops at 731,132 (PERFORMANCE 5). On the preflop-rooted
cell `C:c8:100bb:facing-4bet` at 2048 MiB, 5.36 reaches 355,513 deals against 303,613 for 5.35.

How the 5.36 limit works (from its source): the row hash doubles when half full and is refused when used bytes plus the whole new
table exceed the budget. So the limit falls at 2^24 rows at 2048 MiB and 2^25 rows at 4096 MiB.

Why 5.35 stops at 731,132 deals is **undetermined**. An instrumented run is NOT RUN (DECISIONS62 7).

Effect on the studies (DECISIONS62 8):
- **No 4,000,000-deal entry fits at 4096 MiB.** Every 4M entry of every study reached the table limit.
- 2,000,000 deals fit for 5 of 44 heads-up decisions, 6 of 13 postflop-rooted decisions and 7 of 62 preflop-rooted decisions.

### 6.2 5.36 uses less memory at equal deals

At 200,000 deals with the same table MiB (PERFORMANCE 3):

| stream | 5.36 peak RSS | 5.35 peak RSS |
|---|---:|---:|
| shared | 375.75 MiB | 470 MiB |
| deal8 | 488.8 MiB | 579.95 MiB |

Every run that both engines completed gave the same state.

### 6.3 Heads-up DCFR memory

Sources: PERFORMANCE 5 and 9.

- On the one spot well above the process floor (`flop-third`), the `--hu-estimate` figure was 1683.8 MiB and the measured peak
  1681.8 MiB.
- On CI, the peak RSS of every solved flop was the estimate plus 11.5 to 27.1 MiB.
- The 50 heads-up flop trees of the 6.4 matrix need 313.6 to 22,668.7 MiB:
  - 34 fit 6000 MiB (the 16 GB PC rule);
  - 35 fit 8192 MiB;
  - 15 fit no setting. 8192 MiB is the maximum of the solver's own allocation guard `EIGHTMAX_MEMORY_MIB`, which the bridge now sets
    to min(memMiB, 8192).
- A tree above the memory setting is refused before allocating (`hu-memory-refused`). It is never replaced by a smaller tree.

### 6.4 NOT RUN (memory)

- the uniform-flop DCFR peak at more than 2048 MiB on the development machine;
- the `mw3flop` limit at 2048 MiB;
- 4,000,000 deals above 4096 MiB;
- any memory figure on the PC in 6.5.

## 7. Before and after (6.4 PC baseline -> 6.5)

| item | Milestone 6.4 (PC, 5.35) | Milestone 6.5 (5.36) | source |
|---|---|---|---|
| deals at 2048 MiB, first-integration spot | 731,132 (table limit) | 1,178,385 (limit); 1,000,000 completes | PERFORMANCE 5, 11 |
| 1 -> 2 threads, deal stream batch 8 | 1.641x (one run, no load evidence) | 1.523x (clean, 4-CPU machine) | PERFORMANCE 4 |
| shared stream threads used | 1 | 1 | PERFORMANCE 3 |
| GPU | CUDA detected (`pc-6.4/performance.md`) and OpenCL detected (6.4 PC baseline as recorded by the release team; not in the workbench evidence), not used | not used; CUDA/OpenCL GPU NOT RUN | `pc-6.4/performance.md`; PERFORMANCE 6 |

## 8. Remaining PC tests for this report

| choice | what | limit | state |
|---|---|---|---|
| T | thread sweep 1, 2, 4, 6, 8, 12, 16, 24 threads, both engines, cool-down, reference 1,000,000 deals at 4096 MiB | 360 min | **NOT RUN** |
| G | CPU / CUDA / hybrid / OpenCL GPU equity and exact-hu agreement, `gpustress` | 120 min | **NOT RUN** |

A part that cannot run is reported NOT RUN, never PASS. Merge fix R-2 makes the runner report choice T as NOT RUN (partial) whenever
its `notRun` list is not empty.
