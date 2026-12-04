# 0.37.0 Milestone 5: tests deferred to the target PC

The target PC runs Windows 11 Home on an i7-13700F with 16 GB of RAM and an RTX 4060 Ti, at 3840 × 2160 and 125 % scaling.

These tests need that physical PC or its monitor. **None of them has been run, and none is reported as passed.** For each one, the table says what was tested instead.

| # | test | why it needs the PC | tested instead |
|---|---|---|---|
| D1 | `RUN-0370-MILESTONE5-TESTS.cmd G` on the target PC | the PC itself (desktop, drivers, Defender, timing) | Windows CI ran the launcher G non-interactively on hosted Windows runners (validation report). Linux ran every mode except `windows`. |
| D2 | the simulator's tournament panels and the setup dialog's **Tournament structure** group at 3840 × 2160 / 125 % | a 4K monitor | Windows CI at the resolutions recorded per job; hosted runners could not set 3840 × 2160 in earlier milestones. |
| D3 | readability of the dashboard section "Tournament structure and ICM" at 3840 × 2160 / 125 % | a 4K monitor | Chromium at 1400 × 1000 (test `tournament-ui-0370m5`, on Linux and Windows CI). |
| D4 | a long time-based tournament (for example `standard-time`, levels of 10 minutes, over an hour) with the Workbench in real windows, including a 5-minute break | the duration; CI uses hand-count levels so tournaments finish within the job budget | the headless campaign (time structures on a simulated clock, 1,000 tournaments per format); `tournament-session-windows-0370m5` and the gameplay matrix in real windows with hand-count levels. |
| D5 | typing `pause`, `resume`, `save`, `restart` in the simulator console by hand | an operator at the console | the same commands are sent on standard input by `tournament-session-windows-0370m5` on Windows CI, and by the session tests on Linux. |
| D6 | resuming a saved tournament from the setup dialog | not offered: the dialog does not yet have a resume field (command line `--resume-from` only) | `--resume-from` in real windows on Windows CI. |

The deferred tests of Milestones 1 to 4 that are still open stay open. Milestone 5 does not change capture, input or the decision path.
