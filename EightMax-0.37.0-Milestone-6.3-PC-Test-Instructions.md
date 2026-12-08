# EightMax Test Workbench 0.37.0 Milestone 6.3: runs that need your PC

Nothing in Milestone 6.3 was run on your PC. Every Windows result comes from GitHub-hosted `windows-latest` machines (Windows Server,
4 logical processors, 16 GB, no GPU, one virtual display). Their own display offers at most 1920 × 1080. The 3840 × 2160 / 125 % runs on
CI used a virtual display driver installed on the CI machine only (never part of the package): they show that the Workbench works at that
resolution and scaling, but not on your Windows 11, your RTX 4060 Ti, your monitor or your mouse settings. Milestone 6.3 acceptance stays
open until the runs below come back from your PC.

## Before you start

1. Download `EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip` from the branch `workbench-0370-milestone-6.3` and check it:
   `certutil -hashfile EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip SHA256` must print
   `2883bf3f5c5d55a24e6616d97e524b43f73482b73a8f4951789583f07dc95bd6` (also in `EightMax-Test-Workbench-0.37.0-Milestone-6.3.zip.sha256`).
2. Extract it into a new, empty folder (right-click, "Extract All"). Do not run anything from inside the ZIP. Nothing needs to be
   installed: the bundled Node.js in `runtime\node\` runs the tests.
3. Display: 3840 × 2160, scaling 125 % (Settings > System > Display). If you changed the scaling, sign out and in again first: until
   then Windows runs older programs at the previous scaling, and option V reports it.
4. Choices G to M, P, R, S and V open simulator windows and **move the mouse by themselves**. Do not use the computer while they run.
   Ctrl+Alt+Shift+F12, or moving the mouse yourself, stops all input at once (the run then reports it was stopped).
5. Close other heavy programs. A run started while another one is still open is refused (the desktop host is single-instance).

## The runs, in this order

Open the extracted folder `EightMax-Test-Workbench` and double-click `RUN-0370-MILESTONE6.3-TESTS.cmd`, or run the command shown from a
Command Prompt in that folder. When the menu asks for the mouse speed, press **N** (Normal, 1,200 px/s, the baseline).

| # | Menu choice | Command (same thing, no menu) | Expected time | What it checks |
|---|---|---|---|---|
| 1 | **V**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd V "%USERPROFILE%\Desktop\EM63" normal` | 35-40 min | First checks that the primary display is 3840 × 2160 at 125 % (on any other display it plays nothing and the result is not a pass). Then one-table tournament, one-table cash and two-table tournament, 10 minutes each, every fault, and checks that the desktop host saw the same display. |
| 2 | **L**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd L "%USERPROFILE%\Desktop\EM63" normal` | 25-30 min | The two one-table memory workloads (eight-max tournament, six-max cash), 10 minutes each: the runs that failed the memory slope in Milestone 6.2. |
| 3 | **H**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd H "%USERPROFILE%\Desktop\EM63" normal` | 45-55 min | The four option H workloads (1 and 2 tables, tournament and cash, 10 minutes each, every fault), exactly as in Milestone 6.2. |
| 4 | **K**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd K "%USERPROFILE%\Desktop\EM63" normal` | 65-75 min | Heavy load: five tables (six-max tournament) and eight tables (eight-max tournament), 30 minutes each, every fault, with the press and activation trace. |
| 5 | **S**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd S "%USERPROFILE%\Desktop\EM63" normal` | about 2 h 10 min | The one-table memory workloads for 60 minutes each: the 60-minute point of the 10 / 20 / 60-minute comparison. |
| 6 | **P**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd P "%USERPROFILE%\Desktop\EM63" normal` | 2-3 h | Capacity: 1, 2, 5, 8 and 10 tables in each of the four formats, 5 minutes each, every fault; CPU, memory, latency and errors per run. A cash run must complete the minimum hands for its table count; ten tables have the eight-table minimum (7 hands in 5 minutes; validation report, section 9.6). |
| 7 | **I**, then **N** | `RUN-0370-MILESTONE6.3-TESTS.cmd I "%USERPROFILE%\Desktop\EM63" normal` | 50-80 min | Everything without long runs: A to G and the Milestone 6.3 regressions T. |

If you have time for only one run, run **V**. Next come **L** and **H**, then **K**. **S**, **P**, **R** (120-minute endurance) and **M**
(20-minute memory) are optional at your PC; the final CI run covers them (validation report, section 7.1).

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

No engine is started by these runs and decision execution stays disabled. Input goes only to the bundled simulator windows the run starts.
