# Solver analysis (EightMax Test Workbench 0.37.0 Milestone 6.4)

The Solver analysis section of the dashboard and its command line analyse **recorded hands after they were played**, with the
bundled EightMax 5.35 solver (build `2e68f567199245a4`). It is **offline replay only**:

- nothing is sent to a table, the simulator, the simulator controls, screen capture, the mouse or the keyboard;
- no decision is executed, and gameplay never uses the solver (native decision execution stays off);
- an unsupported situation is reported with a code and a reason. No nearby strategy is put in its place. An approximation is made
  only when you allow it, and it is labelled `APPROXIMATION` together with its mapping;
- every result says `gtoClaim: false` and `accuracyVerified: false`. The numbers are the solver's results for its own model at the
  budget shown. They are not a claim of game-theory-optimal play, and their accuracy is not verified.

## 1. Two ways to open the section

| How | Connection status shown | What works |
|---|---|---|
| Open `START.html` directly and click **Solver analysis (0.37 M6.4, offline replay)** in the sidebar | `Offline files only` | Import recorded hands, list and reconstruct decision points, check whether the native translation supports a spot, import saved results and verify them, replay (verify again), export. **The solver does not run.** |
| `RUN-SOLVER-ANALYSIS.cmd` (Windows) or `node tools/solver-analysis-0370m64.cjs serve` | `Service connected` (or `Solver error` with the reason) | Everything above, plus **Request analysis** with limits, and **Cancel**. |

`RUN-SOLVER-ANALYSIS.cmd` starts the local analysis service (`analysis/service.cjs`) in its own window, on `http://127.0.0.1:48764/`
(this computer only). It then opens the page from that service. The service sends `START.html` with a per-start token added in memory
(`window.EIGHTMAX_ANALYSIS_SERVICE`); the file on disk is not changed. Only that page can use the service:

- the Host header must be `127.0.0.1:<port>` or `localhost:<port>`;
- requests from other origins and cross-site requests are refused;
- every API request needs the token, GET included: status, identity, jobs and results carry file paths, the recorded hands and the
  job state, and a GET of the identity can start the solver program. Only `api/analysis/ping` (service name and version) answers
  without it; `wait-ready` uses that.

The service runs one job at a time and never uses the desktop host's port. Close the service window (or press Ctrl+C) to stop it.

## 2. The section, step by step

### 2.1 Solver and connection

- **Active solver**: EightMax 5.35 and its build. Without the service, this is the build pinned in the Workbench. With the service,
  it is the build that the service verified.
- **Identity verification** (service only): the program's SHA-256 and `--build-id` are compared with the pinned EightMax 5.35
  (`analysis/solver-identity.cjs`).
  - Before every later start of the program (training, node query, EV query), the service checks that the verified file is
    unchanged (size, modification time, inode). If it changed, the SHA-256 and `--build-id` are checked again, and nothing is started
    unless that check passes (error `solver-sha256-mismatch` or `solver-build-mismatch`).
  - Windows: `solvers/eightmax-5.35/mwcli.exe`, SHA-256 `621f81b1...a841`.
  - Linux build: SHA-256 `28c32ebe...6e58`, given in `EIGHTMAX_M64_MWCLI`.
  - A page cannot run or hash a program. Opened as a file, the section therefore says `not checked in the browser`. Use
    `RUN-SOLVER-ANALYSIS.cmd identity` for this check.
- **Connection**: one of
  - `offline files only`: the page was not opened through the service;
  - `analysis service connected`: identity verified. A test program is shown as `TEST PROGRAM`;
  - `solver error`: the service does not answer, or it answers but the solver is missing or refused. Examples:
    `solver-not-available`, `solver-program-missing`, `solver-sha256-mismatch`, `solver-build-mismatch`. Precomputed strategies can
    still be looked up through the service. Native calculations fail until the solver is available.
- **Check the solver again** asks the service to verify the identity again.

### 2.2 Recorded hands

**Import recorded hands (.jsonl / .json)** reads files in the browser. Nothing is uploaded or changed. The accepted formats are:

- JSONL, one `eightmax-workbench-recorded-hand` record per line (`src/recorded-hand.js`);
- a `.json` file with one record or an array of records.

