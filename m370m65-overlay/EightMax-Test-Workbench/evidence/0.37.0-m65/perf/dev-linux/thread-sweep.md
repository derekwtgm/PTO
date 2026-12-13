# Thread sweep - EightMax Test Workbench 0.37.0 Milestone 6.5 (OFFLINE analysis)

Tool `tools/thread-sweep-0370m65.cjs`, created 2026-12-13T03:28:35.102Z. Machine: development container (4 logical CPUs, shared with other agents' test runs) - Intel(R) Xeon(R) Processor, 4 logical CPUs (4 physical cores listed), 16087 MiB RAM, linux 6.18.44-fc-v1607, Node v22.23.5.
Conditions at start: load 4.17, busy CPUs 2.83, other processes {"mwcli":0,"node":12,"eightmax":0}; at end: load 2.41, busy CPUs 1.27, other processes {"mwcli":0,"node":2,"eightmax":0}.

Timing rule: a timing taken with a 1-minute load average above 1.5 beyond the run's own threads (or with more than 1.5 CPUs busy with other work before it) is labelled under load and never used for a scaling claim or a recommendation; threads above the logical CPU count are OVERSUBSCRIBED and never used for a scaling claim.

No percentage of GTO is stated; these are timings, resource figures, state hashes and distances to a reference run.

## Engines

| engine | build | SHA-256 | source | status |
|---|---|---|---|---|
| 5.35 | 2e68f567199245a4 | `28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58` | --engine535 | used |
| 5.36 | 5a3e3ca9760c913f | `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` | --engine536 | used |

Spot: `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl` action 7 - BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament; 4 live seats; default menus; compact. Configurations: shared (`07aa001bd9171ef3...`), deal8 (`30948ac2eb74ca21...`), deal16 (`9d3e4e4ec704d771...`), deal32 (`726b8877e2d1c0af...`). Parameters: {"threads":[1,2,4,6,8],"batches":[8,16,32],"deals":200000,"repeats":2,"memMiB":2048,"threadChoice":"auto","refDeals":1000000,"game":"halfstreet-s050-r13","gameDeals":[50000,200000,800000],"refSeed":7}.

## Sweep (median of the repeats)

`max threads in an update` is mwcli's `threads` field: the most threads ANY single update used, not the threads the training used; `share at T` is the median share of the updates that ran at the requested thread count (threadChoice.updatesByThreads; shared stream: not applicable, one traversal thread). Other work: CPUs busy with other work before the run (after the cool-down) and during it (Linux: all busy CPU seconds minus the run's own).

