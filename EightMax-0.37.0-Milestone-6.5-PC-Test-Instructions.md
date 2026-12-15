# EightMax Test Workbench 0.37.0 Milestone 6.5: runs that need your PC

Milestone 6.5 adds EightMax solver 5.36 (the default engine, build 7f8469d8a33cab7f) next to the unchanged 5.35, an engine manager
(install, verify, select and roll back an engine without touching the application folder) and the measurements that only real hardware
can give. The continuous-integration machines (GitHub) run everything else: the test suites, the startup checks, the clean-machine check,
the user-interface tests (including the 6.5 Solver Analysis panel at 3840 x 2160 and 125 %, in a browser on Linux) and 1-hour and 4-hour
endurance runs. This page lists only the runs that need **your** PC:
Windows 11, i7-13700F (24 threads), RTX 4060 Ti 8 GB, 16 GB RAM, a 3840 x 2160 monitor at 125 %.

Nothing the solver returns is ever sent to a table: decision execution stays disabled. No result claims to be game-theory optimal.

**Nothing needs to be installed.** The tests use only the Node.js inside the package (`runtime\node\node.exe`); choice S uses no Node.js
at all. **Python is not needed** (your PC has none, and that is fine). Do not install anything for these tests.

## 1. Download and extract (about 10 minutes)

