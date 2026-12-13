# Coverage - EightMax Test Workbench 0.37.0 Milestone 6.5 (package C)

Package C of Milestone 6.5 (design `m65-design.md` sections 0, 3 and 7). It has three tools and one change to the analysis:

- `tools/coverage-matrix-0370m65.cjs`: the static coverage matrix. Nothing is trained.
- `tools/solver-coverage-0370m65.cjs`: the 134-cell native sample of 6.4, re-run with the 6.5 routing.
- `tools/decisions62-0370m65.cjs`: the 62-decision study. It has budget ladders, preflop roots vs postflop roots, shards, resume, and the 731,132-deal limit check.
- `analysis/linked-analyzer.cjs`: the result now carries the `analysis/quality.cjs` one-run checks and quality class (review finding Q-4).

Rules (design 0.3):

- Every number below names the file it comes from.
- Anything not run is marked NOT RUN.
- No GTO percentage is stated. Every result keeps `gtoClaim:false` and `accuracyVerified:false`.
- `exact` in the static matrix is a SUPPORT class: the exact recorded line can be solved natively. It is NOT the result class `exact` of design 0.3 item 2 (closed form or exact best response). A trained strategy is still an approximation of the solved model, and the quality checks classify it after training. Section 1.3 also gives the class the default Workbench path returns (fix pass C-R6).

Fix pass (review findings C-R1 to C-R11, 2026-12-13): the changes are listed in section 8. Sections 1.3, 1.4, 2.2, 2.3, 3.1, 3.3 to 3.5, 4, 5 and 6 were updated, and sections 2.4 and 3.5.1 are new; their numbers come from the fix-pass runs named there.

Engine used for every run of this package:

- program: EightMax 5.36 Linux `mwcli`, build `ef359583d4288fdc`, SHA-256 `8f45f9d3d63ff4ed90814a335311ed313f808e53c0e6088a03c04c1834846e8c`
- source: a copy of `<dev>/em536/src/build/linux/mwcli` taken at the start of the package (scratch `C/eng/mwcli536-ef359583`, with its `.sha256` and `capabilities-536.json`)
- the 5.35 Linux `mwcli` for the limit check: build `2e68f567199245a4`, SHA-256 `28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58`
- machine: shared 4-CPU Linux machine (Intel Xeon), up to 4 agents at once. Solver threads are 1 and the memory argument is at most 2048 MiB.

The 5.36 build `ef359583d4288fdc` lists no `huSolver` capability (`tests/fixtures/m65/coverage/capabilities-5.36-ef359583d4288fdc.json`), so every hu-dcfr row of the runs below is NOT RUN. Each tool has a flag (`--run-hu`) that runs those rows when the engine lists the capability; the flag checks it through the engine manager and never assumes it. The `--run-hu` path is tested with the fake engine `fake-hu.sh`, which lists `huSolver` (fix pass C-R9; section 5). A later 5.36 build with the S2 verbs exists (`5a3e3ca9760c913f`, copied to scratch `C/eng/mwcli536-5a3e3ca9` with SHA-256 `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227`; its `--capabilities` lists `huSolver` with the four `--hu-*` verbs). In the fix pass the 50 HU cells were run on it (section 2.4): 2 usable at the 6.4 settings and 2 more at 2048 MiB; 42 are refused by the DCFR memory estimate at 1024 MiB, 40 of them above 2048 MiB. The 220 hu-dcfr study entries were NOT RUN (section 6).

## 1. Static coverage matrix

### 1.1 Method

- **Cells.** Every cell is a hand played on the real, unmodified simulator table (`tools/record-hands-0370m64.cjs runScenario`). The seed comes from the cell id, so the same input gives the same record. Each hand is then:
  - reconstructed with `src/hand-replay.js decisionPoint`, with all 8 cross-check fields true;
  - replayed in full;
  - classified without training.
- **Engine facts.** They come from the recorded 5.36 `--capabilities`: `--capabilities FILE`, `--legacy-535` (the built-in 5.35 profile) or `--engine` (the engine manager).
- **Routes and refusals.** They come from `src/solver-translate-536.js`.
  - A postflop cell is translated at its own street with explicit uniform ranges. This asks whether the line can be expressed at all; the ranges of a real analysis come from the linked stages.
  - The whole linked chain is checked: stage 0 is the preflop study of the last preflop decision (`src/solver-translate-535.js`), plus every intermediate street.
- **Engine checks on top of the translator.** Capability checks the translator does not make are applied: seats, spec protocol, `icmMaxPlayers` and `cash.straddleBB`.
- **Charts.** `analysis/chart-source.cjs` supplies exact charts and the opt-in chart approximation.

Support classes (each cell has exactly one; they are reported separately). They say whether and how the recorded line can be answered; they are NOT the result classes of design 0.3 item 2:

| class | meaning |
|---|---|
| exact | the engine can solve the exact recorded line on a supported route (`exactBy`: native and/or precomputed). A training follows; it is not the design's result class `exact` (closed form / exact best response) |
| precomputed | not exact natively, but an exact chart matches |
| approximate | only an explicit, labelled opt-in answers: the heads-up MCCFR fallback (`huFallback 'mw-mccfr'`, labelled `mw-route-for-heads-up`) or the chart approximation (`allowApproximation`, with the mapping listed) |
| unsupported | none of these; the refusal code, reason and code location are listed |

Per cell, the matrix also reports:

- the 6.4 static class: `translate535`, a preflop root for every street, as `tools/solver-coverage-0370m64.cjs` classified it;
- the translation with a DCFR engine: what the hu-dcfr route would translate to if `capabilities.huSolver` were present. This is labelled "static, engine verb not available".
- the line under a wider size menu than 6.4 (`WIDE_MENUS`, below).

Dimensions:

| dimension | what is recorded |
|---|---|
| m64 | the 1034 cells of 6.4 (same ids, scripts and record keys), reclassified with the 6.5 routes |
| stack | 12, 35, 60, 150 and 200 bb. Every position first in (BB: the option after an SB limp), every position facing the previous position's open, BB vs CO, and BB vs CO open + BTN call |
| bb-defence | BB facing an open from every position. Tournaments 10/25/40/60 bb, cash 25/50/100/200 bb |
| pot-type | facing a 3-bet, 4-bet and 5-bet for 6 (8-max) or 4 (6-max) opener/opponent pairs, a limp to the BB, an isolation raise over a limp, and a squeeze |
| postflop-pot | flop/turn/river in limped, single-raised, 3-bet, 4-bet, 5-bet+ and squeezed (3-way) pots; hero first and facing a bet |
| live | 2..8 live seats postflop (open + callers), plus 7 and 8 live preflop |
| sizes | opens 2/2.2/2.3/2.5/3/3.5/4/5 bb; 3-bets x2.5/3/3.5/4/5; 4-bets x2/2.2/2.5/3; flop and river bets 25..200 % of the pot (heads-up and 3-way); flop raises x2.5/3/4/5; a flop raise war (bet 25 %, raises x2.5, x3, x3.5, x4 at 200 bb) |
| bb-ante | big-blind ante: first in, BB vs CO, every postflop street, and a BB holding 1.5 bb (short ante, all-in from the posts) |
| side-pot | a 3 bb UTG all-in that stays live (preflop and every street), and an individual ante paid short (UTG with 5 chips) |
| icm | 8 (6-max: 6), 9, 12, 16, 17, 20, 50 and 100 players left. BB vs open, BTN first in, BB facing a jam, and a flop decision |
| straddle | cash only: 2 bb (every position, the straddler facing an open, a flop in a straddled pot), and 3, 5 and 10 bb |
| rake | cash only: 5 % cap 3 bb, uncapped 5 %, 4 % cap 2, 3 % cap 1, 10 % cap 4 (all no-flop-no-drop), and 5 % cap 3 with a flop drop; preflop, heads-up flop/turn, 3-way river |
| all-in | facing a jam heads-up and multiway, facing a re-jam, and facing a postflop jam on every street |

Size menus:

- The 6.4 default menus (`src/solver-translate-535.js DEFAULTS.menus`):
  - preflop: cap 4, opens 2.2 bb and all-in, re-raises x3 and all-in
  - flop/turn/river: cap 2, bets 33/66/100 % of the pot and all-in, raises x3 and all-in
  - the recorded size is added by the 535 rule.
- The wide menu (`WIDE_MENUS`):
  - preflop: cap 5, opens 2/2.5/3 bb, re-raises x2.5/x3.5
  - flop: cap 3, bets 25/50/75 %, raises x2.5/x4
  - turn: bets 33/75/125 %, raise x2.5
  - river: bets 33/75/150 %, raise x2.5
  - every street also keeps all-in
- The DCFR defaults: `src/solver-translate-536.js HU_DEFAULT_SIZES`.

### 1.2 Simulator defaults (checked on every run)

| format | SB (bb) | ante (bb) | ante type | pot at UTG first in (bb) | expected pot | ok |
|---|---:|---:|---|---:|---:|---|
| tournament-8max | 0.5 | 0.1 | individual | 2.3 | 2.3 | yes |
| tournament-6max | 0.5 | 0.1 | individual | 2.1 | 2.1 | yes |
| cash-8max | 0.5 | 0 | none | 1.5 | 1.5 | yes |
| cash-6max | 0.5 | 0 | none | 1.5 | 1.5 | yes |

Tournament defaults: SB 50, BB 100 chips (SB 0.5, BB 1), individual ante 10 (0.1 bb). The 8-max pot at the first decision is 2.3 bb (6-max 2.1 bb). Cash: no ante, 1.5 bb. Source: `checkDefaults()` of `tools/coverage-matrix-0370m65.cjs`, in the `defaults` block of the report.

### 1.3 Results

Source: `tools/coverage-matrix-0370m65.cjs` with the recorded 5.36 capabilities, offline time 39.1 s. The fingerprint is pinned in `tests/coverage-matrix-0370m65.test.cjs`.

#### Totals (exact, precomputed, approximate and unsupported reported separately)

| cells | exact | of which also an exact chart | precomputed only | approximate (opt-in only) | unsupported | error | replay ok | cross-check ok | heads-up cells that would translate with huSolver (static) | wide menu ok |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2776 | 1974 | 379 | 0 | 706 | 96 | 0 | 2776 | 2776 | 667 | 2643 |

Cells 2776; combinations skipped as impossible 12 (the 5-bet+ line all-in before the flop at 25 bb); dimensions the simulator cannot produce 5, and 1 dimension NOT RUN (rake caps by players: the simulator can produce it, this recorder does not; fix pass C-R7, section 1.4). Before the fix pass the caps-by-players entry was counted with the 6 dimensions "the simulator cannot produce".

#### Default-path result class (fix pass C-R6)

What the Workbench returns for each cell on its DEFAULT path (analyzer source `auto`, no opt-in). Source: the regenerated `evidence/0.37.0-m65/coverage/coverage-matrix.md` / `.json.gz` (`summary.defaultPath`, per cell `defaultPathClass`); the fingerprint is unchanged.

| precomputed (a preflop chart answers) | trained (a native training follows: approximate or insufficiently-trained after the quality checks) | unsupported (opt-in only, or refused) | error |
|---:|---:|---:|---:|
| 379 | 1595 | 802 | 0 |

- support `exact` with an exact preflop chart (379) -> `precomputed`: the default source `auto` answers with the chart. The implementer's own real test showed this: scenario first-in-CO needed `source: 'native'` to train.
- support `exact` without a chart (1595) -> `trained`. Which of these end `approximate` and which `insufficiently-trained` is not static; sections 2 and 3 measure it on samples.
- support `approximate` (706) and `unsupported` (96) -> `unsupported` on the default path; the 706 are answered only with the labelled opt-ins.
- support `precomputed` (chart only, not native): 0 cells. Fingerprint `bdb6dd0c8657e672088527165ce62f0e619655996c56911891ad67279dc8e661`, record keys SHA-256 `6f30309f0aa086c01391f345e366caccca2a772241244ff06a4ebcd8a6680f48`.

