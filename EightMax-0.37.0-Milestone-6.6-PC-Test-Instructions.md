# EightMax Test Workbench 0.37.0 Milestone 6.6 and EightMax 5.37: runs that need your PC

Milestone 6.6 bundles EightMax solver 5.37 (build `7f6da16c6019e6a4`) as the default engine of the Workbench. EightMax 5.36, 5.35
(legacy) and the 5.1 rollback stay selectable with `ENGINES.cmd`. The continuous-integration machines (GitHub) run most tests, but
they have no GPU, only 4 CPUs, a 6-hour job limit and no 4K monitor. This page lists only the runs that need **your** PC:
Windows 11 x64, i7-13700F (24 threads), RTX 4060 Ti 8 GB, 16 GB RAM, a 3840 x 2160 monitor at 125 %.

Nothing the solver returns is ever sent to a table: decision execution stays disabled. No result claims to be game-theory optimal,
and no accuracy percentage is stated anywhere.

**Nothing needs to be installed.** The Workbench tests use only the Node.js inside the package (`runtime\node\node.exe`). The 5.37
checks use only Windows PowerShell 5.1 (part of Windows 11) and the programs of the 5.37 folder. **Python is not needed.**

## 1. What these runs fill in

Each run below fills in a result that is NOT RUN or BLOCKED today. None of these items is counted as a pass until your results
come back.

| Run on your PC | What it fills in | State today | Record |
|---|---|---|---|
| 5.37 thread and GPU checks: threads part | Thread sweep 1, 2, 4, 6, 8, 12, 16 and 24 threads on the i7-13700F: time, speed, memory, and whether every thread count gives the same result | NOT RUN. The CI ran only 4-CPU hosted runners (1, 2, 4 and 8 threads). The thread defaults stay provisional until the PC results exist | branch eightmax-5.37, `EightMax/PC-TESTS-5.37.md`; `EightMax-0.37.0-Milestone-6.6-CPU-GPU-Memory-Report.md` section 7 |
| 5.37 thread and GPU checks: GPU part | CUDA and OpenCL on the RTX 4060 Ti, each compared with the CPU, plus the desktop program's GPU self-test (`EightMax.exe --gpu-test`) | NOT RUN. No GPU result exists for 5.37 (BLOCKED on CI: hosted runners have no GPU) | branch eightmax-5.37, `EightMax/RELEASE-5.37.md`; `EightMax/T-CI-5.37-ROUND-3.md` |
| 5.37 thread and GPU checks: heads-up workload | Heads-up DCFR solves of the **shipped** `mwcli.exe` on your PC, at every thread count, with the core it used and the solution SHA-256 | NOT RUN. The CI thread and checkpoint results on Windows came from a build made on the runner (MSYS2), not from the shipped `mwcli.exe` | branch eightmax-5.37, `EightMax/RELEASE-5.37.md` (release state table) |
| Workbench 6.6 choice I (A, X, E, S) | The Milestone 6.6 checks on Windows 11 with the bundled 5.37: startup verification, every 6.6 test suite, one compatibility cell per bundled engine (5.37, 5.36, 5.35, 5.1 rollback), and 5.37 alone without any Workbench code | NOT RUN on your PC. On CI, release CI round r7 (run 49964783825, the published build) is PASS 8: the clean-folder full suite on a hosted Windows runner (2158 tests, 1973 pass, 0 fail, 185 skipped; skipped tests are not passes) and the five engine cells. A hosted runner is not your PC: it has no GPU, only 4 CPUs and no 4K monitor | `dev-records-0.37.0-M6.6/release-ci-r7/README.md`; rounds r1 to r6 in `release-ci-r1/` to `release-ci-r6/` |
| 8-hour endurance | Eight unattended hours of the analysis service with 22 jobs per cycle, resource sampling and leak rules | NOT RUN on your PC; BLOCKED on CI (hosted jobs stop at 6 hours). The shorter profiles passed on hosted runners in round e5 on the published build's tree (run 49964783859): Linux 1 h PASS, Windows 1 h PASS, Windows 4 h PASS. Earlier rounds stay on record: e1 Linux 1 h and 4 h PASS, Windows NOT RUN (workflow defect); e2 NOT RUN (runner lost); e3 1 h FAIL (harness defect) and 4 h CANCELLED; e4 1 h FAIL and 4 h FAIL (a strategy-store product defect, fixed in the published build). A 1 h or 4 h PASS does not replace the 8-hour run | `EightMax-0.37.0-Milestone-6.6-Endurance-Report.md`; `docs/ENDURANCE-0.37.0-M6.6.md` section 4 in the package; `dev-records-0.37.0-M6.6/endurance-e1/` to `endurance-e5/` |
| 4K display check (choice V of the 6.5 menu) | The Milestone 6.4 simulator display check on your real monitor at 3840 x 2160 and 125 % | NOT RUN for 6.6: only a PC with a 3840 x 2160 monitor can run it | `READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt` (choice O); `READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt` (choice V) |
| A look at the 6.6 Solver Analysis panel at 4K (manual) | Your own view of the new 6.6 panel parts on the real monitor. This is a note from you, not a test result | The automated 4K panel test is a browser test that runs on Linux only (3072 x 1728 CSS px at scale 1.25) | `docs/UI-0.37.0-M6.6.md` in the package |

