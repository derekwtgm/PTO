# Benchmarks - EightMax Test Workbench 0.37.0 Milestone 6.6 (package B)

Design: section 6 of the 6.6 design (items 1 to 4) and the open CI items of packages Q and H. Nothing here is a claim of
game-theory-optimal play: every row and report carries `gtoClaim` false and `accuracyVerified` false, and no GTO percentage is
given anywhere. The quality thresholds of `analysis/quality.cjs` are FROZEN and unchanged. The targets of the design are shown next
to the measured value and are never reported as a pass.

THE BENCHMARK ITSELF HAS NOT BEEN RUN. The full B1 benchmark (134 cells, 62 decisions x 6 budgets, the unseen set, the
2,776-situation matrix, value stability) takes many machine hours. Package B therefore provides the tools and the sharded GitHub Actions workflow, and smoke-tests
every tool locally on 2 or 3 small cells with the 5.36 Linux build (section 7). The CI runs are started by the main thread (section 9).

## 1. Files

| file | what |
|---|---|
| `tools/bench-row-0370m66.cjs` | the per-cell fields every benchmark row records: `settings` (the analyze options and the request the analyzer built) and `bench` (engine build / version / SHA-256, result class, quality checks, EV policy, two-stage decision, EV runs, EV CI, continuation fallback, fallback by action, average / current shares) |
| `tools/solver-coverage-0370m65.cjs` (6.5 tool, changed) | `--set-file FILE` (the cells of a set file, e.g. the unseen set), `--ev-time-budget-s S` (two-stage EV time budget); each row records `set`, `settings`, `bench` |
| `tools/decisions62-0370m65.cjs` (6.5 tool, changed) | `--ev-time-budget-s S`; the preflop-rooted study receives `evTwoStage` / `evPolicy` ONLY when `--ev-two-stage` / `--ev-policy` is given, so a B0 request keeps its 6.5 bytes; each entry records `settings` and `bench` |
| `tools/stability-0370m66.cjs` (6.6 Q tool, changed) | `--set-file FILE`, `--subset cov134` and `--shard i/n`; the output is rewritten after every decision (`partial` true, `planned` ids; review fix B-5) |
| `tools/coverage-matrix-0370m65.cjs` (6.5 tool, unchanged) | the 2,776-situation matrix (STATIC support classes, no training), now a set of the B1 request (sets `matrix-b0`, `matrix-b1`; review fix B-3) |
| `tests/fixtures/m66/bench/capabilities-5.36-7f8469d8a33cab7f.json` | `mwcli --capabilities` of the 5.36 Linux release program 7f8469d8a33cab7f (the B0 capabilities of the matrix; the 6.5 default file is of the older build ef359583d4288fdc, huSolver false) |
| `tools/bench-unseen-0370m66.cjs` | builds and checks the unseen validation set |
| `tests/fixtures/m66/bench/unseen-set-0370m66.json` | the unseen set (64 decisions) |
| `tools/bench-report-0370m66.cjs` | merge and report: produced / quality-approved / approximate-abstracted / refused / not run per street, B0 vs B1, the unseen set, the 62-decision study per budget, the 2,776-situation matrix (static), value stability, shard status, per-cell tables, targets; the PLANNED decisions are the denominators (`--expected`) |
| `tools/bench-ci-0370m66.cjs` | the CI glue: request validation, matrix, engine record, shard preparation, merge, planned decisions (`expected`), shard-time estimate, TAP judgement |
| `ci-drafts/m66-bench.yml` | sharded benchmark workflow (DRAFT; installed by the main thread) |
| `ci-drafts/m66-q537.yml` | value stability and the REAL 5.37 tests with EightMax 5.37 compiled in the job (DRAFT) |
| `ci-drafts/m66-bench-request.json` | the B1 request (5.37 built from `eightmax-5.37`), with placeholders (`_fillIn`) |
| `ci-drafts/m66-bench-request-b0-unseen.json` | optional: B0 on the unseen set (5.36 release build, 6.5 settings) |
| `ci-drafts/m66-q537-request.json` | value stability on six smoke decisions and the real 5.37 tests of packages Q and H |
| `tests/bench-0370m66.test.cjs` | tests of all of the above |
| `evidence/0.37.0-m66/bench/` | the local smoke runs (5.36), the B0 report rebuilt from the 6.5 CI results, the local end-to-end run of the CI glue, the unseen set in Markdown |

