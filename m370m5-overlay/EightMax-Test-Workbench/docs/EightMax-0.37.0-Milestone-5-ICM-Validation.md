# EightMax Test Workbench 0.37.0 Milestone 5: ICM validation

The offline ICM calculator (`src/icm.js`) computes each player's expected share of a **simulated** prize pool using the Malmuth-Harville model.

**It is analysis only.**

- Nothing that deals, decides, tracks hands, captures the screen or sends input uses it. A test checks this (section 5).
- It is not connected to any solver.
- The simulator's players decide with the scripted test policy, or the person playing, without ICM.

## 1. The model

The probability that a player finishes **first** is their chips divided by all the chips in play.

Given the players already placed, the probability that a player takes the **next** place is their share of the chips of the players not yet placed.

A player's **ICM equity** is the sum, over places *k*, of P(the player finishes *k*-th) × prize(*k*).

- Players without chips get nothing from the places still to be decided.
- Prizes beyond the listed places are 0.

The calculator keeps two kinds of quantity apart:

| quantity | unit | meaning |
|---|---|---|
| chip EV | chips | the stack itself, which a chip-EV decision maximises |
| chip share | ratio | stack / total chips |
| chip-proportional money | simulated units | chip share × the money still to be paid; equal to ICM only for winner-takes-all |
| ICM equity | simulated units | the Malmuth-Harville expected prize |
| ICM share | ratio | ICM equity / the money still to be paid |

## 2. How it was checked

The results come from three implementations, written separately:

1. **`src/icm.js` `equities`.** Floating point, an exact dynamic programme over the subsets of players not yet placed. It supports up to 16 players. This is what the dashboard uses.
2. **`src/icm.js` `orderEquities`.** A plainly written recursion over every finishing order, up to 8 players. It is used only to cross-check (1).
3. **`tools/icm-reference-0370m5.py`.** Exact rational arithmetic (Python `fractions`), recursion over finishing orders. It writes `examples/icm/icm-reference-0370m5.json`. `--check` confirms the file matches a fresh computation; it did in this release.

The closed-form cases in section 3 were also worked by hand.

## 3. Reference cases

The equities below are rounded to four decimals. The exact fractions are in the JSON file.

The two difference columns are the largest absolute difference from the exact value: one for the dynamic programme, one for the enumeration.

| case | stacks | prizes | exact equities | DP | enumeration |
|---|---|---|---|---|---|
| three players, 50/30/20 | 5000 / 3000 / 2000 | 50 / 30 / 20 | 38.3929 / 32.7500 / 28.8571 | 0 | 7.1e-15 |
| heads-up, winner takes all | 3 / 1 | 100 | 75 / 25 | 0 | 0 |
| heads-up, two prizes | 7000 / 3000 | 65 / 35 | 56 / 44 | 0 | 0 |
| equal stacks, four players, three prizes | 2500 × 4 | 50 / 30 / 20 | 25 each | 7.1e-15 | 7.1e-15 |
| bubble: four players, three paid | 4000 / 3000 / 2000 / 1000 | 500 / 300 / 200 | 336.0317 / 294.8810 / 235.8730 / 133.2143 | 5.7e-14 | 0 |
| final table: six players, three paid | 6200 / 4100 / 3300 / 2500 / 1500 / 400 | 500 / 300 / 200 | 294.1296 / 228.2843 / 195.1053 / 155.8054 / 98.9017 / 27.7738 | 2.8e-14 | 8.5e-14 |
| eight-max, four paid, one short stack | 9000 / 5000 / 4000 / 3500 / 3000 / 2500 / 2000 / 1000 | 400 / 300 / 200 / 100 | 240.4037 / 166.7420 / 140.9749 / 126.6819 / 111.4076 / 95.1523 / 77.9318 / 40.7058 | 2.8e-14 | 2.6e-13 |
| short-handed with eliminated seats | 0 / 4000 / 0 / 3000 / 3000 | 60 / 40 | 0 / 37.7143 / 0 / 31.1429 / 31.1429 | 7.1e-15 | 0 |
| winner takes all equals chip share | 1200 / 800 / 500 / 300 / 200 | 1000 | 400 / 266.6667 / 166.6667 / 100 / 66.6667 | 0 | 0 |
| custom 55.5 / 30 / 14.5 % of 777 | 3000 / 3000 / 2000 / 1000 / 1000 / 500 | 432 / 233 / 112 | 206.6712 / 206.6712 / 153.2760 / 83.5536 / 83.5536 / 43.2745 | 2.8e-14 | 8.5e-14 |
| tiny stack | 10000 / 10000 / 1 | 70 / 30 | 49.9968 / 49.9968 / 0.0065 | 8.7e-19 | 8.7e-19 |
| all prizes equal | 5000 / 1000 / 1000 | 100 / 100 / 100 | 100 each | 0 | 1.4e-14 |

**Largest difference over all cases:** 5.7 × 10⁻¹⁴. The test allows 10⁻⁹ of the prize pool.

### Worked by hand

**Three players, 5000 / 3000 / 2000, prizes 50 / 30 / 20.**

- P(1st) = 0.5 / 0.3 / 0.2.
- P(A 2nd) = 0.3 × 5/7 + 0.2 × 5/8 = 0.33929.
- A's equity = 0.5 × 50 + 0.33929 × 30 + (1 − 0.5 − 0.33929) × 20 = **38.3929**, that is 1075/28.

**Heads-up.** Equity = prize(2) + chip share × (prize(1) − prize(2)). For 7000 / 3000 with 65 / 35: 35 + 0.7 × 30 = **56**.

**Winner takes all.** Equity = chip share × prize, so ICM equals chip-proportional money.

**Equal stacks.** Every player has the same equity.

## 4. Properties on 400 random tables

These were checked on 2 to 8 players, with random stacks (some 0) and random non-increasing prizes:

- the dynamic programme equals the enumeration (within 10⁻⁷);
- the equities add up to the money paid to the places that players with chips can take;
- more chips never mean less equity;
- a player with no chips has 0;
- each player's place probabilities add up to 1, and so does each place's.

Invalid input is refused with a code:

- an empty table, all stacks 0, or a negative stack: `invalid-stacks`;
- more than 16 players: `invalid-stacks`;
- prizes that increase from one place to the next: `invalid-prizes`;
- more than 8 players for the enumeration: `too-many-players`.

## 5. Isolation

`tests/icm-0370m5.test.cjs` checks that:

- no module in `src/` refers to the calculator, except `icm.js` itself and the dashboard panel `tournament-ui.js`;
- no tool refers to it, except the Milestone 5 test runner, which only checks that the module is present and flagged analysis-only;
- `icm.js` has no `require`, network, process or storage access;
- the scripted test policy contains nothing about ICM or equity.

The report object says `analyticalOnly: true` and `connectedToGameplay: false`.

The compatibility table (`src/engine-compat.js`) lists ICM as represented but **not played**.

The old EightMax 5.1 library `vendor/eightmax-5.1/lib_icm.js`, part of the embedded solver bundle, is unchanged and unrelated to this calculator.

## 6. The dashboard

`tests/tournament-ui-0370m5.test.cjs` opens `START.html` in Chromium and enters 5000 / 3000 / 1500 / 500 with prizes 500 / 300 / 200. It checks that every row shows the equity `src/icm.js` computes, to 0.01, with no page error and no network request.