#### By dimension

| dimension | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| m64 | 1034 | 826 | 272 | 0 | 202 | 6 | 0 |
| stack | 300 | 300 | 42 | 0 | 0 | 0 | 0 |
| bb-defence | 96 | 96 | 36 | 0 | 0 | 0 | 0 |
| pot-type | 180 | 180 | 4 | 0 | 0 | 0 | 0 |
| postflop-pot | 348 | 60 | 0 | 0 | 288 | 0 | 0 |
| live | 222 | 150 | 0 | 0 | 36 | 36 | 0 |
| sizes | 232 | 140 | 2 | 0 | 92 | 0 | 0 |
| bb-ante | 56 | 42 | 0 | 0 | 14 | 0 | 0 |
| side-pot | 30 | 28 | 0 | 0 | 0 | 2 | 0 |
| icm | 64 | 24 | 0 | 0 | 24 | 16 | 0 |
| all-in | 108 | 84 | 19 | 0 | 24 | 0 | 0 |
| straddle | 46 | 14 | 0 | 0 | 2 | 30 | 0 |
| rake | 60 | 30 | 4 | 0 | 24 | 6 | 0 |

#### By format

| format | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| tournament-8max | 802 | 571 | 193 | 0 | 197 | 34 | 0 |
| tournament-6max | 683 | 476 | 154 | 0 | 197 | 10 | 0 |
| cash-8max | 697 | 509 | 18 | 0 | 156 | 32 | 0 |
| cash-6max | 594 | 418 | 14 | 0 | 156 | 20 | 0 |

#### By street

| street | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| preflop | 1654 | 1590 | 379 | 0 | 34 | 30 | 0 |
| flop | 432 | 136 | 0 | 0 | 258 | 38 | 0 |
| turn | 308 | 100 | 0 | 0 | 194 | 14 | 0 |
| river | 382 | 148 | 0 | 0 | 220 | 14 | 0 |

#### By route (6.5 translator)

| route | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| preflop-mccfr | 1590 | 1590 | 379 | 0 | 0 | 0 | 0 |
| refused: engine-feature-missing | 698 | 0 | 0 | 0 | 672 | 26 | 0 |
| mw-mccfr-postflop | 386 | 384 | 0 | 0 | 0 | 2 | 0 |
| refused: unsupported-size | 4 | 0 | 0 | 0 | 0 | 4 | 0 |
| refused: unsupported-payoff | 26 | 0 | 0 | 0 | 26 | 0 | 0 |
| refused: unsupported-cash-feature | 32 | 0 | 0 | 0 | 6 | 26 | 0 |
| refused: unsupported-players | 36 | 0 | 0 | 0 | 0 | 36 | 0 |
| refused: unsupported-ante-side-pot | 4 | 0 | 0 | 0 | 2 | 2 | 0 |

#### By live players (preflop: at the decision; postflop: at the root street)

| live | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| preflop 8 | 76 | 72 | 21 | 0 | 0 | 4 | 0 |
| preflop 2 | 806 | 768 | 143 | 0 | 22 | 16 | 0 |
| preflop 7 | 69 | 69 | 21 | 0 | 0 | 0 | 0 |
| preflop 6 | 139 | 135 | 42 | 0 | 0 | 4 | 0 |
| preflop 5 | 134 | 134 | 42 | 0 | 0 | 0 | 0 |
| preflop 4 | 156 | 148 | 42 | 0 | 2 | 6 | 0 |
| preflop 3 | 274 | 264 | 68 | 0 | 10 | 0 | 0 |
| postflop 2 | 698 | 0 | 0 | 0 | 672 | 26 | 0 |
| postflop 3 | 280 | 276 | 0 | 0 | 0 | 4 | 0 |
| postflop 4 | 36 | 36 | 0 | 0 | 0 | 0 | 0 |
| postflop 5 | 36 | 36 | 0 | 0 | 0 | 0 | 0 |
| postflop 6 | 36 | 36 | 0 | 0 | 0 | 0 | 0 |
| postflop 7 | 18 | 0 | 0 | 0 | 0 | 18 | 0 |
| postflop 8 | 18 | 0 | 0 | 0 | 0 | 18 | 0 |

#### By stack (bb)

| stack | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| 5 | 78 | 78 | 16 | 0 | 0 | 0 | 0 |
| 8 | 6 | 6 | 2 | 0 | 0 | 0 | 0 |
| 10 | 98 | 90 | 14 | 0 | 8 | 0 | 0 |
| 12 | 66 | 66 | 14 | 0 | 0 | 0 | 0 |
| 15 | 128 | 114 | 36 | 0 | 14 | 0 | 0 |
| 20 | 76 | 76 | 34 | 0 | 0 | 0 | 0 |
| 25 | 511 | 291 | 50 | 0 | 190 | 30 | 0 |
| 30 | 64 | 64 | 31 | 0 | 0 | 0 | 0 |
| 35 | 66 | 66 | 0 | 0 | 0 | 0 | 0 |
| 40 | 246 | 196 | 46 | 0 | 50 | 0 | 0 |
| 50 | 100 | 100 | 30 | 0 | 0 | 0 | 0 |
| 60 | 144 | 84 | 42 | 0 | 60 | 0 | 0 |
| 75 | 64 | 64 | 0 | 0 | 0 | 0 | 0 |
| 100 | 885 | 499 | 64 | 0 | 320 | 66 | 0 |
| 150 | 60 | 60 | 0 | 0 | 0 | 0 | 0 |
| 200 | 184 | 120 | 0 | 0 | 64 | 0 | 0 |

#### By pot type

| pot type | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| unopened | 490 | 460 | 146 | 0 | 10 | 20 | 0 |
| 3bet | 266 | 158 | 6 | 0 | 108 | 0 | 0 |
| single-raised | 1048 | 692 | 186 | 0 | 324 | 32 | 0 |
| limped | 196 | 88 | 18 | 0 | 108 | 0 | 0 |
| multiway | 424 | 384 | 22 | 0 | 0 | 40 | 0 |
| 4bet | 190 | 82 | 1 | 0 | 108 | 0 | 0 |
| 5bet+ | 102 | 50 | 0 | 0 | 48 | 4 | 0 |
| squeeze | 60 | 60 | 0 | 0 | 0 | 0 | 0 |

#### By hero position

| position | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| 8max UTG | 75 | 68 | 12 | 0 | 1 | 6 | 0 |
| 8max UTG+1 | 72 | 68 | 21 | 0 | 0 | 4 | 0 |
| 8max MP | 67 | 67 | 21 | 0 | 0 | 0 | 0 |
| 8max HJ | 77 | 77 | 21 | 0 | 0 | 0 | 0 |
| 8max CO | 287 | 125 | 22 | 0 | 162 | 0 | 0 |
| 8max BTN | 134 | 123 | 22 | 0 | 6 | 5 | 0 |
| 8max SB | 292 | 184 | 21 | 0 | 72 | 36 | 0 |
| 8max BB | 495 | 368 | 71 | 0 | 112 | 15 | 0 |
| 6max UTG | 75 | 68 | 13 | 0 | 1 | 6 | 0 |
| 6max HJ | 72 | 68 | 21 | 0 | 0 | 4 | 0 |
| 6max CO | 277 | 115 | 25 | 0 | 162 | 0 | 0 |
| 6max BTN | 129 | 118 | 23 | 0 | 6 | 5 | 0 |
| 6max SB | 251 | 179 | 21 | 0 | 72 | 0 | 0 |
| 6max BB | 473 | 346 | 65 | 0 | 112 | 15 | 0 |

#### By feature

| feature | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| rake | 112 | 78 | 32 | 0 | 28 | 6 | 0 |
| straddle | 66 | 32 | 0 | 0 | 2 | 32 | 0 |
| all-in | 190 | 150 | 27 | 0 | 38 | 2 | 0 |
| unequal-stacks | 38 | 36 | 0 | 0 | 2 | 0 | 0 |
| off-chart-size | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| open-limp | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| raise-war | 4 | 0 | 0 | 0 | 0 | 4 | 0 |
| bb-ante | 68 | 54 | 0 | 0 | 14 | 0 | 0 |
| icm | 72 | 30 | 0 | 0 | 26 | 16 | 0 |
| ante-short | 4 | 0 | 0 | 0 | 2 | 2 | 0 |
| side-pot | 32 | 28 | 0 | 0 | 2 | 2 | 0 |

#### By rake structure

| rake | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| std-5pct-cap3 | 10 | 6 | 4 | 0 | 4 | 0 | 0 |
| uncapped-5pct | 10 | 6 | 0 | 0 | 4 | 0 | 0 |
| 4pct-cap2 | 10 | 6 | 0 | 0 | 4 | 0 | 0 |
| 3pct-cap1 | 10 | 6 | 0 | 0 | 4 | 0 | 0 |
| 10pct-cap4 | 10 | 6 | 0 | 0 | 4 | 0 | 0 |
| flop-drop-5pct-cap3 | 10 | 0 | 0 | 0 | 4 | 6 | 0 |

#### By straddle

| straddle | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2 bb | 16 | 14 | 0 | 0 | 2 | 0 | 0 |
| 3 bb | 10 | 0 | 0 | 0 | 0 | 10 | 0 |
| 5 bb | 10 | 0 | 0 | 0 | 0 | 10 | 0 |
| 10 bb | 10 | 0 | 0 | 0 | 0 | 10 | 0 |

#### By ICM players

| ICM | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| 8 players (preflop) | 3 | 3 | 0 | 0 | 0 | 0 | 0 |
| 8 players (flop) | 1 | 0 | 0 | 0 | 0 | 1 | 0 |
| 9 players (preflop) | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| 9 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 12 players (preflop) | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| 12 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 16 players (preflop) | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| 16 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 17 players (preflop) | 6 | 0 | 0 | 0 | 6 | 0 | 0 |
| 17 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 20 players (preflop) | 6 | 0 | 0 | 0 | 6 | 0 | 0 |
| 20 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 50 players (preflop) | 6 | 0 | 0 | 0 | 6 | 0 | 0 |
| 50 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 100 players (preflop) | 6 | 0 | 0 | 0 | 6 | 0 | 0 |
| 100 players (flop) | 2 | 0 | 0 | 0 | 0 | 2 | 0 |
| 6 players (preflop) | 3 | 3 | 0 | 0 | 0 | 0 | 0 |
| 6 players (flop) | 1 | 0 | 0 | 0 | 0 | 1 | 0 |

#### By size dimension

| sizes | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| open | 32 | 32 | 2 | 0 | 0 | 0 | 0 |
| threeBetX | 20 | 20 | 0 | 0 | 0 | 0 | 0 |
| fourBetX | 16 | 16 | 0 | 0 | 0 | 0 | 0 |
| betPctPot | 144 | 72 | 0 | 0 | 72 | 0 | 0 |
| raiseX | 16 | 0 | 0 | 0 | 16 | 0 | 0 |
| raises | 4 | 0 | 0 | 0 | 4 | 0 | 0 |

#### Wide menu (more sizes than the 6.4 menus)

| wide menu | cells | exact | (also chart) | precomputed | approximate | unsupported | error |
|---|---:|---:|---:|---:|---:|---:|---:|
| wide menu ok | 2643 | 1974 | 379 | 0 | 657 | 12 | 0 |
| wide menu refused: unsupported-size | 19 | 0 | 0 | 0 | 15 | 4 | 0 |
| wide menu refused: unsupported-payoff | 42 | 0 | 0 | 0 | 26 | 16 | 0 |
| wide menu refused: unsupported-cash-feature | 32 | 0 | 0 | 0 | 6 | 26 | 0 |
| wide menu refused: unsupported-players | 36 | 0 | 0 | 0 | 0 | 36 | 0 |
| wide menu refused: unsupported-ante-side-pot | 4 | 0 | 0 | 0 | 2 | 2 | 0 |

