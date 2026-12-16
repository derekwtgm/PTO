# EightMax 5.37: tests for a physical PC (threads and GPU)

Package T of m66-design section 8.1. These are the measurements a hosted CI runner cannot make: thread counts 6 to 24
on real cores, and the GPU paths (CUDA and OpenCL; hosted runners have no GPU). Nothing here has run on a PC yet:
every PC result below is **NOT RUN** until the results zip comes back.

## What to run

1. Extract `EightMax-Windows-5.37.zip` into a new folder (a short path such as `C:\EightMax-5.37`).
2. Close other programs (other work changes the timings; the script records other EightMax programs it finds running).
3. Double-click **`Run 5.37 thread and GPU checks on this PC.bat`**. It needs Windows PowerShell 5.1 (part of Windows
   10 and 11) and the programs of the folder (`mwcli.exe`, `EightMax.exe`); it installs and downloads nothing.
4. Send back the one file it names at the end: `EightMax-5.37-PC-results-<date-time>.zip` (the folder of the same name
   holds `threads-pc.json`, `gpu-pc.json`, `summary.txt`, `machine.json`, `log.txt`).

Options (from a console in that folder): `"Run 5.37 thread and GPU checks on this PC.bat" -Threads 1,2,4,8`,
`-Repeats 1`, `-SkipThreads`, `-SkipGpu`.

Runtime: an **estimate** of 30 to 60 minutes (the work of each workload is fixed; the time depends on the PC). Memory:
about 2.2 GB at most (the largest workload, 960,000 deals of the 8-max preflop training, took 2,179.4 MiB on the
development machine: `validation/5.37/T/pc-scale-probe.txt`); about 0.7 GB of temporary files in `%TEMP%`, deleted
at the end. The results folder replaces local paths (the work folder, the release folder, `%TEMP%`, the user profile,
which hold the Windows user name) by `<work>`, `<em537>`, `<tmp>` and `<home>` in every file it writes.

## What it measures (`validation/5.37/T/pc-537.ps1`, inputs `validation/5.37/T/inputs/plan-537.json`, scale `pc`)

