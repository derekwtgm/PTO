# EightMax Test Workbench 0.37.0 Milestone 6.5 - performance: threads, memory, GPU, hardware rule (package M)

OFFLINE analysis only. Gameplay never uses a solver; every report carries `gtoClaim: false` and `accuracyVerified: false`. No
percentage of GTO is stated anywhere: the figures below are timings, resource figures, state hashes and distances to a reference run.

Every measured figure in this document is copied from an evidence file in `evidence/0.37.0-m65/perf/` (statements read from the solver's
source documents are named as such). In the fix pass, `thread-sweep.json`, `thread-sweep-2.json` and `memory-bench.json` were
recomputed from their recorded runs by the current tools (`--report X --recompute`; no engine run; each carries a `recomputed`
stamp): the timings, hashes and conditions are the recorded ones, the summaries, checks and rule are the current tools' reading.

| file | what | written by |
|---|---|---|
| `dev-linux/thread-sweep.json`, `.md`, `.log` | thread sweep, 5.35 and 5.36, 1 to 8 threads, 100 runs | `tools/thread-sweep-0370m65.cjs` |
| `dev-linux/thread-sweep-2.json`, `.md`, `.log` | second, short sweep: 5.36, shared and deal8, 1 / 2 / 4 threads, 3 repeats | `tools/thread-sweep-0370m65.cjs` |
| `dev-linux/thread-sweep-3.json`, `.md`, `.log` | fix-pass sweep with cool-down: 5.36, shared and deal 8/16/32, 1/2/4 threads then 6/8 (OVERSUBSCRIBED, last), 2 repeats, fixed-choice pass, continuation auto and fixed | `tools/thread-sweep-0370m65.cjs` |
| `dev-linux/memory-bench-hu.json`, `.md`, `.log` | fix pass: heads-up DCFR estimate against the measured peak, with the `flop-third` spot | `tools/memory-bench-0370m65.cjs --no-mccfr` |
| `dev-linux/memory-bench.json`, `.md`, `.log` | RSS and table MiB against deals, the 2048 MiB limit, heads-up DCFR estimate against peak | `tools/memory-bench-0370m65.cjs` |
| `dev-linux/gpu-bench.json`, `.md`, `.log` | CPU, CUDA, OpenCL (pocl on the CPU), hybrid, agreement checks | `tools/gpu-bench-0370m65.cjs` |
| `dev-linux/rule-derivation.json` | the rule derived from `thread-sweep-3.json`, the rule in force, its text, the PC recommendation | `tools/thread-sweep-0370m65.cjs --rule-derivation` (pure) |
| `dev-linux/engines-SHA256SUMS.txt` | SHA-256 of the engine copies used | `sha256sum` |
| `dev-linux/capabilities-5.36.json` | `mwcli --capabilities` of the 5.36 build (5.35 has no such verb) | `mwcli` |
| `dev-linux/performance-tests-real-engines.txt` | `tests/performance-0370m65.test.cjs` with both real engines (fix pass): 15 of 15 pass | `node --test` |
| `pc-6.4/performance.json`, `.md` | the Milestone 6.4 run on the target PC (the baseline) | `tools/solver-perf-0370m64.cjs` on the PC |

## 1. Summary

- **Timings on the development machine: mostly NOT MEASURED CLEANLY; the fix-pass sweep gave the first clean points.** The first
  sweep (100 runs, no cool-down, 1-minute load average 3.26 to 9.58 before its sweep runs, 0 to 12 other node processes) is entirely
  `under load` or `OVERSUBSCRIBED`; part of that load was the sweep's own residue (section 2). The fix-pass sweep
  (`thread-sweep-3.json`, cool-down before every timed run) has 23 clean timings of 40: about ONE CPU was busy with other work before
  and during every run (0.95 to 1.33), which the rule allows (<= 1.5), so "clean" here means about 3 free CPUs of 4.
- **Measured (clean) on the development machine, 5.36, 200,000 deals:** deal8 1.523x at 2 threads (6.893 s -> 4.526 s; 99.2 % of the
  batches on 2 threads); deal16 1.54x; deal32 1.757x (one clean run). At 4 threads the engine's automatic thread choice ran 99.6 %
  or more of the batches on 2 threads (CPU about 180 %), so **no 4-thread figure exists**; the shared stream took 6.90 / 7.03 / 6.94 s
  at 1 / 2 / 4 threads (one traversal thread).
- **Determinism: PROVED** on 5.35 and 5.36 (first sweep: threads 1 to 8, shared and deal 8/16/32, 5.36 = 5.35, continuation 8 of 8)
  and again in the fix pass with the engine's validation mode `EIGHTMAX_THREAD_CHOICE=fixed` (every update at the thread count asked):
  one state per deal configuration at 1, 2, 4, 6 and 8 threads; and D/2 at 1 thread resumed to D at 4 threads equals the
  uninterrupted state with the automatic choice (4 of 4) and with the fixed choice (3 of 3 deal configurations).
- **The shared stream trains on ONE thread** whatever the threads argument says (5.35 and 5.36: at most 1 thread in any update at
  1..8 asked, CPU about 98 %), as measured on the PC in 6.4.
