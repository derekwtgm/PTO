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
