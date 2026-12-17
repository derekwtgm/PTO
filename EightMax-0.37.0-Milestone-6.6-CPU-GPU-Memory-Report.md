# EightMax Test Workbench 0.37.0 Milestone 6.6 / EightMax 5.37: CPU, GPU and memory report (P4 / P5 / P7)

## Summary

- **Threads (CI).** EightMax 5.37 gives the same result at 1, 2 and 4 threads on 4-CPU GitHub-hosted runners. This holds on
  Linux and on Windows, in three rounds of the package T job (round 3 counts: PASS 21, BLOCKED 9, FAIL 0). At 4 threads the
  round 3 speed-ups are x2.12 / x2.56 / x3.36 on Linux and x1.95 / x2.44 / x2.69 on Windows, for MCCFR deal streams / heads-up
  DCFR / sampled EV.
- **Threads (PC).** The 1-to-24-thread sweep on the i7-13700F PC is **NOT RUN**. The thread defaults are unchanged from 5.36
  and stay **provisional**: a 4-CPU runner cannot show what 12 or 24 threads do.
- **Heads-up memory.** The new compact layout gives identical solutions. It saves 3.31 % to 7.40 % of peak memory on the
  measured trees. That is far too little for the 16 heads-up cells that B0 refused. On a 16 GB runner with the engine maximum of
  8192 MiB, 2 of the 16 were measured. One of those 2 fits only with the compact layout. The other **14 are NOT RUN**, because
  even their compact estimates (8,722.7 to 21,863.9 MiB) are above 8192 MiB.
- **Time limit.** The fixed 3,600 s heads-up DCFR limit of 6.5 is replaced by a resource-aware limit: 1.5 x a measured time
  prediction, at least 3,600 s and at most 14,400 s. By default the analysis time limit still caps it.
- **Checkpoints.** Deterministic checkpoints PASS. A save followed by a resume gives the uninterrupted result, for MCCFR and for
  heads-up DCFR, on Linux and on Windows CI.
- **GPU.** No GPU result exists for 5.37. CUDA and OpenCL are **BLOCKED** on CI (hosted runners have no GPU). They are **NOT
  RUN** on the RTX 4060 Ti PC.

None of these figures is a measure of strategy accuracy. No GTO accuracy percentage is stated or implied. Every analysis result
keeps `gtoClaim: false` and `accuracyVerified: false`.

**Target PC:** Intel i7-13700F (24 logical processors), RTX 4060 Ti 8 GB, 16 GB RAM. No 6.6 / 5.37 measurement has been made on
it yet.

## Sources

| short name | record |
|---|---|
| T1, T2, T3 | branch eightmax-5.37, `EightMax/T-CI-5.37-ROUND-1.md`, `-ROUND-2.md`, `-ROUND-3.md` |
| HU1, HU2 | branch eightmax-5.37, `EightMax/HU-CELLS-5.37-ROUND-1.md`, `-ROUND-2.md` |
| REL | branch eightmax-5.37, `EightMax/RELEASE-5.37.md` (release state; packages S3 and T) |
| PC | branch eightmax-5.37, `EightMax/PC-TESTS-5.37.md` |
| RL | Workbench `docs/RESOURCE-LIMITS-AND-ABSTRACTION-0.37.0-M6.6.md` |
| BENCH | Workbench `docs/BENCHMARKS-0.37.0-M6.6.md` |
| STORE | Workbench `docs/STRATEGY-STORE-0.37.0-M6.6.md` |
| B1 | `dev-records-0.37.0-M6.6/bench-b1/README.md`, `BENCH-REPORT.md`, `m66-bench-request.json` |
| E1 | `dev-records-0.37.0-M6.6/endurance-e1/README.md`, `VERDICT.md` |
| E2-E5 | `dev-records-0.37.0-M6.6/endurance-e2/README.md`, `endurance-e3/README.md`, `endurance-e4/README.md` and `VERDICT.md`, `endurance-e5/README.md` and `VERDICT.md`; `EightMax-0.37.0-Milestone-6.6-Endurance-Report.md` |
| RECON | `dev-records-0.37.0-M6.6/recon/solver.md`, `recon/critique.md` |
| DESIGN | `dev-records-0.37.0-M6.6/DESIGN-0.37.0-M6.6-and-5.37.md` |