- **The hardware rule (v2)** recommends only thread counts with a MEASURED speed-up that are useful for the batch (1, 2, 3, 4, 8 for
  batch 8). Measured points: the PC (6.4, 1.641x at 2 threads, one run per count, no load evidence) and the development machine (fix
  pass, 1.523x at 2 threads, clean). For the i7-13700F PC (24 logical, 16 GB) the PROVISIONAL recommendation is **threadsShared 1,
  threadsDeal 2, batchDeals 8, memoryMiB = min(available x 0.5, 16384)**, to be confirmed by the PC sweep (choice T). The service's
  default maximum (2 threads, 2048 MiB) caps what the Workbench shows unless `serve` is started with higher `--max-threads` /
  `--max-mem-mib` (section 4).
- **Memory:** 5.36 completes 1,000,000 deals on the first-integration spot at 2048 MiB (peak RSS 1468.4 MiB) where 5.35 stops at
  731,132 deals; the 5.36 limit at 2048 MiB is 1,178,385 deals. 4096 MiB: NOT RUN here (this round's memory argument is at most 2048
  MiB). Heads-up DCFR: on the one spot well above the process floor (`flop-third`) the estimate 1683.8 MiB and the measured peak
  1681.8 MiB agree within 0.12 %; the other spots compare nothing (refused, or the peak is the process floor).
- **GPU:** CUDA NOT RUN (no NVIDIA driver here: PC test, choice G). OpenCL ran on the CPU (pocl), labelled **'OpenCL on CPU (pocl),
  not a GPU'**: 12 of 12 exact heads-up best responses with aggregate bits equal to the CPU and to the recorded Linux bits, on 5.35
  and 5.36. This proves the OpenCL code path and its agreement, never GPU speed. CPU-only training works and uses no GPU buffer.
- **GPU training** is not feasible as a measured gain today: the engine has no GPU training path, and the only stage it could move
  (hand scoring) took 0.18 to 0.53 % of training time in every memory-benchmark run (section 6.4).

## 2. Machines, engines, timing rule

Development machine: `Intel(R) Xeon(R) Processor`, 4 logical CPUs, 16087 MiB RAM, Linux 6.18.44, Node v22.23.5, no GPU; shared with
other test runs during every measurement.

Engines (copies in the package M scratch folder, SHA-256 checked by the tools before use; `dev-linux/engines-SHA256SUMS.txt`):

| engine | build | program | SHA-256 |
|---|---|---|---|
| EightMax 5.36 | `5a3e3ca9760c913f` (S2 build, em536 source `f319cc0`) | Linux `mwcli` | `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` |
| EightMax 5.36 | `5a3e3ca9760c913f` | Windows `mwcli.exe` (not run here) | `a177f38cf7bcf9fe48da986623fb31ccb00ba755e9d67f632d5a2cb4bd5693db` |
| EightMax 5.36 | `5a3e3ca9760c913f` | Linux `gpustress` | `5c9ea2a47dac15d7c5fcd951582e7c13a0443ca3c80cca4e03dbd6220bdf73f6` |
| EightMax 5.35 | `2e68f567199245a4` | Linux `mwcli` | `28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58` |