**Two things these runs do NOT fill in** (they stay open, and no PC run here can close them):

- **Heads-up identity of the shipped Windows `mwcli.exe` against 5.36: stays NOT RUN.** The 5.37 PC script checks that the heads-up
  result is the same at every thread count **on your PC**; it does not compare it with 5.36 (branch eightmax-5.37,
  `EightMax/PC-TESTS-5.37.md`, "Verdicts"). No CI round ran the heads-up identity on Windows (branch eightmax-5.37,
  `EightMax/RELEASE-5.37.md`, release state table; `EightMax-0.37.0-Milestone-6.6-CPU-GPU-Memory-Report.md` section 7).
  The automatic heads-up core on a processor with AVX2 and FMA is `avx2`. By design its result bits differ from the Linux `gen` core
  (branch eightmax-5.37, `EightMax/PC-TESTS-5.37.md`, "Verdicts"). `threads-pc.json` records the core that ran.
- **c1d520 stays an OPEN FAIL.** This is the automatic AVX2+FMA heads-up core of `EightMax.exe` on the Windows CI runner: raked
  difference 8.674e-3 against the bound 6.450e-3, and the bound is not widened (branch eightmax-5.37, `EightMax/RELEASE-5.37.md`;
  `EightMax/WINDOWS-REGRESSION-FIXES-5.37.md` sections 4 and 8). The PC scripts do not run that check. For this reason 5.37 is
  released but **not fully accepted**.

## 2. Download (about 10 minutes)

Download these files into one folder, for example `Downloads`:

