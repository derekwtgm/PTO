# EightMax native multiway protocol, version 1

The desktop host (`EightMax.exe`) trains sampled multiway studies in native C++
(`mw.cpp`). The JavaScript game in the browser worker stays the reference
implementation, the evaluator and the user interface. It builds the betting
tree and sends it to the host. After each training chunk it copies the
host's state back into its own profile, so the explorer, accuracy checks,
exact cross-checks and `.emstudy` checkpoints use unchanged JavaScript code.

`GET /api/info` reports `"multiwayProtocol": 1` when the host supports this protocol.
POST requests need the `X-EightMax: 1` header and a `Host` of `127.0.0.1:<port>`
or `localhost:<port>` (same rules as every other host route).

## Eligibility (3.1)

Native training is used when `wideGame.nativeSupport()` returns `null`: sampled
private ranges and Exact cards grouping, with chip EV or ICM, from any street
(preflop linked or shove/call, flop, turn, river), two to eight live seats.

- Full betting traversal (spec protocols 1 and 3): the JavaScript tree is sent as
  `nodes`. Automatic native traversal first COUNTS the tree without keeping it
  and uses full traversal up to 20,000 states. An explicit full traversal still
  accepts up to 250,000.
- Sampled betting traversal (external-sampling MCCFR, spec protocol 4): the
  betting RULES are sent and the engine generates states on demand. There is no
  tree-size limit other than the memory budget.

Compact and Detailed hand groups train in JavaScript and the result records
why (`metrics.trainingEngine.fallbackReason`).

## Routes

| Route | Method | Body | Result |
|---|---|---|---|
| `/api/mw/init` | POST | spec JSON (below) | `{ok, budgetMiB, engine: info}`; 400 with a message if invalid or over the memory budget |
| `/api/mw/import` | POST | EMMW1 bytes | `{ok:true}`; replaces the training state (resume) |
| `/api/mw/train` | POST | `{iterations: 1..10,000,000, threads: 1..256}` | starts training in the background; 409 while a job runs |
| `/api/mw/status` | GET | — | `{protocol, loaded, running, iterations, trainingDeals, target, elapsed, threads, error, engine}` (`engine` = info when idle) |
| `/api/mw/stop` | POST | `{}` | asks the job to stop after the current update |
| `/api/mw/state` | GET | — | EMMW1 bytes (409 while training) |
| `/api/mw/free` | POST | `{}` | releases the native tables |
| `/api/memory` | GET/POST | POST `{browserMiB}` | `{appLimitMiB, processLimitMiB, residentMiB, multiwayTablesMiB, browserReportedMiB, availableForTablesMiB, systemRamMiB}` |

`info` = `{protocol, iterations, trainingDeals, stateVisits, rng, rows, tableMiB, limitReached, threads, batchDeals, seconds:{deal, traverse, merge}}`.

## Spec (JSON, protocol 1)

```
{ "protocol": 1, "n": 2..8, "board": [3-5 cards 0..51],
  "hands": [ [[comboId, cardA, cardB, weight], ...] per seat ],     // the seat's sampled range, in JavaScript order
  "anteOf": [per-seat chips subtracted at terminals],
  "nodes": [ [0, actor, streetLength, [child ids]]                   // decision
           | [1, streetLength, child id]                             // next street (cards come from the sampled deal)
           | [2, [total committed per seat], [[amount, [eligible seats]], ...]] ],   // terminal pots
  "batchDeals": 1..64, "weighting": "linear"|"uniform", "regretMatching": "standard"|"plus",
  "updates": "simultaneous"|"alternating"|"enumerate",
  "state": { "rng": uint32, "iterations": n, "trainingDeals": n, "stateVisits": n } }
```

Node 0 is the root, and children always have larger ids than their parents.
The engine checks every field. Seats, cards, weights, tree shape, pot
eligibility, batch sizes and option names out of range are refused.

## State (EMMW1, little-endian)

```
"EMMW1\0\0\0" | u32 headerLength | header JSON (info above) | u32 rowCount |
rowCount x ( u32 node | u16 hand index in the seat's range | u8 extra public card 1 (+1, 0 none) |
             u8 extra public card 2 | u8 k | k x f64 cumulative regret | k x f64 cumulative average weight )
```

The extra cards are the turn/river cards dealt after the starting board, for
information sets on later streets. Imports are fully validated before any
value changes. Rejected: wrong magic, truncation, trailing bytes, rows that
don't match the tree, non-finite values, negative averages, rows over the
memory budget.

## Compatibility guarantees

- **Same results.** With equal settings, native training gives bit-identical
  regrets and averages to `lib_wide.js` at any thread count. It uses the same
  random stream, deal sampler, operation order and frozen-batch rules, built
  with `-ffp-contract=off` and no fast-math. This is checked by
  `tests/v29.test.js` across river, turn and flop starts, all update schemes,
  CFR+ clipping and uniform weighting. JavaScript also stores empty rows for
  information sets it only reads; empty and missing rows both mean uniform play.
- **Checkpoints.** `.emstudy` files are written by JavaScript from its own
  profile, so the native engine adds no new checkpoint format. A study can
  move JavaScript → native → JavaScript and continue identically (tested).
  2.8 and earlier checkpoints load unchanged. A file from an unknown engine is
  refused and the message names its engine and writer.
- **Versioning.** A different `protocol` number is refused by both sides. A
  future incompatible change will bump it.

## Version 3.0 extensions

The service continues to advertise transport protocol 1. A spec using native ICM,
a preflop root, or stratified sampling declares spec protocol 3. A 2.9 host
rejects that spec. The UI can train the selected utility in JavaScript.
For ICM the spec includes start stacks for every remaining player, off-table
stacks, and descending payouts. Each terminal also supplies chips behind before
pot awards. The engine awards every layer before calculating tournament prizes.

Linked roots use EMMW3 row records with three additional bytes immediately after
the action count. Five card slots retain the sorted flop, then turn and river.
Zero represents an unrevealed card; a revealed card uses card ID plus one.
Postflop EMMW1 records retain the two-card extension. New headers include a
study tag and CRC32 over the count and row payload. The portable .emstudy
envelope continues to use SHA-256. Legacy chip-EV rows have no study identity
or row checksum.

Execution fields are device (cpu, auto, gpu, hybrid) and gpuMiB (1–8192).
Training counters, RNG draws and regret reduction order are independent of the
scoring device. GPU batches finish before traversal, checkpoint export or cancellation.

## Version 3.1: spec protocol 4 (native betting rules + external sampling)

```
{ "protocol": 4, "algorithm": "external", "n", "board", "hands", "anteOf", "icm"?,
  "rules": { "stacks":[n], "prior":[n], "folded":[...], "common", "pot0", "ownAnte":[n],
             "posted":[n], "open":[bool n], "pre", "shove", "noLimp",
             "sizes": { "0"|"3"|"4"|"5": { "cap", "bets":[[kind,value]], "raises":[[kind,value]] } } },
  "batchDeals", "weighting": "linear"|"uniform", "regretMatching", "actionStreams": "shared"|"deal",
  "actionSeed": uint32, "device", "gpuMiB",
  "state": { "rng", "actionRng", "iterations", "trainingDeals", "stateVisits" } }
```

Size kinds: 0 all-in, 1 geometric, 2 pot fraction, 3 raise multiple, 4 absolute
(preflop opens). `mw_es.hpp` regenerates every state with the operations of
`lib_river.js` `build()`, `advance()`, `nextStreet()` and `EM.potLayers()`, and
trains with the update of `lib_wide.js` `learn()`. Results are bit-identical to
JavaScript (tests/v31.test.js covers 12 configurations, including 8-seat linked
preflop to river, ICM, shove/call, all-ins, CFR+ and uniform weighting).

`actionStreams: "shared"` reproduces JavaScript's single opponent-action stream
and traverses one deal at a time. `"deal"` gives each (iteration, deal) its own
stream seeded with `actionSeed ^ (it+1)*0x9e3779b1 ^ (deal+1)*0x85ebca6b`
(also implemented in JavaScript), so the deals of a frozen batch are traversed
in parallel. Results never depend on the thread count. DCFR and stratified
sampling are refused in protocol 4.

### EMMW4 state

```
"EMMW4\0\0\0" | u32 header length | header JSON (info + rowCrc32) | u32 state count |
states x (u32 parent, 0xffffffff for the root | u8 action slot, 7 = next street |
          u8 kind 0 decision / 1 chance | u8 actor | u8 street length | u8 actions) |
u32 row count | rows x (u32 state | u16 hand index | u8 x5 public cards +1, 0 unrevealed,
                        flop sorted | u8 k | k f64 regrets | k f64 average weights)
```

States are listed parent-first and reproduce the JavaScript action paths
(`'r' + slots`, `'c'` for a street change). `rowCrc32` covers everything after
the header. The engine rejects an import unless every state replays from the
rules with the stored description, every row's cards match the board and street,
and the estimated tables fit the budget; nothing changes before validation
completes. JavaScript checks every state (up to 20,000, otherwise an evenly
spaced sample) against its own tree.

### Other 3.1 routes

| Route | Method | Result |
|---|---|---|
| `/api/info` | GET | adds `multiwaySpecProtocols: [1,3,4]` and `cuda` (probe, cached) |
| `/api/equity` | POST `{hands:[[a,b],...], board?, device: cpu/gpu/both, threads?, gpuMiB?}` | exact all-in equity by complete board enumeration |
| `/api/mw/import` | POST | body limit raised to half the application budget (at most 2 GiB) |

`cuda` = `{available, reason, name, computeCapability, driverVersion, image,
totalMiB, freeMiB, reserveMiB, defaultBufferCapMiB}`. Devices below compute
capability 7.5 are refused. The module loads the embedded SASS for the device's
architecture family (sm_75, sm_80, sm_86, sm_89) when available, otherwise JIT
compiles the compute_75 PTX. Every GPU allocation leaves max(1 GiB, 25% of the
device) free and stays under `gpuMiB`.

Equity accumulates 840 share units per board (divisible by 1..8 winners), so CPU
and GPU totals are exact integers and must be equal. A GPU failure returns the
CPU answer with `gpuFallbackReason`.

## Version 3.3 extensions

The transport protocol stays 1 and spec protocol 4 is unchanged for existing
studies: 3.3 writes byte-identical EMMW4 files for every 3.2 configuration.

