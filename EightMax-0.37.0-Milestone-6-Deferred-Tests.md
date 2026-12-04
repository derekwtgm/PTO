# EightMax Test Workbench 0.37.0 Milestone 6 — deferred physical tests

The tests below need the target PC, a person, or hardware that GitHub-hosted runners do not have. They were **not** run. Nothing in the Milestone 6 reports claims that the target PC or a 4K display was tested.

**Target PC** (from the brief):

- Windows 11 Home x64;
- Intel Core i7-13700F;
- 16 GB RAM;
- NVIDIA RTX 4060 Ti;
- 3840 × 2160 at 125 % scaling.

**CI machines:** GitHub-hosted `windows-latest`:

- Windows Server 2025 Datacenter;
- no GPU;
- a Hyper-V virtual display set by the workflow (resolution and scaling are recorded per job).
- that virtual display does **not** offer 3840 × 2160: Windows CI run 47412019320 requested it and got `DISP_CHANGE_BADMODE`, so the job ran at 1024 × 768 at 125 %, too small for two 800-pixel tables (the Workbench refused every press to the off-screen table, correctly). Later runs use 1920 × 1080 at 100 % and 125 %. **4K is untested.**

| # | Test | Why it is deferred | How to run it |
|---|---|---|---|
| P1 | `RUN-0370-MILESTONE6-TESTS.cmd` I (everything) on the target PC | the target PC is not available to CI | double-click, press I, then N; send the ZIP |
| P2 | `RUN-0370-MILESTONE6-TESTS.cmd` H (sustained, 1 and 2 tables, 10 minutes each) on the target PC at 3840 × 2160, 125 % | 4K at 125 % with a real GPU and a physical monitor cannot be reproduced on a virtual display | press H, then N |
| P3 | 5 and 8 tables for 30 minutes on the target PC | as P2; CI ran them on a virtual 1920 × 1080 display | `node tools\gameplay-acceptance-0362m3.cjs --suite stability --tables 5 --seconds 1800 --faults all` (the same with 8) |
| P4 | Fast mouse speed on real windows at 4K | as P2 | press G, then F |
| P5 | Setup dialog readable at 125 % on 3840 × 2160: the "Resume saved tournament (file)" row and the Browse and Cancel buttons | needs a person looking at the physical screen | `START-POKER-SIMULATOR.cmd` |
| P6 | Windows Narrator reads the names and descriptions of the new controls | needs a person and audio; CI reads the same names and description through MSAA (what a screen reader is given), but no screen reader spoke them | Narrator on (Ctrl+Win+Enter), Tab through the dialog |
| P7 | Emergency stop by moving the physical mouse during a sustained run | CI uses the hotkey and the injected fault; a real hand on a real mouse is not available | during P2, move the mouse; all input must stop at once |
| P8 | A real focus change by another application (for example, a notification taking the focus) during play | CI injects the focus loss; a real third-party window was not used | during P2, open another window; no press may reach it (press interlock) |