| File | Needed? | Link |
|---|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip` | **yes** | https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip |
| `DELIVERABLES-0.37.0-Milestone-6.6.sha256` (the expected SHA-256 values of the 6.6 files) | **yes** | https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/DELIVERABLES-0.37.0-Milestone-6.6.sha256 |
| `EightMax-Windows-5.37.zip` (the EightMax 5.37 release; it holds the thread and GPU check) | **yes** | https://github.com/derekwtgm/PTO/raw/eightmax-5.37/release-5.37/EightMax-Windows-5.37.zip |
| `EightMax-Windows-5.37.sha256` | optional (the values are also below) | https://github.com/derekwtgm/PTO/raw/eightmax-5.37/release-5.37/EightMax-Windows-5.37.sha256 |
| `EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip` (screenshots and compressed run logs of the 6.5 and 6.6 development evidence) | optional: no program needs it | https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip |
| `EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip` (combined package) | optional: an alternative to the 6.6 ZIP, see below | https://github.com/derekwtgm/PTO/raw/workbench-0370-milestone-6.6/EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip |

About the combined package: its `EightMax-Test-Workbench\` folder holds the same files, byte for byte, as the 6.6 ZIP. Beside that
folder it has an `EightMax-5.37\` folder with five 5.37 documents, and at its top level a `READ-ME.txt`
(`tools/make-release-0370m66.py` in the 6.6 package). Release CI round r7 built it twice byte-identical and verified it (PASS,
`dev-records-0.37.0-M6.6/release-ci-r7/README.md`), and it is published beside the 6.6 ZIP. It does **not** contain the 5.37 programs
or the thread and GPU check, so you need `EightMax-Windows-5.37.zip` either way. This page uses the 6.6 ZIP. If you use the
combined package instead, extract it to `C:\EM66` too: the Workbench folder is then `C:\EM66\EightMax-Test-Workbench` as well.

## 3. Check the downloads (SHA-256)

Open **Windows PowerShell** (Start, type `PowerShell`) and go to the download folder:

```
cd $HOME\Downloads
Get-FileHash .\EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip -Algorithm SHA256
Get-FileHash .\EightMax-Windows-5.37.zip -Algorithm SHA256
```

Check every other file you downloaded the same way. Each `Hash` must equal its expected value. PowerShell prints capital letters; that is the same value.

| File | Expected SHA-256 |
|---|---|
| `EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip` (95,675,811 bytes) | `5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9` |
| `EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip` (if downloaded; 13,240,511 bytes) | `6185343f55134dec98ef946fb4f1fc7a4bbdcfa3c0472ecdb56ac3e23d596d8b` |
| `EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.zip` (if downloaded; 95,745,180 bytes) | `abfc6716a61353207241de1ebd80a4ae198ff880f5032f9abed9653bd1b4471c` |
| `EightMax-Windows-5.37.zip` (103,575,837 bytes) | `99363813d434a2aa373ced99b5d188de09aa0892a30e7ffc6d5c15e9ffd44f01` |
| `EightMax-5.37-evidence-beside.zip` (not needed for these runs) | `35e326268d42b36d88c42242a6e242d482768b5f2067ac64ab484f9ea51cbd5b` |

(The 6.6 values: `DELIVERABLES-0.37.0-Milestone-6.6.sha256`, `BUILD-IDENTITY-0.37.0-Milestone-6.6.json` and
`EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.identity.json`; release CI round r7, `dev-records-0.37.0-M6.6/release-ci-r7/README.md`.
The 5.37 values: branch eightmax-5.37, `release-5.37/EightMax-Windows-5.37.sha256` and `EightMax/RELEASE-5.37.md`.)

To let PowerShell compare a value for you (`True` means equal):

```
(Get-FileHash .\EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip -Algorithm SHA256).Hash -eq '5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9'
(Get-FileHash .\EightMax-Windows-5.37.zip -Algorithm SHA256).Hash -eq '99363813d434a2aa373ced99b5d188de09aa0892a30e7ffc6d5c15e9ffd44f01'
```

**If any value differs, stop.** Do not extract that file. Send the printed line and the file name.

## 4. Extract (short folders on drive C:)

Use **short folders directly on drive C:**. A deep target folder once made Windows Explorer fail with "Path too long" (Milestone
6.4). Every path in the 6.6 ZIP is at most 120 characters, including its top folder (`READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt`;
`BUILD-IDENTITY-0.37.0-Milestone-6.6.json`: 2696 entries, the longest 120 characters). Every entry path in the 5.37 ZIP is at most 120 characters
(branch eightmax-5.37, `EightMax/RELEASE-5.37.md`, "Release archive").

1. Right-click `EightMax-Test-Workbench-0.37.0-Milestone-6.6.zip`, choose "Extract All...", and change the destination to exactly
   **`C:\EM66`** (delete the folder name Windows proposes). Afterwards
   `C:\EM66\EightMax-Test-Workbench\RUN-0370-MILESTONE6.6-TESTS.cmd` must exist.
2. Right-click `EightMax-Windows-5.37.zip`, choose "Extract All...", destination exactly **`C:\EM537`**. Afterwards
   `C:\EM537\EightMax\Run 5.37 thread and GPU checks on this PC.bat` must exist.
3. Optional, only if you downloaded it: extract `EightMax-Test-Workbench-0.37.0-Milestone-6.6-evidence-beside.zip` into a **folder of
   its own**, for example `C:\EM66-evidence`. **Never extract it into `C:\EM66\EightMax-Test-Workbench`.** The Workbench checks that
   its folder holds exactly the files its `SHA256SUMS.txt` lists, so extra files there make its release checks (choice A) fail.
4. Create the empty folder **`C:\EM66\results`**. The Workbench runs below write their results there, never inside the application
   folder.

## 5. Before you start: Defender, power, other programs

- **Microsoft Defender / SmartScreen.** The scripts and programs are not code-signed. If SmartScreen asks, choose "More info" and
  then "Run anyway". If Defender reports a threat or removes a file, **stop and send the exact message**. For the 5.37 folder only,
  `C:\EM537\EightMax\Allow EightMax programs in Defender.bat` adds one Defender exclusion each for `EightMax.exe`, `mwcli.exe`,
  `eqtime.exe` and `gpustress.exe`, and checks each program against the release's `SHA256SUMS.txt` (a program that does not
  match loses its exclusion again). Windows asks once for administrator permission. Use it only if Defender flags or removes one of those programs, and tell us if you did.
- **Power.** Settings, System, Power: set "Screen and sleep" to **Never** for the long runs, and keep the PC on mains power. The
  8-hour run fails if the PC sleeps.
- **Other programs.** Close games, video and other heavy programs. Run the tests **one at a time**: two at once would distort each
  other's timings, and the endurance time-drift rule compares the run with itself.
- Do not run anything from inside a ZIP. The Workbench launchers refuse to start there (exit code 5).

## 6. The runs, in this order

Open a **Command Prompt** (Start, type `cmd`) for runs 1, 3 and 5.

| # | Run | Command or action | Time | Needs you? |
|---|---|---|---|---|
| 1 | Workbench 6.6, everything short (A, X, E, S) | `cd /d C:\EM66\EightMax-Test-Workbench` then `RUN-0370-MILESTONE6.6-TESTS.cmd I C:\EM66\results` | 15-45 min | no |
| 2 | EightMax 5.37 thread and GPU checks | In Explorer, double-click `C:\EM537\EightMax\Run 5.37 thread and GPU checks on this PC.bat` | estimated 30-60 min (not yet measured on a PC) | no; leave the PC alone |
| 3 | 4K display check (choice V of the 6.5 menu) | `cd /d C:\EM66\EightMax-Test-Workbench` then `RUN-0370-MILESTONE6.5-TESTS.cmd V C:\EM66\results` | 35-60 min | **do not touch the mouse or keyboard** |
| 4 | A look at the 6.6 Solver Analysis panel at 4K (manual) | Double-click `C:\EM66\EightMax-Test-Workbench\RUN-SOLVER-ANALYSIS.cmd` | about 10 min (our guess; no record) | yes |
| 5 | 8-hour endurance | `cd /d C:\EM66\EightMax-Test-Workbench` then `RUN-ENDURANCE-0370M66.cmd 8h C:\EM66\results\endurance-8h` | about 8 h 30 min | no; start it in the evening |

Runs 1 to 4 take about 1.5 to 3 hours together (the sum of the ranges above). Run 5 is best started overnight. If you can do only
part of the list, keep this order. Each run is needed: none replaces another.

Times come from `READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt` (runs 1 and 5), `READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt` (run 3, choice
V) and branch eightmax-5.37, `EightMax/PC-TESTS-5.37.md` (run 2, an estimate).

### Run 1: Workbench 6.6, everything short (I)

What it runs (`READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt`):

- **A, startup verification** (1-3 min). Checks the Milestone 6.6 files and release record, that every program is identical to
  Milestone 6.5, that the bundled engines (5.37, 5.36, 5.35, 5.1) match the trust store and the record, that every path is at
  most 120 characters, the release integrity check, and that every launcher uses only the bundled Node.js.
- **X, Milestone 6.6 test suites** (10-30 min). Runs every 6.6 suite with the solver engines of this computer.
- **E, engine compatibility** (3-10 min). Each bundled engine in turn, in a data folder inside the results folder (your own engine
  selection is not changed). For each: `ENGINES.cmd select`, `RUN-SOLVER-ANALYSIS.cmd identity`, and a short analysis (the
  first-integration decision, 20,000 deals, 2 threads). The 5.1 rollback may refuse that analysis with an `engine-*` code. That is
  reported as "PASS (refused as designed)", because a feature 5.1 lacks is refused, never emulated.
- **S, standalone check** (1-3 min). EightMax 5.37 **alone**, with no Workbench code and no Node.js. It trains the committed
  first-integration decision and reads it. The state, node output and EV bits must equal the committed expectations exactly, and
  5.37 must give exactly the 5.36 and 5.35 results.

The window ends with a line for each part and the results folder:
`C:\EM66\results\Milestone0.37.0-M6.6-<date>-<time>-all-short\` (with `SUMMARY.txt`, `results.json`, `progress.log`). Choice S
writes `C:\EM66\results\StandaloneSolverCheck-5.37\result.txt`.

Exit codes: 0 PASS; 1 FAIL or NOT RUN; 2 the test runner failed or was interrupted; 4 the standalone check could not run;
5 the launcher could not start. `SUMMARY.txt` lists each part with its class and reason. SKIPPED tests are listed there; they are
not passes.

### Run 2: EightMax 5.37 thread and GPU checks

Source: branch eightmax-5.37, `EightMax/PC-TESTS-5.37.md`. The window explains what it does and then runs alone. It needs about
2.2 GB of memory at most (the largest workload took 2,179.4 MiB on the development machine) and about 0.7 GB of temporary files in
`%TEMP%`, which are deleted at the end.

What it measures:

| Part | Workload | Result |
|---|---|---|
| threads | `mccfr-deal`: 8-max preflop MCCFR (24.9 bb), deal streams, 60,000 batches of 16 deals; thread choice `auto` and `fixed` | wall time, deals/s, peak working set, state SHA-256 at 1, 2, 4, 6, 8, 12, 16 and 24 threads, 2 repeats each |
| threads | `mccfr-shared`: the same root with the shared stream (what the Workbench sends), 200,000 deals | the same figures. The engine trains this on one traversal thread whatever is asked, so it is a single-thread control: no speed-up is expected, and it tests no threading |
| threads | `hu-dcfr`: heads-up DCFR on the flop tree `m-a` (Ks8d5h, about 417 MiB), 200 iterations, core auto, run by the shipped `mwcli.exe` | wall time, iterations/s, peak working set, solution SHA-256, the core that ran |
| threads | `ev-sampled`: sampled EV, 4,000,000 samples, 4-seat preflop state | wall time, samples/s, peak working set, SHA-256 of the EV bits |
| GPU probes (not checks) | `mwcli --cuda-info`, `--opencl-info` | whether a usable CUDA device, or an OpenCL GPU with double precision, is present, or why not |
| GPU | `mwcli --equity` on device `both`, five cases (heads-up to 8-way preflop, 4-way flop) | CUDA against the CPU: exact equality, plus CPU and GPU seconds |
| GPU | `mwcli --selftest517 ... gpu` | OpenCL against the CPU: the exact heads-up best response, bit for bit |
| GPU | `EightMax.exe --gpu-test` | the desktop program's GPU river engine against its CPU engine |

How it judges (same record, "Verdicts"):

- **Threads**, per workload: PASS only if every thread count completed and gave the same result hash. A different hash at any thread
  count is a FAIL. Speed-ups and rates are measurements, not gates. Training runs above the PC's 24 logical processors would be
  marked "oversubscribed". The heads-up solve and the EV clamp their threads to the logical processors.
- **GPU**: PASS only where a GPU ran and agreed with the CPU. BLOCKED where no usable GPU of that kind exists: nothing about that GPU
  was tested, so it is never a pass. FAIL where a GPU ran and disagreed, a program failed, or the OpenCL device was usable but
  checks were skipped. The record expects the CUDA checks to run on the RTX 4060 Ti. Whether the OpenCL checks run depends on the
  installed OpenCL driver, because they need double precision.

Exit status: 0 every check PASS; 1 a check FAILED or the run stopped; 3 no FAIL, but something BLOCKED or not run (for example
OpenCL without double precision). In every case send the results zip.

At the end the window names one file: `C:\EM537\EightMax\EightMax-5.37-PC-results-<date-time>.zip`. It is the zip of the folder of
the same name (`threads-pc.json`, `gpu-pc.json`, `summary.txt`, `machine.json`, `log.txt`). **Copy that zip into
`C:\EM66\results`** so that everything goes back in one ZIP (section 7). The script replaces the local folders, including the
Windows user name, by `<work>`, `<em537>`, `<tmp>` and `<home>` in every file it writes.

### Run 3: 4K display check (choice V of the unchanged 6.5 menu)

The 6.6 menu reaches it through choice O. The command in the table runs it directly, with the results going to `C:\EM66\results`.

- It runs the Milestone 6.4 4K display check: simulator windows on your real monitor, **only at 3840 x 2160 and 125 %**.
  **The mouse moves by itself: do not touch the mouse or the keyboard.** Ctrl+Alt+Shift+F12 stops all input.
- V also lists the 6.5 Solver Analysis panel check. On Windows it is always reported **NOT RUN**: it is a browser test that needs
  Playwright with Chromium and the Linux solver builds, which the bundled runtime does not have. So V ends with exit 1 and RESULT
  NOT RUN even when the 4K display check passed. That is expected. Send it as it is.

### Run 4: a look at the 6.6 Solver Analysis panel at 4K (manual, a note only)

The automated 4K test of the 6.6 panel runs in a browser on Linux, so it cannot run on your PC (`docs/UI-0.37.0-M6.6.md`).
Your look gives a note from the real monitor. It is **not** a test result and will not be reported as PASS.

1. Double-click `C:\EM66\EightMax-Test-Workbench\RUN-SOLVER-ANALYSIS.cmd`. The window prints the engine in effect. With nothing
   selected, it should name `eightmax-5.37` (EightMax 5.37, build `7f6da16c6019e6a4`) and say "chosen: the default engine"
   (`docs/ENGINES-0.37.0-M6.6.md` section 3). Write down the line it prints.
2. It starts the local analysis service (this computer only, `http://127.0.0.1:48764/`) and opens `START.html` in your browser with
   the Solver Analysis section connected.
