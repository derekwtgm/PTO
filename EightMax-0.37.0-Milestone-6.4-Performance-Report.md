# EightMax Test Workbench 0.37.0, Milestone 6.4: performance comparison report (P6)

What was measured, where, and what was **not** measured. Timings are not accuracy claims. Detailed tables are in
`reports/0.37.0-m64/performance.md` and `faults.md` inside the package (Linux dev). The Windows CI figures below come from development
round 7 (run 48934878880, `windows/cmd-perf-faults/perf/performance.md` and `faults.md` on the result branch
`m64-0370-results/48934878880-windows`; copies in `m370m64-evidence/ci-round-7/`). Both were made with the same tool
(`tools/solver-perf-0370m64.cjs`) and the same settings.

Machines:
- **Linux dev**: Intel Xeon, 4 logical CPUs, 15.7 GiB, Linux 6.18, Node 22.23.5, Linux `mwcli` 5.35. It was shared with other work
  while measuring, so the timings are indicative.
- **Windows CI**: GitHub Actions windows-latest (Windows Server 2025), 4 logical CPUs, 16 GiB, **no GPU**, bundled Node 22.23.5 and the
  bundled `mwcli.exe` 5.35. The CPU model varies by run (AMD EPYC 7763, AMD EPYC 9V74 and Intel Xeon Platinum 8573C were seen); the
  round 7 figures below were measured on an Intel Xeon Platinum 8573C.
- **User PC** (i7-13700F, 24 logical processors, 16 GB, RTX 4060 Ti): **NOT RUN**. Section 7 quotes the solver's own earlier PC records
  for comparison only; they are not 6.4 measurements.

