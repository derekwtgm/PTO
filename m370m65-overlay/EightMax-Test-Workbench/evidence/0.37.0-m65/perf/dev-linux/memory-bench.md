# Memory benchmark - EightMax Test Workbench 0.37.0 Milestone 6.5 (OFFLINE analysis)

Tool `tools/memory-bench-0370m65.cjs`, 2026-12-13T03:57:46.898Z. Machine: development container (4 logical CPUs, shared) - Intel(R) Xeon(R) Processor, 4 logical CPUs, 16087 MiB RAM, linux. Load at start 3.06, at end 1.97. One thread per run.

| engine | build | SHA-256 |
|---|---|---|
| 5.35 | 2e68f567199245a4 | `28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58` |
| 5.36 | 5a3e3ca9760c913f | `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` |

Spots:
- fi: first-integration BB vs CO open 2.5, 4 live seats, preflop root, default menus, compact (spec `07aa001bd9171ef3...`)
- mw3flop: multiway-flop-raise action 10: 3 live seats, flop root, compact (src/solver-translate-536.js) (spec `8964c6dd155cfe7a...`); uniform ranges for every live seat (memory spot, not an analysis)

## RSS and table size against deals

| engine | spot | memory MiB | deals asked | result | deals reached | peak RSS MiB | table MiB | table peak bytes | committed bytes (5.36) | rows | state bytes | wall s | scoring share (GPU bound) | load before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.35 | fi | 2048 | 100,000 | completed | 100,000 | 259.9 | 171.165 | 288,299,648 | - | 1,548,008 | 90,840,117 | 3.282 | 0.005 | 3.06 |
| 5.35 | fi | 2048 | 250,000 | completed | 250,000 | 470.1 | 389.548 | 572,272,512 | - | 3,910,505 | 229,413,053 | 9.662 | 0.004 | 3.14 |
| 5.35 | fi | 2048 | 500,000 | completed | 500,000 | 859 | 740.108 | 1,140,218,208 | - | 7,447,111 | 437,177,588 | 20.746 | 0.004 | 3.27 |
| 5.35 | fi | 2048 | 1,000,000 | stopped at the memory limit | 731,132 | 1,312.2 | 1,157.469 | 1,660,697,952 | - | 10,632,932 | 624,898,799 | 31.371 | 0.004 | 3.6 |
| 5.36 | fi | 2048 | 100,000 | completed | 100,000 | 214.7 | 171.165 | 178,783,232 | 174,460,928 | 1,548,008 | 90,840,117 | 3.087 | 0.005 | 3.78 |
| 5.36 | fi | 2048 | 250,000 | completed | 250,000 | 438.7 | 389.548 | 417,203,200 | 412,880,896 | 3,910,505 | 229,413,053 | 8.944 | 0.004 | 3.72 |
| 5.36 | fi | 2048 | 500,000 | completed | 500,000 | 789.5 | 740.108 | 771,359,872 | 759,566,336 | 7,447,111 | 437,177,588 | 19.415 | 0.004 | 3.61 |
| 5.36 | fi | 2048 | 1,000,000 | completed | 1,000,000 | 1,468.4 | 1,421.927 | 1,527,514,112 | 1,518,866,432 | 14,384,778 | 846,208,395 | 43.147 | 0.004 | 3.32 |
| 5.36 | fi | 2048 | 2,000,000 | stopped at the memory limit | 1,178,385 | 1,635.8 | 1,590.092 | 1,659,700,736 | 1,651,052,544 | 16,777,208 | 987,206,195 | 53.563 | 0.004 | 2.57 |
| 5.35 | mw3flop | 2048 | 100,000 | completed | 100,000 | 226.7 | 152.135 | 252,328,640 | - | 1,481,870 | 81,446,161 | 5.786 | 0.003 | 1.78 |
| 5.35 | mw3flop | 2048 | 250,000 | completed | 250,000 | 409.1 | 279.221 | 502,492,640 | - | 2,635,978 | 144,586,191 | 15.246 | 0.002 | 1.8 |
| 5.35 | mw3flop | 2048 | 500,000 | completed | 500,000 | 439.4 | 364.124 | 502,492,640 | - | 3,880,593 | 212,382,334 | 34.63 | 0.002 | 1.84 |
| 5.35 | mw3flop | 2048 | 1,000,000 | completed | 1,000,000 | 741.9 | 570.935 | 1,002,820,576 | - | 5,511,995 | 300,859,502 | 81.761 | 0.002 | 1.89 |
| 5.35 | mw3flop | 2048 | 2,000,000 | completed | 2,000,000 | 791.1 | 716.092 | 1,002,820,576 | - | 7,661,169 | 416,699,709 | 157.559 | 0.002 | 1.89 |
| 5.36 | mw3flop | 2048 | 100,000 | completed | 100,000 | 193.7 | 152.135 | 163,317,248 | 161,157,120 | 1,481,870 | 81,446,161 | 4.844 | 0.003 | 1.8 |
| 5.36 | mw3flop | 2048 | 250,000 | completed | 250,000 | 320.8 | 279.221 | 299,763,200 | 297,603,072 | 2,635,978 | 144,586,191 | 13.933 | 0.003 | 1.81 |
| 5.36 | mw3flop | 2048 | 500,000 | completed | 500,000 | 405.7 | 364.124 | 396,625,408 | 394,465,280 | 3,880,593 | 212,382,334 | 31.179 | 0.002 | 1.86 |
| 5.36 | mw3flop | 2048 | 1,000,000 | completed | 1,000,000 | 612.6 | 570.935 | 618,595,840 | 616,435,712 | 5,511,995 | 300,859,502 | 73.2 | 0.002 | 1.92 |
| 5.36 | mw3flop | 2048 | 2,000,000 | completed | 2,000,000 | 757.5 | 716.092 | 790,955,520 | 788,795,392 | 7,661,169 | 416,699,709 | 162.979 | 0.002 | 1.9 |