## 2. B0 and B1

| | B0 | B1 |
|---|---|---|
| engine | EightMax 5.36 Linux release build `7f8469d8a33cab7f` (SHA-256 `66869303...0a43a34`) | EightMax 5.37 compiled in the job from the commit of branch `eightmax-5.37` named in the request (`EightMax/source`, gcc-13 `13.3.0-6ubuntu2~24.04.1`) |
| settings | the 6.5 settings (one-run EV with policy average, no abstraction) | `--ev-two-stage` (two-stage EV, default time budget 600 s), `--ev-policy auto` (averageThenCurrent when the engine lists it in `capabilities.features.evPolicies`, else average, recorded in `bench.evPolicy`), `--abstract-upstream` (abstraction ON, the result class `approximate-abstracted` is counted SEPARATELY), the resource-aware limits of package H |
| 134 cells | `m65-study-results/49688348770-attempt-2` `cov134-m65/cov134-m65.jsonl` (134 lines, SHA-256 `011b169a...`; the same bytes in attempt 1) | set `cov134-b1` |
| 62 decisions | `m65-study-results/49688348770-attempt-2` `decisions62/decisions62.jsonl` (978 lines, SHA-256 `1fe3fc77...`, every shard; review fix B-1: the attempt-1 file, 936 lines, misses shard 13 and is not used) | set `d62-b1` |
| 2,776-situation matrix | set `matrix-b0`: `tools/coverage-matrix-0370m65.cjs --capabilities tests/fixtures/m66/bench/capabilities-5.36-7f8469d8a33cab7f.json` (static) | set `matrix-b1`: the same tool with `--engine` (the capabilities of the engine of the run; static) |
| unseen set | optional (`m66-bench-request-b0-unseen.json`) | set `unseen-b1` |

Value stability (`tools/stability-0370m66.cjs`, 3 seeds, REPORTED, never gating) runs on the 134 cells (`--subset cov134`) and on
the unseen set. Every row records its own settings (`row.settings.given` = the analyze options, `row.settings.request` = limits,
budgets, EV stages, quality gate, the linked budgets, payoff, source) and the engine build that produced it (`row.bench.engine`).
A 6.5 row has no `bench`; the report then takes the engine from the request (`--engine-b0`) and says so (`engineBuildSource`).

## 3. The unseen validation set

`tests/fixtures/m66/bench/unseen-set-0370m66.json`, built by `node tools/bench-unseen-0370m66.cjs --out FILE [--md FILE.md]`
(seed 660601, about 14 s) and checked byte for byte by `node tools/bench-unseen-0370m66.cjs --check FILE` (the test does the same).
Fingerprint `076c67a973a5001d8460bb5f0666ebdf354db6c7874b79e3ea75310255d761fd`. 64 decisions (minimum 60), 16 per street.

### 3.1 Sources

| source | kind | format | hands | eligible decision points |
|---|---|---|---:|---:|
| `t8-file-s21` | committed file `examples/solver-analysis/hands/sample-8max-25bb-independent-mixed-seed21-50.jsonl` | tournament 8-max 25 BB | 50 | 734 |
| `t8-25bb-s6601` | recorded by `tools/record-hands-0370m64.cjs` (seed 6601, mixed) | tournament 8-max 25 BB | 200 | 2951 |
| `t8-15bb-s6602` | recorded (seed 6602, mixed) | tournament 8-max 15 BB | 150 | 2141 |
| `t8-40bb-s6603` | recorded (seed 6603, passive) | tournament 8-max 40 BB | 150 | 3084 |
| `t6-25bb-s6611` | recorded (seed 6611, mixed) | tournament 6-max 25 BB | 200 | 2426 |
| `c8-100bb-s6621` | recorded (seed 6621, mixed) | cash 8-max 100 BB | 200 | 3916 |
| `c6-100bb-s6631` | recorded (seed 6631, mixed) | cash 6-max 100 BB | 200 | 3253 |

