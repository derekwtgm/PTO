# M6.6 reconnaissance: quality-approved coverage (46/134, 6/71 preflop) and continuation fallback

Scope: read-only analysis. No solver was run. All figures were recomputed from the evidence files named below with short Python
scripts in this folder (`tab.py`, `tab65.txt`, `fails.md`).
Labels used below: **[V]** = verified from code or data. **[H]** = hypothesis or extrapolation.

Main data source (b1 CI run 49079929385, 5.36 build `4ad76a7d1c929d0c`):
`<dev65>/evidence/0.37.0-m65/m2-study/b1/cov134-m65/cov134-m65.jsonl.gz` (134 rows). The 6.4-settings
twin is `.../b1/cov134-m64/cov134-m64.jsonl.gz`. Budget series:
- `.../m2-study/b2/decisions62/decisions62.jsonl.gz`. In b1, all 372 preflop-rooted entries are `invalid-request: unknown limit hu`
  (a tool fault); b2 re-ran them.
- `.../m2-study/fallback/first-integration-fallback.json`.

---------------------------------------------------------------------------------------------------------------------------------

## 1. The quality checks: where they are computed and their thresholds [V]

### 1.1 Workbench: `analysis/quality.cjs` (tree `<dev65>`)

| Check | Code | Threshold (`THRESHOLDS`, l.41-53) | FAIL rule |
|---|---|---|---|
| `row-trained` (required) | `checkRowTrained` l.92-105 | `UNIFORM_TOLERANCE` 1e-12 | no stored row, or the average is exactly uniform |
| `visits` (required) | `checkVisits` l.107-113 | - | `node.visited` false, or any `childVisited === false` |
| `ev-ci95` | `checkEvCi95` l.131-150 | `EV_CI95_HALF_MAX_PCT_POT` = **2 % of the starting pot**, in bb | **max over all actions** of (ci95[1]-ci95[0])/2 > thr. Status != completed: FAIL. All rows exact: PASS (0) |
| `continuation-fallback` | `checkContinuationFallback` l.152-159 | `CONTINUATION_FALLBACK_MAX` = `A.FALLBACK_HIGH` = **0.25** (`analysis/analyzer.cjs` l.71) | `coverage.maxActionFallbackShare` **>= 0.25** (otherwise the max of the hand's `fallbackShare[]`) |
| `range-fallback` | l.161-174 | 0.25 (`L.THRESHOLDS.RANGE_FALLBACK_MAX`) | > 0.25. NOT RUN for a preflop root |
| `hu-exploitability` | l.193-198 | 1 % of the pot | DCFR exploitability, `max(pct, double pct)` |
| `multiway-deviation-gain` | l.206-211 | 1 % of the pot (lower 95 % end) | NOT RUN in one analysis |
| `seed-stability` / `budget-stability` | l.115-128 | 0.05 / 0.05, `MIN_SEEDS` 3 | NOT RUN in one analysis |

`classify()` (l.216-229) applies R4: a required check that is not PASS, or any FAIL, gives `insufficiently-trained`.

Notes on the thresholds:
- The ev-ci95 threshold in bb is 0.02 x the starting pot. From the data: 0.030 bb for cash 8/6-max 100 bb (pot 1.5 bb), 0.042 / 0.046
  for t6 / t8 25 bb (antes), 0.05 with a BB ante, 0.07 with a straddle, and 0.142 to 0.16 for the postflop multiway roots.
- **Both EV-based checks take the maximum over every legal action, including actions the hand plays with frequency 0.**

### 1.2 Integration (Q-4): `analysis/linked-analyzer.cjs`

`oneRunChecks()` (l.137-161) builds the checks for one analysis:
- MCCFR: `row-trained` and `visits` from `--node`; `ev-ci95` and `continuation-fallback` from the final `--ev`.
- A non-bb utility (ICM) makes `ev-ci95` NOT RUN (`nonBbUtility`, l.130-135).
- DCFR: `ev-ci95` PASS with measured 0 (exact within the tree), `continuation-fallback` NOT RUN, `hu-exploitability` from the solve.

`DEFAULTS` (l.63-84):
- `budgets` preflop 500,000 / flop, turn, river 200,000;
- `budgetStepDown` [500000, 250000, 100000];
- `evSamples` {preflop 200,000, postflop 200,000};
- `qualityGate: 'enforce'`.

With `enforce`, a failed check gives `insufficiently-trained` (l.782, l.851).

The EV request is in `analysis/analyzer.cjs` l.587-588: `{hands:[heroRangeIndex], policy:'average', method:rq.evMethod ('auto'),
samples, seed 7, timeLimitMs: min(600000, timeoutMs), threads}`. `DEFAULTS.evTimeLimitMs` = 600000 (l.62). There is no
`futureActions` or `maxVisits` in the request, so the engine defaults apply.

### 1.3 Engine: `em536/src/source/native/action_ev.hpp` and related

**EV confidence intervals**
- `samples` must be 16 to **2,000,000** (`F.optInt("samples", 16, 2000000, 20000)`, l.1123).
- Exact or sampled: `useExact = method=="exact" || (auto && cost*units <= maxVisits)` (l.1509). `maxVisits` defaults to 20,000,000 (l.1104).
- Later actions are sampled from the policy when `subtreeNodes > enumerateCap` (4096) under `futureActions:"auto"` (l.1510).
- Sampling uses common random numbers in blocks of 256 (header l.49-57).
- `ci95 = ev ± 1.96·se`, per action and unadjusted (l.1278).

**Fallback**
- `Evaluator::policy()` (l.307-321): when the info-set row is missing, or `averageOf()` returns false, the fallback policy is used
  (`fallbackPolicy`, l.301-305; uniform by default) and the function returns false.
- `averageOf()` (`explorer.hpp` l.63-68) returns false when `row < 0` **or when the sum of the row's average entries is not > 0**.
- In `value()` (l.940) the flag propagates down the path: `fb2 = fb || !stored`.
- `terminal()` (l.866-867) adds the terminal mass to `totMass`, and also to `fbMass` if the flag is set.
- Per-action share: `fb[a] = M.fb[a]/M.n` (l.1347).
- `maxActionFallbackShare` is the max over hands and actions (l.1624-1625, printed at l.1651).
- `influence` is "substantial" at `severeShare` 0.25 (l.1139, l.1628-1629).

## 2. The 134 cells: which check failed (b1, 6.5 defaults) [V]

Outcome counts, from `cov134-m65.jsonl.gz` (script `tab.py`):

| Street | Quality-approved | Produced, a check FAILED | Refused |
|---|---:|---:|---|
| preflop (71) | **6** | 62 | 2 `no-strategy-row`, 1 `strategy-not-trained` (`row-trained` FAIL) |
| flop (22) | 12 | 3 | 7 `hu-memory-refused` |
| turn (20) | 12 | 4 | 4 `hu-memory-refused` |
| river (21) | 16 | 0 | 5 `hu-memory-refused` |
| **total** | **46** | **69** | 19 (16 HU memory + 3 preflop row) |

Failed checks among the 69 "produced but not approved" cells:

| Failed check(s) | Cells |
|---|---:|
| `ev-ci95` + `continuation-fallback` | **48** |
| `ev-ci95` only | **16** |
| `continuation-fallback` only | **5** |
| **`ev-ci95` total** | **64** |
| **`continuation-fallback` total** | **53** |

- This matches the baseline: 64 EV-CI failures, 53 fallback failures and 16 HU memory refusals. No other check failed.
  `range-fallback` and `hu-exploitability` never failed; `row-trained` failed only in the 3 refusals.
- Of the 69, 62 are preflop-mccfr and 7 are mw-mccfr-postflop. Of those 7, 2 fail `ev-ci95` only and 5 fail fallback; 2 of the 5 fail
  both.
- Continuation fallback was measured in 81 cells: median **0.3609**, max **1.0**, 53 at or above 0.25. The 0.359 figure is the median
  over the 79 cells measured in both runs (Mathematical report §7).
- The 16 HU refusals have DCFR estimates of 6819.2 to 22,668.7 MiB. Only `B:c8:100bb:flop:3bet:facing-bet` (6819.2 MiB) is below the
  8192 MiB engine guard; 15 are above it.
- The 6 approved preflop cells are all short-stack or jam spots with no later hero decision:
  - `C:t8:bb2.5-vs-25bb:jam-only-short-bb`, `C:t8:5bb:jam-only-vs-3bb-open`, `C:t6:10bb:icm:facing-jam`,
    `C:t8:bb2-vs-25bb:call-is-all-in`, `A:t8:5bb:BB:facing-co-open`, `C:t8:10bb:facing-jam`;
  - their fallback is 0 to 0.207, and their EV half-width is 0.010 to 0.044 bb.
- Fallback rises with stack depth (median over usable preflop cells, by stack):

  | Stack | 5 bb | 10 bb | 15 bb | 20 bb | 25 bb (37 cells) | 30 bb | 40 bb | 50 bb | 75 bb | 100 bb (18 cells) |
  |---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
  | Median fallback | 0.196 | 0 | 0.273 | 0.539 | 0.38 | 0.434 | 0.565 | 0.484 | 0.861 | 0.693 |

- The EV ratio (measured half-width / threshold) is 1.3 to 3.9 for 25 bb preflop and **5 to 15** for 100 bb cash.

The per-cell table is in `<scratch>/m66recon/fails.md`. For each of the 69 cells it gives: the failed
checks, the EV half-width and threshold, their ratio, the EV samples needed, the fallback share, and the deals needed.

## 3. What continuation fallback is, mechanically [V unless marked]

1. **Definition.** For the hero hand, `--ev` computes, per action a, the share of terminal probability mass reached through at least one
   decision whose row had no usable average. The uniform policy was substituted there. The check uses the largest share over all
   actions.
2. **Training never creates a usable average for an info set when:**
   - (a) **The info set was never visited.** The preflop-mccfr tree is the whole hand: preflop, flop, turn and river (translator
     `src/solver-translate-535.js` l.36-60 and l.93-100: default postflop menus of 3 bet sizes plus all-in, cap 2; abstraction
     `compact`).
     - The postflop key chains history: `Compact key = previous*2048 + signal` (`es_groups.hpp` l.10). A river key therefore encodes
       the preflop class, then the flop, turn and river strength groups.
     - External-sampling MCCFR visits one sampled board per deal, so the key space is never saturated. Between the m64 run (20k or
       100k deals) and the m65 run (500k), the **stored rows grow as deals^1.006** (median over 71 preflop cells; range 0.78 to 1.17).
       New rows keep appearing at a constant rate, so a large share of the hero's postflop info sets that the EV samples have never
       been visited.
   - (b) **The info set was visited but has zero average weight.** In `Walker::learn` the traverser's own reach below action a is
     `own*s[a]` (`mw_es_impl.hpp` l.357-360), and the average increment is `avgStep*own*s[a]/sp`.
     - If regret matching gives an action s[a] = 0, everything below it gets 0 average weight, so `averageOf()` returns false. The
       row exists but has no average.
     - Opponents still sample it, because of the exploration floor `q = 0.9·s + 0.1/k` (l.293).
     - So **for an action the hero hand never plays, the hero's later decisions are fallback by construction.** More deals do not
       change this.
     - Example: `C:c8:100bb:facing-4bet` and `C:c6:100bb:facing-4bet`. Frequencies are 0/0/0/0/1 (all-in), and the fallback is
       **1.0**.
     - decisions62 records 51 "stored row without an average" entries in the preflop-rooted study, which is the same mechanism.
3. **The share is concentrated in the passive, postflop-reaching action** (first-integration hand, `first-integration-fallback.json`):

   | Run | Call | Raise 7.5 | All-in |
   |---|---:|---:|---:|
   | 6.4 settings | 0.9976 | 0.413 | 0.053 |
   | 500k deals, 200k EV samples | **0.4659** (call frequency 0.042) | 0.090 | 3e-5 |
   | 1M deals | **0.4388** (call frequency 0.336) | 0.077 | 1e-5 |

   - All-in has almost no later hero decisions, so its share is near 0.
   - Call leads into the board-keyed postflop tree, where mechanism (a) dominates. [V for this hand; H that it holds for all cells,
     because the 134 jsonl has no per-action shares.]
4. **What governs it.**
   - Deals: preflop 500k by default, step-down 250k and 100k at the table limit. 16 of 134 cells stepped down.
   - Table memory: 2048 MiB gives 2^24 rows, about 1.18M deals on the first-integration tree. 4096 MiB gives 2^25.
   - Tree size: the menus, and the abstraction (compact, chained).
   - The exploration constants 0.9 / 0.1 (opponent sampling only).
   - Training threads do **not** matter: `streams:'shared'` trains on one thread (analyzer.cjs l.56-60). 'deal' streams give another
     strategy sample, not more coverage per deal.
   - EV samples do not change the expected share; they only change how precisely it is measured.
5. **Budget response (measured).** Fallback falls slowly with deals and flattens:

   | Comparison | Budgets | Fallback change | Fitted exponent | Source |
   |---|---|---|---:|---|
   | 6.4 to 6.5, paired cells (n = 76) | 20k/100k to 500k | - | **median -0.244** (IQR -0.366 to -0.142) | m64 vs m65 jsonl |
   | First-integration hand | 500k to 1M | 0.466 to 0.439 | **-0.087** | `first-integration-fallback.json` |
   | `C:t6:25bb:facing-4bet` (b2) | 250k / 500k / 1M | 0.985 / 0.979 / 0.968 | about **-0.012** | b2 decisions62 |
   | `B:t8:25bb:turn:multiway:facing-bet` | 100k to 500k/200k | 0.453 to **0.542** (it rose) | - | m64 vs m65 jsonl |
   | Preflop-rooted study, median per budget (b2) | 250k / 500k / 1M | 0.994 / 0.979 / 0.968 | - | b2 decisions62 |

6. **Deals needed by extrapolation [H].** The rule is D = D0·(f/0.25)^(1/|b|); per-cell values are in `fails.md`.
   - With b = -0.244: 7 of the 53 fallback cells need ≤ 1.18M deals (the 2048 MiB table limit), 2 of them postflop multiway. Examples:
     `A:t6:25bb:UTG:first-in` 0.53M, `B:t6:25bb:flop:multiway:first` 0.56M, `A:c8:25bb:MP:first-in` 0.63M,
     `A:t8:15bb:BB:facing-co-open` 0.72M. `A:c8:25bb:BB:first-in` needs 1.2M. The rest need 1.5M to 130M.
   - With the -0.087 decay measured above 500k, almost none fit.
   - The two cells at 1.0 never pass by deals (mechanism b).
   - Conclusion [H, well supported]: **more deals alone cannot clear continuation fallback for most cells**, and 4M deals never fit at
     4096 MiB (62-Decisions §7).

## 4. EV confidence interval (64 failures)

- The half-width falls as N^-0.5: fitted b = -0.4986 to -0.5006 on 6 cells (`docs/PERFORMANCE-0.37.0-M6.5.md` §10) [V]. The
  m64 to m65 paired ratio, with 100x the samples, is a median **10.9x** [V].
- Samples needed: N = 200k·(half-width/threshold)^2 [H, from that law]. Of the 64 EV failures, **38 need ≤ 2,000,000** (the engine
  maximum) and **26 need more** (up to about 46M: 100 bb BB facing an open with a BTN call).
- Of the 16 cells that fail `ev-ci95` only, **12 would pass at 2M samples**.
- Cost [V for the 200k figure, H for 2M]:
  - At 200k samples the slowest preflop EV takes 58.3 s on 1 thread, and 138 s at 500k.
  - At 2M samples it would take about 580 s on 1 thread. That is at the 600,000 ms `evTimeLimitMs`, and a partial EV FAILS the check.
  - Engine EV threads parallelise the blocks and give the same result for any thread count (action_ev.hpp header l.49-55).
- Why preflop is hard [H]: the threshold scales with the **starting pot** (1.5 to 2.3 bb), but the per-sample payoff scales with the
  **stack** (up to ±100 bb). The max is also taken over all actions, including frequency-0 large raises and all-ins.

## 5. Levers to raise quality-approved coverage without changing thresholds (ranked)

Scenario counts below are "+ cells approved" out of the 69 produced-failed cells. They come from the measured values plus the laws
above [H].

| Rank | Lever | Evidence / expected effect | Cost / risk |
|---:|---|---|---|
| 1 | **More EV samples, up to 2M, on routes whose `ev-ci95` fails** (adaptive: only when the 200k ratio is > 1). Raise `evTimeLimitMs` or the EV threads with it. | N^-0.5 law verified. **+12 cells** with deals unchanged (EV-only failures), giving 58/134. With fallback fixed, 38 of 64 EV failures pass. | EV time ×10 (about 10 min worst case, 1 thread); 600 s cap; threads ≤ 2 rule |
| 2 | **Remove the structural continuation fallback.** Re-solve or train the continuation after each hero action with the linked postflop roots, which 6.5 already has for postflop decisions; or evaluate EVs against stage-trained postflop strategies. | Postflop-rooted median fallback **0.1375** against preflop-rooted **0.9868** (62-Decisions §6). The mw-postflop river cells are at 0.0005 to 0.011. Targets the 53 fallback failures; 48 of them also need lever 1 or 3. | Large design change (per-action subgames, range handoff); time per decision |
| 3 | **EV variance reduction** (engine): enumerate opponent responses and runouts at terminal-adjacent nodes (the showdown tables exist); `futureActions:"enumerate"` where the subtree allows; raise `maxVisits` so `method:auto` picks exact for small subtrees (jam lines are already exact or near 0); stratify opponent holdings by class; use a control variate (the per-sample mixed-strategy value; `seDiffMix` exists). | Needed for the 26 cells above 2M samples, mostly 100 bb (ratio 5 to 15) [H; no measurement]. | Engine work in `action_ev.hpp`; must keep unbiasedness and common random numbers |
| 4 | **Several seeded EV runs** (quality.cjs already accepts `seedEvs`: Student t over seeds, l.135-139) to go past the 2M-per-call cap. | Doubtful: t(K-1) > 1.96 for small K. To match N = 20M you need K ≥ 10 runs of 2M [H]. | EV time ×K |
| 5 | **Coverage-directed training** of continuation nodes: oversample the hero's class or the recorded line (importance-weighted deals); an own-reach floor ("exploring average") so frequency-0 actions still get average weight below them; or a smaller postflop abstraction in the preflop-rooted tree (`MENU_PRESETS.light`: 5.6M rows at 1M deals, against 10.6M rows at 731k with the default menus). | Attacks mechanisms (a) and (b) directly. The light menus fit 1M deals at 2048 MiB [V]. Effect on the share: NOT MEASURED [H]. | Engine change for (b). The light menus change the modelled game (an assumption to label). |
| 6 | **More deals and memory** (preflop 1M to 2M at 4096 MiB) | Exponent -0.24 at best, -0.09 measured above 500k. With 2M EV samples, a 1.18M deal cap gives +17 and a 2M cap +21 (b = -0.244). With b = -0.087 it gives only +13. Without more EV samples: +2 or +3. | Table limit (2^24 or 2^25 rows); 4M never fits at 4096 MiB |
| 7 | **Better average strategy** (other weighting or discounting) | No evidence it moves fallback or the EV CI. Weighting is already `linear` (translator DEFAULTS l.92) | - |
| - | **HU memory refusals (16)** | Not a quality lever. 15 of 16 are above the 8192 MiB guard and need a smaller DCFR tree (fewer flop sizes) or a guard change | Model change |

Combined scenario [H]: 2M EV samples plus a 4M-deal cap at b = -0.244 gives **+26** (72/134). The preflop share would still be far
below the 98 % target unless levers 2 and 3 work.

## 6. Facts against hypotheses

**Verified [V]:**
- every check and threshold, with file and line;
- the 64 / 53 / 48 / 16 / 5 / 16 counts and the 46 / 69 / 19 split;
- the median 0.3609 and max 1.0 over 81 cells;
- rows growing as deals^1.006;
- frequency-0 action continuations get 0 average weight (code);
- the first-integration per-action shares;
- the b2 budget series;
- the N^-0.5 EV law from PERFORMANCE §10.

**Hypotheses [H]:**
- the deals and samples needed per cell (power-law extrapolations);
- that the max-fallback action is the call or a frequency-0 action in all cells (the 134 jsonl has no per-action fallback or stdErr;
  re-running with per-action output would settle it);
- the effects of levers 2, 3, 5 and 7 (not measured);
- the EV timing at 2M samples.

**Open:** the b1 preflop-rooted decisions62 rows are all `invalid-request: unknown limit hu`; only b2 has the preflop budget series.