| engine | config | threads | timing | runs ok | wall s | deals/s | speed-up | speed-up (clean) | sync overhead | CPU % | peak RSS MiB | table MiB | max threads in an update | share at T | updatesByThreads (first run) | state SHA-256 | load before / after | busy before / other work during | cool-down s | other mwcli/node before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.35 | deal16 | 1 | under load | 2/2 | 8.06 | 24,832 | 1 | - | - | 98.08 | 579.4 | 448.068 | 1 | 1 | `{}` | `10960464c9f46819...` | 8.01,7.77 / 7.61,6.95 | 3.8,2.53 / -,- | -,- | 0/10 0/8 |
| 5.35 | deal16 | 2 | under load | 2/2 | 7.174 | 28,122 | 1.123 | - | - | 123.035 | 580.35 | 448.068 | 2 | 0.512 | `{"1":12168,"2":332}` | `10960464c9f46819...` | 7.61,6.48 / 7.84,6.6 | 3.59,2.42 / -,- | -,- | 0/10 0/8 |
| 5.35 | deal16 | 4 | under load | 2/2 | 6.976 | 29427.5 | 1.155 | - | - | 122.795 | 581.55 | 448.068 | 4 | 0.0024 | `{"1":12464,"2":32,"4":4}` | `10960464c9f46819...` | 7.62,6.79 / 7.53,6.57 | 3.66,2.65 / -,- | -,- | 0/10 0/7 |
| 5.35 | deal16 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 6.655 | 32037.5 | 1.211 | - | - | 134.125 | 582.1500000000001 | 448.068 | 6 | 0.0005 | `{"1":12074,"2":365,"3":53,"6":8}` | `10960464c9f46819...` | 7.53,6.57 / 7.37,6.09 | 3.23,2.16 / -,- | -,- | 0/10 0/4 |
| 5.35 | deal16 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 8.318 | 27895.5 | 0.969 | - | - | 139.28 | 583 | 448.068 | 8 | 0.0005 | `{"1":1864,"2":10496,"4":132,"8":8}` | `10960464c9f46819...` | 7.37,6.09 / 7.61,5.92 | 3.67,2.56 / -,- | -,- | 0/10 0/4 |
| 5.35 | deal32 | 1 | under load | 2/2 | 8.153 | 24547.5 | 1 | - | - | 98.25 | 578.75 | 454.524 | 1 | 1 | `{}` | `7162999fb4d97b82...` | 7.61,5.61 / 7.58,4.98 | 2.76,0.32 / -,- | -,- | 0/12 0/4 |
| 5.35 | deal32 | 2 | under load | 2/2 | 6.742 | 32399.5 | 1.209 | - | - | 140.67000000000002 | 579.75 | 454.524 | 2 | 0.6722 | `{"1":4074,"2":2176}` | `7162999fb4d97b82...` | 7.7,4.98 / 7.97,4.82 | 3.52,1.03 / -,- | -,- | 0/11 0/4 |
| 5.35 | deal32 | 4 | under load | 2/2 | 7.158 | 32,727 | 1.139 | - | - | 190.69 | 581.05 | 454.524 | 4 | 0.5263 | `{"1":944,"2":4950,"4":356}` | `7162999fb4d97b82...` | 7.97,4.44 / 7.42,4.32 | 3.26,0.24 / -,- | -,- | 0/10 0/4 |
| 5.35 | deal32 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 6.855 | 35411.5 | 1.189 | - | - | 171.055 | 581.9 | 454.524 | 6 | 0.0038 | `{"1":2734,"2":1572,"3":1920,"6":24}` | `7162999fb4d97b82...` | 7.42,4.32 / 6.89,4.21 | 3.01,0.18 / -,- | -,- | 0/10 0/4 |
| 5.35 | deal32 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.426 | 30537.5 | 1.098 | - | - | 137.625 | 582.95 | 454.524 | 8 | 0.0051 | `{"1":4390,"2":892,"4":908,"8":60}` | `7162999fb4d97b82...` | 6.57,3.88 / 6.78,3.73 | 3.4,0.47 / -,- | -,- | 0/11 0/4 |
| 5.35 | deal8 | 1 | under load | 2/2 | 7.991 | 25057.5 | 1 | - | - | 97.42 | 579.95 | 447.353 | 1 | 1 | `{}` | `c35e5eab1a08815c...` | 4.9,8.97 / 5.6,9.2 | 3.21,3.46 / -,- | -,- | 0/11 0/9 |
| 5.35 | deal8 | 2 | under load | 2/2 | 8.65 | 23,270 | 0.924 | - | - | 100.765 | 580.6 | 447.353 | 2 | 0.0953 | `{"1":24907,"2":93}` | `c35e5eab1a08815c...` | 5.95,9.58 / 6.33,8.8 | 3.89,3.78 / -,- | -,- | 0/10 0/9 |
| 5.35 | deal8 | 4 | under load | 2/2 | 8.034 | 25047.5 | 0.995 | - | - | 116.035 | 581.8 | 447.353 | 4 | 0.0081 | `{"1":23880,"2":751,"4":369}` | `c35e5eab1a08815c...` | 6.33,8.8 / 6.89,8.35 | 3.7,2.73 / -,- | -,- | 0/10 0/7 |
| 5.35 | deal8 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 9.35 | 23,581 | 0.855 | - | - | 129.07 | 582.4000000000001 | 447.353 | 6 | 0.0004 | `{"1":8745,"2":16068,"3":175,"6":12}` | `c35e5eab1a08815c...` | 6.89,8.35 / 7.31,8.16 | 3.81,2.22 / -,- | -,- | 0/10 0/11 |
| 5.35 | deal8 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.923 | 25257.5 | 1.009 | - | - | 116.805 | 583.7 | 447.353 | 8 | 0.0003 | `{"1":24864,"2":84,"4":44,"8":8}` | `c35e5eab1a08815c...` | 7.31,8.16 / 8.18,7.77 | 3.99,2.63 / -,- | -,- | 0/10 0/11 |
| 5.35 | shared | 1 | under load | 2/2 | 7.88 | 25,391 | 1 | - | - | 97.80000000000001 | 470 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 5.33,7.56 / 4.8,7.62 | 3.15,3.77 / -,- | -,- | 0/12 0/8 |
| 5.35 | shared | 2 | under load | 2/2 | 7.875 | 25,399 | 1.001 | - | - | 97.795 | 470 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 4.8,7.62 / 4.69,8.21 | 2.61,3.69 / -,- | -,- | 0/12 0/8 |
| 5.35 | shared | 4 | under load | 2/2 | 7.736 | 25854.5 | 1.019 | - | - | 98.005 | 470 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 4.63,8.21 / 4.9,8.11 | 3.77,3.95 / -,- | -,- | 0/11 0/8 |
| 5.35 | shared | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.932 | 25,219 | 0.993 | - | - | 98.03999999999999 | 470.15 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 4.91,8.26 / 4.62,8.82 | 3.31,3.85 / -,- | -,- | 0/11 0/8 |
| 5.35 | shared | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.83 | 25,548 | 1.006 | - | - | 97.735 | 469.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 4.62,8.82 / 4.9,8.97 | 3.24,3.8 / -,- | -,- | 0/11 0/9 |
| 5.36 | deal16 | 1 | under load | 2/2 | 8.216 | 24,381 | 1 | - | - | 98.4 | 489.70000000000005 | 448.068 | 1 | 1 | `{}` | `10960464c9f46819...` | 6.98,3.71 / 7.15,4.41 | 3.93,2.12 / -,- | -,- | 0/8 0/4 |
| 5.36 | deal16 | 2 | under load | 2/2 | 6.239 | 33,625 | 1.317 | - | - | 135.79 | 490.2 | 448.068 | 2 | 0.503 | `{"1":12392,"2":108}` | `10960464c9f46819...` | 7.29,4.41 / 6.93,4.21 | 3.96,2.49 / -,- | -,- | 0/9 0/5 |
| 5.36 | deal16 | 4 | under load | 2/2 | 5.065 | 39519.5 | 1.622 | - | - | 167.055 | 491.5 | 448.068 | 4 | 0.0024 | `{"1":328,"2":12140,"4":32}` | `10960464c9f46819...` | 6.93,4.21 / 6.69,3.8 | 3.21,1.74 / -,- | -,- | 0/9 0/5 |
| 5.36 | deal16 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 6.505 | 33,047 | 1.263 | - | - | 155.06 | 492.25 | 448.068 | 6 | 0.0024 | `{"1":1180,"2":8475,"3":2805,"6":40}` | `10960464c9f46819...` | 6.64,3.8 / 6.14,3.73 | 2.49,1.5 / -,- | -,- | 0/9 0/5 |
| 5.36 | deal16 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 6.058 | 34473.5 | 1.356 | - | - | 159.03500000000003 | 493.05 | 448.068 | 8 | 0.0005 | `{"1":132,"2":12260,"4":100,"8":8}` | `10960464c9f46819...` | 6.14,3.52 / 6.03,3.63 | 3.03,1.82 / -,- | -,- | 0/10 0/5 |
| 5.36 | deal32 | 1 | under load | 2/2 | 8.038 | 24,924 | 1 | - | - | 98.47 | 496.4 | 454.524 | 1 | 1 | `{}` | `7162999fb4d97b82...` | 6.03,3.63 / 6.33,3.54 | 3.07,0.69 / -,- | -,- | 0/10 0/3 |
| 5.36 | deal32 | 2 | under load | 2/2 | 8.274 | 31431.5 | 0.971 | - | - | 140.4 | 496.85 | 454.524 | 2 | 0.8626 | `{"1":1694,"2":4556}` | `7162999fb4d97b82...` | 6.33,3.54 / 6.87,3.44 | 3.95,1.45 / -,- | -,- | 0/9 1/3 |
| 5.36 | deal32 | 4 | under load | 2/2 | 7.206 | 29535.5 | 1.115 | - | - | 155.95999999999998 | 498.1 | 454.524 | 4 | 0.4029 | `{"1":6222,"2":24,"4":4}` | `7162999fb4d97b82...` | 6.87,3.44 / 7.05,3.49 | 3.91,0.6 / -,- | -,- | 0/10 0/3 |
| 5.36 | deal32 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 6.167 | 35,492 | 1.303 | - | - | 159.635 | 499.2 | 454.524 | 6 | 0.0022 | `{"1":6178,"2":60,"3":8,"6":4}` | `7162999fb4d97b82...` | 7.05,3.29 / 6.9,3.26 | 3.11,0.74 / -,- | -,- | 0/11 0/3 |
| 5.36 | deal32 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.259 | 30,957 | 1.107 | - | - | 142.67000000000002 | 499.95 | 454.524 | 8 | 0.0029 | `{"1":3960,"2":2250,"4":36,"8":4}` | `7162999fb4d97b82...` | 6.9,3.26 / 7.08,3.16 | 3.47,0.78 / -,- | -,- | 0/9 0/3 |
| 5.36 | deal8 | 1 | under load | 2/2 | 8.042 | 24892.5 | 1 | - | - | 97.655 | 488.79999999999995 | 447.353 | 1 | 1 | `{}` | `c35e5eab1a08815c...` | 7.03,3.43 / 7.55,3.98 | 4,2.22 / -,- | -,- | 0/8 0/4 |
| 5.36 | deal8 | 2 | under load | 2/2 | 7.807 | 28309.5 | 1.03 | - | - | 144.83 | 489.5 | 447.353 | 2 | 0.8376 | `{"1":7771,"2":17229}` | `c35e5eab1a08815c...` | 7.55,3.98 / 7.04,4.05 | 3.38,2.19 / -,- | -,- | 0/12 0/4 |
| 5.36 | deal8 | 4 | under load | 2/2 | 8.505 | 26640.5 | 0.946 | - | - | 135.86 | 490.55 | 447.353 | 4 | 0.0023 | `{"1":13665,"2":11267,"4":68}` | `c35e5eab1a08815c...` | 7.04,4.05 / 7.19,4.2 | 3.58,2.28 / -,- | -,- | 0/12 0/4 |
| 5.36 | deal8 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 6.956 | 30,009 | 1.156 | - | - | 143.975 | 491.25 | 447.353 | 6 | 0.0012 | `{"1":24902,"2":83,"3":11,"6":4}` | `c35e5eab1a08815c...` | 7.19,4.2 / 7.15,4.1 | 3.81,1.24 / -,- | -,- | 0/9 0/4 |
| 5.36 | deal8 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.202 | 28,276 | 1.117 | - | - | 129.805 | 492.1 | 447.353 | 8 | 0.0004 | `{"1":23614,"2":1046,"4":328,"8":12}` | `c35e5eab1a08815c...` | 7.15,3.93 / 6.98,3.86 | 3.95,2.3 / -,- | -,- | 0/8 0/4 |
| 5.36 | shared | 1 | under load | 2/2 | 7.783 | 25714.5 | 1 | - | - | 98.375 | 375.75 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 6.78,3.73 / 6.2,3.61 | 3.46,2.42 / -,- | -,- | 0/10 0/2 |
| 5.36 | shared | 2 | under load | 2/2 | 7.649 | 26,158 | 1.017 | - | - | 98.25 | 375.95 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 6.2,3.61 / 6.4,3.36 | 3.66,2.62 / -,- | -,- | 0/9 0/4 |
| 5.36 | shared | 4 | under load | 2/2 | 7.622 | 26,256 | 1.021 | - | - | 98.255 | 375.85 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 6.44,3.36 / 6.65,3.46 | 3.9,2.63 / -,- | -,- | 0/8 0/4 |
| 5.36 | shared | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.784 | 25726.5 | 1 | - | - | 98.31 | 375.85 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 6.92,3.5 / 6.94,3.5 | 3.88,2.36 / -,- | -,- | 0/12 0/4 |
| 5.36 | shared | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.984 | 25,105 | 0.975 | - | - | 97.5 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 6.94,3.5 / 7.03,3.43 | 3.97,2.27 / -,- | -,- | 0/8 0/4 |

