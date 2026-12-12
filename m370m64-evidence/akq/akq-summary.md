# AKQ river: exact best-response check of the native solver (EightMax 5.35)

Game: tests/fixtures/m64/akq-baseline.spec.json (2 players, river, board fixed, pot 10 bb, stacks 10 bb, one bet size). Seat 0 holds AA or QQ, seat 1 holds KK. Closed-form equilibrium: KK calls a bet half of the time.
Program: Linux build of the 5.35 source, mwcli SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58, build 2e68f567199245a4, 1 training thread, CPU. Gain: `mwcli --gain` with {"method":"exact"} (full best response of each seat, exact enumeration). Exploitability = nashConv / 2, in bb.

| training deals | train s | KK call frequency | nashConv (bb) | exploitability (bb) | % of the 10 bb pot |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 0.001 | 0.5614 | 0.703722 | 0.351861 | 3.519 % |
| 10,000 | 0.003 | 0.4992 | 0.032997 | 0.016499 | 0.165 % |
| 100,000 | 0.028 | 0.5090 | 0.086707 | 0.043354 | 0.434 % |
| 1,000,000 | 0.303 | 0.4996 | 0.005493 | 0.002746 | 0.027 % |
| 10,000,000 | 2.892 | 0.4995 | 0.008940 | 0.004470 | 0.045 % |

Reading: the solver approaches the known equilibrium (KK calls 0.4992, 0.5090, 0.4996 and 0.4995 of the time at 10,000 to 10,000,000 deals; the closed form is 0.5) and its exact exploitability falls from 0.35 bb at 1,000 deals to 0.003-0.005 bb (0.03-0.05 % of the pot) at 1,000,000-10,000,000 deals. The decrease is not monotone: external-sampling MCCFR is a sampling method, and the average strategy carries sampling noise. This is a check on a tiny game with a known answer; it says nothing about the accuracy of larger multiway spots (see the convergence study).
