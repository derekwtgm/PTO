# Milestone 6.5 / EightMax 5.36 design (binding for every implementation agent)

Workbench: EightMax Test Workbench 0.37.0, Milestone 6.5. Solver: EightMax 5.36 (from 5.35, build `2e68f567199245a4`).
Written 2026-12-12. Read the section(s) for your work package and section 0 completely.

## 0. Ground rules (all packages)

### 0.1 Trees: where to edit

| Tree | Path | What | Rules |
|---|---|---|---|
| Workbench dev | `<dev>` | the exact 6.4 ZIP extraction (`adb50299...`), local scratch git `de98874` "6.4 baseline" | Edit Workbench code ONLY here. Commit to the LOCAL git with clear messages (never push it anywhere). |
| Solver dev | `<home>/work/em536/src` | copy of the 5.35 release tree (`EightMax/` of `EightMax-Windows-5.35.zip`), local git | Edit solver code ONLY here. Same commit rule. |
| Solver baseline | `<home>/work/em536/base535/EightMax` | 5.35 tree, untouched | read only |
| 5.35 rebuilt binaries | `<home>/work/em536/rb535/build/{windows,linux}` | Windows binaries rebuilt here BYTE-IDENTICAL to the shipped 5.35 (mwcli.exe `621f81b1...a841`) | read only |
| Linux 5.35 mwcli | `<home>/work/scratch-solver-native/source/build/linux/mwcli` (sha `28c32ebe...666e58`, build `2e68f567199245a4`) | dev/CI Linux solver | read only |

Never modify `<repo>` (the main thread commits there), `<home>/pie`, `<home>/pie-535`, `<home>/work/em535`,
`<home>/work/wb63`, `<home>/work/dev64`, `<home>/work/pto-em536`.

### 0.2 Machine
4 CPUs, 15 GiB RAM, shared by up to 2 agents and the main thread. Any mwcli run: `threads <= 2` unless your package measures threads,
wrap in `timeout`, memory argument <= 3072 MiB unless measuring memory, keep state files under `<scratch>/<pkg>/`
or a temp dir and delete states > 50 MB when done. Never start the `eightmax` HTTP host. Node: `/opt/node22/bin/node` (v22.23.5).
Python 3.13 (`python3 -I` for anything that reads downloaded/extracted data). Toolchain for Windows binaries (installed, byte-identical
rebuild of 5.35 verified): `CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix sh source/native/build.sh windows ...`.
Wine 9.0 runs Windows console programs ONLY with a minimal environment:
`env -i HOME=<scratch>/whome PATH=/usr/bin:/bin WINEPREFIX=<scratch>/wine2 WINEDEBUG=-all wine prog.exe args`
(verified: `mwcli.exe --build-id` prints `EightMaxBuild=2e68f567199245a4`). Wine results are functional evidence only, never
"Windows PASS".

### 0.3 Honesty and safety (non-negotiable)
1. Never fabricate a result, coverage figure, timing or accuracy. Every number in a report comes from a file you produced by running
   something; name the file. If you did not run it: NOT RUN. Classify tests PASS, FAIL, WARNING, BLOCKED, NOT RUN, SKIPPED; a SKIPPED or
   NOT RUN item is never counted as passed.
2. No percentage of GTO accuracy anywhere. Every solver result keeps `gtoClaim:false`, `accuracyVerified:false`. Exact results
   (closed-form games, exact best responses) are labelled `exact`; trained strategies `approximate`; chart strategies `precomputed`;
   strategies whose quality checks fail `insufficiently-trained`; anything the model cannot represent `unsupported` with a code.
3. Never substitute a strategy silently. Approximations only with explicit opt-in, labelled, with every mapping listed.
4. Gameplay isolation: no gameplay, capture, input, simulator or desktop-host module (`src/engine.js`, `sim-*.js`, `fixture-dealer.js`,
   `hand-ledger.js`, `game-state.js`, `input-*`, `simulator-*`, `desktop/**`, `windows/**`) is edited, and none may reference an analysis
   module. `NATIVE_DECISION_EXECUTION` stays `false`. The emergency stop and input path are untouched. Solver analysis is offline replay of
   recorded hands only. The 6.4 isolation tests (`tests/isolation-0370m4.test.cjs`, `tests/isolation-0370m64.test.cjs`) must still pass,
   and a 6.5 isolation test extends them to every 6.5 module.
5. Do not weaken, skip or delete an existing test or threshold to get green. A justified expectation change of an older test (because a
   6.5 file legitimately adds to a list) is written in `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md` with the reason.