The tournaments use the tournament default SB 0.5 / BB 1 / ante 0.1 BB (chips 50 / 100 / 10; 8-max starting pot 2.3 BB; the test
checks every decision). The file lists every source with its SHA-256, and every decision stores its record (`recordLine`) with
`recordSha256`; `loadSet` refuses a changed record.

STATED DEVIATION: the task asks for "recorded hand files not used by the 134/62 sets". Only one committed recorded file qualifies
(the others are named by the 134/62 tools, rule E1), and 50 hands are far too few for a stratified draw. The other six sources are
therefore recorded by the Workbench's own hand recorder with fixed seeds, during the build; they are reproducible (the recorder
options and the SHA-256 of each recording are in the set file) but are not separate files in the tree.

### 3.2 Exclusion rule (in the set file, `exclusion`)

- E1: a source file named by a tool or fixture that builds the 134/62 sets is refused.
- E2: a decision whose hand (record key) is the hand of a cell of the 6.4 matrix (1034 cells; contains the 134-cell sample and the
  62 cells) or of the 6.5 coverage matrix (2776 cells) is excluded.
- E3: a decision whose public spot (format, blinds, ante, straddle, rake, starting stacks in BB by position, the action line to the
  decision in BB, street, hero position; cards left out) equals the spot of any cell of those matrices is excluded (2472 spot keys).
- E4: a decision point that does not replay is excluded.
- At most one decision per hand over the whole set.

### 3.3 Draw

Stratified by format and street with fixed quotas: tournament 8-max 9 per street (36), tournament 6-max 3 (12), cash 8-max 2 (8),
cash 6-max 2 (8). Formats are drawn in that order (8-max tournaments first), streets river, turn, flop, preflop (rarest first);
inside a stratum the order is sha256(seed | source | record key | action index). No stratum has a shortfall.

### 3.4 Known bias of the sources (a limitation, stated)

The recorder's scripted players check whenever they can, so the postflop decisions are almost all LIMPED MULTIWAY pots. Heads-up
postflop is about 3 % of the candidates and the draw holds NO heads-up postflop decision, so the unseen set does not exercise the
heads-up DCFR route. 13 postflop decisions have more than 6 live players at the street root (flop 7, turn 2, river 4; 11 of them
also at the decision itself, `live` in the set file, which counts the players still in at the decision); the analyzer has no route
for them (the translator refuses `unsupported-players`) and the coverage tool records them as NOT RUN with that reason. The report
counts them in the denominator (they lower availability), as "not run", not as solver refusals, and lists them per street as
"outside every route BY DESIGN" (review fix B-7), so the unseen-set availability is not read against the 134-cell figure. A later set should draw from recorded play with real aggression.

## 4. Report (`tools/bench-report-0370m66.cjs`)

    node tools/bench-report-0370m66.cjs [--cov134-b0 F[,F]] [--cov134-b1 F] [--unseen-b0 F] [--unseen-b1 F] [--d62-b0 F] [--d62-b1 F]
        [--matrix-b0 F] [--matrix-b1 F] [--stability F[,F]] [--expected F] [--shard-status F] [--engine-b0 5.36:BUILD]
        [--engine-b1 5.37:BUILD] [--title T] --out R.json [--md R.md] [--merged-dir D]
    node tools/bench-ci-0370m66.cjs expected --request REQUEST.json --out EXPECTED.json

