# EightMax Test Workbench 0.37.0 Milestone 6.4: runs that need your PC

Milestone 6.4 adds an **offline** solver analysis: recorded simulator hands are replayed and each decision is analysed by the bundled
EightMax 5.35 solver (`solvers\eightmax-5.35\mwcli.exe`) or looked up in its pinned charts. Nothing the solver returns is ever sent to a
table, and decision execution stays disabled. Every executable and every gameplay, input, capture, simulator and host source file is
byte-identical to Milestone 6.3, which passed L and V on your PC on 11 December 2026; `START.html` was rebuilt only to add the Solver
analysis section.

The Milestone 6.4 parts were run on Linux (development container) and, as far as CI allows, on GitHub-hosted Windows machines (Windows
Server, 4 logical processors, 16 GB, **no GPU**); on Windows, option U ran all 134 native cells of the expanded matrix on the release ZIP in release runs 5 and 6, with the same results as on Linux (the development rounds had run a 10-cell subset). **EightMax 5.35 has never run on your PC**, and the CI machines are not Windows 11, have no RTX 4060 Ti and
no real 4K monitor. The runs below are what only your PC can show.

## Before you start

1. Download `EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip` from the branch `workbench-0370-milestone-6.4` and check it in a Command
   Prompt:
   `certutil -hashfile EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip SHA256` must print
   `adb50299cfc19cf6a51db3b472bff413de1e2fd3e53883e051844b52ee4b2fe2` (also in `EightMax-Test-Workbench-0.37.0-Milestone-6.4.zip.sha256`).
