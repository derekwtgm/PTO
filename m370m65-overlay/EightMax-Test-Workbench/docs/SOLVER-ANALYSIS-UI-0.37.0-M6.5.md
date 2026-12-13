# Solver analysis panel, section 7 (EightMax Test Workbench 0.37.0 Milestone 6.5, package U)

Design section 6 (UI). Offline replay analysis only: nothing here touches the simulator, its controls, capture or input, no decision
is executed and nothing is sent to a table. No claim of game-theory-optimal play (gtoClaim false), accuracy not verified
(accuracyVerified false).

## Files

| File | Role |
|---|---|
| `src/solver-analysis-ui-0370m65.js` | Section 7 of the Solver analysis panel (browser, pure UMD; global `WorkbenchSolverAnalysisUI65`). Builds its DOM with `createElement` / `textContent` only. Makes no request of its own: it calls the service through the 6.4 panel's same-origin request function (`window.solverAnalysisPanel.api`, relative URLs under `api/analysis/`, the page token). |
| `src/solver-analysis-report-0370m65.js` | Pure report helpers shared by the browser and the service (global `WorkbenchSolverAnalysisReport65`): strategy source, 95 % EV intervals, limitations, stage rows, compare, the report document and its offline HTML page. |
| `analysis/service-0370m65.cjs` | The 6.5 jobs and endpoints of the local analysis service (Node). Created by `analysis/service.cjs` when it has an engine manager. |
| `src/solver-analysis-ui.js` | 6.4 panel; two additive changes: the panel object exposes `api` (null when not served by the service), and the identity row names the 6.5 engine in effect (`match engine <id> (<label>, EightMax <version>)`) instead of always "the pinned EightMax 5.35". |
| `dashboard.html`, `tools/build.py`, `START.html` | Load / inline the two new browser modules after `solver-analysis-ui.js`. |

## What the section shows

| Part | Content |
|---|---|
| 7.1 Engines | Active engine (id, version, build, status, label, how chosen); installed engines with compatibility (usable with identity basis, or REJECTED with its code and reason); the routes each can run: preflop MCCFR, postflop multiway MCCFR, heads-up DCFR (with the missing features and `engine-feature-missing`); ranges method (`--ranges` or `--node` per seat). Select and roll back (refused while a run is active). |
| 7.2 Hardware | Engine `--hardware` (5.36+; 5.35: `engine-feature-missing`) and its recommendation (advice; applied to the form only with the Apply button, lowered to the service maximum); CPU and memory of the service computer (Node `os`, labelled); GPU: the 6.4 GPU detection (`--cuda-info` through the bridge) and "not used: the calculation is CPU-only" (5.36 has no GPU training). The probe result is kept per engine identity (engine id, build, program and manifest SHA-256) for 10 minutes (`hardwareCacheMs`); the Probe button always probes again (`refresh=1`); the table shows when it was probed. |
| 7.3 Run | Mode (`linked-postflop`, `preflop-rooted`, `quick`), budgets per street, threads, memory, time limit, EV samples, training chunk (the pause / resume points), training streams and batch, store (persistent / scratch), heads-up fallback (DCFR only = refuse, or the labelled MCCFR fallback). Start, pause, resume, cancel. |
| 7.4 Progress | Progress bar, state, stage, deals completed in this job, the training run (deals done / target, chunk i of n, deals per second), elapsed time (over sessions), threads requested / used, solver peak memory and the memory budget, CPU busy of the whole computer (all processes, labelled), GPU, free memory and the service process memory; the trainings of the job (trained / resumed / continued / store hit). |
| 7.5 Result | Verification in the browser (format and honesty rules, record, decision point re-reconstructed, actions legal for the root street; what cannot be checked in a browser is listed as not checkable); strategy source (native calculation / precomputed chart / store hit / saved result / imported / approximation / none; a loaded saved result is a store hit only when every strategy-store state it kept is present and intact, otherwise 'saved result' with the reason); engine, route and root street; result class of the analyzer and of the quality checks; action frequencies, EVs, standard errors, 95 % intervals (EV +- 1.96 x standard error), EV status, fallback share; fallback influence; the linked stages (street, route MCCFR or DCFR, budget, deals / iterations, store, time, memory, threads, rows / table, range fallback, exploitability, state SHA-256); convergence (`analysis/quality.cjs` checks with status, measured value, threshold, detail; the result class); limitations: model assumptions, refusals with reason codes, NOT RUN items; warnings; the honesty line. A result whose verification fails shows no numbers; an insufficiently trained result shows its withheld figures labelled WITHHELD. |
| 7.6 Store | Stored states (key, deals, build, streams, size, origin, last used, in use), paused runs, saved results with Load (its store states checked again: present and intact, or the code). Save the shown run's result. |
| 7.7 Compare | Any two of: runs, saved results, results of this session (6.4 section 6). Side by side: engine, route, budgets, result class, source, fallback influence, state SHA-256 per stage; per action frequency, EV, both 95 % intervals and whether they overlap; every difference; states and specs identical or not; budget stability (`analysis/quality.cjs`) when the same engine ran budgets B and 2B, shown as text: the largest frequency change against its threshold and each action's frequency at B and 2B. Shortcuts: run A again at twice its budgets, or on the engine chosen for the run. |
| 7.8 Export | The complete report as JSON (`eightmax-workbench-analysis-report`, version 1) and as one HTML page (inline CSS, no script, no link, no external asset). |