## Reproducibility

- 5.35 shared: 1 distinct state(s) across thread counts and repeats -> identical
- 5.35 deal8: 1 distinct state(s) across thread counts and repeats -> identical
- 5.35 deal16: 1 distinct state(s) across thread counts and repeats -> identical
- 5.35 deal32: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 shared: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal8: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal16: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal32: 1 distinct state(s) across thread counts and repeats -> identical
- shared: 5.35 vs 5.36 byte-identical
- deal8: 5.35 vs 5.36 byte-identical
- deal16: 5.35 vs 5.36 byte-identical
- deal32: 5.35 vs 5.36 byte-identical

## Checkpoint continuation

| engine | config | half deals @ threads | resumed @ threads | resumed state (auto) | uninterrupted state | identical (auto) | identical (fixed choice) |
|---|---|---|---|---|---|---|---|
| 5.35 | shared | 100000 @ 1 | 4 | `cd7b26b8d9653e88...` | `cd7b26b8d9653e88...` | true | NOT RUN (older tool) |
| 5.35 | deal8 | 100000 @ 1 | 4 | `c35e5eab1a08815c...` | `c35e5eab1a08815c...` | true | NOT RUN (older tool) |
| 5.35 | deal16 | 100000 @ 1 | 4 | `10960464c9f46819...` | `10960464c9f46819...` | true | NOT RUN (older tool) |
| 5.35 | deal32 | 100000 @ 1 | 4 | `7162999fb4d97b82...` | `7162999fb4d97b82...` | true | NOT RUN (older tool) |
| 5.36 | shared | 100000 @ 1 | 4 | `cd7b26b8d9653e88...` | `cd7b26b8d9653e88...` | true | NOT RUN (older tool) |
| 5.36 | deal8 | 100000 @ 1 | 4 | `c35e5eab1a08815c...` | `c35e5eab1a08815c...` | true | NOT RUN (older tool) |
| 5.36 | deal16 | 100000 @ 1 | 4 | `10960464c9f46819...` | `10960464c9f46819...` | true | NOT RUN (older tool) |
| 5.36 | deal32 | 100000 @ 1 | 4 | `7162999fb4d97b82...` | `7162999fb4d97b82...` | true | NOT RUN (older tool) |