#### The 6.4 cells: 6.4 static class -> 6.5 static class

| transition | cells |
|---|---:|
| native-ok (6.4) -> exact (6.5) | 826 |
| native-ok (6.4) -> approximate (6.5) | 198 |
| not-exact (6.4) -> unsupported (6.5) | 6 |
| not-exact (6.4) -> approximate (6.5) | 4 |

#### Unsupported and approximate cells: codes, reasons, code locations

- **672** approximate `engine-feature-missing` (opt-in: hu-mccfr-fallback): The engine has no heads-up DCFR solver (capabilities.huSolver): the hu-dcfr route is not used, and nothing is approximated silently [src/solver-translate-536.js:683]; e.g. `B:t8:25bb:flop:single-raised:first`, `B:t8:25bb:flop:single-raised:facing-bet`, `B:t8:25bb:flop:3bet:first`, `B:t8:25bb:flop:3bet:facing-bet`
- **26** approximate `unsupported-payoff` (opt-in: chart-approximation): ICM over 20 players (the engine takes at most 16) [src/solver-translate-535.js:409 (ICM > 16 players); src/solver-translate-536.js:302 (postflop roots: chip EV only)]; e.g. `C:t8:25bb:icm-20-left:facing-co-open`, `C:t6:25bb:icm-20-left:facing-co-open`, `D:icm:t8:17-left:BB-facing-co-open`, `D:icm:t8:17-left:BTN-first-in-15bb`
- **26** unsupported `unsupported-cash-feature`: The engine supports only a 2 bb straddle (this hand: 3 bb) [src/solver-translate-535.js:362 (straddle); src/solver-translate-535.js:350 (rake without no-flop-no-drop)]; e.g. `C:c8:100bb:straddle-3bb:UTG+1-first-in`, `C:c6:100bb:straddle-3bb:HJ-first-in`, `D:straddle:c8:100bb:3bb:UTG+1:first-in`, `D:straddle:c8:100bb:3bb:BTN:first-in`
- **26** unsupported `engine-feature-missing`: The engine has no heads-up DCFR solver (capabilities.huSolver): the hu-dcfr route is not used, and nothing is approximated silently [src/solver-translate-536.js:683]; e.g. `D:icm:t8:8-left:flop-single-raised-first`, `D:icm:t8:9-left:flop-single-raised-first`, `D:icm:t8:12-left:flop-single-raised-first`, `D:icm:t8:16-left:flop-single-raised-first`
- **12** unsupported `unsupported-players`: 7 live seats at the start of the flop (a postflop root takes at most 6) [src/solver-translate-536.js:290]; e.g. `D:live:t8:25bb:7-live:flop:first`, `D:live:t8:25bb:7-live:flop:facing-bet`, `D:live:t8:25bb:8-live:flop:first`, `D:live:t8:25bb:8-live:flop:facing-bet`
- **12** unsupported `unsupported-players`: 7 live seats at the start of the turn (a postflop root takes at most 6) [src/solver-translate-536.js:290]; e.g. `D:live:t8:25bb:7-live:turn:first`, `D:live:t8:25bb:7-live:turn:facing-bet`, `D:live:t8:25bb:8-live:turn:first`, `D:live:t8:25bb:8-live:turn:facing-bet`
- **12** unsupported `unsupported-players`: 7 live seats at the start of the river (a postflop root takes at most 6) [src/solver-translate-536.js:290]; e.g. `D:live:t8:25bb:7-live:river:first`, `D:live:t8:25bb:7-live:river:facing-bet`, `D:live:t8:25bb:8-live:river:first`, `D:live:t8:25bb:8-live:river:facing-bet`
- **6** approximate `unsupported-cash-feature` (opt-in: chart-approximation): The engine rakes no pot that ends before the flop (no flop, no drop); this hand rakes them [src/solver-translate-535.js:362 (straddle); src/solver-translate-535.js:350 (rake without no-flop-no-drop)]; e.g. `C:c8:100bb:rake-flop-drop:facing-btn-open`, `C:c6:100bb:rake-flop-drop:facing-btn-open`, `D:rake:c8:100bb:flop-drop-5pct-cap3:BB-facing-btn-open`, `D:rake:c8:100bb:flop-drop-5pct-cap3:BTN-first-in`
- **4** unsupported `unsupported-size`: The preflop raises list already holds 5 sizes the line needs [src/solver-translate-535.js:562]; e.g. `C:t8:100bb:nine-raises`, `C:t6:100bb:nine-raises`, `C:c8:100bb:nine-raises`, `C:c6:100bb:nine-raises`
- **2** approximate `unsupported-ante-side-pot` (opt-in: chart-approximation): Big-blind ante: BB starts with 1.5 bb, below the big blind plus the ante (2 bb); the engine and the Workbench split the ante differently in that case [src/solver-translate-535.js:386; src/solver-translate-536.js:318]; e.g. `D:bb-ante:t8:bb1.5-vs-25bb:BTN:facing-co-open`, `D:bb-ante:t6:bb1.5-vs-25bb:BTN:facing-co-open`
- **2** unsupported `unsupported-ante-side-pot`: Individual antes: UTG paid an ante of 0.05 bb, less than the 0.1 bb another seat paid; the Workbench layers antes into side pots, the postflop root keeps them in the common pot (only exact when every live seat paid the full ante) [src/solver-translate-535.js:386; src/solver-translate-536.js:318]; e.g. `D:side-pot:t8:25bb:utg-short-of-ante:flop:first`, `D:side-pot:t6:25bb:utg-short-of-ante:flop:first`
- **2** unsupported `unsupported-cash-feature`: stage 0: The engine rakes no pot that ends before the flop (no flop, no drop); this hand rakes them [src/solver-translate-535.js:362 (straddle); src/solver-translate-535.js:350 (rake without no-flop-no-drop)]; e.g. `D:rake:c8:100bb:flop-drop-5pct-cap3:river:3-live:facing-bet`, `D:rake:c6:100bb:flop-drop-5pct-cap3:river:3-live:facing-bet`

What the matrix shows:

- **Preflop.** Every preflop cell translates on preflop-mccfr except:
  - 4 raise-war cells (`unsupported-size`: the preflop raise list already holds 5 sizes, `limits.maxSizesPerList` 5);
  - straddles other than 2 bb;
  - flop-drop rake;
  - ICM above 16 players;
  - antes paid short.
- **Multiway postflop.** 3..6 live seats translate on mw-mccfr-postflop, and the linked chain is checked.
- **Heads-up postflop.** With 2 live seats the route is hu-dcfr, which this engine lacks (`engine-feature-missing`).
  - 672 of the 698 heads-up postflop cells are approximate: only the labelled MCCFR fallback can answer them.
  - The other 26 also fail with that fallback: ICM postflop (chip EV only), a 3/5/10 bb straddle, or flop-drop rake.
  - With an engine that lists `huSolver`, 667 heads-up cells would translate on the DCFR route. This is static; the verbs are not available.
- **7 or 8 live seats postflop.** These are `unsupported-players` (MAX_POSTFLOP_SEATS 6, `src/solver-translate-536.js`).
- **The 6.4 cells.**
  - 826 stay exact.
  - 198 that 6.4 counted as natively possible are approximate in 6.5. They are heads-up postflop: 6.4 solved them with a preflop root, and 6.5 routes them to hu-dcfr.
  - 6 stay unsupported and 4 are approximate (chart).

### 1.4 What the simulator cannot produce (unsupported, with the location), and what this recorder does not exercise (NOT RUN)

- `X:straddle:t8:2bb` (straddle) unsupported `simulator-not-produced`: A straddle is a cash-game setting: the tournament recorder refuses it [tools/record-hands-0370m64.cjs:160]
- `X:straddle:c8:11bb` (straddle) unsupported `simulator-not-produced`: The simulator takes a straddle of 2 to 10 big blinds only (game-format.js) [src/game-format.js:194]
- `X:rake:c8:rake-above-10pct` (rake) unsupported `simulator-not-produced`: The simulator takes a rake of 0 to 10 % (game-format.js); the engine would take up to 25 % [src/game-format.js:177]
- `X:rake:t8:tournament-rake` (rake) unsupported `simulator-not-produced`: A rake is a cash-game setting: the tournament recorder refuses it [tools/record-hands-0370m64.cjs:161]
- `X:icm:c8` (icm) unsupported `simulator-not-produced`: A tournament context belongs to a tournament: no ICM cash hand is recorded (and the translator refuses ICM for cash: unsupported-payoff) [tools/record-hands-0370m64.cjs:162]

NOT RUN (fix pass C-R7; before, this entry was listed above as unsupported):

- `X:rake:c8:caps-by-players` (rake) NOT RUN `recorder-not-produced`: the simulator supports rake caps by the number of players dealt in (`src/sim-cash.js` rakeCapsByPlayers) and the translators read `rake.capsByPlayers` (`src/engine-compat.js` `rake.caps-by-players`), but the scenario recorder `tools/record-hands-0370m64.cjs` passes only {percent, cap, noFlopNoDrop}, so no such hand is recorded and this coverage is untested [tools/record-hands-0370m64.cjs:161]. Recording such hands needs a recorder change (a 6.4 tool, not changed here).

## 2. The 134-cell native sample: 6.4 (PC) vs 6.5 (Linux)

### 2.1 Method

- **Cells.** These are the 6.4 native subset (`tools/solver-coverage-0370m64.cjs nativeSubset`).
  - The ids and their order equal the PC file: `coverage.json` of the 6.4 PC run, "Milestone0.37.0-M6.4-20261212-070215".
  - The 6.4 matrix fingerprint is `9d194e52...4b0`, as on the PC. All 134 record keys equal the PC keys.
- **Routes.**
  - preflop: preflop-mccfr (the 6.4 analysis)
  - 3..6 live postflop: linked mw-mccfr-postflop
  - 2 live postflop: hu-dcfr, NOT RUN (no `huSolver`; flag `--run-hu`)
- **Settings.**
  - 6.4 PC settings (profile `m64`): every stage at 20,000 deals. One retry at 100,000 (the 6.4 maxDeals) when the refusal is a budget code (`no-strategy-row`, `strategy-not-trained`, or the 6.5 class `insufficiently-trained`). evSamples 2000, evSeed 7, memory 1024 MiB, 1 thread.
  - The PC asked for 2 threads and used 1, because the 5.35 shared action streams train on one thread.
- **Usable.** A recommendation (actions) with class approximate that passed the decision validation inside the analyzer.
- **Quality class.** `analysis/quality.cjs` is run once per cell (qualityGate `record`) and reported beside the outcome. Seed and budget stability are NOT RUN here.
- **Stated difference.** Before is Windows, EightMax 5.35 (`621f81b1...a841`), i7-13700F. After is Linux, 5.36 `ef359583d4288fdc`, Xeon. The platform, version and machine all differ, so this is not a controlled A/B.

### 2.2 Results at the 6.4 settings

Source: `tools/solver-coverage-0370m65.cjs --profile m64`, re-run in full in the fix pass with the fixed tool (scratch `C/fix/c2/c2-m64.jsonl`, same engine `ef359583d4288fdc` and settings), copied to `evidence/0.37.0-m65/coverage/c2-m64.md`, `c2-m64-report.json` and `c2-m64.jsonl.gz`. For all 134 cells the result class, the state SHA-256 and the actions equal the first run of the package (the earlier evidence), so the run is deterministic; the changed numbers below come from the C-R1 fix (ICM) and the new columns. The same cells under `--gate enforce` are in `c2-m64-enforce.*` (below).