### Stricter validation

`mw_create` now refuses: an `anteOf` that is not an array of one finite number
from 0 to 10 BB per seat (3.2 ignored malformed arrays and accepted negative
entries); for protocol 4, an `anteOf` that differs from `rules.ownAnte` preflop
or from zero postflop; a `rules.pot0` that differs from `common + sum(prior) +
sum(folded) (+ sum(ownAnte) preflop)` (chips not conserved); a `posted` blind
larger than the seat's stack, or any blind postflop; non-boolean `open` entries;
folded wagers larger than the largest live contribution; non-integer
`protocol`, `n`, `batchDeals`, state counters, pot seats or chance lengths;
negative or non-finite terminal contributions and pots; duplicate pot seats,
duplicate hands, hand identifiers that do not match their cards, and range
weights whose sum overflows. EMMW1 imports refuse fractional counters. `mwcli`
refuses non-numeric, fractional or out-of-range iterations, threads and memory.

### External-sampling DCFR (`"weighting": "dcfr"`)

Optional `dcfrAlpha` (default 1.5, >= 0), `dcfrBeta` (default 0) and `dcfrGamma`
(default 2, >= 0), finite and within ±16. After iteration u, positive cumulative
regrets are multiplied by u^a/(u^a+1) and negative ones by u^b/(u^b+1). Each row
stores the iteration through which its regrets are discounted and catches up
when it is next updated (identical to eager discounting in exact arithmetic;
regret matching is unaffected by the common factor on positive regrets).
Average-strategy contributions of iteration t are weighted by t^g, which equals
the (t/(t+1))^g discount after normalization. `dcfrEager: true` selects the
textbook eager schedule for validation only (O(rows) per update).

EMMW4 headers of DCFR states contain `"rowSync": 1` and every row record ends
with `u32` discount iteration (at most the header's iteration count). States
with and without `rowSync` are not interchangeable.

### Native Compact and Detailed hand groups (`"groupKeys"`)

```
"abstraction": "compact"|"detailed",
"groupKeys": { "abstraction": "compact"|"detailed", "small": [bool per seat] }
```

`small[p]` is true when the seat's JavaScript range has at most 12 hands (those
keep a hand-specific key on the starting street). The engine computes the keys
of lib_wide.js `seatKey()` itself (`es_groups.hpp`): `256 + combo id`, the
169-class index preflop, `strengthGroup()` (Compact) or `handFeatures().key`
(Detailed), chained as `previous * 2048 + signal` or `previous + '/' + signal`.
Deals, blockers, showdowns, side pots, chip EV and ICM use the physical cards.
Used for external-sampling studies that 3.2 trained in JavaScript: flop and
preflop starts and turn starts above the 32,768-entry representative table.
`turnGroups`/`riverGroups` studies keep their 3.2 representation.

EMMW4 headers of grouped-key states contain `"rowKeys": 1`; each row record is
`u32 state | u16 key length | key bytes | u8 k | k f64 regrets | k f64 averages
(| u32 discount iteration)`. Compact keys are canonical decimal integers below
2^53; Detailed keys start with `0/` and carry one `/` per street so far.

### Diagnostics added to `info`

`weighting`, `dcfr {alpha, beta, gamma, scheduleBytes, lazyRowDiscount}`,
`handGroups {abstraction, keys, dictionaryBytes, native}`, `requestedDevice`,
`gpuStageBound {scoringShare, maxSavingFraction}` (the measured share of training
time spent scoring hands, which bounds any GPU offload of that stage),
`seconds.profiledUpdates` and `seconds.scoreInProfiledUpdates` (one update in 16 is timed, to keep clock reads off the hot path); `mwcli` adds `processPeakRssMiB`.

## 3.9: explorer, action-EV and response-gain requests

All three requests are JSON objects, at most 64 KiB, validated against a fixed
schema (`explorer.hpp` `Fields`). Unknown or duplicate fields, a non-object
body, `null`, a string/boolean/array/object where an integer is expected,
fractional or out-of-range integers, oversized arrays and duplicate or
board-blocked cards return HTTP 400 (413 when too large) with a message naming
the field. Omitted optional fields take the defaults listed below; nothing is
coerced. Optional `studyId` (string) and `stateId` (integer) must match the
open study and the resolved decision, otherwise 409.

POST /api/mw/node (mwcli --node): `path` int[0..7] (<= 480), `board` int[0..51]
(<= 5, distinct, not on the study board), `rangeSeat` 0..n-1 (default: actor),
`offset` 0..range size (default 0), `limit` 1..1326 (default 1326).