**Recomputed** 2026-12-13T05:37:39.130Z by `tools/thread-sweep-0370m65.cjs`: summaries, reproducibility, checks and the rule computed again from the recorded runs by this version of the tool (no engine run): the timings, hashes and conditions are the recorded ones.

## Quality (first-integration spot)

Reference: 5.36, shared stream, 1,000,000 deals, state `3c48b50221bbece6...`, 47.334716 s; aggregate BB strategy [0.7215123247721591,0.12664162429194656,0.06314656844187787,0.08869948249401317]; uniform-strategy distance 0.5929.

distance = reach-weighted mean total variation distance of the BB's average strategy (every hand of the range at node [2,0,0]) to the reference run; uniform strategy distance 0.5929; convergencePerSecond = (uniform distance - distance) / wall seconds at the fastest measured thread count (equal deals; the strategy does not depend on the thread count).

| config | distance at equal deals | fastest threads | fastest wall s (timing) | convergence per second | equal time: deals @ threads | equal time: wall s | equal time: distance |
|---|---|---|---|---|---|---|---|
| shared | 0.3334 | 4 | 7.622 (under load) | 0.034 | 200,000 @ 1 | 7.6220345 | 0.3334 |
| deal8 | 0.4345 | 2 | 7.807 (under load) | 0.0203 | 199,376 @ 2 | 6.266854 | 0.4347 |
| deal16 | 0.3632 | 4 | 5.065 (under load) | 0.0453 | 307,344 @ 4 | 7.91739 | 0.3144 |
| deal32 | 0.3808 | 4 | 7.206 (under load) | 0.0294 | 216,000 @ 4 | 4.784159 | 0.3669 |

