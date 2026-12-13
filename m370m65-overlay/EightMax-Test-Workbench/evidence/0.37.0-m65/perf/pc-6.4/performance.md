# Solver performance - EightMax Test Workbench 0.37.0 Milestone 6.4 (OFFLINE replay analysis)

Measured by `tools/solver-perf-0370m64.cjs perf` on **this Windows PC**: 13th Gen Intel(R) Core(TM) i7-13700F, 24 logical CPUs, 16225 MiB RAM (null MiB available at the start), win32 10.0.26300, Node v22.23.5. Load average at start 0 / 0 / 0, at end 0 / 0 / 0.
Solver: EightMax 5.35, `EightMaxBuild=2e68f567199245a4`, program windows-5.35 (`bundled-windows`), SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841` (4,821,504 bytes), identity verified true. Limits on this shared machine: threads <= 2, memory argument 2048 MiB, every state deleted after use.

No percentage of GTO is stated; these are timings and resource figures, not accuracy claims.

## 1. Identity and GPU

| check | runs | median ms | min | max |
|---|---|---|---|---|
| SHA-256 of the program | 10 | 5 | 5 | 9 |
| --build-id | 10 | 13.81 | 12.45 | 15.79 |
| verify() total | 10 | 19.5 | 19 | 24 |

CPU only: mwcli --cuda-info reports {"available":true,"reason":"available","name":"NVIDIA GeForce RTX 4060 Ti","computeCapability":"8.9","driverVersion":13050,"image":"sm_89 SASS","totalMiB":8188,"freeMiB":7075,"reserveMiB":2047,"defaultBufferCapMiB":512} on this machine; every training below ran with requestedDevice cpu, no GPU was used. (`--cuda-info` 128.65 ms: `{"available":true,"reason":"available","name":"NVIDIA GeForce RTX 4060 Ti","computeCapability":"8.9","driverVersion":13050,"image":"sm_89 SASS","totalMiB":8188,"freeMiB":7075,"reserveMiB":2047,"defaultBufferCapMiB":512}`)

## 2. Training time per deal budget (first-integration spot)

Spot: `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl` action 7 - BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament (pot 4.8 BB, to call 1.5 BB); 4 live seats, node path [2,0,0], compact abstraction. Spec SHA-256: default `07aa001bd9171ef3...`, deal stream `30948ac2eb74ca21...`, light menus `8750f1c92bf65340...`. Memory argument 2048 MiB.

| run | deals | threads requested | threads USED (mwcli) | updates by threads | mwcli wall s | bridge ms | deals/s | peak RSS MiB (mwcli) | table MiB | rows | states | state MB | state SHA-256 | completed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| default menus, shared stream | 100,000 | 1 | 1 | `{}` | 1.81 | 2297.94 | 55343 | 248.5 | 171.165 | 1548008 | 106978 | 90.8 | `ad0eb4e60ad35dae...` | yes |
| default menus, shared stream | 100,000 | 2 | 1 | `{}` | 1.81 | 2283.15 | 55329 | 248.5 | 171.165 | 1548008 | 106978 | 90.8 | `ad0eb4e60ad35dae...` | yes |
| default menus, shared stream | 500,000 | 1 | 1 | `{}` | 10.99 | 13081.54 | 45502 | 839 | 740.108 | 7447111 | 132248 | 437.2 | `f69a794bab547369...` | yes |
| default menus, shared stream | 500,000 | 2 | 1 | `{}` | 11.09 | 13219.56 | 45085 | 838.9 | 740.108 | 7447111 | 132248 | 437.2 | `f69a794bab547369...` | yes |
| default menus, shared stream | 1,000,000 | 2 | 1 | `{}` | 17.3 | 20169.63 | 42268 | 1297.6 | 1157.469 | 10632932 | 136777 | - | - | NO: `solver-training-incomplete` (table limit reached after 731,132 deals) |
| default menus, deal stream, batch 8 | 100,000 | 2 | 2 | `{"1":66,"2":12434}` | 1.19 | 1640.58 | 83699 | 304.7 | 221.927 | 1445376 | 105487 | 84.8 | `6210a54c4c65306e...` | yes |
| default menus, deal stream, batch 8 | 500,000 | 1 | 1 | `{}` | 12.06 | 14053.69 | 41466 | 1093.7 | 1050.264 | 7568400 | 132008 | 444 | `8521d8964590ac40...` | yes |
| default menus, deal stream, batch 8 | 500,000 | 2 | 2 | `{"1":132,"2":62368}` | 7.35 | 9299.78 | 68056 | 1094.2 | 1050.264 | 7568400 | 132008 | 444 | `8521d8964590ac40...` | yes |
| light menus, shared stream | 100,000 | 2 | 1 | `{}` | 1.1 | 1319.38 | 90879 | 150.1 | 90.033 | 817562 | 34139 | 43.4 | `efffc0229bb48967...` | yes |
| light menus, shared stream | 500,000 | 2 | 1 | `{}` | 6.24 | 7047.63 | 80158 | 456.3 | 323.767 | 3130949 | 39153 | 169.3 | `89ee2270dc295a1d...` | yes |
| light menus, shared stream | 1,000,000 | 2 | 1 | `{}` | 13.59 | 15065.39 | 73574 | 664.1 | 588.802 | 5603774 | 41092 | 305.7 | `1b6a2418c387a5f2...` | yes |
| light menus, shared stream | 2,000,000 | 2 | 1 | `{}` | 30.2 | 32701.43 | 66223 | 1268.2 | 1081.177 | 10037818 | 43113 | 551.8 | `d514d5d53dfa823a...` | yes |

**Threads.** With the default spec (actionStreams "shared", batchDeals 1) mwcli trains on ONE traversal thread whatever the threads argument says (threads used 1 at 2 requested; threadChoice.updatesByThreads {}). With actionStreams "deal" and batchDeals 8 it uses the requested threads (2 at 2 requested) and its state does not depend on the thread count, but it is another strategy sample than the shared stream. The analyzer (Milestone 6.4) uses the default shared stream unless the request sets limits.streams "deal" (panel: Training streams; command line: --streams deal --batch-deals 8), which uses the requested threads and trains another strategy sample.

- shared stream: state identical at threads 1 and 2: true.
- deal stream (batch 8): state identical at threads 1 and 2: true; speed-up 1 -> 2 threads 1.64x.
- shared vs deal stream give the same state: false (different strategy samples).

## 3. Node and EV query time

| state | node runs | node median ms (min-max) | node outputs identical | EV runs | EV median ms (min-max) | EV status | EV method | EV bits identical |
|---|---|---|---|---|---|---|---|---|
| 100,000 deals (90.8 MB) | 5 | 606.56 (601.81-614.66) | true | 3 | 1672.75 (1668.02-1687.33) | completed | sampled | true |
| 500,000 deals (437.2 MB) | 5 | 2908.54 (2884.94-2944.44) | true | 3 | 4173.54 (4169.75-4212.93) | completed | sampled | true |

EV request: `{"path":[2,0,0],"board":[],"hands":[585],"policy":"average","method":"auto","samples":20000,"seed":7,"timeLimitMs":600000,"threads":2}`. Node and EV query times include loading the state file.

## 4. Chart load and lookup time

Load (13 files hashed and evaluated in a vm context): 20.86 ms wall (20.6779 ms reported by the loader), RSS 165.2 -> 169.1 MiB; 169.4 MiB after building the test decisions, 462.6 MiB after the lookups (the first lookup of a chart depth builds and keeps that depth's tree).

| decision | result | first lookup ms (builds the tree of that depth) | repeated lookups | median ms | p95 ms | max ms |
|---|---|---|---|---|---|---|
| `A:t8:25bb:BB:facing-co-open` | `8max-518@25` | 302.13 | 200 | 0.03 | 0.1 | 0.27 |
| `A:t8:25bb:BTN:first-in` | `8max-518@25` | 0.41 | 200 | 0.03 | 0.06 | 0.36 |
| `A:t8:100bb:BTN:first-in` | `8max-518@100` | 325.26 | 200 | 0.04 | 0.13 | 2.26 |
| `A:t8:15bb:CO:first-in` | `8max-518@15` | 132.3 | 200 | 0.06 | 0.08 | 0.31 |
| `A:t8:10bb:BTN:first-in` | `8max-pushfold@10` | 3.5 | 200 | 0.02 | 0.02 | 0.07 |
| `A:t6:25bb:BB:facing-co-open` | `6max-518@25` | 407.49 | 200 | 0.05 | 0.16 | 0.58 |
| `A2:c8:100bb:rake:BTN:first-in` | `cash-528@8max-100` | 884.55 | 200 | 0.04 | 0.06 | 0.11 |
| `A:t8:25bb:BB:facing-co-open-btn-call` | `8max-518@25` | 237.76 | 200 | 0.03 | 0.07 | 0.15 |

## 5. Repeated-calculation stability

The same analysis 10 times (examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl action 7, source native, 20,000 deals, threads 2, memory 2048 MiB, EV 2,000 samples seed 7, no cache (every run trains)): identical spec / state / node output / EV request / EV bits / action frequencies in every run: **true** (distinct values: `{"status":1,"specSha256":1,"stateSha256":1,"nodeOutputSha256":1,"evRequestSha256":1,"actionsSha256":1,"evBits":1}`).
Reference hashes: spec `07aa001bd9171ef384e74ca2a14c5ad8565d5272617f57a4c274a497cae2f7f6`, state `7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a`, node output `fc6313ecf4101cc67a67fcef10d8bf62e170fc249fcf494c73d30cf5efbdd546`, EV bits `["bff1999999999992","3ff77801188dd8df","3fff557c0dfd6a29","40080c4c51f4e5a7"]`. Analysis time median 870.13 ms (min 835.23, max 923.62).

## 6. Analysis service: peak RSS and memory growth

The analysis service ran inside this measuring Node process (service + HTTP client in one process: the RSS is an upper bound of the service's own). 200 analyses, alternating: the 2.0 BB open (exact chart, in-process vm lookup) and the 2.5 BB open (native, 20,000 deals, EV 2,000 samples; trained once, then the state cache). Statuses: `{"precomputed:exact":100,"native:exact":100}`; native trainings 1, cache hits 99. Wall 47.9 s, 781 RSS samples (every 50 ms).

- Measured right after the identity check, before any training, chart lookup or other analyzer of this tool ran in the process (RSS 136.9 MiB before the service started). Peak RSS (sampled): **183.3 MiB**; RSS after the first analysis 137.27 MiB, after the last 163.01 MiB. mwcli runs in its own process (its peak RSS is in section 2).
- Least squares, all analyses: RSS 0.06609 (r2 0.1599, n 200) MiB per analysis, 16.66 (r2 0.1596, n 200) MiB per minute; heap 0.004119 (r2 0.0028, n 200) MiB per analysis, 1.005 (r2 0.0027, n 200) MiB per minute.
- After the first 10 analyses (warm-up): RSS 0.0411 (r2 0.0756, n 190) MiB per analysis, 10.36 (r2 0.0756, n 190) MiB per minute; heap 0.001429 (r2 0.0003, n 190) MiB per analysis, 0.3213 (r2 0.0002, n 190) MiB per minute.
- Second half (analyses 100 to 199): RSS 0.05994 (r2 0.0544, n 100) MiB per analysis, 15 (r2 0.0543, n 100) MiB per minute; heap -0.005364 (r2 0.0012, n 100) MiB per analysis, -1.463 (r2 0.0014, n 100) MiB per minute.
- RSS / heap (MiB) after analysis: 0: 137.27 / 21.62, 20: 183.47 / 33.44, 40: 177.34 / 33.36, 60: 161.49 / 24.54, 80: 177.88 / 33.39, 100: 162.32 / 24.77, 120: 177.96 / 33.71, 140: 178.27 / 33.58, 160: 179.29 / 24.85, 180: 176.35 / 24.88, 199: 163.01 / 23.48.
- For context only: the Workbench's earlier memory-growth limit for its own long runs is < 2 MB per minute (notes F 7.1); the service keeps up to 20 finished jobs with their results in memory by design.
- Job time: precomputed median 3 ms, native median 478 ms (max 917 ms, the first one trains).

## 7. For comparison: EightMax solver's own earlier PC records (pie repository; NOT measured in Milestone 6.4; EightMax 5.35 itself was never run on the PC)

Machine: Windows 11 Home, 13th Gen Intel Core i7-13700F, 24 logical processors, 15.8 GiB, NVIDIA RTX 4060 Ti 8 GB. 5.35 changed no engine source: its mwcli is compiled from the 5.34 source, so the 5.34 PC figures are the closest proxy (notes F 5.1). These rows are copied from the solver's own records (notes F section 5); they were not measured in Milestone 6.4 and the studies differ from the first-integration spot.

| study | threads | 5.27 deals/s | 5.34 deals/s |
|---|---|---|---|
| btn25-open | 1 | 193,327 | 195,502 |
| btn25-open | batched (64 deals per update) | 453,707 | 442,652 |
| icm8-bb-call | 1 | 659,721 | 666,510 |
| icm8-bb-call | 24 offered (12 / 6 chosen) | 1,309,612 | 1,118,788 |
| flop3-kings | 1 | 197,552 | 201,401 |
| flop3-kings | batched | 689,745 | 482,300 |
| flop6-jack | 1 | 87,747 | 90,743 |
| flop6-jack | batched | 354,469 | 289,067 |
| known-akq-river | 1 | 4,790,000 | 4,750,000 |

Thread scaling (s per update, small study): 5.27 {"1":0.048,"2":0.033,"4":0.024,"8":0.02,"24":0.034}; 5.34 {"1":0.049,"2":0.034,"4":0.036,"8":0.036,"24":0.39,"note":"under a 12-processor limit"}. Memory: automatic budget 11357 MiB; control study peak 343.9 / 342.6 MiB. GPU: CUDA device NVIDIA GeForce RTX 4060 Ti (8188 MiB): training on CPU in every processing mode on the validation jobs (Automatic chose CPU without opening CUDA); the GPU helped only equity enumeration (notes F 5.4).

## Not run

- larger budgets than 1,000,000 deals for "default menus, shared stream": the 1,000,000-deal run already stopped at the table limit after 731,132 deals (memory argument 2048 MiB, the limit on this shared machine; table 1157.469 MiB, mwcli peak RSS 1297.6 MiB), so 2,000,000 deals with the default menus was not run; the light menus show the 1M and 2M budgets

Not measured here: the user's PC (i7-13700F), the GPU, the Defender behaviour. Work base removed after the run: true.