POST /api/mw/ev (mwcli --ev): `path`, `board` as above, ending at a decision;
`hands` (<= 64 distinct indices of the acting seat's range, not board-blocked)
and/or `range: true`; `policy` "average" (default) | "current" |
"averageThenCurrent" (5.37, section "5.37" below); `missing`
"uniform" (default; substitution reported as fallbackShare) | "refuse" (422);
`method` "auto" (default) | "exact" | "sampled"; `futureActions` "auto" |
"enumerate" | "sample"; `samples` 16..64,000,000 (default 20,000; 5.36 and
earlier: 16..2,000,000); `seed`
0..2^32-1 (default 1); `maxVisits` 1,000..2e9 (default 2e7, exact budget);
`timeLimitMs` 100..3,600,000 (default 60,000). Response: node, policy,
utility {model chip|icm, unit, convention}, actions, method, per hand: ev[],
stdErr[]/ci95[] (sampled) or null (exact), mixed, diff[], best,
equivalentToBest[], fallbackShare[], strategy[], reach, samples; optional range
aggregate; cache {hit}. The cache holds at most 32 results per engine and is
cleared by training and imports.

POST /api/mw/response-gain (mwcli --gain): `method` "sampled" (default) |
"exact"; `seats` (distinct, default all); `path`/`board` (sampled, one seat);
`policy`, `missing`, `samples` (64..2e6), `selectionSamples` (16..1e5),
`reachSamples`, `seed`, `maxVisits` (default 2e8), `timeLimitMs` (default
120,000), `futureActions`. Exact: per-seat best-response value, policy value
and gain; nashConv for all seats; exploitability only for two seats with chip
EV. Sampled: per seat the node, conditional gain, reach probability and gain
with standard errors (one-shot deviation class; a lower bound).

The node-cancel endpoint also cancels EV and response-gain calculations.

## 4.0: deadlines, cancellation, background evaluation jobs

### Deadline and cancellation semantics (action EV and response gain)

* `timeLimitMs` (100 .. 3,600,000) is measured on the monotonic clock
  (`std::chrono::steady_clock`), from the moment the request is parsed. Wall
  clock changes cannot move it.
* Every expensive loop polls a shared control (ev_control.hpp): game-tree
  traversal, board runouts, showdown-table construction, rank-pattern counting,
  chance-card enumeration, opponent-hand enumeration, reach weights, rejection
  retries, ICM terminals, best-response traversal and tuple enumeration,
  deviation selection, subtree sizing, CUDA batches. The poll interval adapts to
  the measured cost of the loop (target: one clock check per 0.125-1 ms).
* **Tolerance:** the evaluation returns within `timeLimitMs + 50 ms` on an idle
  machine; measured on the reproduced eight-player case: +1.4 to +2.0 ms (Linux)
  and +1.4 to +1.8 ms (Windows build under Wine). The response reports
  `deadline.maxCheckGapMs`, the longest measured interval between two checks.
  A deadline is resource control, not a promise that an exact result completes.
* Exact evaluations that time out return **HTTP 408** and no numbers ("an
  incomplete exact result is never reported"). Cancelled evaluations return
  **HTTP 409** naming the phase in which the cancellation was observed.
* Sampled evaluations stopped by the time limit return their completed samples
  with `"status":"partial"` / `stoppedEarly:true`, but only when at least
  `minSamples` (default 100) samples were completed; otherwise the hand is
  reported unavailable.
* `maxVisits` remains an independent work budget for exact evaluations: it
  counts game-tree nodes and terminal evaluations (not showdown-table boards,
  which every worker may build for itself and which are reported as
  `execution.boardsScored`), so `visits` and the budget decision are identical
  for every thread count (checked against the exact total after the workers join).
* All worker threads are joined before the request returns; temporary showdown
  tables and caches are released; the engine state is never modified.

### New action-EV request fields (all optional)

| Field | Values | Default | Meaning |
|---|---|---|---|
| `threads` | 1..64 | min(8, host cap) | evaluation threads; results do not depend on it |
| `memoryMiB` | 16..4096 | 512 | budget for showdown tables and caches (over budget: per-board enumeration) |
| `device` | `auto`, `cpu`, `gpu`, `hybrid` | `auto` | processing of showdown tables (see below) |
| `gpuMiB` | 16..6144 | 512 | VRAM budget for showdown tables |
| `utility` | `study`, `chip`, `icm` | `study` | `chip` evaluates net chips in an ICM study; `icm` requires a payout table |
| `minSamples` | 16..64,000,000 (5.36: 16..2,000,000) | 100 | samples needed for a partial estimate and for statistical classification |
| `equivalenceMargin` | > 0 | none | enables the TOST equivalence test, in utility units |
| `fallback` | `uniform`, `foldCheck`, `callCheck` | `uniform` | policy substituted where no strategy is stored |
| `fallbackWarnShare`, `fallbackSevereShare` | 0..1 | 0.05, 0.25 | coverage warning thresholds |
| `fallbackSensitivity` | boolean | false | recompute exact EVs under all three fallback policies |

### New action-EV response fields

`status` (`completed`/`partial`), `threads`, `minSamples`, `statistics`,
`coverage` (`policyLookups`, `storedLookups`, `fallbackLookups`,
`distinctInformationSets`, `distinctFallbackInformationSets`, `rowCoverage`,
`maxActionFallbackShare`, `opponentReachFallbackShare[]`,
`maxOpponentReachFallbackShare`, `samplesEvaluated`, `samplesWithFallback`,
`sampleFallbackShare`, `influence` = none/minor/notable/substantial,
`warning`), optional `fallbackSensitivity`, `execution` (device, showdown
tables, boards scored on CPU/GPU, hybrid tables, peak evaluation memory,
`gpuNote`), `deadline`, `subtreeNodesIsLowerBound`. Per hand: `status`,
`vsBest`, `vsBestCi95`, `classification[]`, `interpretation[]`,
`differenceSupported[]`, `practicallyEquivalent[]` (null without a margin),
`samplesWithFallback`. `equivalentToBest` is kept for compatibility with the
narrower 4.0 meaning (best action, exact tie, exact difference within the
margin, or a passed equivalence test).

Classifications: exact `highest | exactTie | withinMargin | lower`; sampled
`highestEstimate | differenceSupported | differenceUncertain |
practicallyEquivalent | insufficientSamples`. "differenceUncertain" means the
95% interval of the paired difference contains zero and is never presented as
equivalence.

### Showdown tables and CUDA scheduling

Exact runouts score each deal's board completions once (all seats) and reduce
them to integer histograms of rank patterns per set of contesting seats.
`auto` uses CUDA only for tables of at least 262,144 seven-card evaluations,
after verifying the device against the CPU on the first 65,536 boards
(integer-exact) and measuring it at least 10% faster; `gpu` uses it whenever
it works; `hybrid` splits a table between the GPU and the CPU in proportion
to measured speed; a busy device leaves a table to the CPU. Any failure
(missing driver, compute capability below 7.5, VRAM reserve, allocation,
launch, download, mismatch) falls back to the CPU for the remaining boards and
is reported in `execution.gpuNote`. EVs are bit-identical for every device.

### Response gains

`method`: `exact` (`mode` `exactBestResponse`), `restricted`
(`restrictedBestResponse`; fields `selection` = auto/exact/sampled, `maxNodes`
1..4096), `sampled` (`sampledOneDecisionDeviation`). Per seat: `elapsedMs`,
`policyLookups`, `fallbackLookups`; restricted seats also `decisionNodes`,
`nodesTruncated`, `handDecisions`, `handDecisionsChanged`, `gain{mean,
stdErr, ci95, samples}`.

### Evaluation jobs (desktop host)

| Route | Method | Result |
|---|---|---|
| `/api/mw/jobs/ev` | POST, body = action-EV request | 202 job summary; 400/409/413/422 for invalid requests (validated before a job exists); 503 queue full or worker start failure |
| `/api/mw/jobs/response-gain` | POST, body = response-gain request | as above |
| `/api/mw/jobs` | GET | `{config, jobs[]}` in submission order |
| `/api/mw/jobs/<id>` | GET | job summary + `progress` + `request` |
| `/api/mw/jobs/<id>/result` | GET | the stored result (200) or 409 if the job is not completed |
| `/api/mw/jobs/<id>/cancel` | POST | pending: cancelled at once; running: cancellation requested |
| `/api/mw/jobs/<id>/release` | POST | frees a finished job (409 for pending/running jobs) |
| `/api/mw/jobs/config` | GET/POST `{workers 1..8, threadsPerJob 1..64, memoryPoolMiB 64..16384}` | current configuration |

Job summary: `jobId`, `kind`, `status` (pending, running, completed,
cancelled, timedOut, failed), `studyId`, `createdUnix`, `queuedMs`,
`runningMs`, `memoryMiB`, `timeLimitMs`, `cancelRequested`, `overdue`, and for
finished jobs `httpStatus`, `partial`, `resultBytes`, `error`. Progress:
`stage`, `elapsedMs`, `visits`, `samples`, `unitsDone`, `unitsTotal` (work
items scheduled so far; not a completion percentage), `showdownTables`,
`boardsScored`, `gpuBoards`, `evaluationMiB`, `peakEvaluationMiB`.

Defaults: 2 workers, threads per job = logical CPUs / 2 (at most 8), memory
pool = a quarter of available RAM (256..2,048 MiB), 16 pending jobs, 32
retained jobs (the oldest finished job is evicted first). Running jobs and the
explorer read the study concurrently; training, imports, restores, `free` and
`init` are refused (409) while any evaluation reads it, and a queued job whose
study changed fails with an explanation instead of evaluating another study.

## 4.1: input safety, statistics, work budgets, parallel response gains

### Numeric input validation (all routes)

Every numeric field is checked **before** it is converted to an integer or a
float (`native/num_safe.h`): JSON type (numbers only; `null`, numeric strings,
booleans, arrays and objects are refused, except where a route documents
booleans), finiteness (the JSON parser already refuses literals such as `1e999`),
the integer requirement, representability in the destination type (compared
with exact powers of two), and the documented minimum and maximum. Invalid
values are answered with HTTP 400 (413 when a valid memory request exceeds the
evaluation pool) and a message naming the field; nothing is clamped and no
default replaces a present-but-invalid value. Omitted fields take the
documented defaults. In 4.0, 10 of 16 probed input paths performed an
out-of-range conversion before validation (`validation/4.1/numeric-ub-probe-4.0.json`).

Ranges that were previously implicit are now explicit:

| Route | Field | Accepted |
|---|---|---|
| `jobs/ev`, `jobs/response-gain` | `memoryMiB` | integer 16-4096 (default 512); above the pool: 413 |
| | `timeLimitMs` | integer 100-3,600,000 (defaults 60,000 / 120,000) |
| `jobs/config` | `workers`, `threadsPerJob`, `memoryPoolMiB` | integers 1-8, 1-64, 64-16,384 (the pool is capped at half the available RAM and the response reports the value in force) |
| `mw/init` | `tableLimitMiB` | number > 0 and <= 1,048,576 (4.0 ignored invalid values) |
| `mw/train` | `iterations`, `threads` | integers 1-10,000,000 and 1-256 (booleans are no longer accepted) |
| `/api/node`, `/api/lock` | `path` entries | integers 0-255, at most 64 |
| `/api/lock` | `strategy` entries | numbers 0-1 |
| `/api/solve`, `/api/report` | `maxIter` | integer 1-1e9; values above 49,000 are capped at 49,000 (documented legacy behaviour, unchanged) |
| | `target` | number 0-1e6; `power` integer 0-2; `reset` 0/1 or boolean |
| `/api/report` | `flops[i]` | `[card, card, card, weight?]`, cards 0-51, weight integer 0-1e9 (default 1) |
| `/api/build` | `compress`, `iso`, `gpu` | integers -1..1, 0..1, 0..1 or booleans; ICM utilities must fit in a float |
| `/api/equity` | cards, `threads`, `gpuMiB` | integers 0-51, 1-256, number 1-8192 |
| command line | `--port=` | integer 1-65535 |

### Background jobs

* A job's `timeLimitMs` counts from when the job **starts**, not from its
  submission (4.0 counted queue time, so a queued job could time out at once);
  `progress.elapsedMs` likewise excludes queue time (`queuedMs` reports it).
* A cancel that arrives while a job is being returned to the queue finishes it
  as `cancelled` immediately.
* `progress.boardEvaluations` is reported while a job runs.

### Action-EV statistics (sampled results)

Classes now come from simultaneous, family-wise 95% comparisons
(`native/action_stats.hpp`): `supportedBest`, `highestEstimate` (advantage
not established), `practicallyEquivalent` (only with `equivalenceMargin`),
`differenceSupported`, `differenceUncertain`, `insufficientSamples`. Exact
results are unchanged (`highest`, `exactTie`, `withinMargin`, `lower`). New
per-hand field for sampled results:

```
"multipleComparisons": {
  "familyConfidence": 0.95, "criticalValue": c, "unadjustedCriticalValue": 1.96,
  "pairs": k(k-1)/2, "simulationDraws": 20000,
  "supportedBest": a | null,
  "vsBestOfOthers": [mu_a - max_{b!=a} mu_b estimates],
  "vsBestOfOthersCi": [[lo, hi], ...],          // simultaneous
  "holmAdjustedPvsHighest": [...],
  "pairwiseCi": [[null, [lo, hi], ...], ...]   // simultaneous, row a column b: mu_a - mu_b
}
```

`stdErr`, `ci95`, `vsBestStdErr` and `vsBestCi95` keep their 4.0 meaning and
are labelled unadjusted. `statistics` describes the design, the method, the
stopping rule and the limitations.

### Work accounting and budgets (action EV and response gain)

New optional request field `maxBoardEvaluations` (integer 1,000-1e15; absent:
unlimited). One board evaluation = one board scored for every seat of the hand
(a showdown-table row, a GPU-scored board or a single scored runout). Tables
are charged in full before they are built; single boards every 256. When the
budget is exhausted an exact evaluation returns **422** with no numbers; a
sampled evaluation publishes a `partial` estimate only with at least
`minSamples` samples and reports `"stoppedBy": "maxBoardEvaluations"`
(`"timeLimit"` for the deadline).

Every response carries:

```
"work": { "units": "...", "treeVisits", "treeNodePolls", "chanceCards", "opponentTuples",
          "reachWeights", "boardRunouts", "boardEvaluations", "showdownTables", "tableCacheHits",
          "tableBoardsCpu", "patternCounts", "terminalUtilities", "icmEvaluations", "samples",
          "rejectedSamplingAttempts", "bestResponseNodes", "responseTuples", "selectionSteps",
          "subtreeSizingNodes", "gpuBatches", "gpuBoards", "workerTasks" },
"budgets": { "maxVisits", "maxBoardEvaluations", "samples", "timeLimitMs", "memoryMiB", "boardBudgetExhausted" }
```

Counts of different kinds are never added together. `maxVisits` is unchanged
(tree visits of exact evaluations).

### CPU/GPU scheduling report

`execution.gpuPeakMiB` (largest device allocation during the request) and
`execution.scheduling` with per-table decisions: `cpuForced`, `cpuSmallTable`,
`cpuGpuSlower`, `cpuGpuUnavailable`, `cpuGpuBusy`, `cpuAfterGpuFailure`, and
`gpuVerificationBoards` (the one-time bit-exact CPU/GPU check; not counted as a
GPU table).

### Response gains

Optional `threads` (1-64; default as for action EVs) and
`maxBoardEvaluations`. Seats are evaluated concurrently, each with its own
random streams (derived from seed and seat) and control block; results are
bit-identical for every thread count. The response reports `"version": "4.1"`
and `"threads"`.

## 4.4: IEEE 754 bit patterns, deadline phases, partial results, concurrent coverage, Automatic arms

Nothing was removed; every field below is an addition. Training, the state
formats (EMMW4 and earlier), betting rules and the default algorithm are
unchanged from 4.3: a 4.3 state continues in 4.4 with identical bytes.

### Bit patterns (exact comparisons)

| Field | Where | Meaning |
|---|---|---|
| `evBits` | every `hands[i]` and `range` object of an action-EV response, next to `ev` | array of strings, one per action: the IEEE 754 binary64 pattern of the corresponding `ev` entry as 16 lowercase hex digits; `null` where `ev` is `null` |
| `gainBits` | every seat of an exact response-gain response, next to `gain` | the pattern of `gain` |
| `valueBits` | every result of `mwcli --session`, next to `values` | the patterns of the compared values |

Compare these strings when results must be identical bit for bit. Decimal
`ev`/`gain` values are printed with `%.17g` and round-trip through any
correctly rounding reader; some readers are not (Windows PowerShell 5.1 reads
JSON fractions as System.Decimal, and Decimal to Double rounds twice). See
`validation/4.4/NUMERIC-POLICY.md`.

`mwcli --ieee` prints a probe table `{probes:[{name,bits,value,text}]}`;
`mwcli --ieee-verify <file>` parses such a document with the engine's JSON
reader and prints `{entries:[{bits,parsedBits,ulpDistance,textUlpDistance,identical}],probeCount,mismatches,textMismatches,worstUlpDistance}`
(exit 0 when every entry is identical, 1 otherwise, 2 for a malformed
document; a UTF-8 byte-order mark is accepted). `GET /api/mw/ieee-probe`
returns the same probe document from the desktop host (no engine lock).

### Deadline report

`deadline.phasesMs` (action EV and response gain): milliseconds after the start
of the request at which each phase ended; `null` when a phase was not reached.

| Key | Meaning |
|---|---|
| `workBegin` | validation, reach weights and cost estimate done; evaluation starts |
| `stopRaised` | a worker first published a stop condition (time limit, cancellation, budget) |
| `workEnd` | every worker has returned and per-hand statistics are computed |
| `statistics` | fallback-influence summary done |
| `coverageMerged` | coverage totals available (4.4: no merge; this follows `statistics` within microseconds) |
| `responseBuilt` | response body written |

Deadline tolerance (unchanged since 4.0): a request returns within
`timeLimitMs + 50 ms` on an idle machine and `+ 150 ms` under load. What remains
after the stop is a fixed amount of work (joining workers, the simulated
critical value of the simultaneous comparison, building the response,
releasing memory); it no longer grows with the limit or the thread count.

### Partial sampled results

A sampled action-EV response stopped by the time limit or the board budget
(`status: "partial"`) adds

    "partialResult": { "samplesCompleted": n, "samplesDiscardedInProgress": d,
                       "weights": "...", "uncertainty": "...", "limitation": "..." }

Only completed samples are counted, each with weight 1. Samples that were
being evaluated when the stop arrived are discarded whole (`d`, at most one per
worker per evaluated hand). Standard errors and simultaneous intervals use the
completed count. `limitation` states the residual length bias and its bound. A
partial result is never cached and an exact evaluation never returns one.

### Coverage

`coverage.structure` names how distinct information sets were counted:
`request-wide concurrent set (4.4)` (default) or `per-worker tables merged
after the workers stop` (`EM_EV_MERGED_COVERAGE=1`, the 4.3 path, kept for A/B
tests). Counts, `distinctCountKind` (`exact` / `lowerBound`), `capacity` and
`distinctEstimates` have their 4.3 meaning. With the concurrent set the exact
key limit applies to the union of all workers (in 4.3 the workers' tables
shared one byte pool, so several workers observing the same keys could exhaust
it and report `lowerBound` although the union was below the limit).
`capacity.tableBytes` is the slot memory the growth rule needs for the reported
number of keys (a function of that number only, so it does not depend on the
thread count); `execution.coverageSetBytes` is what was actually allocated and
can be one tier larger. The set starts
with 64 KiB and is promoted to a table four times larger whenever it is half
full (at most 8 slots of 16 bytes a key while growing, 2 slots a key at the
limit; earlier tiers are kept until the request ends, about one third more).
Allocated tiers are fully touched.

### Automatic device mode

`execution.auto44`: `rule`, `thisRequest` (how many tables of this request were
built by each arm: `cpu`, `gpuPull`, `gpuPreferred`, and `cpuMeasuredFaster`)
and `classes`, the process-wide statistics per (thread budget, log2 of
seat-board evaluations): decisions, the fastest arm and per arm the number of
measurements, times chosen and the mean nanoseconds per evaluation of whole
tables. `EM_GPU_AUTO_MODEL=4.3` selects the 4.3 rule. `EM_GPU_INIT_ESTIMATE_S`
now defaults to 0.1 (4.3: 0.3). `device: "cpu" | "gpu" | "hybrid"` behave as in
4.3.

## 4.5: coverage memory ledger, job-pool charge, number parsing, experimental trainer options

### `coverageMiB` is a hard ceiling on live bytes

`coverageMiB` (1..4096, default `clamp(memoryMiB / 4, 4, 64)`) bounds the **live
allocated bytes** of the request's strategy-coverage component. It is not a
reserved capacity and not a logical content size. Counted, while allocated:

* every table generation: the current one, the replacement being built during
  growth, and every retired generation (retired generations stay allocated until
  the request ends so that lock-free readers always read valid memory);
* table descriptors and the generation list;
* the three HyperLogLog sketches (49,152 bytes);
* the set object, which contains the synchronisation state (64 lock cells);
* every worker's observation filter (1/16 of the budget is set aside for them;
  their size follows from the worker count, at most 512 KiB a worker).

Every allocation is preceded by a reservation that is refused if
`live + bytes > budget` (checked without overflow); nothing is allocated first
and checked afterwards. The generation sizes are planned when the request starts
so that the whole sequence fits. The exact key capacity is unchanged:
`coverageMiB * 2^20 / 32` keys (4.4 documented the same capacity but allocated
up to 1.36x the budget: 1,425,408 bytes for 1 MiB).

Not covered by `coverageMiB`: showdown tables and memo (`memoryMiB`), GPU buffers
(`gpuMiB` / `gpuBudgetBytes`), three visit counters per worker.

Action-EV answers carry the budget outcome in `coverage` (values that do not
depend on the worker count) and the byte figures in `execution`:

```
"coverage":  { ..., "memory": { "semantics", "budgetBytes", "withinBudget",
               "status": "ok" | "keyLimitReached" | "budgetExhausted" | "allocationFailed",
               "countsExact": true|false } }
"execution": { ..., "coverageMemory": { "budgetBytes",
               "peakBytes",                       // set + parked replacement + all worker filters; <= budgetBytes always
               "tablePeakBytes", "tableBytes", "retiredGenerationBytes", "parkedReplacementBytes",
               "generations", "workerFilterEntries", "workerFilterBytesEach",
               "refusedReservations", "withinBudget" } }
```

`status` other than `ok` means exact counting stopped: `distinctCountKind` is
`lowerBound`, the `distinct*` fields are exact lower bounds and
`distinctEstimates` are labelled approximations, exactly as in 4.3/4.4. EVs,
gains, samples and statistics never depend on the coverage budget.

Response-gain seats keep one private table per seat; all seats of a request draw
slot **and sketch** bytes from one pool of `coverageMiB` (4.4: sketches outside
the pool). `EM_EV_MERGED_COVERAGE=1` (the 4.3 structure, for A/B runs): worker
tables, the merged table and sketches share the one pool (4.4: the merged table
had a second, unpooled allowance).

### Evaluation jobs: the pool is charged `memoryMiB + coverageMiB`

`POST /api/mw/jobs/ev` and `/jobs/response-gain` validate `coverageMiB`
(integer 1..4096; otherwise 400) and charge `memoryMiB + coverageMiB` to the
evaluation memory pool. A job above the pool is refused with 413; one that does
not fit next to the running jobs waits. Job status adds `coverageMiB` and
`chargedMiB`. (4.0-4.4 charged `memoryMiB` only.)

### Numbers

JSON numbers are parsed by a correctly rounded parser that does not depend on
the C runtime (`std::from_chars`); the MinGW-w64 runtime's `strtod` was measured
one ULP off for some values just below a power of two (|x| < 1e-150 or > 1e195).
`mwcli --ieee-sweep [count] [seed]` prints and re-parses `count` generated
doubles (default 200,000, seed 45) and reports `parserMismatches`,
`jsonReaderMismatches`, `neighbourTextCollisions`, `neighbourMismatches`
(all must be 0; exit status 1 otherwise), `crtStrtodMismatches` (informational)
and `digest`, a hash of every printed character: equal digests on two builds
mean identical decimal output. Reference for `200000 45`: `94fc3f6ed8426909`.

### Experimental trainer options (spec protocol 4, native engine only, opt-in)

| Field | Values | Default | Meaning |
|---|---|---|---|
| `chanceSampling` | `"independent"`, `"latin"` | `independent` | `latin`: Latin-hypercube private-hand sampling reshuffled every epoch; every deal keeps exactly the default marginal distribution (an incompatible candidate falls back to the independent sampler) |
| `opponentExploration` | 0..0.5 | 0.1 | opponents are sampled from `(1-e) * sigma + e / k` with importance weights |

Absent fields give the 4.4 trainer bit for bit. Neither option improved exact
NashConv in the ten-seed study (`validation/4.5/convergence/`); they are kept
for experiments only. The JavaScript trainer refuses a study that sets them.

## 4.7: own-hand enumeration (experimental), trainer metadata, analytics commands, EMZ1

### Experimental trainer option (spec protocol 4, native engine only, opt-in)

| Field | Values | Default | Meaning |
|---|---|---|---|
| `ownHandEnumeration` | boolean | false | the updating seat's private hand is enumerated over every compatible hand of its range (conditional weight w(h) / sum w given the sampled opponents' hands and board) instead of being sampled; opponent actions are sampled once per traversal and shared by every hand |