6. Determinism: fixed seeds, fixed deal counts (never time-limited training), sampled EVs must end `status:"completed"`; record spec
   SHA-256, state SHA-256, node-output SHA-256, EV bits, build id.

### 0.4 Style
Workbench: browser modules are UMD with frozen exports (pattern of `src/solver-translate-535.js`), pure (no `child_process`, `fs`,
`http`, `net`, `fetch` except the UI's same-origin `api/analysis/...`); Node-only files are `.cjs`. Process spawning ONLY in
`analysis/mwcli-bridge.cjs` (6.5 may add `analysis/engine-manager.cjs`, which may spawn the engine only through the bridge's exported
runner). Tests: `node:test` + `node:assert/strict`, files `tests/<topic>-0370m65.test.cjs`, ASCII source, short comments. Every test
passes on Linux without a Windows exe: tests needing a real mwcli find it through `analysis/solver-identity.cjs` (6.5: through the engine
manager) or env `EIGHTMAX_M65_MWCLI` (Linux 5.36) / `EIGHTMAX_M64_MWCLI` (Linux 5.35) and skip with a clear reason when absent.
Solver: C/C++ in the existing style of `source/native`; no new third-party dependency; keep `-Werror`-free builds on both targets.

### 0.5 Units and terms
Big blinds (bb) inside specs; chips in recorded hands. "Deals" = training updates (mwcli ITERATIONS with batchDeals 1). Street lengths
0/3/4/5. Card index = rank*4+suit (ranks 23456789TJQKA, suits cdhs); comboId(a<b) = sum_{i<a}(51-i) + (b-a-1).

## 1. Versions, branches, deliverables

- Workbench `0.37.0-m6.5`, release name "0.37.0 Milestone 6.5", ZIP `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip`, PTO branch
  `workbench-0370-milestone-6.5`.
- Solver `5.36`, archive `EightMax-Windows-5.36.zip`, PTO branch `eightmax-5.36` (layout: `EightMax/` = release tree source+docs,
  `release-5.36/` = archive + records, `.github/workflows/eightmax-5.36-*.yml`).
- Solver API: "EightMax Solver API" `1.0.0` (section 2). Workbench solver-interface for engines: `engine-api 1`.
- Combined package: `EightMax-Combined-0.37.0-M6.5-with-5.36.zip`, only if it stays below 100 MiB (GitHub file limit); otherwise the
  Workbench ZIP (which bundles the 5.36 and 5.35 solver programs) is the combined standalone package and this is stated.
- Every ZIP entry path at most 120 characters (the 6.4 ZIP had 178-character entries that broke Windows Explorer extraction into a deep
  folder: "Error 0x80010135: Path too long").
- Every file in GitHub < 100 MiB.

## 2. EightMax Solver API 1.0 (shared contract: solver package S, Workbench package W)

### 2.1 Existing interface, unchanged (5.35 and 5.36)
`mwcli spec.json DEALS THREADS out.state [memoryMiB] [in.state]`, `--node`, `--ev`, `--gain`, `--build-id`, `--offtree`, `--state-info`,
`--verify`, `--compress/--decompress`, `--cuda-info`, `--opencl-info`, `--equity` and the rest of the 5.35 verbs, byte-compatible.
5.36 must produce BYTE-IDENTICAL state files, node outputs, EV bits and gain bits to 5.35 for every spec 5.35 completes (proved by the
compatibility suite, section 2.5). The only allowed difference: 5.36 completes trainings that 5.35 stopped at its memory limit.

### 2.2 New in 5.36
1. `mwcli --capabilities` -> one JSON line:
```json
{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0","engine":"EightMax","version":"5.36","build":"<16 hex>",
 "platform":"windows-x64|linux-x64","resultCompatibleWith":["2e68f567199245a4"],
 "protocols":{"spec":[1,3,4,5]},
 "verbs":["train","--node","--ev","--gain","--ranges","--hardware","--capabilities","--build-id", "...every verb of the usage text"],
 "features":{"preflopRoot":true,"postflopRoot":true,"weightedRanges":true,"maxSeats":8,"actionStreams":["shared","deal"],
   "trainingStreams":["default","philox64"],"abstractions":["exact","compact","detailed","ranked"],"gainMethods":["exact","sampled","restricted","exact-hu"],
   "evMethods":["auto","exact","sampled"],"reservedTables":true,"rangesVerb":true,"hardwareVerb":true,"icmMaxPlayers":16,
   "cash":{"model":"cash-5.20-v1","straddleBB":[2]},"gpu":{"cuda":"equity-and-best-response","opencl":"equity-and-best-response","training":false}},
 "limits":{"maxSizesPerList":5,"maxCap":8,"maxActionsPerNode":8,"maxDealsDefaultStream":10000000,"memoryMiBMax":65536}}
```
   `resultCompatibleWith` lists builds whose results are byte-identical for the same input (5.36: 5.35's build, proved by 2.5).
2. `mwcli --ranges spec.json state.state request.json` -> per-seat reach at one node, one state load for all seats:
   request `{"path":[...],"board":[...],"seats":[0,1,...]}` (seats optional = all), response
   `{"format":"eightmax-ranges","node":{...same node object as --node...},"seats":[{"seat":s,"total":N,"mass":m,"uniformMass":u,
   "blockedCount":b,"reach":[N numbers %.17g, range order],"usesUniform":[indices of hands whose reach used the uniform fallback]}]}`.
   The reach of each hand MUST equal `--node`'s `hands.items[i].reach` (same definition: combo weight x product of the seat's own
   average-strategy probabilities on the path, uniform where no average, 0 for board-blocked hands).
3. `mwcli --hardware` -> `{"format":"eightmax-hardware","logicalProcessors":L,"physicalMemoryMiB":M,"availableMemoryMiB":A,
   "recommended":{"threadsShared":1,"threadsDeal":T,"batchDeals":B,"memoryMiB":X},"basis":"<text>"}` (T = a measured-rule
   recommendation documented in the performance report; X = min(available*0.5, 16384)). Recommendations are advice, never applied silently.
4. Reserved tables: the growable strategy/regret/row tables no longer copy themselves when they grow (5.35 `std::pmr::vector` doubling
   needed old+new capacity at once, which is why 5.35 stopped at 731,132 deals with 2048 MiB in the first-integration tree while its table
   was 1157 MiB). Implement a contiguous container with reserved address space and on-demand commit (Linux mmap PROT_NONE + mprotect, or
   MAP_NORESERVE; Windows VirtualAlloc MEM_RESERVE then MEM_COMMIT) charged to the existing ScratchBudget only for committed bytes, with
   the same element layout, so serialization and every numeric result are unchanged. Fall back to the 5.35 vector when reservation fails.
5. `source/VERSION` 5.36; new build id from the fingerprint; `mwcli --build-id` unchanged format.

### 2.3 Engine manifest and trust store (Workbench side; data files, no rebuild to add an engine)
- Each engine folder `solvers/<engineId>/` holds `ENGINE-MANIFEST.json`:
  `{"format":"eightmax-engine-manifest","version":1,"engineId":"eightmax-5.36","engineVersion":"5.36","build":"<16 hex>",
    "apiVersion":"1.0.0" | null (5.35: none),"program":"mwcli.exe","platform":"windows-x64","files":[{"path","sha256","bytes"}],
    "resultCompatibleWith":[...],"source":{...where it came from...}}`.
- Trust store `solvers/TRUSTED-ENGINES.json`: `{"format":"eightmax-trusted-engines","version":1,"engines":[{"engineId","build",
  "manifestSha256","programSha256","platform","apiVersion","status":"supported|rollback|legacy"}]}` shipped with the Workbench
  (5.36, 5.35, and the 5.1 `native/mwcli.exe` rollback, status rollback). An install adds an entry only from a trust file the user
  supplies explicitly (the release's own `TRUSTED-ENGINES-ADDITION.json`), never from the engine folder itself.
- An engine is USABLE only if: its manifest SHA-256 is in the trust store, every listed file matches size + SHA-256, the program's
  `--build-id` equals the manifest build, and either `--capabilities` gives apiVersion major 1 (5.36+) or the build is a known legacy
  build (5.35 `2e68f567199245a4`: built-in capability profile = 5.35 verbs, no --ranges/--hardware/--capabilities, reservedTables false).
  Anything else is REJECTED with a code: `engine-untrusted`, `engine-file-mismatch`, `engine-build-mismatch`, `engine-api-incompatible`,
  `engine-not-runnable`, `engine-platform-mismatch`. Rejected engines are listed with the reason, never used.
- Selection is stored OUTSIDE the package (user data dir: `%LOCALAPPDATA%\EightMax-Test-Workbench\engine-selection.json`; Linux
  `$XDG_DATA_HOME` or `~/.local/share/EightMax-Test-Workbench/`; overridable by env `EIGHTMAX_WB_DATA`) with `selected`, `previous`
  (last engine that passed verification before the change) and history. Default = newest supported trusted engine (5.36).
  `rollback` = select `previous`. Replacing a compatible engine needs no Workbench rebuild: drop the folder, add the trust entry, select.
- Feature use follows capabilities: `--ranges` when present, else N `--node` calls (5.35); reserved-table budgets only when present.

### 2.4 Result compatibility and cache invalidation
A stored result/state is reusable only by an engine whose build equals the result's build or lists it in `resultCompatibleWith`, and only
for the identical canonical spec, deals, seeds, streams, abstraction and (for derived ranges) identical upstream inputs (section 5).

### 2.5 Shared compatibility suite (`tests/fixtures/m65/compat/`)
A fixed set of specs (AKQ river, ICM fixture, btn25, first-integration default + light menus, a flop-rooted HU spec, a turn-rooted 3-way
spec, a river-rooted HU spec, a cash straddle spec, a deal-stream spec) with fixed deals; for each: state SHA-256, node output SHA-256 at
listed requests, EV bits, gain bits, produced by 5.35 (Linux build) and stored as expected values. 5.36 must reproduce every one
(Linux natively; Windows on the hosted runner; Wine as extra functional evidence). Plus negative cases: fake engines (shell scripts on
Linux, a tiny C console program cross-compiled for Windows) that report a wrong build, a wrong apiVersion, garbage capabilities, crash,
hang (timeout), or have a file mismatch -> every one rejected safely with the right code and no result.

## 3. Postflop-rooted studies and linked analysis (Workbench package T)

New module `src/solver-translate-536.js` (5.35 module stays, unchanged, for the 6.4 regression). It re-implements or imports the 535
rules emulation (do not duplicate silently diverging code: import `WorkbenchSolverTranslate535` and extend; keep the browser global
pattern working).

`translate536(dp, opts)`:
- `opts.rootStreet`: `preflop` (= 6.4 behaviour, identical spec bytes as 535 for the same options) | `flop` | `turn` | `river` | `auto`
  (= the hero decision's street). A postflop root must be <= the decision's street.
- `opts.ranges`: `{ [tableSeat]: { weights: {comboId: w} | [1326 numbers], source:{kind:'native-linked'|'uniform'|'user', ...} } }`
  for every live seat at the root. `uniform` must be explicit (label `assumption: uniform ranges`). Missing ranges for a postflop root ->
  refused `missing-ranges`.
- Postflop root spec (mw.cpp parseRules semantics, verified in the source): `pre:false`, `board` = the first L recorded board cards
  (card indices), live seats = seats not folded before the root street, ordered by POSTFLOP action order (the engine's first postflop actor
  is engine seat 0 at a postflop root), `stacks` = chips behind at the start of the street (bb), `prior` = chips each live seat committed
  on earlier streets (blinds and bets, not antes), `posted` all 0, `ownAnte` all 0, `anteOf` all 0, `folded` = non-zero earlier wagers
  of seats that folded (each <= max prior; at most 8-n; a folded wager <= every live prior may instead be merged into `common`, labelled),
  `common` = every ante + merged folded wagers, `pot0` = common + sum(prior) + sum(folded) (engine checks chip conservation to 1e-9),
  `open` all true, `noLimp` false, `shove` false, `sizes` only for streets >= root (same DEFAULTS/presets and the same "recorded size
  added" rule as 535).
- `hands[seat]` = `[comboId, a, b, weight]` for combos with weight > 0 that do not hit the board (dead cards: the board only; hero's
  cards are NOT removed from opponents' lists - the engine deals conflict-free), sorted by comboId; range index = position in the list.
  Hero's combo: if its weight is 0 or below `heroFloor` x mean weight (default 1e-3), set it to that floor and record assumption
  `hero-hand-weight-floored {original, used}`; never refuse silently.
- Max 6 live seats for a postflop root (`unsupported-players` above). Side pots and all-ins: an all-in seat (behind 0) stays live;
  a decision with no other actor is `no-decision`.
- `checkNode536` = checkNode for postflop roots: actor, street, pot, price, behind, committed (prior + street), board, hero item.
- Default abstraction for postflop roots is decided by measurement (package M reports exact vs compact cost/quality on the sample);
  until then `compact`.

Linked analysis (analyzer, package T): for a hero decision on street X with root street R(X): 
1. Stage 0: preflop-rooted study (6.4 translation, budget B0) -> ranges at the first decision of the next street via `--ranges` (or `--node`
   per seat), path = recorded preflop slots, board = flop cards.
2. Stage k: street-rooted study with those ranges (budget Bk) -> if X is this street: hero node + EV; else ranges at the next street's
   first decision through the recorded actions of this street, board + next card.
3. Every stage records: spec/state SHA-256, deals, time, memory, rows, range masses, uniform-fallback mass share of each seat's range
   (`rangeFallbackShare`), hero row status. The final result carries `linked:{stages:[...]}`, `rootStreet`, the assumptions of every
   stage, and the two fallback measures separately: range construction fallback and EV continuation fallback (`--ev` coverage).
4. A stage whose ranges have `rangeFallbackShare` above a threshold (default 0.25 for any seat) marks the result
   `insufficiently-trained` (shown with the reason, never as a recommendation) unless the user overrides with a labelled flag.

## 4. Quality, convergence and accuracy (package Q)
- Result classes: `exact` (closed form, or exact best response with gain 0 within 1e-9), `approximate` (trained, quality checks pass),
  `precomputed`, `insufficiently-trained`, `unsupported`.
- Quality checks of a native result: row found and trained (non-uniform), visits, seed stability (K independent seeds: action-frequency
  spread), budget stability (frequencies at budgets B and 2B), EV CI95, continuation fallback share, range fallback share, and, where
  tractable, `--gain exact-hu` (2 seats, postflop root, chip) exploitability in bb and % pot; multiway: `--gain sampled` one-decision
  deviation gain with CI (a lower bound, labelled as such). No GTO percentage.
- Reference games with independently known answers (each with a Python or JS closed-form check, no engine code): AKQ river (exists),
  plus at least: a clairvoyance river game (polar bettor vs bluff catcher, known bluff ratio and call frequency), a half-street game
  with continuous-range discretisation where the closed form is known, and an all-in/fold game checkable by enumeration (push/fold HU
  at a small stack vs exact equity enumeration).

## 5. Persistent strategy storage (package P)
`analysis/strategy-store.cjs`: content-addressed store in the user data dir (`<data>/strategy-store/`), configurable size limit (default
8 GiB) with least-recently-used eviction of states (never of the index); entry key = SHA-256 of canonical
`{specSha256, engineBuild, deals, actionStreams, batchDeals, trainingStreams, seeds}`; entry files: `state.bin` (or EMZ1 when the engine
has --compress), `entry.json` (key fields, stateSha256, bytes, created, engine, resultCompatibleWith, upstream keys for linked stages).
Load verifies SHA-256 and engine compatibility (2.4); a failed check deletes the entry and reports `cache-corrupt` / `cache-incompatible`.
Resume: a stored state with D1 deals is continued to D2 > D1 (mwcli 6th argument); the result is keyed as D2 and recorded as resumed.
Tests prove resumed == uninterrupted bit-for-bit for shared streams and for deal streams. Checkpointed training: chunks of C deals with
a state written after each chunk; an interrupted run resumes from the last complete chunk (verified equal to uninterrupted).
Import/export: a single `.emstore` folder bundle (entries + index + manifest with SHA-256) - import verifies everything.

## 6. Other packages (summary; details in the package prompts)
- UI (package U): Solver Analysis panel: engine list/selection/compatibility, budget/mode/threads, progress (deals done, time, memory,
  threads requested/used), pause (stop at a chunk boundary, keep checkpoint) / resume / cancel, load/save via the store, compare versions
  and budgets, export report; usable at 3840x2160 @125 %.
- Performance (package M): thread sweep 1,2,4,6,8,12,16,24 (here only <= 4 are meaningful; above is oversubscribed and labelled; the PC
  runs the full sweep), shared vs deal streams, throughput, CPU, memory, reproducibility; GPU equity benchmark CPU/CUDA/OpenCL with
  agreement checks (PC); budget ladder of the 62 refused cells.
- Endurance (package E): 1 h / 4 h / 8 h harness, Windows+Linux resource sampling (working set, private bytes, handles, children,
  temp files), fault injection; thresholds of 6.3/6.4 (memory growth rules) kept.
- Release (package R): workflows, display-driver cache with pinned SHA-256, Playwright on Windows, Python launcher exit 112,
  clean-machine check, packaging with path limits, PC launcher.

## 7. Addendum A (2026-12-12): heads-up postflop through the DCFR solver (binding)

Measured (5.35, this machine, generic core, 4 threads shared with other work): the heads-up flop spot Ks8d5h, pot 5.7 bb, stack 22.7 bb,
uniform 1176-combo ranges, flop bets 33/66/all-in, raises 3x/all-in, turn 66/all-in, river 75/all-in:
- MCCFR (mw engine, flop root): exact-hu exploitability compact 1.20 bb @200k, 0.94 @1M, 0.85 @4M deals (plateau ~15 % of the pot,
  the compact abstraction's limit); exact cards 4.64 @200k, 4.37 @1M (77 % of the pot; rows 7.3M, table 680 MiB).
- DCFR (legacy HU solver, solver.c, via the 5.35 host): 606,714 nodes, 2.57 GB, 0.72 % of the pot after 104 iterations (601 s), 0.494 % (double-precision check 0.4939 %) after 123 iterations (722 s); evidence <home>/work/em536/evidence/main/hu-flop-dcfr-535.md.
Decision: heads-up postflop decisions are solved by the DCFR solver; multiway postflop (3..6 live seats) by MCCFR flop/turn/river roots;
preflop by MCCFR preflop roots (6.4 method).

### 7.1 Solver 5.36: HU verbs in mwcli (package S2)
- `mwcli --hu-estimate cfg.json` -> `{"format":"eightmax-hu-estimate","stats":{...VT->stats...},"core":"avx2|sse|gen"}`.
- `mwcli --hu-solve cfg.json out.husol [target=<pct of pot, default 0.5>] [maxIter=<1..49000, default 1000>] [threads=<n>] [core=auto|avx2|sse|gen]
  [memoryMiB=<n>] [checkEvery=<k>]` -> solves (the host's run_iterations logic: exploitability checks spaced as the host does),
  saves the solution (VT->save, the cfg embedded), prints one JSON line `{"format":"eightmax-hu-solve","iterations","exploitabilityPct",
  "exploitabilityChips","targetReached","seconds","memMB","core","threads","stats",...}`; exit codes as mwcli (0 ok, 1 refused, 2 usage,
  4 save failed). Never time-limited: maxIter and target only (deterministic for a fixed core and thread count - measure and document whether
  the thread count changes the bytes).
- `mwcli --hu-node out.husol request.json` (`{"path":[...]}`, action indices as /api/node, chance cards as /api/node expects) -> the /api/node
  JSON (strategy per combo, action EVs, equity, ranges/reach as the host returns them).
- `mwcli --hu-check64 out.husol` -> the /api/check64 JSON (double-precision exploitability of the stored strategy).
- `--capabilities` gains `"huSolver":{"verbs":["--hu-estimate","--hu-solve","--hu-node","--hu-check64"],"cores":[...],"maxIter":49000,
  "rangeWeights":true,"rake":true,"icm":"tables"}`. The Workbench uses the HU route only when this capability is present (5.35: refused
  `engine-feature-missing`, never approximated by MCCFR silently - the analyzer may then use the MCCFR postflop route, labelled).

### 7.2 Workbench routing (package T)
- `route = preflop-mccfr` for preflop decisions; `hu-dcfr` for postflop decisions with 2 live seats (needs huSolver); `mw-mccfr-postflop`
  for postflop decisions with 3..6 live seats; > 6 live postflop -> `unsupported-players`.
- Linked chain: preflop MCCFR stage -> ranges at the flop (`--ranges` / `--node`) -> for HU: DCFR rooted at the decision's street with
  ranges propagated through earlier postflop streets (a flop DCFR stage gives each combo's strategy along the recorded flop actions:
  turn-root ranges = flop-root weights x product of the combo's action probabilities; same for the river); for multiway: MCCFR
  street-rooted stages chained with `--ranges`.
- HU cfg (cfg.c format): `board`, `pot` (bb, everything in the middle incl. dead money and antes), `stack` = effective remaining stack (bb),
  `ranges` [OOP, IP] 1326 weights (OOP = the first to act postflop), `sizes.bet/raise` [[flop OOP, flop IP], [turn..], [river..]] as strings
  ("33,66,a", "3x,a"), `maxBets`, recorded sizes added exactly (a recorded bet as % of pot, a recorded raise as a multiple), rake per cash
  rules, `gpu:0` unless the user selects GPU. Assumptions recorded (effective stack, sizes added, ranges source).
- Quality of an HU result: `exploitabilityPct` of the stored strategy (and `--hu-check64` double-precision figure) is an EXACT measurement
  of this abstraction (bet-size tree) - label: "exploitability within the solved bet-size tree"; not a GTO claim for the real game.
