# EightMax Test Workbench 0.37.0 Milestone 6.2: runs that need your PC

The hosted Windows CI machines cannot show 3840 × 2160 (their display refuses the mode), so the 4K / 125 % runs below can only be done on
your PC. Milestone 6.2 acceptance stays open until they come back. Each run writes one diagnostic ZIP. Please send it back unchanged.

## Before you start

1. Download `EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip` from the branch `workbench-0370-milestone-6.2` and check it:
   `certutil -hashfile EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip SHA256` must print
   `2cc004723445d39b213f8c5c816a3f29ac9a0cc112e8aeca4366cc6be45aefed` (also in `EightMax-Test-Workbench-0.37.0-Milestone-6.2.zip.sha256`).
2. Extract it into a new, empty folder (right-click, "Extract All"). Do not run anything from inside the ZIP.
3. Display: 3840 × 2160, scaling 125 % (Settings > System > Display), mouse pointer speed as you normally use it. The runner records what
   Windows actually reports. You do not need to change anything for that.
4. Choices H, L, M, K, J and I open simulator windows and **move the mouse by themselves**. Do not use the computer while they run.
   Ctrl+Alt+Shift+F12, or moving the mouse yourself, stops all input at once (the run then reports it was stopped).
5. Close other heavy programs. A run started while another one is still open is refused (the desktop host is single-instance).

## The runs, in this order

Open the extracted folder `EightMax-Test-Workbench` and double-click `RUN-0370-MILESTONE6.2-TESTS.cmd`, or run the command shown from a
Command Prompt in that folder. When the menu asks for the mouse speed, press **N** (Normal, 1,200 px/s, the baseline).

| # | Menu choice | Command (same thing, no menu) | Expected time | What it checks |
|---|---|---|---|---|
| 1 | **H**, then **N** | `RUN-0370-MILESTONE6.2-TESTS.cmd H "%USERPROFILE%\Desktop\EM62" normal` | 45-55 min | The four option H workloads at 4K / 125 %: eight-max tournament 1 table and 2 tables, six-max cash 1 table (at least 4 hands) and 2 tables (at least 8 hands), 10 minutes each, every fault. Option H passed two of four in Milestone 6.1. The cash runs use the corrected invocation. |
| 2 | **L**, then **N** | `RUN-0370-MILESTONE6.2-TESTS.cmd L "%USERPROFILE%\Desktop\EM62" normal` | 25-30 min | The two one-table workloads that exceeded the harness memory slope limit (tournament 4.581 MB/min, cash 4.777 MB/min), again for 10 minutes each and judged exactly as in H. |
| 3 | **M**, then **N** | `RUN-0370-MILESTONE6.2-TESTS.cmd M "%USERPROFILE%\Desktop\EM62" normal` | 45-50 min | The same two workloads for 20 minutes each (diagnosis next to L). |
| 4 | **K**, then **N** | `RUN-0370-MILESTONE6.2-TESTS.cmd K "%USERPROFILE%\Desktop\EM62" normal` | 65-75 min | Heavy load: five tables (six-max tournament) and eight tables (eight-max tournament), 30 minutes each, every fault, with the press and activation trace of every press. |
| 5 | **J**, then **N** | `RUN-0370-MILESTONE6.2-TESTS.cmd J "%USERPROFILE%\Desktop\EM62" normal` | 25-30 min | Regression of the run that passed in Milestone 6.1: 2 tables, eight-max tournament, 20 minutes, memory judged. |
| 6 | **I**, then **N** | `RUN-0370-MILESTONE6.2-TESTS.cmd I "%USERPROFILE%\Desktop\EM62" normal` | 45-75 min | The complete acceptance (A to G and the Milestone 6.2 regressions T). |

If you have time for only one run, run **H**. Next come the one-table memory reruns **L** and **M**, then the heavy-load input check
**K**, then **J** and **I**.

## What to send back

At the end the window says PASSED or FAILED and opens the folder holding the diagnostic ZIP:
`Milestone0.37.0-M6.2-<date>-<time>-<mode>.zip` (in the folder you named, or in
`%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults\` when you used the menu). Please send each ZIP. It contains:

- `SUMMARY.txt`: every result. Its first lines are the display as Windows reported it during the run ("Display as Windows reports it:
  3840 x 2160 at 125 % ..."). If that line does not say 3840 x 2160 at 125 %, please mention it.
- `display.json`: resolution and scaling of each monitor and the pointer speed, as Windows reported them.
- For every gameplay run: its report, the raw memory samples of every process with its role and the Node flags the harness ran with,
  `abort-*.json` if a run stopped early, `host-trace-*.json`, boundary traces (frames as PNG) of any refused reading
  (`frame-mismatch` or a seating contradiction) and the press and activation trace of every unconfirmed or rejected press.

A part that could not run is reported NOT RUN (never passed); a part that runs past its limit is TIMED OUT. Ctrl+C stops the run and still
writes the ZIP. Exit codes: 0 PASS, 1 FAIL, 2 the runner failed, was interrupted or refused a setting, 5 the launcher could not start.

A FAILED run is just as useful: please send its ZIP too. Two known causes are not repaired in Milestone 6.2:

- The one-table harness memory slope. On CI a 10-minute one-table run can still exceed 2 MB/min, so H or L can fail on it (validation
  report, sections 4.4 to 4.8). M runs the same two workloads for 20 minutes beside L. A 10-minute two-table run of H can also fail
  when the system sampler's per-process judgement happens to apply (its samples span at least 600 s; section 4.8).
- A press can end a hand, and the simulator can show the next hand before the Workbench has read the frame that confirms the press.
  The table is then paused for review, and nothing is repeated. In a cash run this pause fails the stall check. The validation report
  explains it (section 5.3).

## The Milestone 6.1 seating trace (optional, private)

The fix for the hand 22 to 23 seating contradiction was built from the published event sequence, and a combined frame captured on CI was
replayed exactly. To replay **your** captured frame exactly, two files from the Milestone 6.1 diagnostic ZIP of the one-table tournament
(option H, `work-sustained-tournament-8max-1-tables-10min`) are needed: `boundary-M1-1-t1-g5-h23-seating-contradiction.json` and the
generation-5 simulator event log `fx-1\oracle-table-01-g5.jsonl`. They contain local details of your machine, so do not commit them to the
repository. Either send them through a private channel, or run the replay yourself from the extracted Milestone 6.2 folder (about
1 minute; no window, no input, no engine):

```
runtime\node\node.exe tools\boundary-replay-0370m62.cjs --trace "<folder>\boundary-M1-1-t1-g5-h23-seating-contradiction.json" --oracle "<folder>\fx-1\oracle-table-01-g5.jsonl" --out "%USERPROFILE%\Desktop\replay-h23.json"
```

and send `replay-h23.json`. It names the first frame where the hand, the revision or the seat values diverge from the simulator, and how.

No engine is started by these runs and decision execution stays disabled. Input goes only to the bundled simulator windows the run starts.