The expected regret and average-strategy increments are those of the default estimator (law
of total expectation over the updating seat's hand); only their variance and the cost per deal
change. Allowed with `terminalBaseline` (vector form of the same control variate); refused
(400) together with grouped keys, turn or river groups, stratified or Latin chance sampling and
`terminalExpectation`. Part of the spec, hence of `studyId`: checkpoints of the two trainers are
never mixed. Evidence: `tools/unbiased47.js`, `source/reference`, `validation/4.7`.

### `info.trainer`

`{estimator, regretMatching, weighting, opponentExploration, terminalBaseline,
terminalExpectation, chanceSampling, ownHandEnumeration, experimental, validatedDefault}`
in every protocol-4 `info` (and therefore in `mwcli` training output and `/api/mw/status`).

### mwcli analytics (see `native/mwcli_analytics.hpp`)

* `--verify spec state [method=auto|exact|restricted|sampled] [samples] [seed] [timeMs]
  [maxVisits] [threads] [memory] [node=s.s board=c,c]` - per seat: position (preflop roots),
  stack, policy value, best deviation value, gain, unadjusted and Bonferroni-simultaneous 95%
  intervals (sampled), relative gain (percent of the starting pot for chip EV, of the seat's
  ICM equity for ICM), coverage; aggregate NashConv (exact), NashConv lower bound (restricted)
  or an estimate of a lower bound (sampled); Mode D local deviations through action EV.
* `--compare specA stateA stateB [specB=] [gains=] [csv=]` - exit 3 when the game fields
  (`protocol, algorithm, n, board, anteOf, hands, rules, icm, groupKeys, turnGroups,
  riverGroups, abstraction`) differ or a checkpoint belongs to another study. Otherwise:
  counters, strategy hashes, canonical row overlap, total-variation distances of the
  normalised average strategies (mean, mass-weighted, max, per seat, union with uniform
  fallback), gains of both checkpoints on independent evaluation streams and per-seat
  differences (exact; or Bonferroni-simultaneous intervals for sampled; restricted lower bounds
  are not ordered).
* `--monitor spec out-dir [...]` - training with adaptive evaluations; writes
  `analytics.json` (schema `eightmax-analytics/1`, the dashboard's format), `analytics.csv`
  and checkpoints. Evaluation k uses seed `evalSeed + 7919 k`; evaluations only read the
  strategy, so the final state equals uninterrupted training (tested byte for byte).
* `--selftest47 fixtures-dir work-dir` - 10 self-recording checks used by `Run 4.7 checks.bat`.

Canonical row key: `betting path (action slots, 7 = next street) | hand | five card bytes`
(grouped studies: `path | g:key text`). Strategy hash: SHA-256 over rows sorted by key of
`key, k, normalised average strategy (IEEE 754 little-endian)`.

### EMZ1 compressed checkpoints

`mwcli --compress in.state out.emz [level]`, `--decompress in.emz out.state`; every command that
reads a checkpoint accepts EMZ1 (decompressed and verified into a temporary file). Layout in
`native/emz.hpp`: blocks of at most about 8 MiB, deflate, per-block CRC-32, whole-file SHA-256
and length in the end block. Row blocks are stored either in original order or with their float64
values byte-shuffled, whichever is smaller. Lossless; any failed check refuses the file.

### Host

`GET /api/memory` adds `peakResidentMiB`. The Quality tab (`web/lib_dashboard.js`) uses only
existing routes: `mw/init`, `mw/train`, `mw/status`, `mw/stop`, `mw/state`, `mw/response-gain`,
`memory`.

## 5.11: training streams (spec protocol 4)

| Field | Values | Default | Meaning |
|---|---|---|---|
| `trainingStreams` | `"5.10"`, `"philox64"` | `"5.10"` (also when absent) | `"5.10"`: the 32-bit deal and action streams of 5.10 and earlier, bit for bit, with at most 10,000,000 committed updates per state. `"philox64"`: counter-based 64-bit streams (`native/streams511.hpp`, algorithm `streams-5.11-philox4x64-v1`): every random number is `Philox4x64-10(counter = (j, update, deal, purpose), key = (seed, domain))`; at most 140,737,488,355,327 updates per state (10,000,000 with DCFR weighting). |
| `trainingSeed` | 1 to 16 lower-case hexadecimal digits | the spec's `actionSeed` | the 64-bit seed of the philox64 streams. Refused without `"trainingStreams":"philox64"`. |

* Refused (400): the two keys for a protocol 1 or 3 spec (the enumerated trainers share their streams with the
  JavaScript engine); an unknown value; a philox64 spec whose `state.iterations` is above 0 and whose `state.rng` or
  `state.actionRng` is not 0. For a new training (`iterations` 0) the two 32-bit fields are ignored.
* `info` of a philox64 engine adds `trainingStreams`, `trainingSeed`, `maxUpdates`, and `trainer.trainingStreams`; its
  `rng` and `actionRng` are 0. `info` of a 5.10-stream engine is unchanged.
* **State header (EMMW4).** philox64: `{"protocol":1,"specProtocol":4,"iterations","trainingDeals","stateVisits",
  "trainingStreams":"streams-5.11-philox4x64-v1","trainingSeed":"<16 hex>","studyId",...,"rowCrc32"}` - no `rng`, no
  `actionRng`. The study identifier is derived from the spec's and the algorithm identifier (as for `estimator`). A
  state continues only under the streams and the seed that trained it; every other combination is refused (409 from
  the stream loader, 0 with a message from `mw_import`) and nothing is changed. 5.10-stream states keep the 5.10 header.
* `mw_max_updates(m)` returns the bound of an engine; `mw_train` refuses a request beyond it before training.
  `mwcli spec updates ...` accepts up to 140,737,488,355,327 and checks the engine's bound before it trains.
* Studies (`mwcli --study`, `/api/study/start`): option `trainingStreams` (`"5.10"` | `"philox64"`); also accepted in
  the fixture's `study.trainer` block and in a variant's `nativeSpec`. The result records `run.trainingStreams`
  (`streams`, `chosenByTheStudy`, `variants`). The streams a study uses when it does not choose are reported by
  `mwcli --selftest511` (`studyDefaultStreams`) and stated in RELEASE-5.11.md.
* `/api/mw/train` and the interactive multiway panel keep their 10,000,000-update bound in 5.11.
* Validation: `mwcli --selftest511`, `mwcli --streams511 seedHex domain purpose t d count`,
  `tools/independent_streams511.py`, `tools/streams511_overlap.c`, MATHEMATICAL-VALIDATION-5.11.md.

## 5.17: method `exact-hu` (heads-up vector best response, CPU and OpenCL GPU)

`POST /api/mw/response-gain` and `mwcli --gain` accept `"method":"exact-hu"`. It computes what `"exact"` computes for a
study with two seats that starts on the flop, turn or river and has chip utility: for each seat the value of the
evaluated policy and of the best response over physical hands and boards. Algorithm identifier `brhu-5.17-v1`
(`brhu_kernel.h`, `brhu517.hpp`, `brhu_ocl.hpp`). Method `exact` is unchanged; the two agree to rounding and not to
the bit, because the sums run in another order.

* Request fields of this method: `brDevice` `"cpu"` (default) | `"gpu"` | `"both"`; `verifyEvery` 0 to 1,000,000,000
  (default 16: every 16th item worked on the device and the first of every batch is worked again on the CPU and must
  have the same bits; `"both"` repeats every item; 0 repeats none). `policy`, `missing`, `fallback`, `seats`,
  `threads`, `memoryMiB` and `timeLimitMs` as for `exact`. `maxVisits`, `path` and `board` do not apply. With another
  method `brDevice` and `verifyEvery` are refused (400).
* Response: `algorithm`, `brDevice`; per seat `policyValue`, `bestResponseValue`, `gain` with `...Bits` (the IEEE-754
  pattern), `policyLookups`, `fallbackLookups`; `exactHu` (boards, river subtrees, items, table size, seconds by part);
  with a device `gpu` (name, vendor, driver, `isGpu`, items, batches, `itemsRepeatedOnCpu`, `itemsWithOtherBits`);
  with both seats `nashConv`, `nashConvBits`, `exploitability`.
* One result for every way of running it: thread count, batch size and device do not change a bit of any value.
* Refused with a reason and without a value: more or fewer than two seats, a preflop start, a tournament payoff
  (422); tables that do not fit in `memoryMiB` (422); `missing:"refuse"` with a lookup that has no stored strategy
  (422); no usable OpenCL GPU with double precision, a driver that cannot compile the kernel, a device whose
  arithmetic probe differs from the CPU, tables that do not fit in the device (503); a device result that differs
  from its repetition on the CPU (500).
* Devices: OpenCL 1.2 with `cl_khr_fp64`, loaded at run time. `EM_BRHU_DEVICE=<index>` chooses one of
  `mwcli --opencl-info`; by default the first available GPU, NVIDIA first. A CPU implementation of OpenCL is used
  only with `EM_BRHU_ALLOW_CPU_DEVICE=1` (tests). `EM_BRHU_BATCH=<items>` fixes the batch size (tests).
* The job routes (`/api/mw/jobs/response-gain`) and the page have not been tested with this method in 5.17.
* Validation: `mwcli --selftest517`, `mwcli --opencl-info`, `tests/v517.test.js`, validation/5.17.

## 5.18: bet sizes outside the tree (`map-5.18-v1`)

No request or route of the host changed. Two tools of `mwcli`, one rule, three header fields.

**The rule** (`native/map518.hpp`, mirrored by `EM.offTree` in `web/lib_offtree.js`). A bet or raise is measured as
a fraction of the pot (for a raise: of the pot after the call, the way the tree's own sizes are defined). A fraction
`x` between two neighbouring tree sizes `A < B` is mapped by

* `nearest`: to `A` if `x - A <= B - x`, else to `B`;
* `harmonic`: to `A` if `f >= 1/2`, else to `B`, with `f = (B - x)(1 + A) / ((B - A)(1 + x))`;
* `blend` (the default): to `A` with weight `f` and to `B` with weight `1 - f`.

Below the smallest tree size `x` goes to the smallest, above the largest to the largest; within 1e-9 of a tree size
it is that size. Fold, call and check are never mapped. If the tree has no bet or raise at the node, a bet or raise
is taken as a call or check.

**`mwcli --offtree <spec> <request.json>`** maps a line of real actions onto the tree of the study.

```
{"mapping":"blend","actions":["check", {"pot":0.66}, 12, "call", "next", {"to":4.5}, "fold"]}
```

An action is `"fold"`, `"call"`, `"check"`, `"next"` (the next street), a number or `{"to":x}` (a bet or raise TO
`x` chips on this street, as in the tree's own actions), or `{"pot":f}` (a bet or raise of the fraction `f`). The
answer lists every step with the tree action(s) it was mapped to and their weights, and at the end the tree paths
(action slots, `7` = next street) with their weights: the `path` values `mwcli --node` and `POST /api/mw/node` take.
The real pot and the tree's pot differ after a mapped bet; both are reported. Lines that cannot be played (a raise
below the minimum that is not all-in, a bet above the stack, a fold without a bet) are refused with status 422.

**`mwcli --translate <spec A> <state A> <spec B> <out> [nearest|harmonic|blend] [memoryMiB]`** writes the average
strategy of the trained study A as a state of study B. A and B must be the same game (seats, stacks, pot, board,
ranges, hand grouping) with different bet sizes; DCFR studies are refused. Every decision of B is answered with what
A does at the decision the rule leads to (`native/translate518.hpp` says how). The output is an EMMW4 state of B
whose header has

```
"studyId":"t518-<16 hex>","translated":"map-5.18-v1","mapping":"blend","translatedFrom":"<studyId of A>"
```

The identifier is a function of B's study identifier, the rule and A's identifier, so the programs of earlier
releases refuse the file ("State belongs to a different study"). 5.18 loads it for `--gain`, `--ev`, `--node` and
the host's evaluation routes, and refuses to train it: it holds strategy sums and no regrets. Rows are written only
where A has a row; elsewhere an evaluator uses its fallback and counts the lookup, as for any state.

* `blend` in a translated state is the interpolation of A's two strategies with the fixed weights `f` and `1 - f`
  at every later decision. It is not the strategy that draws `A` or `B` once and follows it; that strategy has a
  memory a table of rows cannot hold.
* A bet that is mapped onto an all-in of A leaves B's later decisions without a source: they get no rows.
* Validation: `mwcli --selftest518`, `tests/v518.test.js`, validation/5.18.

## 5.20: cash rules `cash-5.20-v1` (spec protocol 5)

A spec with a rake or a straddle carries `"protocol":5`, `"baseProtocol"` (1, 3 or 4: the protocol it would have had)
and a top-level cash object; everything else is the spec of the base protocol:

```
"protocol":5,"baseProtocol":4,"cash":{"model":"cash-5.20-v1","rake":{"rate":0.05,"cap":3},"straddle":{"seat":0,"amount":2}}
```

* `rake`: `rate` above 0 and at most 0.25, `cap` (bb) above 0 or absent (no cap). Base 4: `Rules::potsRaked`
  (`native/mw_es.hpp`) at every terminal; base 1/3: the terminal pots of the JavaScript tree are the raked layers.
  No flop, no drop: a preflop study's terminal on the preflop street with one live seat is not raked.
* `straddle`: only `{"seat":0,"amount":2}`, in a study that starts preflop with at least three seats (bases 3 and 4).
  Base 4: `rules.posted` must be `[2, 0, ..., 0.5, 1]` (blinds capped by stacks) and the straddler's stack above 2;
  the root's price is 2, its full raise 2, no raise yet, and seat 1 acts first. A protocol-5 base-4 preflop spec of
  three or more seats without a straddle needs `posted[0] = 0`.
* Refused: a `cash` key under protocol 1, 3 or 4 ("cash rules need protocol 5"), protocol 5 without a valid cash
  object, cash with any `icm`, cash with shove mode, `utility:"icm"` requests. Programs before 5.20 refuse protocol 5
  ("Unsupported native protocol version").
* Base 1/3 trees are built by the JavaScript engine; `mw_create` checks them against the rules and refuses
  ("terminal pots do not follow the cash rules") a straddled tree in which seat 0 has less than 2 bb in at a terminal,
  and terminal pots that differ from the rule recomputed natively by more than 1e-12 relative (prior 0, nothing
  folded, the common chips inferred from the first terminal). A chance node from the preflop to the river (shove mode)
  is refused. A base-3 shove/call tree has the nodes of a linked all-in-or-fold tree: under cash rules it is refused
  only by these checks (its unraked pots, the missing straddle). The spec does not carry the earlier wagers of a
  postflop study: a base-1 tree is checked when its terminal with every seat live and equal chips has one pot for
  every seat (equal earlier contributions), and is otherwise trusted as built.
* `cashKey`: 16 hex digits of FNV-1a 64 of `rate=<R>;cap=<C>;straddle=<S>` (R and C the IEEE-754 bits of the doubles
  as 16 hex digits, or `none`; S `0:<16 hex of the amount>` or `none`). No study identifier is derived from it.

States of a cash study have their own magic, `EMMC4` (external sampling) and `EMMC1`/`EMMC3`/`EMMCG` (bases 1/3);
the layout after the magic is unchanged, and the header adds `"payoffModel":"cash-5.20-v1","payoffKey":"<cashKey>"`.
Every reader checks the magic first: a cash study refuses a plain state ("This cash study needs a state trained with
its cash rules") and a plain study a cash state ("State has cash rules (rake or straddle) and this study has none");
then, when the study has cash rules or the header names `cash-5.20-v1`, the payoff key decides alone ("State belongs
to a study with different cash rules (rake or straddle)"). Programs before 5.20 refuse the cash magics ("Not an EMMW4
external-sampling state" / "Not an EMMW1 state"). `mwcli --translate` translates between studies whose cash rules
differ in their rake only (with the same bet sizes); the result has the target's magic and payoff fields and
`"cashFrom":"<cashKey of the source, or none>"` (a reader refuses any other value: "Bad translated state header"). Method `exact` and `exact-hu` on a raked heads-up study report
`"exploitability":null,"exploitabilityNote":"raked game: not constant-sum"`; the utility object names the rake.
Validation: `mwcli --selftest520` (`native/mwcli_selftest520.hpp`), `tests/v520_native.test.js`.

## 5.36: reserved tables, `--ranges`, `--capabilities`, `--hardware` (EightMax Solver API 1.0)

Nothing in this section changes a spec, a state, a request or a result of 5.35: the formats, every node output, EV and
gain are byte for byte those of 5.35 (build `2e68f567199245a4`) for every training 5.35 completes. A training that 5.35
stops at its memory limit may train further in 5.36; its state is then the state of an unstopped run of the deals it
reached. The full contract is `SOLVER-API-1.0.md` in the release folder.

### Reserved tables (`native/es_reserved.hpp`)
* The growable tables of the external-sampling engine (`vals`, `delta`, `rows`, `hkeys`, `hrow`, `touched`) are
  `ReservedTable<T>`: one contiguous range of address space reserved up front (Linux `mmap(PROT_NONE,
  MAP_PRIVATE|MAP_ANONYMOUS|MAP_NORESERVE)`, Windows `VirtualAlloc(MEM_RESERVE, PAGE_NOACCESS)`) of
  min(the budget, 64 GiB), with pages committed on demand (`mprotect` read/write, `VirtualAlloc(MEM_COMMIT)`).
  Growing commits more pages in place: the old and the new capacity are never held at once.
* Charging rule (the no-regression guarantee): a reserved table charges the study's `ScratchBudget`
  (`tryCharge`/`refund`) for at most the bytes the 5.35 vector would hold after the same calls (`capacity()` x element
  size; 5.35 charged that plus 64 bytes of allocator allowance per block, and old + new during a reallocation). A
  growth first tries a step of one eighth of the committed bytes (at least 64 KiB), capped at that vector size, then
  exactly the bytes needed. So, with the same calls, the arena never holds more than 5.35's at the same point, and every
  training that 5.35 completes also completes, with the same state. The logical byte accounting (`tableMiB`, the memory
  limit's rows) is unchanged. `tests/v536.test.js` sweeps small budgets down to the smallest budget at which the 5.35
  vectors complete.
* Page rounding: pages are committed page-rounded (4 KiB on Linux and Windows x64), so a reserved table may hold up to
  one page more than it is charged for (at most 6 pages per study, about 24 KiB, never charged to the budget; a study
  being imported holds a second set of tables, see below). The arena limit is therefore a bound on charged bytes, and
  the operating system may see up to that much more.
  (5.36 build `683c99a5df15e7a1` charged whole 64 KiB granules: an AKQ study of 10 deals at 0.3 MiB stopped at 0
  deals where 5.35 completed. Fixed before release; review finding S-R1.)
* Element layout, row order and hash function are unchanged. When the hash table grows, 5.36 with reserved tables
  rebuilds it in place from the rows (`rows[i].key -> i`); 5.35 re-inserted the entries from the old slots into a new
  table. The slot layout may differ; lookups do not depend on it, and every result is identical. In the fallback
  (heap) mode, and when a reservation is too small for the new hash, the 5.35 copy-rehash runs call for call.
* Fallback: when the reservation fails (or the budget is unlimited, or the resource is not a `ScratchBudget`) the
  table is the 5.35 heap block (allocate new, copy, free old). `EIGHTMAX_RESERVED_TABLES=0` forces the fallback for
  every table; `EIGHTMAX_RESERVED_TABLES=fail` makes every reservation fail; `EIGHTMAX_RESERVED_TABLES=small` (tests
  only) reserves just the first growth, so later growth leaves the reservation for a heap block (relocation, one copy
  as a 5.35 reallocation). In normal use relocation needs a table larger than min(budget, 64 GiB). Training output
  adds `"reservedTables":{"mode":"reserved|fallback|mixed|empty","reserved":R,"fallback":F,"reservedBytes":B,
  "committedBytes":C,"chargedBytes":G,"processFallbacks":P,"processRelocations":L,"processRollbacks":K}` after
  `tableCapacityBytes` (`committedBytes`: pages committed; `chargedBytes`: bytes charged to the budget;
  `processRollbacks`: hash growths undone because the second table could not grow). `tableCapacityBytes` keeps its 5.35
  meaning and value in both modes: the capacity the 5.35 vectors would have after the same calls. It changes only when
  a growth succeeds (a refused growth leaves it as a refused vector reallocation leaves the vector's capacity), so at a
  memory-limited stop in fallback mode it is 5.35's number too. `tablePeakBytes` is the arena's measured peak: at the same
  point of a training it is not above 5.35's; a run that 5.36 trains further than 5.35 can end with a higher peak
  (larger tables), always within the budget.
* What still limits a training: the logical accounting is the one of 5.35. A hash doubling is admitted only when the
  bytes already counted plus 12 bytes for every slot of the new hash fit in the budget (the rule assumed a copy with
  old and new hash alive). With reserved tables the hash is rebuilt in place from the rows and needs no second table,
  but the rule is kept unchanged (same code), so a 5.35 run with the same budget that gets that far stops at the same
  deal (first-integration default tree at 2048 MiB: stops at 1,178,385 deals, 16,777,208 rows, where the hash would grow
  from 2^25 to 2^26 slots; 5.35 stopped there at 731,132 deals when a vector reallocation needed old + new).
* Peaks that remain: a fallback (heap) table still needs old + new during a reallocation, as in 5.35. Importing a
  state into a study that already holds tables (`mw_import`, checkpoint restore into a staged copy) builds the staged
  tables while the old ones are alive. A fresh `mwcli ... in.state` resume starts from empty tables, so its peak is
  the staged tables alone.

### `mwcli --ranges spec.json state request.json [memoryMiB]`
Request `{"path":[...],"board":[...],"seats":[...],"studyId":...,"stateId":...}` (all optional but `path`; `seats`
omitted = every seat; an empty list, a seat listed twice, a seat outside 0..n-1 or an unknown field: 400). Response,
one line: `{"format":"eightmax-ranges","node":{...the --node node object, byte for byte...},"seats":[{"seat":s,
"total":N,"mass":m,"uniformMass":u,"blockedCount":b,"reach":[N numbers, %.17g, range order],"usesUniform":[...]}]}`.
`reach[i]` is `--node`'s `hands.items[i].reach` (combo weight x the product of the seat's own average-strategy
probabilities on the path; uniform where the row has no average; 0 for a board-blocked hand), computed by the same
function (`es::seatReach` in `native/explorer.hpp`). `usesUniform` lists the hands whose `reachUsesUniform` is true;
`mass` and `uniformMass` are the sums in range order. Exit codes as `--node`.

### `mwcli --capabilities`, `mwcli --hardware`
One JSON line each (formats `eightmax-solver-capabilities` and `eightmax-hardware`, SOLVER-API-1.0.md). `--hardware`
is advice only: the engine never applies it. Validation: `tests/v536.test.js`.
`--hardware` prints the measured hardware rule v2 (package S3; review finding S-R4; the rule of the EightMax Test
Workbench 0.37.0 M6.5 package M, SOLVER-API-1.0.md 3.2): `threadsShared` 1 (the shared action stream trains on one
traversal thread, measured); `threadsDeal` = min(2, logicalProcessors), because 2 threads is the only measured useful
count for a batch of 8 deals (1.641x on the i7-13700F PC, Windows, 5.35, 500,000 deals, one run, no load evidence;
1.523x on the 4-processor Linux development machine, 5.36, 200,000 deals, two clean runs; a request for 4 threads ran
about 99.6 % of the batches on 2 threads under the engine's automatic thread choice); `batchDeals` 8; `memoryMiB`
floor(min(availableMemoryMiB * 0.5, 16384)). `basis` begins with the rule's exact text, which states these points and
that the rule is provisional until the PC thread sweep (`RUN-0370-MILESTONE6.5-TESTS.cmd` choice T) confirms it. The keys
and their order are unchanged. (Builds before S3 printed `threadsDeal` = min(logicalProcessors, 8), "Heuristic only".)

### Heads-up DCFR verbs: `--hu-estimate`, `--hu-solve`, `--hu-node`, `--hu-check64` (5.36, package S2)
The heads-up postflop DCFR solver of the desktop host (`native/solver.c`, `solver.h` `SolverVT`, `cfg.c`) is linked into
mwcli (`native/mwcli_hu536.hpp`, compiled with `-DEM_HU536` by `build.sh`; a build without it answers these verbs with
exit 2). The cfg is the host's `/api/build` body (`cfg.c` `solver_parse_cfg`: `board`, `pot`, `stack`, `ranges` [OOP, IP]
x 1326 weights, `sizes.bet/raise/donk`, `maxBets`, `rake`, `icm`, ...). Options are `key=value` words after the files.
`threads=N` (1..256) is clamped to the logical processor count (`--hardware` `logicalProcessors`), as the host clamps
`EIGHTMAX_THREADS`; `--hu-estimate` and `--hu-solve` print the pool's `threads` and `threadsRequested`.
* Cores: Linux mwcli links `gen` (the Linux host's object), `sse` and `avx2` (the flags of EightMax.exe's two objects);
  Windows mwcli.exe links `avx2` and `sse`. `core=auto` (default) is the host's own choice (`hu_run536.h`
  `em_hu_host_core`: EM_DUAL builds AVX2 when the processor has AVX2 and FMA, else SSE; Linux `gen`). No GPU: mwcli
  links `hu_gpu_none536.c` and solves on the processor, as the host does without an OpenCL device.
* Schedule: `--hu-solve` runs `em_hu_run_iterations` of `hu_run536.h`, the loop and `next_check` that `server.c` runs for
  `/api/solve` (5.35 code, moved; `server.c` keeps only its hooks). Stop rule: the first check with exploitability <=
  `target` (% of the pot, default 0.5) at 10 or more iterations, or `maxIter` (1..49000, default 1000; always a check).
  Never stopped by the clock. With the host schedule (`checkEvery=0`, default) the iterations at which checks fall
  depend on the measured cost of an iteration and of a check, so the printed checks differ from run to run and two runs
  to a target can stop at different iteration counts; a run that ends at `maxIter` still writes the same solution
  (a check does not change the strategy). `checkEvery=K` checks every K iterations instead (the stop iteration and
  every check figure are then functions of the inputs). The timing fields differ on every run.
* Fixed-order sums (`det=1`, default; `det=0` = the host's arithmetic): with more than one pool thread the host sums
  per-thread partial vectors at the top chance node and at all-in runouts; which thread took which card depends on
  scheduling, so float32 sums round differently from run to run (a tree with chance nodes is not repeatable at 2+
  threads). `det=1` keeps each card's (runout's) vector and adds them on the main thread in the single-thread loop's
  order: the result is bit for bit the 1-thread result for any thread count. The host never sets it (`SolverVT.set_det`).
  Cost measured on the reference flop (2.57 GB, 2 threads, 6 iterations, two runs each, shared machine): `det=1` 4.69
  and 5.02 s per iteration, `det=0` 5.54 and 5.79 (no cost visible above the noise of the machine), peak RSS +5 MiB.
  Measured identical with `det=1` (RELEASE-5.36.md): solution file, check figures and node bytes for repeated runs and
  threads 1/2/4 (turn tree) and 1/2 (flop trees); `avx2` repeatable but different (FMA). On Linux `gen` and `sse` are
  the same source with the same flags (`build.sh`), identical by construction, not a measurement. With
  `det=0` at 2 threads three turn runs gave three different solutions; river-rooted trees are identical with either.
  Linux mwcli and mwcli.exe (Wine 9.0) give the same solution file for the same core (`sse`, `avx2`); node output at
  the host's precision is identical after CRLF -> LF; with `precision=full`, `sse` is identical and `avx2` differs in a
  few EV numbers by one float32 step (the EV computation of the Windows `avx2` object).
* Memory: `memMiB=N` (alias `memoryMiB`) refuses a solve (exit 1, `error: memory: ... needs an estimated X MiB
  (--hu-estimate stats.memMB), above memMiB=N; nothing was allocated`) when the estimate `stats.memMB` is above N,
  after the tree is built and before the solver tables are allocated. `--hu-node` / `--hu-check64` build the solution's
  tree and refuse (`error: memory: loading [and checking] this solution needs an estimated X MiB (...), above memMiB=N;
  the solution was not loaded`) when `SolverVT.load_mem_mb` is above N: what `VT->load` allocates (the 16-bit average
  strategy, 2 bytes per float, the tree, the per-thread buffers, the iteration history of the file's count), plus
  check64's double buffers for `--hu-check64`; it is not `--hu-estimate`'s `memMB`, which counts the solve's regrets
  and strategy (the hosts never call `load_mem_mb`). The solver's own guard `EIGHTMAX_MEMORY_MIB` (default 4096,
  32..8192) still applies, to the solve and (5.35 code, unchanged) to loading with the compressed solve estimate. The estimate counts the solver tables, nodes, boards and the per-thread buffers, not the tree builder's
  temporary arrays; `--hu-solve` prints both `memMB` and the measured `processPeakRssMiB`. Measured: the peak RSS is the
  estimate plus 7 to 16 MiB (flop 2568.7 -> 2584.4 MiB, weighted flop 2055.3 -> 2065.6, turn 16.0 -> 22.7, river 0.4 ->
  7.3); budget the estimate + 32 MiB.
* `--hu-solve cfg out.husol` prints one line `{"format":"eightmax-hu-solve","iterations","exploitabilityPct",
  "exploitabilityChips","targetReached","target","maxIter","seconds","secondsChecking","secondsIterating",
  "secondsPerIteration","buildSeconds","allocSeconds","saveSeconds","memMB","memMiB","processPeakRssMiB","core","threads",
  "threadsRequested","det","schedule","checkEvery","raked",["note"],"checks":[{"it","ex","chips","atSeconds","checkSeconds","iterSeconds",
  "next"}],"stats":{...},"solution":{"bytes","sha256"},"build","version"}` and writes `VT->save`'s file (EM8SOL2, EM8SOL3
  when raked; the cfg file's bytes embedded; the average strategy as 16-bit sums with a per-node scale) through a
  temporary name and a rename (exit 4 when it cannot be written; the previous file stays).
* `--hu-node out.husol request.json` loads with `VT->load` and prints `VT->node_info(full=1)`: the bytes of the host's
  `/api/node` for the same solution and request (`{"path":[...]}`: at most 64 action indices 0-255; at a chance node the
  card index). `precision=full` prints the same JSON with every per-combo number of `reach`, `strategy`, `evActions`,
  `ev` and `equity` as `%.9g` (the float32 exactly) instead of 5/4/3/3/4 decimals; every other field is unchanged. It is a
  flag of mwcli's solver copy (`SolverVT.set_precision`); the host's `/api/node` bytes are those of 5.35. The values
  are those of the saved file: its 16-bit storage bounds how finely small probabilities are kept. Use `precision=full`
  whenever probabilities are multiplied along a path (range propagation across streets): at the 4 host decimals every
  value below 5e-5 prints as 0 (measured: 719 of 4665 positive entries at the uniform reference flop root). The
  output ends with one LF (CRLF on Windows, C runtime text mode), as every mwcli line.
* `--hu-check64 out.husol` prints `VT->check64` (the host's `/api/check64`: the stored strategy scored in double).
* `--capabilities` gains a top-level `"huSolver":{"verbs":[...],"cores":[...],"autoCore","maxIter":49000,
  "rangeWeights":true,"rake":true,"icm":"tables","gpu":false,"nodePrecision":["host","full"],"fixedOrderSums":true,
  "schedules":["host","every"],"solutionFormats":["EM8SOL2","EM8SOL3"]}` after `limits`.
* Exit codes: 0 ok; 1 refused (bad cfg, memory, a node request the solver refuses: `error 400: ...`); 2 usage;
  3 the solution cannot be read; 4 the solution cannot be written. Validation: `tests/v536_hu.test.js`;
  `tools/hu_host_check536.sh` compares the host's solve (5.35 and 5.36 code) without starting the host.

## 5.37: action EV with `policy: "averageThenCurrent"`, `samples` up to 64,000,000 (EightMax Solver API 1.1.0)

Both changes apply to the `--ev` request (and `POST /api/mw/ev`) only. Every request that 5.36 completes gives the same
output bytes (the compatibility suite and `validation/5.37/S2/ev-identity-537.cjs`, run against the 5.36 release build
`7f8469d8a33cab7f`, check this). Requests 5.36 refuses can change: `samples` or `minSamples` 2,000,001..64,000,000 are
now accepted, and the out-of-range message names the new bound ("16 to 64000000"); `--gain` keeps its
limits (`samples` 64..2,000,000).

### `samples` and `minSamples`: 16..64,000,000

The cap of `samples` is 64,000,000 (5.36: 2,000,000); `minSamples` takes the same range and keeps its meaning (the
samples a partial sampled estimate needs, and the samples needed for statistical classification). The sampled method
keeps its block-seeded determinism (blocks of 256 samples, each with its own seed): the result does not depend on the
thread count. The per-block accumulators are allocated when a block starts and merged into the total in block order
as soon as all earlier blocks are done, so the memory of a sampled evaluation no longer grows with `samples` (5.36
held one accumulator per block until the end); the merge order is the 5.36 order, so results are bit-identical.
Time is still bounded by `timeLimitMs` (a large `samples` with the default 60 s limit can return `partial`).
`--capabilities` reports the cap as `features.evMaxSamples` (64000000).

### `policy: "averageThenCurrent"`

At every information set of every seat (the actor after the evaluated decision, every opponent, and every seat's
earlier actions that define the opponent ranges), the policy is:

1. the normalized stored AVERAGE strategy where the row exists and its strategy sums are positive (this is exactly
   `policy: "average"`);
2. else, where the row exists, the CURRENT regret-matching strategy of that row: positive regrets normalized, uniform
   where all regrets are <= 0, including a row whose regrets are all exactly 0 (the rule training uses, i.e. the trained
   current strategy, not a substitution; design m66 3.1 item 2);
3. else (no row) the fallback policy (`fallback`, default uniform; or 422 with `missing: "refuse"`).

Build `2c03b20574616669` (the first S2 builds) counted a row whose regrets were all exactly 0 as rule 3; that changed
the policy played under `fallback: "foldCheck"` / `"callCheck"` and was corrected after review.

Why (a heuristic, not a theorem): below an action a seat never takes, that seat's own reach is 0, so the average
strategy there (the reach-weighted sum of current strategies, `mw_es_impl.hpp` average update) is 0/0 and undefined,
and `policy: "average"` substitutes the fallback policy. External-sampling MCCFR still traverses those nodes for the
traverser and updates its regrets there, weighted by the opponents' reach (counterfactual regrets do not depend on the
traverser's own reach), so the current strategy there is the strategy training produced. No-regret guarantees hold for
the average, not for the current strategy, so this is not a best response; the measured errors against exact
references are in `MATHEMATICAL-VALIDATION-5.37.md` section 4.

Response additions (only with this policy; the output of `average` and `current` is unchanged):

* per hand and in the range aggregate: `averageShare[]` and `currentShare[]` next to `fallbackShare[]`. The three
  split each action's terminal probability mass by the most substituted policy on its path: fallback if any lookup
  on the path used the fallback policy, else current if any used rule 2, else average. They sum to 1 per action (up
  to rounding; `averageShare` is printed as max(0, 1 - fallbackShare - currentShare)).
* `coverage`: `currentLookups` (lookups that used rule 2; they are included in `storedLookups` and therefore in
  `rowCoverage`), `averageLookups` (= `storedLookups` - `currentLookups`, the lookups that used rule 1; a caller that
  wants the average coverage of an `averageThenCurrent` EV reads this, not `rowCoverage`),
  `maxActionCurrentShare` (the largest `currentShare` over actions and evaluated hands), `opponentReachCurrentShare[]`
  (per seat, the posterior weight of opponent hands whose path reach used rule 2 and no fallback) and `policyShares`
  (a sentence describing these fields). `fallbackLookups`, `fallbackShare`, `maxActionFallbackShare`,
  `opponentReachFallbackShare` and `influence` keep their 5.36 meaning: they count only the fallback policy (rule 3).
* `policy` is `"averageThenCurrent"`; `policyNote` states the rule.

`--capabilities` lists the policies in `features.evPolicies` (`["average","current","averageThenCurrent"]`). A
program without `evPolicies` supports `average` and `current` only.

Reference-game validation (AKQ, two small exhaustively solvable river trees; LP equilibria, best-response and
equilibrium-continuation references): `validation/5.37/S2/` and `MATHEMATICAL-VALIDATION-5.37.md`.


## 5.37 heads-up: storage layout, memory model, 8-bit sums (disabled), checkpoints (EightMax Solver API 1.2.0)

Package S3 (m66-design section 4). Every heads-up request without one of the options below gives the 5.36 output bytes
and solution files (`validation/5.37/S3/hu-identity-537.json`, against the 5.36 release build `7f8469d8a33cab7f`).

### `layout=full|compact` (`--hu-estimate`, `--hu-solve`)
`full` (default) is the 5.36 storage: for every decision node `nActions x N[player]` regret and strategy-sum slots.
`compact` keeps, below a turn or river card dealt in the tree, only the hands that card (and the board) does not block.
One map per board (map id: the turn card on a flop tree's turn, else 52 + the board id) lists the unblocked hand
indices in ascending order (u16); nodes of the same board share it. Strategy sums are always compact; regrets are
compact in float32 storage only (16-bit regrets keep the full layout: their per-node scale is the maximum over every
slot, blocked hands included). Saved solutions (EM8SOL2/EM8SOL3), `--hu-node` and `--hu-check64` expand the compact
sums to the full layout (blocked hands: 0), so the files and outputs are those of `layout=full`. Exactness:
MATHEMATICAL-VALIDATION-5.37.md section 8. Identical per iteration; the solution is identical under a fixed check
schedule (`checkEvery` > 0). With the host schedule (`checkEvery` 0) the checks are placed by measured time, and
float32 compact iterations are slower, so the checks fall at other iterations; with a target above 0 the solve can
then stop at another iteration, and so give another solution (as any change of speed can with the host schedule).

### `sums8=0|1` (disabled)
8-bit strategy sums with a per-node scale and deterministic stochastic rounding (a hash of node, action, iteration and
slot); needs 16-bit regrets. Failed its validation (MATHEMATICAL-VALIDATION-5.37.md section 9): refused with exit 1
unless `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1`. A solution saved from 8-bit sums is an ordinary EM8SOL2/3 file (16-bit sums
whose values are the 8-bit values).

### Output fields (only with a 5.37 option)
`storage` {`layout`, `sums8`, `regretBits`, `sumBits`, `fullSlots`, `regretSlots`, `sumSlots`, `mapBytes`, `dataMiB`,
`fullLayoutDataMiB`}, `predictedPeakRssMiB`, `precisionLabel` (sums8 only); `--hu-solve` also `layout`, `sums8`,
`checkpoint`, `resumedFrom`. `predictedPeakRssMiB` (`solver.c` `s_rss_mb`): regret and sum data, per node 35 + 16
bytes (+4 with rake, +12 compact), per child 11 bytes, the hand maps, the board tables, the per-thread buffers
(4 x (2 D N + 2 D A N + 4 N) floats, D the depth, A the maximum actions, N the larger range), the deterministic-mode
buffer, the check history, and a process base of 6.3 MiB (measured on Linux, `validation/5.37/S3/rss-537.json`).

### EM8SOL4 checkpoint (`checkpoint=FILE`, `checkpointEvery=K`, `resume=FILE`)
Little-endian: `"EM8SOL4\0"`; u32 L; the cfg file's bytes (L); u32 K; the core name (K); u32 M; the run (M bytes,
`build=<build id>;det=<0|1>;checkEvery=<K>`); i32 flags (1 suit isomorphism,
2 16-bit regrets, 4 compact, 8 sums8, 16 compact regrets, 32 rake); i64 full slots; i64 regret slots; i64 sum slots;
i32 nodes; i32 iteration; f32[nodes] regret scales; f32[nodes] sum scales; i32[nodes] the last iteration that
updated each node's regrets; i32[nodes] the same for its sums (lazy DCFR discounting);
the regrets (i16 or f32 per regret slot); the sums (u8, u16 or f32 per sum slot); u32 count of locked nodes and per locked node
{i32 node, i32 n, f32[n] its locked strategy}; u64 FNV-1a of every preceding byte. The file ends there. A checkpoint is written at the
first check at or after each multiple of K, and at the end of the solve (temporary file, then rename). `checkpoint=`
and `resume=` need a fixed check schedule, `checkEvery=K` with K > 0, and `det=1` (exit 2 otherwise): the host
schedule (`checkEvery` 0) places the checks by measured time, so a resumed solve would check, and with a target stop,
at other iterations than the uninterrupted solve. `resume=` rebuilds the tree from the cfg file, checks the cfg bytes,
core, run (the same build, det and checkEvery), flags, sizes and checksum (exit 3 otherwise), loads the state and
continues the DCFR iterations from the checkpoint's iteration; the checks continue on the uninterrupted solve's grid
(the next multiple of checkEvery), so the iteration where the solve stops, the solution file and every later check are
the uninterrupted solve's bits (`source/tests/v537_hu.test.js`, also with a target that stops the solve after the
resume point). A checkpoint of the first S3 build 9b2a6872974ce265 (no run field) does not resume: the bytes after its core name are read as the run and do not match (exit 3).
