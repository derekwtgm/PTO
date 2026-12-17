# 0.37.0 Milestone 6.6 - strategy store: incremental training, crash recovery, compare; heads-up cfg export (package P)

Design section 8.4 of the Milestone 6.6 design. Additions to the Milestone 6.5 store (`docs/STRATEGY-STORE-0.37.0-M6.5.md`, still valid
for everything not named here). Offline replay analysis only; no figure below is a GTO-accuracy figure.

## 1. Incremental training and training history

- A stored strategy is continued with more deals when the engine loads state (`capabilities.train`; otherwise the run is refused with
  `engine-feature-missing`, never silently retrained from zero). Continuing is the 6.5 path (`training-runner` `fromEntry` / the linked
  analysis hook): the new entry is a NEW key (more deals), the parent entry stays.
- Every entry written by 6.6 carries `history`: one segment per training session and engine build,
  `{fromDeals, toDeals, engineBuild, engineVersion, engineId, kind: trained | continued, ...}`. A continued entry starts with its
  parent's history; a 6.5 parent (no history) becomes one segment labelled with a note (its build is the parent's key build).
  `parentStateSha256` names the parent state (`resumed` keeps its 6.5 shape `{fromKey, fromDeals}`).
- `mixedBuilds: true` when the segments name more than one build.
- `checkEntryDir` validates the history when present (contiguous, ascending, ends at the key's deals, builds are 16-hex ids); a broken
  history makes the entry corrupt (refused, as any other corruption).
- Review fix (finding 9): a structurally valid history must also agree with the rest of `entry.json` (`historyConsistency`): the
  last segment's build is the key build, `mixedBuilds` is true exactly when the segments name more than one build, and every recorded
  chunk (`chunks.chunks[]` with `engineBuild`) lies in a segment of its own build. A mismatch makes the entry corrupt. So a hand-edited
  history that drops a foreign build is caught by its chunks or its key build. Limit: `entry.json` itself is still not covered by a
  hash. An entry whose history, `mixedBuilds` and chunks were ALL rewritten consistently is not detected (as in 6.5 for every other
  `entry.json` field). The state SHA-256 still protects the state bytes.

## 2. Mixed builds (design 2.4 rule)

- A build is reusable by an engine when it is the engine's own build or listed in the engine's `resultCompatibleWith`.
- An entry is reusable only when EVERY history build is reusable (`entryReusable`, used by get, lookup, findResumable, verify, prune
  and import). `put` refuses `cache-mixed-builds` when a segment build is not reusable by the writing engine.
- `get` removes an incompatible entry only when its KEY build is not reusable (6.5 rule); an entry refused only because of an older
  history build is refused but kept (another engine may still use it). `verify({engine})` applies the same rule (review fix, finding 8):
  such an intact entry is listed in `kept` with code `cache-incompatible` and stays on disk. A key build the engine cannot reuse is still
  removed. `prune --incompatible` is different on purpose: it is the explicit request to remove the entries that none of the named
  engines can reuse, with every history build counting.
- A checkpointed run resumed by another build: refused with `run-engine-incompatible` (with the list of builds) unless every build of
  the run is reusable by the resuming engine. 5.37 (`resultCompatibleWith` 7f8469d8a33cab7f, 2e68f567199245a4) may continue a 5.36
  run; 5.36 may not continue a 5.37 run.

## 3. Checkpoints and crash recovery

Unchanged commit order of 6.5 (mwcli writes into `work/`, the file is moved to `<checkpoint>.tmp`, renamed, `run.json` is written
atomically and names the ONLY trusted checkpoint, the older checkpoint is removed). A run whose owner process is gone is
`interrupted`; resume sweeps every file `run.json` does not name and verifies the named checkpoint's SHA-256 before loading it. Chunks
now record the engine build. Tested at every step of that order (`tests/strategy-store-0370m66.test.cjs`, "crash recovery"): output
left in `work/`, a `.tmp` before the rename, a COMPLETE later checkpoint `run.json` does not name, `run.json` updated with the older
checkpoint still present, a torn `run.json` temporary file; each resumes from the named checkpoint and ends equal to the uninterrupted
run; a checkpoint that does not hash as `run.json` says is refused (`checkpoint` code). These use the FAKE engine (a hash chain, not a
solver); the REAL kill is in section 5.

## 4. verify / export / import / prune / compare (API + CLI)

- API: `store.verify`, `export`, `import`, `prune` (6.5, now judging every history build), `store.compare(a, b, {engine})` (new,
  read-only peek: key fields of both, the fields that differ, histories, mixedBuilds, reusable by the engine, `relation`:
  `same-state`, `a-is-intermediate-of-b`, `b-is-intermediate-of-a` (the state SHA-256 is recorded in the other's chunks or parent),
  `unrelated`).
- CLI `tools/strategy-store-0370m65.cjs`: new verbs `show KEY` (the entry with its history) and `compare KEY_A KEY_B [--engine ...]`
  (exit 0 when both entries verify, 1 otherwise); `list` shows the segments and builds ("no history (6.5 entry)" for 6.5 entries).
- Service `POST store/compare` and the strategy database page use the same API (rows "Training history" and "Relation").

## 5. Proofs (resume == uninterrupted), every figure from the file named

Linux, this machine, 2026-12-16, 1 thread, 1024 MiB (crash: 512 MiB), plus one resume with 2 threads per case. Evidence
`evidence/0.37.0-m66/store/store-resume-linux-536-537.json` (written by the test through `EIGHTMAX_M66_STORE_EVIDENCE`), TAP
`evidence/0.37.0-m66/store/real-linux.tap` (both test files, run again in the review fix pass): tests 21, pass 20, fail 0, cancelled 0,
skipped 1 (the Windows test, not a pass). The REAL tests are "M6.6 P REAL 5.36", "REAL 5.37", "REAL 5.36 + 5.37" and "hu-cfg-export REAL
5.36". The hu-cfg-export test ran with only `EIGHTMAX_M65_MWCLI` set: it now computes `EIGHTMAX_M65_MWCLI_SHA256` itself (finding 4).
The first pass of package P committed a run with the same hashes. That run's file was replaced by this one, so the claim rests on the
current file only.

Engines: 5.36 build 7f8469d8a33cab7f (program SHA-256 66869303...3a34); 5.37 build 7f6da16c6019e6a4 (program SHA-256
f2ba4d20...9c26ec3). Each engine row of the evidence carries `provenance`, a statement given by the runner (env
`EIGHTMAX_M66_PROVENANCE_<build>`; NOT measured). For 5.37 it reads "LOCAL build of the EightMax 5.37 work tree ... with an uncommitted
change of the solver package in progress; not a committed 5.37 build". `resultCompatibleWithBasis` says that the compatibility list
is the engine's claim, which the test uses but does not prove. **The mixed-build acceptance (5.36 -> 5.37) is PROVISIONAL** (review
finding 5). It rests on the 5.37 program's claim to list 7f8469d8a33cab7f in `resultCompatibleWith`, and design 8.1 allows that claim
only once package T's compatibility suite proves it. It stays provisional until the CI draft (section 7) repeats it with a committed
5.37 build. The equal state bytes themselves are measured.
Package I (integration of the final 5.37 build): the 5.37 program of this evidence (SHA-256 `f2ba4d20...6ec3`) is the program of the
final 5.37 build `7f6da16c6019e6a4`; that build id is the source fingerprint (`source/tools/fingerprint.js`, checked by `build.sh` when
it compiles) of em537 `0ec2342` and of PTO eightmax-5.37 `fe4726e7` (recomputed from both commits by package I). The provenance
statement above was written before that commit and is left as recorded; the CI repetition of section 7 is still open.

| spec (fixture) | deals / chunk | uninterrupted state SHA-256 (prefix) | chunked | paused + resumed | store-continued | resumed with 2 threads | builds |
| --- | --- | --- | --- | --- | --- | --- | --- |
| preflop-shared (`tests/fixtures/m66/store/`) | 30000 / 10000 | e5763766cd6c135e | equal | equal | equal | equal (trivial: 1 thread used) | 5.36, 5.37 |
| river-hu (`tests/fixtures/m65/store/`) | 30000 / 10000 | 7e549234008895b5 | equal | equal | equal | equal (trivial: 1 thread used) | 5.36, 5.37 |
| river-hu-philox64 | 30000 / 10000 | cf3146657eeb737f | equal | equal | equal | equal (trivial: 1 thread used) | 5.36, 5.37 |
| deal-stream-b8 | 24000 / 8000 | fca90b26af09757f | equal | equal | equal | equal (2 threads used) | 5.36, 5.37 |

Resumed with 2 threads (review finding 12): the run is paused after chunk 1 (1 thread) and resumed with `threads: 2`. As in 6.5 (P-5),
the check is meaningful only where mwcli really used 2 threads, which is the deal streams (`threadsUsedAfterResume` 2). The shared action
streams train on one thread, so for them it is labelled trivial (`threadCheck` in the evidence).

- Killed during training (process tree killed after the 100000-deal checkpoint of a 400000-deal run, preflop-shared, 0 processes
  left), resumed: state 93b8e09fc9166efe... == uninterrupted, for 5.36 and for 5.37.
- 5.36 run continued by 5.37 (preflop-shared 10000 + 20000, deal-stream-b8 8000 + 16000): state equal to the 5.36 uninterrupted
  state, entry history [5.36 segment, 5.37 segment], `mixedBuilds` true; 5.36 resuming a 5.37 run: refused `run-engine-incompatible`.
- 5.36 and 5.37 give the same state bytes for every case above.
- 5.1 CLI (`native/mwcli.exe`, build 7d08acc7eb4577ee, SHA-256 b3e675bf...2f72) under Wine 9.0:
  `evidence/0.37.0-m66/store/store-resume-wine-51-functional.json`: preflop-shared 2000 + 4000 resumed == 6000 uninterrupted
  (76f95359...), 10000 + 20000 == 30000 (e5763766..., the same bytes as 5.36 / 5.37). This is FUNCTIONAL evidence under Wine (6.5
  design 0.2), NOT a Windows result. It is written by `tests/fixtures/m66/store/wine51-resume-check.cjs`, now in the tree (review finding 6; the
  first pass used a scratch helper). It was regenerated with that tool:
  `node tests/fixtures/m66/store/wine51-resume-check.cjs --work <scratch>/w51 --wineprefix <scratch>/wine2 --out <that file>`.
- Windows (bundled 5.36, 5.35, 5.1 rollback through the engine manager): the test "M6.6 P REAL Windows" runs only on win32, inside the
  full unit suite of the Windows CI job. NOT RUN here.

## 6. Heads-up cfg export (`tools/hu-cfg-export-0370m66.cjs`)

Writes the EXACT heads-up DCFR cfg the analyzer sends to `mwcli --hu-solve` for given coverage cells (default: the 16 cells the B0 run
refused with `hu-memory`), so that the 5.37 solver CI job can estimate and solve them. Header of the tool: method, checks, options.

- Input rows: `tests/fixtures/m66/b0-hu-memory-refused-16.jsonl`, the 16 rows copied byte for byte from the B0 file
  `m66-bench/b0/cov134-m65.jsonl` (PTO branch, commit f8004bb2, SHA-256 011b169a...5d68f).
- Method: every cell is analysed again by the linked analyzer with the coverage tool's own options (`analyzeOptionsOf`, extracted
  from `tools/solver-coverage-0370m65.cjs` without changing the options); the bridge intercepts `--hu-solve`, keeps the cfg bytes and
  does not start the solve. Only the FIRST heads-up stage has a cfg without a solve; all 16 refusals are at that stage (flop).
