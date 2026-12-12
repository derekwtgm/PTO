# EightMax Test Workbench 0.37.0, Milestone 6.4: native solver integration report (P2, P3)

Labels used here: **VERIFIED** = run and seen, with the machine named; **READ** = taken from source or documents, not run;
**NOT RUN** = not done, never counted as a pass. No percentage of GTO is stated anywhere. Every analysis result carries
`gtoClaim: false` and `accuracyVerified: false`.

Machines:
- **Linux dev**: the Milestone 6.4 development container (Intel Xeon, 4 logical CPUs, 15.7 GiB, Linux 6.18, Node 22.23.5), using the Linux
  `mwcli` built from the 5.35 source (SHA-256 `28c32ebe...6e58`).
- **Windows CI**: GitHub Actions `windows-latest` (Windows Server 2025, AMD EPYC 7763, 4 logical CPUs, 16 GiB, no GPU), using the bundled
  `solvers/eightmax-5.35/mwcli.exe` (SHA-256 `621f81b1...a841`).
- **User PC**: Windows 11, i7-13700F, RTX 4060 Ti. **NOT RUN in this milestone** (see the PC test instructions).

## 1. Answers in short

| Question | Answer |
|---|---|
| Solver integrated | EightMax **5.35**, build `2e68f567199245a4`, `mwcli.exe` SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841` (from `EightMax-Windows-5.35.zip`, SHA-256 `62a8789a...5a21`; pie branch `ccr-41954eea-d8hzru`, build commit `c70092b`, head `391449c1`). Details: `EightMax-0.37.0-Milestone-6.4-Solver-Assessment.md` |
| Does the native connection work? | **Yes**, VERIFIED on Linux dev and on Windows CI. The Workbench replays a recorded simulator hand, reconstructs the decision with its own rules engine, translates it into an EightMax game definition, starts the pinned `mwcli`, reads the strategy and EVs, and checks every returned action against the poker rules |
| Independently reproducible result | **Yes**. The first integration decision (BB 5d5h facing a CO open to 2.5 BB, 8-max tournament, 25 BB) gives the same trained state, strategy bits and EV bits through the Workbench and through the solver started on its own from an independent Python spec. A third, separate reproduction gave the same values, and the Windows CI run gave the same bits (section 7) |
| Rollback | the 5.1 program `native/mwcli.exe` (build `7d08acc7eb4577ee`) is unchanged in the package and still used by the 5.1 tests |
| Gameplay affected? | No. The simulator, input driver, capture, desktop host (port 48713) and emergency stop are byte-identical to Milestone 6.3 and never load the analysis code (isolation tests, section 3) |

## 2. What was built

| Part | File(s) | Role |
|---|---|---|
| Recorded hands | `src/recorded-hand.js`, `src/hand-recorder.js`, `tools/record-hands-0370m64.cjs` | Format `eightmax-workbench-recorded-hand` v1: seats, positions, button, stacks, blinds, antes, straddle, rake, cards, every action with its TO amount, and the result. The recorder watches the simulator and does not change it: with and without it, the same seed gives identical per-step snapshots (VERIFIED, 3 formats) |
| Replay and reconstruction | `src/hand-replay.js` | Replays the record through the independent rules engine `HandLedger` and builds the decision point: hero, cards, positions, pot, current bet, to call, minimum and maximum raise, effective stack, legal actions. It also runs 8 cross-checks against the recorded values |
| Translation | `src/solver-translate-535.js` (+ independent `tools/standalone-spec-0370m64.py`) | Builds a protocol-4/5 EightMax spec whose game tree contains the **recorded line exactly** (recorded sizes are added to the menus). Seats that folded before the decision become dead money. Situations it cannot express exactly are refused with a code, never mapped |
| Solver bridge | `analysis/mwcli-bridge.cjs`, `analysis/solver-identity.cjs` | The only Workbench analysis module that starts the solver (the standalone check starts it directly, on purpose, see section 5). The SHA-256 and `--build-id` are checked before use; the analyzer re-checks size, modification time and inode before every start. It uses `spawn` without a shell, a private work folder (mode 0700), timeouts, cancellation that kills the process tree, output size caps and strict JSON parsing |
| Chart source | `analysis/chart-source.cjs` | Reads the 15 pinned 5.35 chart libraries and answers **only exact matches**: table size, ante type and amount, stack depth, equal stacks, sizes, rake and model. A hand class the chart never reaches is refused (it would otherwise show the codec's stored default, 100 % fold) |
| Analyzer | `analysis/analyzer.cjs` | Request limits, source selection (`native`, `precomputed`, `auto`), state cache, result assembly, decision validation |
| Rule check | `src/decision-validator.js` | Checks every returned action against the Workbench rules of that decision: legal kind, call amount, raise within [min, max], whole chips, frequencies in [0, 1] summing to 1, and no actions on a refusal |
| Result format | `src/solver-analysis-result.js` | Validation, summary, export, and verification (`verified` / `structure-verified` / `rejected`) |
| Service and command line | `analysis/service.cjs`, `tools/solver-analysis-0370m64.cjs`, `RUN-SOLVER-ANALYSIS.cmd`, `STANDALONE-SOLVER-CHECK.cmd` | Local service on 127.0.0.1:48764 with a per-session token on every API request, a Host check and no CORS. Command line for `analyze`, `batch`, `verify-result`, `verify-examples` and `identity` |
| UI | `src/solver-analysis-ui.js` in `dashboard.html` / `START.html` (section **Solver Analysis**) | See `docs/SOLVER-ANALYSIS-0.37.0-M6.4.md` |

### Strategy source labels (P2: "clearly identify the origin")

Every result has `source.kind`, one of:
- `native-calculation`: the bundled EightMax 5.35 `mwcli` trained the exact recorded line. The result records the deals, the training
  stream, the threads requested and used, the payoff, the abstraction and the identity of the program.
- `precomputed-strategy`: an exact match in a pinned 5.35 chart file. The result records the file, its SHA-256, the chart id and depth,
  and the model's own exploitability.
- `approximation`: only on an explicit `allowApproximation: true`. It is labelled `APPROXIMATION` with the mapping, for example
  "Call 2.5 (chart: Call 1)". It is never produced by default.
- `none`: unsupported or error, with codes and reasons, and **no actions**.

### Situations reported instead of answered (P2: "display unsupported situations explicitly")

Unsupported (examples; the full list is in the coverage report):
- `unsupported-size`: more raise sizes than the engine's menu holds;
- `unsupported-cash-feature`: a straddle other than 2 BB, or rake taken without a flop;
- `unsupported-payoff`: ICM with more than 16 players left;
- `unsupported-ante-side-pot`: a big-blind ante with a live seat below bb + ante, where the two side-pot models differ;
- `no-exact-precomputed-strategy`: no chart matches, with every reason listed.

Errors where the budget did not train the hero hand:
- `no-strategy-row`: no stored row;
- `strategy-not-trained`: the stored average is exactly uniform, which is the engine's starting strategy, not a strategy. This was added
  late in Milestone 6.4 after the coverage run showed 14 such rows among 77 "exact" native results (section 8).

### Limits and cancellation (P2: "configurable calculation limits and cancellation")

| Limit | Default | Bounds (analyzer and command line) | Service maximum (`serve --max-deals`, `--max-threads`, `--max-mem-mib`, `--max-timeout-s` in seconds; the evSamples maximum is fixed) | Notes |
|---|---|---|---|---|
| deals | 500,000 | 1,000 - 10,000,000 | 2,000,000 | |
| threads | 2 | 1 - number of logical CPUs | 2 | Default **shared** action stream: mwcli trains on **one** thread whatever is requested (`threadsUsed` 1, warning `threads-not-used`). Option `streams: deal` with `batchDeals` B (1-64, default 8) uses the requested threads; its state does not depend on the thread count but is a different strategy sample (VERIFIED: 500,000 deals in 20.8 s on 1 thread, 12.8 s on 2) |
| memMiB | 2048 | 64 - 16,384 | 2048 | engine table limit; a training that hits it ends `solver-training-incomplete` and is never shown as a result |
| timeoutMs | 900,000 | 1,000 - 7,200,000 | 1,800,000 | the process tree is killed and the result is `solver-timeout` |
| evSamples / evSeed | 20,000 / 7 | 16 - 2,000,000 / 0 - 4,294,967,295 | 200,000 samples | seeded sampled EVs are bit-reproducible |

Cancellation: `POST /api/analysis/jobs/<id>/cancel`, or the **Cancel** button. The run is stopped within the next check and its
process tree is killed. VERIFIED with the real `mwcli` on Linux (`real-cancel`, `real-timeout` in the fault matrix).

## 3. Isolation from gameplay and automated input (P2)

VERIFIED by `tests/isolation-0370m64.test.cjs` (4 tests) and `tests/isolation-0370m4.test.cjs` on Linux dev and on Windows CI
(development rounds 7 and 8, runs 48934878880 and 48936809278):
- Inside the Workbench analysis only `analysis/mwcli-bridge.cjs` starts the solver. The standalone check
  (`tools/standalone-run-0370m64.cjs`, `STANDALONE-SOLVER-CHECK.cmd`) starts the pinned `mwcli` directly, on purpose and without
  Workbench code. The test runner and the first-integration tool start only Node or Python. No new module uses a shell.
- No Milestone 6.3 gameplay, input, capture, simulator or host module references any 6.4 module or global. The new browser modules start
  no process, read and write no file and open no connection. The only exception is the Solver Analysis section itself, which may fetch
  same-origin `api/analysis/` URLs, and only when the local analysis service serves the page.
- The analysis service binds 127.0.0.1:48764, never the desktop host port 48713. A request with another Host header gets 403. Every
  `/api/analysis/*` request needs the session token, GET included. Only `GET /api/analysis/ping` is open, and it returns only
  `{ok, service, version}`.
- The desktop host, input driver, test table, capture, `EightMaxWgc.exe`, `node.exe` and the 5.1 engine are byte-identical to
  Milestone 6.3 (`release-0370-m64.json`; `tests/release-0370m64.test.cjs` passes on Linux dev and on Windows CI round 7; the hashes
  were also compared directly with the 6.3 package). The emergency stop and the simulator isolation are therefore
  unchanged.

## 4. P3 scenario and reconstruction

Recorded on the real simulator table (`examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl`, seed 5, SHA-256
`f267fccd...1a76`): NLHE 8-handed tournament, 25 BB stacks, SB 0.5, BB 1, individual ante 0.1 BB. UTG to HJ fold, CO raises to 2.5 BB,
BTN and SB fold; the hero is the BB with 5d5h.

Every fact below was written down by hand **before** the run, then reconstructed by the Workbench. VERIFIED 19/19 identical:

| Fact | Value |
|---|---|
| Hero seat, position, cards | seat 2, BB, 5d 5h |
| Button / SB / BB seats | 0 / 1 / 2 |
| Positions by seat | 0 BTN, 1 SB, 2 BB, 3 UTG, 4 UTG+1, 5 MP, 6 HJ, 7 CO |
| Starting stacks | 2,500 chips (25 BB) each |
| Blinds and antes | SB 50, BB 100, ante 10 each (individual) |
| Opening pot | 230 chips = **2.3 BB** (8 x 0.1 + 0.5 + 1) |
| Betting history | UTG, UTG+1, MP, HJ fold; CO raises to 250; BTN, SB fold |
| Pot / current bet / to call | 480 (4.8 BB) / 250 / 150 (1.5 BB) |
| Hero stack and street bet | 2,390 behind, 100 in |
| Effective stack | 2,490 chips (24.9 BB) |
| Legal actions | fold, call 250, raise to 400 ... 2,490, all-in 2,490 |
| In the solved tree | fold, call 250, raise to 750 (menu size), all-in 2,490. Every other legal raise size (400 ... 2,489 except 750) has no solver strategy and is reported `not-in-tree` (`raise-other-sizes`); the recorded action, call 250, is in the tree |
| Recorded action | call to 250 |
| Engine study (actor, pot, price) | actor 3 of 4 live seats, pot 4.8, price 2.5 |
| Engine stacks behind / committed | [22.4, 24.9, 24.4, 23.9] / [2.5, 0, 0.5, 1] |

The BB position and the blind/ante arithmetic were also checked over 300 recorded hands in 7 recording configurations (4 formats: 6- and
8-max tournament, 6- and 8-max cash, with BB ante, an ICM session, straddle and rake): 4,291 decision points with 0 cross-check
mismatches (VERIFIED, `tests/hand-replay-0370m64.test.cjs`, which asserts more than 4,000; the exact count is recorded in
`m370m64-evidence/hand-replay/decision-point-count.json`). Edge cases checked include a short BB all-in for the blind, an
incomplete all-in raise that does not reopen the betting, a BB ante and a cash straddle.

## 5. P3 Workbench vs standalone solver (identical settings, strategy data and seeds)

The **standalone path** shares no Workbench code (`tools/standalone-run-0370m64.cjs`, `STANDALONE-SOLVER-CHECK.cmd`). The spec is
written by an independent Python program (`tools/standalone-spec-0370m64.py`) from the same record, and `mwcli` is started directly.

Settings: 500,000 deals, threads 2 requested (1 used, shared stream), 2048 MiB, EV 20,000 samples, seed 7, method auto (sampled),
spec seed 1899539349, default menus, chip EV.

VERIFIED on Linux dev, 23/23 comparisons identical (`examples/solver-analysis/first-integration/comparison.md`):

| Compared | Value (both paths) |
|---|---|
| Canonical spec SHA-256 | `5b5ee5379b523cbef184a8fddb332141009b26cf9a894904c6554194ce45db3a` |
| Node request | `{"path":[2,0,0],"board":[],"rangeSeat":3,"offset":585,"limit":1}` (SHA-256 `f0a687c3...`) |
| Trained state | SHA-256 `f69a794bab5473694ba3b92028ed1435d271b2623f96464e1bc7673ebd68aa98`, 437,177,588 bytes |
| Decision node identity | state id 10, path [2,0,0]; history CO raise to 2.5, BTN fold, SB fold |
| Actions and bet sizes | Fold; Call 2.5; Raise to 7.5; All-in 24.9 |
| Hero frequencies (IEEE-754 bits) | `3f6db0a36dd83370 3fa5aa9059ed8044 3fe33dc0b7c4f9e8 3fd693cb3e5cabc1` |
| EV request, status, method | SHA-256 `42982eff...`, completed, sampled |
| EV bits | `bff1999999999992 3fe253bce0a8112b 3fe1436dc72d0738 3fd561b559befae9` |
| EV standard errors, fallback shares, influence | identical bits; influence `substantial` |
| Training rows / states | 7,447,111 / 132,248 |

The engine's answer (a sample of its own model at this budget, **not** a recommendation):

| Action | Frequency | EV (BB) | Std. error | EV fallback share |
|---|---|---|---|---|
| Fold | 0.36 % | -1.1000 | 0.0000 | 0.0 % |
| Call 2.5 | 4.23 % | 0.5727 | 0.0844 | 46.6 % |
| Raise to 7.5 | 60.13 % | 0.5395 | 0.1492 | 9.0 % |
| All-in 24.9 | 35.28 % | 0.3341 | 0.1538 | 0.0 % |

The most frequent action (raise, 60.13 %) is not the best-EV action (call, 0.5727 BB). The difference of 0.0332 BB is inside the combined
standard error of 0.1714 BB, the call EV leans 46.6 % on fallback strategies, and the influence is `substantial`. The Workbench shows all
of this as warnings.

Timings on Linux dev (Workbench / standalone): train 21.4 / 20.8 s, node 3.8 / 3.9 s, EV 5.8 / 5.9 s, total 31.0 / 31.3 s. Peak mwcli
memory 859 MiB. The whole test took 63.0 s.

### Precomputed path (P3 extension)

A second recorded hand, the same spot with the chart's open size of 2.0 BB (`...-2.0.jsonl`), is answered by the pinned 8-max 25 BB
chart (`8max-518@25`, chart 5.18, the model's own exploitability 0.00132 BB/hand). All 169 hand classes match an independent lookup (the
scratch script `bb_vs_open.js`, written for the Milestone 6.4 coverage study, which loads the same pinned 5.35 chart libraries; largest
frequency difference 4.8e-7, explained by the script's 6-decimal rounding). The hero class 55 there
is call 100 %. The 2.5 BB hand is **refused** by the charts ("CO open size 2.5 BB not in chart (chart opens 2.0 BB)"). With an explicit
`allowApproximation` it gives a labelled APPROXIMATION ("Call 2.5 (chart: Call 1)").

## 6. Differences found and their causes

| Difference | Cause | Status |
|---|---|---|
| Spec file bytes: Workbench `07aa001b...` (74,053 bytes), Python `d6c40c61...` (84,667 bytes) | number formatting only: Python `json.dumps` writes 1.0 and 0.0 where JavaScript writes 1 and 0. Parsed and written again, the Python spec gives exactly the Workbench bytes; canonical `5b5ee537...`; trained states identical | explained; compared canonically |
| Node output on Windows: `b32c6963...` instead of `3bec7cce...` | `mwcli.exe` ends its single output line with CRLF. With that one character removed, the bytes are identical (VERIFIED by computing the hash) | accepted explicitly as "identical apart from the line ending", with both hashes recorded |
| `verify-result --recompute` of a result made on the other platform (found reviewing development round 7) | the recompute compared the raw node output hash, so a Linux result recomputed with `mwcli.exe` would have failed on the line ending alone | repaired: results also record `nodeOutputSha256Lf` (the hash with LF line ends) and the recompute compares that. VERIFIED on Windows CI in round 8 (run 48936809278): `verify-result examples/solver-analysis/first-integration/workbench-result.json --recompute` with `mwcli.exe` gave VERIFIED, exit 0, node output "identical apart from the line ends" |
| EV output field `work.treeVisits` | varies between runs with 2 threads; the EV bits do not | excluded from comparisons with `elapsedMs`, `deadline` and `execution` (`EV_VOLATILE_FIELDS`) |
| One Holm-adjusted p-value in the EV output on a GitHub Linux runner: `0.006107846109778493` instead of `...494` (development round 7; same Linux program, every EV bit, the state and the node output identical) | mwcli computes its inference statistics (p-values, critical values, simultaneous intervals, empirical-Bernstein bounds) through `erfc`, `pow`, `log`, `sin` and `cos` of the C library, which are not correctly rounded and can differ in the last binary place between CPUs or C library versions | the first integration test failed on it. Repaired: inside `hands[].multipleComparisons` and `hands[].bounded` only, a number may differ by at most 1e-12 relative, and each such value is listed in the result (`EV_LIBM_FIELDS`, `evOutputCompare`); every other value (every EV, EV bit, strategy and count) must still be identical. The standalone check compares the state, the node output and the EV bits, so it was not affected |
| Chart (2.0 BB open: call 100 %) vs native (2.5 BB open: raise 60 %, all-in 35 %) | Different spots (a different open size) and different models: the chart is the 5.18 preflop model (at most 3 players in a pot, flop pots valued by an estimate) solved to its own small exploitability; the native tree plays every street with 4 live seats in a compact abstraction and is not converged at 500,000 deals | not an error. The two are never mixed: the chart answers only its exact spot |
| Threads 2 requested, 1 used | the default shared action stream is single-threaded in mwcli | reported (`threadsUsed`, warning). The opt-in deal stream uses the threads |

The recorded game and the solved game also differ by the model's assumptions. These are not errors of the integration; they are listed
in every native result as `model-assumption` warnings, and they limit what the numbers mean:

| Difference between the recorded hand and the solved model | Effect |
|---|---|
| Tournament hand, chip EV payoff (no ICM for this decision) | the strategy maximises chips, not prize equity |
| 4 seats folded before the decision are not modelled; their cards stay in the deck, their 40 chips of antes are dead money | card removal by the folded hands is ignored |
| Every live seat starts with the full uniform range of 1,326 hands; the recorded line narrows them only through the solved strategy | the opponents' ranges are the model's, not reads of the players |
| Compact abstraction: the hands of one class (169 classes preflop, strength groups later) share one strategy row; EVs use the real cards | 5d5h has the strategy of the class 55 |
| No open limp in the tree (`noLimp`), although the Workbench rules allow one | lines with a limp before the first raise are not in this tree |
| The recorded 2.5 BB open is added next to the menu's 2.2 BB open and all-in | the CO's other open sizes are not in the tree |
| EV fallback: up to 46.6 % of an action's EV mass passed through states with no stored average strategy (`maxFallbackShare` 0.466, `influence` substantial); 99.995 % of the EV samples met at least one such state (`sampleFallbackShare` 0.99995) | the EVs depend on the uniform fallback policy; they are a budget-dependent sample, not EVs of a trained strategy |

## 7. Independent reproduction and Windows parity

**Third, separate reproduction (VERIFIED, Linux dev).** A separate reviewer wrote its own scripts (now in
`m370m64-evidence/independent-reproduction/`):
- it re-derived the 154 pre-action values of the recorded hand (14 actions x 11 fields) from the rules, without Workbench code, and also
  checked the posts, positions, awards and final stacks;
- it wrote its own spec. It differs from the Workbench spec only in the order of the preflop bet list (canonical `457b8124...`); written
  in the Workbench's menu order it is identical to the Workbench spec after re-serialisation (`07aa001b...`, canonical `5b5ee537...`);
- it ran `mwcli` directly on its own spec and got the same trained state SHA-256 (`f69a794b...`, recorded in
  `run-mine/state-sha256.txt`), the same training counters (7,447,111 rows, 132,248 states), byte-identical node output (`3bec7cce...`)
  and identical frequency, EV, standard-error and fallback bits;
- it checked the 2.0 BB chart values for all 169 classes, and the legality of the 12 actions in the three committed results.

**Windows (VERIFIED on Windows CI, development rounds 7 and 8, runs 48934878880 and 48936809278):**
- The first integration test passed with the bundled `mwcli.exe`: 19/19 facts, 23/23 comparisons, precomputed 12/12, committed
  expectations reproduced (70.4 s in round 7, 84.1 s in round 8).
- `STANDALONE-SOLVER-CHECK.cmd`: RESULT OK. The trained state `f69a794b...` and the EV bits are identical to Linux; the node output
  differs only by the CRLF line ending (section 6).
- The committed Linux result was recomputed on Windows with `verify-result --recompute`: VERIFIED (round 8).
- The 100,000-deal native analysis gives exactly the Linux strategy and state (`ad0eb4e6...`): fold .0917, call .1723, raise to 7.5
  .2075, all-in .5285 (round 8: 9.4 s in total, mwcli peak 248 MiB).
- The launchers run unattended, including from a folder whose path contains spaces and a non-ASCII character.
- Earlier, in round 6 (run 48919754689), the standalone check still exited 1 on the CRLF line ending and one test failed (it assumed no
  solver on Windows); both were repaired before round 7. In round 7 the first integration test failed once on the Linux CI runner (the
  Holm p-value, section 6) and one command-line test failed on Windows (`identity` found the bundled solver); both were repaired, and
  round 8 passed on both systems with 0 failures.

**Windows, on the release ZIP (VERIFIED on Windows CI, release runs 5 and 6, runs 48947273685 and 48948196673):** options N, I at
100 % and I at 125 % of both runs (six jobs) ran the first integration test from the extracted release ZIP with the
bundled `mwcli.exe`: identical each time (19/19 facts, 23/23 Workbench-vs-standalone comparisons, precomputed 12/12, committed
expectations reproduced; 69.5 to 85.9 s), and 4 saved analysis results re-verified with 0 failed (1 structure only) in each
(`m370m64-evidence/release-run-5/` and `release-run-6/`, the `launcher-N` and `launcher-I` excerpts). Option U of both runs ran the
134 native cells of the coverage report with the same results as Linux (coverage report, section 8).

Every development round and the final release CI are recorded in `EightMax-0.37.0-Milestone-6.4-Validation.md`.

## 8. Defects found during Milestone 6.4 and how they were handled

An adversarial review of the whole 6.4 code led to 46 numbered items in the fix record: 23 fixed, 10 rejected with a reason and 13
deferred (to the release record, to Windows CI or to the user's PC). Each item and its disposition is listed in
`m370m64-evidence/adversarial-review/DISPOSITIONS.md`. The ones that matter for the integration:
1. **Rake cap by player count lost** in the reconstruction (`capsByPlayers`). A chart with another rake could have matched. Fixed: the
   cap is kept, charts with another cap are refused, and the native spec uses the effective cap.
2. **Imported results with invented numbers showed as VERIFIED** in the browser. Fixed: the browser verdict is now
   `STRUCTURE VERIFIED - solver numbers NOT verified` (never green). `verify-result --recompute` re-runs the solver, and EV bits must
   match the shown EVs.
3. **Codec default shown as a strategy**: for a hand class the chart never reaches, the chart returned its stored default (100 % fold).
   Fixed: refused.
4. **Untrained rows shown as strategies**: an exactly uniform average (1/k each) is the engine's starting strategy. In the first coverage
   run, 14 of 77 "exact" native results were such rows. Fixed: refused as `strategy-not-trained`, retried at the larger budget in the
   coverage tool, with a test using the real solver. In the regenerated coverage run, 72 of 134 native results are shown, 57 are refused
   as `no-strategy-row` and 5 as `strategy-not-trained` (strategy coverage report, section 4).
5. **Absolute program path in exported results** (it would contain the user's folder names). Fixed: results show the path relative to
   the application folder.
6. Other fixes: the service token is now required on GET; the process tree is killed on timeout; the work and cache folders must be
   private; the program is re-checked before every start; a cancel that arrives after completion keeps the result; the chart tree cache
   is capped (LRU of 4).

## 9. The Solver Analysis section (P5)

In `dashboard.html` and `START.html`, section **Solver Analysis** (`src/solver-analysis-ui.js`; guide:
`docs/SOLVER-ANALYSIS-0.37.0-M6.4.md`, section 2). Where each required item is shown:

| P5 item | Where in the section |
|---|---|
| Solver version | **Active solver**: EightMax 5.35 and its build; with the service, the build the service verified (SHA-256 and `--build-id`) |
| Connection status | **Connection**: `offline files only`, `analysis service connected` (a test program is shown as `TEST PROGRAM`) or `solver error` with its code |
| Loaded hand | **Recorded hands**: the hand summary (format, seats, stacks, blinds and antes, cards, actions); invalid records are listed with their errors |
| Current decision node | **Decision node**, reconstructed in the browser: hero, cards, positions, pot, to call, minimum and maximum raise, effective stack, legal actions, history |
| Strategy source | `native calculation`, `precomputed strategy`, `APPROXIMATION` (with its mapping) or `unsupported` / `error` with codes |
| Fold / check / call / bet / raise frequencies | **Action frequencies**: one row per action with its category (a raise where nothing has been bet yet is shown as a bet), sums by category, the range's frequencies where available |
| Bet sizes | the amount TO in BB and chips per action; **Available bet sizes** in the tree or chart, and the Workbench sizes **not in the tree** |
| EVs | EV in BB, standard error and EV status per action |
| Calculation time | identity, train, node, EV, lookup and total times; peak memory; trained-state size |
| Coverage status | `exact` / `approximate` / `unsupported` / `error`; visited, row and key found; fallback influence and share; every warning |
| Errors and unsupported scenarios | the codes and reasons, with no actions and no recommendation |
| Import, export, replay | **Import recorded hands** (.jsonl / .json), **Export loaded hands**, **Import saved analysis result**, **Export shown result**, **Replay: verify again**, **Results in this session**. An imported result is verified again in the browser before any number is shown: `VERIFIED` (only for a result without solver numbers), `STRUCTURE VERIFIED - solver numbers NOT verified` (never green) or `REJECTED` (its numbers are not shown). `verify-result --recompute` re-runs the solver |

Test evidence: the browser tests `tests/solver-analysis-ui-0370m64.test.cjs` (offline page: hands, the BB decision, committed results,
unsupported spots, tampered results, the export round trip; through the service with a test program, including a cancel; through the
service with the real `mwcli`) passed on Linux dev with Playwright. In the development rounds they were **SKIPPED** on the Linux and
Windows CI runners (no Playwright there). The release workflow's Linux job installs the latest Playwright 1.x (1.66.0 in release run 5): in release run 5
the file passed there with 4 passed, 0 skipped (job 150546245521, log lines 377-378; `tap-solver-analysis-ui-0370m64.tap` on the
result branch `m64-0370-results/48947273685-linux`). On the Windows release jobs
(options N and I) its 3 browser tests are still **SKIPPED** (1 passed, 3 skipped). The page at 3840x2160, 125 % on the user's PC is
**NOT RUN**.

## 10. What remains to be checked on the user's PC

NOT RUN here (instructions in `EightMax-0.37.0-Milestone-6.4-PC-Test-Instructions.md`):
- the bundled `mwcli.exe` on Windows 11 with the i7-13700F;
- `--cuda-info` on the RTX 4060 Ti (the analysis trains on the CPU; the GPU is reported, not assumed);
- Defender and SmartScreen behaviour for the new program;
- the Solver Analysis section opened through the desktop host at 3840x2160, 125 %.

## 11. Recommendations for Milestone 6.5

These are proposals, drawn from the results and limits recorded in this milestone's reports:
1. **Run the PC tests first** (`EightMax-0.37.0-Milestone-6.4-PC-Test-Instructions.md`: A, the standalone check, N, W, the Solver
   Analysis section at 3840 x 2160 and 125 %, U, `--cuda-info` / `--opencl-info`). Acceptance stays open until then.
2. **Postflop.** Build postflop-rooted trees in the translator (the engine accepts flop, turn and river roots) and measure the deal
   budgets that give a trained hero strategy: at the budgets used, 0 of 41 turn and river cells and 6 of 22 flop cells gave one.
3. **Budgets and convergence.** Re-run the 62 refused native cells of the coverage matrix at larger budgets, and record how the
   first-integration frequencies move with the budget on the PC (the multiway result is a budget-dependent sample; no GTO accuracy is
   claimed or measured for it).
4. **Threads.** The default ("shared") stream trains on one core. Measure the opt-in "deal" stream (already offered in the analyzer,
   the command line and the section) on the i7's cores, and decide, with its different strategy sample, whether to make it the default
   or to raise the service's 2-thread maximum.
5. **Unsupported situations.** Decide which of the refused lines to support: 5-bet and more (the engine's limit of 5 preflop sizes),
   straddles other than 2 BB, ICM over 16 players, rake without a flop, and the BB-ante side-pot split.
6. **Long runs.** A soak of the analysis service over several hours (memory growth is measured only over about one minute) and a
   leftover-process check on Windows.
7. **CI.** Keep the 4K virtual display driver with a pinned SHA-256 instead of downloading it at run time (release run 5's option V
   could not download it), install Playwright on the Windows runners so the browser tests run there, fix the two wording points of the
   release workflow (validation report, section 8), and make the Mono timing test of `host-slots-0370m62` robust under the parallel
   load.
8. **GPU** only if `--cuda-info` on the RTX 4060 Ti shows it, and only for what the solver uses it for (equity enumeration, not
   training).