| street | cells | before: usable (6.4 PC) | after: ran | after: usable (package T rule) | after: usable with quality checks | after: NOT RUN | after outcomes |
|---|---:|---:|---:|---:|---:|---:|---|
| preflop | 71 | 66 / 71 | 71 | 66 | 1 | 0 | usable, a quality check failed 65; usable, quality checks pass 1; error no-strategy-row 4; error strategy-not-trained 1 |
| flop | 22 | 6 / 22 | 4 | 4 | 0 | 18 | usable, a quality check failed 4 |
| turn | 20 | 0 / 20 | 4 | 4 | 0 | 16 | usable, a quality check failed 4 |
| river | 21 | 0 / 21 | 5 | 5 | 1 | 16 | usable, a quality check failed 4; usable, quality checks pass 1 |
| total | 134 | 72 / 134 | 84 | 79 | 2 | 50 | retries 20, analysis wall time 315.2 s (training wall time of the final stages 170.1 s; first run 349.4 s) |

By route: preflop-mccfr 66 usable (T rule) / 1 with quality checks, of 71 run; hu-dcfr 0 of 0 run / 50; mw-mccfr-postflop 13 / 1, of 13 run. Quality class (analysis/quality.cjs, one run): insufficiently-trained 82, approximate 2 (`C:t6:10bb:icm:facing-jam` and `C:c6:100bb:rake:river-multiway-facing-bet`). No training was refused.

- 50 NOT RUN: heads-up postflop (hu-dcfr route); the DCFR verbs (package S2) are run only with --run-hu

| transition | T rule | with quality checks |
|---|---:|---:|
| usable (6.4 PC) -> usable (6.5 Linux) | 66 | 1 |
| not usable -> usable | 13 | 1 |
| usable -> not usable | 0 | 65 |
| not usable -> not usable | 5 | 17 |
| usable -> NOT RUN | 6 | 6 |
| not usable -> NOT RUN | 44 | 44 |

The "with quality checks" column is not a 6.4-vs-6.5 regression: the PC column is the T rule of 6.4, which had no quality checks. It shows that, at 20,000 deals, 82 of 84 results fail a one-run check, so under the default gate `enforce` they are refused.

Notes:

- **Preflop.**
  - The same 66 cells are usable on both.
  - The same 5 cells are refused, with the same codes:
    - `C:t8:25bb:facing-3bet`: no-strategy-row
    - `C:t8:25bb:facing-4bet`: strategy-not-trained
    - `C:t6:25bb:facing-3bet`: no-strategy-row
    - `C:t6:25bb:facing-4bet`: no-strategy-row
    - `C:c8:100bb:facing-4bet`: no-strategy-row
  - 54 of 54 preflop specs trained once at 20,000 deals have the SHA-256 the PC recorded, so the translator output is byte-identical to 6.4.
- **Multiway postflop.** All 13 cells are usable on the linked MCCFR route. The PC refused all 13 (preflop root, 6.4).
  - 3 of the 13 (the 8-max tournament multiway cells) needed the retry at 100,000 deals: the first attempt was `insufficiently-trained` because the hero row was missing at 20,000.
  - The largest stage range fallback share was 0.216 (`C:c6:100bb:rake:river-multiway-facing-bet`), below the 0.25 limit.