3. At 3840 x 2160 and 125 %, look at the Solver Analysis section: the active engine and its build, the strategy database page,
   the progress and ETA display, and the plain-language explanations of warnings and refusals. Note any text that is cut off,
   overlaps or is hard to read. You can take screenshots (Win+Shift+S). If a screenshot shows a folder path with your user name,
   say so; we will not publish it.
4. Close the service window to stop the service.

### Run 5: 8-hour endurance

Source: `docs/ENDURANCE-0.37.0-M6.6.md` section 4.2 in the package, and `RUN-ENDURANCE-0370M66.cmd`.

- It runs the 6.6 endurance suite for 8 hours with 2 threads and a memory argument of 1024 MiB, using the engines of this package.
  Each cycle has 22 jobs: the 6.5 cycle plus nine 6.6 kinds (postflop-root MCCFR, heads-up DCFR, 3-way postflop, linked, cached
  against uncached, engine switch, checkpoint resume, cancel, memory pressure). Gameplay, capture and input are not used.
- The results folder `C:\EM66\results\endurance-8h` must be **new**: the tool refuses a folder that already holds a run (exit 2).
  If you need to repeat the run, use a new name, for example `endurance-8h-2`.
- Ctrl+C once stops the run after the job in progress; the run is then judged as usual. Note that you did this.
- At the end it prints one of:
  - RESULT: PASS: every rule was judged and passed.
  - RESULT: FAIL.
  - RESULT: BLOCKED: no usable engine, or the service did not start.
  - RESULT: NOT JUDGED: a rule was only recorded. This is not a pass.