Denominators (review fix B-2): `--expected` names the PLANNED decisions of every input (`bench-ci expected` derives them from each
set's own arguments the way the tools select their decisions: `--set-file`, `--subset cov134`, `--ids`, `--cells`, `--budgets`; a B0
file gets the plan of the B1 set of the same kind). A planned decision without a row is counted as `not run` with the reason
"absent from the results (planned; missing, timed-out or unfinished shard)" and listed; a planned input without any file has every
decision absent; a row outside the plan is counted and listed. So a lost or timed-out shard LOWERS the percentages. Without
`--expected` the report says "denominator = the rows present". The merge always passes `--expected` and `--shard-status` (the shard
list of SUMMARY.json); a run with a missing, timed-out, failed or unfinished shard is marked INCOMPLETE RUN in the report, and the
merge job fails after the push. The 62-decision study counts every planned decision at every planned budget; value stability counts
every planned decision (absent = NOT RUN), and its street comes from the plan, a row, or the id's own street field between colons
(review fix B-4: `/(flop|turn|river)/` matched `preflop` as `flop`).

The matrix section (review fix B-3) shows, per street, the STATIC support classes (exact / precomputed / approximate / unsupported)
and the default-path class of the 2,776 situations for B0 (the recorded 7f8469d8 capabilities) and B1 (the engine of the run), and
the cell-by-cell moves. The matrix is not trained: produced and quality-approved are not defined for it (open item 6).

Classes of a decision (one per decision; comparison rows `hu-mw-fallback` are not counted): `quality-approved` (usable and every
quality check passed), `produced` (an exact-tree strategy was produced; INCLUDES quality-approved), `approximate-abstracted` (usable
only on an abstracted tree; counted SEPARATELY, never as produced), `refused` (with the refusal code), `not run` (with the reason).
Per street and in total, for B0 and B1, and the class moves B0 -> B1 per cell. The 62-decision study is reported per budget on the
decision's OWN route (preflop or 7+ live: preflop-rooted; 2 live postflop: hu-dcfr; 3 to 6 live postflop: postflop-rooted); an entry
that is missing in the files (B0 shard 13) is counted as not run and listed (`missingOwnRouteEntries`). Per cell: class, checks,
fallback by action, average / current shares, EV CI, deals or iterations, EV samples, seconds, peak memory, engine build. Files are
merged line by line, the LAST line of a key wins.

Targets (design 6), shown as `target | measured | of`: availability (produced) >= 95 %, quality-approved >= 75 % overall and 80 / 75 /
75 / 90 % on preflop / flop / turn / river, median continuation-fallback share < 15 %. "targets are shown with the measured value; a
target is not a test and is never reported as a pass".

