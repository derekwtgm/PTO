# EightMax Test Workbench 0.37.0 Milestone 3 - Tests deferred to your computer

These tests need your own computer or your own judgement:

* Windows 11 Home x64, i7-13700F, 16 GB RAM, RTX 4060 Ti 8 GB;
* 3840 x 2160 at 125 % display scaling.

**Status (repository copy).** Test 1 has been run on your computer: **PASS** on 2026-12-03, at 125 % scaling (the resolution was not
recorded). See section 6 of the validation report. Tests 2 to 8 have **not** been run on your computer, and none of them is claimed as
passed. For each test the table gives what was tested instead and where.

| # | Test | Why it needs your computer | What was tested instead |
|---|---|---|---|
| 1 | `RUN-0370-MILESTONE3-TESTS.cmd` F on the target PC, diagnostic ZIP sent back | This is the acceptance run on the real hardware, monitor and scaling | The same launcher, F, ran on GitHub-hosted Windows runners at the desktops listed in the validation report. That includes part E: real simulator windows playing cash sessions and tournaments. |
| 2 | The setup dialog, now two columns (960 x 470 at 100 %, the cash group on the right), fully visible and readable at 3840 x 2160 / 125 % | Readability, and whether the dialog fits a smaller or scaled screen, is a judgement on a physical monitor | The dialog was driven on Windows CI for all four formats (format, autoplay, start), with screenshots. The PowerShell parser accepts the script. The cash settings it passes were checked through the simulator command line. |
| 3 | The two cash panels on the tables (session top right, seats bottom left) readable at your table sizes and scaling | Same as 2 | The panels lie outside every region the Workbench reads, for 6 and 8 seats. Drawing them changes no pixel the reader uses at 800, 960 and 1440 px. The text was checked as rendered. |
| 4 | The Workbench plays cash tables with real mouse input on your monitor at 125 %, with the cash settings entered in Simulator controls | Input timing and coordinates at your physical DPI and monitor arrangement | Real windows, capture and input on hosted Windows (the `--suite cash` gameplay job, six-max and eight-max; see the validation report for the desktop size). Fake-host check on Linux. Frame-by-frame reading of cash sessions on Linux. |
| 5 | Long cash sessions (hours, many tables, many rebuys) on your machine | Time limits of hosted runners; your CPU, RAM and GPU load | A 20,000-hand headless session per format and at least 10,000 audited headless hands per format. CI windows ran sessions of minutes. |
| 6 | Multi-monitor arrangement (tables on a second monitor, mixed scaling) | Hosted runners have one virtual monitor | Not tested. The coordinate code is unchanged from Milestone 4.0. |
| 7 | Windows SmartScreen, antivirus and folder permissions on your PC | Depends on your installation | The unsigned scripts are handled as in Milestone 4.0. ZIP extraction into folders with spaces and non-ASCII names was tested in CI. |
| 8 | The carried Milestone 4.0 known defects in your environment: seat-state contradictions, refusals of untracked hands, unconfirmed input, the cross-window mouse press, deadline misses, intermittent input-driver failures | They were observed on real multi-table runs; how often they occur depends on the machine | Not repaired in Milestone 3 (none blocked correct cash play in the tests). The CI full acceptance compares Milestone 3 with Milestone 2 on the same runner type. See the validation report. |

What to send back after test 1: the ZIP
`%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults\Milestone0.37.0-M3-<date>-<time>-all.zip`.
For tests 2-4, a screenshot and a sentence on what you saw are enough.
