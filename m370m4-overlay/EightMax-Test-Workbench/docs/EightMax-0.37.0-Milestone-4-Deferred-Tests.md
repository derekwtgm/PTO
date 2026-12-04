# 0.37.0 Milestone 4: tests deferred to the target PC

The target PC runs Windows 11 Home on an i7-13700F with 16 GB of RAM and an RTX 4060 Ti, at 3840 × 2160 and 125 % scaling.

These tests need that physical PC or files only it has. **None of them has been run, and none is reported as passed.** For each one, the table says what was tested instead.

| # | test | why it needs the PC | tested instead |
|---|---|---|---|
| D1 | `RUN-0370-MILESTONE4-TESTS.cmd G` on the target PC, with the path of the unpacked EightMax 5.25 release (choice F part) | the real 5.25 release folder and the PC itself | Windows CI ran the launcher G non-interactively with the shipped 5.25 identity-only folder (validation report). Linux inspected the real unpacked 5.25 folder: verified, 7,176 of 7,176 files. |
| D2 | the Engine management section on the target PC: choose the real 5.25 folder, register, select, remove, open the folder's strategy databases | the real folder and the PC's browser | Chromium on Linux with the real 5.25 folder (development) and with the identity-only folder and the embedded 5.1 folder (test `engine-management-ui-0370m4`, also on Windows CI) |
| D3 | readability of the Engine management section at 3840 × 2160 / 125 % | a 4K monitor | Chromium at 1400 × 1000. Hosted runners could not set 3840 × 2160 in earlier milestones; the resolution actually set is recorded per CI job. |
| D4 | time to read a large engine folder (about 7,000 files, 100 MB) in the browser, with and without "Check every file" | the PC's disk and browser | Linux Chromium; command-line deep inspection of the real folder |
| D5 | Windows Defender with the real 5.25 folder present (the release notes say Defender may quarantine its unsigned programs). The Workbench only reads the folder. | the PC's Defender configuration | not testable on hosted runners |
| D6 | the Milestone 3 regression with real simulator windows on the PC (part of G) | the PC's desktop | Windows CI (launcher job, runner part "windows") |

The deferred tests of Milestones 1 to 3 that are still open stay open. Milestone 4 changes no gameplay, capture or input code.