Every line that cannot be read is listed with its file name and line number. Examples: `line 2: Not valid JSON ...`, or
`line 3: Invalid recorded hand: ...`. The good lines are still loaded. A record that is already loaded (same record key) is skipped and
counted as a duplicate.

The **Hand** list shows every loaded record: file, line, hand number, record key, format and number of actions. The summary of the
chosen hand shows:

- the file and line, the record key (`<tableSeed>:<hand>:<12 hex>`) and the record SHA-256;
- the format, the blinds and antes, the button and blind seats, the players with their start stacks and cards;
- the board and the result;
- the recorder's replay check;
- an **independent replay of the whole hand in this browser**: HandLedger replays the forced bets, every decision, the board, the
  awards, the settlement and the deal.

**Export loaded hands (.jsonl)** writes every loaded record as canonical JSONL. **Clear loaded hands** forgets them; the files
themselves are not touched.

To make recorded hands, use `node tools/record-hands-0370m64.cjs`:

- scripted simulator play: `--mode tournament|cash`;
- a scripted spot: `--scenario`;
- hands rebuilt from a fixture dealer oracle: `--from-oracle`.

Examples are in `examples/solver-analysis/hands/`.

### 2.3 Decision points

The **Decision** list has one entry for every recorded action k: the state **before** that action. For an unfinished record it also
has the pending decision. A record made by a scenario starts on its hero decision (`source.scenario.heroActionIndex`). Otherwise the list
starts on the first decision. **Every decision point of this hand** is a table of all of them, with:

- street, actor, pot and amount to call;
- the recorded action;
- the reconstruction verdict, including the cross-checks against what the simulator offered: actor, street, pot, to call, call amount,
  raise allowed, minimum and maximum raise;
- the classification tags.

### 2.4 Decision node (reconstructed in this browser)

The decision point is rebuilt from the record by `src/hand-replay.js`. It uses HandLedger, which is independent of the simulator. The
section shows:

- the street and the board;
- the hero: position, seat, cards, stack behind, chips in on this street, chips committed;
- the button, SB, BB and straddle seats;
- the blinds and antes (ante type, straddle, rake);
- the pot, with antes and every bet included;
- the current bet and the amount to call;
- the effective stack;
- the legal actions: fold, check, call, a raise from x to y below all-in, and all-in;
- the **raise range** (minimum raise to the all-in maximum, or "all-in only");
- the recorded action and the classification;
- the cross-check with the simulator's recorded values;
- the seats in preflop order, and the betting history before the decision.

All amounts are given in big blinds and in chips.

**Native solver translation (checked offline in this browser)** tells you whether `src/solver-translate-535.js` can turn this decision
into an EightMax 5.35 study. If it can, the line gives the live seats, the root, the node path and the hero hand index. If it cannot,
the line says `UNSUPPORTED ... <code>: <reason>`. The codes are:

| Code | Meaning |
|---|---|
| `unsupported-players` | more than 8 live seats (or folded plus live seats above 8), or fewer than 2 |
| `unsupported-street-root` | only a preflop root is supported |
| `unsupported-limp-line` | a limp on the path cannot be represented |
| `unsupported-size` | a recorded size cannot be put exactly into the tree. Example: a raise that no opponent can answer, which the Workbench allows and the engine does not |
| `unsupported-payoff` | the payoff is not supported: bounty, satellite, ICM without context, ICM for cash, more than 16 players |
| `unsupported-cash-feature` | a cash rule the engine cannot model. Examples: a straddle other than 2 BB, or "no flop, no drop" off |
| `engine-rules-mismatch` | the engine's rules reach a different actor, street or amount than the recorded hand |
| `unsupported-ante-side-pot` | a big-blind-ante hand where a live seat starts with less than the big blind plus the ante. EightMax counts the ante as the big blind's own side-pot contribution, the Workbench as dead money; only in this case the pots differ |
| `invalid-decision-point` | the decision point is missing, failed or malformed |
| `invalid-options` | the translation options are malformed |

### 2.5 Analysis (service only)

