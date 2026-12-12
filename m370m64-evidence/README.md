# Milestone 6.4 evidence (not part of the release package)

Records behind the statements in the Milestone 6.4 reports. Paths inside these files (`/home/user/...`, `/tmp/...`) are those of the
Linux development container; `D:\a\_temp\...` are GitHub-hosted Windows runners.

| Folder | What |
|---|---|
| `akq/` | AKQ toy game: specs, training, node, EV and best-response outputs at 1,000 to 10,000,000 deals (mathematical validation, section B) |
| `convergence/` | budget study of the first-integration spot: 4 studies, 100,000 to 10,000,000 deals (mathematical validation, section C) |
| `independent-reproduction/` | the third reproduction of the first-integration decision with separate scripts and no Workbench code; `run-mine/state-sha256.txt` holds the state SHA-256 of its own spec |
| `hand-replay/` | the exact decision-point count of the 300-hand cross-check (4,291, 0 mismatches) and the script that counts it |
| `adversarial-review/` | the review's probe scripts, its test logs and `DISPOSITIONS.md` (46 items: fixed, rejected with a reason, deferred) |
| `regression/` | the Milestone 6.3 suite on the 6.3 tree and on the 6.4 tree (Linux dev, identical by name and outcome) and the skip breakdown |
| `ci-round-7/`, `ci-round-8/` | copies of the development CI results (runs 48934878880 and 48936809278; the full results are on the branches `m64-0370-results/<run id>-windows` and `-linux`) |
| `final-linux-dev/` | the Linux dev runs of the Milestone 6.4 and release tests with the real Linux mwcli: candidate 1 (234 of 234 passed, 0 skipped), candidate 2 (`-rc2.tap`, development tree commit `8e4e791`, 237 of 237 passed, 0 skipped) and candidate 3 (`-rc3.tap`, commit `0ebd68b`, 238 of 238 passed, 0 skipped) |
| `release-run-1/` | excerpts of release run 48938363920 (candidate 1, cancelled after failures): the option A startup excerpt with the isolation failure, the option N fault TAP (39 failures), the option W lines, the `full (m64)` excerpt, the sustained harness start failure (`t6-5x30`) and the state of every job at the cancel |
| `defender-rc1/` | the Defender scan of candidate 1 and the 6.3 ZIP (run 48938363915): JSON, text log (UTF-8) and run record |
| `release-candidate-2/` | candidate 2 tested in its extracted ZIP under `/tmp`, in a path with spaces and `é`, with the shipped example states dated 6 hours ahead: the whole suite in the C locale (237 tests, 234 passed; the 3 browser tests fail, see `release-candidate-3/locale-experiment.txt`) and the UI test file in a UTF-8 locale (4 of 4 passed, 3 of them browser tests) |
| `release-run-2/` | release run 48941101844 (candidate 2, cancelled for candidate 3): the option N and W lines (tests passed; the jobs failed on the engine-process watch: 3 and 1 entries without a path), option W's performance and fault reports from Windows, and the state of every job at the cancel |
| `defender-rc2/` | the Defender scan of candidate 2 and the 6.3 ZIP (run 48941101832): JSON, text log (UTF-8) and run record |
| `release-candidate-3/` | candidate 3, the committed ZIP, extracted the same way: the startup checks behind option A (console and results folder, RESULT PASS), the whole suite in the C locale (238 tests, 235 passed, the 3 browser tests failed), the UI test file in a UTF-8 locale (4 of 4) and the locale experiment (`locale-experiment.cjs` and its output: the page and the chosen file with and without `é` in the path, C and C.UTF-8). Local paths are shown as `<scratch>`, `<dev>`, `<home>` |