Engine: EightMax 5.37 release build `7f6da16c6019e6a4`, Solver API 1.2.0 (REL). The T rounds and the heads-up cell rounds ran
this build. Benchmark B1 ran the S3 build `e8192df0b53af998`. The B1 README says that build has no solver-code difference from
the release build. That was established by comparing source, not by re-running B1 (B1).

## 1. Threads

### 1.1 CI thread sweep (4-CPU hosted runners)

The thread check passes only if every thread count completes and gives the same result hash. A different hash at any thread
count is a FAIL (PC, "Verdicts"). The speed-ups are measurements, not gates. They are relative to 1 thread on the same runner.

| round (record) | system | MCCFR deal, 2 / 4 threads | heads-up DCFR, 2 / 4 | sampled EV, 2 / 4 | same result at every count |
|---|---|---|---|---|---|
| 1 (T1) | Linux | x1.65 / x2.23 | x1.93 / x2.40 | x2.06 / x3.21 | PASS |
| 1 (T1) | Windows | x1.61 / x2.00 | x1.69 / x2.31 | x1.85 / x2.88 | PASS |
| 2 (T2) | Linux | x1.70 / x2.32 | x1.94 / x2.41 | x2.09 / x3.28 | PASS |
| 2 (T2) | Windows | x1.53 / x1.92 | x1.79 / x2.43 | x1.93 / x2.64 | PASS |
| 3 (T3) | Linux | 2 threads: not in the record / x2.12 | not in the record / x2.56 | not in the record / x3.36 | PASS |
| 3 (T3) | Windows | 2 threads: not in the record / x1.95 | not in the record / x2.44 | not in the record / x2.69 | PASS |

Notes:

- Round 3 is the round of record. Its Linux job used the pinned gcc-13 13.3.0. Its counts are PASS 21, BLOCKED 9 (all GPU),
  FAIL 0 (T3). Round 1 counted PASS 19, BLOCKED 6, FAIL 3, NOT RUN 2. Round 2 counted PASS 20, BLOCKED 9, FAIL 1. The failures in
  rounds 1 and 2 were job defects and a compiler difference. They were not thread failures: the thread check passed in all three
  rounds (T1, T2, T3).
- The Windows thread figures come from the MSYS2 UCRT64 build made on the runner, not from the shipped `mwcli.exe` (T3, REL).
- The PC script `pc-537.ps1` ran under Windows PowerShell 5.1 on the hosted runner: **threads PASS at 1 and 2 threads** in every
  round (T1, T2, T3).
- **8 threads on 4 logical processors** (T1, Linux): MCCFR training is oversubscribed (x1.96 with the engine's `auto` thread
  choice, x0.55 with `fixed`). Heads-up DCFR and EV clamp to 4 threads. Windows showed the same pattern (x1.70 auto, x0.72
  fixed). These are observations of oversubscription, not scaling points.
- **Development machine, 5.37, 1 and 2 threads** (REL, package T; shared with other work; one run each, not a benchmark): every
  workload was identical across thread counts. Speed-ups at 2 threads: MCCFR deal 1.47 (auto) and 1.48 (fixed), heads-up DCFR
  1.86, sampled EV 1.87.
- The shared-stream MCCFR, which the Workbench uses for preflop training, runs one traversal thread whatever is asked. It is a
  single-thread control and tests no threading (PC, REL).

### 1.2 The 24-thread PC sweep: NOT RUN

The PC launcher `Run 5.37 thread and GPU checks on this PC.bat` (script `validation/5.37/T/pc-537.ps1`) is ready. It measures
1, 2, 4, 6, 8, 12, 16 and 24 threads with 2 repeats, for MCCFR deal, MCCFR shared, heads-up DCFR on flop tree `m-a` and sampled
EV. The estimated run time is 30 to 60 minutes, and it needs about 2.2 GB of memory at most (PC). **No PC result exists.** Every
PC figure is NOT RUN (PC, REL).

### 1.3 Thread defaults: provisional

| setting | value | basis |
|---|---|---|
| `mwcli --hardware` threadsShared | 1 | 5.36 rule, unchanged in 5.37 (PC) |
| `mwcli --hardware` threadsDeal | min(2, logical processors), batchDeals 8 | rule v2, from 2-thread measurements on the 24-logical PC and the development machine (PC) |
| Workbench heads-up DCFR threads | auto (4) | PC, "Thread defaults" |
| benchmark B1 | `--hu-threads 4` for heads-up stages, `--threads 1` for the 62-decision MCCFR study | B1 `m66-bench-request.json` |

