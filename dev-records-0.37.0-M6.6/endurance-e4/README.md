# Endurance round e4 (run 49940381417): Windows 1 h FAIL, 4 h FAIL, 8 h BLOCKED

Tree: Workbench dev commit 7120f32 (release-candidate tree with the round e3 orphan-rule fix), EightMax 5.37 the default engine,
GitHub-hosted Windows runners, the progress heartbeat of round e3. Verdict `VERDICT.md` (copied from branch
`m66-0370-results/49940381417-endurance-windows-4h`): PASS 0, FAIL 2, BLOCKED 1. Only PASS is a pass. The publish job ends with
exit 1 by design when the verdict is not all PASS; it pushed every result branch.

| item | class | detail |
|---|---|---|
| windows 1h | **FAIL** | 60.1 min, 1108 jobs, 0 unexpected; failing rule "caches and the store within their limits": 238 findings (`1h-summary.md`) |
| windows 4h | **FAIL** | 240 min, 4703 jobs, **1 unexpected**; failing rules "caches and the store within their limits": 337 findings, and "every job with its expected outcome" (`4h-summary.md`) |
| windows 8h | BLOCKED | hosted jobs stop at 6 h; the 8 h profile is a PC test |

Every other rule PASSED in both runs: memory (working set and private bytes), handles and threads bounded, no orphan process
(0 findings: the round e3 fix holds), no temp file left, no skipped job, per-job time drift, every job kind of the cycle ran.

## Finding 1: the store held one entry folder more than its limit (both runs) - product defect, fixed

At idle the strategy store had 5 entry folders against `maxEntries` 4 after every `train-interrupt` job, back to 4 after the next
`train-corrupt` job. Cause (established from the samples: the bytes of three folders stay constant at 43,734,545 for the whole
window, and the extra folder is never the least-recently-used victim, so it is outside the index): one removal of an entry folder
was refused by Windows for a moment (a sharing error while a file of the folder was still open); `removeEntry` in
`analysis/strategy-store.cjs` dropped the index record anyway, leaving an unindexed folder for the rest of the run. Which handle
held the file is not proven (the most likely: the store's own hash stream not yet closed, or the virus scanner).

Fixed in Workbench dev commits aa46c6e and 1cd9a8e (reviewed adversarially twice): a failed removal keeps its record; Windows
sharing errors are retried within a bounded budget and the retry stops when a reader leases the entry meanwhile (EINUSE);
eviction tries the next least-recently-used entry and reports `notRemoved` and an honest `overLimit`; unindexed folders are
recovered under the lock; hashes resolve after the file is closed; the stage rename of a new entry is retried and done under
the lock. Tests with mutation checks (`docs/STRATEGY-STORE-0.37.0-M6.6.md` section 9). The endurance rule is unchanged; the
harness only records more diagnostics (`docs/ENDURANCE-0.37.0-M6.6.md`, "Windows CI round e4").

## Finding 2: one `run-linked` job failed (4 h run) - cause likely, not proven

Job 1086 (`4h-unexpected-job.json`): the linked analysis ended `failed:error`, class error, code `analysis-cancelled`, with the
problem `state failed (run-store-failed)` at the turn stage; the service answered afterwards and the next jobs were normal.
`run-store-failed` is the training runner's code for "the final state could not be stored" (`store.put` refused). The store's
message was not recorded by the harness or the host log, so the exact cause is **not proven**. The most likely cause is the same
Windows sharing error, here on the rename of the new entry's stage folder into `entries/` right after hashing it: on tree
7120f32 that rename had no retry and the hash resolved before its file was closed; both are changed in the published tree
1cd9a8e. Round e5 (run 49964783859) runs the published tree and decides whether it recurs; until then this item stays an open
FAIL, not explained away.

Files: `VERDICT.md`, `1h-summary.md`, `4h-summary.md`, `1h-judgement.json`, `4h-judgement.json`, `1h-EXIT.json`, `4h-EXIT.json`,
`4h-unexpected-job.json`. Full raw files (samples, jobs, host logs): branches `m66-0370-results/49940381417-endurance-windows-1h`
and `-4h`.