**On the release ZIP.** Option W of release run 6 ([48948196673](https://github.com/derekwtgm/PTO/actions/runs/48948196673), AMD EPYC
7763) repeated these measurements on the committed release ZIP (candidate 4, `adb50299...`) with the same tool and settings
(`m370m64-evidence/release-run-6/launcher-W-performance.md` and `launcher-W-faults.md`). Every trained state had the same SHA-256 as in
round 7 and on Linux. 500,000 deals (shared stream) trained in 22.2 s with 1 thread requested and 23.0 s with 2 (1 used), peak 839 MiB;
the 1,000,000-deal budget stopped at the table limit after 731,132 deals and was refused again. The same analysis 10 times gave identical
results, with the same state (`7aae9b29...`), node output and EV bits as round 7 (median 1.92 s). The analysis service over 200 analyses:
peak RSS 219.5 MiB; slope 3.10 MiB/min over all analyses (r^2 0.026), 2.74 after the first 10 (r^2 0.018) and 3.93 in the second half
(r^2 0.011) in a run of 85 s: all three above the 2 MB/min context limit, with very low r^2; as in section 5, no conclusion about
long-run memory growth is drawn from a run this short. 39 fault cases ran, **0 failed** (30.8 s). The timings differ from round 7,
which ran on another CPU (Intel Xeon Platinum 8573C) of a shared CI machine; the CPU is the likely cause (inferred, not isolated).

## 1. Start-up and identity

| Step | Linux dev | Windows CI (round 7) |
|---|---|---|
| SHA-256 of the solver program (4.1 MB Linux / 4.8 MB Windows) | 6 ms median | 10 ms median |
| `mwcli --build-id` | 2.4 ms median | 13.8 ms median |
| Identity check in total (SHA-256 + `--build-id`) | 9 ms median | 24 ms median |
| Chart libraries: load 13 files, hash and evaluate | 18.7 ms | 32.7 ms |
| First chart lookup of a depth (builds and keeps that depth's tree) | 133 - 761 ms | 216 - 1,371 ms |
| Repeated chart lookups (200 per decision) | median 0.02 - 0.06 ms, max 1.14 ms | median 0.03 - 0.10 ms, max 1.59 ms |

## 2. Native calculation time (first-integration decision, BB vs CO open, 4 live seats)

Training time is mwcli's own wall time (the analyzer's step adds the process start and the state write). Peak memory is mwcli's.

| Deals | Stream / threads used | Linux dev: train | Linux: peak | Windows CI: train | Windows: peak | Table | State |
|---:|---|---:|---:|---:|---:|---:|---:|
| 100,000 | shared / 1 | 3.0 s | 260 MiB | 2.5 s | 248 MiB | 171 MiB | 91 MB |
| 500,000 | shared / 1 | 19.5 s | 859 MiB | 15.7 s | 839 MiB | 740 MiB | 437 MB |
| 1,000,000 | shared / 1 | stopped at the 2048 MiB table limit after 731,132 deals (`solver-training-incomplete`, not shown as a result); 30.3 s | 1,312 MiB | the same stop after 731,132 deals; 24.9 s | 1,297 MiB | 1,157 MiB | - |
| 100,000 | deal, batch 8 / 2 | 2.0 s | 316 MiB | 1.8 s | 304 MiB | 222 MiB | 85 MB |
| 500,000 | deal, batch 8 / 1 | 20.8 s | 1,109 MiB | 16.9 s | 1,094 MiB | 1,050 MiB | 444 MB |
| 500,000 | deal, batch 8 / 2 | 12.8 s (1.62x) | 1,109 MiB | 10.9 s (1.55x) | 1,094 MiB | 1,050 MiB | 444 MB |
| 2,000,000 | light menus, shared / 1 | 55.1 s | 1,291 MiB | 43.0 s | 1,268 MiB | 1,081 MiB | 552 MB |

Every trained state above has the same SHA-256 on Linux and on Windows (for example `ad0eb4e6...` at 100,000 deals, `f69a794b...` at
500,000, `8521d896...` for the deal stream), so the two programs computed the same thing.

Node query (includes loading the state file): Linux 0.81 s / 3.9 s, Windows 1.09 s / 5.5 s on the 100,000 / 500,000-deal state. Sampled
EV query (20,000 samples): Linux 2.6 s / 5.9 s, Windows 2.5 s / 7.0 s. Outputs and EV bits were identical in every repetition. A
complete 500,000-deal analysis took 31.0 s on Linux dev.

**Threads.** The default ("shared") training stream of mwcli is single-threaded: asking for 2 threads uses 1. Its results were identical
on Linux and Windows CI and at 1 and 2 threads. The opt-in "deal" stream uses the threads (1.62x on Linux, 1.55x on Windows CI with 2
threads); it is also identical across thread counts, but it is a different strategy sample. The Workbench reports `threadsRequested`
and `threadsUsed` with every result, and the warning `threads-not-used`.

**Memory.** mwcli's peak memory grows with the deal budget (859 MiB on Linux, 839 MiB on Windows at 500,000 deals for this 4-seat tree).
With the default limit of 2048 MiB, a 1,000,000-deal budget on this tree stopped at the table limit after 731,132 deals on both systems
and was refused (`solver-training-incomplete`), never shown. On a 16 GB PC the limit can be raised (`--mem-mib`); the service maximum
is 2048 MiB unless started with `serve --max-mem-mib`.

## 3. CPU

Training uses one core with the default stream: mwcli reports 1 thread used, and over the coverage run (Linux dev) mwcli's CPU time was
762.8 s in 813 s of wall time for the 134 native calculations, about one core. CPU time per run was not recorded separately.

## 4. GPU

Linux dev and Windows CI have no GPU: `mwcli --cuda-info` reports `{"available":false,"reason":"NVIDIA driver library not found"}`. Every
training ran with device `cpu`. The solver's own PC records say that on the RTX 4060 Ti the GPU helped only equity enumeration, never
the training (5.34 records). **GPU use on the user's PC is NOT RUN**; the PC instructions ask for `--cuda-info` and `--opencl-info`.
CPU-only operation is the default and fully supported.

## 5. Repeated-calculation stability and memory growth

| Check | Linux dev | Windows CI (round 7) |
|---|---|---|
| The same analysis 10 times (20,000 deals, no cache) | identical spec, state, node output, EV request, EV bits and frequencies in all 10 runs; analysis time median 1.18 s (1.13 - 1.31 s) | the same, median 1.54 s (1.35 - 1.63 s); the same state `7aae9b29...` and EV bits as Linux; the node output differs from Linux only in its CRLF line end |
| Node query 5 times, EV query 3 times on the same state | identical outputs and EV bits each time | the same |
| Analysis service, 200 analyses in one process (alternating an exact chart and a native analysis; the native state trained once, then cached) | 200 of 200 exact. RSS 159 MiB after the first, 228 MiB after the last, peak 230 MiB. The growth is the warm-up of the first ~40 analyses (the service keeps up to 20 finished jobs). Second half: **1.21 MiB/min** (r^2 0.19); heap 1.0 MiB/min. Over all 200 analyses: 19.1 MiB/min (r^2 0.34), the warm-up; 59.6 s | 200 of 200 exact. RSS 204 MiB after the first, 215 MiB after the last, peak 217 MiB. Second half: **1.19 MiB/min** (r^2 0.0008); heap 0.89 MiB/min. Over all 200 analyses: 2.00 MiB/min (2.1 MB/min, r^2 0.008); 75.4 s |

For context, the Workbench's own limit for its long runs is a slope below 2 MB/min (unchanged, not applied here). These runs were about
one minute long, so the slopes say little about hours of use: on Windows the slope over all analyses (2.1 MB/min) is just above that
limit and the second half (1.25 MB/min) below it, both with r^2 below 0.01, that is no measurable trend. **No conclusion about long-run
memory growth is drawn.** A soak of several hours was **NOT RUN**; option W on the PC repeats this one-minute measurement only.

The chart source keeps at most 4 depth trees (LRU). Before that fix, the process grew from 182 to 600 MiB over 7 distinct depths.

## 6. Reliability under faults

39 fault cases, each through the analyzer and through the HTTP service. Linux dev: 39 ran, **0 failed**, 23.5 s. Windows CI (round 7,
with the bundled `mwcli.exe` for the cases that use the real program): 39 ran, **0 failed**, 30.4 s. For every case:
- the right error code is shown, with no recommendation;
- the result is still well-formed;
- the next request is answered;
- no process, work folder or file is left in the application folder. (On Windows there is no `/proc`, so leftover processes were
  **not checked** there; work folders and files were.)

| Group | Cases |
|---|---|
| Solver process | crash during training and during the node query (SIGSEGV); hang past the time limit (SIGTERM ignored); cancellation; the real solver at 2,000,000 deals with a 4 s limit, and cancelled after 1.5 s |
| Solver program | missing; relative path; another SHA-256; one byte changed in a copy of the real program; wrong build id |
| Chart files | missing file; one byte changed; identity record pins another hash |
| Hand records | truncated JSON; two records; inconsistent amount, stack or pot; duplicate cards; board duplicates a hole card; actions out of turn; wrong first actor; check facing a bet; index past the end |
| Solver output | exit codes 1-4; corrupt, truncated and wrong-shape JSON; NaN; null frequencies; frequencies summing to 1.4; 40 MiB of output; valid output of another study; real output replayed by an unverified program |

Not run: taskkill process-tree handling with the real `mwcli.exe` on the user's PC (on Windows CI the timeout and cancel cases held,
but no process check was possible), and a GPU.