No default was changed because of the CI figures. They stay **provisional until the PC results exist** (PC, REL, T1 to T3).

### 1.4 Thread terms of the heads-up time model

The Workbench time model (section 3) uses the lowest speed-up measured per thread count (RL, section 1):

| term | value | where it was measured |
|---|---:|---|
| 2 threads | 1.512927 | development machine, final 5.37 build, flop-uniform tree (660,422,784 floats, 16-bit) |
| 4 threads | 2.195349 | 6.5 CI thread sweep, **5.36** build `4ad76a7d1c929d0c` (turn-2c) |
| more than 4 threads | the 4-thread value | not measured (conservative: more threads are assumed to be no faster) |

The 4-thread term and the 16-bit cost per float were **not** re-measured with the final 5.37 build on CI. RL section 4 lists
this as OPEN ("repeat the CI thread sweep with the final 5.37 build").

## 2. Heads-up DCFR memory

### 2.1 The memory rule of the Workbench

The rule is unchanged from 6.5 (RECON solver.md 2.5; Workbench `analysis/hardware-rule-0370m65.cjs`):

- Heads-up memory = max(hardware rule, min(floor 3,072 MiB, ceiling)).
- Ceiling = min(16,384, memory cap, available memory - 2,048 MiB reserve).
- The engine maximum is 8,192 MiB.
- On the 16 GB target PC (12,000 MiB available) the rule gives **6,000 MiB**.
- The engine refuses any allocation above `EIGHTMAX_MEMORY_MIB`. The engine accepts values from 32 to 8,192 MiB (default
  4,096), so no heads-up solve can use more than 8,192 MiB, whatever the PC has.

### 2.2 Memory model and compact layout (5.37 package S3)

`layout=compact` is opt-in. It stores per-node arrays only for hands that are not blocked by the board. Per iteration it is
bit-identical to 5.36: 40 cases, 120 comparisons, all identical (REL, S3). Peak memory was measured at 30 iterations and
2 threads (REL, S3, `rss-537.json`):

| tree | storage | full layout, measured MiB | compact, measured MiB | saving | seconds per iteration, full -> compact |
|---|---|---:|---:|---:|---|
| flop-f32 | float32 | 96.7 | 92.6 | 4.1 MiB (4.24 %) | 0.0650 -> 0.0841 |
| m-a | float32 | 424.6 | 396.3 | 28.3 MiB (6.67 %) | 0.3184 -> 0.3824 |
| m-b | float32 | 1293.9 | 1198.1 | 95.8 MiB (7.40 %) | 0.9424 -> 1.1198 |
| m-d | 16-bit | 1825.2 | 1764.8 | 60.4 MiB (3.31 %) | 4.1104 -> 4.1641 |
| m-c | 16-bit | 2228.3 | 2152.3 | 76.0 MiB (3.41 %) | 4.1955 -> 4.2850 |
| m-e | 16-bit | 2583.5 | 2494.8 | 88.7 MiB (3.43 %) | 5.0033 -> 5.1407 |

- The saving is smaller with 16-bit storage. With 16-bit storage only the sums are compacted.
- Compact float32 iterations were 19 % to 29 % slower in this run, and 16-bit iterations 1 % to 3 % slower. For this reason
  compact is opt-in and not chosen automatically.
- On very small trees, compact uses 0.1 to 0.5 MiB more memory.
- These timings were measured on a shared machine (REL, S3).

**Memory model** (`predictedPeakRssMiB`, the 5 % target per size band; REL, S3):

| size band | runs within 5 % | result |
|---|---|---|
| small, below 10 MiB | 3 of 6 | **FAIL** (river-f32 +13.6 % full, +11.7 % compact; turn-16 +7.5 % full) |
| medium, 10 to 100 MiB | 2 of 2 (largest error 0.21 %) | PASS |
| large, 100 MiB or more | 10 of 10 (largest error 0.18 %) | PASS |

The model was measured at 2 threads only. 4 threads and trees above 4,096 MiB were not measured: that CI job is NOT RUN (REL,
S3).

**8-bit strategy sums (`sums8=1`)** FAILED their validation. 3 of 11 trees broke the rule, with up to 2.54 times the 16-bit
exploitability. The option ships disabled (REL, S3).

### 2.3 The 16 heads-up cells that B0 refused