| Setting | Values |
|---|---|
| **Source** | `auto`: a precomputed chart strategy when one matches exactly, otherwise a native calculation. `native`: always a native calculation. `precomputed`: charts only. |
| **Allow an approximation** | Off by default. When it is on, and only for chart lookups, a nearby chart situation may answer. The result is then labelled `APPROXIMATION` and lists what was mapped. |
| **Deals** | Default 500,000. Service maximum 2,000,000. |
| **Threads** | Default 2 requested. Service maximum 2. With the default training stream (`shared`) mwcli trains on **one** thread whatever this says (the result shows threads requested 2, used 1); the threads are used by the EV calculation. |
| **Training streams** | `shared` (default; the committed reference results) or `deal`: the deals are trained in batches on the requested threads. `deal` gives the same trained state for any thread count, but another strategy sample than `shared`. |
| **Batch deals** | `deal` only: 1..64, default 8. mwcli counts batches, so it is given ceil(deals / batch) iterations; the result reports the deals mwcli trained. |
| **Memory (MiB)** | Default 2048. Service maximum 2048. |
| **Time limit (s)** | Default 900. Service maximum 1,800. |

The defaults and maxima are read from the service. A larger service maximum can be set with
`serve --max-deals N --max-threads N --max-mem-mib N --max-timeout-s N`.

Values outside the bounds are refused before anything is sent. **Request analysis** sends the record and the decision index to the
service. The progress line shows the job, its stage and the elapsed time. The stages are `identity`, `translate`, `replay`, `lookup`,
`train`, `node`, `ev` and `done`.

**Cancel** stops the running job: the service's bridge kills the solver process. The cancelled job ends with the error
`analysis-cancelled` and no actions. Only one job runs at a time.

The analysis work folder and the trained-state cache are in the user's temporary folder. A folder inside the application folder is
refused. On Linux and macOS the folder is created private (mode 0700) and refused when it belongs to another user or others can
write to it.

The trained-state cache **stays on disk after the service stops**: up to 4 states and 2 GiB (a 500,000-deal state of the first
integration decision is about 437 MB). The section shows its folder and size. Delete the folder to free the space, or start the
service with `--delete-cache-on-exit`.

### 2.6 Result

A result comes from **Import saved analysis result (.json)** or from the service. Either way, it is **verified again in this browser**
before any number is shown:

1. format and honesty rules (`src/solver-analysis-result.js`): `gtoClaim` and `accuracyVerified` false, frequencies in [0, 1] summing
   to 1, finite EVs, labels, and the status that goes with the source;
2. the record: it is embedded in the result, or it is a loaded hand with the same record key. The record must validate, and its
   SHA-256 and record key must equal the saved ones;
3. the decision point is **re-reconstructed** here and compared field by field with the saved one. Every differing field is listed
   under *Mismatches* with the saved and the reconstructed value;
4. every action is checked against the Workbench rules of this decision (`src/decision-validator.js`): legal kinds, call amount,
   raise sizes within the range, whole chips, and no actions on a refusal;
5. native calculations: the translation is re-derived, and the spec SHA-256, canonical spec SHA-256 and node request SHA-256 must
   equal the saved ones;
6. every shown EV must equal its recorded IEEE-754 bits (`reproducibility.evBits`).

There are three verdicts:

- `VERIFIED in this browser`: every check passed and there are no solver numbers to check (a refusal);
- `STRUCTURE VERIFIED in this browser - solver numbers NOT verified`: every check that a browser can make passed, but the
  frequencies and EVs themselves were not checked (they need the chart files or the solver). This is never shown in green. The
  numbers are shown with this heading;
- `REJECTED in this browser`: a check failed. A rejected result's frequencies and EVs are **not shown**.

Two things cannot be checked in a browser. They are listed as `not checkable here` and never counted as passed:

- the repeated chart lookup: the pinned chart files are read only by the Node tools;
- the recomputed engine output: this needs the solver.

Use `node tools/solver-analysis-0370m64.cjs verify-result FILE [--recompute]` for both. A result whose solver numbers were changed in a
way that keeps every rule above can only be detected by `--recompute`. `verify-result` gives `VERIFIED` for a chart result (the lookup
is repeated bit for bit) and for a native result with `--recompute`; a native result without `--recompute` is
`STRUCTURE VERIFIED - solver numbers NOT verified` (exit 3).