- The folder holds `judgement.json`, `summary.md` (with the per-kind table), `samples.jsonl`, `jobs.jsonl`, `events.jsonl`,
  `run.json` and `host.log`.

Many jobs end `insufficiently-trained`. That is the expected outcome of the short endurance budgets: the run measures stability,
leaks and the expected behaviour of every route, not strategy quality (`docs/ENDURANCE-0.37.0-M6.6.md` section 2).

### If something goes wrong

- A failure is a result too. **Do not repeat a run to get a pass**; send what it produced.
- If a run is interrupted (power cut, Windows update, sleep), note which one and start it again. The earlier attempt stays in its
  own folder; send both.
- A part that could not run is reported NOT RUN, never passed. A part that runs past its limit is TIMED OUT. Neither is a pass.

## 7. What to send back

When all runs have finished:

1. Check that `C:\EM66\results` holds:
   - the folder `Milestone0.37.0-M6.6-<date>-<time>-all-short` (run 1);
   - the folder `StandaloneSolverCheck-5.37` (run 1, choice S);
   - `EightMax-5.37-PC-results-<date-time>.zip` (run 2, copied from `C:\EM537\EightMax`);
   - the folder or folders of the 4K display run (run 3);
   - the folder `endurance-8h` (run 5).
2. In Explorer, right-click `C:\EM66\results`, choose "Send to", then "Compressed (zipped) folder". Rename the file to
   **`EM66-PC-results.zip`**.