In B0, all 16 of these cells were refused at the 6.5 limit of 6,000 MiB, all at the first heads-up stage, the flop (STORE section 6;
RECON solver.md 2.6). Their 5.36 estimates are 6,819 to 22,669 MiB, all
16-bit trees (REL, S3). The 16 trees were exported by `tools/hu-cfg-export-0370m66.cjs` (16 of 16 PASS; STORE section 6). They
were then measured on a 16 GB runner with `EIGHTMAX_MEMORY_MIB=8192`, at 30 iterations per solve. These are memory
measurements, not converged solves (HU1, HU2):

| cell | 5.36 | 5.37 full layout | 5.37 compact layout |
|---|---|---|---|
| `B:c8:100bb:flop:3bet:facing-bet` | solved, peak 6845.0 MiB | solved, peak 6844.9 MiB, same solution | solved, peak 6598.8 MiB, same solution (saving 245.9 MiB, 3.59 %) |
| `B:t8:25bb:river:limped:facing-bet` | REFUSED (storage 8363 MiB, above 8192) | REFUSED (the same 8363 MiB) | **solved**: peak 8086.1 MiB (estimate 8078.1, +0.1 %); exploitability 9.86 % after 30 iterations; 15.99 s per iteration at 2 threads |
| the other 14 cells | - | **NOT RUN** | **NOT RUN**: compact estimate 8,722.7 to 21,863.9 MiB, above 8,192 |

- **2 measured, 14 NOT RUN.** The 14 are not passes.
- The 9.86 % after 30 iterations is far from the frozen 1 % heads-up exploitability threshold. No solve in this table is a
  quality result (HU2).
- HU1 estimates that a converged solve of the one cell that fits with either layout would take hours at 2 threads (about 16 s
  per iteration).

### 2.4 What benchmark B1 did with these cells

B1 ran with `--hu-mem 6000`, `--hu-threads 4`, `--timeout-s 7200` and the labelled upstream abstraction
`--abstract-upstream` (B1 `m66-bench-request.json`, set `cov134-b1`). Of the 16 cells that B0 refused (B1 README and
`BENCH-REPORT.md`, per-cell table):

| outcome in B1 | count | streets | detail |
|---|---:|---|---|
| `hu-memory-refused` | 7 | flop | the benchmark abstracts only an intermediate stage; a flop decision's own tree is not abstracted (`abstractLaterStreetsWhenOverMemory` is off; RL section 2) |
| `solver-timeout` at 7,200 s | 6 | 3 turn, 3 river | each stopped at 7,200.1 to 7,200.6 s |
| `approximate-abstracted` | 3 | 1 turn, 2 river | `B:c6:100bb:turn:single-raised:facing-bet` (7,080.5 s, peak 4,522.7 MiB), `B:c6:100bb:river:single-raised:first` (7,095.9 s, 4,522.7 MiB), `B:t8:25bb:river:limped:facing-bet` (1,989.9 s, 5,523.1 MiB) |

- The 3 abstracted results are counted separately and never as produced (BENCH section 4).
- The B1 README describes the 9 cells that now start as the effect of "the larger memory limit". However, the B1 request records
  `--hu-mem 6000` for the 134 cells, the same value as the 6.5 default. All 9 cells that start are turn or river decisions. In B0
  these 9 were refused at their flop stage, which for a turn or river decision is an intermediate stage (RECON solver.md, finding 3;
  STORE section 6), and `--abstract-upstream` abstracts exactly such a stage when it is over the memory limit (RL section 2). This
  report therefore does not attribute the change to a larger memory limit.

### 2.5 The 16 GB, CPU-only target

The target is the 16 GB PC with every heads-up solve on the CPU. GPU solving is not available for the compact layout or for
`sums8`: those run on the CPU (REL, S3).

- On the target PC the Workbench gives heads-up DCFR 6,000 MiB (section 2.1).
- The engine never uses more than 8,192 MiB (section 2.1).
- 14 of the 16 refused cells need 8.7 to 21.9 GB even in the compact layout (HU1). They cannot be solved exactly within this
  target.
- In the Workbench these cells are either refused, or, as a labelled opt-in, analysed on an abstracted tree (result class
  `approximate-abstracted`, reported separately; HU1, RL section 2).
- The 7 flop memory refusals and the 6 time-outs of B1 remain open items of P4 / P5 (B1).

## 3. Resource-aware heads-up DCFR time limit (replaces the 3,600 s limit)

