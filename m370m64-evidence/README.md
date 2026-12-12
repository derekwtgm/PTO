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
| `final-linux-dev/` | the last Linux dev run of the Milestone 6.4 and release tests with the real Linux mwcli, after the last change to the package (234 of 234 passed, 0 skipped) |