## Reference game halfstreet-s050-r13 (exact-hu (exact best response, 2 seats, chip), 5.36)

exploitability = (gain of seat 0 + gain of seat 1) / 2 in bb from mwcli --gain exact-hu; deals per configuration at 1 thread; convergence per second = exploitability reduction per mwcli wall second between the smallest and the largest budget. Deal streams identical at 1 and 4 threads: true.

| config | deals | wall s | exploitability (bb) | convergence per second |
|---|---|---|---|---|
| shared | 50,000 | 0.013119 | 0.0144 | 0.0558 |
| shared | 200,000 | 0.050212 | 0.0019 | 0.0558 |
| shared | 800,000 | 0.198618 | 0.004 | 0.0558 |
| deal8 | 50,000 | 0.022673 | 0.0172 | 0.064 |
| deal8 | 200,000 | 0.057753 | 0.007 | 0.064 |
| deal8 | 800,000 | 0.253572 | 0.0024 | 0.064 |
| deal16 | 50,016 | 0.014927 | 0.012 | 0.0137 |
| deal16 | 200,000 | 0.053362 | 0.0087 | 0.0137 |
| deal16 | 800,000 | 0.276279 | 0.0084 | 0.0137 |
| deal32 | 49,984 | 0.012727 | 0.0169 | 0.0717 |
| deal32 | 200,000 | 0.048134 | 0.0065 | 0.0717 |
| deal32 | 800,000 | 0.196976 | 0.0037 | 0.0717 |