## The limit (deals asked: 10,000,000)

| engine | spot | memory MiB | deals asked | result | deals reached | peak RSS MiB | table MiB | table peak bytes | committed bytes (5.36) | rows | state bytes | wall s | scoring share (GPU bound) | load before |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5.35 | fi | 2048 | 10,000,000 | stopped at the memory limit | 731,132 | 1,312.4 | 1,157.469 | 1,660,697,952 | - | 10,632,932 | 624,898,799 | 30.023 | 0.004 | 2 |
| 5.36 | fi | 2048 | 10,000,000 | stopped at the memory limit | 1,178,385 | 1,636.2 | 1,590.092 | 1,659,700,736 | 1,651,052,544 | 16,777,208 | 987,206,195 | 51.514 | 0.004 | 1.92 |

**Recomputed** 2026-12-13T05:06:54.571Z by `tools/memory-bench-0370m65.cjs`: checks computed again from the recorded rows by this version of the tool (no engine run): the measurements are the recorded ones.

## Heads-up DCFR: --hu-estimate against the measured peak

| spot | cfg SHA-256 | nodes | estimate memMB | process floor MiB | memoryMiB | result | iterations | peak RSS MiB | peak - estimate MiB | comparison | seconds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| flop | `c39073d0b69804c6...` | 606,714 | 2,568 | 49.3 | 2048 | refused by the engine before allocating (estimate 2568 MiB > memoryMiB 2048) | - | - | - | NOT a comparison: refused before allocating (estimate above the budget): measured peak NOT RUN | - |
| turn | `ba69091a9d8f1b81...` | 1,893 | 16 | 27.4 | 2048 | solved 2 iteration(s) | 2 | 27.4 | 11.4 | NOT a comparison: estimate 16 MiB below 4 x the process floor 27.4 MiB: the peak is the floor, not the solve (NOT a comparison) | 0.049 |
| river | `94078680bbde1c9e...` | 21 | 0.4 | 27.4 | 2048 | solved 2 iteration(s) | 2 | 27.4 | 27 | NOT a comparison: estimate 0.4 MiB below 4 x the process floor 27.4 MiB: the peak is the floor, not the solve (NOT a comparison) | 0.001 |

## Checks

- PASS: engine 5.35 found
- PASS: engine 5.36 found
- PASS: every MCCFR run gave a result (completed, or stopped at the memory limit)
- PASS: limit run 5.35 fi 2048 MiB: stopped at the memory limit, or completed every deal asked (limit 731132 deals)
- PASS: limit run 5.36 fi 2048 MiB: stopped at the memory limit, or completed every deal asked (limit 1178385 deals)
- PASS: heads-up DCFR (functional): every spot solved within its budget or refused before allocating
- NOT RUN: heads-up DCFR: --hu-estimate against a measured peak above the process floor (NOT RUN: flop - refused before allocating (estimate above the budget): measured peak NOT RUN; turn - estimate 16 MiB below 4 x the process floor 27.4 MiB: the peak is the floor, not the solve (NOT a comparison); river - estimate 0.4 MiB below 4 x the process floor 27.4 MiB: the peak is the floor, not the solve (NOT a comparison))
- PASS: 5.36 state = 5.35 state wherever both completed (8 pairs)

## Not run

- 5.35 fi 2000000 deals at 2048 MiB: the 1000000-deal run already stopped at the limit (731132 deals)
- limit runs for mw3flop: not asked (--limit-spots fi)
- hu flop: measured peak NOT RUN at memoryMiB 2048 (the estimate is above it)

Result: **NOT RUN**.