- Checks per cell: record, stage, upstream-state (preflop state SHA-256 == the B0 row), estimate (`--hu-estimate` memMB == the B0
  row; only with the B0 build).
- Output (committed, every file < 5 MB, 844 KiB in all): `evidence/0.37.0-m66/hu-cfgs/index.json`, `cfgs/` (16 files),
  `SHA256SUMS.txt`. Run with 5.36 (7f8469d8a33cab7f) and `--estimate-with 5.37=<the local 5.37 program>`: "RESULT: PASS heads-up cfg
  export: 16 of 16 cells PASS, 16 distinct cfgs" (`evidence/0.37.0-m66/hu-cfgs-run-stdout.txt`, 2026-12-16). The per-cell
  `wallSeconds` in `index.json` sum to 544.8 s. That sum leaves out the matrix load and the start; no file records the whole wall time
  (the first pass gave "9 min 22 s" without a file, which is withdrawn). 5.37 estimates (default layout) equal the B0 / 5.36 estimates in
  all 16 cells: 6819.2 to 22668.7 MiB. Reproducibility (review finding 7): `evidence/0.37.0-m66/hu-cfgs-earlier-run-index.json` is the
  index of an earlier run of the same 16 cells (created 2026-12-16T11:14:48Z, before the final store changes). The record
  `evidence/0.37.0-m66/hu-cfgs-repro-0370m66.json` compares the two indexes; it was written by `tools/hu-cfg-compare-0370m66.cjs` and
  is re-checked by `tests/store-proof-ci-0370m66.test.cjs`. It finds 16 of 16 cells with the same cfg SHA-256, verdict, check statuses
  and 5.37 estimates. Wall times and the timeouts derived from them are not compared. The test "hu-cfg-export REAL 5.36" exports one
  cell again and compares its bytes with the evidence.