In 6.5, every heads-up DCFR solve stopped after a fixed 3,600 s, and that time was charged to the analysis limit (RL section 1).
In 6.6 the limit is computed from the tree that is solved (RL section 1; code `analysis/hu-time-limit-0370m66.cjs`, model
`analysis/hu-time-model-0370m66.json`, fit `m66-i-1`):

    predicted = fixedSeconds + maxIter x s/it + ceil(maxIter / checkEvery) x checkCostIterations x s/it
    s/it      = floats x nsPerFloatIteration[storage] x 1e-9 / speedup(threads)
    limit     = min(ceiling, max(floor, safety x predicted))       safety 1.5, floor 3,600 s, ceiling 14,400 s

| setting | default |
|---|---|
| `mode` | `resource` (`fixed` with `fixedSeconds: 3600` gives the 6.5 limit) |
| `safety` | 1.5 |
| `floorSeconds` / `ceilingSeconds` | 3,600 / 14,400 |
| `analysisDeadline` | `cap`: the solve gets at most the remaining analysis time `limits.timeoutMs`; `exempt` is a labelled opt-in (`--hu-time-exempt`) |

Model terms (`m66-i-1`, RL section 1):

| term | value | source |
|---|---:|---|
| float32 ns per float and iteration (1 thread) | 14.946 | development machine, final 5.37 build |
| 16-bit ns per float and iteration (1 thread) | 18.052065 | 6.5 CI sweep, 5.36 (not re-measured on 5.37) |
| check cost | 1.109662 iterations | maximum over 47 runs |
| fixed time | 0.946 s | maximum over the runs |

Examples with maxIter 1,000 and checkEvery 10 (RL section 1):

| tree | threads | predicted | limit |
|---|---:|---:|---|
| flop uniform, 660,422,784 floats, 16-bit | 2 | 8,755.5 s | 13,133 s |
| flop weighted, 527,657,088 floats, 16-bit | 2 | 6,995.5 s | 10,493 s |
| flop uniform, 660,422,784 floats, 16-bit | 1 | 13,245.9 s | 14,400 s (ceiling: the solve may stop by time) |
| no-river tree, 112,764,288 floats | 2 | 1,238.5 s | 3,600 s (floor) |
| turn root, 3,271,200 floats | 2 | 36.8 s | 3,600 s (floor) |

Limits of the model, as stated in RL:

- It was measured on two machines only (a 4-CPU development VM with 5.37 and a 4-CPU CI runner with 5.36).
- The long flop solves above were **not run end to end**. Their limits are extrapolations from measured seconds per iteration.
- float32 was measured only up to 112,764,288 floats, and 16-bit only up to 660,422,784 floats.
- OPEN: a CI measurement of 2 to 8 GB trees in both storages.
- A stop by the limit is a labelled `solver-timeout`, never a silent partial result.

