# 0.37.0 Milestone 6.5 - postflop decisions: routes, linked analysis and model assumptions

Package T of Milestone 6.5 (design sections 3 and 7.2). This is OFFLINE replay analysis of recorded hands. Nothing here plays,
and nothing is sent to a table: `nativeDecisionExecution` stays false and every result has `gtoClaim: false` and
`accuracyVerified: false`. No result is called "GTO". This document gives no GTO percentage.

| Part | File |
|---|---|
| translation, routes, DCFR tree model | `src/solver-translate-536.js` (browser module, pure) |
| linked analysis | `analysis/linked-analyzer.cjs` (`analyzeLinked`, alias `analyze536`) |
| heads-up DCFR verbs | `analysis/mwcli-bridge.cjs` `VERBS_HU` (`--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64`) |
| result version 2 | `src/solver-analysis-result.js` (`makeV2`, `RESULT_CLASSES`; version 1 results are unchanged and still validate) |
| decision validation | `src/decision-validator.js` `validate(dp, result, {rootStreet})` |
| command line | `tools/analyze-hand-0370m65.cjs` |
| independent reference | `tools/standalone-spec-0370m65.py` (Python 3 standard library only) |
| tests | `tests/solver-translate-0370m65.test.cjs`, `tests/linked-analysis-0370m65.test.cjs` (fixtures in `tests/fixtures/m65/`) |

The 6.4 entry points (`createAnalyzer`, `analyze`, `createService`, `translate`, `checkNode`, `mapNodeActions`) and their tests are
unchanged.

## 1. Routes

`translate536(dp, opts)` picks the route from the root street R (`opts.rootStreet`, default the decision street) and the number of
live seats at the start of R. It never throws. A refusal is `{ok: false, code, reason}`.

| Root street | Live seats at R | Route | Engine |
|---|---|---|---|
| preflop | any | `preflop-mccfr` | the 6.4 translation, byte for byte (`translate535`). The test compares every preflop decision of the 40 scenarios and the example hands. |
| flop / turn / river | 3..6 | `mw-mccfr-postflop` | mwcli spec protocol 4 (protocol 5 with cash rake), `rules.pre: false`, weighted ranges |
| flop / turn / river | 2 | `hu-dcfr` | the EightMax heads-up DCFR solver (`solver.c` / `cfg.c`, mwcli `--hu-solve`), which needs `capabilities.huSolver` |
| flop / turn / river | more than 6 | refused `unsupported-players` | |

Refusal codes (on top of the 535 codes): `missing-ranges`, `invalid-ranges`, `unsupported-players`, `unsupported-street-root`,
`unsupported-dead-money`, `engine-feature-missing`, `no-decision`, `invalid-route`, and for postflop roots the 535 code
`unsupported-ante-side-pot` (section 2). Options: `rootStreet`, `ranges`, `heroFloor` (0 < x <= 1, default 1e-3), `route` (only
`mw-mccfr-postflop` for a heads-up spot, which is labelled), `menus`, `payoff` (chip only for postflop roots), `features` (the
engine's capability flags `{huSolver, postflopRoot, weightedRanges}`; a flag that is `false` refuses the route that needs it with
`engine-feature-missing`; the linked analyzer always passes the selected engine's flags).

## 2. The postflop root (multiway MCCFR)

The table at the start of R, as mw.cpp `parseRules` reads it. This was checked with the 5.35 Linux mwcli: `node.committed` counts
from the root, `node.prior` is reported separately, and `node.board` is the whole board.

- **Live seats** are the dealt-in seats that did not fold before R, in **postflop order**: engine seat 0 is the first live seat left
  of the button. An all-in seat is live, with nothing behind (`stacks` 0), and never acts.
- **stacks** are the chips behind at the start of R. **prior** is what each live seat put in on earlier streets (blinds and bets,
  without antes). `posted`, `ownAnte` and `anteOf` are 0.
- **Antes.** The Workbench ledger (`src/hand-ledger.js` `pots()`) counts an individual ante in its seat's total, so individual antes
  are side-pot layers; only the big-blind ante is dead money. The postflop root puts every ante into `common`. That is exact only
  when every live seat paid the full ante (then every live seat is eligible for every ante either way). A live seat that paid less
  than another seat's ante (all-in for less than the ante) is refused `unsupported-ante-side-pot` (both routes, every root; the
  Python reference agrees). Fixture `tests/fixtures/m65/short-ante.jsonl`: ante 20 chips, UTG starts with 10 chips. Before this
  rule the translation gave UTG a share of all 1.5 bb of antes, the ledger only 0.8 bb.
