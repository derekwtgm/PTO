# EightMax Test Workbench 0.37.0 Milestone 6.1: runs that need your PC

The hosted Windows CI machines cannot show 3840 × 2160 (their display refuses the mode), so the 4K / 125 % runs below can only be done on
your PC. Milestone 6.1 acceptance stays open until they come back. Each run writes one diagnostic ZIP; please send it back unchanged.

## Before you start

1. Download `EightMax-Test-Workbench-0.37.0-Milestone-6.1.zip` from the branch `workbench-0370-milestone-6.1` and check it:
   `certutil -hashfile EightMax-Test-Workbench-0.37.0-Milestone-6.1.zip SHA256` must print the value in
   `EightMax-Test-Workbench-0.37.0-Milestone-6.1.zip.sha256`.
2. Extract it into a new, empty folder (right-click, "Extract All"). Do not run anything from inside the ZIP.
3. Display: 3840 × 2160, scaling 125 % (Settings > System > Display), mouse pointer speed as you normally use it. The runner records what
   Windows actually reports; you do not need to change anything for that.
4. Choices H, J, K and I open simulator windows and **move the mouse by themselves**. Do not use the computer while they run.
   Ctrl+Alt+Shift+F12, or moving the mouse yourself, stops all input at once (the run then reports it was stopped).

## The runs, in this order

Open the extracted folder `EightMax-Test-Workbench` and double-click `RUN-0370-MILESTONE6.1-TESTS.cmd`, or run the command shown from a
Command Prompt in that folder. When the menu asks for the mouse speed, press **N** (Normal, 1,200 px/s, the baseline).

| # | Menu choice | Command (same thing, no menu) | Expected time | What it checks |
|---|---|---|---|---|
| 1 | **H**, then **N** | `RUN-0370-MILESTONE6.1-TESTS.cmd H "%USERPROFILE%\Desktop\EM61" normal` | 45-55 min | The corrected sustained runs: eight-max tournament 1 table and 2 tables, six-max cash 1 table (at least 4 hands) and 2 tables (at least 8 hands), 10 minutes each, every fault. Repeats the four Milestone 6 local failures. |
| 2 | **K**, then **N** | `RUN-0370-MILESTONE6.1-TESTS.cmd K "%USERPROFILE%\Desktop\EM61" normal` | 65-75 min | Five tables (six-max tournament) and eight tables (eight-max tournament), 30 minutes each, every fault: the Milestone 6 CI failures, with the host request trace and the press traces. |
| 3 | **J**, then **N** | `RUN-0370-MILESTONE6.1-TESTS.cmd J "%USERPROFILE%\Desktop\EM61" normal` | 25-30 min | Memory judgement: 2 tables, eight-max tournament, 20 minutes; every process named by its role, raw samples kept. |
| 4 | **I**, then **N** | `RUN-0370-MILESTONE6.1-TESTS.cmd I "%USERPROFILE%\Desktop\EM61" normal` | 45-75 min | The complete acceptance (A to G and the Milestone 6.1 regressions T). |

If you have time for only one run, run **H**. Next in priority come **K**, then **J**, then **I**.

## What to send back

At the end the window says PASSED or FAILED and opens the folder holding the diagnostic ZIP:
`Milestone0.37.0-M6.1-<date>-<time>-<mode>.zip` (in the folder you named, or in
`%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults\` when you used the menu). Please send each ZIP. It contains:

- `SUMMARY.txt`: every result. Its first lines are the display as Windows reported it during the run ("Display as Windows reports it:
  3840 x 2160 at 125 % ..."). If that line does not say 3840 x 2160 at 125 %, please mention it.
- `display.json`: resolution and scaling of each monitor and the pointer speed, as Windows reported them.
- For every gameplay run: its report; `abort-*.json` if a run stopped early (event awaited, table, window and process, recent fixture
  output, active fault); `host-trace-*.json` (every host request, with the network cause of any "fetch failed"); the memory samples with
  each process's role; boundary traces (frames as PNG) of any seating contradiction; the press trace of every unconfirmed or rejected press.

A part that could not run is reported NOT RUN (never passed); a part that runs past its limit is TIMED OUT. Ctrl+C stops the run and still
writes the ZIP. Exit codes: 0 PASS, 1 FAIL, 2 the runner failed, was interrupted or refused a setting, 5 the launcher could not start.

No engine is started by these runs and decision execution stays disabled; input goes only to the bundled simulator windows the run starts.