Effect on B1 (this report's reading of RL section 1 and the B1 request, not a statement of RL):

- Because the default is `cap`, the per-cell budget `--timeout-s 7200` of the benchmark bounded every B1 solve. That is why
  6 B1 cells stopped at about 7,200 s (section 2.4).

## 4. 8-handed defaults used by the measurements

The tournament default blinds are **SB 0.5 / BB 1 / ante 0.1 BB** (chips 50 / 100 / 10). This gives an 8-max starting pot of
**2.3 BB**. A test checks every decision of the unseen set against these values (BENCH section 3.1).

## 5. Deterministic checkpoints

| check | result | record |
|---|---|---|
| 5.37 MCCFR save and resume (EMMW4; save/resume threads 1/1, 1/2, 2/1, 2/2) | PASS 8 of 8, Linux and Windows | T3 (also T1, T2) |
| 5.37 heads-up DCFR save and resume (EM8SOL4; flop and turn trees, 1 and 2 threads) | PASS 8 of 8, Linux and Windows | T3 |
| heads-up solve killed (SIGKILL) after its first checkpoint, then resumed | PASS 1 of 1: identical to the uninterrupted solve | T3 |
| conditions | EM8SOL4 needs `checkEvery` > 0 and `det=1`. A wrong cfg, core, build, layout, or a damaged file is refused (exit 3) | REL, S3 |
| Workbench `run-checkpoint` endurance kind (pause, resume, result equal to the uninterrupted run) | PASS: round e1 63 of 63 jobs (Linux 1 h), 330 of 330 (Linux 4 h); round e5 on the published tree 63 of 63 (Linux 1 h), 48 of 48 (Windows 1 h), 225 of 225 (Windows 4 h) | E1 `VERDICT.md`; E2-E5 (`endurance-e5/VERDICT.md`) |
| Workbench store, process tree killed after a checkpoint, then resumed | state equal to the uninterrupted state, for 5.36 and 5.37 | STORE section 5 |

Limits:

- The Windows checkpoint results come from the MSYS2 runner build, not from the shipped `mwcli.exe` (REL).
- The Workbench store keeps MCCFR training states only. It does not store heads-up DCFR solutions, and it does not yet use the
  5.37 heads-up checkpoint format (STORE section 8). A heads-up solve that times out is therefore not resumed by the Workbench.
- The Workbench `run-checkpoint` kind checks one request on one engine build at one thread count (Workbench
  `docs/ENDURANCE-0.37.0-M6.6.md`).
- In round e1, Windows endurance (1 h and 4 h) was NOT RUN (a workflow defect) and the 8 h run was BLOCKED (E1). Later Windows
  rounds (E2-E5): e2 1 h and 4 h NOT RUN (runner lost); e3 1 h FAIL (harness defect, false orphans) and 4 h CANCELLED; e4 (run
  49940381417) 1 h FAIL and 4 h FAIL (rule "caches and the store within their limits": a strategy-store product defect, fixed in the
  published tree 1cd9a8e; the 4 h run also had one unexpected `run-linked` job, `run-store-failed`, cause likely, not proven). Round
  e5 (run 49964783859) on the published tree 1cd9a8e: Linux 1 h, Windows 1 h and Windows 4 h **PASS**, every rule judged and passed,
  including the memory, handle / fd and thread rules; the 8 h run is BLOCKED on CI and NOT RUN on the PC. The Windows `run-checkpoint`
  results above come from e5. They are 1 h and 4 h results on hosted runners, not the 8-hour PC run.

## 6. GPU (CUDA and OpenCL)

| check | CI (Linux and Windows hosted runners) | development machine | RTX 4060 Ti PC |
|---|---|---|---|
| CUDA equity against the CPU (5 cases) | **BLOCKED**: no CUDA device | BLOCKED: no GPU | **NOT RUN** |
| OpenCL exact heads-up best response against the CPU (`--selftest517 ... gpu`) | **BLOCKED**: no OpenCL device (round 1: FAIL, a job defect: fixtures missing, not a GPU result) | BLOCKED | **NOT RUN** |
| `EightMax.exe --gpu-test` | **BLOCKED** | BLOCKED | **NOT RUN** |

Sources: T1, T2, T3, REL (package T, `gpu-linux-local.json`), PC.

- A BLOCKED check tested nothing about a GPU and is not a pass (PC, "Verdicts").
- REL states it directly: **no GPU result exists for 5.37**.
- On the PC, the CUDA checks are expected to run. Whether the OpenCL checks run depends on the installed OpenCL driver, because
  they need double precision (PC). Neither has run.

## 7. Open items (all NOT RUN or OPEN, none counted as a pass)

| item | state | record |
|---|---|---|
| thread sweep 1 to 24 on the i7-13700F PC | NOT RUN | PC, REL |
| GPU checks (CUDA, OpenCL, `--gpu-test`) on the RTX 4060 Ti PC | NOT RUN | PC, REL |
| thread defaults | provisional until the PC results exist | PC, REL |
| CI thread sweep with the final 5.37 build (time-model terms: 16-bit cost, 4-thread speed-up) | OPEN | RL section 4 |
| CI measurement of 2 to 8 GB heads-up trees | OPEN | RL section 1 |
| peak memory at 4 threads and of trees above 4,096 MiB | NOT RUN | REL, S3 |
| 14 of the 16 refused heads-up cells | NOT RUN: above the 8,192 MiB engine maximum | HU1, HU2 |
| B1: 7 flop `hu-memory-refused`, 6 `solver-timeout` at 7,200 s | open (P4 / P5) | B1 |
| heads-up identity of the shipped Windows `mwcli.exe` with 5.36 | NOT RUN | REL |
| 8-hour endurance (includes the `run-checkpoint` kind) on the PC | NOT RUN; BLOCKED on CI (hosted jobs stop at 6 h). The 1 h and 4 h profiles passed in round e5 on the published tree (Linux 1 h, Windows 1 h, Windows 4 h); earlier rounds stay on record: e1 Windows NOT RUN, e2 NOT RUN, e3 FAIL / CANCELLED, e4 1 h FAIL and 4 h FAIL (store defect, fixed) | E1, E2-E5 |