- **Dead money.** `common` holds every ante (see above) plus every folded wager that is at most every live seat's prior. Merging such a wager is exact, because every live seat is eligible for it either way, and
  it is labelled. A folded wager above the smallest live prior stays a side-pot layer in `rules.folded`: a short all-in seat cannot
  win it. Fixture `tests/fixtures/m65/folded-layer.jsonl` has UTG all-in for 3 bb, UTG+1 folds 8 bb, and HJ and BTN go on for 20 bb.
  That gives `folded [8]`, `prior [3, 20, 20]` and `stacks [0, 30, 30]`, with `pot0` = 1.5 + 43 + 8 = 52.5 bb. The 5.35 mwcli
  trains it, and its node checks pass.
- **Chip conservation (pot0 rule).** `pot0 = common + sum(prior) + sum(folded)`. That equals every chip put in before R: antes plus
  blinds plus every recorded wager before R. It is checked independently from the recorded history on every multiway root of the
  scenarios. For every live seat, `prior + stacks = start stack - ante`.
- **Bet sizes.** These come only for streets >= R: the 535 menus (flop, turn and river bets of 33 / 66 / 100 % of the pot plus
  all-in, raises 3x plus all-in, cap 2). Every recorded size is added (or replaces the nearest size) under the 535 recorded-size
  rule, and the changes are listed in `changes`.
- **Ranges.** `opts.ranges[tableSeat] = {weights, source}` is required for every live seat. `weights` is 1326 numbers in comboId
  order or `{comboId: w}`. `source.kind` is `native-linked`, `uniform` or `user`, and `uniform` adds the assumption
  "assumption: uniform ranges".
  - `hands[seat]` = `[comboId, a, b, weight]` for each combo with weight > 0 and no board card, sorted by comboId. Board combos are
    blocked.
  - The hero's cards are NOT removed from the opponents' lists: the engine deals conflict-free.
- **Hero floor.** When the hero's combo has weight 0, or a weight below `heroFloor` x the mean weight of its list, it is set to that
  floor. It is labelled `hero-hand-weight-floored {original, used}`, so the hand has a strategy to report.

`checkNode536(tr, out, {requireRow})` compares the engine's `--node` answer with the translated node:
- actor, street, pot, price, behind / committed / prior, board and actions
- the recorded line from R (engine seat, slot and amount of each step)
- the hero's hand item (and, with `requireRow`, that it has a trained row)

## 3. The heads-up DCFR cfg

- **board**: the cards of R.
- **pot**: everything in the middle at R (antes, blinds, folded wagers), in bb.
- **stack**: the EFFECTIVE stack behind, the smaller of the two.
- **ranges**: `[OOP, IP]`, 1326 weights each. OOP is the first to act postflop.
- **sizes** (cfg.c strings, `HU_DEFAULT_SIZES`):

  | Street | Bets | Raises |
  |---|---|---|
  | flop | 33 / 66 / all-in | 3x / all-in |
  | turn | 66 / all-in | 3x / all-in |
  | river | 75 / all-in | 3x / all-in |

- **Tree options**: `maxBets` 3, `forceAllin` 0 (no automatic all-in conversion, so recorded amounts stay exact), `gpu` 0, and rake
  per the cash rules.
- **Recorded sizes are added exactly.**
  - A recorded bet becomes a % of the pot in its street and player list.
  - A recorded raise becomes a multiple of the bet faced (1.5 .. 20), or else a % of (pot + to call).
  - `maxBets` is raised as needed, up to 8.
- **The path** is action indices at player nodes and the card index at chance nodes (solver.c `walk` / `s_node_info`).
- **Uncalled excess.** When the hero covers the opponent, the Workbench all-in puts in chips the opponent cannot match. The DCFR
  all-in goes to the effective stack, and `mapNodeActionsHU` maps it to the Workbench all-in (or to the raise that puts the opponent
  all-in), labelled.

