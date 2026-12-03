# EightMax Test Workbench 0.37.0 Milestone 2 - Tests deferred to your computer

These tests need your own computer or your own judgement:

* Windows 11 Home x64, i7-13700F, 16 GB RAM, RTX 4060 Ti 8 GB;
* 3840 x 2160 at 125 % display scaling.

They were **not** run on your computer, and none of them is claimed as passed. For each test the table gives what was
tested instead and where.

This is the **repository copy**. It adds the Windows CI results of the released ZIP (SHA-256 `ef5db07c...`, run
47181183788; see `EightMax-0.37.0-Milestone-2-Validation.md`) to the copy inside the ZIP.

| # | Test | Why it needs your computer | What was tested instead |
|---|---|---|---|
| 1 | `RUN-0370-MILESTONE2-TESTS.cmd` F on the target PC, diagnostic ZIP sent back | This is the acceptance run on the real hardware, monitor and scaling | The same launcher, F, passed on GitHub-hosted Windows at 1920 x 1080 / 100 % and 1920 x 1080 / 125 %. The job that requested 3840 x 2160 / 125 % ran at **1024 x 768 / 125 %**: the virtual display has no 4K mode. **3840 x 2160 has not been tested anywhere.** |
| 2 | Setup dialog readable and usable at 3840 x 2160 / 125 % | Readability is a judgement on a physical 4K monitor. A hosted runner has a virtual display and no person. | On Windows CI the real dialog was opened from `START-POKER-SIMULATOR.cmd`, found and focused with UI Automation, and filled with the keyboard (the managed UI Automation client exposes its fields only as plain panes). Six-max and eight-max: the simulator started with the chosen format and autoplay and played with a clean audit. Screenshots at 1024 x 768 / 100 % are on the result branches. Nobody has looked at it on a 4K monitor. |
| 3 | Position labels readable at your table sizes and scaling | Same as 2 | Labels never overlap a region the Workbench reads (2-8 seats, v1 / v2 layouts). Frames with labels are read back exactly at 800, 960 and 1280 px (Linux), and by the Workbench in Windows CI. |
| 4 | Workbench plays six-max tables with real mouse input on your monitor at 125 % | Input timing and coordinates at your physical DPI and monitor arrangement | Real windows, capture and input on hosted Windows at 1920 x 1080 / 100 %: six-max 63 hands and eight-max 66 hands with no incorrect action, plus 2-table stability runs with closure, reopen and emergency stop; audit 0 problems. Not at 125 % with real input, not at 4K. Fake-host logic check on Linux. |
| 5 | Multi-monitor arrangement (tables on a second monitor, mixed scaling) | Hosted runners have one virtual monitor | Not tested. The coordinate code is unchanged from Milestone 4.0. |
| 6 | Long six-max sessions (hours, many tables) | Time limits of hosted runners; your CPU, RAM and GPU load | Campaigns and stability runs of minutes in CI. Thousands of headless six-max and eight-max hands under the audit. |
| 7 | Windows SmartScreen, antivirus and folder permissions on your PC | Depends on your installation | Unsigned scripts are the same as in Milestone 4.0. ZIP extraction into folders with spaces and non-ASCII names was tested in CI. |
| 8 | The Milestone 4.0 known defects in your environment (seat-state contradictions, refusals of untracked hands, unconfirmed input, the cross-window mouse press, deadline misses) | They were observed on real multi-table runs; their frequency depends on the machine | Not repaired. On hosted Windows, deadline misses and unconfirmed input still occur in both Milestone 2 and Milestone 1 at similar counts (validation report, 5.1). Seat-state contradictions and the cross-window press were not observed in the short CI runs, which is not evidence of a repair. |

What to send back after test 1: the ZIP
`%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M2-<date>-<time>-all.zip`.
For tests 2-4, a screenshot and a sentence on what you saw are enough.
