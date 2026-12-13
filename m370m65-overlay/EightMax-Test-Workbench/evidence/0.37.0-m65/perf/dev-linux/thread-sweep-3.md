# Thread sweep - EightMax Test Workbench 0.37.0 Milestone 6.5 (OFFLINE analysis)

Tool `tools/thread-sweep-0370m65.cjs`, created 2026-12-13T05:09:53.041Z. Machine: development machine (4 logical CPUs, shared with up to 4 other agents); 5.36 build 5a3e3ca9760c913f (sha c5d561b3...) - Intel(R) Xeon(R) Processor, 4 logical CPUs (4 physical cores listed), 16087 MiB RAM, linux 6.18.44-fc-v1607, Node v22.23.5.
Conditions at start: load 1.56, busy CPUs 1, other processes {"mwcli":2,"node":2,"eightmax":0}; at end: load 2.58, busy CPUs 1.78, other processes {"mwcli":2,"node":2,"eightmax":0}.

Timing rule: a timing taken with a 1-minute load average above 1.5 beyond the run's own threads (or with more than 1.5 CPUs busy with other work before it) is labelled under load and never used for a scaling claim or a recommendation; threads above the logical CPU count are OVERSUBSCRIBED and never used for a scaling claim.

No percentage of GTO is stated; these are timings, resource figures, state hashes and distances to a reference run.

## Engines

| engine | build | SHA-256 | source | status |
|---|---|---|---|---|
| 5.36 | 5a3e3ca9760c913f | `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` | --engine536 | used |

Spot: `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl` action 7 - BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament; 4 live seats; default menus; compact. Configurations: shared (`07aa001bd9171ef3...`), deal8 (`30948ac2eb74ca21...`), deal16 (`9d3e4e4ec704d771...`), deal32 (`726b8877e2d1c0af...`). Parameters: {"threads":[1,2,4,6,8],"batches":[8,16,32],"deals":200000,"repeats":2,"memMiB":2048,"threadChoice":"auto","refDeals":1000000,"game":"halfstreet-s050-r13","gameDeals":[50000,200000,800000],"fixedDeals":16000,"cooldownS":60,"refMemMiB":2048,"refSeed":7,"order":"threads <= 4 (all repeats) first, then 6,8 (OVERSUBSCRIBED)"}.

## Sweep (median of the repeats)

`max threads in an update` is mwcli's `threads` field: the most threads ANY single update used, not the threads the training used; `share at T` is the median share of the updates that ran at the requested thread count (threadChoice.updatesByThreads; shared stream: not applicable, one traversal thread). Other work: CPUs busy with other work before the run (after the cool-down) and during it (Linux: all busy CPU seconds minus the run's own).