- **Heads-up postflop.** 50 cells are NOT RUN. The PC had 6 of them usable (flop, preflop root); 6.5 routes them to hu-dcfr.
- **Quality class.** It is `insufficiently-trained` for 83 of 84 cells run. The failed checks:

  | check | cells | detail |
  |---|---:|---|
  | ev-ci95 | 76 | chip EV only: the sampled EV ci95 half width with 2000 samples, 0.107 to 5.026 bb, against 2 % of the pot (0.03 to 0.16 bb here) |
  | continuation-fallback | 66 | |
  | row-trained | 5 | |

  Before the fix pass this table said 78 cells and "measured up to 32.6 bb": the two ICM cells were judged in payout units against a bb threshold (`C:t6:10bb:icm:facing-jam` 32.588, `C:t8:25bb:icm:facing-co-open` 23.423 payout units). Their ev-ci95 is now NOT RUN (C-R1).

  This run used qualityGate `record` (the tool's `--gate` default, so that the T-rule column compares with 6.4); the failed checks are a warning (`quality-check-failed`).
- **Under `--gate enforce`** (the analyzer default since the fix pass; `tools/solver-coverage-0370m65.cjs --profile m64 --gate enforce`, scratch `C/fix/c2/c2-m64-enforce.jsonl`, copied to `evidence/0.37.0-m65/coverage/c2-m64-enforce.md`, `-report.json`, `.jsonl.gz`): 2 of 84 cells run are usable, the same two that pass the checks under `record`. A failed check is the 6.5 budget code `insufficiently-trained`, so the m64 ladder retried 82 cells at 100,000 deals:
  - 77 cells are still `insufficiently-trained` at 100,000 deals (ev-ci95 fails for 76, continuation-fallback for 57; row-trained passes for all of them)
  - 5 cells end with the same errors as under `record` (no-strategy-row 4, strategy-not-trained 1)
  - analysis wall time 801.7 s; peak RSS 677.1 MiB
  - the "preflop spec SHA-256 equal to the PC" line of that report compares only cells trained once at 20,000 deals, so it reads 1 of 1 there.
- **Peak RSS** of one run was at most 677.2 MiB (676.6 MiB in the first run).

### 2.3 6.5 default budgets

Source: scratch `C/out/c2-m65-default.jsonl` (`--profile m65-default`), copied to `evidence/0.37.0-m65/coverage/c2-m65-default.md`. Budgets: the linked analyzer DEFAULTS (preflop 500,000, every postflop stage 200,000), no retry, evSamples 2000, 1 thread, memory 2048 MiB. A first attempt at 1024 MiB stopped at the table limit for 3 of the first 6 cells (all preflop at 500,000 deals; scratch `C/out/c2-m65-default-mem1024-partial.jsonl`) and was abandoned.

Fix pass: 8 cells were re-run with the fixed tool (same engine `ef359583d4288fdc`, same settings; scratch `C/fix/c2/c2-m65-default-rerun.jsonl`): the two ICM cells (C-R1), the four table-limit refusals (C-R3: their refused trainings are now recorded), and two determinism checks (`B:t8:25bb:flop:multiway:first`, `A:t8:25bb:BTN:first-in`). For all 8, the spec SHA-256, the state SHA-256 and the actions equal the first run. Their rows replace the first-run rows (each carries `provenance`), and the report was rebuilt from the merged rows (`--report-only --engine-of` the first report). The other 126 rows are those of the first run; their usable-with-quality-checks value is derived from the warning `quality-check-failed` they carry.

| street | cells | before: usable (6.4 PC) | after: ran | after: usable (package T rule) | after: usable with quality checks | after: NOT RUN | after outcomes |
|---|---:|---:|---:|---:|---:|---:|---|
| preflop | 71 | 66 / 71 | 71 | 64 | 1 | 0 | usable, a quality check failed 63; usable, quality checks pass 1; error no-strategy-row 2; error strategy-not-trained 1; error solver-training-incomplete 4 |
| flop | 22 | 6 / 22 | 4 | 4 | 0 | 18 | usable, a quality check failed 4 |
| turn | 20 | 0 / 20 | 4 | 4 | 0 | 16 | usable, a quality check failed 4 |
| river | 21 | 0 / 21 | 5 | 5 | 1 | 16 | usable, a quality check failed 4; usable, quality checks pass 1 |
| total | 134 | 72 / 134 | 84 | 77 | 2 | 50 | retries 0, analysis wall time 4033.2 s (training wall time of the final stages 2583.4 s) |

By route: preflop-mccfr 64 usable (T rule) / 1 with quality checks, of 71 run; hu-dcfr 0 of 0 run / 50; mw-mccfr-postflop 13 / 1, of 13 run. Quality class (one run): insufficiently-trained 78, approximate 2, none 4 (the table-limit refusals).

Refused trainings (fix pass C-R3; stage 0, preflop, 500,000 deals requested, `solver-training-incomplete`, limit reached):

| cell | deals reached | rows | table MiB | peak RSS MiB |
|---|---:|---:|---:|---:|
| `A:c8:100bb:BB:first-in` | 379,063 | 16,777,206 | 1711.126 | 1760.5 |
| `A:c6:100bb:BB:first-in` | 379,063 | 16,777,206 | 1711.126 | 1760.4 |
| `C:c8:100bb:facing-4bet` | 355,513 | 16,777,181 | 1705.391 | 1760.3 |
| `C:c6:100bb:facing-4bet` | 355,513 | 16,777,181 | 1705.391 | 1760.5 |

The `c6` and `c8` versions translate to the same spec. All four stop just below 2^24 rows: at 2048 MiB the next hash growth of 5.36 (to 2^26 slots, 768 MiB more) does not fit the budget (section 3.5.1).

| transition | T rule | with quality checks |
|---|---:|---:|
| usable (6.4 PC) -> usable (6.5 Linux) | 63 | 1 |
| not usable -> usable | 14 | 1 |
| usable -> not usable | 3 | 65 |
| not usable -> not usable | 4 | 17 |
| usable -> NOT RUN | 6 | 6 |
| not usable -> NOT RUN | 44 | 44 |

Notes (source: the merged rows and `c2-m65-default-report.json`; the comparison with the 6.4-settings run is by cell id against `c2-m64.jsonl`):

- **Preflop: 64 of 71 usable under the T rule**, against 66 at the 6.4 settings; **1 with quality checks** (`C:t6:10bb:icm:facing-jam`, whose ev-ci95 is NOT RUN for its ICM utility and whose other checks pass). 5 cells changed under the T rule:
  - `C:t6:25bb:facing-4bet`: became usable at 500,000 deals. At the 6.4 settings it had no-strategy-row.
  - 4 cells stopped at the table limit before 500,000 preflop deals (table above):
    - `A:c8:100bb:BB:first-in`, `A:c6:100bb:BB:first-in`, `C:c6:100bb:facing-4bet`: usable at the 6.4 settings
    - `C:c8:100bb:facing-4bet`: no-strategy-row at the 6.4 settings
  - All four are 100 bb cash trees. The 500,000-deal preflop default does not fit these trees at 2048 MiB with 5.36; the tool does not retry at a lower budget. The analyzer reports the refusal and shows no recommendation.
  - Unchanged refusals: `C:t8:25bb:facing-3bet` and `C:t6:25bb:facing-3bet` (no-strategy-row), and `C:t8:25bb:facing-4bet` (strategy-not-trained).
- **Multiway postflop: 13 of 13 usable under the T rule, 1 with quality checks** (`C:c6:100bb:rake:river-multiway-facing-bet`), at 200,000 deals per postflop stage, with no retry. 27 linked stage ranges were measured, and every range fallback share was 0. At the 6.4 settings the largest was 0.216.
- **Heads-up postflop: 50 NOT RUN** (hu-dcfr, no `huSolver` in `ef359583d4288fdc`), as in section 2.2.
- **Failed checks:**
  - ev-ci95: 74 cells, chip EV only, 0.101 to 4.587 bb against 2 % of the pot (before the fix it was 76 cells, because the two ICM cells were compared in payout units, up to 31.5 payout units)
  - continuation-fallback: 48 cells (66 at the 6.4 settings)
  - row-trained: 3 cells
- **Resources:**
  - peak RSS of one completed analysis: at most 1722 MiB; of a refused training: 1760.5 MiB
  - analysis wall time (whole analyze() calls, fix pass C-R11 label): 4033.2 s for 84 cells (4065.5 s in the first run; the 8 re-run rows have their own times)
- Preflop spec SHA-256 equal to the PC: 54 of 54. Record keys different from the PC: 0.

### 2.4 Heads-up postflop on the S2 build (fix pass C-R9)

The 50 heads-up postflop cells (route hu-dcfr) were run in the fix pass with `--run-hu` on the 5.36 build that has the S2 verbs: `5a3e3ca9760c913f`, SHA-256 `c5d561b3b46ddf21f3b92c912a80319c5be8256e2253263ba50c04b8b0f03227` (a copy of `<dev>/em536/src/build/linux/mwcli` taken on 2026-12-13, scratch `C/eng/mwcli536-5a3e3ca9`; its `--capabilities` lists `huSolver` with `--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64`). This is a different build from the one of sections 2.2 and 2.3, so these rows are reported separately and are not merged into the 134-cell tables. 1 thread; the DCFR stages use the analyzer `hu` options (maxIter 1000, target 0.5 % of the pot, checkEvery 10).

**At the 6.4 settings** (`--profile m64`, 20,000 preflop deals, retry at 100,000, memory 1024 MiB; scratch `C/fix/hu/hu50-m64.jsonl`, copied to `evidence/0.37.0-m65/coverage/c2-hu50-m64-s2.md`, `-report.json`, `.jsonl.gz`):

| street | cells | before: usable (6.4 PC) | ran | usable (T rule) | usable with quality checks | refused: DCFR memory estimate above the memory argument | insufficiently-trained |
|---|---:|---:|---:|---:|---:|---:|---:|
| flop | 18 | 6 | 18 | 2 | 2 | 14 | 2 |
| turn | 16 | 0 | 16 | 0 | 0 | 14 | 2 |
| river | 16 | 0 | 16 | 0 | 0 | 14 | 2 |
| total | 50 | 6 | 50 | 2 | 2 | 42 | 6 |

- Usable: `B:t8:25bb:flop:3bet:facing-bet` and `B:t6:25bb:flop:3bet:facing-bet`, both at the 100,000-deal retry (at 20,000 the range fallback was too large). Their checks pass: hu-exploitability 0.342 % and 0.374 % of the pot (threshold 1 %), range fallback 0.042 and 0.041.
- `insufficiently-trained` (6 cells, the 4-bet pots of `t8` and `t6`): range-fallback fails (0.438 to 0.511 against 0.25) at both budgets; hu-exploitability passes (0.124 % to 0.464 %).
- Refused (42 cells): `solver-refused`, "this solve needs an estimated N MiB (--hu-estimate stats.memMB), above memMiB=1024; nothing was allocated". The estimates run from 1530.6 MiB to 22,668.7 MiB; 40 of them are above 2048 MiB, the most this machine allows.
- The 6 cells the PC had usable (flop, preflop root, 6.4) are all among the refused: estimates 2907.5 to 22,668.7 MiB. On this machine they are NOT RUN on the hu-dcfr route.
- Analysis wall time 617 s for 50 cells.

**The two cells whose estimate fits 2048 MiB**, at the 6.5 default budgets (`--profile m65-default`, 500,000 preflop deals, memory 2048 MiB; `evidence/0.37.0-m65/coverage/c2-hu2-m65-default-s2.*`): both usable with quality checks.

| cell | result | hu-exploitability (% of pot) | range fallback | analysis wall s |
|---|---|---:|---:|---:|
| `B:t6:25bb:river:3bet:facing-bet` | approximate | 0.32 | 0.001 | 175.7 |
| `B:t6:25bb:turn:3bet:first` | approximate | 0.497 | 0.001 | 171.6 |

NOT RUN: the other 40 heads-up cells at a memory argument above 2048 MiB, and the 48 cells at the 6.5 default budgets (only the 2 that fit were run).

## 3. The 62-decision study

### 3.1 The 62 cells

`tests/fixtures/m65/coverage/cells62.json` is taken from the PC run. Its 62 cells are the PC refusals at 20,000 and 100,000 deals: 57 `no-strategy-row` and 5 `strategy-not-trained`.

| street | live | cells |
|---|---:|---:|
| preflop | 2 | 5 |
| flop | 2 | 12 |
| flop | 3 | 4 |
| turn | 2 | 16 |
| turn | 3 | 4 |
| river | 2 | 16 |
| river | 3 | 5 |

#### Reconciliation with the count 47 no row + 10 empty row + 5 uniform (fix pass C-R4)

The PC file counts 57 `no-strategy-row` + 5 `strategy-not-trained`. The other count, 47 "no row" + 10 "empty row" + 5 "uniform", splits the 57 by the hero-row flags the PC recorded at its LAST attempt (100,000 deals; `native.cells[].quality` of the PC file `pc64-coverage/coverage.json`, scratch copy `<scratch>/pc64-coverage/coverage.json`). Computed with a short `python3 -I` script over that file (fix pass, 2026-12-13):

| PC code (last attempt) | node visited | rowFound | keyFound | cells | other count |
|---|---|---|---|---:|---|
| no-strategy-row | true | false | true | 42 | no row |
| no-strategy-row | true | false | false | 4 | no row |
| no-strategy-row | false | false | true | 1 | no row |
| no-strategy-row | true | true | true | 10 | empty row (a stored row without an average: `--node` row true, no `average`) |
| strategy-not-trained | true | true | true | 5 | uniform (the stored average is exactly uniform: the starting strategy) |
| total | | | | 62 | 42 + 4 + 1 = 47 no row; 10 empty row; 5 uniform |

Mapping: 57 `no-strategy-row` = 47 "no row" (rowFound false) + 10 "empty row" (rowFound true, no average); 5 `strategy-not-trained` = 5 "uniform". `analysis/analyzer.cjs` raises `no-strategy-row` whenever the hero item has no `average` array, with or without a stored row, which is why the PC code does not separate the two.

Cells per group:

- no row, visited, key found, no row (42): `B:t8:25bb:flop:3bet:facing-bet`, `B:t8:25bb:flop:4bet:first`, `B:t8:25bb:flop:limped:facing-bet`, `B:t8:25bb:turn:single-raised:facing-bet`, `B:t8:25bb:turn:3bet:first`, `B:t8:25bb:turn:4bet:facing-bet`, `B:t8:25bb:turn:multiway:facing-bet`, `B:t8:25bb:river:3bet:facing-bet`, `B:t8:25bb:river:4bet:first`, `B:t8:25bb:river:limped:facing-bet`, `C:t6:25bb:facing-4bet`, `B:t6:25bb:flop:3bet:facing-bet`, `B:t6:25bb:flop:4bet:first`, `B:t6:25bb:turn:single-raised:facing-bet`, `B:t6:25bb:turn:3bet:first`, `B:t6:25bb:turn:4bet:facing-bet`, `B:t6:25bb:turn:limped:first`, `B:t6:25bb:turn:multiway:facing-bet`, `B:t6:25bb:river:single-raised:first`, `B:t6:25bb:river:3bet:facing-bet`, `B:t6:25bb:river:4bet:first`, `B:t6:25bb:river:limped:facing-bet`, `B:t6:25bb:river:multiway:first`, `B:c8:100bb:flop:3bet:facing-bet`, `B:c8:100bb:flop:4bet:first`, `B:c8:100bb:turn:single-raised:facing-bet`, `B:c8:100bb:turn:3bet:first`, `B:c8:100bb:turn:4bet:facing-bet`, `B:c8:100bb:turn:limped:first`, `B:c8:100bb:turn:multiway:facing-bet`, `B:c8:100bb:river:single-raised:first`, `B:c8:100bb:river:3bet:facing-bet`, `B:c8:100bb:river:4bet:first`, `B:c8:100bb:river:limped:facing-bet`, `B:c8:100bb:river:multiway:first`, `B:c6:100bb:turn:3bet:first`, `B:c6:100bb:turn:limped:first`, `B:c6:100bb:turn:multiway:facing-bet`, `B:c6:100bb:river:single-raised:first`, `B:c6:100bb:river:3bet:facing-bet`, `B:c6:100bb:river:4bet:first`, `B:c6:100bb:river:multiway:first`
- no row, visited, key NOT found (4): `B:t8:25bb:river:single-raised:first`, `B:t8:25bb:river:multiway:first`, `B:c6:100bb:turn:single-raised:facing-bet`, `B:c6:100bb:river:limped:facing-bet`
- no row, node NOT visited (1): `C:c6:100bb:rake:river-multiway-facing-bet`
- empty row (10): `C:t8:25bb:facing-3bet`, `B:t8:25bb:turn:limped:first`, `C:t6:25bb:facing-3bet`, `B:t6:25bb:flop:multiway:first`, `C:c8:100bb:facing-4bet`, `B:c6:100bb:flop:3bet:facing-bet`, `B:c6:100bb:flop:4bet:first`, `B:c6:100bb:flop:limped:facing-bet`, `B:c6:100bb:turn:4bet:facing-bet`, `C:c8:100bb:rake:flop-facing-bet`
- uniform (5): `C:t8:25bb:facing-4bet`, `B:t8:25bb:flop:multiway:first`, `B:c8:100bb:flop:multiway:first`, `B:c6:100bb:flop:multiway:first`, `C:t8:25bb:flop-facing-jam`

### 3.2 Plan

Entries are cell x study x budget.

Budgets: 100,000, 250,000, 500,000, 1,000,000 and 2,000,000 deals. 4,000,000 is available as `--budgets ...,4000000` where it fits. Memory is at most 2048 MiB on this machine. A run that reaches the engine's table limit is recorded with the deals it reached and `limitReached`.

Studies:

| study | when | what runs |
|---|---|---|
| preflop-rooted | every cell | `analysis/analyzer.cjs createAnalyzer65`: the 6.4 preflop-rooted tree for the whole hand |
| postflop-rooted | 3..6 live postflop | the linked analysis, every stage at the budget |
| hu-dcfr | heads-up postflop | NOT RUN until the engine lists `huSolver` (`--run-hu`). Its budget is the MCCFR deals of stage 0 (preflop) and of any MCCFR street stage before the heads-up street; the DCFR stages are not budgeted in deals: they use the analyzer's `hu` options (maxIter 1000, target 0.5 % of the pot, checkEvery 10) at every budget (`HU_DCFR_BUDGET`, written into each hu-dcfr row as `budgetMeaning`; fix pass C-R9) |
| hu-mccfr | heads-up postflop | the comparison row: linked with `huFallback 'mw-mccfr'`, labelled, never counted as hu-dcfr |

Each entry records:

- usable (package T rule) and `usableWithQuality` (no one-run quality check failed: what the default qualityGate `enforce` shows; fix pass C-R2)
- the memory argument, threads and EV samples the entry was actually run with (`--mem`, `--threads`, `--ev-samples`; fix pass C-R8: before, the rows carried the defaults 2048 / 1 whatever was given). The report's `run` block is the command line of the run, or (report-only) the distinct values of the entries
- the analysis wall time (the whole analyze() call) and peak RSS
- the hero node: visited, unvisited child slots. The engine prints no visit count, only visited flags.
- the hero row: row found, key found, average present, uniform
- rows, action frequencies and EVs
- the EV ci95 half width in bb (`evCi95HalfMaxBB`, chip EV only) and in the EV's own unit (`evCi95HalfMax`, `evUnit`; ICM: payout units; fix pass C-R1), and the continuation and range fallback shares
- the one-run quality checks and class
- deals reached and whether the table limit was hit
- the specific reason when the entry is not usable

The report adds budget stability (`analysis/quality.cjs checkBudgetStability`) for every budget pair B -> 2B of one cell and study (250k -> 500k, 500k -> 1M, 1M -> 2M, 2M -> 4M), and the first usable budget.

Running it:

- `--shard i/n` splits the 815 entries (5 budgets) into n disjoint parts. The test checks that they are disjoint and complete.
- Resume skips every entry already in the output JSONL.
- The full study: `node tools/decisions62-0370m65.cjs --out RUN.jsonl [--shard i/n]`, then `--report-only --report R.json --md R.md`.

### 3.3 Smoke subset (run here)

The cells are the 6 in `SMOKE.ids`: preflop, a heads-up flop, a 3-live flop, a 3-live turn, a heads-up river, and a 3-live cash river with rake. Each runs at 100,000 and 250,000 deals, 1 thread, 2048 MiB: 26 entries, of which 4 are hu-dcfr NOT RUN. Source: scratch `C/out/d62-smoke.jsonl`, copied to `evidence/0.37.0-m65/coverage/d62-smoke.md`.

"usable (T rule)" is a recommendation with class approximate under qualityGate `record`. "With quality checks" means that, in addition, no one-run quality check failed, which is what the default qualityGate `enforce` shows (fix pass C-R2). The fix pass recomputed the report from the same entries (`--report-only`): the entries file is unchanged.

| study @ budget | entries | ran | usable (T rule) | usable with quality checks | NOT RUN |
|---|---:|---:|---:|---:|---:|
| preflop-rooted @ 100000 | 6 | 6 | 0 | 0 | 0 |
| preflop-rooted @ 250000 | 6 | 6 | 0 | 0 | 0 |
| hu-dcfr @ 100000 | 2 | 0 | 0 | 0 | 2 |
| hu-dcfr @ 250000 | 2 | 0 | 0 | 0 | 2 |
| hu-mccfr @ 100000 | 2 | 2 | 2 | 1 | 0 |
| hu-mccfr @ 250000 | 2 | 2 | 2 | 1 | 0 |
| postflop-rooted @ 100000 | 3 | 3 | 3 | 1 | 0 |
| postflop-rooted @ 250000 | 3 | 3 | 3 | 1 | 0 |

With quality checks, 4 of the 26 entries are usable: the heads-up river (hu-mccfr) and the 3-live cash river with rake (postflop-rooted), at both budgets. The others that the T rule counts as usable fail ev-ci95, and two of them also fail continuation-fallback.

| cell | study | budget | outcome | quality class | analysis wall s | peak RSS MiB | rows | hero node / row | EV ci95 half (bb) | cont. fallback | range fallback | reason |
|---|---|---:|---|---|---:|---:|---:|---|---:|---:|---:|---|
| `C:t8:25bb:facing-3bet` | preflop-rooted | 100000 | not usable | insufficiently-trained | 6.0 | 235.2 | 1818947 | visited True, row True, key True | None | None | None | the hero hand has a stored row but no average strategy (--node: row true, no average) |
| `C:t8:25bb:facing-3bet` | preflop-rooted | 250000 | not usable | insufficiently-trained | 18.5 | 590.4 | 4702719 | visited True, row True, key True | None | None | None | the hero hand has a stored row but no average strategy (--node: row true, no average) |
| `B:t8:25bb:flop:3bet:facing-bet` | preflop-rooted | 100000 | not usable | insufficiently-trained | 7.4 | 253.9 | 2070866 | visited True, row False, key True | None | None | None | the hero hand has a key but no stored row |
| `B:t8:25bb:flop:3bet:facing-bet` | preflop-rooted | 250000 | not usable | insufficiently-trained | 25.0 | 635 | 5318435 | visited True, row True, key True | None | None | None | the hero hand has a stored row but no average strategy (--node: row true, no average) |
| `B:t8:25bb:flop:3bet:facing-bet` | hu-dcfr | 100000 | NOT RUN | - | - | - | - | - | - | - | - | NOT RUN: the hu-dcfr route (mwcli --hu-* verbs of package S2) is run only with --run-hu |
| `B:t8:25bb:flop:3bet:facing-bet` | hu-dcfr | 250000 | NOT RUN | - | - | - | - | - | - | - | - | NOT RUN: the hu-dcfr route (mwcli --hu-* verbs of package S2) is run only with --run-hu |
| `B:t8:25bb:flop:3bet:facing-bet` | hu-mccfr | 100000 | usable | insufficiently-trained | 8.3 | 235.4 | 112249 | visited True, row True, key True | 0.8178 | 0.5075 | 0.0422 | - |
| `B:t8:25bb:flop:3bet:facing-bet` | hu-mccfr | 250000 | usable | insufficiently-trained | 21.7 | 590.3 | 140046 | visited True, row True, key True | 0.6712 | 0.9863 | 0.0025 | - |
| `B:t8:25bb:flop:multiway:first` | preflop-rooted | 100000 | not usable | insufficiently-trained | 5.4 | 221.6 | 1642068 | visited True, row True, key True | None | None | None | the stored average is exactly uniform (the starting strategy) |
| `B:t8:25bb:flop:multiway:first` | preflop-rooted | 250000 | not usable | insufficiently-trained | 14.6 | 455.7 | 4097565 | visited True, row True, key True | None | None | None | the stored average is exactly uniform (the starting strategy) |
| `B:t8:25bb:flop:multiway:first` | postflop-rooted | 100000 | usable | insufficiently-trained | 9.0 | 221.6 | 558022 | visited True, row True, key True | 0.838 | 0.162 | 0.0078 | - |
| `B:t8:25bb:flop:multiway:first` | postflop-rooted | 250000 | usable | insufficiently-trained | 24.0 | 455.7 | 877112 | visited True, row True, key True | 0.7629 | 0.1215 | 0 | - |
| `B:t8:25bb:turn:multiway:facing-bet` | preflop-rooted | 100000 | not usable | insufficiently-trained | 5.8 | 232.8 | 1745224 | visited True, row False, key True | None | None | None | the hero hand has a key but no stored row |
| `B:t8:25bb:turn:multiway:facing-bet` | preflop-rooted | 250000 | not usable | insufficiently-trained | 19.6 | 581.5 | 4465739 | visited True, row False, key True | None | None | None | the hero hand has a key but no stored row |
| `B:t8:25bb:turn:multiway:facing-bet` | postflop-rooted | 100000 | usable | insufficiently-trained | 12.5 | 221.5 | 157858 | visited True, row True, key True | 0.8275 | 0.4527 | 0.0092 | - |
| `B:t8:25bb:turn:multiway:facing-bet` | postflop-rooted | 250000 | usable | insufficiently-trained | 35.0 | 455.7 | 213068 | visited True, row True, key True | 0.8739 | 0.2643 | 0 | - |
| `B:t8:25bb:river:single-raised:first` | preflop-rooted | 100000 | not usable | insufficiently-trained | 6.7 | 221.5 | 1642068 | visited True, row False, key False | None | None | None | the hero hand has no stored row (its key was never created) |
| `B:t8:25bb:river:single-raised:first` | preflop-rooted | 250000 | not usable | insufficiently-trained | 19.3 | 455.7 | 4097565 | visited True, row False, key False | None | None | None | the hero hand has no stored row (its key was never created) |
| `B:t8:25bb:river:single-raised:first` | hu-dcfr | 100000 | NOT RUN | - | - | - | - | - | - | - | - | NOT RUN: the hu-dcfr route (mwcli --hu-* verbs of package S2) is run only with --run-hu |
| `B:t8:25bb:river:single-raised:first` | hu-dcfr | 250000 | NOT RUN | - | - | - | - | - | - | - | - | NOT RUN: the hu-dcfr route (mwcli --hu-* verbs of package S2) is run only with --run-hu |
| `B:t8:25bb:river:single-raised:first` | hu-mccfr | 100000 | usable | approximate | 10.1 | 221.4 | 151 | visited True, row True, key True | None | 0.0005 | 0 | - |
| `B:t8:25bb:river:single-raised:first` | hu-mccfr | 250000 | usable | approximate | 25.9 | 455.7 | 150 | visited True, row True, key True | None | 0.0004 | 0 | - |
| `C:c6:100bb:rake:river-multiway-facing-bet` | preflop-rooted | 100000 | not usable | insufficiently-trained | 15.1 | 456.9 | 3584777 | visited False, row False, key True | None | None | None | the hero node was never visited in 100000 deals; the hero hand has a key but no stored row |
| `C:c6:100bb:rake:river-multiway-facing-bet` | preflop-rooted | 250000 | not usable | insufficiently-trained | 38.5 | 1164.3 | 8880614 | visited False, row False, key True | None | None | None | the hero node was never visited in 250000 deals; the hero hand has a key but no stored row |
| `C:c6:100bb:rake:river-multiway-facing-bet` | postflop-rooted | 100000 | usable | approximate | 26.1 | 434.4 | 2522 | visited True, row True, key True | None | 0.0127 | 0.0041 | - |
| `C:c6:100bb:rake:river-multiway-facing-bet` | postflop-rooted | 250000 | usable | approximate | 62.9 | 919 | 2530 | visited True, row True, key True | None | 0.0054 | 0 | - |

| cell | study | first usable budget | budget pairs B -> 2B |
|---|---|---|---|
| `C:t8:25bb:facing-3bet` | preflop-rooted | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:flop:3bet:facing-bet` | preflop-rooted | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:flop:3bet:facing-bet` | hu-dcfr | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:flop:3bet:facing-bet` | hu-mccfr | 100000 | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:flop:multiway:first` | preflop-rooted | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:flop:multiway:first` | postflop-rooted | 100000 | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:turn:multiway:facing-bet` | preflop-rooted | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:turn:multiway:facing-bet` | postflop-rooted | 100000 | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:river:single-raised:first` | preflop-rooted | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:river:single-raised:first` | hu-dcfr | None | none (100k -> 250k is not 2B: NOT RUN) |
| `B:t8:25bb:river:single-raised:first` | hu-mccfr | 100000 | none (100k -> 250k is not 2B: NOT RUN) |
| `C:c6:100bb:rake:river-multiway-facing-bet` | preflop-rooted | None | none (100k -> 250k is not 2B: NOT RUN) |
| `C:c6:100bb:rake:river-multiway-facing-bet` | postflop-rooted | 100000 | none (100k -> 250k is not 2B: NOT RUN) |

What the smoke subset shows (source: scratch `C/out/d62-smoke.jsonl`):

- **Preflop-rooted (the 6.4 tree): 0 of 12 entries usable at 100,000 and 250,000 deals.** Each of the 6 cells still has no usable hero row on 5.36, with the specific reasons:
  - `C:t8:25bb:facing-3bet`: a stored row without an average at both budgets.
  - `B:t8:25bb:flop:3bet:facing-bet`:
    - 100,000: key but no row
    - 250,000: a row without an average
  - `B:t8:25bb:flop:multiway:first`: an exactly uniform average.
  - `B:t8:25bb:turn:multiway:facing-bet`: key but no row.
  - `B:t8:25bb:river:single-raised:first`: no key.
  - `C:c6:100bb:rake:river-multiway-facing-bet`: the hero node was never visited.
- **Postflop-rooted (linked MCCFR): 6 of 6 usable under the T rule, 2 of 6 with quality checks** (the cash river with rake). These are the 3-live cells at both budgets. The largest stage range fallback share is 0.0092.
- **hu-mccfr comparison rows: 4 of 4 usable under the T rule, 2 of 4 with quality checks** (the river). These are labelled and are NOT the hu-dcfr route.
- **hu-dcfr: 4 of 4 NOT RUN.**
- **Budget stability.** No 2B pair was run (100,000 -> 250,000 is x2.5), so the quality check is NOT RUN.
  - For information only, the largest action-frequency change between 100,000 and 250,000 deals:
    - turn multiway: 0.1842
    - cash river with rake: 0.146
    - flop multiway: 0.1133
    - heads-up river: 0.0581
    - heads-up flop: 0.0014
  - The strategies are therefore still moving at these budgets.
- **Quality class (one run).**
  - `approximate`: the heads-up river and the cash 3-live river. Their EV is exact, and the ev-ci95 check passes at 0.
  - `insufficiently-trained`: the other usable rows. ev-ci95 fails, and for two of them continuation-fallback also fails.

### 3.4 Cost estimate for the full study (extrapolation, not measured)

- Method: linear extrapolation of the measured analysis wall time per deal (the whole analyze() call: engine runs plus the Workbench chain; the report labels it "analysis wall time", fix pass C-R11) (largest measured budget of the same cell and study, else the mean of the same study and street, else the mean of the same study on the other streets); hu-dcfr entries NOT RUN are excluded.
- Rates from the smoke subset (ms per deal, by study and street): `{"preflop-rooted preflop": 0.07401, "preflop-rooted flop": 0.07906, "hu-mccfr flop": 0.0867, "postflop-rooted flop": 0.09592, "preflop-rooted turn": 0.07824, "postflop-rooted turn": 0.1401, "preflop-rooted river": 0.1157, "hu-mccfr river": 0.1037, "postflop-rooted river": 0.2518}`.
- Plan: 595 entries over budgets 100000, 250000, 500000, 1000000, 2000000 (hu-dcfr excluded): about **12.9 h** of analysis wall time at 1 thread (0 entries without a measured rate are not counted). This is an extrapolation: table growth is not linear in deals, and the memory limit at 2048 MiB is expected to stop the largest preflop-rooted trees before 2,000,000 deals (section 3.5), which shortens those runs and makes them unusable.
- With 4 shards on 4 machines (`--shard i/4`) the wall time divides accordingly; on this shared machine only one engine run at a time is allowed.

### 3.5 The 731,132-deal limit check: 5.35 vs 5.36, same spec and budget

Spot: examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl action 7 (the first-integration tree, default menus). Spec SHA-256 `07aa001bd9171ef384e74ca2a14c5ad8565d5272617f57a4c274a497cae2f7f6` (6.4 translator, default menus). 1000000 deals, memory argument 2048 MiB, 1 thread, through `analysis/mwcli-bridge.cjs train` (states removed by the bridge; work dir removed: True). Source: scratch `C/out/d62-limit-fi.json`, copied to `evidence/0.37.0-m65/coverage/d62-limit-fi.json`.

| engine | build | program SHA-256 | completed | deals reached | table limit | rows | states | table MiB | peak RSS MiB | wall s | state SHA-256 |
|---|---|---|---|---:|---|---:|---:|---:|---:|---:|---|
| 5.35 | 2e68f567199245a4 | `28c32ebe60e17a06...` | False | 731132 | True | 10632932 | 136777 | 1157.469 | 1312 | 38.450812 | - |
| 5.36 | ef359583d4288fdc | `8f45f9d3d63ff4ed...` | True | 1000000 | False | 14384778 | 140696 | 1421.927 | 1467.6 | 54.20213 | `97a6be23aa077325...` |

The release record of 5.36 (`<dev>/em536/src/RELEASE-5.36.md`, run with 2 threads) says that on this tree at 2048 MiB, 5.35 stops at 731,132 deals and 5.36 completes 1,000,000. This check, with 1 thread, reproduces that:

| | deals reached | rows | table MiB | peak RSS MiB (release record) | state |
|---|---:|---:|---:|---:|---|
| 5.35 | 731,132 (`limitReached`) | 10,632,932 | 1157.469 | 1312 (1311.9) | none (refused) |
| 5.36 | 1,000,000 | 14,384,778 | 1421.927 | 1467.6 (1468.8) | 846,208,395 bytes, SHA-256 `97a6be23aa077325a40aa16e968d6415b61bcc9e0354e425d59dabd25fd357b9` |

- The 5.35 rows and table MiB are those of the release record and of `MEASURED_FIRST_INTEGRATION` in `src/solver-translate-535.js`.
- The 5.36 state SHA-256 is the one the release record gives for 5.36 at 2048 MiB and 5.35 at 4096 MiB. One thread and two threads give the same state, because the shared action stream trains on one thread.
- The bridge removed the state after the run.
- The first-integration spot is the tree the release record names.

#### 3.5.1 Limit checks on the actual cells (fix pass C-R3)

The reviewer asked for the same check on cells of the study itself. `--limit-check` now takes a comma list of `--spot` cell ids; each cell is translated with the 6.4 translator (`src/solver-translate-535.js`, the preflop-rooted tree of the study) and trained once per engine through the bridge, memory argument 2048 MiB, 1 thread (states removed; work dir removed: true). Sources: `evidence/0.37.0-m65/coverage/d62-limit-cells-500k.json` (500,000 deals: `C:c8:100bb:facing-4bet`, one of the 62 cells, and `A:c8:100bb:BB:first-in`, which is not one of the 62 but is one of the 134 sample cells that the 6.5 default run refuses with `solver-training-incomplete`, section 2.3) and `d62-limit-largest62-2m.json` (2,000,000 deals, the largest budget of the plan: `C:c6:100bb:rake:river-multiway-facing-bet`, the smoke cell with the largest preflop-rooted table at 250,000 deals (8,880,614 rows), and `B:c8:100bb:flop:multiway:first`, a 100bb 8-handed cell of the 62 chosen as a second deep tree; the tables of the other 62 cells were not measured, so "largest" is claimed only for the smoke cell). The spec SHA-256 of each cell equals the one the analyzer used for the same cell (the `A:c6`, `C:c6`, `B:c6` cells translate to the same specs as their `c8` versions).

| cell | deals | engine | completed | deals reached | rows | log2 rows | table MiB | peak RSS MiB | wall s |
|---|---:|---|---|---:|---:|---:|---:|---:|---:|
| `A:c8:100bb:BB:first-in` (spec `3b60f48444b0...`) | 500000 | 5.35 | false | 226090 | 9818594 | 23.227085 | 1171.904 | 1374.2 | 21.5 |
| | | 5.36 | false | 379063 | 16777206 | 23.999999 | 1711.126 | 1760.2 | 38.7 |
| `C:c8:100bb:facing-4bet` (spec `b673e5f3da79...`) | 500000 | 5.35 | false | 303613 | 14485789 | 23.788135 | 1534.396 | 1596.7 | 39.9 |
| | | 5.36 | false | 355513 | 16777181 | 23.999997 | 1705.391 | 1760.3 | 45.6 |
| `C:c6:100bb:rake:river-multiway-facing-bet` (spec `33ddb1637e81...`) | 2000000 | 5.35 | false | 243909 | 8676575 | 23.048694 | 1098.35 | 1410.7 | 21.3 |
| | | 5.36 | false | 513867 | 16777187 | 23.999998 | 1729.578 | 1776.9 | 46.5 |
| `B:c8:100bb:flop:multiway:first` (spec `92b2688a4860...`) | 2000000 | 5.35 | false | 277879 | 9184710 | 23.130803 | 1125.647 | 1399.3 | 24.4 |
| | | 5.36 | false | 532089 | 16777187 | 23.999998 | 1705.771 | 1753.2 | 47.0 |

- Every run stops with `limitReached` (`solver-training-incomplete`); no state is written.
- 5.36 reaches 1.2 to 2.1 times as many deals as 5.35 on the same spec and memory argument.
- On 5.36 every one of these trees stops just below 2^24 = 16,777,216 rows. That is the next hash growth: the hash grows at load factor 0.5, and growing to 2^26 slots needs 768 MiB more than the 2048 MiB budget allows (`grow()` in `em536/src/source/native/mw.cpp`, the budget check before the resize). So at 2048 MiB these preflop-rooted trees are capped at about 16.8 million rows on 5.36, whatever the budget; with 1 thread they reach that within 360,000 to 530,000 deals.
- The 3.4 cost estimate is therefore an upper bound for the preflop-rooted study: its runs above about 500,000 deals stop early and are not usable.

## 4. Quality integration (review finding Q-4)

`analysis/linked-analyzer.cjs` now attaches the one-run checks of `analysis/quality.cjs` to `coverage.quality` of every native result where one run can compute them:

- `checks`, `qualityClass` and `qualityClassification` {rule, reasons, failed, notRun}
- `oneRunChecks` and `attachQuality` are exported

Which checks run:

| route | checks |
|---|---|
| MCCFR (preflop and postflop) | row-trained and visits (`--node`); ev-ci95 and continuation-fallback (`--ev`); range-fallback from the linked stages (NOT RUN for a preflop root). ev-ci95 is a threshold in bb (2 % of the pot), so it runs only when the EV utility is chip EV in BB; for an ICM `--ev` (utility `{"model":"icm","unit":"payout units"}`) it is NOT RUN with the reason, and continuation-fallback still runs (fix pass C-R1) |
| DCFR | row-trained and visits by construction; ev-ci95 = 0 (exact within the tree); hu-exploitability from `--hu-solve` / `--hu-check64` |
| either | hu-exploitability on MCCFR and multiway-deviation-gain: NOT RUN (one analysis does not compute them); seed and budget stability: NOT RUN (study tools only) |

The gate (`opts.qualityGate`):

- `enforce` is the default (fix pass C-R2; design 3.4 asks for `insufficiently-trained` when a check fails). A failed check makes the result an `insufficiently-trained` refusal, with the numbers kept only as withheld detail.
- `record` is an explicit opt-in for study tools and tests. It attaches the checks and class and keeps the package T result class; a failed check adds the warning `quality-check-failed`.
- `coverage.quality.gate` records which gate produced the result.
- The package T CLI `tools/analyze-hand-0370m65.cjs` has `--quality-gate enforce|record`. The study tools `solver-coverage-0370m65` (`--gate`, default `record` so that the before/after columns compare the T rule) and `decisions62-0370m65` (`record`, both counts reported) pass the gate explicitly.
- Expectation change: the real 20,000-deal linked tests of package T (`REAL 5.35 / 5.36 linked preflop -> flop` and the heads-up override run in `tests/linked-analysis-0370m65.test.cjs`) test the T chain at a budget where the sampled EV ci95 is wider than 2 % of the pot. They now pass `qualityGate: 'record'` and assert `coverage.quality.gate === 'record'`; their T assertions are unchanged (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md`, package C).
- Package T's thresholds and classes are unchanged.
- `analysis/analyzer.cjs` has an additive `opts.onEngineOutputs(kind, value)` hook (translation, train, node, ev) that the linked analyzer and the study tools use. It is never part of a result, and a listener error never changes the analysis.

