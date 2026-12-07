# 0.37.0 Milestone 6.1 - test expectation changes

Every expectation that changed in Milestone 6.1, why, and what still holds. No test was disabled, skipped or loosened in what it
protects; no acceptance limit changed (memory: growth <= 25 % of the first third + 64 MB and slope < 2 MB/min, judged from 10 minutes of
samples; the press interlock, the emergency stop, process ownership and the rule that a rejected or uncertain press is never repeated
are unchanged and tested).

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/input-driver-0362m40.test.cjs` | driver build `0.37.0-m6` | driver build `0.37.0-m6.1`; capabilities also report `pressTrace` and `raiseSettle` | the input driver was changed and rebuilt (press trace; optional raise settle, off unless a request asks for it) |
| `tests/release-0370m6.test.cjs` (release record) | the three executables Milestone 6 rebuilt are on disk with the Milestone 6 hashes, built from the sources on disk | for an executable that Milestone 6.1 rebuilt again: the Milestone 6.1 rebuild replaced exactly the Milestone 6 binary, and that binary is the one the Milestone 6 Windows CI build produced (file version 0.37.0.6). The file on disk, its build evidence and its sources are checked by `tests/release-0370m61.test.cjs`. Executables without a later rebuild: unchanged checks | the same chain rule every earlier milestone uses (`tests/release-chain.cjs`) |
| `tests/release-0370m6.test.cjs` (versions) | assembly 0.37.0.6, driver `0.37.0-m6`, READ-ME-FIRST / CHANGELOG start with Milestone 6 | assembly 0.37.0.6 or later 0.37.0.x, driver `0.37.0-m6` or `0.37.0-m6.N`, first entry Milestone 6 or 6.N | the application version stays 0.37.0; only the build of a later 0.37.0 milestone differs |
| `tests/release-0370m6.test.cjs` (Milestone 3.1 runner record list) | `release-0370-m6.json` first | `release-0370-m61.json` first, `release-0370-m6.json` next; an executable rebuilt later is checked through the chain | the Milestone 3.1 identity check must read the newest record (Windows CI run 47412019320 showed what happens otherwise) |
| `tools/m6-0370-tests.cjs` startup check "every executable is the one recorded" | reads `release-0370-m6.json` | reads `release-0370-m61.json` when it is present | the Milestone 6 launcher still ships and must keep working in the Milestone 6.1 package |
| `tools/m6-0370-tests.cjs` option H | cash: `--hands 1000000`, no `--full-duration` | cash: `--hands 4` (1 table) / `8` (2 tables) with `--max-minutes 10 --full-duration` | defect (local acceptance of 6 December 2026): the run stopped at the time limit and could never reach its "target" |
| `tests/windows-findings-0362m3.test.cjs` | the input driver's failure path calls `Fail(o, failCode, ...)` | it calls `FailTraced(o, failCode, ...)`, and `FailTraced` is checked to send the same fields plus the press trace | the failure reply now carries the press trace; the fields the test protects are unchanged |
| `tests/release-chain.cjs` | order ends with `release-0370-m6.json` | order ends with `release-0370-m61.json` | a new release record |

New checks (Milestone 6.1): a run that ends early is a FAILED run with its abort record and diagnosis
(`tests/run-abort-0370m61.test.cjs`); the hand-boundary trace (`tests/boundary-trace-0370m61.test.cjs`); memory by role, exact spans,
limits unchanged (`tests/memory-roles-0370m61.test.cjs`); the driver press trace and the raise settle (`tests/press-trace-0370m61.test.cjs`);
the simulator's window-message trace never counted as a lost click (`tests/dealer-trace-0370m61.test.cjs`); the host request trace, the
host's connection handling and the contention probe (`tests/host-trace-0370m61.test.cjs`); the Milestone 6.1 runner and launcher
(`tests/m61-runner-0370.test.cjs`); the release (`tests/release-0370m61.test.cjs`).