- For the solver CI job (EightMax 5.37 `.github/workflows/hu-memory-537.yml`, input `cell_cfgs`): it unzips into one folder and
  `rss-537.cjs --cfgdir` reads the `*.json` files directly in it, so the zip must hold the 16 files at its root:
  `cd evidence/0.37.0-m66/hu-cfgs/cfgs && zip ../hu-cells-16.zip *.json`, host the zip, pass its URL. Package P does not host it (no
  push). Later: the cells job ran as `.github/workflows/eightmax-5.37-hu-cells.yml`, with the 16 cfgs committed in the solver
  repository as `hu-cells-537/` (SHA256SUMS.txt 16 OK in the job), runs 49851343674 and 49859825018 (EightMax 5.37 records
  HU-CELLS-5.37-ROUND-1.md and -2.md, 16 GB runner, limit 8192 MiB, 30 iterations, a memory measurement and not a quality result):
  2 cells measured (one solved by 5.36 and 5.37, compact layout saving 245.9 MiB with identical solutions; one solved only by the
  5.37 compact layout, peak 8086.1 MiB), 14 NOT RUN (compact estimate 8722.7 to 21863.9 MiB, above 8192).

## 7. CI

`ci-drafts/m66-store-proof.yml` (DRAFT, not run): Linux job with the committed 5.36 release program and 5.37 compiled from an exact
commit; runs `tests/strategy-store-0370m66.test.cjs` and `tests/hu-cfg-export-0370m66.test.cjs`; a required real test that fails, is
skipped or is missing fails the job (`tools/bench-ci-0370m66.cjs tap-summary --require`). Windows: the Windows test runs in the full
unit suite of the Windows job.