2. **Microsoft Defender.** On your PC Defender reported `Trojan:Script/Ulthar.A!ml` for an earlier 6.3 ZIP. That is a
   machine-learning verdict on a script file; a scan on a GitHub-hosted Windows machine with current definitions found nothing. This
   ZIP also adds a new program, `solvers\eightmax-5.35\mwcli.exe` (SHA-256 `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841`,
   the unchanged `mwcli.exe` of the EightMax 5.35 release). A scan of this exact ZIP on a GitHub-hosted Windows machine (Defender run 48947273682: engine 1.1.26110.6, signatures 1.465.53.0, every exclusion removed, cloud lookup on, samples never sent) found no threats in the ZIP or in the extracted files, `mwcli.exe` included, and a browser-style download save kept the file unchanged. Your PC, with its own settings and cloud verdicts, can still decide differently.
   - Allow the ZIP only if its SHA-256 is the one above.
   - If you can, report the file to Microsoft as an incorrect detection (https://www.microsoft.com/en-us/wdsi/filesubmission).
   - If Defender names any threat other than an `!ml` verdict on a script, or flags `mwcli.exe`, stop and say so (with the exact
     message).
3. Extract into a **new, empty** folder (right-click, "Extract All"). Do not run anything from inside the ZIP. Nothing needs to be
   installed. The bundled Node.js runs the tests, and Python is **not** needed: when Python is missing, the first integration test
   uses the committed Python spec instead and says so.
4. Display: 3840 x 2160 at 125 % (only needed for step 5 and for V).
5. If SmartScreen asks, choose "More info" and then "Run anyway". The scripts and programs are not code-signed.

## The runs, in this order

Open the extracted folder `EightMax-Test-Workbench` and double-click `RUN-0370-MILESTONE6.4-TESTS.cmd`, or run the command from a Command
Prompt in that folder. Choices A, N, U and W open no window and never move the mouse.

| # | Choice | Command (same thing, no menu) | Expected time | What it shows |
|---|---|---|---|---|
| 1 | **A** | `RUN-0370-MILESTONE6.4-TESTS.cmd A "%USERPROFILE%\Desktop\EM64"` | 1-2 min | The startup checks on your PC: the 6.4 files, the bundled solver's SHA-256 and build `2e68f567199245a4`, the pinned chart files, the unchanged 5.1 rollback. If Defender or SmartScreen blocks `mwcli.exe`, this is where it shows |
| 2 | `STANDALONE-SOLVER-CHECK.cmd` | `STANDALONE-SOLVER-CHECK.cmd 500000 "%USERPROFILE%\Desktop\EM64\standalone"` | 1-2 min | The solver **alone** (no Workbench code) on the first integration decision, compared with the committed expectations. Expected: `ok` lines for the program, the build id, the trained state SHA-256 and the four EV bits; `ok   node output identical apart from the line ending` (Windows writes CRLF); the last line `RESULT: the solver alone reproduces the committed expectations`; exit 0 (`echo %ERRORLEVEL%` right after it) |
| 3 | **N** | `RUN-0370-MILESTONE6.4-TESTS.cmd N "%USERPROFILE%\Desktop\EM64"` | 5-15 min | The solver analysis tests and the **first integration test** on your CPU: the Workbench result and the solver alone must agree bit for bit, and must equal the Linux and CI results |
| 4 | **W** | `RUN-0370-MILESTONE6.4-TESTS.cmd W "%USERPROFILE%\Desktop\EM64"` | 15-30 min | Solver timings, memory and repeat stability **on your PC**, and the fault tests (crash, timeout, cancel, missing or modified files, bad hand histories, corrupt solver output) |
| 5 | `RUN-SOLVER-ANALYSIS.cmd` | double-click it | 5-10 min | It opens START.html with the section **Solver analysis (0.37 M6.4, offline replay)** connected. Press **Import recorded hands (.jsonl / .json)** and choose `examples\solver-analysis\hands\first-integration-bb-vs-co-open-2.5.jsonl`. Then choose Hand 1, the Decision of the big blind (action 7), Source **native calculation**, Deals 2000000, and press **Request analysis**; after a few seconds press **Cancel**. Check: is everything readable at 3840 x 2160 and 125 %? Does Cancel stop it within a few seconds? Then request it again with Deals 500000 (about 30 s). The frequencies must be fold 0.36 %, call 4.23 %, raise to 7.5 60.13 %, all-in 35.28 %, the same as on Linux and CI |
| 6 | **U** | `RUN-0370-MILESTONE6.4-TESTS.cmd U "%USERPROFILE%\Desktop\EM64"` | 20-60 min | The expanded validation matrix (both table sizes, tournament and cash, every position, 5-100 BB, every street) with native calculations on your CPU |
| 7 | GPU | in the extracted folder: `solvers\eightmax-5.35\mwcli.exe --cuda-info` and `solvers\eightmax-5.35\mwcli.exe --opencl-info` | seconds | Whether the solver sees the RTX 4060 Ti. Please paste the two lines. The analysis trains on the CPU either way: the solver uses the GPU only for some equity work |
| 8 | optional: **V** | `RUN-0370-MILESTONE6.4-TESTS.cmd V "%USERPROFILE%\Desktop\EM64"`, then **N** for the mouse speed | 35-40 min | The 4K gameplay check, as in 6.3. Gameplay did not change, so this is a regression check only. **The mouse moves by itself.** Ctrl+Alt+Shift+F12 stops all input |

## What to report

At the end the window says PASSED or FAILED and opens the folder with the diagnostic ZIP
(`Milestone0.37.0-M6.4-<date>-<time>-<mode>.zip`).

- From each `SUMMARY.txt`: the RESULT line and the names of any failed checks.
- From step 2: the last lines of the window (the `ok` / `DIFFERENT` lines and the RESULT line), and the exit code shown by
  `echo %ERRORLEVEL%` right after the check.
- From W: the training time for 500,000 deals, and the peak memory (in `performance.md` inside the ZIP).
- From step 5: whether the section is readable and whether Cancel stopped the calculation.
- From step 7: the two GPU lines.
- Keep the diagnostic ZIPs and do not post them publicly. They contain machine-local details (folder paths, process identities). The
  analysis results themselves show the solver path relative to the application folder, not your folder names.

A part that could not run is reported NOT RUN (never passed); a part that runs past its limit is TIMED OUT. Exit codes: 0 PASS, 1 FAIL,
2 the runner failed, was interrupted or refused a setting, 5 the launcher could not start.

Known behaviours that are not defects:
- `threads-not-used`: the analysis asks for 2 threads, but the solver's default training stream runs on one. That is the solver's
  design, and it keeps results identical across machines. The option **Training streams: deal** uses more threads, but it computes a
  different (also reproducible) sample.
- `influence-substantial`, `fallback-share-high`: at these budgets the solver's EVs lean on fallback strategies. The result says so
  and claims no accuracy.
- `no-strategy-row` / `strategy-not-trained` on turn and river spots in U: the deal budget did not train that hand at that node. Nothing
  is recommended there.

## What your PC shows that CI cannot

- The bundled `mwcli.exe` on Windows 11 and an i7-13700F. On CI it reproduced the Linux results bit for bit, but it never ran on your PC.
- Solver speed and memory with 16 GB and your background programs. The CI machines have 4 logical processors, and the default training
  stream uses one thread either way.
- The RTX 4060 Ti (`--cuda-info`): the CI machines have no GPU.
- Defender and SmartScreen with your settings.
- The Solver Analysis section on a real 3840 x 2160 monitor at 125 %.
