# Endurance round e5 (run 49964783859): Linux 1 h PASS, Windows 1 h PASS, Windows 4 h PASS, Windows 8 h BLOCKED

Tree: Workbench dev commit 1cd9a8e, the tree of the **published** 0.37.0 Milestone 6.6 build (release CI r7). The request is
`m66-endurance-request.json` and the tree archive is `m66-endurance/tree.tar.gz` (SHA-256
67fc5e4facf8577cb216b1d1107568e58bf92d334f967a193c5fede414925bad). EightMax 5.37 (build 7f6da16c6019e6a4) is the default
engine. The runs used GitHub-hosted runners. `VERDICT.md` and `VERDICT.json` are copied from branch
`m66-0370-results/49964783859-endurance-windows-4h`; every results branch of the run holds the same verdict.

**Counts: PASS 3, FAIL 0, WARNING 0, BLOCKED 1, SKIPPED 0, NOT JUDGED 0, CANCELLED 0, TIMED OUT 0, NOT RUN 0.** Only PASS
counts as a pass. The publish job ends with exit 1 by design whenever the verdict is not all PASS; here that is because the
8 h profile is BLOCKED. The job still pushed every results branch.

| item | class | run | jobs | unexpected | skipped | memory growth (working set / private) | store at idle: max entries / max unindexed folders |
|---|---|---|---|---|---|---|---|
| linux 1h | **PASS** | 60 min (exit 0, code ok) | 1389 | 0 | 0 | 24.1 / 23.9 MB (allowed 102.5 / 90.6) | 4 / 0 over 1632 samples |
| windows 1h | **PASS** | 60 min (exit 0, code ok) | 1064 | 0 | 0 | 28.5 / 36.4 MB (allowed 86.8 / 93.1) | 4 / 0 over 1307 samples |
| windows 4h | **PASS** | 240 min (exit 0, code ok) | 4959 | 0 | 0 | -2.1 / 8.8 MB (allowed 90.9 / 98.8) | 4 / 0 over 5922 samples |
| windows 8h | BLOCKED | not run | - | - | - | - | GitHub-hosted jobs stop at 6 h; the 8 h profile is a PC test (`RUN-ENDURANCE-0370M66.cmd`) |

All 12 rules were judged and passed in every run: memory (working set and private bytes), handles or fds bounded, threads
bounded, no orphan process, no temp file left, caches and the store within their limits, every job with its expected
outcome, no skipped job, per-job time drift (total and Workbench side), and every job kind of the cycle ran (20 kinds). No
rule or limit was changed for this round.

## What round e5 settles from round e4

- **Finding 1 of e4 (store held one entry folder more than its limit): fixed.** The idle store never exceeded `maxEntries` 4,
  and no unindexed folder appeared in any sample of the three runs. All 336 `train-interrupt` job records (63 + 48 + 225)
  show `storePut` with `evicted: 0` and `evictRetries: 0`, and all 336 `train-corrupt` job records show `entryRemoval` with
  `removed: true` and `retries: 0`. So in this round no removal needed the new Windows retry and no `train-interrupt` put
  evicted an entry. The fix is therefore shown not to break the normal path. The retry path itself is covered by the unit
  and cross-process tests with mutation checks, not by this round.
- **Finding 2 of e4 (one `run-linked` job failed with `run-store-failed`): did not recur.** None of the 7,412 jobs of the three
  runs (226 + 49 + 63 `run-linked` jobs among them) ended unexpectedly, and the code `run-store-failed` appears in no job
  record. This fits the likely cause named in e4: an unretried stage rename, fixed in 1cd9a8e. It is still not a proof of
  that cause, because the store's message was never recorded in e4.

## Smoke

Each job first ran a 3-minute smoke. It ended `NOT JUDGED` with exit 5 and no failing rule, which is the designed smoke
condition (`smokeOk` in `tools/endurance-ci-0370m66.cjs`: a 3-minute window is too short to judge leak trends). The EXIT files
label exit 5 `solver-crashed`. That is the generic name of exit code 5 in the exit-code table, a misleading but harmless
label: no solver crashed, and the smoke `failing` list is empty.

## Engines

On Windows the engine-switch job switches between the trusted installed 5.35 (build 2e68f567199245a4) and 5.36 (build
7f8469d8a33cab7f) engines and rolls back to 5.35. On Linux it switches between two developer-override engines: 5.37 (build
7f6da16c6019e6a4) and 5.36 (build 7f8469d8a33cab7f). Both were checked against their SHA-256 before the run.

Files: `VERDICT.md`, `VERDICT.json`, `<item>-summary.md`, `<item>-judgement.json` and `<item>-EXIT.json` for linux-1h,
windows-1h and windows-4h. The full raw files (samples, jobs, events, host logs, smoke) are on branches
`m66-0370-results/49964783859-endurance-linux-1h`, `-windows-1h`, `-windows-4h` and `-windows-8h`.