`--recompute` trains again with the saved settings and requires the same spec, state, EV request, EV bits and frequency bits, and the
same node output. The node output is compared by `reproducibility.nodeOutputSha256Lf`, its SHA-256 with LF line ends, because
`mwcli.exe` on Windows ends its output with CRLF and the Linux build with LF; `nodeOutputSha256` keeps the hash of the raw bytes. A
result saved before this field existed is compared by its raw hash. So a result made on Linux can be recomputed on Windows, and the
other way round.

The result shows:

- **Strategy source**:
  - `native calculation`: EightMax 5.35 mwcli. Shows the deals, the threads requested and used, the abstraction, the payoff, the
    live seats, and the solver identity;
  - `precomputed strategy`: an EightMax 5.35 chart file. Shows the chart, the file, its SHA-256 and the model exploitability;
  - `APPROXIMATION`: shows the mapping;
  - `unsupported` / `error`: shows the codes and reasons, and lists no actions. Two error codes mean that the deal budget did not
    train the hero hand at the decision node; raise **Deals** and run it again:
    - `no-strategy-row`: the engine stored no strategy for the hero hand at this node;
    - `strategy-not-trained`: the stored average strategy is exactly uniform (1/k for each of k actions). That is the engine's
      starting strategy, recorded while every regret was still zero, not a strategy, so its numbers are never shown as one.
- **Action frequencies**: one row per action, with:
  - the category (fold, check, call, bet, raise, all-in; a raise on a street without a wager yet is a bet);
  - the amount TO in BB and in chips. A pot-fraction size rounded to whole chips is marked;
  - the frequency of the hero hand;
  - the EV in BB, its standard error and the EV status;
  - whether the action is legal.

  Below the table come the sums by category and, where available, the whole range's frequencies at the node.
