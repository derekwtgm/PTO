# EightMax Test Workbench 0.37.0 Milestone 6.3: runs that need your PC

**Your PC ran L and V on this ZIP on 11 December 2026, and all five runs passed**, at 3840 × 2160 and 125 % (the display line of every
run said so). L's one-table eight-max tournament, which failed on the previous ZIP through the memory slope of the **simulator
fixture**, the process that runs the test tables (+14.6 MB and 3.893 MB/min over the second half; the limit, 2 MB/min, is unchanged),
grew +1.7 MB and 0.247 MB/min. The cause, repaired in this ZIP (validation report, section 9.7): every new table window (one at each
tournament end) allocated about 3 MB of picture buffers, and the closed window's buffers waited for a full memory clean-up. The final
CI run on this ZIP ([48689053177](https://github.com/derekwtgm/PTO/actions/runs/48689053177)) passed all 45 jobs (launcher V at its
second attempt, after the CI machine failed to download its virtual display driver). **Nothing more is required on your PC**; the runs
below are optional. Every other Windows result comes from GitHub-hosted `windows-latest` machines (Windows Server, 4 logical
processors, 16 GB, no GPU, one virtual display); their 3840 × 2160 runs used a virtual display driver installed on the CI machine only.

### Your results on this ZIP (`9c2d8243…acf5`, 11 December 2026)

| Option | Run | Result | Actions confirmed | Hands | Decision to confirmed p95 | Harness memory (growth / slope) | Simulator fixture (growth / slope) |
|---|---|---|---|---|---|---|---|
| L | tournament 8-max, 1 table, 10 min | pass | 560 of 563 | 90 | 1,905 ms | +8.0 MB / 0.185 MB/min | +1.7 MB / 0.247 MB/min |
| L | cash 6-max, 1 table, 10 min | pass | 628 of 632 | 32 | 1,955 ms | +6.7 / −0.916 | +1.4 / 0.151 |
| V | tournament 8-max, 1 table, 10 min | pass | 561 of 563 | 90 | 1,904 ms | +6.8 / 0.163 | +1.5 / 0.114 |
| V | cash 6-max, 1 table, 10 min | pass | 624 of 629 | 31 | 1,959 ms | +6.3 / −0.014 | +1.5 / −0.104 |
| V | tournament 8-max, 2 tables, 10 min | pass | 353 of 360 | 43 | 4,558 ms | +11.5 / 0.256 | +1.1 / −0.084 |

In all five runs: no host communication failure, no input the Workbench did not send, no action confirmed only after its hand had
ended, and every captured frame returned to the frame pool. Every action that was not confirmed was refused before anything was
pressed, or was caught by an injected fault and checked against the simulator's own record; none was repeated (validation report,
section 8). The fixture no longer grows with each new table window: at each of the ten window reopens of a one-table tournament its
memory rose about 0 MB on average, where the previous ZIP's rose about 3 MB.

### Your results on the previous ZIP (`2883bf3f…5bd6`, 10 December 2026)

| Option | Run | Result | Actions confirmed | Hands | Decision to confirmed p95 | Harness memory (growth / slope) | Simulator fixture (growth / slope) |
|---|---|---|---|---|---|---|---|
| V | tournament 8-max, 1 table, 10 min | pass | 560 of 564 | 88 | 1,906 ms | +9.1 MB / 0.582 MB/min | +10.4 MB / 0.792 |
| V | cash 6-max, 1 table, 10 min | pass | 625 of 629 | 31 | 1,970 ms | +6.5 / −0.824 | +3.5 / 0.839 |
| V | tournament 8-max, 2 tables, 10 min | pass | 349 of 357 | 44 | 4,651 ms | +11.4 / 0.503 | +5.2 / 1.669 |
| L | tournament 8-max, 1 table, 10 min | **fail** | 557 of 561 | 90 | 1,908 ms | +7.7 / 0.256 | +14.6 / **3.893** |
| L | cash 6-max, 1 table, 10 min | pass | 623 of 628 | 31 | 1,970 ms | +6.9 / −0.684 | +3.5 / 0.813 |
| H | tournament 8-max, 1 table, 10 min | pass | 558 of 563 | 90 | 1,909 ms | +8.0 / 0.308 | +2.6 / −2.306 |
| H | tournament 8-max, 2 tables, 10 min | pass | 350 of 357 | 42 | 4,651 ms | +12.1 / 0.591 | +3.5 / 0.763 |
| H | cash 6-max, 1 table, 10 min | pass | 628 of 631 | 32 | 1,969 ms | +6.6 / 0.300 | +3.6 / 0.815 |
| H | cash 6-max, 2 tables, 10 min | pass | 351 of 358 | 17 | 4,668 ms | +11.2 / 0.536 | +3.2 / 0.754 |
| K | tournament 6-max, 5 tables, 30 min | pass, 1 warning | 2,545 of 2,559 | 313 | 5,202 ms | +11.4 / 0.091 | +1.1 / 0.225 |
| K | tournament 8-max, 8 tables, 30 min | pass | 2,534 of 2,594 | 304 | 7,639 ms | +15.1 / 0.306 | +3.6 / 0.185 |