Review fixes in the draft:
- Finding 1: the judge step runs under `set -euo pipefail` and writes the summary with `>` (no `| tee`). Before, the step returned
  tee's exit code 0, so the job stayed green on a failed or skipped required test. The same defect in `ci-drafts/m66-q537.yml` (package
  Q/H draft) is fixed the same way. `tests/store-proof-ci-0370m66.test.cjs` checks every tap-summary step of every draft.
- Finding 2: `evidence/0.37.0-m66/hu-cfgs` (the hu-cfg tests read it) is in `PACK_PATHS` of `tools/bench-ci-0370m66.cjs`. The tree
  archive of the job must be packed again from a commit that has it. A test now checks that every evidence folder read by a CI-run test
  (this draft's tests and every request's `realTests`) is packed.
- Finding 11: a `push` job copies the results to the new branch `m66-0370-results/<run id>-store-proof`, as m66-bench and m66-q537 do.
  The 14-day artifact stays.

## 8. Open items

- Windows proofs (5.36, 5.35, 5.1 rollback): NOT RUN until the Windows job runs.
- 5.37 proofs used a local work-tree build (7f6da16c6019e6a4); CI should repeat them with the committed 5.37 build. Until then the
  5.36 -> 5.37 mixed-build acceptance is provisional (section 5).
- `entry.json` is not hashed: a consistent rewrite of history, `mixedBuilds` and chunks is not detected (section 1).
- The store keeps MCCFR training states; heads-up DCFR solutions are not stored (the 5.37 heads-up checkpoint format is not used).
- The heads-up cfgs of later stages (turn / river roots after a heads-up flop) cannot be exported without the earlier solve.

## 9. Failed removals on Windows (endurance round e4)

### Defect

Windows endurance round e4 (run 49940381417, 1 h profile) reported 238 findings of the rule "caches and the store within their limits".
Every job still had its expected outcome. The number of folders under `entries/` alternated between 4 and 5 against a limit of 4 entries,
while the index alternated between 3 and 4. The run samples show three folders with a constant total size and one extra folder of the
size of a train-interrupt entry (about 11.3 MB) that no limit counted: one entry folder had no index record.

