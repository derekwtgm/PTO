# Solver performance - EightMax Test Workbench 0.37.0 Milestone 6.4 (OFFLINE replay analysis)

Measured by `tools/solver-perf-0370m64.cjs perf` on **this Windows PC**: AMD EPYC 9V74 80-Core Processor                , 4 logical CPUs, 16379 MiB RAM (null MiB available at the start), win32 10.0.26100, Node v22.23.5. Load average at start 0 / 0 / 0, at end 0 / 0 / 0.
Solver: EightMax 5.35, `EightMaxBuild=2e68f567199245a4`, program windows-5.35 (`bundled-windows`), SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841` (4,821,504 bytes), identity verified true. Limits on this shared machine: threads <= 2, memory argument 2048 MiB, every state deleted after use.

No percentage of GTO is stated; these are timings and resource figures, not accuracy claims.

## 1. Identity and GPU

| check | runs | median ms | min | max |
|---|---|---|---|---|
| SHA-256 of the program | 10 | 8 | 7 | 20 |
| --build-id | 10 | 12.58 | 12.05 | 13.53 |
| verify() total | 10 | 22 | 20 | 34 |

CPU only: mwcli --cuda-info reports no CUDA device available on this machine; every training below ran with requestedDevice cpu, no GPU was used. (`--cuda-info` 11.83 ms: `{"available":false,"reason":"NVIDIA driver library not found","name":"","computeCapability":"0.0","driverVersion":0,"image":"","totalMiB":0,"freeMiB":0,"reserveMiB":1024,"defaultBufferCapMiB":512}`)

## 2. Training time per deal budget (first-integration spot)

Spot: `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl` action 7 - BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament (pot 4.8 BB, to call 1.5 BB); 4 live seats, node path [2,0,0], compact abstraction. Spec SHA-256: default `07aa001bd9171ef3...`, deal stream `30948ac2eb74ca21...`, light menus `8750f1c92bf65340...`. Memory argument 2048 MiB.

| run | deals | threads requested | threads USED (mwcli) | updates by threads | mwcli wall s | bridge ms | deals/s | peak RSS MiB (mwcli) | table MiB | rows | states | state MB | state SHA-256 | completed |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| default menus, shared stream | 100,000 | 1 | 1 | `{}` | 2.91 | 4261.65 | 34394 | 248.1 | 171.165 | 1548008 | 106978 | 90.8 | `ad0eb4e60ad35dae...` | yes |
| default menus, shared stream | 100,000 | 2 | 1 | `{}` | 2.92 | 4969.86 | 34244 | 248.1 | 171.165 | 1548008 | 106978 | 90.8 | `ad0eb4e60ad35dae...` | yes |
| default menus, shared stream | 500,000 | 1 | 1 | `{}` | 18.24 | 23664.72 | 27406 | 838.7 | 740.108 | 7447111 | 132248 | 437.2 | `f69a794bab547369...` | yes |
| default menus, shared stream | 500,000 | 2 | 1 | `{}` | 18.15 | 21781.68 | 27550 | 838.6 | 740.108 | 7447111 | 132248 | 437.2 | `f69a794bab547369...` | yes |
| default menus, shared stream | 1,000,000 | 2 | 1 | `{}` | 28.45 | 33711.24 | 25701 | 1297.2 | 1157.469 | 10632932 | 136777 | - | - | NO: `solver-training-incomplete` (table limit reached after 731,132 deals) |
| default menus, deal stream, batch 8 | 100,000 | 2 | 2 | `{"1":88,"2":12412}` | 1.84 | 2612.52 | 54379 | 304.3 | 221.927 | 1445376 | 105487 | 84.8 | `6210a54c4c65306e...` | yes |
| default menus, deal stream, batch 8 | 500,000 | 1 | 1 | `{}` | 19.56 | 25693.52 | 25568 | 1093.3 | 1050.264 | 7568400 | 132008 | 444 | `8521d8964590ac40...` | yes |
| default menus, deal stream, batch 8 | 500,000 | 2 | 2 | `{"1":94,"2":62406}` | 11.88 | 15550.34 | 42074 | 1093.9 | 1050.264 | 7568400 | 132008 | 444 | `8521d8964590ac40...` | yes |
| light menus, shared stream | 100,000 | 2 | 1 | `{}` | 1.81 | 2398.23 | 55145 | 149.1 | 90.033 | 817562 | 34139 | 43.4 | `efffc0229bb48967...` | yes |
| light menus, shared stream | 500,000 | 2 | 1 | `{}` | 10.66 | 13323.09 | 46892 | 455.9 | 323.767 | 3130949 | 39153 | 169.3 | `89ee2270dc295a1d...` | yes |
| light menus, shared stream | 1,000,000 | 2 | 1 | `{}` | 23.2 | 25903.85 | 43110 | 663.8 | 588.802 | 5603774 | 41092 | 305.7 | `1b6a2418c387a5f2...` | yes |
| light menus, shared stream | 2,000,000 | 2 | 1 | `{}` | 53.33 | 62146.26 | 37502 | 1267.7 | 1081.177 | 10037818 | 43113 | 551.8 | `d514d5d53dfa823a...` | yes |

**Threads.** With the default spec (actionStreams "shared", batchDeals 1) mwcli trains on ONE traversal thread whatever the threads argument says (threads used 1 at 2 requested; threadChoice.updatesByThreads {}). With actionStreams "deal" and batchDeals 8 it uses the requested threads (2 at 2 requested) and its state does not depend on the thread count, but it is another strategy sample than the shared stream. The analyzer (Milestone 6.4) uses the default shared stream unless the request sets limits.streams "deal" (panel: Training streams; command line: --streams deal --batch-deals 8), which uses the requested threads and trains another strategy sample.

- shared stream: state identical at threads 1 and 2: true.
- deal stream (batch 8): state identical at threads 1 and 2: true; speed-up 1 -> 2 threads 1.65x.
- shared vs deal stream give the same state: false (different strategy samples).

## 3. Node and EV query time

| state | node runs | node median ms (min-max) | node outputs identical | EV runs | EV median ms (min-max) | EV status | EV method | EV bits identical |
|---|---|---|---|---|---|---|---|---|
| 100,000 deals (90.8 MB) | 5 | 849.6 (842.03-851.67) | true | 3 | 2614.76 (2599.52-2653.78) | completed | sampled | true |
| 500,000 deals (437.2 MB) | 5 | 4031.76 (4027.91-4062.35) | true | 3 | 5931.28 (5889.3-5932.03) | completed | sampled | true |

EV request: `{"path":[2,0,0],"board":[],"hands":[585],"policy":"average","method":"auto","samples":20000,"seed":7,"timeLimitMs":600000,"threads":2}`. Node and EV query times include loading the state file.

## 4. Chart load and lookup time

Load (13 files hashed and evaluated in a vm context): 30.27 ms wall (30.0318 ms reported by the loader), RSS 74 -> 79.3 MiB; 93 MiB after building the test decisions, 406.2 MiB after the lookups (the first lookup of a chart depth builds and keeps that depth's tree).

| decision | result | first lookup ms (builds the tree of that depth) | repeated lookups | median ms | p95 ms | max ms |
|---|---|---|---|---|---|---|
| `A:t8:25bb:BB:facing-co-open` | `8max-518@25` | 496.56 | 200 | 0.06 | 0.23 | 0.51 |
| `A:t8:25bb:BTN:first-in` | `8max-518@25` | 0.58 | 200 | 0.05 | 0.13 | 0.23 |
| `A:t8:100bb:BTN:first-in` | `8max-518@100` | 549.48 | 200 | 0.08 | 0.17 | 2.85 |
| `A:t8:15bb:CO:first-in` | `8max-518@15` | 238.06 | 200 | 0.06 | 0.23 | 1.15 |
| `A:t8:10bb:BTN:first-in` | `8max-pushfold@10` | 5.2 | 200 | 0.03 | 0.04 | 0.59 |
| `A:t6:25bb:BB:facing-co-open` | `6max-518@25` | 631.43 | 200 | 0.08 | 0.35 | 1.57 |
| `A2:c8:100bb:rake:BTN:first-in` | `cash-528@8max-100` | 1498.99 | 200 | 0.08 | 0.16 | 0.86 |
| `A:t8:25bb:BB:facing-co-open-btn-call` | `8max-518@25` | 381.03 | 200 | 0.07 | 0.12 | 20.16 |

## 5. Repeated-calculation stability

The same analysis 10 times (examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl action 7, source native, 20,000 deals, threads 2, memory 2048 MiB, EV 2,000 samples seed 7, no cache (every run trains)): identical spec / state / node output / EV request / EV bits / action frequencies in every run: **true** (distinct values: `{"status":1,"specSha256":1,"stateSha256":1,"nodeOutputSha256":1,"evRequestSha256":1,"actionsSha256":1,"evBits":1}`).
Reference hashes: spec `07aa001bd9171ef384e74ca2a14c5ad8565d5272617f57a4c274a497cae2f7f6`, state `7aae9b2937628123dc08142c2915fee6215bdf4b4a59d9ab83fc67421535f48a`, node output `fc6313ecf4101cc67a67fcef10d8bf62e170fc249fcf494c73d30cf5efbdd546`, EV bits `["bff1999999999992","3ff77801188dd8df","3fff557c0dfd6a29","40080c4c51f4e5a7"]`. Analysis time median 1487.16 ms (min 1359.25, max 1809.67).

## 6. Analysis service: peak RSS and memory growth

The analysis service ran inside this measuring Node process (service + HTTP client in one process: the RSS is an upper bound of the service's own). 200 analyses, alternating: the 2.0 BB open (exact chart, in-process vm lookup) and the 2.5 BB open (native, 20,000 deals, EV 2,000 samples; trained once, then the state cache). Statuses: `{"precomputed:exact":100,"native:exact":100}`; native trainings 1, cache hits 99. Wall 67.7 s, 1179 RSS samples (every 50 ms).

- Measured right after the identity check, before any training, chart lookup or other analyzer of this tool ran in the process (RSS 150.6 MiB before the service started). Peak RSS (sampled): **181.5 MiB**; RSS after the first analysis 134.46 MiB, after the last 162.57 MiB. mwcli runs in its own process (its peak RSS is in section 2).
- Least squares, all analyses: RSS 0.06212 (r2 0.1206, n 200) MiB per analysis, 10.86 (r2 0.1176, n 200) MiB per minute; heap 0.01388 (r2 0.0285, n 200) MiB per analysis, 2.415 (r2 0.0276, n 200) MiB per minute.
- After the first 10 analyses (warm-up): RSS 0.02478 (r2 0.0266, n 190) MiB per analysis, 4.311 (r2 0.0258, n 190) MiB per minute; heap 0.008723 (r2 0.0103, n 190) MiB per analysis, 1.503 (r2 0.0098, n 190) MiB per minute.
- Second half (analyses 100 to 199): RSS 0.02857 (r2 0.0105, n 100) MiB per analysis, 4.986 (r2 0.0095, n 100) MiB per minute; heap 0.01299 (r2 0.0064, n 100) MiB per analysis, 2.132 (r2 0.0051, n 100) MiB per minute.
- RSS / heap (MiB) after analysis: 0: 134.46 / 20.99, 20: 159.83 / 24.8, 40: 176.79 / 31.87, 60: 161.42 / 24.98, 80: 162.64 / 24.33, 100: 177.57 / 34.27, 120: 178.2 / 34.51, 140: 162.28 / 25.27, 160: 161.77 / 25.29, 180: 163.36 / 25.36, 199: 162.57 / 23.96.
- For context only: the Workbench's earlier memory-growth limit for its own long runs is < 2 MB per minute (notes F 7.1); the service keeps up to 20 finished jobs with their results in memory by design.
- Job time: precomputed median 4 ms, native median 632 ms (max 3168 ms, the first one trains).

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

- larger budgets than 1,000,000 deals for "default menus, shared stream": the 1,000,000-deal run already stopped at the table limit after 731,132 deals (memory argument 2048 MiB, the limit on this shared machine; table 1157.469 MiB, mwcli peak RSS 1297.2 MiB), so 2,000,000 deals with the default menus was not run; the light menus show the 1M and 2M budgets

Not measured here: the user's PC (i7-13700F), the GPU, the Defender behaviour. Work base removed after the run: true.