| engine | config | threads | timing | runs ok | wall s | deals/s | speed-up | speed-up (clean) | sync overhead | CPU % | peak RSS MiB | table MiB | max threads in an update | share at T | updatesByThreads (first run) | state SHA-256 | load before / after | busy before / other work during | cool-down s | other mwcli/node before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.36 | deal16 | 1 | clean | 2/2 | 7.228 | 27947.5 | 1 | 1 | - | 99.14 | 489.75 | 448.068 | 1 | 1 | `{}` | `10960464c9f46819...` | 1.47,1.5 / 1.55,1.54 | 1,1 / 1.01,1.33 | 26,21 | 0/4 0/2 |
| 5.36 | deal16 | 2 | clean | 2/2 | 4.693 | 43,074 | 1.54 | 1.54 | 0.23 | 181.025 | 490.35 | 448.068 | 2 | 0.9974 | `{"1":32,"2":12468}` | `10960464c9f46819...` | 1.49,1.44 / 1.53,1.57 | 1,1 / 1,1 | 56,51 | 0/3 0/2 |
| 5.36 | deal16 | 4 | clean | 2/2 | 4.44 | 45241.5 | 1.628 | 1.628 | 0.593 | 179.92000000000002 | 491.4 | 448.068 | 4 | 0.0026 | `{"1":32,"2":12436,"4":32}` | `10960464c9f46819...` | 1.49,1.48 / 1.61,1.72 | 1,0.99 / 1.03,1.07 | 6,11 | 0/3 0/2 |
| 5.36 | deal16 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 3.816 | 53,175 | 1.894 | - | - | 241.495 | 492.35 | 448.068 | 6 | 0.003 | `{"2":35,"3":12433,"6":32}` | `10960464c9f46819...` | 1.48,1.48 / 1.68,1.68 | 0.99,1 / 1,1.09 | 16,16 | 0/3 1/3 |
| 5.36 | deal16 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 4.181 | 47993.5 | 1.729 | - | - | 178.32999999999998 | 493.20000000000005 | 448.068 | 8 | 0.0003 | `{"1":28,"2":12436,"4":32,"8":4}` | `10960464c9f46819...` | 1.49,1.48 / 1.61,1.61 | 1.01,1.01 / 0.99,0.99 | 16,21 | 0/3 1/3 |
| 5.36 | deal32 | 1 | clean | 2/2 | 7.609 | 26,400 | 1 | 1 | - | 99.02 | 496.4 | 454.524 | 1 | 1 | `{}` | `7162999fb4d97b82...` | 1.47,1.47 / 1.6,1.55 | 1,1 / 1.04,1 | 11,26 | 0/3 0/2 |
| 5.36 | deal32 | 2 | partly under load | 2/2 | 4.516 | 44,358 | 1.685 | 1.757 | 0.122 | 181.03500000000003 | 497.1 | 454.524 | 2 | 0.9962 | `{"1":24,"2":6226}` | `7162999fb4d97b82...` | 1.49,1.6 / 1.61,1.66 | 1.02,1.01 / 1.01,1.01 | 36,61 | 0/2 0/3 |
| 5.36 | deal32 | 4 | clean | 2/2 | 4.479 | 44,659 | 1.699 | 1.699 | 0.575 | 179.47500000000002 | 498.1 | 454.524 | 4 | 0.0038 | `{"1":24,"2":6202,"4":24}` | `7162999fb4d97b82...` | 1.47,1.47 / 1.47,1.59 | 1,1.02 / 1.12,1.08 | 16,21 | 0/2 0/3 |
| 5.36 | deal32 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 3.455 | 58,565 | 2.202 | - | - | 237.425 | 499.05 | 454.524 | 6 | 0.0038 | `{"1":4,"2":60,"3":6162,"6":24}` | `7162999fb4d97b82...` | 1.47,2.09 / 1.68,2.09 | 1,1.07 / 1,1 | 16,61 | 0/3 0/2 |
| 5.36 | deal32 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 4.402 | 45,675 | 1.728 | - | - | 179.86 | 499.9 | 454.524 | 8 | 0.0006 | `{"1":20,"2":6202,"4":24,"8":4}` | `7162999fb4d97b82...` | 1.48,1.47 / 1.44,1.7 | 1.02,1.02 / 1,1.01 | 16,51 | 0/3 0/2 |
| 5.36 | deal8 | 1 | clean | 2/2 | 6.893 | 29,220 | 1 | 1 | - | 98.525 | 488.9 | 447.353 | 1 | 1 | `{}` | `c35e5eab1a08815c...` | 1.47,1.47 / 1.56,1.55 | 1.09,0.99 / 1.01,1.01 | 11,11 | 1/2 0/2 |
| 5.36 | deal8 | 2 | clean | 2/2 | 4.526 | 44,271 | 1.523 | 1.523 | 0.239 | 180.2 | 489.5 | 447.353 | 2 | 0.9919 | `{"1":54,"2":24946}` | `c35e5eab1a08815c...` | 1.47,1.5 / 1.51,1.65 | 1.01,1.01 / 1.01,1.02 | 6,6 | 1/2 0/2 |
| 5.36 | deal8 | 4 | clean | 2/2 | 4.26 | 47,256 | 1.618 | 1.618 | 0.595 | 180.93 | 490.4 | 447.353 | 4 | 0.0018 | `{"1":56,"2":24900,"4":44}` | `c35e5eab1a08815c...` | 1.49,1.47 / 1.62,1.59 | 0.99,1 / 1.01,1.1 | 56,21 | 0/4 0/2 |
| 5.36 | deal8 | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 3.885 | 52,089 | 1.774 | - | - | 245.715 | 491.29999999999995 | 447.353 | 6 | 0.0018 | `{"1":23,"2":1920,"3":23017,"6":40}` | `c35e5eab1a08815c...` | 1.49,1.45 / 1.64,1.82 | 1.24,1 / 1.17,1 | 11,1 | 0/3 0/3 |
| 5.36 | deal8 | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 4.713 | 42,493 | 1.462 | - | - | 180.425 | 492.15 | 447.353 | 8 | 0.0002 | `{"1":46,"2":24906,"4":44,"8":4}` | `c35e5eab1a08815c...` | 1.49,1.45 / 1.62,1.58 | 0.99,1.02 / 1,0.95 | 16,36 | 0/3 1/2 |
| 5.36 | shared | 1 | clean | 2/2 | 6.901 | 29222.5 | 1 | 1 | - | 98.735 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.49,1.47 / 1.57,1.55 | 1,1.02 / 1,1.01 | 31,1 | 0/3 0/2 |
| 5.36 | shared | 2 | clean | 2/2 | 7.03 | 28607.5 | 0.982 | 0.982 | 0.509 | 98.53 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.48,1.47 / 1.52,1.92 | 1.01,1.09 / 1.02,1.04 | 6,11 | 0/3 0/2 |
| 5.36 | shared | 4 | clean | 2/2 | 6.94 | 28903.5 | 0.994 | 0.994 | 0.752 | 99.105 | 375.85 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.48,1.47 / 1.56,1.55 | 0.96,1.01 / 1,1 | 6,41 | 0/3 0/2 |
| 5.36 | shared | 6 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.071 | 28,285 | 0.976 | - | - | 98.77000000000001 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.47,1.44 / 1.55,1.45 | 1.01,1 / 1,1 | 6,1 | 0/3 0/3 |
| 5.36 | shared | 8 OVERSUBSCRIBED | OVERSUBSCRIBED | 2/2 | 7.224 | 27,721 | 0.955 | - | - | 98.9 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.5,1.45 / 1.58,1.45 | 1.01,1 / 1,1.01 | 6,1 | 0/3 0/3 |

