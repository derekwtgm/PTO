# EightMax 5.37: the 16 heads-up cells B0 refused, round 2 (run 49859825018, build 7f6da16c6019e6a4, pinned gcc-13, 16 GB runner)

Results: eightmax-537-results/49859825018-hu-cells. Same inputs and limits as round 1 (HU-CELLS-5.37-ROUND-1.md); round 2 adds a
5.37-only solve for a cell that 5.36 refuses. 30 iterations per solve (memory measurement, not a converged solve).

| cell | 5.36 | 5.37 full layout | 5.37 compact layout |
|---|---|---|---|
| B:c8:100bb:flop:3bet:facing-bet | solved, peak 6845.0 MiB | solved, peak 6844.9 MiB, same solution | solved, peak 6598.8 MiB, same solution (as round 1) |
| B:t8:25bb:river:limped:facing-bet | REFUSED: storage 8363 MiB above 8192 | REFUSED: the same 8363 MiB | **solved**: peak 8086.1 MiB (estimate 8078.1, +0.1 %), exploitability 9.86 % after 30 iterations, 15.99 s per iteration at 2 threads |
| the other 14 | - | NOT RUN (compact estimate 8722.7 to 21863.9 MiB, above 8192) | NOT RUN |

So, of the 16 cells B0 refused (at the Workbench 6.5 heads-up limit of 6000 MiB), on a 16 GB machine with the limit at the
documented maximum 8192 MiB: 1 cell fits with either layout, 1 more fits only with the 5.37 compact layout (exact: same storage
rule, solution checked identical to 5.36 on the cell both could solve), and 14 do not fit. 9.86 % after 30 iterations is far from
converged (the quality threshold is 1 %); a converged solve would take hours at 2 threads. No solve here is a quality result.