**Float32.** The DCFR tree stores amounts in float32. `huEmulate(cfg, path)` is an independent JavaScript model of solver.c
`bAction` / `bStreetEnd` / `allinRule` that rounds every operation with `Math.fround`, as the C code does.
- A recorded amount must equal the tree amount within `DCFR_TOL` = 1e-3 bb.
- That tolerance is above float32 rounding (below 1e-4 bb up to 1000 bb) and above the 3-decimal print of `node_info` (5e-4 bb).
- It is below the solver's own merge distance for actions (0.005 bb).
- Fixture `tests/fixtures/m65/dcfr-tree/reference.json` holds 165 translated cfgs, sampled paths and the hero nodes, printed by
  `node_info` of the compiled 5.36 `solver.c`. The harness source is in the same folder.
- `huEmulate` matches every path of that fixture, with a largest difference of 5e-4 (the print rounding). `checkNode536` accepts all
  165 hero nodes and rejects tampered ones.

`checkNode536` for a DCFR node compares type, player (the hero side), street, pot, committed `c`, remaining `stack`, toCall, board,
actions, the recorded line, the strategy shape and the hero item (the combo at the hero's range index of the cfg list is the hero's
combo). `huNodeValues(tr, out, bb)` turns the engine's node into the decision point's terms: pot = engine pot + the uncalled excess
above the effective stack; price = the hero's street wager (the engine's check / fold amount) + toCall + that excess; hero stack =
the engine's remaining stack + the hero's chips above the effective stack; each snapped to whole chips when within `DCFR_TOL`
(node_info prints 3 decimals). The linked analyzer puts these engine values into `node.pot`, `node.price` and `node.heroStack`, so the
decision validator compares the engine's node with the decision point at chip resolution (all 165 fixture hero nodes agree).

## 4. Linked analysis (`analyzeLinked`)

A preflop decision runs the 6.4 analysis, wrapped as a version-2 result (route `preflop-mccfr`). A postflop decision on street X
with root R runs in stages:

| Stage | What | Ranges out |
|---|---|---|
| 0 | preflop MCCFR study of the recorded preflop line (`budgets.preflop`) | each flop seat's reach at the first flop decision: `engine.ranges` (5.36 `--ranges`, else one `--node` per seat, 5.35). weight = combo weight x the seat's own average-strategy probabilities on the path, with the uniform fallback where a row has no average. `rangeFallbackShare = uniformMass / mass` |
| flop .. street before R | a study rooted at that street with those ranges | 3..6 seats: MCCFR, ranges at the next street as in stage 0. 2 seats: DCFR, ranges propagated along the recorded actions (weight x the probability of each recorded action from `--hu-node`; the next card removes the combos it blocks), cross-checked PER COMBO against the reach the engine prints at the next street's first node: tolerance = 5e-6 (the 5-decimal reach print) + w0 x (k x 5e-5 x 1.001 + 1e-6) + 1e-9, w0 = the combo's weight at the street root, k = recorded actions of its side on the street (one 4-decimal strategy rounding each), never above `RANGE_PROPAGATION_TOL` 2e-3; above it: `range-propagation-mismatch`. Suit isomorphism (solver.c, cfg `iso`, default 1): when the next card is not canonical (a suit permutation that keeps the board and both ranges unchanged, float32 difference within 1e-6, maps it to a smaller card), the engine walks the canonical card's shared subtree and prints each hand's reach as that of its suit twin; the cross-check then compares the engine reach of hand h with the propagated weight (before the card) of twin(h), 0 for a hand that holds the card (twin = the map solver.c uses: the inverse of the first group permutation, in PERM order, that takes the canonical card to the dealt one) (`T6.huChanceIso`, `T6.permCombo`; recorded as `propagationIso` with the identity ratio and the largest twin asymmetry, and named in the stage assumption). The weights passed on are each combo's own. The rounding (4-decimal strategies: a probability below 5e-5 counts as 0) and the number of combos it drops are recorded as a stage assumption |
| final (R) | the study rooted at R with those ranges | MCCFR: hero row from `--node`, EVs from `--ev` (only status `completed` is used). DCFR: hero strategy row and action EVs from `node_info` (`evActions`, relative to folding at this node: fold = 0), exploitability from `--hu-solve` and `--hu-check64` |

`opts.rootRanges` `'uniform'` (or given ranges) replaces the chain: one study at R with those ranges, labelled.

**Stage records** (`result.linked.stages[]`):
- spec / cfg SHA-256 and state / solution SHA-256
- deals or iterations
- time and peak memory (`measurements`)
- rows and states
- range masses, `rangeFallbackShare` per seat, and the SHA-256 of every output range
- the hero row status (final MCCFR stage)
- the exploitability (DCFR)

