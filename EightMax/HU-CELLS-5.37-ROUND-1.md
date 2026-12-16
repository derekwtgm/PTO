# EightMax 5.37: the 16 heads-up cells B0 refused, round 1 (run 49851343674, build 7f6da16c6019e6a4, pinned gcc-13, 16 GB runner)

Results: eightmax-537-results/49851343674-hu-cells. Inputs: hu-cells-537/ (16 cfgs exported by the Workbench tool
tools/hu-cfg-export-0370m66.cjs from the B0 rows; SHA256SUMS.txt checked in the job: 16 OK). EIGHTMAX_MEMORY_MIB=8192 (the
documented maximum). 30 iterations per solve (a memory measurement, not a converged solve).

| cell | 5.37 compact estimate (MiB) | result |
|---|---:|---|
| B:c8:100bb:flop:3bet:facing-bet | 6591.7 | solved by 5.36 and 5.37: peak RSS 5.36 6844.8, 5.37 full 6844.7, compact 6598.8 MiB (saving 245.9 MiB, 3.59 %); estimate error -0.10 % (full), -0.11 % (compact); solution identical to 5.36 in both layouts; about 16 s per iteration at 2 threads |
| B:t8:25bb:river:limped:facing-bet | 8078.1 | 5.36 REFUSED (estimated storage 8363 MiB above 8192); the tool stopped there, so the 5.37 solve was NOT RUN in round 1 (round 2 solves it with 5.37 alone) |
| the other 14 cells | 8722.7 to 21863.9 | NOT RUN: compact estimate above 8192 MiB |

What this shows: the 5.37 compact layout saves 3.5-3.6 % of heads-up memory exactly (identical solutions), which is not enough
for 14 of the 16 cells on a 16 GB machine (they need 8.7 to 21.9 GB). Those cells can only be solved exactly with more memory;
in the Workbench they are refused or, as an opt-in, analysed with the labelled abstraction (result class approximate-abstracted,
reported separately). A converged solve of the one cell that fits would take hours at 2 threads (about 16 s per iteration).
