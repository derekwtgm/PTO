# Thread sweep - EightMax Test Workbench 0.37.0 Milestone 6.5 (OFFLINE analysis)

Tool `tools/thread-sweep-0370m65.cjs`, created 2026-12-13T04:23:28.475Z. Machine: development container (4 logical CPUs, shared) - second attempt for clean timings - Intel(R) Xeon(R) Processor, 4 logical CPUs (4 physical cores listed), 16087 MiB RAM, linux 6.18.44-fc-v1607, Node v22.23.5.
Conditions at start: load 1.66, busy CPUs 1, other processes {"mwcli":2,"node":0,"eightmax":0}; at end: load 1.93, busy CPUs 1, other processes {"mwcli":0,"node":2,"eightmax":0}.

Timing rule: a timing taken with a 1-minute load average above 1.5 beyond the run's own threads (or with more than 1.5 CPUs busy with other work before it) is labelled under load and never used for a scaling claim or a recommendation; threads above the logical CPU count are OVERSUBSCRIBED and never used for a scaling claim.

No percentage of GTO is stated; these are timings, resource figures, state hashes and distances to a reference run.

## Engines

| engine | build | SHA-256 | source | status |
|---|---|---|---|---|
| 5.36 | 5a3e3ca9760c913f | `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` | --engine536 | used |

Spot: `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl` action 7 - BB 5d5h facing a CO open to 2.5 BB, 25 BB, 8-max tournament; 4 live seats; default menus; compact. Configurations: shared (`07aa001bd9171ef3...`), deal8 (`30948ac2eb74ca21...`). Parameters: {"threads":[1,2,4],"batches":[8],"deals":200000,"repeats":3,"memMiB":2048,"threadChoice":"auto","refDeals":null,"game":"halfstreet-s050-r13","gameDeals":[50000]}.

## Sweep (median of the repeats)

`max threads in an update` is mwcli's `threads` field: the most threads ANY single update used, not the threads the training used; `share at T` is the median share of the updates that ran at the requested thread count (threadChoice.updatesByThreads; shared stream: not applicable, one traversal thread). Other work: CPUs busy with other work before the run (after the cool-down) and during it (Linux: all busy CPU seconds minus the run's own).

| engine | config | threads | timing | runs ok | wall s | deals/s | speed-up | speed-up (clean) | sync overhead | CPU % | peak RSS MiB | table MiB | max threads in an update | share at T | updatesByThreads (first run) | state SHA-256 | load before / after | busy before / other work during | cool-down s | other mwcli/node before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.36 | deal8 | 1 | under load | 3/3 | 6.689 | 29,900 | 1 | - | - | 99.02 | 488.9 | 447.353 | 1 | 1 | `{}` | `c35e5eab1a08815c...` | 1.72,1.68,1.91 / 1.68,1.79,1.92 | 0.95,1,1.02 / -,-,- | -,-,- | 1/0 1/0 0/2 |
| 5.36 | deal8 | 2 | under load | 3/3 | 4.089 | 48,910 | 1.636 | - | - | 177.66 | 489.5 | 447.353 | 2 | 0.9977 | `{"1":57,"2":24943}` | `c35e5eab1a08815c...` | 1.68,1.72,1.92 / 1.79,1.75,2.01 | 1.01,1.01,1 / -,-,- | -,-,- | 1/0 0/2 0/2 |
| 5.36 | deal8 | 4 | under load | 3/3 | 4.059 | 49,278 | 1.648 | - | - | 179.85 | 490.6 | 447.353 | 4 | 0.0018 | `{"1":105,"2":24804,"4":91}` | `c35e5eab1a08815c...` | 1.79,1.75,1.93 / 1.88,1.85,1.93 | 1,1.01,1.01 / -,-,- | -,-,- | 1/0 0/2 0/2 |
| 5.36 | shared | 1 | under load | 3/3 | 6.686 | 29,915 | 1 | - | - | 98.53 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.66,1.81,1.85 / 1.72,1.83,1.87 | 1.01,1.01,1.06 / -,-,- | -,-,- | 2/0 1/0 0/2 |
| 5.36 | shared | 2 | under load | 3/3 | 6.977 | 28,664 | 0.958 | - | - | 99 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.72,1.76,1.87 / 1.76,1.78,1.89 | 1,1,1.43 / -,-,- | -,-,- | 2/0 1/0 0/2 |
| 5.36 | shared | 4 | under load | 3/3 | 6.816 | 29,341 | 0.981 | - | - | 98.59 | 375.9 | 334.492 | 1 | - | `{}` | `cd7b26b8d9653e88...` | 1.76,1.72,1.89 / 1.72,1.74,1.91 | 0.99,1,1.29 / -,-,- | -,-,- | 2/0 1/0 0/3 |

## Reproducibility

- 5.36 shared: 1 distinct state(s) across thread counts and repeats -> identical
- 5.36 deal8: 1 distinct state(s) across thread counts and repeats -> identical

**Recomputed** 2026-12-13T05:37:39.173Z by `tools/thread-sweep-0370m65.cjs`: summaries, reproducibility, checks and the rule computed again from the recorded runs by this version of the tool (no engine run): the timings, hashes and conditions are the recorded ones.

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
     "speedup": 1.636,
     "timing": "under load",
     "shareAtRequested": 0.9977
    },
    {
     "threads": 4,
     "speedup": 1.648,
     "timing": "under load",
     "shareAtRequested": 0.0018
    }
   ],
   "choice": 1,
   "predictionOnly": {
    "serialFraction": null,
    "serialFractionAllTimings": 0.39780991909080793,
    "note": "Amdahl fit: a prediction, never used for the recommendation"
   }
  }
 },
 "distanceAtEqualDeals": {
  "8": null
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

- PASS: engine 5.36 found and identified (5a3e3ca9760c913f c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227)
- PASS: every sweep run completed with the asked deals (18 runs)
- PASS: one state SHA-256 per engine and configuration across thread counts and repeats (5.36 shared: 1; 5.36 deal8: 1)

## Not run

- quality (--no-quality)
- checkpoint continuation (--no-continuation)

Result: **PASS**. Work base removed: true.