`result.reproducibility` holds the final hashes, the EV bits and the engine build.

**Result classes** (`resultClass`; named thresholds in `analysis/linked-analyzer.cjs` `THRESHOLDS`):

| Class | When |
|---|---|
| `exact` | not produced by the linked analysis (a trained strategy is an approximation of the solved model) |
| `approximate` | a native calculation whose checks all passed |
| `precomputed` | a precomputed strategy (6.4 preflop source) |
| `insufficiently-trained` | source `none`, no actions shown, the numbers kept only in `source.detail.withheld`, when any of these holds: a stage range has `rangeFallbackShare` > `RANGE_FALLBACK_MAX` (0.25) for any seat (unless `overrideRangeFallback`: then kept, with the warning `range-fallback-override` and a label); the hero node was not visited, or the hero hand has no trained row; the stored MCCFR average is exactly uniform; the DCFR exploitability is above `HU_EXPLOITABILITY_MAX_PCT` (1 % of the pot) after `maxIter` |
| `unsupported` | the model cannot represent the spot (translator code, or `engine-feature-missing` before anything is trained) |
| `error` | identity, process, schema, node or validation failure |

- A heads-up stage needs `capabilities.huSolver`. Without it the request is refused with `engine-feature-missing` before any
  training, unless `huFallback: 'mw-mccfr'`. In that case the MCCFR postflop route is used, labelled `mw-route-for-heads-up`.
- Every recommendation passes `src/decision-validator.js` with `rootStreet` R: the node history must be exactly the recorded actions
  from R. The earlier streets are covered by the stages, and `linked.lineCoverage` checks that.

## 5. Model assumptions

Every result lists the assumptions that apply as `model-assumption` warnings.

- **Ranges.**
  - Linked ranges are the engine's own average strategies on the recorded line. They are only as good as the training budget, and
    the fallback share says how much of each range is uniform.
  - A uniform range is an assumption, not a read of the opponent.
  - The hero floor keeps the hero's hand in its range.
- **Abstraction.**
  - MCCFR (multiway) groups hands by its abstraction (`compact` by default) and samples deals.
  - DCFR keeps every combo's own strategy and solves the whole tree (no sampling, no random seed) for the iterations run.
- **DCFR reproducibility (measured, not assumed).** With the scratch harness (solver.c of the 5.36 tree, generic core) a solve with
  1 thread repeats bit for bit. With 2 or 4 threads a turn-rooted solve (chance nodes) gave a DIFFERENT solution file on every run
  (three 2-thread runs: three solution hashes; exploitability 0.117413 .. 0.117547 % of the pot after 60 iterations), because
  solver.c `pool_run` sums per-thread partial results over dynamically claimed work items. River-rooted solves (no chance node) were
  identical for 1, 2 and 4 threads. Other cores (avx2, sse) were not measured. The result records `reproducibility.seeds.core`,
  `threads` and `bitReproducibleExpected` (true only with 1 thread), and a multi-thread DCFR stage carries a `model-assumption`
  warning. The S2 verbs must be measured again.
- **Bet sizes.** Only the listed sizes plus the recorded ones are in the tree. Other sizes are listed under `not-in-tree`. An
  opponent's unrecorded size is not modelled.
- **Dead money.** Every ante is in the common pot, which is exact only when every live seat paid the full ante (otherwise refused
  `unsupported-ante-side-pot`). Folded wagers are merged into `common` when that is exact, and otherwise kept as `rules.folded`
  side-pot layers.
- **Side pots and all-in seats.** An all-in live seat holds cards and wins only the pots it is eligible for. It never acts.
- **Exact vs approximate.**
  - The translation is exact: chips, order, board and recorded amounts are checked to 1e-9 bb (multiway) or 1e-3 bb (DCFR float32).
  - The strategies are approximations of the solved abstract game. MCCFR sampling depends on the deal budget. DCFR exploitability
    is measured only within its own bet-size tree.
  - Neither is a claim about the real game.
- **Payoff.** Postflop roots use chip EV. ICM is not translated for postflop roots (`unsupported-payoff`).

## 6. Command line