The cause was in `analysis/strategy-store.cjs`. `removeEntry` dropped the index record even when `removeEntryFiles` could not rename the
entry folder to `trash/` (it returned false and the folder stayed). In e4 one such rename failed early in the run, during the corrupt
removal of `get()` in a train-corrupt job. The record was dropped and the folder stayed. From then on the folder was invisible to
`list()`, to the least-recently-used eviction and to the harness's `+kept` check; only `verify()` re-indexes such a folder, and the
endurance harness does not call it. The same defect applied to every other removal path: an eviction in `enforce()` (the record was
dropped and the totals and `overLimit` then understated the store), `put()` replacing a damaged entry and `importBundle` (the result was
ignored), `verify()` and `remove()` (reported inconsistently).

The Windows error code and the process that held a file open were not recorded. Two causes are plausible: a handle of the store's own
`hashFile`, which resolved at the read stream's `end` event before its file was closed (the check in `get()` is the last step before
the rename), or a virus scanner or the search indexer reading the `state.bin` that the harness had just rewritten.

### Fix

- Store folder renames (`entries/<key>` to `trash/`, the staged folder of `put()` and `importBundle` to `entries/<key>`) go through
  `renameRetrySync`: on Windows a sharing error (EPERM, EACCES, EBUSY) is retried after 20, 50, 100, 200, 400 and 800 ms (about 1.6 s;
  synchronous under the index lock, asynchronous in `get()`, `verify()`, `importBundle` and in `put()` when it replaces a damaged
  entry, which remove outside the lock; `remove(key)` is the only removal outside the lock that waits synchronously). Any other
  error, any error on another system, or the last failure is reported. One index lock hold has a retry budget: its retries stop a
  quarter of `lockWaitMs` after the lock was taken (3.75 s by default), and once one folder has failed after its retries, every further
  folder of the same hold is tried once. A store with many folders that cannot be removed therefore never holds the lock long enough
  for another process to give up with `store-locked`. The rename, the platform and the waits can be injected (`createStore({rename, platform, removeRetryDelaysMs})`), so the
  Windows path is tested on Linux. The pattern is the one of the engine installer's `renameDir`.