## Service endpoints (token, Host, Origin and Sec-Fetch-Site rules as every 6.4 path)

`GET engines/compatibility`, `GET hardware[?engineId=][&refresh=1]`, `POST runs`, `GET runs`, `GET runs/<id>`, `POST runs/<id>/pause|resume|cancel`,
`GET runs/<id>/report`, `POST compare`, `GET store`, `POST store/results`, `GET store/results/<id>` (all under `api/analysis/`).

- One engine run at a time: a 6.5 run refuses another run, the 6.4 `analyze` path, an engine select / roll back and the hardware probe
  with 409 `busy`; a 6.4 `analyze` job refuses a 6.5 run, select / roll back and the probe; a hardware probe (engine `--hardware` and
  `--cuda-info`) refuses a run and a second probe. While anything runs even a kept probe result is refused (409).
- Pause: accepted (202) while the job runs; it takes effect at the next training chunk boundary (`trainingRunning` true), or before the
  job's next training when none is running. When no training remains the job finishes and the view reports `pauseOutcome` "not
  applied: ..." with `pauseRequested` false (no pause left pending).
- Every MCCFR stage state comes from the strategy store (`analysis/strategy-store.cjs`): an exact hit is reused; otherwise the state is
  trained by the checkpointed runner (`analysis/training-runner.cjs`) in chunks (resumed from a smaller stored state when there is one)
  and put into the store, then used by the linked analyzer (`analysis/linked-analyzer.cjs`). For a preflop decision the stored state is
  placed into the job's state cache of the 6.4 analyzer. Pause stops the training at the next chunk boundary and keeps the checkpoint;
  resume continues from it (stages already stored are store hits); cancel kills the running chunk and removes the partial run.
- Store `scratch`: a store in the job folder, removed with the job. Jobs and partial files live in the analysis work base, the
  persistent store and saved results in the user data dir (`<data dir>/strategy-store`, `<data dir>/analysis-results`), never in the
  application folder.
- Convergence: the `analysis/quality.cjs` checks applied to the figures a result records (row trained, visits, EV interval, continuation
  fallback, range fallback, heads-up exploitability for a DCFR stage); seed stability and the multiway deviation gain are NOT RUN in a
  job; budget stability only in a compare of budgets B and 2B. NOT RUN is never counted as passed.

## Tests and evidence

`tests/solver-analysis-ui-0370m65.test.cjs`:
- helpers (no browser): report, strategy source (incl. saved result vs store hit), intervals, limitations, compare, offline HTML, the
  budget-stability text, the run form, convergence, pure modules;
- endpoints with fake engines (rejected engine and its code, hardware without `--hardware`, run checks, the heads-up refusal
  `engine-feature-missing` with nothing trained);
- one engine run at a time with a fake engine whose training never ends: 409 for analyze, select, rollback, runs and hardware while a
  6.5 run trains, and for runs, select, rollback, hardware and analyze while a 6.4 analyze job trains; accepted again when idle;
- the jobs object with a gated engine manager: a probe in flight blocks a run and a second probe; probe cache per engine identity,
  expiry, refresh; the 6.4 flag; a pause with no training running is reported as not applied when the job ends;
- real engines in Chromium at 3072 x 1728 CSS px, device scale 1.25 (3840 x 2160 at 125 %): EightMax 5.35 (pinned Linux mwcli,
  legacy) and 5.36 (Linux mwcli, any build; its SHA-256 and build are recorded) in a temporary application root. Each screen is
  checked for horizontal scroll, controls of at least 24 CSS px, clipped text and values shown as `[object Object]` / `undefined` /
  `NaN`. Engines: `EIGHTMAX_M64_MWCLI` (5.35) and `EIGHTMAX_M65_MWCLI_536` or `EIGHTMAX_M65_MWCLI` (5.36); without them the browser
  test is SKIPPED.

The service listens on 127.0.0.1 with an ephemeral port only while a test runs (allowed for the package U UI tests) and is stopped
afterwards. Screenshots (PNG, < 2 MB) and the measured runs (`ui-run-0370m65.json`) are written ONLY when `EIGHTMAX_M65_UI_SHOTS`
names a directory; a normal suite run changes no tracked file. The committed `evidence/0.37.0-m65/ui/` was produced by one run with
`EIGHTMAX_M65_UI_SHOTS=evidence/0.37.0-m65/ui`; its figures are the ones in `ui-run-0370m65.json`.

Heads-up DCFR (design 7.1 / 7.2): the test follows the engine's `--capabilities`. 5.35 (no `huSolver`) refuses the heads-up river
decision with `engine-feature-missing` (nothing trained, `09-heads-up-refusal.png`). For 5.36 without `huSolver` it expects the same
refusal; with `huSolver` it expects the DCFR route: either a DCFR stage with its result, or a labelled refusal of the DCFR stage with
its code (never `engine-feature-missing`). With build `5a3e3ca9760c913f` (sha256 `c5d561b3...`) the route went to the flop DCFR stage,
which mwcli refused `solver-refused` ("this solve needs an estimated 2228.3 MiB ... above memMiB=2048; nothing was allocated") at the
service maximum of 2048 MiB (`14-heads-up-536.png`). A solved DCFR stage in the UI is NOT RUN (it needs more than 2048 MiB here).