## Reproducibility

- 5.36 shared: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal8: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal16: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal32: 1 distinct state(s) across thread counts and repeats -> identical

## Fixed thread choice (EIGHTMAX_THREAD_CHOICE=fixed: every update at the requested count; determinism only, no timing claim)

| engine | config | deals | threads | runs ok | distinct states | state SHA-256 | every update at T | mwcli threads |
|---|---|---|---|---|---|---|---|---|
| 5.36 | deal8 | 16,000 | 1,2,4,6,8 | 5/5 | 1 | `50755b35eb8e3991...` | true | 1,2,4,6,8 |
| 5.36 | deal16 | 16,000 | 1,2,4,6,8 | 5/5 | 1 | `05d29c0e40881035...` | true | 1,2,4,6,8 |
| 5.36 | deal32 | 16,000 | 1,2,4,6,8 | 5/5 | 1 | `db21a75e543a5eed...` | true | 1,2,4,6,8 |

## Checkpoint continuation

| engine | config | half deals @ threads | resumed @ threads | resumed state (auto) | uninterrupted state | identical (auto) | identical (fixed choice) |
|---|---|---|---|---|---|---|---|
| 5.36 | shared | 100000 @ 1 | 4 | `cd7b26b8d9653e88...` | `cd7b26b8d9653e88...` | true | - |
| 5.36 | deal8 | 100000 @ 1 | 4 | `c35e5eab1a08815c...` | `c35e5eab1a08815c...` | true | true |
| 5.36 | deal16 | 100000 @ 1 | 4 | `10960464c9f46819...` | `10960464c9f46819...` | true | true |
| 5.36 | deal32 | 100000 @ 1 | 4 | `7162999fb4d97b82...` | `7162999fb4d97b82...` | true | true |