3. Send that one file, with a short note:
   - which runs you did, and any run you stopped or that was interrupted;
   - the RESULT line or exit code that each window printed at the end;
   - run 4: the engine line that `RUN-SOLVER-ANALYSIS.cmd` printed, and whether the Solver Analysis section looked right at 4K
     (text cut off, overlapping, unreadable), with screenshots if you took any;
   - run 3: whether the simulator windows of the 4K display check looked right, and that V reported the 6.5 panel check as NOT RUN
     (expected);
   - any Defender or SmartScreen message, and whether you used `Allow EightMax programs in Defender.bat`;
   - your NVIDIA driver version, if you know it (Device Manager or the NVIDIA app). It helps to read the OpenCL result.

The Workbench results contain machine-local details such as folder paths and process identities. Send the ZIP directly; do not post
it publicly.

Afterwards you can delete `C:\EM66`, `C:\EM537` and, if you made it, `C:\EM66-evidence`. Nothing was installed. The Workbench tests
kept their engine data in folders of their own, and your own engine selection was not touched. Results that a run wrote under
`%LOCALAPPDATA%\EightMax-Test-Workbench` (for example from the menu or `RUN-SOLVER-ANALYSIS.cmd`) can be deleted too.

## 8. How the results will be reported

- Only PASS is a pass. NOT RUN, NOT JUDGED, SKIPPED, BLOCKED, CANCELLED, TIMED OUT and INVALID are never counted as a pass. A FAIL is reported
  as a FAIL, with its numbers.