- **Available bet sizes** in the solved tree or chart, and the Workbench sizes that are **not in the tree**.
- **Coverage and quality**:
  - the coverage status (`exact`, `approximate`, `unsupported`, `error`);
  - whether the node was visited, and whether the strategy row and the abstraction key were found;
  - the EV status and method;
  - the fallback influence and the largest fallback share;
  - every warning. Examples: `influence-notable`, `influence-substantial`, `fallback-share-high`, `not-in-tree`, `model-assumption`,
    `rounded-size`, `icm-context`, `approximation`, `cache-hit`, `threads-not-used`. The `model-assumption` warnings list what the
    native model assumes: chip EV, folded seats, uniform ranges, the abstraction, **no open limp in the tree** (`noLimp`), and every
    **recorded size added to the tree** (for example the CO open to 2.5 BB next to the menu's 2.2 BB).
- **Calculation time and resources**: identity, train, node, EV, lookup and total times, peak memory, and the size of the trained state.
- **Reproducibility**: spec, state and node output SHA-256, the EV bits and the seeds.
- The honesty line.

**Replay: verify again** re-reconstructs the decision point and re-validates the shown result. **Export shown result (.json)** saves
the result unchanged; importing that file again gives the same verdict. **Results in this session** lists every imported or computed
result with its verdict. Use **Show** to return to one of them.

## 3. Worked example: the first integration decision

1. Open `START.html` > **Solver analysis** > **Import recorded hands** >
   `examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl`.
2. The decision `action 7` is chosen: the BB (seat 2) with 5d 5h faces a CO open to 2.5 BB. The four players before the CO folded,
   and so did the BTN and the SB. The section shows:
   - pot 4.8 BB (480 chips) and to call 1.5 BB (150 chips);
   - raise range 4.0 - 24.9 BB (400 - 2490 chips, the maximum is all-in);
   - effective stack 24.9 BB;
   - a supported native translation: 4 live seats at the root (CO, BTN, SB, BB), node path [2, 0, 0], hero hand index 585.
3. **Import saved analysis result** > `examples/solver-analysis/first-integration/workbench-result.json`. This is the committed native
   calculation: 500,000 deals, 2 threads requested (1 used: the shared training stream), 2048 MiB, mwcli build `2e68f567199245a4`. It
   is `STRUCTURE VERIFIED in this browser - solver numbers NOT verified` (the engine output needs `verify-result --recompute`). The
   section shows:
   - fold 0.36 %, call 2.5 4.23 %, raise to 7.5 60.13 %, all-in 24.9 35.28 %, with EVs and standard errors;
   - the warnings `influence-substantial` and `fallback-share-high`: up to 46.58 % of the EV probability mass used the uniform
     fallback.

   These numbers are one budget-dependent sample of the solver's model, not a converged or verified strategy and not a
   recommendation. The most frequent action (raise to 7.5) and the action with the best EV (call: 0.573 +- 0.084 BB against
   0.539 +- 0.149 BB) differ within the noise, and the chart answer for the 2.0 BB open is call 100 %.
4. Import `first-integration-bb-vs-co-open-2.0.jsonl` and `precomputed-2.0-result.json`. This is the same table with a 2.0 BB open.
   The chart 5.18 strategy for 55 is call 100 %.
5. Import `chart-refusal-2.5-result.json`: no exact precomputed strategy exists for the 2.5 BB open
   (`no-exact-precomputed-strategy`). The reason includes `CO open size 2.5 BB not in chart (chart opens 2.0 BB)`. No actions are
   listed.
6. Import `approximation-2.5-result.json`: the 2.5 BB decision answered from the 2.0 BB chart because the approximation was allowed.
   It is labelled `APPROXIMATION`, coverage `approximate`, and each action shows its chart counterpart, for example
   `Call 2.5 (chart: Call 1)`.

## 4. Command line

`node tools/solver-analysis-0370m64.cjs <verb>`. On Windows, use `RUN-SOLVER-ANALYSIS.cmd`, which runs the bundled Node.js.

| Verb | What it does |
|---|---|
| `identity [--json]` | Locates and verifies the EightMax 5.35 program (pinned SHA-256 and `--build-id`). Exit 0 if verified, 1 otherwise. |
| `analyze --hands F.jsonl --hand H --action K [options] [--out DIR] [--json]` | Analyses one decision (also `analyze F.jsonl H K`; H is the record's hand number). Writes `DIR/analysis-hH-aK.json` and prints a summary. |
| `batch [--hands] F.jsonl [--pairs H:K,...] [--actions scenario\|preflop\|all] [--max N] [options] [--out DIR]` | Analyses several decisions (by default each record's scenario hero action) and writes `DIR/batch.json`. |
| `verify-result RESULT.json [--record F.jsonl --hand H] [--recompute] [--out DIR]` | The Node verification. It also repeats the chart lookup. With `--recompute` it runs the native calculation again and compares the spec, state, node output and EV request hashes and the EV bits. Exit 0 `VERIFIED`, 3 `STRUCTURE VERIFIED - solver numbers NOT verified` (a native result without `--recompute`), 1 `NOT VERIFIED`. |
| `verify-examples [--out DIR] [--recompute]` | `verify-result` for every saved result under `examples/solver-analysis/`. Results that are structure-verified only are counted, not failed. |
| `serve [--port 48764] [--max-deals N] [--max-threads N] [--max-mem-mib N] [--max-timeout-s N]` | Runs the local analysis service on 127.0.0.1. Ctrl+C stops it. |
| `wait-ready [--port 48764] [--timeout-s 30]` | Waits until the service answers. The launcher uses it before opening the browser. |

The request options are:

- `--source auto|native|precomputed`, `--allow-approximation`;
- `--deals N`, `--threads N`, `--mem-mib N`, `--timeout-s N`;
- `--ev-samples N`, `--ev-seed N`, `--ev-method auto|exact|sampled`, `--no-ev`;
- `--seed N`, `--menus default|light`, `--payoff chip|icm`;
- `--streams shared|deal`, `--batch-deals B` (see **Training streams** above);
- `--no-cache`, `--cache-dir DIR`, `--work-dir DIR`, `--delete-cache-on-exit`.

Exit codes:

- 0: exact or approximate. An approximate result needs `--allow-approximation`;
- 1: refused, unsupported, error, or a verification difference;
- 2: usage error.

Every output goes **outside** the application folder:

- `--out DIR` if given;
- otherwise a time-stamped folder under `<temp>/EightMax-Workbench-Analysis/results/`.

A folder inside the application folder is refused (exit 2).

## 5. Launchers (Windows)

| Launcher | What it does |
|---|---|
| `RUN-SOLVER-ANALYSIS.cmd` or `RUN-SOLVER-ANALYSIS.cmd serve [PORT]` | Starts the service and opens the connected section. |
| `RUN-SOLVER-ANALYSIS.cmd analyze FILE.jsonl H K [options]` | Analyses one decision: hand H of FILE.jsonl, before its action K (0 = first). |
| `RUN-SOLVER-ANALYSIS.cmd first-test [options]` | The first integration test: the Workbench result compared with the solver alone. |
| `RUN-SOLVER-ANALYSIS.cmd standalone [DEALS]` | Same as `STANDALONE-SOLVER-CHECK.cmd`. |
| `RUN-SOLVER-ANALYSIS.cmd identity` | Checks the bundled solver program (SHA-256 and build id). |
| `RUN-SOLVER-ANALYSIS.cmd verify FILE.json` | Verifies a saved result again (replay, legality, hashes). |

Results go to `%LOCALAPPDATA%\EightMax-Test-Workbench\SolverAnalysis\`. The exit codes are 0 ok; 1 refused, unsupported, error or
difference; 2 wrong option; 5 the bundled Node.js is missing.

`STANDALONE-SOLVER-CHECK.cmd [DEALS] ["output folder"]` solves the first integration decision with `solvers\eightmax-5.35\mwcli.exe`
**alone**, without Workbench code or Node.js. It uses the committed spec and requests in `examples\solver-analysis\first-integration\`
(500,000 deals by default) and compares:

- the trained state SHA-256;
- the node output SHA-256: byte-identical (LF line ends, the committed file), or identical apart from the line ending (mwcli.exe on
  Windows writes CRLF; `expected-sha256.txt` holds both hashes, `node` and `nodecrlf`). The check says which;
- the EV bits.

The output goes to `%LOCALAPPDATA%\EightMax-Test-Workbench\StandaloneSolverCheck\`. The exit codes are 0 identical; 1 different or
failed; 5 mwcli.exe or the committed files missing.

The committed expectations come from the Linux build of the 5.35 source. In the Windows CI round 6 (recorded in the Milestone 6.4
follow-up notes; not run again for this guide) mwcli.exe gave the same trained state and EV bits and the same node output apart from
the CRLF line ending.

## 6. Formats

- Recorded hand: `eightmax-workbench-recorded-hand` version 1. See the header of `src/recorded-hand.js`.
- Decision point: `eightmax-workbench-decision-point` version 1. See the header of `src/hand-replay.js`.
- Analysis result: `eightmax-workbench-solver-analysis` version 1. See the header of `src/solver-analysis-result.js`.

## 7. What the section never does

- It never touches the simulator, its controls, capture or input. It makes no request to the desktop host.
- It never writes files: exports are browser downloads that you save.
- It never stores anything in the browser.
- Without the service it makes no network request. With the service it makes requests only to same-origin `api/analysis/` URLs.
- File contents are shown as text, never as HTML.

## 8. Tests

`tests/solver-analysis-ui-0370m64.test.cjs`:

- **Helpers** (no browser): the browser verification agrees with `analysis/analyzer.cjs` on every committed example. Six kinds of
  tampering are rejected by the named check:
  - the decision point;
  - the record;
  - the frequency sum;
  - `gtoClaim`;
  - an illegal size;
  - the spec SHA-256.

  Bad lines are reported with their line numbers.
- **Offline** (Playwright, `START.html` as a file):
  - the BB decision: pot 4.8 BB, to call 1.5 BB, raise 4.0 - 24.9 BB;
  - the committed native, precomputed and refusal results;
  - native-translation refusals: `unsupported-cash-feature` (3 BB straddle) and `unsupported-size`;
  - tampered results rejected, with no numbers shown;
  - the export round trip for results and hands;
  - no request, nothing stored, no page error.
- **Service with a fake solver program**:
  - an analysis requested from the section finishes;
  - limits above the maximum are refused;
  - a job whose solver hangs in training is cancelled from the section.
- **Real mwcli** (only with `EIGHTMAX_M64_MWCLI` set to the pinned Linux mwcli):
  - a 20,000-deal native calculation from the section, with the state SHA-256 as committed;
  - a 400,000-deal run cancelled while it trains.

Without Playwright the browser tests are reported as SKIPPED, never as passed.