Tests: `tests/linked-quality-0370m65.test.cjs`

- `oneRunChecks` on recorded 5.36 `--node` / `--ev` outputs, with passing and failing cases
- the option, and `attachQuality`
- the gate default and `coverage.quality.gate`
- an ICM `--ev` output recorded from 5.36 (`tests/fixtures/m65/coverage/ev-icm-C-t6-10bb-facing-jam.json`, `C:t6:10bb:icm:facing-jam`): ev-ci95 NOT RUN with the reason, continuation-fallback PASS (before the fix, the real analysis of this cell compared the 32.588 payout-unit half width with 0.042 bb, 2 % of the 2.1 bb pot, and FAILed)
- a fake heads-up DCFR run under both gates and the default, including a tampered `--hu-check64` (exploitability 1.5 % of the pot): `record` gives approximate with the warning, `enforce` and the default give insufficiently-trained
- a fake multiway linked chain (`tests/fixtures/m65/fake-engines/fake-mw-chain.sh`, replaying 5.36 outputs recorded from `first-in-CO` at 20,000 deals, `tests/fixtures/m65/mw-chain/`): under `record` approximate with ev-ci95 FAIL (1.0011 bb against 0.166 bb); under `enforce` and the default insufficiently-trained
- a real-engine test (skipped without `EIGHTMAX_M65_MWCLI`): `record` keeps the class with the warning, and `enforce` and the default withhold the result; ev-ci95 is asserted to FAIL