- The PC results are added beside the CI results; they do not replace them. The thread defaults change only if your measurements
  support a change, and any change will be stated with its numbers.
- Missing GPU support (for example OpenCL without double precision) is reported as BLOCKED: nothing was tested about that device.
- No result claims game-theory-optimal play, and no accuracy percentage is given.

## Records used for this page

| Record | Where |
|---|---|
| Workbench 6.6 test menu, choices and durations | `READ-ME-MILESTONE-0.37.0-M6.6-TESTS.txt` and `RUN-0370-MILESTONE6.6-TESTS.cmd` in the 6.6 package |
| 8-hour endurance | `RUN-ENDURANCE-0370M66.cmd` and `docs/ENDURANCE-0.37.0-M6.6.md` in the 6.6 package |
| Default engine, bundled 5.37, open 5.37 items | `docs/ENGINES-0.37.0-M6.6.md` in the 6.6 package |
| 4K panel test (Linux browser test) | `docs/UI-0.37.0-M6.6.md` in the 6.6 package |
| 4K display check and the 6.5 panel check on Windows, choice V duration | `READ-ME-MILESTONE-0.37.0-M6.5-TESTS.txt`, `RUN-0370-MILESTONE6.5-TESTS.cmd` and `tools/m65-0370-tests.cjs` in the 6.6 package |
| Release CI rounds r1 to r7 (r7: the published build) | `dev-records-0.37.0-M6.6/release-ci-r1/README.md` to `release-ci-r7/README.md` |
| Published 6.6 files and their SHA-256 | `DELIVERABLES-0.37.0-Milestone-6.6.sha256`; `BUILD-IDENTITY-0.37.0-Milestone-6.6.json`; `EightMax-Workbench-0.37.0-M6.6-with-EightMax-5.37.identity.json` |
| Endurance rounds e1 to e5 (e5: the published build's tree) | `EightMax-0.37.0-Milestone-6.6-Endurance-Report.md`; `dev-records-0.37.0-M6.6/endurance-e1/README.md` to `endurance-e5/README.md` (with `VERDICT.md` for e1, e2, e4 and e5); `docs/ENDURANCE-0.37.0-M6.6.md` in the package |
| Open PC items | `EightMax-0.37.0-Milestone-6.6-CPU-GPU-Memory-Report.md` section 7 |
| 5.37 PC test, verdicts, runtime, memory | branch eightmax-5.37, `EightMax/PC-TESTS-5.37.md` |
| 5.37 release state, archive SHA-256 | branch eightmax-5.37, `EightMax/RELEASE-5.37.md`; `release-5.37/EightMax-Windows-5.37.sha256` |
| c1d520 | branch eightmax-5.37, `EightMax/WINDOWS-CI-5.37-ROUND-4.md`; `EightMax/WINDOWS-REGRESSION-FIXES-5.37.md` |
| CI thread and GPU rounds | branch eightmax-5.37, `EightMax/T-CI-5.37-ROUND-3.md` |