## Measured rule (analysis/hardware-rule-0370m65.cjs deriveRule)

```
{
 "engine": "5.36",
 "sharedMaxThreadsInUpdate": [
  1
 ],
 "sharedOneThread": true,
 "perBatch": {
  "8": {
   "batchDeals": 8,
   "points": [],
   "allPoints": [
    {
     "threads": 2,
     "speedup": 1.03,
     "timing": "under load",
     "shareAtRequested": 0.8376
    },
    {
     "threads": 4,
     "speedup": 0.946,
     "timing": "under load",
     "shareAtRequested": 0.0023
    },
    {
     "threads": 6,
     "speedup": 1.156,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0012
    },
    {
     "threads": 8,
     "speedup": 1.117,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0004
    }
   ],
   "choice": 1,
   "predictionOnly": {
    "serialFraction": null,
    "serialFractionAllTimings": 0.9226163314591151,
    "note": "Amdahl fit: a prediction, never used for the recommendation"
   }
  },
  "16": {
   "batchDeals": 16,
   "points": [],
   "allPoints": [
    {
     "threads": 2,
     "speedup": 1.317,
     "timing": "under load",
     "shareAtRequested": 0.503
    },
    {
     "threads": 4,
     "speedup": 1.622,
     "timing": "under load",
     "shareAtRequested": 0.0024
    },
    {
     "threads": 6,
     "speedup": 1.263,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0024
    },
    {
     "threads": 8,
     "speedup": 1.356,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0005
    }
   ],
   "choice": 1,
   "predictionOnly": {
    "serialFraction": null,
    "serialFractionAllTimings": 0.643044760777549,
    "note": "Amdahl fit: a prediction, never used for the recommendation"
   }
  },
  "32": {
   "batchDeals": 32,
   "points": [],
   "allPoints": [
    {
     "threads": 2,
     "speedup": 0.971,
     "timing": "under load",
     "shareAtRequested": 0.8626
    },
    {
     "threads": 4,
     "speedup": 1.115,
     "timing": "under load",
     "shareAtRequested": 0.4029
    },
    {
     "threads": 6,
     "speedup": 1.303,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0022
    },
    {
     "threads": 8,
     "speedup": 1.107,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0029
    }
   ],
   "choice": 1,
   "predictionOnly": {
    "serialFraction": null,
    "serialFractionAllTimings": 0.850046295539941,
    "note": "Amdahl fit: a prediction, never used for the recommendation"
   }
  }
 },
 "distanceAtEqualDeals": {
  "8": 0.4345,
  "16": 0.3632,
  "32": 0.3808,
  "shared": 0.3334
 },
 "cleanPoints": 0,
 "points": [
  {
   "threads": 2,
   "speedup": 1.6412380743286146,
   "runs": 1,
   "loadEvidence": "none (Windows: no load average; no busy-CPU sample in the 6.4 tool)",
   "machine": "i7-13700F PC (24 logical), Windows, EightMax 5.35, 500,000 deals",
   "evidence": "evidence/0.37.0-m65/perf/pc-6.4/performance.json (Milestone 6.4 PC run, section 2)"
  },
  {
   "threads": 2,
   "speedup": 1.5227821793574812,
   "runs": 2,
   "loadEvidence": "clean by the timing rule (load <= 1.5 after a cool-down, <= 1.5 CPUs busy with other work before and during; about 1 CPU of other work)",
   "machine": "Xeon development machine (4 logical), Linux, EightMax 5.36, 200,000 deals",
   "evidence": "evidence/0.37.0-m65/perf/dev-linux/thread-sweep-3.json (fix pass sweep, summary 5.36 deal8)"
  }
 ],
 "rejectedPoints": [],
 "rule": {
  "version": 2,
  "threadsShared": 1,
  "batchDeals": 8,
  "efficiencyFloor": 0.5,
  "minGain": 0.03,
  "points": [
   {
    "threads": 2,
    "speedup": 1.6412380743286146,
    "runs": 1,
    "loadEvidence": "none (Windows: no load average; no busy-CPU sample in the 6.4 tool)",
    "machine": "i7-13700F PC (24 logical), Windows, EightMax 5.35, 500,000 deals",
    "evidence": "evidence/0.37.0-m65/perf/pc-6.4/performance.json (Milestone 6.4 PC run, section 2)"
   },
   {
    "threads": 2,
    "speedup": 1.5227821793574812,
    "runs": 2,
    "loadEvidence": "clean by the timing rule (load <= 1.5 after a cool-down, <= 1.5 CPUs busy with other work before and during; about 1 CPU of other work)",
    "machine": "Xeon development machine (4 logical), Linux, EightMax 5.36, 200,000 deals",
    "evidence": "evidence/0.37.0-m65/perf/dev-linux/thread-sweep-3.json (fix pass sweep, summary 5.36 deal8)"
   }
  ],
  "memory": {
   "availableShare": 0.5,
   "maxMiB": 16384
  },
  "measuredOn": [
   "i7-13700F PC (24 logical, 16 GB), Windows, 5.35: 1 and 2 threads, one run each, no load evidence (Milestone 6.4 PC run)",
   "Xeon development machine (4 logical, Linux), 5.36: 1, 2 and 4 threads, 2 clean runs each; 4 threads ran on 2 (engine auto choice), so no 4-thread point (package M fix pass)"
  ],
  "provisional": true,
  "confirmBy": "the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: tools/thread-sweep-0370m65.cjs --threads 1,2,4,6,8,12,16,24)"
 },
 "text": "Measured rule v2 (EightMax Test Workbench 0.37.0 M6.5 package M), advice only, never applied by the engine: threadsShared 1 (actionStreams shared trains on one traversal thread whatever the thread argument says: measured); threadsDeal = the thread count T <= min(logicalProcessors, batchDeals) with the highest MEASURED actionStreams deal speed-up S(T) at batchDeals 8, among the counts that shorten the longest per-thread share of a batch (1, 2, 3, 4, 8 for batchDeals 8) and keep S(T) / T >= 0.5; a larger T only when at least 3 % faster; a count never measured is never recommended; several measurements of one count: the lowest counts. Measured: 2 threads 1.641x (i7-13700F PC (24 logical), Windows, EightMax 5.35, 500,000 deals, 1 run(s) per count, load evidence: none (Windows: no load average; no busy-CPU sample in the 6.4 tool)); 2 threads 1.523x (Xeon development machine (4 logical), Linux, EightMax 5.36, 200,000 deals, 2 run(s) per count, load evidence: clean by the timing rule (load <= 1.5 after a cool-down, <= 1.5 CPUs busy with other work before and during; about 1 CPU of other work)) -> threadsDeal = min(2, logicalProcessors); batchDeals 8; memoryMiB min(availableMemoryMiB * 0.5, 16384). Provisional until the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: tools/thread-sweep-0370m65.cjs --threads 1,2,4,6,8,12,16,24). Every recommended setting trains the same state at any thread count and resumes a checkpoint to the uninterrupted state (thread sweep, state SHA-256).",
 "choiceOnThisMachine": 2,
 "note": "no clean batch-8 timing in this sweep: the rule rests on the measured points of the rule in force only (NOT MEASURED CLEANLY here)"
}
```

## Checks

- PASS: engine 5.35 found and identified (2e68f567199245a4 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58)
- PASS: engine 5.36 found and identified (5a3e3ca9760c913f c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227)
- PASS: every sweep run completed with the asked deals (80 runs)
- PASS: one state SHA-256 per engine and configuration across thread counts and repeats (5.35 shared: 1; 5.35 deal8: 1; 5.35 deal16: 1; 5.35 deal32: 1; 5.36 shared: 1; 5.36 deal8: 1; 5.36 deal16: 1; 5.36 deal32: 1)
- PASS: 5.36 states byte-identical to 5.35 (shared: true; deal8: true; deal16: true; deal32: true)
- PASS: checkpoint continuation (D/2 at 1 thread + resume to D at more threads) = uninterrupted state (5.35 shared: true; 5.35 deal8: true; 5.35 deal16: true; 5.35 deal32: true; 5.36 shared: true; 5.36 deal8: true; 5.36 deal16: true; 5.36 deal32: true)
- PASS: reference game: deal-stream states identical at 1 and 4 threads

## Not run

- nothing

Result: **PASS**. Work base removed: true.