- `removeEntryFiles` returns `{ok, code, retries}`. A folder that is already gone counts as removed.
- An entry is never moved away while it is in use, also during the retry: a reader can lease an entry while its removal waits to
  retry (on Windows the reader's open `state.bin` is a common cause of the sharing error; leases are taken without the index lock).
  The removal of an entry folder therefore checks before every wait, and again just before every retried rename, whether the entry is
  held by this store or leased by any process. If it is, the removal stops with code `EINUSE` (`retries` = the retries made) and
  nothing is moved: the callers keep the record and report the entry as not removed (`removed: false`, `notRemoved`, `kept`,
  `skipped`, `store-io-error`) like any other failed removal. Messages and the store CLI say `EINUSE` in plain words ("a reader started
  using the entry while the removal was being retried"). The stage renames of `put()` and `importBundle` (`tmp/` to `entries/`) have
  no such check: nobody can lease a folder before it is placed.
- `get()` takes its lease after the entry's check; a remover of another process that saw no lease yet may move the folder away in
  between. After taking the lease, `get()` therefore checks that `state.bin` is still there and that `entry.json` is still the entry it
  checked (key, `stateSha256`, `created`). If not (the folder is gone, or another folder of the key was placed meanwhile), it releases
  the lease and answers `cache-miss`, as for an absent entry (the record of a folder that is gone is dropped; a new folder keeps its
  record). A hit never names a `statePath` that is gone. `get(key, {lease: false})` and the read-only peek take no lease and are
  unchanged.
- `removeEntry` drops the index record only when the folder was removed. A folder that stays keeps its record (or gets one), so the
  limits count it and a later removal finds it.
- `enforce()` (put, prune, setLimits, import): an entry that cannot be removed is listed in `notRemoved` (`{key, code, retries, bytes}`)
  and the next least recently used entry is tried. `overLimit` is judged on what really remains and is true when nothing could be
  removed. Entries in use, held or protected are skipped as before.
- `get()`: an entry that failed its check and could not be removed is answered `removed: false` with `removeCode` (and
  `removeRetries`); the message says "not removed: CODE; a later get or Verify removes it". The harness's `+kept` check therefore
  reports a removal that still fails after the retries.
- `put()` over a damaged entry that cannot be moved away is refused with `store-io-error` (`removeCode`); the stage is removed and the old
  folder keeps its record. `importBundle` skips such an item (`code: store-io-error`, `removeCode`) and overwrites nothing.
- `verify()` lists a failed removal under `kept` with `removeCode`, not under `removed`. `prune({keys})` lists it under `skipped`
  (`reason: 'not removed: CODE'`). `remove(key)` answers `store-io-error` with `removeCode`. `prune` and `setLimits` also return
  `notRemoved`. The store CLI prints the kept entries of `verify` and the entries `prune` could not remove.
- `hashFile` resolves when its file is closed (`close` event), not at `end`.
- Folders that an earlier version left without a record are recovered: at the start of `enforce()`, under the index lock, every
  entry folder with a valid key and a readable `entry.json` naming that key, but no index record, is indexed as the least recently used
  (`useSeq` 0, the same code as the reconcile step of `verify()`), so the next eviction removes it. A corrupt orphan is never served:
  `get()` checks every entry before it serves it. A new folder is now renamed into `entries/` under the index lock, so the recovery of
  another process never mistakes a folder being added for an orphan. If a folder of the same key appeared after `put()` or
  `importBundle` checked for one (another process stored it), nothing is renamed onto it: it is checked like an existing entry (`put`
  answers `existed`, `importBundle` lists it under `existed`), where it previously failed with ENOTEMPTY or EPERM.
- An unindexed entry folder that cannot be indexed (no `entry.json`, or one that is not an object naming its key; a read error other
  than ENOENT does not count) is removed by `enforce()` (`discarded`; `prune` lists it under `removed`). One that cannot be removed is
  listed in `notRemoved` (`unindexed: true`) and counted in the totals, so the next least recently used entry is evicted for it.
- A removal outside the lock (`get`, `verify`, `remove`, import) drops the index record only while no folder of that key exists: a
  valid folder that another process placed after the rename keeps its record.
- `analysis/training-runner.cjs` passes on the put's `notRemoved` and `overLimit` in a completed run's result.
- On Linux and macOS no retry is made. The changes that apply on every system are: failed removals are reported and keep their
  records; `enforce()` indexes orphan folders (`recovered`) and removes junk folders (`discarded`); the staged folders of `put()` and
  `importBundle` are renamed into `entries/` under the index lock, and a folder that appeared meanwhile is checked instead; `hashFile`
  resolves at `close`; the results of put, prune and import gain `notRemoved` (and the runner's completed result `notRemoved` and
  `overLimit`).
- Trade-off: `remove(key)` is synchronous and its retries (about 1.6 s at most, one folder, outside the lock) block the calling
  process's event loop; it has no caller in the service. Under the index lock (enforce at put and import, `prune`, `setLimits`) the
  retries are synchronous too, bounded by the lock hold's budget. Every other removal outside the lock waits asynchronously.

The endurance rule and the expected job outcomes are unchanged (`docs/ENDURANCE-0.37.0-M6.6.md`, "Windows CI round e4").

### Tests

`tests/strategy-store-0370m66.test.cjs`, tests named "M6.6 P e4: ...". They run on any system with an injected rename and the platform
set to win32, and check after every operation that the entry folders and the index records are the same set:

- get() with a rename that always fails (EPERM): `removed: false`, `removeCode`, 3 retries, the record kept; a later get removes it;
- a sharing error that clears after two tries (EPERM, EACCES, EBUSY): removed, `removeRetries: 2`;
- no retry for EPERM on linux, EBUSY on darwin or EINVAL on win32;
- enforce at put with the least recently used entry not removable: the next one is evicted, `notRemoved` names the first, 4 folders;
- enforce with no removable candidate: `overLimit: true`, `notRemoved` lists every candidate, `prune` reports the same;
- a replay of the endurance cycle (put of a new entry, then corrupt and get the least recently used entry) with one failed removal in
  get, one failed eviction, and a victim that cannot be moved for two cycles: the folders never exceed the limit;
- put over a damaged entry that cannot be removed; remove, prune, verify and import with a failing removal;
- orphan recovery (a valid and a corrupt orphan): indexed as least recently used, evicted first, the corrupt one never served;
- hashFile: the read stream is closed when the promise resolves;
- the training runner passes `notRemoved` and `overLimit` on.

Tests named "M6.6 P e4 review: ..." (the review of the fix):

- one lock hold retries one folder only: 10 folders that cannot be removed take at most (retries + 1) + 9 renames; the next hold and a
  get outside the lock retry in full;
- with waits of 30 x 100 ms and `lockWaitMs` 2000 a prune of 6 such folders returns in less than 1.5 s, and a second process that lists
  the store at the same time (waiting at most 1.5 s) gets the lock;
- the stage renames of put and import are retried (`renameRetries: 2`);
- a folder that disappears during the rename (ENOENT) counts as removed;
- a removal in get keeps the record of a valid folder placed meanwhile, which is then served; `remove()` of an unindexed folder that
  stays indexes it;
- a folder placed after put's or import's check is reported as existed and nothing is renamed onto it;
- junk folders are discarded; one that cannot be removed counts in the limits and is never served;
- the store CLI prints the entries that could not be removed and the over-limit note on the totals line;
- the retry of get waits asynchronously (timers run meanwhile).

Tests named "M6.6 P e4 final review: ..." (the final review of the fix):

- get: a second store instance leases the entry (a normal get of a reusing engine) while the removal of an incompatible entry waits to
  retry; the removal stops with `removeCode: EINUSE`, the rename is not retried, the lease holder's `state.bin` stays, the record is
  kept; after the release the next get removes it;
- under the index lock: a prune whose least recently used entry is leased by a second store instance inside the failing rename lists
  it in `notRemoved` (`EINUSE`, 0 retries) and evicts the next one; `remove()` of an entry the same store leases during the retry
  answers `store-io-error` with `removeCode: EINUSE`; the store CLI prints EINUSE in plain words;
- put replacing a damaged entry waits asynchronously for the removal retry (timers run meanwhile);
- another process: a child process (`process.execPath -e`) leases the entry a few ms after the first failed rename, during the
  800 ms synchronous wait (it is told by a file the failing rename writes and answers with a file once the lease is taken, so the test
  does not depend on process start-up time); `remove()` answers `store-io-error` with `removeCode: EINUSE` (0 retries, the rename not
  retried) and a prune to 1 entry lists the leased entry in `notRemoved` (`EINUSE`) and evicts the next one; the folder and its record
  stay, the child releases and exits. Only the check after the synchronous wait can see this lease;
- get: the entry folder is moved to `trash/` (removed by another process) or its `entry.json` is replaced (another folder of the key)
  between the check and the lease (the test runs that change just before the lease directory is made): the get is a `cache-miss`, the
  lease is released, no `statePath` is returned; without the race the next get is a hit.

Mutation checks (each reverted change made the named tests fail, and each file was restored byte for byte): dropping the record
unconditionally in `removeEntry` (7 tests fail), no retry (4), no win32 gate (1), `hashFile` resolving at `end` (1), no orphan
recovery (1), `enforce` stopping at the first failed removal (3), `put` ignoring the failed removal (1), `verify` reporting it as
removed (1), the runner dropping `notRemoved` (1), the temp scan without the index diagnostics (the endurance e4 test in
tests/endurance-0370m66.test.cjs, 1). The review fixes were checked the same way: no retry budget per lock hold (1 test fails), no
deadline (1), the synchronous retry in get (1), dropping the record unconditionally after a removal outside the lock (1), no record
for an unindexed folder whose removal fails outside the lock (1), no appeared-meanwhile check in put (1) or import (1), no junk
removal (1), a junk folder that stays not counted (1), the stage rename of put (1) or import (1) without retry, the ENOENT race as a
failure (1), the CLI note on the wrong line (1), the CLI without the injection (1). The final review fixes: no in-use check during the
retry (3 tests fail), no check after the asynchronous wait (1), after the synchronous wait (1), the synchronous removal in put (1), no
check of the entry after get's lease (1), that check without the `entry.json` comparison (1); removing only the checks before the waits
fails no test (the check after each wait still stops the removal). In the final code (with the final review tests), dropping the
record of a failed removal fails 15 tests, no retry 11, and `enforce` stopping at the first failure 8.

One behaviour has no test of its own: the record that `removeEntry` adds under the index lock for an unindexed folder it could not
remove. Every caller under the lock (`prune`, `enforce`) runs the orphan recovery of `enforce()` in the same lock hold, which adds the
same record, so the result cannot differ.