```
node tools/analyze-hand-0370m65.cjs HANDS.jsonl --record N --action K [--budget N | --budget preflop=N,flop=N,turn=N,river=N]
     [--root auto|preflop|flop|turn|river] [--ranges linked|uniform] [--range-method auto|ranges|node] [--hu-fallback refuse|mw-mccfr]
     [--hu-max-iter N] [--hu-target-pct X] [--hu-check-every N] [--hu-core auto|avx2|sse|gen] [--override-range-fallback] [--hero-floor X]
     [--threads N] [--mem-mib N] [--timeout-s N] [--ev-samples N] [--ev-seed N] [--ev-method auto|exact|sampled] [--no-ev] [--seed N]
     [--data-dir DIR] [--work-dir DIR] [--out FILE] [--summary]
```

- `--record N` is the 0-based record among the non-empty lines. `--hand H` selects by hand number instead.
- The result JSON is printed on stdout. `--summary` also prints the text summary on stderr.
- Exit codes: 0 a recommendation (`exact` / `approximate` / `precomputed`), 3 `insufficiently-trained`, 1 `unsupported` or `error`,
  2 usage.
- The engine comes from the engine manager: the selected engine, else the default. On Linux there is a development override,
  `EIGHTMAX_M65_MWCLI` with `EIGHTMAX_M65_MWCLI_SHA256`, labelled "dev-override" in the source label.
- The tool starts no process. Output files must be outside the application folder.

## 7. Verification status (package T)

- Not available: the S2 heads-up verbs of mwcli 5.36. The 5.36 Linux mwcli checked for this pass (sha256 a535f742...7a7d, build
  683c99a5df15e7a1) does not list `capabilities.huSolver`, so the real heads-up test skips.
- What the tests do instead:
  - The heads-up path runs end to end with the fake engine `tests/fixtures/m65/fake-engines/fake-hu.sh`. It replays DCFR outputs
    recorded from a scratch harness linked against the 5.36 `solver.c` (`tests/fixtures/m65/hu-fake/README.txt`).
  - Linked chains with DCFR INTERMEDIATE stages run end to end with `fake-hu-chain.sh`, which replays chains recorded with the real
    5.36 mwcli (training, `--ranges`) and the scratch harness (the `--hu-*` verbs), keyed by the SHA-256 of each input file:
    - `tests/fixtures/m65/hu-chain/`: multiway-flop-raise action 15: preflop MCCFR -> flop MCCFR (3 seats) -> turn DCFR -> river DCFR.
    - `tests/fixtures/m65/hu-chain-iso/`: bb-vs-co-2.5 action 12: preflop MCCFR -> flop DCFR -> turn DCFR -> river DCFR, with a
      non-canonical turn card (As, suit twin of Ad).
    The tests recompute the propagation from the recorded files and run tampered copies (reach, strategy) that must be refused.
  - The real heads-up test skips until an engine with `capabilities.huSolver` is set in `EIGHTMAX_M65_MWCLI`.
- Real multiway runs: 5.35 Linux mwcli (pinned) and 5.36 Linux mwcli. The linked preflop -> flop run gives the same stage-0 state and
  byte-identical range weights with 5.35 (`--node` per seat) and 5.36 (`--ranges`).
- Measured (scratch harness, generic core, 2 threads, `memMiB` 2048 passed; machine shared with another job; the figures are those
  in the fixture READMEs): the flop-rooted heads-up solve of bb-vs-co-2.5 (1176 x 1176 combos, 525810 nodes) took 578.65 s for 100
  iterations (0.447149 % of the pot) with a peak RSS of 2289144 KiB, and `--hu-check64` 18.9 s / 1165076 KiB; the whole linked
  analysis 631.0 s. An earlier run of the same cfg gave 0.443211 % in 544.7 s (2-thread non-determinism, section 5).
- Open issues (not fixed by package T):
  - The harness does not enforce `memoryMiB`: 2048 MiB was passed and the peak RSS was about 2235 MiB. The S2 verbs must enforce or
    refuse it.
  - Defaults: `hu.maxIter` 1000 with the analysis `timeoutMs` 900000 ms. At the measured rate (about 5.8 s per flop iteration on this
    machine) a flop solve that does not reach the target is stopped by the time limit after about 155 iterations, long before 1000
    (not run with the default limits). The budgets must be set from S2 measurements (package M).
  - Multi-thread DCFR is not bit-for-bit repeatable (section 5); S2 / P / M must measure the S2 verbs again.