Reference fit check: 5.36 limit 1178385 deals at 2048 MiB (memory benchmark) -> fits.

**Recomputed** 2026-12-13T05:37:39.217Z by `tools/thread-sweep-0370m65.cjs`: summaries, reproducibility, checks and the rule computed again from the recorded runs by this version of the tool (no engine run): the timings, hashes and conditions are the recorded ones.

## Quality (first-integration spot)

Reference: 5.36, shared stream, 1,000,000 deals, state `3c48b50221bbece6...`, 43.673038 s; aggregate BB strategy [0.7215123247721591,0.12664162429194656,0.06314656844187787,0.08869948249401317]; uniform-strategy distance 0.5929.

distance = reach-weighted mean total variation distance of the BB's average strategy (every hand of the range at node [2,0,0]) to the reference run; uniform strategy distance 0.5929; convergencePerSecond = (uniform distance - distance) / wall seconds at the fastest measured thread count (equal deals; the strategy does not depend on the thread count).

| config | distance at equal deals | fastest threads | fastest wall s (timing) | convergence per second | equal time: deals @ threads | equal time: wall s | equal time: distance |
|---|---|---|---|---|---|---|---|
| shared | 0.3334 | 1 | 6.901 (clean) | 0.0376 | 200,000 @ 1 | 6.900686 | 0.3334 |
| deal8 | 0.4345 | 4 | 4.26 (clean) | 0.0372 | 324,000 @ 4 | 7.592643 | 0.3534 |
| deal16 | 0.3632 | 4 | 4.44 (clean) | 0.0517 | 310,832 @ 4 | 7.285993 | 0.3135 |
| deal32 | 0.3808 | 4 | 4.479 (clean) | 0.0473 | 308,160 @ 4 | 7.44626 | 0.3227 |

## Reference game halfstreet-s050-r13 (exact-hu (exact best response, 2 seats, chip), 5.36)

exploitability = (gain of seat 0 + gain of seat 1) / 2 in bb from mwcli --gain exact-hu; deals per configuration at 1 thread; convergence per second = exploitability reduction per mwcli wall second between the smallest and the largest budget. Deal streams identical at 1 and 4 threads: true.