| part | workload | measured per thread count (1, 2, 4, 6, 8, 12, 16, 24; 2 repeats) |
|---|---|---|
| threads | `mccfr-deal`: 8-max preflop MCCFR (24.9 bb), deal streams, 16 deals a batch, 60,000 batches; thread choice `auto` (the engine's measured choice, the product behaviour) and `fixed` (`EIGHTMAX_THREAD_CHOICE=fixed`: every batch on all threads) | wall time, deals/s, peak working set, state SHA-256 |
| threads | `mccfr-shared`: the same root with the shared stream and 1 deal an update (what the Workbench sends), 200,000 deals | the same; the engine trains this on ONE traversal thread whatever is asked, so no speed-up is expected |
| threads | `hu-dcfr`: heads-up DCFR on the flop tree `m-a` (Ks8d5h, about 417 MiB), 200 iterations, `checkEvery=10`, `det=1`, core auto | wall time, iterations/s, peak working set, solution SHA-256 |
| threads | `ev-sampled`: `--ev` method sampled, 4,000,000 samples, on a 4-seat preflop state trained once | wall time, samples/s, peak working set, SHA-256 of the EV bits |
| GPU (probes, not checks) | `mwcli --cuda-info`, `--opencl-info` | is a CUDA device / an OpenCL GPU with double precision usable ("device present" or why not) |
| GPU | `mwcli --equity` device `both`, five cases (heads-up to 8-way preflop, 4-way flop) | CUDA against the CPU: exact integer share units equal (`gpuMatchesCpu`), CPU and GPU seconds |
| GPU | `mwcli --selftest517 ... gpu` | OpenCL against the CPU: the exact heads-up best response bit for bit (checks G1 to G6) |
| GPU | `EightMax.exe --gpu-test` | the desktop program's GPU river engine against its CPU engine |

Verdicts:
* **threads**, per workload: **PASS** only if every thread count completed and gave the same result hash (the engine
  claims thread-count independence for all four: `plan-537.json` "determinism"). A different hash at any thread
  count is a **FAIL**, never hidden. The speed-up against 1 thread and the rates are measurements, not gates.
  Each run is labelled from the threads the engine reports it ran (`effectiveThreads`, the "e" figure of
  summary.txt), not from the request: **oversubscribed** only if the engine ran more threads than the PC's logical
  processors (MCCFR training takes the count as given). Heads-up DCFR and the EV **clamp** their threads to the
  logical processors, so a request above them is a run at the clamped count ("clamped to N"), never oversubscribed.
  The shared-stream MCCFR (`mccfr-shared`) runs one traversal thread whatever is asked: it is a single-thread control
  (it shows that the thread argument does not change the result; it tests no threading). The heads-up result depends on
  the core: the automatic core on a processor with AVX2+FMA is `avx2`, whose bits differ from Linux `gen` by design
  (WINDOWS-REGRESSION-FIXES-5.37.md, c1d520); the check is across thread counts on this PC, not against Linux.
* **GPU**: **PASS** only where a GPU ran and agreed with the CPU; **BLOCKED** where no usable GPU of that kind exists
  (nothing about a GPU was tested; never a pass); **FAIL** where a GPU ran and disagreed, a program failed, or the
  OpenCL device was usable but checks were skipped or untested. `--cuda-info` and `--opencl-info` are device probes
  ("device present" or the reason none is usable), listed apart and never counted as checks. On the
  RTX 4060 Ti 8 GB PC the CUDA checks are expected to run; whether the OpenCL checks run depends on the installed
  OpenCL driver (they need double precision).
* Peak memory: `peakRssMiB` is `PeakWorkingSet64` polled every 50 ms (a lower bound); where the program prints its own
  `processPeakRssMiB` (training, `--hu-solve`) that figure is recorded too.

## Thread defaults: provisional

The thread defaults of 5.36 stay unchanged in 5.37 and remain **provisional until these PC results exist**: `mwcli
--hardware` recommends `threadsShared` 1 and `threadsDeal` = min(2, logical processors) for batchDeals 8 (measured rule
v2, from a 2-thread measurement on the 24-logical PC and on the development machine); the Workbench heads-up solver
uses threads auto (4). No default is changed from the CI figures (a 4-CPU runner cannot say what 12 or 24 threads do).

## Already measured elsewhere (not PC results)

* Development machine (Linux, 4 logical processors, shared with other work), build `7f6da16c6019e6a4`, 1 and 2
  threads, scale `local`: every workload identical across thread counts (`validation/5.37/T/threads-linux-local.json`,
  verdict PASS; `mccfr-shared` a single-thread control). The first version of this PowerShell script ran under
  PowerShell 7.4 on Linux (functional check, not kept); the current version (engine-thread labels, GPU probes, local
  paths hidden) ran first in the CI (below). Checkpoints: `validation/5.37/T/checkpoint-linux-local.json` PASS. GPU: BLOCKED (no
  GPU).
* CI (4-CPU hosted runners, Linux and Windows; 1, 2, 4 and 8 threads, where 8 is oversubscribed for MCCFR training
  only and clamped to 4 for heads-up and EV; checkpoints; GPU; the PC script under Windows PowerShell 5.1 at 1 and 2
  threads): the T job `eightmax-537-T.yml`. Round 2 (run 49826063202, build `7f6da16c6019e6a4`, T-CI-5.37-ROUND-2.md):
  threads PASS on Linux and Windows (the same result at every thread count), checkpoints PASS, compatibility suite
  70/70 on both, GPU **BLOCKED** (no GPU on hosted runners), and this PC script (the same bytes as in this folder)
  under Windows PowerShell 5.1: threads PASS at 1 and 2 threads, GPU BLOCKED. Round 1: T-CI-5.37-ROUND-1.md. Round 3
  (run 49849110349, pinned gcc-13 for the Linux build, T-CI-5.37-ROUND-3.md): PASS 21, BLOCKED 9 (GPU), FAIL 0; threads
  PASS on both (speed-up at 4 threads: Linux x2.12 / x2.56 / x3.36, Windows x1.95 / x2.44 / x2.69 for MCCFR deal /
  heads-up DCFR / sampled EV; Windows: the MSYS2 UCRT64 build made on the runner, not the shipped mwcli.exe),
  checkpoints PASS, the PC script under Windows PowerShell 5.1 (run on that MSYS2 runner build, `build\fresh\mwcli.exe`)
  threads PASS at 1 and 2 threads, GPU **BLOCKED**. These are hosted 4-CPU runners, not this PC: they do not
  replace the PC run.