Timing rule (applied by `tools/perf-common-0370m65.cjs timingLabel`, recorded with every run): the 1-minute load average before and
after, the CPUs busy before the run (from `os.cpus()` over 1 s; the tool runs nothing then, so this is other work), the CPUs busy with
OTHER work during the run (Linux: busy CPU seconds of every CPU minus the run's own user+sys seconds, over its wall time) and the count
of other mwcli/node processes are recorded. A timing with a load average above 1.5 before the run, a load after the run that exceeds
the run's own threads by more than 1.5, more than 1.5 CPUs busy before it, or more than 1.5 CPUs busy with other work during it, is
labelled `under load`; threads above the logical CPU count are `OVERSUBSCRIBED`. Neither is ever used for a scaling claim or a
recommendation (`summarise` gives `speedupClean` only from clean timings; `deriveRule` uses only `usableForScaling` points whose
updates mostly ran at the requested thread count).

Fix pass (review finding M1-R6): the 1-minute load average includes the sweep's OWN earlier runs. The first development sweep had no
cool-down and ran the oversubscribed 6- and 8-thread counts between the others, so part of its "load" was its own residue: 6 of its 48
non-oversubscribed sweep runs had at most 1.5 CPUs busy before them (0.24 to 1.45) and were labelled `under load` only by the load
average (3.44 to 5.61). The tool now (1) waits before every timed run until the load average and the busy CPUs are both <= 1.5
(`--cooldown-s`, default 120 s; the wait is recorded per run), (2) runs the oversubscribed thread counts after every other count
(all repeats), and (3) also measures the other work during the run. The labels of the first sweep are unchanged (they were taken
without a cool-down and stay `under load`). On Windows the load average does not exist (Node's `os.loadavg()` is always
`[0, 0, 0]`); there the busy CPUs before the run are the only load evidence, and other work during the run is not measured.

Limits of this round: one engine process at a time, memory argument at most 2048 MiB, threads above 1 only in the labelled thread
checks (the sweeps, the fixed-choice pass and the equity check at 2 threads).

## 3. Thread sweep (`dev-linux/thread-sweep.json`)

Spot: first-integration, `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl` action 7 (BB 5d5h facing a CO open
to 2.5 BB, 25 BB, 8-max tournament, 4 live seats, node [2,0,0], compact). 200,000 deals per run, memory argument 2048 MiB, 2 repeats,
`EIGHTMAX_THREAD_CHOICE` auto. Configurations: `shared` (spec `07aa001bd9171ef3...`), `deal8` (`30948ac2eb74ca21...`), `deal16`
(`9d3e4e4ec704d771...`), `deal32` (`726b8877e2d1c0af...`). Load at start 4.17 (12 other node processes), at end 2.41.

Medians of the two repeats (all timings `under load`; 6 and 8 threads `OVERSUBSCRIBED` on 4 logical CPUs):

| engine | config | threads | wall s | speed-up (under load) | CPU % | max threads in an update | share of updates at T | peak RSS MiB |
|---|---|---|---|---|---|---|---|---|
| 5.36 | shared | 1 / 2 / 4 | 7.783 / 7.649 / 7.622 | 1 / 1.017 / 1.021 | 98.375 / 98.25 / 98.255 | 1 / 1 / 1 | n/a (one thread) | 375.75 |
| 5.36 | deal8 | 1 / 2 / 4 | 8.042 / 7.807 / 8.505 | 1 / 1.03 / 0.946 | 97.655 / 144.83 / 135.86 | 1 / 2 / 4 | 1 / 0.8376 / 0.0023 | 488.8 |
| 5.36 | deal16 | 1 / 2 / 4 | 8.216 / 6.239 / 5.065 | 1 / 1.317 / 1.622 | 98.4 / 135.79 / 167.055 | 1 / 2 / 4 | 1 / 0.503 / 0.0024 | 489.7 |
| 5.36 | deal32 | 1 / 2 / 4 | 8.038 / 8.274 / 7.206 | 1 / 0.971 / 1.115 | 98.47 / 140.4 / 155.96 | 1 / 2 / 4 | 1 / 0.8626 / 0.4029 | 496.4 |
| 5.35 | shared | 1 / 2 / 4 | 7.88 / 7.875 / 7.736 | 1 / 1.001 / 1.019 | 97.8 / 97.795 / 98.005 | 1 / 1 / 1 | n/a (one thread) | 470 |
| 5.35 | deal8 | 1 / 2 / 4 | 7.991 / 8.65 / 8.034 | 1 / 0.924 / 0.995 | 97.42 / 100.765 / 116.035 | 1 / 2 / 4 | 1 / 0.0953 / 0.0081 | 579.95 |

`max threads in an update` is mwcli's `threads` field: the MOST threads any single update used, not the threads the training used
(review finding M1-R5; the first version of this table called it "threads used"). The share of the updates at the requested count
comes from `threadChoice.updatesByThreads` (medians of the repeats). The full table (every configuration at 1, 2, 4, 6, 8 threads,
with load before/after and other processes per run) is `dev-linux/thread-sweep.md`. What the figures show and what they do not:

- NOT a scaling measurement: with a load average of 3.26 to 9.58 (other work, 0.01 to 4 busy CPUs before a run, plus this sweep's own
  residue: no cool-down), the engine's own thread choice (`threadChoice` auto) ran most
  updates of a deal batch on fewer threads than asked (e.g. 5.35 deal8 at 2 threads: 24,907 of 25,000 batches on 1 thread). The PC
  baseline (6.4; no load evidence: the Windows load average is always 0) shows the opposite: deal8 at 2 threads `{"1":132,"2":62368}`, 12.057948 s -> 7.346861 s (1.64x).
- The shared stream: at most 1 thread in any update and CPU about 98 % at every thread count, on both engines (as on the PC).
- 5.36 peak RSS is lower than 5.35 at equal deals (shared 375.75 against 470 MiB; deal8 488.8 against 579.95 MiB) with the same
  table MiB (334.492 / 447.353): 5.36 reserves its tables (section 5).

A second, short sweep (`dev-linux/thread-sweep-2.json`: 5.36, 200,000 deals, 3 repeats) ran when the load had fallen to 1.66 to 1.93
with about one CPU busy with other work - still above the 1.5 limit (that sweep had no cool-down either, so part of the load
was its own residue), so every timing is again `under load` and NOT used. Recorded
only as an observation: deal8 median 6.689 s at 1 thread, 4.089 s at 2 threads (1.636x, CPU about 178 %, 24,943 of 25,000 batches on
2 threads), 4.059 s at 4 threads, where the engine's thread choice ran 24,804 of 25,000 batches on 2 threads (CPU about 180 %); the
shared stream 6.686 / 6.977 / 6.816 s at 1 / 2 / 4 threads (one thread used).

### 3.1 Fix-pass sweep with cool-down (`dev-linux/thread-sweep-3.json`)

5.36 build `5a3e3ca9760c913f` (`c5d561b3...`), 200,000 deals, memory 2048 MiB, 2 repeats, automatic thread choice, cool-down up to 60
s before every timed run, threads 1, 2, 4 (all repeats) and then 6, 8 (OVERSUBSCRIBED). Conditions before the 40 sweep runs: load
1.44 to 2.09, 0.96 to 1.24 CPUs busy (other work: about one CPU throughout), 0.95 to 1.33 CPUs of other work during the runs, 0 or 1
other mwcli and 2 to 4 other node processes, cool-down waits 1 to 61 s. Labels: 23 clean, 1 under load (deal32 at 2 threads,
repeat 2: load 1.6 after a 61 s cool-down), 16 OVERSUBSCRIBED. Load at start 1.56, at end 2.58.

| config | threads | timing | wall s (median) | speed-up (clean) | CPU % | max threads in an update | share of updates at T | updatesByThreads (repeat 1) |
|---|---|---|---|---|---|---|---|---|
| shared | 1 / 2 / 4 | clean | 6.901 / 7.030 / 6.940 | 1 / 0.982 / 0.994 | 98.7 / 98.5 / 99.1 | 1 / 1 / 1 | n/a (one thread) | `{}` |
| deal8 | 1 / 2 / 4 | clean | 6.893 / 4.526 / 4.260 | 1 / **1.523** / (1.618: rejected, see below) | 98.5 / 180.2 / 180.9 | 1 / 2 / 4 | 1 / 0.9919 / 0.0018 | at 4: `{"1":56,"2":24900,"4":44}` |
| deal16 | 1 / 2 / 4 | clean | 7.228 / 4.693 / 4.440 | 1 / **1.54** / (1.628: rejected) | 99.1 / 181.0 / 179.9 | 1 / 2 / 4 | 1 / 0.9974 / 0.0026 | at 4: `{"1":32,"2":12436,"4":32}` |
| deal32 | 1 / 2 / 4 | clean (2: 1 of 2 clean) | 7.609 / 4.516 / 4.479 | 1 / **1.757** / (1.699: rejected) | 99.0 / 181.0 / 179.5 | 1 / 2 / 4 | 1 / 0.9962 / 0.0038 | at 4: `{"1":24,"2":6202,"4":24}` |

- A requested count of 4 ran on 2 threads (the engine's measured choice from its ladder 4, 2, 1, with one CPU busy elsewhere), so
  the 4-thread wall times measure the 2-thread setting; `deriveRule` rejects them as 4-thread points (share at T < 0.5). Observation
  only (OVERSUBSCRIBED, never used): asking for 6 threads let the ladder 6, 3, 2, 1 settle on 3 threads (e.g. deal8 repeat 2:
  24,772 of 25,000 batches on 3) at 3.46 to 4.31 s; 3 is a useful count for batch 8 that the default thread list does not contain.
- With `EIGHTMAX_THREAD_CHOICE=fixed` (every update at T; 16,000 deals) 4 threads were far slower than 2 here (deal8 2.37 s against
  0.33 s; labelled `under load` because the short runs got no cool-down): forcing all 4 CPUs while one is busy elsewhere costs more
  than it gains. Determinism only, no timing claim.
- Quality at equal deals is unchanged (the states are the same as in the first sweep: shared 0.3334, deal8 0.4345, deal16 0.3632,
  deal32 0.3808 against the 1,000,000-deal reference `3c48b50221bbece6...`, which completed at 2048 MiB: peak RSS 1465.8 MiB).
  Equal time (the deal streams at 4 requested threads for the shared stream's 6.90 s): deal8 324,000 deals 0.3534, deal16 310,832
  deals 0.3135, deal32 308,160 deals 0.3227, against shared 0.3334 at 200,000 deals - but those three runs are labelled `under
  load`, so this is no ranking of the streams.

Determinism and continuation (load does not change a state):

| engine | config | one state across threads 1..8 and 2 repeats | state SHA-256 | 5.35 = 5.36 | D/2 at 1 thread + resume to D at 4 threads = uninterrupted |
|---|---|---|---|---|---|
| both | shared | yes | `cd7b26b8d9653e88be48772ce85fef08b153cb79a22e69f066ce1acb5d4403c1` | yes | yes (5.35 and 5.36) |
| both | deal8 | yes | `c35e5eab1a08815c33d02acd42cad44ce7d5fd0e0b601435994e12b34704c9c0` | yes | yes |
| both | deal16 | yes | `10960464c9f46819fdb2764154cc23ff3c34eb98f7873d7495b9154ceec2a864` | yes | yes |
| both | deal32 | yes | `7162999fb4d97b82b1fef062f9476240d40918c7f2849fff6cf0ee573a300014` | yes | yes |

Fix pass (review finding M1-R7: under the automatic choice 6 and 8 threads were used in only a handful of updates): with
`EIGHTMAX_THREAD_CHOICE=fixed` (`thread-sweep-3.json`, 16,000 deals) every deal configuration gave ONE state at 1, 2, 4, 6 and 8
threads (deal8 `50755b35eb8e3991...`, deal16 `05d29c0e40881035...`, deal32 `db21a75e543a5eed...`; mwcli threads = T in every run),
and the continuation D/2 at 1 thread resumed to D at 4 threads gave the uninterrupted state both with the automatic choice (shared,
deal8, deal16, deal32) and with the fixed choice (deal8, deal16, deal32).

Cross-platform: the memory benchmark's 5.35 and 5.36 states at 100,000 and 500,000 shared-stream deals on Linux
(`ad0eb4e60ad35dae...`, `f69a794bab547369...`, `dev-linux/memory-bench.json`) are the states the PC computed with the Windows 5.35
program in 6.4 (`pc-6.4/performance.json`, section 2).

Quality at equal deals (reference: 5.36 shared stream, 1,000,000 deals, another sample: seed 7, state `3c48b50221bbece6...`; distance =
reach-weighted mean total variation distance of the BB's average strategy at node [2,0,0]; the uniform strategy is at 0.5929):
shared 0.3334, deal8 0.4345, deal16 0.3632, deal32 0.3808 at 200,000 deals. The equal-time comparison and convergence per second in
the report are computed from under-load timings and are NOT used. On the reference game `halfstreet-s050-r13` (exact best response,
5.36) the deal-stream states are identical at 1 and 4 threads; exploitability at 50,000 / 200,000 / 800,000 deals: shared 0.0144 /
0.0019 / 0.004 bb, deal8 0.0172 / 0.007 / 0.0024 bb, deal16 0.012 / 0.0087 / 0.0084 bb, deal32 0.0169 / 0.0065 / 0.0037 bb (one
sample each; not monotone, so no ranking of the streams is claimed).

## 4. The measured hardware rule (`analysis/hardware-rule-0370m65.cjs`)

Review finding M1-R1: version 1 of the rule extrapolated an Amdahl fit from ONE 2-thread point to a "knee" of 5 threads and called it
measured. 5 threads cannot beat 4 for a batch of 8 (the engine shares the deals in contiguous parts, `DealQueue`: 2,2,2,1,1 against
2,2,2,2), and the engine's automatic ladder from 5 is 5, 3, 2, 1 (never 4). Version 2 recommends only MEASURED thread counts that are
useful for the batch; the Amdahl fit is kept as a labelled prediction (`deriveRule ... predictionOnly`) and is never used.

The rule in force (`RULE`, version 2). The exact text for the solver's `--hardware` basis (`ruleText(RULE)`, also in
`dev-linux/rule-derivation.json`):

> Measured rule v2 (EightMax Test Workbench 0.37.0 M6.5 package M), advice only, never applied by the engine: threadsShared 1 (actionStreams shared trains on one traversal thread whatever the thread argument says: measured); threadsDeal = the thread count T <= min(logicalProcessors, batchDeals) with the highest MEASURED actionStreams deal speed-up S(T) at batchDeals 8, among the counts that shorten the longest per-thread share of a batch (1, 2, 3, 4, 8 for batchDeals 8) and keep S(T) / T >= 0.5; a larger T only when at least 3 % faster; a count never measured is never recommended; several measurements of one count: the lowest counts. Measured: 2 threads 1.641x (i7-13700F PC (24 logical), Windows, EightMax 5.35, 500,000 deals, 1 run(s) per count, load evidence: none (Windows: no load average; no busy-CPU sample in the 6.4 tool)); 2 threads 1.523x (Xeon development machine (4 logical), Linux, EightMax 5.36, 200,000 deals, 2 run(s) per count, load evidence: clean by the timing rule (load <= 1.5 after a cool-down, <= 1.5 CPUs busy with other work before and during; about 1 CPU of other work)) -> threadsDeal = min(2, logicalProcessors); batchDeals 8; memoryMiB min(availableMemoryMiB * 0.5, 16384). Provisional until the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: tools/thread-sweep-0370m65.cjs --threads 1,2,4,6,8,12,16,24). Every recommended setting trains the same state at any thread count and resumes a checkpoint to the uninterrupted state (thread sweep, state SHA-256).

How it is applied (`recommend`):

- Candidates: T <= min(logicalProcessors, batchDeals, maxThreads) with ceil(B / T) < ceil(B / (T - 1)): 1, 2, 3, 4, 8 for B = 8.
- A candidate needs a measured speed-up S(T) with S(T) / T >= 0.5; with several machines the lowest S(T) counts; a larger T replaces
  a smaller one only when at least 3 % faster. A count never measured is never recommended; nothing measured gives 1 thread.
- Measured points: 2 threads on the PC (6.4: 12.057948 / 7.346861 = 1.641x, one run per count; the 6.4 tool recorded the Windows
  load average, which Node always reports as 0, and no busy-CPU sample, so this timing has NO load evidence: review finding M1-R2)
  and 2 threads on the development machine (fix pass, 6.892537 / 4.526279 = 1.523x, median of 2 clean runs). No other count has a
  usable measurement (4 threads ran on 2 here). So threadsDeal = min(2, logicalProcessors).
- batchDeals 8: larger batches are another strategy sample and were not measured to converge better per deal (section 3).
- Memory: min(engine memoryMiB if the engine gives one, else available x 0.5; 16384; the configured cap) (review finding M1-R11:
  16384 now applies to the engine's figure too).
- `provisional` stays true until a sweep measures every useful swept count within its CPUs cleanly (`deriveRule`).

In the Workbench: `analysis/service-0370m65.cjs hardwareRecommendation()` (pure; used by `GET api/analysis/hardware`) returns
`engineRecommendation` (the engine's own `--hardware` suggestion with its basis, unchanged) and `recommendation` = `recommend(...)` of
this rule on the engine's `--hardware` figures (or the service computer's figures when the engine has none), with `uncapped` (the
rule's advice before limits), `limits` = min(service maximum, `hardwareLimits`) and `cappedBy` naming each limit and its source.
Review finding M1-R4: `analysis/service.cjs` now passes `cfg.hardwareLimits` to the 6.5 jobs, and `tools/solver-analysis-0370m64.cjs
serve` takes `--hw-max-threads N` and `--hw-mem-cap-mib N` (they can only lower the service maximum `--max-threads` / `--max-mem-mib`).
With the service defaults (maximum 2 threads, 2048 MiB) the Workbench shows threadsDeal 2 and 2048 MiB on the PC (cappedBy: memCapMiB
2048, service maximum); started with `--max-mem-mib 8192` it shows the rule's memory figure. Tested without a listener
(`tests/performance-0370m65.test.cjs`). Advice only: nothing is applied to a run.

**Provisional recommendation for the i7-13700F PC** (8P + 8E cores, 24 logical, 16 GB; `dev-linux/rule-derivation.json`): threadsShared
1, threadsDeal 2, batchDeals 8, memoryMiB = min(available x 0.5, 16384) - 6000 MiB with 12000 MiB available (12000 is an example;
the Workbench reads the real figure). Derived from the 4-core measurements (2 threads 1.523x; 4 requested threads ran on 2) and the
PC's 1 -> 2 thread figures (1.641x); expected speed-up of the deal stream at 2 threads about 1.5x (the lower of the two). Every
recommended setting is deterministic (one state SHA-256 at every thread count, fixed and automatic choice; continuation equal to the
uninterrupted state). Not known until the PC sweep: whether 3, 4 or 8 threads gain on the PC (24 logical, no other work), whether
the E-cores change that, and whether batch 16 or 32 scales better.

## 5. Memory (`dev-linux/memory-bench.json`; 1 thread per run, memory argument 2048 MiB)

First-integration spot (preflop root, 4 live seats; spec of the 6.4 translator):

| deals asked | 5.35 result | 5.35 peak RSS / table MiB | 5.36 result | 5.36 peak RSS / table MiB | 5.36 committed bytes |
|---|---|---|---|---|---|
| 100,000 | completed | 259.9 / 171.165 | completed | 214.7 / 171.165 | 174,460,928 |
| 250,000 | completed | 470.1 / 389.548 | completed | 438.7 / 389.548 | 412,880,896 |
| 500,000 | completed | 859 / 740.108 | completed | 789.5 / 740.108 | 759,566,336 |
| 1,000,000 | stopped at the limit after 731,132 deals | 1312.2 / 1157.469 | completed | 1468.4 / 1421.927 | 1,518,866,432 |
| 2,000,000 | NOT RUN (the 1,000,000 run already stopped) | - | stopped at the limit after 1,178,385 deals | 1635.8 / 1590.092 | 1,651,052,544 |
| limit (10,000,000 asked) | 731,132 deals | 1312.4 / 1157.469 | 1,178,385 deals | 1636.2 / 1590.092 | 1,651,052,544 |

Multiway postflop spot `mw3flop` (scenario `multiway-flop-raise` action 10, 3 live seats, flop root, `src/solver-translate-536.js`,
uniform ranges for every seat: a memory spot, not an analysis):

| deals | 5.35 peak RSS / table MiB | 5.36 peak RSS / table MiB |
|---|---|---|
| 100,000 | 226.7 / 152.135 | 193.7 / 152.135 |
| 250,000 | 409.1 / 279.221 | 320.8 / 279.221 |
| 500,000 | 439.4 / 364.124 | 405.7 / 364.124 |
| 1,000,000 | 741.9 / 570.935 | 612.6 / 570.935 |
| 2,000,000 | 791.1 / 716.092 | 757.5 / 716.092 |

Every run that both engines completed gave the same state (the check "5.36 state = 5.35 state wherever both completed" passed). The
mw3flop limit at 2048 MiB was NOT RUN (`--limit-spots fi`): at 2,000,000 deals its table is 716 MiB, and a 10,000,000-deal limit run
would take about 15 minutes per engine here (2,000,000 deals took 157.6 s on 5.35 and 163.0 s on 5.36, under load). 4096 MiB: NOT RUN (this round's memory argument is at most 2048 MiB; the CI job runs
`--limit-mem 2048,4096`).

Heads-up DCFR (5.36 `--hu-estimate` then `--hu-solve` with 2 iterations, 1 thread, memMiB 2048; configurations
`tests/fixtures/m65/perf/hu/`; fix pass run `dev-linux/memory-bench-hu.json`, load average 1.46 at its start):

| spot | combos per seat | nodes | estimate memMB | process floor MiB (`--hu-estimate` peak) | result | measured peak RSS MiB | comparison |
|---|---|---|---|---|---|---|---|
| flop (uniform ranges) | 1176 | 606,714 | 2568 | 49.3 | refused before allocating: estimate above memMiB 2048 | NOT RUN at 2048 MiB | NOT RUN |
| flop-third (every third combo of the uniform ranges) | 384 | 606,714 | 1683.8 | 39.3 | solved 2 iterations (5.426 s) | 1681.8 | **compared: peak / estimate 0.9988 (peak 2 MiB below the estimate)** |
| turn (2c) | 1128 / 1112 | 1,893 | 16 | 39.2 | solved 2 iterations | 21.6 | NOT a comparison: the peak is the process floor |
| river (7s) | 1033 / 981 | 21 | 0.4 | 11 | solved 2 iterations | 11.4 | NOT a comparison: the peak is the process floor |

Review finding M1-R8: the first memory benchmark reported "--hu-estimate vs measured RSS: PASS" although no spot compared an estimate
with a solve's peak (flop refused; turn and river peaks at the process floor). The tool now compares an estimate only when it is at
least 4 x the process floor and reports NOT RUN otherwise; `dev-linux/memory-bench.json` was recomputed with this rule from its
recorded rows (no engine run; marked `recomputed`) and now reads NOT RUN for that check. The one measured comparison is the
`flop-third` spot: the estimate is within 0.12 % of the measured peak. The uniform flop's peak (estimate 2568 MiB) needs memMiB above
2568: NOT RUN here (the CI job runs `--hu-mem 4096`).

## 6. GPU (`dev-linux/gpu-bench.json`)

### 6.1 Devices here

- CUDA: `available false`, reason "NVIDIA driver library not found" (5.35 and 5.36). Every CUDA path: **NOT RUN (PC test, choice G)**.
- OpenCL: one device, `Portable Computing Language` (pocl 5.0, installed for this check), `cpu-skylake-avx512-Intel(R) Xeon(R)
  Processor`, `isGpu false`, double precision. Without `EM_BRHU_ALLOW_CPU_DEVICE=1` the engine refuses it ("no OpenCL GPU with double
  precision"); with it: usable, kernel compiled, arithmetic probe 20,480 values identical to the CPU. pocl was limited to one compute
  unit and one thread (`POCL_CPU_MAX_CU_COUNT=1`, `POCL_MAX_PTHREAD_COUNT=1`, `POCL_MAX_CPU_CU_COUNT=1`).

### 6.2 Agreement checks (5.36 and 5.35, each)

| check | result |
|---|---|
| CPU-only training (first-integration, 20,000 deals, 1 thread, spec device cpu): requestedDevice cpu, gpuBufferPeakBytes 0 | PASS |
| `--equity`, 24 deterministic cases (2 to 6 players, preflop / flop / turn / river): share units per hand bitwise equal, CPU 1 thread = CPU 2 threads, and = an independent JavaScript enumeration in the 18 cases with a board | PASS (24 of 24) |
| `--equity` CUDA (device gpu) and hybrid (device both) | NOT RUN (no CUDA device) |
| `--gain exact-hu` on the CPU, 12 studies of the solver's selftest517: states = recorded SHA-256, bits = recorded Linux bits | PASS (12 of 12) |
| `--gain exact-hu` brDevice gpu and both on **OpenCL on CPU (pocl), not a GPU**: device items > 0 in every case (2 to 61,152 items); the tool compares the AGGREGATE bits (per seat: policy value, best-response value and gain bits; NashConv bits) with the CPU run; the per-item agreement comes from the engine's own `both` report (every device item repeated on the CPU, 0 items with other bits). Per-hand best-response values are not compared by the tool (review finding M1-R9) | PASS (12 of 12) |
| `gpustress` (5.36 build, 2 rounds, 1 thread): exit 0, observed device cpu (no CUDA): functional only | PASS (functional) |

The exact-hu times on pocl (e.g. `wr-flop-compact` 5,555.81 ms against 4,493.59 ms on the CPU) are times of a CPU OpenCL
implementation on one thread and say nothing about a GPU.

### 6.3 Not run by design

The GPU paths of the EightMax desktop host (HTTP server: `/api/equity`, the legacy heads-up OpenCL river kernel) - no tool of this
package starts a program that listens on a port. `eqtime` uses no GPU.

### 6.4 GPU training feasibility (RTX 4060 Ti, 8 GB) - assessment, no measured GPU figure

What is known (sources: the 5.36 source and documents, and the measurements above):

1. The engine has **no GPU training path**: `features.gpu` of the 5.36 build is `{"cuda": "equity-and-best-response", "opencl":
   "equity-and-best-response", "training": false}` (`dev-linux/capabilities-5.36.json`). MCCFR training (external-sampling traversal
   of the betting tree) runs on the CPU in every mode; a GPU device setting can move only hand scoring (solver document
   `RELEASE-3.3.md`, "External sampling and the GPU").
2. The only GPU-movable stage of training, hand scoring, is measured by the engine itself (`gpuStageBound.scoringShare`, one update
   in 16 timed): **0.0037 to 0.0053 of training time on the first-integration spot and 0.0018 to 0.0033 on the multiway flop spot** in
   every memory-benchmark run here (`dev-linux/memory-bench.json`, column `scoringShare`). By Amdahl's law moving it to a GPU saves at
   most that share (below 0.6 %) before any PCIe transfer: **no gain**. (The solver document `RELEASE-3.3.md` gives the same bound, 0.3 to 0.6 %, on
   its own 6-seat flop and 8-seat preflop fixtures.)
3. A GPU could matter only for a different algorithm: a vectorised all-hands solver of whole ranges, as the heads-up DCFR verbs and
   the exact heads-up best response (OpenCL, delivered in 5.17) are. Its memory: the heads-up flop solve with uniform ranges is
   estimated at 2568 MiB (section 5) - inside 8 GB, but multiway trees (3+ seats) are not supported by the DCFR verbs at all.
4. Determinism risk: GPU floating-point reductions are not bit-stable across drivers unless written for it; the exact-hu path is
   (every result compared by bits, CPU repeat with `both`), and that comparison is the model any GPU training would need.

Conclusion: GPU training on the RTX 4060 Ti cannot be claimed or recommended. The first measurements to make on the PC (choice G) are
the CUDA equity agreement and timings and the exact-hu OpenCL agreement on the real GPU. A GPU training proposal would need a new
vectorised heads-up postflop trainer, measured against the CPU DCFR verb at equal exploitability.

## 7. PC launcher choices (`tools/m65-0370-tests.cjs`, `RUN-0370-MILESTONE6.5-TESTS.cmd`)

| choice | runner mode | tool | arguments (confirmed) | limit |
|---|---|---|---|---|
| T | `threads` | `tools/thread-sweep-0370m65.cjs` | `--threads 1,2,4,6,8,12,16,24 --out <results>\threads` (defaults: 500,000 deals, batches 8,16,32, 2 repeats, 2048 MiB, reference 1,000,000 deals at 2048 MiB, cool-down up to 120 s per timed run, fixed-choice pass 16,000 deals, both engines when found) | 360 min |
| G | `gpu` | `tools/gpu-bench-0370m65.cjs` | `--out <results>\gpu` (defaults: 24 equity cases, CPU N = min(8, logical) threads, CUDA, hybrid, OpenCL GPU, gpustress) | 120 min |

Both entries are no longer `todoMerge` (package M delivered the tools); `tests/runner-0370m65.test.cjs` checks this and
`tests/performance-0370m65.test.cjs` checks that the thread sweep accepts the runner's arguments. On the PC the tools find the engines
through the engine manager (the trusted `solvers/` folders) or `EIGHTMAX_M65_MWCLI` / `EIGHTMAX_M64_MWCLI`; an engine not found is
NOT RUN, never a pass. To re-derive the rule from the PC sweep: `node tools/thread-sweep-0370m65.cjs --report <results>\threads\thread-sweep.json
--rule-derivation rule.json` (pure, no engine run).

Fix pass (review finding M1-R3): the old default reference was 4 x deals = 2,000,000 deals at 2048 MiB, above the measured 5.36 limit
of 1,178,385 deals at 2048 MiB (memory benchmark), so on the PC the reference would have stopped at the limit and the quality
comparison would have been NOT RUN. The default is now 1,000,000 deals (what the development run used), and the sweep refuses to start
when a reference is above a measured limit at its memory argument (`referenceFits`; tested). An equal-time run whose linear table
prediction is above the measured table share of its budget is reported NOT RUN with the memory it needs, instead of stopping at the
limit. TODO-MERGE M: on the PC (16 GB) the equal-time runs of fast deal streams can need more than 2048 MiB; adding
`--ref-mem-mib 4096` to choice T (and to the expectation of `tests/runner-0370m65.test.cjs`) would let them run.

## 8. CI job and what remains NOT RUN

`ci-perf-job.yml` (package M scratch folder, for the main thread to place under `.github/workflows/`): an `ubuntu-latest` and a
`windows-latest` job, each running the thread sweep with the full thread list `1,2,4,6,8,12,16,24` (with `--ref-deals 1000000
--ref-mem-mib 4096 --cooldown-s 120 --fixed-deals 16000`; and on Linux the memory benchmark at 2048 and 4096 MiB with the heads-up
spots at `--hu-mem 4096`), with the engines fetched from the solver CI (TODO-MERGE: artifact names and repository) and SHA-256
checked. The pinned 5.36 SHA-256 are those of build `5a3e3ca9760c913f` that package M measured; the solver tree has since been
rebuilt (build `4ad76a7d1c929d0c`, Linux `mwcli` `922ed2fb...` when checked): TODO-MERGE, pin the final 5.36 build (review finding
M1-R10). NOT RUN by this package: that job itself.

NOT RUN here, with the reason:

- scaling figures beyond 2 threads: the 4-thread requests ran on 2 threads (engine choice, one CPU busy elsewhere); the clean points
  are measured with about one CPU of other work (section 3.1); the first sweep stays NOT MEASURED CLEANLY;
- thread counts 12, 16, 24 (4 logical CPUs; the PC and CI run them); 3 threads (not in the thread list);
- the 4096 MiB limit and the uniform flop DCFR measured peak (memory argument at most 2048 MiB this round);
- the mw3flop limit at 2048 MiB (time; see section 5);
- 5.35 in the fix-pass sweep (5.35 = 5.36 states are shown by the first sweep and the memory benchmark);
- every CUDA path and every OpenCL GPU path (no GPU);
- the Windows 5.36 program (`mwcli.exe`, SHA-256 above: copied, not run on this Linux machine).