## 7. For comparison only: the solver's own earlier PC records (NOT measured in Milestone 6.4)

From the EightMax 5.34 records on the user's PC (Windows 11, i7-13700F, 24 logical processors, RTX 4060 Ti). 5.35 changed no engine
source; its mwcli is compiled from the 5.34 source.

| Study | Threads | 5.34 deals/s |
|---|---|---:|
| btn25-open | 1 | 195,502 |
| btn25-open | batched (64 deals per update) | 442,652 |
| icm8-bb-call | 1 | 666,510 |
| flop3-kings | 1 | 201,401 |

The first-integration tree trained at about 25,600 deals/s on Linux dev (500,000 deals in 19.5 s). It is a larger 4-seat tree than
those studies. How fast it trains on the PC is part of option W on the PC.

## 8. Hardware requirements (from these measurements)

- Windows 11 x64 (tested on CI: Windows Server 2025; Windows 11 itself is part of the PC runs). Nothing to install: Node.js 22.23.5 is bundled, and Python is optional (without it, the first integration test uses the committed output of the Python reference).
- CPU: any x64 CPU. With the default stream, training uses one core.
- Memory: about 1 GB free for a 500,000-deal analysis of a 4-seat preflop tree (mwcli peak 859 MiB). Default limit 2 GiB; more deals or
  more seats need more.
- Disk: up to 2 GiB of temporary trained states (cache of 4; about 437 MB each at 500,000 deals), outside the application folder. It is
  kept after the service stops unless the service is started with `--delete-cache-on-exit`.
- GPU: not needed and not used for training.
