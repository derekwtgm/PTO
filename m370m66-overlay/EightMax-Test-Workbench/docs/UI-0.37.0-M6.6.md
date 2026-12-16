# Solver analysis panel: 0.37.0 Milestone 6.6 (package U, design sections 7 and 8.3)

Section 7 of the Solver analysis panel (`src/solver-analysis-ui-0370m65.js`) and the offline report
(`src/solver-analysis-report-0370m65.js`) now show the items below. Two new pure browser modules hold the logic:
`src/solver-explain-0370m66.js` (the ONE table of plain-language explanations) and `src/solver-analysis-view-0370m66.js` (view helpers
that the panel and the report share).

| Item (design 8.3) | Where |
|---|---|
| Active solver: id, version, build and how it was chosen (selected / default / developer override) | 7.1 `#sa66-active-how`; report "Active solver" |
| Progress and ETA: measured deals/s and deals left while a training runs; for a heads-up DCFR solve, the time model's ESTIMATE (not a bound: a machine slower than every measured one can exceed it; past the estimate the row says "longer than predicted", never "0 s"), its iterations/s and the resource-aware limit (the safety net); the per-call time limit. With no measured rate there is no ETA (it is never guessed) | 7.4 `#sa66-eta` |
| CPU, RAM, GPU | 7.2 and 7.4 (as in 6.5, kept) |
| Strategy source | 7.5 `#sa65-source` (as in 6.5) |
| EVs with CI95, and which EV run was judged | 7.5 actions table, `#sa66-ev-runs`, `#sa66-ev-judged`; report |
| Fallback share and fallbackByAction | 7.5 `#sa66-fallback-text`, `#sa66-fallback-by-action` (package Q) |
| Measured speed per stage (deals/s, iterations/s; a state the job trained itself is rated from that training) | 7.5 `#sa66-rates`; report "Measured speed per stage" |
| Convergence: heads-up exploitability (within the solved tree), value stability (reported, never a gate; NOT RUN by one analysis), ev-ci95, continuation fallback, budget and seed stability | 7.5 `#sa66-convergence-summary`; report "Convergence summary" |
| Quality checks, refusal reasons | 7.5 `#sa65-convergence`, `#sa65-refusals` (kept) |
| Plain-language explanation of every code (warnings, refusals, failed / NOT RUN checks, class, engine rejections, service refusals) | 7.5 `#sa66-explain`, 7.1 `#sa66-engine-explain`, every refusal message of the panel; report "What the codes mean" |
| approximate-abstracted with its label and mappings | 7.5 class row, `#sa66-abstraction` (package H) |
| Strategy database page: list, verify, export / import, prune, remove, compare | 7.9 `#sa66-s-database` |
| Comparison view | 7.7 (extra rows: EV run judged, EV policy, abstracted tree) |
| Pause / resume / cancel | 7.3 (kept; re-tested with the real 5.37 engine) |

## Service endpoints (analysis/service-0370m65.cjs)

All POST, on 127.0.0.1 with the service token, on the PERSISTENT store through the existing store API
(`analysis/strategy-store.cjs`). Every change answers 409 `busy` while an engine run, a hardware probe or another store change is
active, and makes the service busy while it runs (no run, probe or other change starts meanwhile). Compare is a read-only peek
(`get(key, {readOnly: true})`: no lease, no `lastUsed` / LRU change, a state failing its check is reported and not removed) and is
allowed during a run.

| Path | Body | Store call |
|---|---|---|
| `store/verify` | `{keys?}` | `verify({keys})` (a state failing its SHA-256 check is removed unless in use) |
| `store/prune` | `{keys?, incompatibleWithActive?, maxBytes?, maxEntries?}` | `prune(...)` (`incompatibleWith: [active engine]`) |
| `store/export` | `{name, keys?}` | `exportBundle(<data dir>/strategy-exports/NAME.emstore, {keys})` |
| `store/import` | `{bundle (absolute .emstore path), all?}` | `importBundle(bundle, {engine: active, all})`; with no active engine 409 `engine-none-usable` unless `all` is true (then every build is imported; lookups stay gated by build) |
| `store/compare` | `{a, b}` (state keys) | `get(key, {readOnly: true})` of both: key fields, state SHA-256, origin, reusable by the active engine |

Bad requests answer 400 `store-bad-request`. The command-line store tool is package P.

## Tests and evidence

- `tests/solver-explain-0370m66.test.cjs`: every code emitted in `analysis/` (grep of the sources plus the exported code lists),
  by the translators, the validator and quality, the panel's request function, the code-position literals of `src/solver-analysis-ui.js`
  and the default validation problem of `src/solver-analysis-result.js` has an entry, and every entry is a real code. Not covered: the
  field-level shape problems of the result-file check and the translators' internal self-check codes; the panel shows such a code as
  having "no plain-language explanation" (never guessed).
- `tests/solver-analysis-ui-0370m66.test.cjs`: helpers, report, endpoints, the heads-up progress detail, and two browser tests at
  3072 x 1728 CSS px, device scale 1.25 (= 3840 x 2160 at 125 %). One browser test uses a stub engine; the other uses the REAL Linux
  5.37 mwcli and runs only when `EIGHTMAX_M66_MWCLI_537` is set.
- Screenshots and two evidence files are in `evidence/0.37.0-m66/ui/`, written by the browser tests with `EIGHTMAX_M66_UI_SHOTS` set:
  - `01-active-solver-strategy-database.png` and `02-result-explanations-convergence.png` come from the STUB engine test
    (`tests/fixtures/m65/fake-engines/fake-536.sh`, "eightmax-5.36-stub", build 536fa4e000000001, synthetic store entries, an example
    result file loaded into the page); they show layout and wording, not a real solve. Record: `ui-stub-0370m66.json`.
  - `03-progress-eta.png` and `04-result-ev-judged-rates-convergence.png` come from the REAL Linux 5.37 run. Record: `ui-run-0370m66.json`
    (a record of the package U run with the 5.37 development build `247e956fd84faaab`, NOT the final 5.37 build `7f6da16c6019e6a4`;
    package I did not repeat the screenshots; the final build ran the browser test in the package I suite, `evidence/0.37.0-m66/integration-537/`)
    (engine build, program SHA-256, the em537 source and evidence commits as given by the runner, the measured runs).
  - Each shot in a record names its test and engine; each record has `outcome`, which is PASS only when it was set after that test's
    last assertion (a failed or aborted run leaves "FAIL (the test did not reach its last assertion)").
  - Local paths on the page (the temporary folders of the test, the Workbench tree, the home folder) are shown as `<tmp>`,
    `<workbench>`, `<home>` while a picture is taken (the test asserts none is left; the count is recorded per shot); the page itself
    shows the real folders.

Nothing here claims game-theory-optimal play, and no accuracy percentage is shown.