B0 rebuilt from the COMPLETE 6.5 CI results of round m66-b0 (`m65-study-results/49688348770-attempt-2`; inputs, SHA-256 and the
command in `evidence/0.37.0-m66/bench/b0-report/README.md`; report `evidence/0.37.0-m66/bench/b0-report/b0-report.md`, planned
decisions as denominators): 134 cells: 115 produced (85.8 %, target 95), 46 quality-approved (34.3 %, target 75), 19 refused
(hu-memory-refused 16, no-strategy-row 2, strategy-not-trained 1), 0 not run; quality-approved by street 8.5 / 54.5 / 60 / 76.2 %
(targets 80 / 75 / 75 / 90); median continuation fallback 36.1 % over 81 decisions (target < 15 %). 62 decisions (978 entries, 372
on the decision's own route, none missing), per budget 100k / 250k / 500k / 1M / 2M / 4M: produced 31 / 47 / 47 / 38 / 11 / 0 of
62, quality-approved 25 / 39 / 38 / 31 / 10 / 0. (The first version of this document quoted 30 / 46 / 44 / 38 / 10 / 0 from the
incomplete attempt-1 file, where 2 to 4 own-route entries per budget were missing; review finding B-1.) Matrix B0 (static,
capabilities 7f8469d8a33cab7f): 2776 cells, exact 2631, approximate 34, unsupported 111; default path precomputed 379, trained 2252,
unsupported 145.

## 5. CI workflows

### 5.1 `ci-drafts/m66-bench.yml`

Triggered by a push of `m66-bench-request.json` to the request branch (`workbench-0370-milestone-6.6`), or by a dispatch. The branch
holds the request, `m66-bench/tree.tar.gz` (a `git archive` of the committed Workbench tree:
`git archive --format=tar.gz -o m66-bench/tree.tar.gz <commit> -- $(node tools/bench-ci-0370m66.cjs pack-paths)`), for release-536
the program `m66-bench/bin/mwcli536`, and the B0 files under `m66-bench/b0/`.

- `plan`: checks the tree SHA-256 of the request, validates the request, writes the matrix (set x shard).
- `engine` (ubuntu-24.04): ONE engine for all shards. `release-536`: the committed program, SHA-256 and build checked against the
  request. `build-537`: checkout of the exact commit of the request (verified with `git rev-parse HEAD`), gcc-13 pinned,
  `node source/tools/build.js build` and `sh source/native/build.sh linux ...`; `engine-info` reads `--build-id` and
  `--capabilities` THROUGH THE BRIDGE and refuses a build that is not 5.37 or not the request's `expectBuild`.
- `run`: one Linux job per shard, `timeout-minutes: 300`, fail-fast off. `prepare` checks the program against the engine record and
  writes the argument list; the workflow starts the tool itself (no eval, no shell string):
  `mapfile -t A < "$BENCH_ARGS"; timeout --kill-after=30s "${BENCH_TIMEOUT_MIN}m" node "$BENCH_TOOL" "${A[@]}"`, stopped at the set's
  `timeoutMinutes` (at most 285, so the job still uploads); `finish` records the exit code (124 / 137 = stopped at the limit) and the
  wall time. Results are uploaded always.
- `merge`: concatenates the shard outputs (one line per key, last wins), writes `SUMMARY.json` (shards planned / found / missing /
  timed out / failed / unfinished, `complete`), `SHARDS.json` and `EXPECTED.json` (the planned decisions), builds
  `BENCH-REPORT.json` / `.md` in process with both and pushes everything to the NEW branch `m66-0370-results/<run id>-<round>`
  (`-attempt-<n>` on a re-run). Only this job has `contents: write`. No secrets. A last step FAILS the job when `complete` is not
  true (after the push, so the partial results are kept): an incomplete run is never green.

The CI glue starts no process itself (the 6.4 / 6.5 isolation rule: only `analysis/mwcli-bridge.cjs` starts the solver); the tool is
started by the workflow step.

Results branch name (review fix B-6): the binding design (section 6 item 3) names `m66-0370-results/<run>-<job>`; the package B task
text named `m66-bench-results/<run id>`. The drafts now follow the DESIGN: `m66-0370-results/<run id>-<round>`, where `<job>` is the
request's round (`m66-b1`, `m66-q537`, ...), because one merge job per run pushes the output of every shard job of that round. This is
recorded as a deviation from the task text, not from the design.

### 5.2 `ci-drafts/m66-q537.yml`

The same layout for value stability and the REAL 5.37 tests: `plan` refuses any engine but `build-537`; `engine` builds 5.37 as above;
`stability` runs the sharded stability sets; `real-tests` runs the request's `realTests` with `EIGHTMAX_M66_MWCLI_537` set to the built
program (`node --test --test-concurrency=1 --test-reporter=tap`), and `tap-summary` FAILS the job when a test failed or a required
real test (`requireTests`: "M6.6 Q EV REAL 5.37", "M6.6 H abstraction REAL 5.37") was skipped or not found - a skipped real-engine
test is not a pass. `merge` pushes to `m66-0370-results/<run id>-<round>` and fails after the push when the run is incomplete.
The engine-manifest test (`tests/engine-manifest-537-0370m66.test.cjs`) compares the built program with the committed Linux manifest
(since package I: the final 5.37 build 7f6da16c6019e6a4, mwcli SHA-256 `f2ba4d20...6ec3`; before: 94e4ca4f56a7eba9) only when the
SHA-256 is the same and SKIPS otherwise (a SKIP is not a pass); it is not in `requireTests`, so another 5.37 commit or another compiler
does not fail the job (review finding B-8: rejected as a failure cause, the note is in the request's `_fillIn`).

### 5.3 Request (`format` `m66-bench-request`, `version` 1)

`round`, `tree {file, sha256}`, `engine` (`{select: release-536, file, sha256, build, version "5.36"}` or `{select: build-537, ref,
commit (40 hex), expectBuild (16 hex or null)}`), `maxParallel` (1..20), `sets[]` (`id`, `tool` one of the four benchmark tools,
`split` shard|none, `shards` 1..64, `output` jsonl|json, `timeoutMinutes` 1..285, `args` with `{OUT}` and without `--shard`, each a
plain string; optional `engineVersion`), `report {sets, files, stability, engineB0, engineB1, title}` (inputs cov134-b0/b1,
unseen-b0/b1, d62-b0/b1, matrix-b0/b1), `realTests`, `requireTests`.
Every value that reaches a command line or a path is validated (`validateRequest`).

### 5.4 Shards

`node tools/bench-ci-0370m66.cjs estimate --b0 FILE.jsonl --shards N [--factor F] [--order-of cov134|d62 [--budgets ...]]` gives an
ESTIMATE (labelled) of the seconds per shard from the per-decision times of B0 with the tools' own round-robin split. Checked against
the measured B0 shards: cov134 10 shards estimated 6122 s vs measured maximum 6199.8 s; d62 23 shards 10112 s vs 10112.2 s (both
from the first version of this document, on the attempt-1 files; not re-run in the fix pass).

cov134-b1 now uses 40 shards (review finding B-2: at 20 shards one shard held 2 of the 16 B0 hu-memory-refused cells, which B1 sends
to the abstracted solve with `--timeout-s 7200`). A worst-case BOUND per shard (not a measurement: B0 seconds of attempt 2 + 7200 s
per B0 hu-memory-refused cell + 600 s per cell for the second EV run) is at most 16614 s at 40 shards, under the 17100 s tool limit
(285 min); at 20 shards it was 23009 s. unseen-b1 uses 16 shards (4 decisions each). d62 60 shards (B0 estimate 6070 s). A shard that
still hits its limit is listed and its planned decisions are counted as absent. The coverage and 62-decision tools append one line
per decision and the stability tool rewrites its JSON after every decision (review fix B-5), so a stopped shard keeps what it
finished. (A stopped tool does not stop an engine child it started: a CI job ends anyway; on a desktop the child has to be stopped by
hand, seen in the local smoke.)

## 6. How to run locally

    export EIGHTMAX_M65_MWCLI=<work>/em536/src/build/linux/mwcli EIGHTMAX_M65_MWCLI_SHA256=66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34
    node tools/solver-coverage-0370m65.cjs --out B1.jsonl --profile m64 --ids <cells> --run-hu --hu-mem 2048 --hu-threads 2 \
         --ev-two-stage --ev-time-budget-s 30 --ev-policy auto --abstract-upstream
    node tools/solver-coverage-0370m65.cjs --out U.jsonl --profile m64 --set-file tests/fixtures/m66/bench/unseen-set-0370m66.json --ids <ids> ...
    node tools/decisions62-0370m65.cjs --out D.jsonl --ids <ids> --budgets 100000 --ev-two-stage --ev-policy auto --abstract-upstream
    node tools/stability-0370m66.cjs --out S.json --set-file tests/fixtures/m66/bench/unseen-set-0370m66.json --ids <ids> --seeds 1,2,3 --budget 100000
    node tools/bench-report-0370m66.cjs --cov134-b0 B0.jsonl --cov134-b1 B1.jsonl --unseen-b1 U.jsonl --out R.json --md R.md

## 7. Local smoke tests (5.36 Linux build, at most 2 threads, small budgets)

Evidence: `evidence/0.37.0-m66/bench/smoke-536/` (the commands as `run1.sh.txt` to `run3.sh.txt`, logs, rows, reports; local paths written as `<work>`, `<scratch>`).

- 134-cell tool, profile m64, B1 flags, 3 cells: exit 0. `A:t8:25bb:BTN:first-in` approximate, insufficiently-trained; ev-ci95 PASS
  through the second run (first run 2000 samples half width 0.912 bb vs threshold 0.046; second run 943,307 samples, 0.042353);
  continuation-fallback FAIL 0.327; policy average (5.36 does not list averageThenCurrent). `B:t8:25bb:flop:multiway:first` usable
  with the quality checks (second run 79,069 samples). `B:t8:25bb:river:single-raised:first` approximate-abstracted (heads-up
  exploitability 0.451; fallback by action not applicable to DCFR; 39 s). Rows carry `settings` and `bench`.
- 62-decision tool, `B:t8:25bb:flop:multiway:first` at 100,000: preflop-rooted NOT usable (the stored average is exactly uniform),
  postflop-rooted usable with the quality checks.
- Unseen set, B1 flags: `U66:t8:preflop:03` refused (no-strategy-row), `U66:t6:river:02` approximate, usable, insufficiently-trained,
  `U66:t8:river:03` NOT RUN (7 live postflop).
- Stability tool stopped after its first decision (review fix B-5; `smoke-536/stab-partial.*`): the output appeared after 42 s
  with `partial` true, `planned` [U66:t8:preflop:03, U66:t6:river:02] and the finished decision U66:t8:preflop:03 (NOT RUN: no result
  on any seed); the run was then stopped (exit 143).
- Value stability, unseen set, 3 seeds at 100,000: `U66:t6:river:02` node values 20.30 / 4.78 / 0.78 bb, value-stability FAIL
  (95 % prediction half width 52.2 bb, 148.7 % of the pot); `U66:t8:preflop:03` NOT RUN (no result on any seed). At 20,000 the same
  decision gave no result on any seed (insufficiently trained). Small budgets: these are smoke runs, not measurements.

Local end-to-end run of the CI glue (`evidence/0.37.0-m66/bench/e2e-ci-glue/`): a release-536 request with two sets, the plan, the
engine record (build `7f8469d8a33cab7f`, version 5.36, huSolver true), the three shard jobs replayed with the workflow's own commands
(`shards.sh.txt`, stored as text: prepare, `timeout ... node "$BENCH_TOOL" "${A[@]}"`, finish), and the merge with the report against the real B0 file.
The stability shard was given only 2 seeds by mistake and the tool refused it (exit 2): `SUMMARY.json` lists it under `shardsFailed`,
which is the intended behaviour (a failed shard is recorded, never hidden). In the fix pass the merge was re-run on the same shard
outputs (`out/`): `complete` false, the report is marked INCOMPLETE RUN (stab-unseen), the planned stability decision is counted as
NOT RUN (absent), the unseen set is counted against its 2 planned decisions (1 produced, 1 not run: 7 live players, outside every
route by design), and the B0 134-cell file against the 134 planned cells.

## 8. Tests

`tests/bench-0370m66.test.cjs` (18 tests; review fix pass: B-2 truncated inputs counted against the plan for cells, unseen set, 62
decisions and stability, and the merge's EXPECTED / INCOMPLETE; B-3 matrix section and the matrix sets; B-4 street of an id; B-5
per-decision report of the stability tool; B-6 branch name and the failing incomplete run; B-7 out-of-scope decisions per street): the unseen set (byte-for-byte rebuild, quotas, one decision per hand, replay, E2 / E3
against both matrices, tournament blinds and starting pot, a changed record refused, the draw on synthetic candidates, spot keys
without cards); the per-cell fields; solver-coverage `--set-file` / `--ev-time-budget-s` and B0 options unchanged (fake analyzer);
decisions62: the preflop-rooted study receives no EV options without the flags (fake analyzers); stability `--set-file` /
`--subset` / `--shard`; report classes, targets never a verdict, missing own-route entries, last line wins; the CI glue (drafts
valid, bad requests refused, shard split equal to the tools, merge, estimate, TAP judgement, engine record through the bridge with
the fake 5.37 engine, prepare / finish / merge); the workflow drafts (job limits, results branches, write only in merge, no secrets,
no eval); and that the glue starts no process.

## 9. Open items (for the main thread)

1. Fill in the request placeholders (`_fillIn`): the tree archive and its SHA-256, the 5.37 commit of `eightmax-5.37` (and
   `expectBuild` when known), and copy the two B0 files to `m66-bench/b0/`.
2. Install `ci-drafts/m66-bench.yml` and `ci-drafts/m66-q537.yml` as workflows and push the requests. The CI runs have NOT been run.
3. Optional: B0 on the unseen set (`ci-drafts/m66-bench-request-b0-unseen.json`), for a B0 vs B1 comparison on unseen decisions.
4. The unseen set's source bias (section 3.4): no heads-up postflop decision, 13 postflop decisions with more than 6 live players at
   the street root.
5. Results branch: the drafts use the design's `m66-0370-results/<run id>-<round>` (section 5.1); the main thread decides if the task
   name is wanted instead.
6. The 2,776-situation matrix is run STATIC only (support classes with the B0 and the B1 engine capabilities). A TRAINED run of the
   2,776 situations with the B1 settings (produced / quality-approved per situation) is NOT part of the request: at the B0 cost of the
   134 cells (32128 analysis seconds, about 240 s per cell) it would be about 185 machine hours; it needs a decision by the design owner
   (a sample, or a dedicated machine).
7. Value stability of a shard can still exceed its limit (3 seeds x up to 3600 s per decision); what it finished is kept and the rest
   is counted as absent.

## 10. Review fix pass (adversarial review of commit d61bdd1)

| finding | outcome |
|---|---|
| 1 MAJOR: d62 B0 from the incomplete attempt-1 file | fixed: the request's `_fillIn`, section 2 and the B0 evidence use `m65-study-results/49688348770-attempt-2` (978 lines); the B0 report was rebuilt and the d62 B0 figures re-quoted (section 4); the cov134 file is byte-identical in both attempts (SHA-256 `011b169a...`) |
| 2 MAJOR: missing cells left the denominator | fixed: planned decisions as denominators (`--expected`, `bench-ci expected`), absent = not run, shard status and INCOMPLETE marking, failing merge job when incomplete; cov134-b1 40 shards, unseen-b1 16 shards; tests with truncated inputs |
| 3 MAJOR: 2,776-situation matrix not run | fixed for the STATIC run (sets matrix-b0 / matrix-b1, report section, B0 in the evidence); the TRAINED matrix run is an open item (9.6) |
| 4 MINOR: preflop under flop in stability | fixed (id street between colons, street from the plan first) |
| 5 MINOR: stability output only at the end | fixed (rewritten after every decision, atomically; partial / planned recorded) |
| 6 MINOR: results branch name | fixed: the design's name; recorded in section 5.1 |
| 7 MINOR: unseen set skew not visible in the report | fixed: out-of-scope decisions per street and not-run reasons per street in every set table; the count is 13 at the street root (11 at the decision), corrected in section 3.4 |
| 8 MINOR: engine-manifest test could fail the q537 job | rejected as stated: the test SKIPS on another binary (`tests/engine-manifest-537-0370m66.test.cjs` line 43) and is not required; a note is in the request |