In all eleven runs: no host communication failure, no input the Workbench did not send, no action confirmed only after its hand had
ended, and every captured frame returned to the frame pool. Every action that was not confirmed was either refused before anything was
pressed (most of them) or left its table paused for review; none was repeated. The warning of K is the known one below (an action interrupted by a fault). The one-table
tournament runs show why L failed and the others passed: the fixture's working set rose about 3 MB with every new table window and fell
only when a full garbage collection happened to run (H's slope was −2.3 because one ran near the end).

## Before you start

1. Download `EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip` from the branch `workbench-0370-milestone-6.3` and check it:
   `certutil -hashfile EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip SHA256` must print
   `9c2d82436d2128357b3865316766fada9a5f64ca4d14c84eed452eb69cb5acf5` (also in `EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip.sha256`).
   It replaces `2883bf3f…5bd6`; extract it into a new folder rather than over the previous one.
2. If Microsoft Defender blocks the download: it reported `Trojan:Script/Ulthar.A!ml` for the previous 6.3 ZIP on your PC, a
   machine-learning verdict on a script file in the package. A Defender scan of that ZIP on a GitHub-hosted Windows machine with
   current definitions found nothing (development log, checkpoint 14). Allow it only if the SHA-256 is the one above, and if you can,
   report the file to Microsoft as an incorrect detection (https://www.microsoft.com/en-us/wdsi/filesubmission). If Defender names any
   other threat, stop and say so.
3. Extract it into a new, empty folder (right-click, "Extract All"). Do not run anything from inside the ZIP. Nothing needs to be
   installed: the bundled Node.js in `runtime\node\` runs the tests.
4. Display: 3840 × 2160, scaling 125 % (Settings > System > Display). If you changed the scaling, sign out and in again first: until
   then Windows runs older programs at the previous scaling, and option V reports it.
5. Choices G to M, P, R, S and V open simulator windows and **move the mouse by themselves**. Do not use the computer while they run.
   Ctrl+Alt+Shift+F12, or moving the mouse yourself, stops all input at once (the run then reports it was stopped).
6. Close other heavy programs. A run started while another one is still open is refused (the desktop host is single-instance).

## The runs, in this order

Open the extracted folder `EightMax-Test-Workbench` and double-click `RUN-0370-MILESTONE6.3-TESTS.cmd`, or run the command shown from a
Command Prompt in that folder. When the menu asks for the mouse speed, press **N** (Normal, 1,200 px/s, the baseline).

| # | Menu choice | Command (same thing, no menu) | Expected time | What it checks |
|---|---|---|---|---|
| 1 | **L**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd L "%USERPROFILE%\Desktop\EM63" normal` | 25-30 min | Passed on this ZIP on 11 December. The two one-table memory workloads (eight-max tournament, six-max cash), 10 minutes each: the run that failed on your PC with the previous ZIP. The tournament run replaces its table window about ten times; with this ZIP the simulator fixture reuses the closed window's picture buffers, so its memory stays flat (11 December: +1.7 MB and 0.247 MB/min). |
| 2 | **V**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd V "%USERPROFILE%\Desktop\EM63" normal` | 35-40 min | Passed on this ZIP on 11 December. First checks that the primary display is 3840 × 2160 at 125 % (on any other display it plays nothing and the result is not a pass). Then one-table tournament, one-table cash and two-table tournament, 10 minutes each, every fault. Its two-table tournament had the second-highest fixture slope on your PC with the previous ZIP (1.669 MB/min; −0.084 with this ZIP). |
| 3 | **H**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd H "%USERPROFILE%\Desktop\EM63" normal` | 45-55 min | Optional: passed on the previous ZIP. The four option H workloads (1 and 2 tables, tournament and cash, 10 minutes each, every fault). |
| 4 | **K**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd K "%USERPROFILE%\Desktop\EM63" normal` | 65-75 min | Optional: passed on the previous ZIP. Heavy load: five tables (six-max tournament) and eight tables (eight-max tournament), 30 minutes each, every fault. |
| 5 | **S**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd S "%USERPROFILE%\Desktop\EM63" normal` | about 2 h 10 min | Optional. The one-table memory workloads for 60 minutes each: the 60-minute point of the 10 / 20 / 60-minute comparison. |
| 6 | **P**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd P "%USERPROFILE%\Desktop\EM63" normal` | 2-3 h | Optional. Capacity: 1, 2, 5, 8 and 10 tables in each of the four formats, 5 minutes each, every fault; CPU, memory, latency and errors per run. A cash run must complete the minimum hands for its table count; ten tables have the eight-table minimum (7 hands in 5 minutes; validation report, section 9.6). |
| 7 | **I**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd I "%USERPROFILE%\Desktop\EM63" normal` | 50-80 min | Optional. Everything without long runs: A to G and the Milestone 6.3 regressions T. |

**L** and **V** passed on this ZIP on 11 December 2026; the other runs are optional. This ZIP differs from the previous one only in the
simulator fixture (its picture buffers and record files), its tests and the release records. The desktop programs and the Workbench's
capture and input code are byte-identical; `START.html` differs only in its embedded copy of the simulator's dealer
(`src/fixture-dealer.js` gained the method the fixture calls, which the page never calls). So H and K, which passed on the previous
ZIP, are optional. **S**, **P**, **R** (120-minute endurance) and **M** (20-minute memory) are optional at your PC; the final CI run
covers them (validation report, section 7).

## What to report

At the end the window says PASSED or FAILED and opens the folder holding the diagnostic ZIP:
`Milestone0.37.0-M6.3-<date>-<time>-<mode>.zip` (in the folder you named, or in
`%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults\` when you used the menu).

- From each `SUMMARY.txt`: the RESULT line, the display line ("Display as Windows reports it: 3840 x 2160 at 125 % ..."; if it does not
  say 3840 x 2160 at 125 %, please say so) and the names of any failed checks.
- Keep the diagnostic ZIPs. They contain machine-local details (folder paths, process identities, screen captures of the simulator
  tables), so do not post them publicly or commit them to the repository. If a trace file is needed for an exact replay, it will be
  requested through a private channel.

A part that could not run is reported NOT RUN (never passed); a part that runs past its limit is TIMED OUT. A gameplay run may take
45 minutes, or 1.25 times its planned minutes plus 15 when it is planned for longer (R: 165 minutes, S: 90 per run, K: 53); the
Milestone 6.3 package before this one stopped R and S after 45 minutes. Ctrl+C stops the run and still
writes the ZIP. Exit codes: 0 PASS, 1 FAIL, 2 the runner failed, was interrupted or refused a setting, 5 the launcher could not start.

A FAILED run is just as useful. Known behaviours that are not defects:

- A press that the injected close / reopen fault catches in flight (its window closes after the press was sent) stays unconfirmed, the
  table pauses for review and nothing is repeated. The tournament runs of five tables and more (K, P) report it as a warning.
- A press caught by the injected host outage ("Click failed: host-error: fetch failed") stays unconfirmed; the simulator's action
  journal then says whether it was applied (in the CI runs it never was). The table pauses for review and nothing is repeated.
- A press made just as the injected minimise fault minimises its window gets no reliable reading within 4 s and stays unconfirmed;
  the journal of the window's next frame then says whether it was applied (in the CI runs it always was). The table pauses for review
  and nothing is repeated. The tournament runs of five tables and more (K, P) report it as a warning.
- At 8 and 10 tables many actions are refused before anything is pressed (safety refusals), mostly because the decision's deadline
  passed while the action waited for the one mouse. Nothing is pressed and nothing is repeated.
- A table window that accepts more than 5,000 actions (a cash table that plays for more than about 80 minutes) keeps the simulator's
  older records in the test tables (about 0.4 MB per table-hour), so the check reads every action; the report says how many it read
  (`dealerRecord`).
- The "by role" line of each run gives CPU as % of one core over the whole run and the peak working set at one moment. A tournament
  run opens a new table window whenever a tournament ends (and at the close / reopen fault), so the line can say, for one table,
  "11 processes over the run, at most 1 at once".

## What your PC shows that CI cannot

- Windows 11 (CI runs Windows Server), a real 3840 × 2160 monitor and 125 % scaling set by you, the RTX 4060 Ti (the CI machines have no
  GPU), 16 GB with your own background programs, and your mouse and pointer settings.
- Whether the memory, confirmation-latency and capacity figures measured on CI hold at 4K, where every captured frame is larger.
- Your runs of 10 December answered part of this (validation report, section 8). At 4K on your PC, press to confirmation p95 was
  32–39 ms (18–25 ms on the CI virtual display), and the Workbench's own memory stayed within the limits in all eleven runs. The
  simulator fixture's memory failed L, which is the reason for this ZIP.

No engine is started by these runs and decision execution stays disabled. Input goes only to the bundled simulator windows the run starts.
