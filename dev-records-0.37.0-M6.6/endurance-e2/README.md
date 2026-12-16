# Endurance round e2 (run 49878968193): Windows 1 h and 4 h NOT RUN (runner lost), 8 h BLOCKED

Request `m66-endurance-request.json` round e2: Windows 1h, 4h, 8h; Workbench tree dev commit 075a79a (5.36 default).
Verdict (`VERDICT.md`, branch `m66-0370-results/49878968193-endurance-windows-1h`): PASS 0, FAIL 0, BLOCKED 1, NOT RUN 2.

| item | class | what happened |
|---|---|---|
| endurance-windows-1h | **NOT RUN** | the job ran 19:01-20:10 UTC (69 min); GitHub: "The hosted runner lost communication with the server". The run step never completed, no later step ran, no artifact, no log (the log blob is missing). |
| endurance-windows-4h | **NOT RUN** | the job ran 19:01-23:05 UTC (244 min); the same runner-lost message. Nothing was left to read. |
| endurance-windows-8h | **BLOCKED** | GitHub-hosted jobs stop at 6 h; the 8 h profile is the PC test (RUN-ENDURANCE-0370M66.cmd). |

The cause is not known: both runners were lost close to the end of their profiles (the 1 h run after about 65 min of harness
time, the 4 h run a few minutes before 240 min), which points at the run's late phase or at the machine running out of a
resource, but no evidence survived. Neither is counted as a pass or as a FAIL of the Workbench. The same harness passed on
Linux (round e1: 1 h and 4 h PASS).

Round e3 (next): the Windows job pushes a heartbeat every 5 minutes (harness status, events, samples, the machine's memory,
commit charge, process counts and top processes) to `m66-0370-results/<run id>-progress-<id>`, so a lost runner leaves its
last state; the tree is the release-candidate tree (dev commit 46a842a, 5.37 default).
