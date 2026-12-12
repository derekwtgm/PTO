# 0.37.0 Milestone 6.4 - test expectation changes

Every expectation of an earlier test that changed in Milestone 6.4, why, and what still holds. No test was disabled, skipped or removed.
No acceptance threshold changed: memory growth <= 25 % of the first third + 64 MB and slope < 2 MB/min over the second half, judged
when the run lasts at least 10 minutes; every gameplay, capture, input and capacity limit of Milestone 6.3; the press interlock, the
emergency stop, process ownership and the rule that a rejected or uncertain press is never repeated are unchanged and tested.

Milestone 6.4 changes no gameplay, capture, recognition, input, simulator or desktop-host module and rebuilds no executable. The only
Milestone 6.3 files it changes are `dashboard.html` (one navigation button, one panel and the script tags of the new browser modules),
`tools/build.py` (the new browser modules in the module tuple), `START.html` (built from them), `READ-ME-FIRST.txt` and
`docs/CHANGELOG.md` (the Milestone 6.4 entries first) and the manifest `SHA256SUMS.txt`, plus the tests below.
`tests/release-0370m64.test.cjs` proves that every other Milestone 6.3 file is byte-identical to the Milestone 6.3 release
(`evidence/0.37.0-m64/milestone-6.3-SHA256SUMS.txt`, the manifest inside the Milestone 6.3 ZIP).

Every changed line carries the comment `// 0.37.0 Milestone 6.4 (justified expectation change, docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.4.md)`.

## Changes caused only by what Milestone 6.4 adds

| Test | Old expectation | New expectation | Why |
|---|---|---|---|
| `tests/release-0370m63.test.cjs` (versions) | READ-ME-FIRST and CHANGELOG start with the Milestone 6.3 entry | they start with a Milestone 6.3 to 6.9 entry, and the Milestone 6.3 entry is still present in both | the newest milestone's entry comes first; the Milestone 6, 6.1 and 6.2 tests already accept a later milestone in the same way |
| `tests/isolation-0370m4.test.cjs` (no other engine program is in the package) | the only programs are `native/mwcli.exe` (EightMax 5.1), `runtime/node/node.exe` and the five desktop programs | the same list plus `solvers/eightmax-5.35/mwcli.exe`, which must have the pinned SHA-256 `621f81b1...a841` (EightMax 5.35, build `2e68f567199245a4`) | Milestone 6.4 ships the EightMax 5.35 solver for the offline solver analysis (the user's requirement: a genuine native integration). Every other program is still refused; EightMax 5.24 and 5.25 are still not shipped; `tests/isolation-0370m64.test.cjs` proves that only `analysis/mwcli-bridge.cjs` (and, on purpose, the standalone check) starts it and that no gameplay module refers to it |

## What still holds

- Gameplay never uses a solver: `release-0370-m64.json` `solverConnection` is all false, `nativeDecisionExecution` is false in every
  layer (`src/engine-adapter.js`, `src/engine-compat.js`, the release record), and the analysis result format carries
  `gtoClaim: false` and `accuracyVerified: false`.
- The Milestone 6.3 runner `tools/m63-0370-tests.cjs` and launcher `RUN-0370-MILESTONE6.3-TESTS.cmd` are unchanged; the Milestone 6.4
  launcher runs every Milestone 6.3 option through that runner with the same arguments.
- The Milestone 6.3 release record `release-0370-m63.json` is unchanged; Milestone 6.4 adds `release-0370-m64.json`, whose executables
  are byte-identical to the 6.3 ones.
