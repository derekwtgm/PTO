# EightMax Test Workbench 0.37.0, Milestone 6.4: performance comparison report (P6)

What was measured, where, and what was **not** measured. Timings are not accuracy claims. Detailed tables are in
`reports/0.37.0-m64/performance.md` and `faults.md` inside the package. The Windows figures are in the validation report.

Machines:
- **Linux dev**: Intel Xeon, 4 logical CPUs, 15.7 GiB, Linux 6.18, Node 22.23.5. It was shared with other work while measuring, so the
  timings are indicative.
- **Windows CI**: GitHub Actions windows-latest, AMD EPYC 7763, 4 logical CPUs, 16 GiB, **no GPU**.
- **User PC** (i7-13700F, 24 logical processors, 16 GB, RTX 4060 Ti): **NOT RUN**. Section 7 quotes the solver's own earlier PC records
  for comparison only; they are not 6.4 measurements.

## 1. Start-up and identity

| Step | Linux dev | Windows CI |
|---|---|---|
| SHA-256 of the solver program (4.1 MB Linux / 4.8 MB Windows) | 6 ms median | identity check (SHA-256 + `--build-id`) 30.7 ms |
| `mwcli --build-id` | 2.4 ms median | 15.8 ms median |
| Chart libraries: load 13 files, hash and evaluate | 18.7 ms | - |
| First chart lookup of a depth (builds and keeps that depth's tree) | 133 - 761 ms | precomputed analysis total 519.8 ms |
| Repeated chart lookups (200 per decision) | median 0.02 - 0.06 ms, max 1.14 ms | - |

## 2. Native calculation time (first-integration decision, BB vs CO open, 4 live seats)

| Deals | Stream / threads used | Linux dev: train | Peak mwcli memory | Table | State | Windows CI |
|---:|---|---:|---:|---:|---:|---|
| 100,000 | shared / 1 | 3.0 s | 260 MiB | 171 MiB | 91 MB | train 4.2 s, node 0.86 s, EV 2.6 s, total 7.8 s, peak 248 MiB |
| 500,000 | shared / 1 | 19.5 s | 859 MiB | 740 MiB | 437 MB | first integration test 67.1 s in total (the Workbench and the standalone run) |
| 1,000,000 | shared / 1 | stopped at the 2048 MiB table limit after 731,132 deals (`solver-training-incomplete`, not shown as a result) | 1,312 MiB | 1,157 MiB | - | - |
| 500,000 | deal, batch 8 / 1 | 20.8 s | 1,109 MiB | 1,050 MiB | 444 MB | - |
| 500,000 | deal, batch 8 / 2 | 12.8 s (1.62x) | 1,109 MiB | 1,050 MiB | 444 MB | - |
| 2,000,000 | light menus, shared / 1 | 55.1 s | 1,291 MiB | 1,081 MiB | 552 MB | - |

Node query: 0.81 s on the 100,000-deal state and 3.9 s on the 500,000-deal state; each includes loading the state file. Sampled EV
query (20,000 samples): 2.6 s and 5.9 s. A complete 500,000-deal analysis took 31.0 s.

**Threads.** The default ("shared") training stream of mwcli is single-threaded: asking for 2 threads uses 1. This is why the results
are identical on every machine and thread count. The opt-in "deal" stream uses the threads (1.62x on 2 threads here) and is just as
reproducible across thread counts, but it is a different strategy sample. The Workbench reports `threadsRequested` and `threadsUsed`
with every result, and the warning `threads-not-used`.

**Memory.** mwcli's peak memory grows with the deal budget (859 MiB peak at 500,000 deals for this 4-seat tree). With the default limit
of 2048 MiB, a 1,000,000-deal budget on this tree stopped at the table limit after 731,132 deals and was refused (`solver-training-incomplete`), never shown. On a 16 GB PC the limit
can be raised (`--mem-mib`); the service maximum is 2048 MiB unless started with `serve --max-mem-mib`.

## 3. CPU

Training uses one core with the default stream (measured as mwcli CPU time = wall time). The coverage run's 134 native calculations used
762.8 s of mwcli CPU in 813 s of wall time (final run, after the untrained-row refusal was added; the first run, before it, used
815.7 s in 863.6 s).

## 4. GPU

Linux dev and Windows CI have no GPU: `mwcli --cuda-info` reports `{"available":false,"reason":"NVIDIA driver library not found"}`. Every
training ran with device `cpu`. The solver's own PC records say that on the RTX 4060 Ti the GPU helped only equity enumeration, never
the training (5.34 records). **GPU use on the user's PC is NOT RUN**; the PC instructions ask for `--cuda-info` and `--opencl-info`.
CPU-only operation is the default and fully supported.

## 5. Repeated-calculation stability and memory growth

| Check | Result (Linux dev) |
|---|---|
| The same analysis 10 times (20,000 deals, no cache) | identical spec, state, node output, EV request, EV bits and frequencies in all 10 runs; analysis time median 1.18 s (1.13 - 1.31 s) |
| Node query 5 times, EV query 3 times on the same state | identical outputs and EV bits each time |
| Analysis service, 200 analyses in one process (alternating an exact chart and a native analysis; the native state trained once, then cached) | 200 of 200 exact. RSS 159 MiB after the first, 228 MiB after the last, peak 230 MiB. The growth is the warm-up of the first ~40 analyses (the service keeps up to 20 finished jobs). Second half: **1.21 MiB/min** (r^2 0.19); heap 1.0 MiB/min |

For context, the Workbench's own limit for its long runs is a slope below 2 MB/min (unchanged). This run was 59.6 s long. A soak of
several hours was **NOT RUN**.

The chart source keeps at most 4 depth trees (LRU). Before that fix, the process grew from 182 to 600 MiB over 7 distinct depths.

## 6. Reliability under faults

39 fault cases, each through the analyzer and through the HTTP service. Linux dev: 39 ran, **0 failed**, 23.5 s. For every case:
- the right error code is shown, with no recommendation;
- the result is still well-formed;
- the next request is answered;
- no process, work folder or file is left in the application folder.

| Group | Cases |
|---|---|
| Solver process | crash during training and during the node query (SIGSEGV); hang past the time limit (SIGTERM ignored); cancellation; the real solver at 2,000,000 deals with a 4 s limit, and cancelled after 1.5 s |
| Solver program | missing; relative path; another SHA-256; one byte changed in a copy of the real program; wrong build id |
| Chart files | missing file; one byte changed; identity record pins another hash |
| Hand records | truncated JSON; two records; inconsistent amount, stack or pot; duplicate cards; board duplicates a hole card; actions out of turn; wrong first actor; check facing a bet; index past the end |
| Solver output | exit codes 1-4; corrupt, truncated and wrong-shape JSON; NaN; null frequencies; frequencies summing to 1.4; 40 MiB of output; valid output of another study; real output replayed by an unverified program |

Not run here: taskkill process-tree handling with the real `mwcli.exe`. The Windows CI fault results are in the validation report.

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
