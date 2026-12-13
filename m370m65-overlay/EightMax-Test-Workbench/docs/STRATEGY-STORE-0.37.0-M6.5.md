# 0.37.0 Milestone 6.5 - persistent strategy store and checkpointed training (package P)

Design section 5 and the reuse rule 2.4. Offline replay analysis only: gameplay, capture, input, the simulator and the desktop host never
use these modules, and native decision execution stays off. Stored states are engine outputs for the configured abstraction and budget,
never a game-theory-optimal claim (`gtoClaim: false`, `accuracyVerified: false`).

| File | What |
|---|---|
| `analysis/strategy-store.cjs` | the content-addressed store, bundles, the linked-analyzer hook `analysisHook(store)` |
| `analysis/training-runner.cjs` | chunked (checkpointed) training: progress, pause, resume, cancel, interrupted recovery |
| `tools/strategy-store-0370m65.cjs` | CLI: list, verify, export, import, prune, limits, runs, resume, discard |
| `analysis/linked-analyzer.cjs` | +18 lines: the optional hook `opts.store` (package T's module; the change is kept minimal) |
| `tests/strategy-store-0370m65.test.cjs` | fake-engine and real-engine tests |
| `tests/fixtures/m65/fake-train-mwcli.cjs`, `store-run-child.cjs`, `store-cli-child.cjs`, `store/*.spec.json` | test fixtures (the fake is not a solver; `store-cli-child.cjs` runs the CLI with the fake engine for the real-signal tests) |

The older browser module `src/strategy-store.js` (precomputed chart library, Milestone 3.x) is unrelated and unchanged.

Nothing here starts a process. Every training is one mwcli run through `engine.bridge()` -> `analysis/mwcli-bridge.cjs` (no shell,
timeout, the whole process tree is killed on cancel). `tests/strategy-store-0370m65.test.cjs` checks this for the three new files.
The fix pass added one opt-in bridge option, `ownProcessGroup` (section 3): POSIX only, default off, so every other caller of the bridge
is unchanged.

## 1. Store layout

Location: `<data>/strategy-store/`. The data dir is found as the engine manager finds it: option `dataDir`, env `EIGHTMAX_WB_DATA`,
`%LOCALAPPDATA%\EightMax-Test-Workbench`, `$XDG_DATA_HOME/EightMax-Test-Workbench`, `~/.local/share/EightMax-Test-Workbench`. A store
inside the application folder is refused (`store-data-dir-refused`). On POSIX the folders are created with mode 0700, and a store that
belongs to another user or that the group or others can write is refused.

```
STORE.json                 {"format":"eightmax-strategy-store","version":1,"limits":{"maxBytes":8589934592,"maxEntries":1000}}
index.json                 summary of entries/ (key fields, bytes, created, lastUsed, useSeq); rebuilt from entries/ when missing or invalid
entries/<key>/state.bin    the mwcli state, raw
entries/<key>/spec.json    the spec text exactly as it was trained (used to check the key and to resume)
entries/<key>/entry.json   format, version, key, keyFields, stateSha256, stateBytes, specTextSha256, created, engine {engineId, engineVersion,
                           build, label, identityVerified, programSha256, manifestSha256}, resultCompatibleWith, origin (trained),
                           resumed {fromKey, fromDeals} | null, chunks {size, count, sessions, chunks[]} | null, upstream [keys], train {...}
                           (written by the machine that TRAINED the state; an import keeps it byte for byte)
entries/<key>/imported.json only for imported entries: {format eightmax-strategy-store-import, key, importedAt, bundleManifestSha256,
                           entryJsonSha256 (binds it to entry.json), sourceOrigin, sourceEngine, identityVerifiedHere: false}
leases/<key>/<pid>-<n>-<r> the entry is in use; text {pid, start}. A lease whose process has ended, or whose pid now names another process
                           (Linux: start identity = boot id + /proc/<pid>/stat start time), is ignored and removed
runs/<runId>/              checkpointed trainings (section 3); never evicted
tmp/, trash/               staging (an entry is renamed into entries/ only when complete) and deletion (renamed out first, then removed)
index.lock                 the index lock {pid, start, nonce}. It is written to a temp file and hard-linked into place, so it is never seen
                           half written (no hard links: O_EXCL, and an unreadable lock counts as held until it is 30 s old). It is
                           taken over only when its holder has ended (pid + start identity; where no start identity can be read, also
                           when it is older than 300 s); a live holder is never taken over: waiters give up after 15 s with
                           store-locked. Takeover renames the stale lock away and checks it renamed the lock it judged; unlock removes
                           only its own lock (nonce)
```

**Key** = SHA-256 of the canonical (sorted-key) JSON of exactly
`{specSha256, engineBuild, deals, actionStreams, batchDeals, trainingStreams, seeds}`:
- `specSha256`: SHA-256 of the canonical JSON of the parsed spec, so key order and white space do not matter but every value does. The spec
  holds the abstraction, the menus and, for postflop roots, the ranges. Derived ranges are therefore pinned by `specSha256` (design 2.4
  "identical upstream inputs"), and linked stages also record the keys of their upstream stages (`upstream`).
- `deals`: the deals TRAINED (`ceil(deals / batchDeals) x batchDeals`, the count mwcli reports as `trainingDeals`).
- `actionStreams` `shared`|`deal`, `batchDeals` (1 by default), `trainingStreams` `default`|`philox64`.
- `seeds`: `{actionSeed, rng, actionRng, trainingSeed}` from the spec (`state.rng`, `state.actionRng`), `null` where the spec has none.

The thread count is not part of the key: the state bytes do not depend on it. With shared action streams mwcli trains on ONE thread
whatever is requested, so the thread count cannot change anything there (the real-engine "2-thread" variant used 1 thread for both
shared-stream cases: a trivial check, labelled `threadCheck: trivial` in the evidence). With deal streams the resumed chunks really used 2
threads and gave the same bytes as 1 thread (checked, and the test now asserts that 2 threads were used; section 8).

**Encoding**: `state.bin` is stored raw (`encoding: "raw"`). The design allows EMZ1 when the engine has `--compress`, but the bridge has no
`--compress` verb, and adding one would change `analysis/mwcli-bridge.cjs` in this round. This is NOT implemented (open item).

## 2. Load, compatibility, corruption, limits

- `get(key, {engine})` reads `entry.json`, recomputes the key from its key fields and from `spec.json`, checks `spec.json` against
  `specTextSha256` and the size of `state.bin`, checks `imported.json` when present, and computes the full SHA-256 of `state.bin`. Any
  failure: the entry is deleted and the answer is `cache-corrupt`. An entry with a live lease (another process OR this one) is not deleted
  (`removed: false`, the answer says so); it is removed by the first check after the last lease ends. `put` over such an entry is refused
  with `cache-in-use`. The answer of a good load carries `origin` (trained | imported).
- Compatibility (2.4): the entry's `engineBuild` must equal the engine's build or be listed in its `resultCompatibleWith`. Otherwise the
  answer is `cache-incompatible`, and the entry is deleted (design 5: "a failed check deletes the entry"). An entry of another store
  version is also `cache-incompatible`. Lookups by spec (`lookup`, `findResumable`, the analyzer hook) only try builds the engine can
  reuse, so they never meet, and never delete, an entry of a foreign build. Only an explicit load by key can do that.
- `put` accepts states only from an engine with `identityVerified: true` (`cache-engine-unverified`). For a key that already exists, the
  same bytes count as the same entry (`existed: true`). Other bytes are refused as `cache-conflict` (a determinism failure), and the stored
  entry is kept.
- Limits: `maxBytes` (default 8 GiB) and `maxEntries` (default 1000). They are stored in `STORE.json` and set with `setLimits` / CLI
  `limits`; `createStore({maxBytes, maxEntries})` overrides them for one store object. After each put / import, the entries used least
  recently (by `useSeq`) are evicted. The index, entries in use (leases) and the entry just written are never evicted. When only entries in
  use remain, `overLimit: true` is reported.
- `verify()` checks every entry fully, removes failures, adds folders missing from the index (and drops index rows without a folder), and
  sweeps `tmp/` and `trash/` leftovers of processes that have ended.
- `prune({keys, incompatibleWith: [engines], maxBytes, maxEntries})` removes the named entries, then the entries that no listed engine can
  reuse (invalidation of incompatible entries), then the least recently used entries above the limits.

## 3. Checkpointed training (`analysis/training-runner.cjs`)

`createRunner({store}).start({engine, specText, deals, chunkDeals, threads, memMiB, timeoutMs, fromEntry, upstream, onProgress})` returns
a handle `{runId, done, pause(), cancel(), status()}`.
- Chunks have C deals, each one mwcli run `spec C threads out memMiB [checkpoint]`. C must be a multiple of `batchDeals` and at least 1000
  (the bridge minimum). A last remainder below 1000 joins the chunk before it.
- After each chunk, the state is moved next to `run.json`, synced and hashed (it must equal the bridge's SHA-256). `run.json` then names it
  (atomic rename), and only then is the older checkpoint removed. `run.json` therefore always names one complete checkpoint.
- Progress events: `start`, `chunk-start`, `heartbeat` (option `heartbeatMs`), `chunk`, `paused`, `completed`, `cancelled`, `failed`. Each
  carries `dealsDone`, `dealsTarget`, `chunkIndex`, `chunkCount`, `elapsedMs` (over all sessions), `sessionMs`, `dealsPerSecond`, `memMiB` (the
  memory argument), `peakRssMiB` (mwcli `processPeakRssMiB` of the last chunk), `threadsRequested`, `threadsUsed` (as mwcli reports),
  `stateSha256` and `stateBytes`.
- `pause()`: the running chunk finishes and the next one does not start. Status `paused`, the checkpoint is kept, no child is left.
  mwcli is started in its OWN process group (bridge option `ownProcessGroup`, POSIX), so a terminal Ctrl+C (SIGINT to the foreground
  process group) reaches only the Workbench process; the bridge kills the child when that process exits (`exit` handler).
- `stop()`: kills the running chunk now and keeps the last complete checkpoint: status `paused`, `run.json` `lostChunks[]` records the
  discarded chunk, resume repeats it. A chunk that ends early while a pause is pending (Windows: a console Ctrl+C reaches `mwcli.exe` too,
  as the bridge change is POSIX only) is handled the same way, so it never leaves the run `failed`.
- `cancel()`: aborts the bridge run, so the child process tree is killed at once, and the run folder (checkpoint, partial chunk output, work
  dirs) is removed. Nothing is stored.
- A failed chunk (mwcli error, wrong deal count, hash mismatch) gives status `failed` and keeps the last checkpoint.
- `resume(runId, {engine})` continues a `paused`, `failed` or `interrupted` run. A run is `interrupted` when its status is `running` but its
  owner process has ended (owner = {pid, start identity, token}: a pid that now names another process does not keep it `running`). Before continuing, every file that `run.json` does not name (the killed chunk's work dir and partial state) is
  removed, the checkpoint SHA-256 is checked (`run-checkpoint-corrupt` otherwise: a run is never silently restarted), and the engine
  must be able to reuse the run's build. A run that is running in a live process is refused (`run-active`).
- On completion, the final state is MOVED into the store, keyed by the total deals, with `chunks` and, when the run began from a stored
  entry, `resumed {fromKey, fromDeals}`. The run folder is then removed.
- Resume to a larger budget: `start({fromEntry: key})` (or `'auto'`: the stored state with the most deals below the target) copies the
  entry's state as the first checkpoint and trains the rest.

## 4. Bundles (`.emstore`)

`exportBundle(OUT.emstore, {keys})` verifies every entry, then writes a new folder:
`MANIFEST.json` `{format: "eightmax-strategy-store-bundle", version 1, entries [{key, deals, engineBuild, stateSha256}], files [{path, sha256, bytes}]}`,
`MANIFEST.json.sha256` (`<sha>  MANIFEST.json`), `index.json`, and `entries/<key>/{state.bin, spec.json, entry.json}`.
`importBundle(B, {engine, all})` verifies EVERYTHING before anything is copied:
- the manifest hash and format;
- every listed file (size and SHA-256);
- no file that is not listed, and no link;
- only the expected paths;
- every entry's key, spec hash and state hash;
- the agreement of the manifest with each entry.

Any problem refuses the whole bundle (`bundle-invalid`, with a problem list). With an engine, entries it cannot reuse are skipped
(`cache-incompatible`) unless `all`. Each copy is checked again in `tmp/` before it is renamed into `entries/`.
Provenance: `entry.json` is copied byte for byte, so its `engine` record (including `identityVerified`) describes the PRODUCING machine.
The import writes `imported.json` beside it (section 1), which survives an index rebuild and is part of the entry check; `list`, `get`
and the analyzer hook report `origin: imported`. `imported.json` is not exported again (a bundle holds only state.bin, spec.json,
entry.json); re-importing that bundle writes a new one. Deleting `imported.json` by hand makes the entry read as trained again: the
store protects against corruption and mistakes, not against the local user.

## 5. Linked analysis hook (`opts.store`)

`analysis/linked-analyzer.cjs` takes `opts.store` (or `cfg.store`): an object `{get(q), put(q)}` that works by key fields,
e.g. `SS.analysisHook(SS.createStore({}))`. In `trainMW` (the MCCFR stages):
1. `get({specText, deals, engine})`:
   - `exact`: the stored state is used and no training runs; the stage record keeps the properties of the STATE (state SHA-256, bytes,
     deals, iterations, rows, states, table MiB). Run figures of this analysis (`measurements.wallSeconds`, `peakRssMiB`, `threadsUsed`)
     are null, `measurements.threadsRequested` is the request; the stored training's own figures are in `measurements.store.stored`;
   - `resumable`: mwcli continues the stored state by the missing deals;
   - otherwise the stage is trained as before.
2. `put(...)` stores a trained or resumed state (COPIED: the analyzer keeps its own file) with the upstream stage keys. A resumed training
   that does not reach the deals asked stops the analysis (`cache-deals-mismatch`).
3. `stage.measurements.store = {hit: exact|resumed|trained, key, fromKey, fromDeals, putCode, lookupCode, origin (trained|imported),
   entryBuild (the build that produced the stored state: 5.35 states used by 5.36 are visible), stored {threadsRequested, threadsUsed,
   wallSeconds, peakRssMiB, created, importedAt}}`. `measurements` is excluded from the stable result hash.
   Fix pass (finding P-7): the MCCFR stage thread count moved from the stage record (stable) to `stage.measurements.threadsUsed` /
   `threadsRequested`, as in the 6.4 analyzer (`resources.threadsUsed`, volatile): the thread count does not change the state bytes, and
   in the record it made the stable result depend on what the store held. The real-engine test now edits the stored entries to say "2
   threads" and still gets the identical stable result; an imported store gives it too (with `origin: imported`).
4. Leases are released when the analysis ends.

Not stored: DCFR solutions (`--hu-solve`) and preflop decisions on the 6.4 path, which keeps its own state cache. Without `opts.store` the
analyzer behaves exactly as before.

## 6. CLI

```
node tools/strategy-store-0370m65.cjs list | verify [KEY..] | export OUT.emstore [--keys K,K] | import B.emstore [--all]
     | prune [--max-bytes N] [--max-entries N] [--incompatible] [--key K].. | limits [--max-bytes N] [--max-entries N] | runs
     | resume RUNID [--threads N] [--mem MiB] | resume --entry KEY --deals D [--chunk C] [--threads N] [--mem MiB] | discard RUNID
     [--store DIR | --data-dir DIR] [--engine ID] [--json]
```
Exit codes: 0 ok, 1 refused or a check failed, 2 usage, 3 no usable engine. `resume` gets its engine from the engine manager (the current
engine, or `--engine ID`). Signals during `resume` (POSIX; tested with real signals to the whole process group, also under `timeout`):
- Ctrl+C (SIGINT): pause at the next chunk boundary; the running chunk finishes; exit 0, `paused: D/T deals (resume RUNID)`.
- Ctrl+C again more than 1 s later, SIGTERM or SIGHUP: stop now; the running chunk is discarded, the last checkpoint kept (paused).
  A second SIGINT within 1 s counts as the same Ctrl+C (`timeout` passes a Ctrl+C on to its child as a second SIGINT).
- SIGKILL of the Workbench process: mwcli (own process group) runs on until its chunk ends; the run reads `interrupted` and resume sweeps
  the partial output. Windows: the process-group change is not applied and nothing here was run on Windows (NOT RUN): a console Ctrl+C
  reaches mwcli.exe too, the chunk ends early, and the run is paused at the last checkpoint (the stop path above). No `.cmd` launcher was added (the 6.5 isolation test
allows only `ENGINES.cmd`; a launcher belongs to packages U and R).

## 7. Test results (this machine, Linux)

See section 8.

## 8. Results (fix pass, 2026-12-12; every figure from the files named)

Engines: 5.36 Linux mwcli copied to the package scratch dir (`bin/mwcli536`, SHA-256 `8f45f9d3d63ff4ed90814a335311ed313f808e53c0e6088a03c04c1834846e8c`,
build `ef359583d4288fdc`); 5.35 Linux mwcli SHA-256 `28c32ebe...666e58`, build `2e68f567199245a4`. Earlier evidence of the first commit
was made with 5.36 build `683c99a5df15e7a1` (same hashes).

| Check | Result | Evidence |
|---|---|---|
| `tests/strategy-store-0370m65.test.cjs` with both real engines | 25 tests, 25 PASS, 0 FAIL, 0 SKIPPED | `evidence/0.37.0-m65/store-tests-P-real-linux.log` (produced by the committed test file) |
| same file without engines | 20 PASS, 5 SKIPPED (the real-engine tests) | full-suite run below |
| saved state bytes, resumed / chunked / paused / store-resumed / 2-thread == uninterrupted | identical; `notIdentical` empty for all 3 cases | `evidence/0.37.0-m65/store-equality-P-linux-536.json` |
|  shared, default stream, 30000 deals | `7e549234008895b5...`; 2-thread variant trivial (1 thread used) | same |
|  shared, philox64, 30000 deals | `cf3146657eeb737f...`; 2-thread variant trivial (1 thread used) | same |
|  deal streams batch 8, 24000 deals | `fca90b26af09757f...`; 2 threads really used | same |
| interrupted (process killed after 40000 of 160000 deals) + recovered == uninterrupted | `a7b2224a369db212...` both | same |
| cross-build: 5.35 entry reused by 5.36, 5.36 entry refused by 5.35, 5.35 chunk + 5.36 chunks == 5.35 one run | yes, `cache-incompatible`, `fca90b26...` | same |
| linked analysis with the store: exact, exact; resumed 20000 -> 40000 == fresh (`5e3d824749a0af45...`); stable result identical, also with edited stored thread figures and from an imported store | PASS | same + log |
| real Ctrl+C with the real 5.36 (CLI `resume --entry`, 8000 -> 808000 deals, chunks of 400000, SIGINT to the process group at 4 s; plain and under `timeout`) | paused at 408000 after the running chunk finished, exit 0, no mwcli left, checkpoint kept | `evidence/0.37.0-m65/store-ctrl-c-P-real-linux.txt` |
| full Workbench suite | see the fix-pass commit message / package report: no new failure compared with 72cd5ee | scratch logs named there |

NOT RUN: anything on Windows (the `%LOCALAPPDATA%` data dir, taskkill tree kill, directory renames with open files, the console Ctrl+C
path, start identities: on Windows leases and owners are judged by pid only); EMZ1 compression of stored states (not implemented, section 1);
a second machine importing a bundle (imports were tested between stores on this machine).
