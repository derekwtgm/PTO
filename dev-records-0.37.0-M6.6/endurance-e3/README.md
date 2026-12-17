# Endurance round e3 (run 49928377328): Windows 1 h FAIL (harness defect), 4 h CANCELLED, 8 h BLOCKED

Tree: dev commit 46a842a (release-candidate tree, EightMax 5.37 the default engine). New in this round: a progress heartbeat
(every 5 minutes to `m66-0370-results/49928377328-progress-<id>`). Files here: copies of the 1 h heartbeat (`1h-*`).

| item | class | what happened |
|---|---|---|
| windows-1h | **FAIL** | The runner was NOT lost this time. Smoke: NOT JUDGED with every judged rule passed (exit 5, as required). Run: 60.1 min, 860 jobs, 0 unexpected; verdict FAIL on one rule, "no orphan process (after every job and at the end)": 228 findings, every one the heartbeat's own `sleep.exe` (Git Bash `sleep 300`). Its parent had exited and held a process id that Windows had earlier given to a console host of the run (seen at job 822 in the 4 h run's window: id 5508); the harness still listed that id as part of the run. Machine at the end: 16,379 MiB, 13,715 MiB free; commit 16,882 of 19,323 MiB free. |
| windows-4h | **CANCELLED** | cancelled by hand at about 70 min: its window already held the same false orphan findings (`sleep.exe`, parent ids 3580 and 5508), so it could not end PASS. Up to then: 964 jobs, 0 unexpected, machine memory steady (about 13.4 GiB free). |
| windows-8h | **BLOCKED** | hosted jobs stop at 6 h; the 8 h profile is the PC test. |

The harness defect is fixed in dev commit 7120f32 (`tools/endurance-0370m65.cjs`, `winTree`: a process created after its
parent id was seen gone is not counted as the run's child; real orphans still are; test added, it fails without the fix;
docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md). The rule itself is unchanged. Neither FAIL nor CANCELLED is a pass; round e4 repeats
1 h and 4 h with the fixed harness.

The runner losses of round e2 did not recur in e3's 1 h run, so their cause remains unknown (e2 had no heartbeat).