Use **short folders directly on drive C:**. Milestone 6.4 failed to extract on your PC in a deep folder ("Error 0x80010135: Path too
long"); the folders below keep every path well inside the Windows limit.

1. From the branch `workbench-0370-milestone-6.5` download `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip` and
   `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip.sha256`.
   From the branch `eightmax-5.36`, folder `release-5.36`, download `EightMax-Windows-5.36.zip` (the EightMax 5.36 release; it is only
   used by the engine install test, choice E).
2. Check both downloads in a Command Prompt, in the download folder:
   - `certutil -hashfile EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip SHA256` must print the value in
     `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip.sha256`.
   - `certutil -hashfile EightMax-Windows-5.36.zip SHA256` must print
     `5ebd762378bbb96bb5c34e6d1a4d444f41e9ef247b0f83d922ae6d0ee0f4fe77`.

   If a value differs, stop and send both lines.
3. Right-click `EightMax-Test-Workbench-0.37.0-Milestone-6.5.zip`, "Extract All...", and change the destination to exactly
   **`C:\EM65`** (delete the folder name Windows proposes). Afterwards `C:\EM65\EightMax-Test-Workbench\RUN-0370-MILESTONE6.5-TESTS.cmd`
   must exist.
4. Right-click `EightMax-Windows-5.36.zip`, "Extract All...", destination exactly **`C:\EM536`**. Afterwards
   `C:\EM536\EightMax\mwcli.exe` must exist.
5. Create the empty folder **`C:\EM65\results`**. Every run below writes its results there (never inside the application folder).
6. **Microsoft Defender / SmartScreen.** The scripts and programs are not code-signed. If SmartScreen asks, choose "More info" and then
   "Run anyway". If Defender reports a threat, stop and send the exact message.
7. For the long runs (T and D): Settings, System, Power, set "Screen and sleep" to **Never** while they run, keep the PC on mains power,
   and close games, video and other heavy programs. Run the choices **one at a time**: two at once would distort each other's numbers.

## 2. The runs

Open a Command Prompt and go to the application folder:

```
cd /d C:\EM65\EightMax-Test-Workbench
```

Then run the commands below one after the other. (Double-clicking `RUN-0370-MILESTONE6.5-TESTS.cmd` shows the same choices as a menu;
then results go to `%LOCALAPPDATA%\EightMax-Test-Workbench\TestResults` instead, so the commands below are easier.)

| # | Choice | Command | Time | Why it needs your PC |
|---|---|---|---|---|
| 1 | **S** standalone solvers | `RUN-0370-MILESTONE6.5-TESTS.cmd S C:\EM65\results` | 1-3 min | EightMax 5.36 and 5.35 **alone** (no Workbench code, no Node.js) on your i7-13700F, compared bit for bit with the committed expectations |
| 2 | **E** engine install / rollback | `RUN-0370-MILESTONE6.5-TESTS.cmd E C:\EM65\results` | 2-10 min | The engine manager on Windows 11 with the real 5.36 release. When it asks `Folder:`, type **`C:\EM536\EightMax`** and press Enter. It uses a data folder of its own, so your own engine selection is not touched |
| 3 | **G** GPU benchmark | `RUN-0370-MILESTONE6.5-TESTS.cmd G C:\EM65\results` | 10-60 min | Equity on CPU, CUDA and OpenCL on the RTX 4060 Ti, with agreement checks. The CI machines have no GPU |
| 4 | **V** 4K user interface | `RUN-0370-MILESTONE6.5-TESTS.cmd V C:\EM65\results` | 35-60 min | The Milestone 6.4 4K display check (simulator windows on your real monitor at 3840 x 2160 and 125 %). **The mouse moves by itself: do not touch mouse or keyboard.** Ctrl+Alt+Shift+F12 stops all input. V also lists the 6.5 Solver Analysis panel check: on Windows it is always reported **NOT RUN** (it is a browser test that needs the Linux solver builds; the CI machines run it). So V ends with exit 1 and RESULT NOT RUN even when the 4K display check passed: that is expected, send it as it is |
| 5 | **T** thread sweep | `RUN-0370-MILESTONE6.5-TESTS.cmd T C:\EM65\results` | 1-6 hours | The solver with 1, 2, 4, 6, 8, 12, 16 and 24 threads. The CI machines stop at 4 |
| 6 | **D** 8-hour endurance | `RUN-0370-MILESTONE6.5-TESTS.cmd D C:\EM65\results` | about 8 h 30 min | Eight unattended hours of the analysis service with resource sampling and fault injection. A CI job stops after 6 hours. Start it in the evening; the PC must stay on |

Runs 1 to 4 take about 2 hours together. T and D are best started when you leave the PC alone (for example T in the morning, D
overnight). If you can do only part of the list, the order above is the order of importance for the short runs; T and D are both needed.

At the end of each run the window prints a RESULT line (PASS, FAIL or NOT RUN, with the count of SKIPPED tests and NOT RUN items) and the
path of its results folder and diagnostic ZIP (`Milestone0.37.0-M6.5-<date>-<time>-<mode>.zip`). Choice S is the exception: it writes
only the folders `StandaloneSolverCheck-5.36` and `StandaloneSolverCheck-5.35` (each with a `result.txt` ending in `RESULT OK`), no
diagnostic ZIP. Exit codes: 0 PASS, 1 FAIL or NOT RUN,
2 the test runner failed or was interrupted, 4 a standalone check could not run (S), 5 the launcher could not start. A part that could not
run is reported NOT RUN, never passed; a part that runs past its limit is TIMED OUT. A failure is a result too: do not repeat a run to get a
pass, send what it produced.

If a run is interrupted (power cut, Windows update), note which one and start it again; the earlier attempt stays in its own folder.

## 3. What to send back: one ZIP

When all runs have finished:

1. In Explorer, right-click the folder `C:\EM65\results`, "Send to", "Compressed (zipped) folder". Rename the file to
   **`EM65-PC-results.zip`**. It holds every run, including the diagnostic ZIPs and both `StandaloneSolverCheck-5.3x\result.txt`.
2. Send that one file, together with a short note:
   - which runs you did, and any run you stopped or that was interrupted;
   - for V: whether the simulator windows of the 4K display check looked right on your monitor (text not cut off, nothing
     overlapping), and that V reported the 6.5 Solver Analysis panel check as NOT RUN (expected on Windows, see run 4);
   - any Defender or SmartScreen message you saw.

The ZIP contains machine-local details such as folder paths and process identities: send it directly, do not post it publicly.

Afterwards you can delete `C:\EM65` and `C:\EM536`. Nothing was installed: the engine test kept its engine data in a folder of its own
under `C:\EM65\results`, and your own engine selection was not touched.