| config | deals | wall s | exploitability (bb) | convergence per second |
|---|---|---|---|---|
| shared | 50,000 | 0.020068 | 0.0144 | 0.055 |
| shared | 200,000 | 0.081653 | 0.0019 | 0.055 |
| shared | 800,000 | 0.208125 | 0.004 | 0.055 |
| deal8 | 50,000 | 0.01483 | 0.0172 | 0.0686 |
| deal8 | 200,000 | 0.057499 | 0.007 | 0.0686 |
| deal8 | 800,000 | 0.230325 | 0.0024 | 0.0686 |
| deal16 | 50,016 | 0.018519 | 0.012 | 0.0191 |
| deal16 | 200,000 | 0.071415 | 0.0087 | 0.0191 |
| deal16 | 800,000 | 0.207016 | 0.0084 | 0.0191 |
| deal32 | 49,984 | 0.012526 | 0.0169 | 0.0528 |
| deal32 | 200,000 | 0.05044 | 0.0065 | 0.0528 |
| deal32 | 800,000 | 0.262681 | 0.0037 | 0.0528 |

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
   "points": [
    {
     "threads": 2,
     "speedup": 1.523,
     "runs": 2,
     "shareAtRequested": 0.9919,
     "machine": "Intel(R) Xeon(R) Processor (4 logical), linux, 5.36",
     "loadEvidence": "clean by the timing rule of the sweep"
    }
   ],
   "allPoints": [
    {
     "threads": 2,
     "speedup": 1.523,
     "timing": "clean",
     "shareAtRequested": 0.9919
    },
    {
     "threads": 4,
     "speedup": 1.618,
     "timing": "clean",
     "shareAtRequested": 0.0018
    },
    {
     "threads": 6,
     "speedup": 1.774,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0018
    },
    {
     "threads": 8,
     "speedup": 1.462,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0002
    }
   ],
   "choice": 2,
   "predictionOnly": {
    "serialFraction": 0.3131976362442548,
    "serialFractionAllTimings": 0.516734121685648,
    "note": "Amdahl fit: a prediction, never used for the recommendation"
   }
  },
  "16": {
   "batchDeals": 16,
   "points": [
    {
     "threads": 2,
     "speedup": 1.54,
     "runs": 2,
     "shareAtRequested": 0.9974,
     "machine": "Intel(R) Xeon(R) Processor (4 logical), linux, 5.36",
     "loadEvidence": "clean by the timing rule of the sweep"
    }
   ],
   "allPoints": [
    {
     "threads": 2,
     "speedup": 1.54,
     "timing": "clean",
     "shareAtRequested": 0.9974
    },
    {
     "threads": 4,
     "speedup": 1.628,
     "timing": "clean",
     "shareAtRequested": 0.0026
    },
    {
     "threads": 6,
     "speedup": 1.894,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.003
    },
    {
     "threads": 8,
     "speedup": 1.729,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0003
    }
   ],
   "choice": 2,
   "predictionOnly": {
    "serialFraction": 0.2987012987012987,
    "serialFractionAllTimings": 0.4601215571102129,
    "note": "Amdahl fit: a prediction, never used for the recommendation"
   }
  },
  "32": {
   "batchDeals": 32,
   "points": [
    {
     "threads": 2,
     "speedup": 1.757,
     "runs": 1,
     "shareAtRequested": 0.9962,
     "machine": "Intel(R) Xeon(R) Processor (4 logical), linux, 5.36",
     "loadEvidence": "clean by the timing rule of the sweep"
    }
   ],
   "allPoints": [
    {
     "threads": 2,
     "speedup": 1.685,
     "timing": "partly under load",
     "shareAtRequested": 0.9962
    },
    {
     "threads": 4,
     "speedup": 1.699,
     "timing": "clean",
     "shareAtRequested": 0.0038
    },
    {
     "threads": 6,
     "speedup": 2.202,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0038
    },
    {
     "threads": 8,
     "speedup": 1.728,
     "timing": "OVERSUBSCRIBED",
     "shareAtRequested": 0.0006
    }
   ],
   "choice": 2,
   "predictionOnly": {
    "serialFraction": 0.13830392714854867,
    "serialFractionAllTimings": 0.4124044424811917,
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
 "cleanPoints": 1,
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
  },
  {
   "threads": 2,
   "speedup": 1.523,
   "runs": 2,
   "shareAtRequested": 0.9919,
   "machine": "Intel(R) Xeon(R) Processor (4 logical), linux, 5.36",
   "loadEvidence": "clean by the timing rule of the sweep"
  }
 ],
 "rejectedPoints": [
  {
   "batchDeals": 16,
   "threads": 4,
   "speedup": 1.628,
   "reason": "only 0.0026 of the updates ran at 4 threads (< 0.5)"
  },
  {
   "batchDeals": 32,
   "threads": 4,
   "speedup": 1.699,
   "reason": "only 0.0038 of the updates ran at 4 threads (< 0.5)"
  },
  {
   "batchDeals": 8,
   "threads": 4,
   "speedup": 1.618,
   "reason": "only 0.0018 of the updates ran at 4 threads (< 0.5)"
  }
 ],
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
   },
   {
    "threads": 2,
    "speedup": 1.523,
    "runs": 2,
    "shareAtRequested": 0.9919,
    "machine": "Intel(R) Xeon(R) Processor (4 logical), linux, 5.36",
    "loadEvidence": "clean by the timing rule of the sweep"
   }
  ],
  "memory": {
   "availableShare": 0.5,
   "maxMiB": 16384
  },
  "measuredOn": [
   "i7-13700F PC (24 logical, 16 GB), Windows, 5.35: 1 and 2 threads, one run each, no load evidence (Milestone 6.4 PC run)",
   "Xeon development machine (4 logical, Linux), 5.36: 1, 2 and 4 threads, 2 clean runs each; 4 threads ran on 2 (engine auto choice), so no 4-thread point (package M fix pass)",
   "Intel(R) Xeon(R) Processor (4 logical), linux, 5.36: 2 threads 1.523x (clean timings of this sweep)"
  ],
  "provisional": true,
  "confirmBy": "the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: tools/thread-sweep-0370m65.cjs --threads 1,2,4,6,8,12,16,24)"
 },
 "text": "Measured rule v2 (EightMax Test Workbench 0.37.0 M6.5 package M), advice only, never applied by the engine: threadsShared 1 (actionStreams shared trains on one traversal thread whatever the thread argument says: measured); threadsDeal = the thread count T <= min(logicalProcessors, batchDeals) with the highest MEASURED actionStreams deal speed-up S(T) at batchDeals 8, among the counts that shorten the longest per-thread share of a batch (1, 2, 3, 4, 8 for batchDeals 8) and keep S(T) / T >= 0.5; a larger T only when at least 3 % faster; a count never measured is never recommended; several measurements of one count: the lowest counts. Measured: 2 threads 1.641x (i7-13700F PC (24 logical), Windows, EightMax 5.35, 500,000 deals, 1 run(s) per count, load evidence: none (Windows: no load average; no busy-CPU sample in the 6.4 tool)); 2 threads 1.523x (Xeon development machine (4 logical), Linux, EightMax 5.36, 200,000 deals, 2 run(s) per count, load evidence: clean by the timing rule (load <= 1.5 after a cool-down, <= 1.5 CPUs busy with other work before and during; about 1 CPU of other work)); 2 threads 1.523x (Intel(R) Xeon(R) Processor (4 logical), linux, 5.36, 2 run(s) per count, load evidence: clean by the timing rule of the sweep) -> threadsDeal = min(2, logicalProcessors); batchDeals 8; memoryMiB min(availableMemoryMiB * 0.5, 16384). Provisional until the PC thread sweep (RUN-0370-MILESTONE6.5-TESTS.cmd choice T: tools/thread-sweep-0370m65.cjs --threads 1,2,4,6,8,12,16,24). Every recommended setting trains the same state at any thread count and resumes a checkpoint to the uninterrupted state (thread sweep, state SHA-256).",
 "choiceOnThisMachine": 2,
 "note": "the measured points of the rule in force (RULE.points) plus the clean batch-8 points of this sweep (not every useful thread count measured cleanly: provisional)"
}
```

## Checks

- PASS: engine 5.36 found and identified (5a3e3ca9760c913f c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227)
- PASS: every sweep run completed with the asked deals (40 runs)
- PASS: one state SHA-256 per engine and configuration across thread counts and repeats (5.36 shared: 1; 5.36 deal8: 1; 5.36 deal16: 1; 5.36 deal32: 1)
- PASS: fixed thread choice (every update at the requested count): one state per engine and configuration at every thread count (5.36 deal8 @1,2,4,6,8: 1 state(s), all updates at T true; 5.36 deal16 @1,2,4,6,8: 1 state(s), all updates at T true; 5.36 deal32 @1,2,4,6,8: 1 state(s), all updates at T true)
- PASS: checkpoint continuation (D/2 at 1 thread + resume to D at more threads) = uninterrupted state (5.36 shared: true; 5.36 deal8: true; 5.36 deal16: true; 5.36 deal32: true)
- PASS: reference game: deal-stream states identical at 1 and 4 threads

## Not run

- nothing

Result: **PASS**. Work base removed: true.