## 5. Tests

| file | what it covers |
|---|---|
| `tests/coverage-matrix-0370m65.test.cjs` | features from the recorded capabilities and the 5.35 profile; simulator defaults; replay of every built cell; straddle, rake, ICM, live players, side pots and antes; the full fingerprint; the command line; the default-path class and the NOT RUN list (fix pass) |
| `tests/solver-coverage-0370m65.test.cjs` | routing; a fake analyzer (retry ladder, hu NOT RUN, the labelled fallback row, resume); the report against a PC fixture (both usable columns, refused trainings, `--gate`, `--engine-of`); `--run-hu` end to end with `fake-hu.sh`; the command line; one real cell (skipped without an engine) |
| `tests/decisions62-0370m65.test.cjs` | the 62 cells; entries and shards; arguments; fake analyzers fed recorded engine outputs (the record, reasons, the table limit, budget stability); the effective limits (`--mem 1024`), the ICM EV unit, `budgetMeaning`, multi-cell limit checks; `--run-hu` end to end with `fake-hu.sh`; the report and the cost; one real entry (skipped without an engine) |
| `tests/linked-quality-0370m65.test.cjs` | section 4 |

All tests use fixtures and no network, and skip with a reason when no engine is set. One earlier expectation changed in the fix pass: the two real-engine linked tests of package T now pass `qualityGate: 'record'` (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md`, package C).

### 5.1 Workbench suite compared with 72cd5ee (fix pass C-R5: every file)

The first version of this section ran only 97 of 211 files (a word filter). In the fix pass **every `tests/*.test.cjs` file was run on both trees**, one `node --test` process per file, 2 files at a time, Node 22 (`/opt/node22/bin/node`), no engine variables (`EIGHTMAX_M65_MWCLI`, `EIGHTMAX_M64_MWCLI`, `EIGHTMAX_M65_MWCLI_SHA256` unset). So that nothing could listen on a port:

- the whole run is inside a fresh, empty network namespace (`unshare -n`): no interface is up, so no port of this machine can be reached;
- every node process loads a guard (`NODE_OPTIONS=--require`, `evidence/0.37.0-m65/coverage/noport-guard.cjs.txt`) that makes a TCP `listen`, a UDP `bind`, and the start of Xvfb / `python -m http.server` throw `EACCES` "no-port guard". Unix-socket and named-pipe paths are allowed (they are not ports).

Runner: `run-suite-files.sh.txt`; comparison: `cmp-suite.cjs.txt` (by file, test name and status ok / not ok / SKIP); outputs: `suite-files-base72.tgz`, `suite-files-this.tgz`, `suite-compare.json`.

| tree | files | tests | pass | fail | skipped |
|---|---:|---:|---:|---:|---:|
| 72cd5ee (`git archive`, scratch `C/base72b`) | 204 | 1769 | 1559 | 67 | 143 |
| this package (pkg-c working tree, fix pass) | 211 | 1843 | 1627 | 67 | 149 |

- **New failures compared with 72cd5ee: none.** Every test of the 72cd5ee run has the same name and status in this run; no test changed status, none is missing.
- The 7 extra files are the new 6.5 tests on this branch (package Q: `convergence-0370m65`, `quality-0370m65`, `reference-games-0370m65`; package C: `coverage-matrix-0370m65`, `decisions62-0370m65`, `linked-quality-0370m65`, `solver-coverage-0370m65`): 69 tests, 63 pass, 6 skip (real-engine tests without an engine variable). 5 more tests are package T fix tests in existing files; they pass.
- **The 67 failures are the same in both trees, in 17 files.** They are the tests the guard stops (NOT RUN in effect: their listening part was not exercised) and the release-manifest checks:
  - refused by the guard (TCP listen; 60 tests): `analysis-service-0370m64` (7 of 8), `engine-manager-0370m65` (1 of 18: "analyzer and service wiring ... service engine API"), `executor` (1 of 14: QA mode over real HTTP), `full-hand` (2 of 14: QA mode over HTTP), `host-probe-0370m62` (2 of 4), `host-trace-0370m61` (2 of 10), `raw-transport-0370m63` (6 of 6), `screen-capture` (1 of 16: HostCaptureSource with a mock host), `solver-analysis-ui-0370m64` (1 of 4: served by the analysis service), `solver-faults-0370m64` (37 of 45)
  - the release manifest (7 tests, expected until package R; `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md`): `release-033`, `release-0362m3`, `release-0370m3`, `release-0370m4`, `release-0370m5`, `release-0370m6`, `release-integrity-0362m31` (1 each)
- The other tests of those 17 files ran and pass in both trees.

Real-engine runs of the tests after the fix pass (1 thread, one file at a time, one engine at a time):

- `EIGHTMAX_M65_MWCLI` = 5.36 `ef359583d4288fdc`: the four package C files, 37 of 37 pass, including the real tests (`real-c-fix.tap`).
- `tests/linked-analysis-0370m65.test.cjs` (package T) with 5.35 `2e68f567199245a4` (`EIGHTMAX_M64_MWCLI`) and 5.36 `ef359583d4288fdc`: 14 pass, 1 skip (the heads-up DCFR test: that build has no `huSolver`) (`real-t-linked.tap`). The two tests changed in the fix pass pass with `qualityGate: 'record'`.
- The same file and `linked-quality-0370m65` with the S2 build `5a3e3ca9760c913f`: 19 pass, 2 skip (5.35 not set), 2 fail (`real-s2-linked.tap`): "REAL heads-up turn with the MCCFR fallback" (the warning `mw-route-for-heads-up` is not there) and "REAL heads-up DCFR linked preflop -> flop". **Both fail in the same way on 72cd5ee** with the same engine (`real-s2-linked-base72.tap`: 8 pass, 2 skip, 2 fail), so they are not caused by package C; they are package T tests against the S2 build (open issue).

## 6. Not run

- **hu-dcfr rows on `ef359583d4288fdc`**: NOT RUN (no `huSolver`). On the S2 build `5a3e3ca9760c913f` (section 2.4) the 50 cells ran at the 6.4 settings; NOT RUN: the 40 cells whose DCFR memory estimate is above 2048 MiB (at any memory argument this machine allows), the 48 other cells at the 6.5 default budgets, and the 220 hu-dcfr entries of the 62-decision study (smoke subset included).
- **The full 62-decision study** (815 entries): NOT RUN. Only the smoke subset (26 entries) ran; section 3.4 has the estimate. Budgets above 250,000 in the study, and 4,000,000 deals: NOT RUN.
- **The 134-cell sample on Windows or with 5.35**: NOT RUN in package C. The before column is the PC file.
- **The labelled heads-up MCCFR comparison rows for the 134 cells** (`--hu-mw-fallback`): NOT RUN. For the study they ran in the smoke subset only.
- **More than one solver thread**: NOT RUN in the measurements. The real-engine linked tests of package T (20,000 deals, threads 2) ran as a short labelled check of the Q-4 change, once before and once in the fix pass (section 5.1).
- **The listening part of 60 Workbench tests in 10 files** (section 5.1): stopped by the no-port guard in both trees, so NOT RUN in effect. Every other test of every file ran.

## 7. Evidence files

Small copies of the scratch outputs are in `evidence/0.37.0-m65/coverage/`. The `.gz` files are `gzip -9 -n` copies of the JSON Lines files and TAP logs.

| file | content |
|---|---|
| `coverage-matrix.md`, `coverage-matrix.json.gz` | the static matrix (section 1) |
| `c2-m64.md`, `c2-m64-report.json`, `c2-m64.jsonl.gz` | the 134 cells at the 6.4 settings, re-run in the fix pass (section 2.2) |
| `c2-m65-default.md`, `c2-m65-default-report.json`, `c2-m65-default.jsonl.gz` | the 134 cells at the 6.5 default budgets (section 2.3) |
| `c2-m65-default-mem1024-partial.jsonl.gz` | the abandoned first attempt at 1024 MiB (section 2.3) |
| `d62-smoke.md`, `d62-smoke-report.json`, `d62-smoke.jsonl` | the smoke subset of the 62-decision study, with the cost estimate (sections 3.3 and 3.4) |
| `d62-limit-fi.json` | the 731,132-deal limit check (section 3.5) |
| `d62-limit-cells-500k.json`, `d62-limit-largest62-2m.json` | the per-cell limit checks of the fix pass (section 3.5.1) |
| `c2-m64-enforce.md`, `c2-m64-enforce-report.json`, `c2-m64-enforce.jsonl.gz` | the 134 cells at the 6.4 settings under qualityGate `enforce` (fix pass, section 2.2) |
| `c2-hu50-m64-s2.md`, `c2-hu50-m64-s2-report.json`, `c2-hu50-m64-s2.jsonl.gz`; `c2-hu2-m65-default-s2.*` | the heads-up cells on the S2 build `5a3e3ca9760c913f` (fix pass, section 2.4) |
| `c2-m65-default-fixpass-rerun.jsonl.gz` | the 8 cells re-run at the 6.5 default budgets in the fix pass (section 2.3); their rows are also merged into `c2-m65-default.jsonl.gz` |
| `suite-files-base72.tgz`, `suite-files-this.tgz`, `suite-compare.json`, `noport-guard.cjs.txt`, `run-suite-files.sh.txt`, `cmp-suite.cjs.txt` | the every-file suite runs of section 5.1 (fix pass; they replace the earlier `suite-base72.tap.gz` and `suite-this.tap.gz` of the word-filtered run) |
| `real-c-tests.tap`, `real-lq.tap` | the real-engine runs of the package C tests before the fix pass |
| `real-c-fix.tap`, `real-t-linked.tap`, `real-s2-linked.tap`, `real-s2-linked-base72.tap` | the real-engine test runs of the fix pass (section 5.1) |

## 8. Fix pass (review findings C-R1 to C-R11)

| finding | what was wrong | change | test |
|---|---|---|---|
| C-R1 | ev-ci95 judged ICM `--ev` outputs (payout units) against a threshold in bb | `oneRunChecks` takes the utility; for a utility other than chip EV in BB, ev-ci95 is NOT RUN with the reason (continuation-fallback still runs). The study rows record `evUnit`, and `evCi95HalfMaxBB` is null for a non-chip EV. Section 2.2 sentence corrected | `linked-quality-0370m65`: recorded 5.36 ICM `--ev` (`ev-icm-C-t6-10bb-facing-jam.json`) |
| C-R2 | the default gate `record` gave results with failed checks the class approximate | default `qualityGate` is `enforce`; `coverage.quality.gate`; `--quality-gate` in the T CLI; the study tools report "usable (T rule)" and "usable with quality checks" as two columns everywhere | `linked-quality-0370m65` (default, fake multiway chain, fake DCFR, real); `linked-analysis-0370m65` expectation change (TEST-EXPECTATION-CHANGES) |
| C-R3 | the limit check ran only on the first-integration spot; the refused trainings had no deals reached, rows or table MiB | `--limit-check` on a list of cells; solver-coverage rows carry `trainings` (refused ones included); section 3.5.1 and the refused-trainings table of section 2.3 | `solver-coverage-0370m65`, `decisions62-0370m65` (multi-spot limit checks with fake engines) |
| C-R4 | no mapping from 57 + 5 to 47 + 10 + 5 | section 3.1 table and per-group cell lists, from the PC `coverage.json` flags | the numbers come from the PC file (42 + 4 + 1 = 47, 10, 5) |
| C-R5 | 114 of 211 files were dropped by a word filter | every `tests/*.test.cjs` file was run on both trees under a no-port guard (section 5.1) | section 5.1 |
| C-R6 | the matrix class `exact` read as the design result class; `precomputed` was 0 by construction | the support-class note; per cell `defaultPath` (the class the default Workbench path returns: precomputed 379, trained 1595, unsupported 802) | `coverage-matrix-0370m65` |
| C-R7 | rake caps by players was listed as unsupported | moved to a NOT RUN list (the recorder does not exercise it; the simulator and translators support it) | `coverage-matrix-0370m65` |
| C-R8 | study rows recorded the default memory and threads whatever was given | `summariseEntry` records the effective `--mem`, `--threads`, `--ev-samples`; the report `run` block names its source | `decisions62-0370m65` (`--mem 1024`) |
| C-R9 | `--run-hu` with an engine that lists `huSolver` was never run; the hu-dcfr budget was undocumented | `budgetMeaning` / `HU_DCFR_BUDGET`; end-to-end `--run-hu` with `fake-hu.sh` in both tools | `solver-coverage-0370m65`, `decisions62-0370m65`. The 50 HU cells were run on the S2 build `5a3e3ca9760c913f` (section 2.4) |
| C-R10 | the real gate test returned early if nothing failed; no enforce test on the postflop MCCFR path or a failing DCFR | the early return is removed (ev-ci95 must fail); fake multiway chain (`fake-mw-chain.sh` + recorded 5.36 outputs) under record / enforce / default; fake DCFR with a tampered `--hu-check64` | `linked-quality-0370m65` |
| C-R11 | "engine wall" was the whole analysis | labelled "analysis wall time"; `analysisWallSeconds` and `finalStagesTrainingWallSeconds` | `solver-coverage-0370m65` |
