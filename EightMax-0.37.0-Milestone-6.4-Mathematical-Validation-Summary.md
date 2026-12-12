# EightMax Test Workbench 0.37.0, Milestone 6.4: mathematical validation summary

This summary keeps two questions apart, as the milestone requires:

- **Integration accuracy**: does the Workbench pass the recorded situation to the solver correctly, and does it show exactly what the
  solver returned? This can be proven bit for bit, and it was.
- **Solver accuracy**: how close is the solver's answer to an equilibrium of the game? It was measured where an exact answer exists (a
  small game) and observed as a convergence trend where it does not (the multiway spot). **No GTO accuracy is claimed** for any multiway
  result. Every result carries `gtoClaim: false` and `accuracyVerified: false`.

Labels: **VERIFIED** = run, with the machine named. Machines: **Linux dev** (Milestone 6.4 container, Intel Xeon, 4 logical CPUs) and
**Windows CI** (GitHub Actions windows-latest, Windows Server 2025, 4 logical CPUs, 16 GiB, no GPU; the CPU model varies by run: AMD EPYC
7763, AMD EPYC 9V74 and Intel Xeon Platinum 8573C were seen). Evidence files are in `m370m64-evidence/` on this branch.

## A. Integration accuracy (Workbench vs solver)

| Check | Result | Where |
|---|---|---|
| Reconstruction of the P3 decision: 19 facts written down by hand before the run (seats, positions, cards, stacks, blinds, antes, opening pot 2.3 BB, history, pot 4.8 BB, to call 1.5 BB, effective stack 24.9 BB, legal actions, raise range 4.0 - 24.9 BB) | 19/19 identical | VERIFIED Linux dev and Windows CI |
| Reconstruction cross-checks over 300 recorded hands, 7 recording configurations in 4 formats (8-max and 6-max tournament, BB ante, ICM session, 8-max cash with straddle and rake, 6-max cash with rake, 5 BB stacks) | 4,291 decision points, 0 mismatches, 0 replay failures | VERIFIED Linux dev (`tests/hand-replay-0370m64.test.cjs`, which asserts 0 mismatches and more than 4,000 points; the exact count is in `hand-replay/decision-point-count.json`); the test also passes on Windows CI (rounds 7 and 8) |
| Independent re-derivation of the recorded hand (separate scripts, no Workbench code) | the 154 pre-action values (14 actions x 11 fields) identical; posts, positions, awards and final stacks also checked, no difference | VERIFIED Linux dev (`independent-reproduction/derive.py`) |
| Translation: Workbench JavaScript spec vs the shipped Python reference (`tools/standalone-spec-0370m64.py`) | canonically identical (`5b5ee537...`); the bytes differ only in number formatting (Python writes 1.0 where JavaScript writes 1) | VERIFIED Linux dev and Windows CI |
| Translation: Workbench spec vs an independently written spec (`independent-reproduction/make_spec.py`) | differs only in the order of the preflop bet list (canonical `457b8124...` vs `5b5ee537...`); the trained state is the same (`f69a794b...`, `run-mine/state-sha256.txt`) and the node output is byte-identical (`3bec7cce...`); written in the Workbench's order it is canonically identical | VERIFIED Linux dev |
| Workbench path vs solver started on its own, same settings and seeds (500,000 deals): state, node request, node output, frequency bits, EV bits, standard errors, fallback shares | 23/23 identical | VERIFIED Linux dev; Windows CI identical apart from the CRLF line ending of the node output |
| Windows `mwcli.exe` vs Linux build of the same 5.35 source | identical states, strategies and EV bits on 4 specs (AKQ, ICM BB call, CO-open/BB-defend 100,000 deals, first integration 500,000 deals) | VERIFIED Windows CI runs 48902124622, 48902365581, 48919754689 |
| Repeating the same analysis 10 times | identical spec, state, node output, EV request, EV bits and frequencies every time | VERIFIED Linux dev (performance report section 5) |
| Shown numbers = solver numbers | every shown EV must equal its recorded IEEE-754 bits; `verify-result --recompute` re-runs the solver and compares | VERIFIED Linux dev (`tests/solver-analysis-result-0370m64.test.cjs`, `tests/analyzer-0370m64.test.cjs`, real mwcli); the committed Linux result recomputed on Windows CI in round 8 |
| Chart path: Workbench lookup vs an independent lookup script (`bb_vs_open.js`, written for the 6.4 coverage study; it loads the same pinned 5.35 chart libraries), BB vs CO open to 2.0 BB | 169/169 classes equal (max difference 4.8e-7 = the script's 6-decimal rounding) | VERIFIED Linux dev and Windows CI |
| Legality of every returned action (decision validator) | 0 illegal recommendations in 134 native coverage runs and in all committed results | VERIFIED Linux dev |

Conclusion A: the integration passes the recorded situation exactly and shows exactly what the solver computed. No difference was found
that is not explained by an output formatting detail (line ending, number formatting, bet-list order, timing fields) or by the last-place
rounding of the solver's inference statistics (`multipleComparisons`, `bounded`), which use the C maths library and can differ between
machines (the Linux CI runner printed a Holm p-value of 0.006107846109778493 where the committed output has ...494; such differences
are listed, never hidden, and allowed only in those two fields, up to a relative 1e-12).

## B. Solver accuracy where the exact answer is known (AKQ river game)

Game: `tests/fixtures/m64/akq-baseline.spec.json`. Two players on the river, pot 10 BB, one bet size; seat 0 holds AA or QQ, seat 1
holds KK. In the closed-form equilibrium KK calls a bet half of the time. Exploitability = nashConv / 2, from `mwcli --gain` with exact
best responses (full enumeration). VERIFIED Linux dev, Linux build of the 5.35 source, 1 thread.

| Training deals | Train time | KK call frequency | Exact exploitability (BB) | % of the pot |
|---:|---:|---:|---:|---:|
| 1,000 | 0.001 s | 0.5614 | 0.351861 | 3.519 % |
| 10,000 | 0.003 s | 0.4992 | 0.016499 | 0.165 % |
| 100,000 | 0.028 s | 0.5090 | 0.043354 | 0.434 % |
| 1,000,000 | 0.303 s | 0.4996 | 0.002746 | 0.027 % |
| 10,000,000 | 2.892 s | 0.4995 | 0.004470 | 0.045 % |

Reading: on this small game the solver reaches the known answer to within about 0.03 - 0.05 % of the pot. The decrease is not
monotone, because external-sampling MCCFR carries sampling noise in its average strategy. This validates the engine's mathematics on a
game with a known answer. **It says nothing about the accuracy of large multiway trees.**

## C. Solver accuracy where no exact answer is known (the P3 multiway spot)

BB facing a CO open, 8-max tournament, 25 BB; 4 live seats; compact abstraction. Each budget resumes the previous state. These runs used
the default shared action stream, so they trained on **one** thread although 2 were requested. VERIFIED Linux dev.

Hero range (BB) action distribution and the hero combo 5d5h, default menus, open to 2.5 BB:

| Deals | Range fold / call / raise / all-in | Range L1 to previous | 5d5h fold / call / raise / all-in | Sampled BB best-response gain (s.e.) | Max EV fallback share |
|---:|---|---:|---|---|---:|
| 100,000 | .432 / .218 / .123 / .227 | - | .09 / .17 / .21 / .53 | +0.0426 (0.0097) | 0.687 |
| 300,000 | .565 / .167 / .090 / .178 | 0.266 | .01 / .01 / .69 / .29 | +0.0206 (0.0082) | 0.561 |
| 1,000,000 | .716 / .135 / .052 / .096 | 0.302 | .00 / .34 / .26 / .41 | -0.0080 (0.0074) | 0.438 |
| 2,000,000 | .750 / .113 / .053 / .083 | 0.069 | .00 / .58 / .12 / .30 | -0.0001 (0.0082) | 0.416 |

The same spot with light menus at 10,000,000 deals: range .730 / .118 / .042 / .110, 5d5h .00 / .23 / .12 / .65, max fallback 0.171.
With the open to 2.0 BB (single raise size), at 10,000,000 deals: range .618 / .238 / .064 / .080, and it is still moving (L1 0.196
against 3,000,000 deals).

Reading:
- The range distribution settles slowly. For the default menus it moves by L1 0.27 and 0.30 per step up to 1,000,000 deals and 0.07
  from 1,000,000 to 2,000,000. Across all four studies the steps are 0.11 - 0.42 up to 1,000,000 deals and 0.03 - 0.20 after.
- **Single-combo strategies** keep moving even at 10,000,000 deals: the mean per-combo L1 over the BB range between 3,000,000 and
  10,000,000 deals is 0.22 - 0.33, and the hero combo 5d5h moved by L1 0.07 (light menus), 0.36 (2.0 BB open) and 0.53 (2.5 BB open,
  single size). A single hand's
  mixed strategy at these budgets is therefore a sample, not a converged answer. This is why the P3 result is reported as "a
  budget-dependent sample of the engine's model".
- The sampled best-response gain (it is not an exploitability bound) approaches zero, but its standard error is of the same size.
- EV fallback (EV mass routed through states with no stored strategy) falls from 69 % to 42 % (default menus, 100,000 to 2,000,000
  deals) and is 8 - 17 % at 10,000,000 deals in the other studies, but does not vanish. The Workbench reports
  it with every EV (`influence`, `maxFallbackShare`).
- **No accuracy figure can be given for this spot.** The solver's own documents say the multiway engine is not certified for more than
  two seats.

## D. Native solver vs precomputed chart

For the 2.0 BB open, the pinned 5.18 chart gives the BB range fold .368, call .502, 3-bet to 7 .000, all-in .131 (reach-weighted over
the whole range). The comparable native study (open to 2.0 BB, 10,000,000 deals) gives fold .618, call .238, raise .064, all-in .080.
The two are different models: the chart is a preflop solution with an equity-realisation estimate for later streets and at most 3
players in a pot, and the native tree plays every street with 4 live seats. Their disagreement is expected and is **not** evidence that
either is wrong. The Workbench never substitutes one for the other: a chart answers only its exact spot, and an approximation is shown
only when explicitly requested and labelled.

## E. Safeguards that keep results honest

These are tested rules, not claims about accuracy:
- An untrained row is never shown as a strategy. This covers a missing row (`no-strategy-row`) and an exactly uniform average
  (`strategy-not-trained`), which is the engine's starting strategy.
- A chart class the chart never reaches is refused; its stored default would otherwise read as 100 % fold.
- A training that hits the memory table limit (`solver-training-incomplete`) is never shown as a result.
- An EV that is incomplete or partial is withheld. The frequencies are then shown without EVs, with a warning.
- Imported native results are shown as `STRUCTURE VERIFIED - solver numbers NOT verified` until `verify-result --recompute` re-runs the
  solver; imported chart results are re-verified by repeating the lookup bit for bit.

## F. What would be needed for an accuracy claim (not done)

- An exploitability measure for the multiway native tree. For more than 2 seats the solver gives no exploitability figure. Its exact
  best response (`nashConv`) is defined for any seat count but cannot enumerate a full-range 4-seat preflop-to-river tree in practice, so
  only the sampled one-shot gain (a lower bound, not an exploitability bound) was available.
- Budgets of 10M+ deals per spot with memory above 2 GiB (the user's PC has 16 GB, 15.8 GiB), and repeated seeds to estimate the spread.
- An external reference solver for the same abstraction.
