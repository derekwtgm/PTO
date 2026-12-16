EightMax 5.37

Release notes: RELEASE-5.37.md. Build: BUILD-IDENTITY-5.37.md (build 7f6da16c6019e6a4,
the SHA-256 of every program, the toolchain). Contract: SOLVER-API-1.0.md (EightMax Solver
API 1.2.0); what changed for programs that drive mwcli: API-COMPATIBILITY-5.37.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
What to run on your PC: "Run 5.37 thread and GPU checks on this PC.bat" (PC-TESTS-5.37.md).
It measures 1 to 24 solver threads and runs the CUDA and OpenCL checks; an estimate of
30 to 60 minutes, about 2.2 GB of memory; it installs nothing. Send back the
EightMax-5.37-PC-results-<date-time>.zip it writes.
The download is EightMax-Windows-5.37.zip, with EightMax-5.37-evidence-beside.zip beside it
(validation/5.37/beside-the-archive.txt) and EightMax-Windows-5.37.sha256.

What 5.37 is (details: RELEASE-5.37.md):
1. Action EV: --ev accepts up to 64,000,000 samples and an opt-in policy
   averageThenCurrent (package S2).
2. Heads-up DCFR: an opt-in compact layout (3 to 7 % less memory on the measured trees
   from 89 MiB up; more on small trees), a memory model, resumable checkpoints; 8-bit sums failed their validation and are
   disabled (package S3).
3. Windows test fixes and the host setting EIGHTMAX_HU_CORE (package S1).
4. resultCompatibleWith lists the 5.36 release build 7f8469d8a33cab7f and 5.35's
   2e68f567199245a4. Defaults are unchanged: the tested requests (70 compatibility checks,
   15 --ev requests, 40 heads-up cases on Linux) gave the same bytes as 5.36; Windows
   heads-up identity with 5.36: NOT RUN.
CI results of this build (WINDOWS-CI-5.37-ROUND-4.md, T-CI-5.37-ROUND-2.md,
T-CI-5.37-ROUND-3.md):
- Windows regression 933 passed, 1 FAILED, 113 skipped. The failure, c1d520 with the
  automatic AVX2 heads-up core, is OPEN (WINDOWS-REGRESSION-FIXES-5.37.md sections 4, 8).
- Compatibility suite 70 of 70 on Linux with the shipped mwcli; on Windows 70 of 70 with
  the T job's MSYS2 runner build (not the shipped mwcli.exe; for the shipped mwcli.exe:
  Windows CI round 4 compat job exit 0, no count recorded); --ev identity with 5.36 PASS
  (Linux); threads and checkpoints PASS on Linux and Windows (Windows: MSYS2 runner build);
  GPU BLOCKED (no GPU on CI).
- Heads-up identity with 5.36 holds only for the pinned compiler (gcc 13.3): the CI
  build with gcc 15.2 differed (FAIL on record). T round 3 (run 49849110349) with the
  pinned gcc-13: PASS 21, BLOCKED 9 (GPU), FAIL 0; heads-up identity with 5.36 PASS
  (40 cases, 120 comparisons, Linux). The shipped mwcli.exe: heads-up identity NOT RUN.
- Heads-up cells B0 refused (HU-CELLS-5.37-ROUND-1.md, -2.md): of 16, 2 measured (one
  only with the 5.37 compact layout, peak 8086.1 MiB), 14 NOT RUN above 8192 MiB.
- Thread defaults are those of 5.36, provisional until the PC results exist.
Full regression on Linux with the release build (validation/5.37/final-regression/):
1047 tests, 1008 PASS, 0 FAIL, 39 SKIPPED. It does not cover the Windows c1d520 FAIL:
5.37 is not fully accepted.
No GPU and no Windows PC has run 5.37 yet.
Nothing here is a claim of GTO accuracy. Trained strategies stay approximate.

---------------------------------------------------------------------------------------

EightMax 5.36

Release notes: RELEASE-5.36.md. Build: BUILD-5.36.md. Contract: SOLVER-API-1.0.md
(EightMax Solver API 1.0.0). Release build 7f8469d8a33cab7f.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
5.36 adds no launcher and asks for no long run on your PC; the launchers of earlier
releases are shipped byte for byte. 5.35 has no section in this file: its notes are
RELEASE-5.35.md.
The download is EightMax-Windows-5.36.zip. A few large files that nothing in it reads are
in EightMax-5.36-evidence-beside.zip; extract both into the same folder if you want them
(validation/5.36/beside-the-archive.txt lists them). The SHA-256 of both archives is in
EightMax-Windows-5.36.sha256 beside them, not inside (a file cannot hold its own hash).
Reports: BUILD-5.36.md, TEST-EXPECTATION-CHANGES-5.36.md, validation/5.36/README.md.

What 5.36 is:
1. Reserved tables: the six growable tables of the multiway engine reserve address space
   once and commit pages as they grow, so a table no longer needs twice its size to grow.
   On the first-integration tree with 2048 MiB, 5.36 completes 1,000,000 deals; 5.35
   stopped at 731,132.
2. Same results as 5.35 for every training 5.35 completes: every state, node output, EV
   and gain of the compatibility suite is byte for byte the one 5.35 produces (Linux;
   under Wine after CRLF -> LF for text outputs; RELEASE-5.36.md).
3. Three new mwcli verbs: --capabilities, --ranges, --hardware (EightMax Solver API 1.0.0).
4. The heads-up DCFR solver of the desktop host in mwcli: --hu-estimate, --hu-solve,
   --hu-node, --hu-check64.
Full regression on Linux with the release build (validation/5.36/S4/regression.log):
1033 top-level tests, 995 PASS, 0 FAIL, 38 SKIPPED. Not run for 5.36: a run on a Windows
PC, a hosted Windows build, a real CUDA device (RELEASE-5.36.md, "What has not been run").
Nothing here is a claim of GTO accuracy. Trained strategies stay approximate.

---------------------------------------------------------------------------------------

EightMax 5.34

Release notes: RELEASE-5.34.md. First thing to do on your PC: WINDOWS-TESTS-5.34.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
"Run 5.11 to 5.34 validation.bat" (75 to 200 minutes) checks everything 5.11 to 5.34 changed,
the GPU included, and packs its reports into EightMax-5.34-results.zip. It REFUSES to start
while a long EightMax launcher runs (Stage A or the three-way test of 5.32, round 2 of 5.33,
the chart check of 5.34), in this folder or any other, and says so.
Your round 2 of 5.33 has finished; its zip is filed and checked (complete, 896 of 896 solves).
5.34 asks for one long run on your PC, after the validation has finished:
  "Run 5.34 chart check on this PC.bat": about 6.4 hours (an ESTIMATE, 5 to 12 hours),
  resumable. Send back EightMax-5.34-chart-check-results.zip.
Reports: FINAL-REPORT-5.34.md, CONVERGENCE-5.34.md, VALIDATION-5.34.md, BUILD-5.34.md,
WINDOWS-CI-5.33.md.

What 5.34 is:
1. Check G534 (decided later, from your zips): do the round-2 values of the 7 corrected pots
   of pf-5.31-fs-v1 beat the 5.18 estimate at the round-1 ranges, against 164 fresh random
   flops (refset-5.34-v1)? It passes only if the pooled gain's bootstrap 95% lower bound is
   above 0 and no pot has a gain below 0. Stated before any solve: if the true gain is what
   Stage A measured, it passes with a probability of about 99.7%. G534 is now a gate: the
   chart is shown first only if F1 to F6 and G534 pass.
2. The one retest of UTG Raise 2, BB Call 1 (292 solves): V11 and A11 as in F1. With no true
   gain, the chance of passing is at most about 2.5% (about 5% over both attempts). If it
   fails, the pot keeps the 5.18 estimate; there is no third attempt.
3. The launcher above, which runs the 1,440 solves of both parts on your PC.
No program changes: no page source, no native source, no chart model and no library changed
(only the version and the build identifier differ). pf-5.31-fs-v1 is still not shown first.
The round-2 kit of 5.33 and the 5.32 kits and launchers are shipped byte for byte.

---------------------------------------------------------------------------------------

EightMax 5.33

Release notes: RELEASE-5.33.md. First thing to do on your PC: WINDOWS-TESTS-5.33.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
"Run 5.11 to 5.33 validation.bat" (75 to 200 minutes) checks everything 5.11 to 5.33 changed,
the GPU included, and packs its reports into EightMax-5.33-results.zip. It REFUSES to start
while a long EightMax launcher runs (the three-way test or Stage A of 5.32, round 2 of 5.33),
in this folder or any other, and says so: run it after the 5.32 three-way test has finished.
5.33 asks for one long run on your PC, after the 5.32 three-way test has finished:
  "Run 5.33 round 2 on this PC.bat": about 4.4 hours (an estimate, 3 to 8 hours), resumable.
  Send back EightMax-5.33-round2-results.zip.
Reports: FINAL-REPORT-5.33.md, CONVERGENCE-5.33.md, VALIDATION-5.33.md, BUILD-5.33.md,
WINDOWS-CI-5.32.md.

What 5.33 is:
1. Your Stage A results, filed byte for byte and recomputed from every raw solve (rule F6:
   bit for bit, and by an independent recomputation to 2e-14). 6 of 7 pots pass F1;
   UTG Raise 2, BB Call 1 fails and keeps the 5.18 estimate.
2. The chart model pf-5.31-fs-v1 for six-max 25 bb (web/lib_deeplib531.js): the 5.18 chart
   with the values of flop solves in 7 heads-up pots (37.4% of deals). Rules F2 (twin charts)
   and F3 (exploitability) pass. Rule F4 is NOT decided: the round-1 chart moved the ranges of
   all 7 pots by more than the twin charts differ, so a second round is needed; it runs on your
   PC (the launcher above). So the chart is NOT shown first: the 5.18 chart stays the default,
   and "5.33 flop solves (experimental)" can be picked for six-max 25 bb.
3. A proposal for Stage B (six-max 40 bb, eight-max 25 bb and 40 bb): 8 pots each, 2,336
   solves each, about 10 to 12 hours each on your PC (an estimate). Nothing is built for it.
The engine, the host, mwcli and eqtime are built from their 5.32 sources (only the build
identifier differs); every chart model trains to the same bytes and every existing chart
library keeps its bytes. The 5.32 kits and launchers are shipped byte for byte.

---------------------------------------------------------------------------------------

EightMax 5.32

Release notes: RELEASE-5.32.md. First thing to do on your PC: WINDOWS-TESTS-5.32.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run "Run 5.11 to 5.32 validation.bat" (75 to 200 minutes): it checks everything
5.11 to 5.32 changed, the GPU included, and packs its reports into EightMax-5.32-results.zip.
5.32 asks for two long runs on your PC, one after the other (they refuse to run together):
1. FIRST "Run 5.32 Stage A on this PC.bat": about 8.5 hours (an estimate, 6 to 13 hours),
   resumable. Send back EightMax-5.32-stageA-results.zip.
2. THEN "Run 5.32 three-way test on this PC.bat": about 16 hours (an estimate, 14 to 21
   hours), resumable. Send back EightMax-5.32-threeway-results.zip.
Reports: FINAL-REPORT-5.32.md, CONVERGENCE-5.32.md, VALIDATION-5.32.md, BUILD-5.32.md,
WINDOWS-CI-5.31.md.

What 5.32 is:
1. flopset-5.32-v1: the flop set of 5.31, chosen inside texture by high-card strata. Ace-high
   flops now carry their true weight (22.7% against 21.7%; 5.31: about 33%), the exact error
   at the benchmark pot fell to 0.66 and 0.62 points (5.31: 1.11 and 1.08), and the two sets'
   errors correlate at 0.17 (5.31: 0.83). Item 11: PASS. Decision D532 (written first): it replaces
   flopset-5.31-v1.
2. Stage A of EXTENSION-PROPOSAL-5.30.md as a PC kit: 7 heads-up pots, 2,044 flop solves,
   rule F1 per pot, and "fewer than three passing pots: stop".
3. pf-5.32-3r-v1: a three-way correction with one value per role (the SB cold-caller; the BB
   behind an in-position caller), fitted on your 5.29 results, and its test on 8 new pots.
4. Status: the BB chip and its note, and the BB-range test, were done in 5.25; the limped
   rake factor is not done.
Nothing about training changes: the engine, the host, mwcli, eqtime and the page are built from
their 5.31 sources (only the build identifier differs); every format and every chart library
keep their 5.31 bytes. No chart is built; the 5.18 charts stay first.

---------------------------------------------------------------------------------------

EightMax 5.31

Release notes: RELEASE-5.31.md. First thing to do on your PC: WINDOWS-TESTS-5.31.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run "Run 5.11 to 5.31 validation.bat" (75 to 200 minutes), best after the 5.29
three-way check has finished or while it is stopped: it checks everything 5.11 to 5.31
changed, the GPU included (so the 5.30 checks too), and packs its reports into
EightMax-5.31-results.zip.
5.31 needs no long run on your PC. The 5.29 three-way check ("Run 5.29 three-way check on
this PC.bat") is shipped byte for byte: send back EightMax-5.29-pc-results.zip when it is done.
Reports: FINAL-REPORT-5.31.md, CONVERGENCE-5.31.md, VALIDATION-5.31.md, BUILD-5.31.md,
WINDOWS-CI-5.30.md.

What 5.31 is (Stage 0 of EXTENSION-PROPOSAL-5.30.md: a stratified flop set):
1. flopset-5.31-v1: the flop set of 5.30, chosen inside four textures (paired, monotone,
   two-tone, rainbow), each keeping its true share. Every set now holds paired flops.
2. Item 10 again, on exact equity: the size rule (S10) is still NOT met at any size; at 64
   flops the error is lower than that of flopset-5.30-v1 (1.11 and 1.08 points against 1.26
   and 1.35). Ace-high flops still carry too much weight, a little less than before.
3. Item 11 again, the six-max 25 bb benchmark: PASS, both sets nearer the 164-flop random
   reference than in 5.30.
4. Decision D531 (written first): flopset-5.31-v1 replaces flopset-5.30-v1 for later work.
   The proposal's solve counts and runtime are unchanged. Stage A is not started.
Nothing about training changes: the engine, the host, mwcli, eqtime, the page, every format
and every chart library keep their 5.30 bytes. No chart is built from either flop set; the
5.18 charts stay first.

---------------------------------------------------------------------------------------

EightMax 5.30

Release notes: RELEASE-5.30.md. First thing to do on your PC: WINDOWS-TESTS-5.30.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run "Run 5.11 to 5.30 validation.bat" (75 to 200 minutes): it checks everything
5.11 to 5.30 changed, the GPU included, and packs its reports into EightMax-5.30-results.zip.
5.30 needs no long run on your PC. The 5.29 three-way check ("Run 5.29 three-way check on
this PC.bat", unchanged, resumable) is still open: send back EightMax-5.29-pc-results.zip
when it is done.
Reports: FINAL-REPORT-5.30.md, CONVERGENCE-5.30.md, EXTENSION-PROPOSAL-5.30.md,
VALIDATION-5.30.md, BUILD-5.30.md, PC-RESULTS-CHECK-5.30.md.

What 5.30 is (preflop values from a fixed set of flops):
1. Your 5.29 validation passed on your PC (530 of 530; PC-RESULTS-CHECK-5.30.md).
2. Item 10: a fixed, weighted set of 64 flops (flopset-5.30-v1, and an independent twin)
   chosen to stand in for all 1,755 flops, checked first on exact range-against-range
   equity, with no solving. The size rule written first (S10) was NOT met at any size;
   by the rule, 64 flops were used.
3. Item 11: the six-max 25 bb benchmark (BTN open, BB call) on the set: PASS. Both sets are
   nearer the 164-flop random reference of 5.26 than the 5.18 estimate (V11), and the two
   sets agree with each other more closely than with the estimate (A11). Found after the
   result: the two sets share most of their error, so A11 is weaker evidence than it looks.
4. Item 12: a written proposal for other pots (EXTENSION-PROPOSAL-5.30.md). Nothing of it
   is built: no chart, chart model or library is added, and the 5.18 charts stay first.
Nothing about training changes: the engine, the host, mwcli, eqtime, the page, every format
and every chart library keep their 5.29 bytes.

---------------------------------------------------------------------------------------

EightMax 5.29

Release notes: RELEASE-5.29.md. First thing to do on your PC: WINDOWS-TESTS-5.29.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run "Run 5.11 to 5.29 validation.bat" (75 to 200 minutes): it checks everything
5.11 to 5.29 changed, the GPU included, and packs its reports into EightMax-5.29-results.zip.
Then "Run 5.29 three-way check on this PC.bat" (about 10 to 20 hours, resumable: it may
be stopped and started again): the measurement that decides 5.29 items 7 to 9. Send back
EightMax-5.29-pc-results.zip.
Reports: FINAL-REPORT-5.29.md, CONVERGENCE-5.29.md, VALIDATION-5.29.md, BUILD-5.29.md,
PC-RESULTS-CHECK-5.29.md.

What 5.29 is (three-way pots):
1. Your 5.28 validation passed on your PC (525 of 525; PC-RESULTS-CHECK-5.29.md).
2. Item 7: a kit that measures how far the preflop estimate is off in eight more three-way
   pots: six and eight seats, 25 and 40 bb, the small blind or a player in position calling,
   32 flops each. The rules that decide what happens next were written first
   (plan-5.29.json). Amendment 1, written after the one-flop pipeline check and before any
   real solve, raises the budget to 100 million deals a flop (the SB pots were still
   moving at 16 million); no rule changed. The verdict needs your PC; until it returns,
   nothing changes in the charts you see.
3. Item 8: a new chart model, pf-5.29-3w-v1, with ONE correction for the first player to act
   after the flop in a three-way pot (first3). At first3 = 0 it is the 5.18 model exactly:
   it rebuilds the shipped six- and eight-max 25 and 40 bb charts byte for byte. The
   correction is fitted on four pots and tested on the other four only if your PC run finds
   a consistent bias.
4. Item 9: the 5.18 charts stay first. A 5.29 library is shown first only if the correction
   passes on the held-out pots; otherwise the report says whether SB three-way calls in the
   5.18 charts are too wide.
Nothing about training changes: the engine, the host, mwcli, eqtime, every format and every
chart library keep their 5.28 bytes.

---------------------------------------------------------------------------------------

EightMax 5.28

Release notes: RELEASE-5.28.md. First thing to do on your PC: WINDOWS-TESTS-5.28.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run ONE launcher, "Run 5.11 to 5.28 validation.bat" (75 to 200 minutes): it checks
everything 5.11 to 5.28 changed, the GPU included, and packs its reports into
EightMax-5.28-results.zip. Please send that file back with the exit status it prints.
5.28 needs no long run on your PC.
Reports: FINAL-REPORT-5.28.md, CONVERGENCE-5.28.md, VALIDATION-5.28.md, BUILD-5.28.md,
PC-RESULTS-CHECK-5.28.md.

Thread limit (new in 5.28): every long launcher uses at most HALF of the logical
processors by default (12 of the 24 on an i7-13700F). To change it:
  - for one run of a PowerShell kit:  "Run 5.27 cash checks on this PC.bat" -Threads 8
    (or -Threads all);
  - for every launcher: put one number, or the word all, in a file threads.txt in this
    folder, or set the environment variable EIGHTMAX_THREADS.
The order is: -Threads, then EIGHTMAX_THREADS, then threads.txt, then half.
The limit changes how many solves run at once and which processors they use, not what is
computed. Whether half is enough to stop the restarts your PC had is untested.

What 5.28 is (records, decisions and housekeeping):
1. Your three PC results after 5.27 were checked against their own rules (PC-RESULTS-
   CHECK-5.28.md) and filed in the release folders.
2. Automatic now chooses rbes for raked heads-up flop studies with Exact cards (rule
   trainer-rule-5.28-v1). The form and the results say why. An explicit Trainer setting
   overrides it; studies saved before 5.28 keep their trainer.
3. A new cash chart model, cash-5.28-pt-v1, with a rake factor per pot type: 3-bet pots
   1.856, everything else 2.4 (the limped pot is unresolved and stays at 2.4). Its library
   is shown first because a held-out 3-bet pot (CO open, BTN 3-bet) measured 1.855
   [1.817, 1.897], inside the band written beforehand. The 5.20 library is one click away.
4. Straddled charts are unchanged (cash-5.20-v1).
5. Thread limit for long launchers (above).
6. The 2.9 Windows workflow, which failed on every one of its last 100 runs, is removed.
Nothing about training changes: the engine, the host, mwcli, eqtime and every format keep
their 5.27 source.

---------------------------------------------------------------------------------------

EightMax 5.27

Release notes: RELEASE-5.27.md. First thing to do on your PC: WINDOWS-TESTS-5.27.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run ONE launcher, "Run 5.11 to 5.27 validation.bat" (75 to 175 minutes): it checks
everything 5.11 to 5.27 changed, the GPU included, and packs its reports into
EightMax-5.27-results.zip. Please send that file back with the exit status it prints.
Then "Run 5.27 cash checks on this PC.bat" (about 16 to 27 hours, resumable): the 5.27
verdicts that need hours of solving. Send back EightMax-5.27-pc-results.zip.
Reports: FINAL-REPORT-5.27.md, CONVERGENCE-5.27.md, VALIDATION-5.27.md, BUILD-5.27.md.

What 5.27 is (cash repairs and measurements):
1. Rake growth factor: 2.4 holds at 8 seats, 150 bb and 250 bb (button against big
   blind); the 3-bet pot measures 1.86 (the library overcharges its postflop rake by about
   0.57 bb). The limped pot needs more memory than
   the development machine has; it is measured by your PC run. The library is not changed: that is your decision.
2. Postflop estimate at cash depth: the 5.26 fit applies exactly (rule P0); its verdict
   (164 flop solves) waits for your PC.
3. Straddled charts: the estimate in a straddled pot is not shown to be worse than in the
   reference pot (unresolved on 16 flops); forbidding blind limps costs 0.003 bb a hand.
4. Raked flops: the default trainer needs about 140M deals before training with the rake
   beats translating the plain strategy; rbes gets there sooner. rbes beyond 40M deals
   runs on your PC.
5. Raked heads-up solves agree at full precision across nine cores (8 of 8).
6. Base-1 cash trees with unequal earlier contributions are now checked when loaded;
   such a study saved before 5.27 is refused with a reason (reopen it in the page).
   Nothing else about training changes.

---------------------------------------------------------------------------------------

EightMax 5.26

Release notes: RELEASE-5.26.md. First thing to do on your PC: WINDOWS-TESTS-5.26.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24).
Then run ONE launcher, "Run 5.11 to 5.26 validation.bat" (75 to 175 minutes): it checks
everything 5.11 to 5.26 changed, the GPU included, and packs its reports into
EightMax-5.26-results.zip. Please send that file back with the exit status it prints.
Then "Run 5.26 preflop fit on this PC.bat" (about 2 to 4 hours, resumable): the one 5.26
verdict that waits for your PC (three-way values against a solve). Send back
EightMax-5.26-pc-results.zip.
Reports: FINAL-REPORT-5.26.md, CONVERGENCE-5.26.md, VALIDATION-5.26.md, BUILD-5.26.md.

What 5.26 is (Phase 9, preflop charts from flop solves):
1. A fit of the estimate's 12 parameters per pot to its flop solves (fit-5.26-v1); at the
   5.18 parameters it is the 5.18 estimate exactly.
2. The benchmark (six-max 25 bb, BTN open, BB call; 164 random flops) FAILS its rule
   written beforehand: on 64 held-out flops one fit is farther from the solves than the
   5.18 estimate and the other is level. The range change is not larger than the
   difference between two independent fits. At 50 to 64 flops this pot is still mostly
   flop noise.
3. So the extension to other pots does not run, and the 5.18 charts stay first (their
   files keep their bytes).
4. Three-way values against a solve: method and tools here; the verdict waits for your PC.
5. Nothing about training changes: the engine, the host, mwcli, eqtime and every format
   keep their 5.25 source; saved studies keep their trainer, states and checkpoints their
   bytes. The chart model gains one read-only function (estShare3).

---------------------------------------------------------------------------------------

EightMax 5.25

Release notes: RELEASE-5.25.md. First thing to do on your PC: WINDOWS-TESTS-5.25.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (unchanged from 5.24). To report the detection
to Microsoft as a false positive: DEFENDER-REPORT-5.25.md.
Then run ONE launcher, "Run 5.11 to 5.25 validation.bat" (75 to 175 minutes): it checks
everything 5.11 to 5.25 changed (5.24 included, which has not run on your PC), the GPU
included, and packs its reports into EightMax-5.25-results.zip. Please send that file
back with the exit status it prints.
Optional: "Run 5.25 rbes uniform check.bat" (about 1.5 hours; the one 5.25 verdict that
waits for your PC) and "Run 5.25 grouped rbes comparison.bat" (about 2 hours;
information only). Each names the five files to send back.
Reports: FINAL-REPORT-5.25.md, VALIDATION-5.25.md, BUILD-5.25.md, CONVERGENCE-5.25.md.

What 5.25 is:
1. The 5.20 check C1(d) is replaced by the agreement rules A1-A3 of 5.21: 20 of 20
   runs pass (the old check failed 7 of 20).
2. The rbes blow-ups on rg-river3 are reproduced bit for bit and described (when they
   happen: transient excursions of one seat's gain after roughly 60 to 130 million
   deals). No cause is stated. A candidate (uniform weighting) is not offered; your PC
   decides whether a later release may offer it.
3. rbes with Compact and Detailed hand groups (flop starts): better with Detailed in 3 of
   4 cells, no difference with Compact; by the rule written beforehand Automatic keeps
   the default trainer for grouped studies.
4. Detailed memory re-measured by the engine: 2,210 MiB (default) and 3,426 MiB (rbes) on
   flop3-kings; the 5.21 and 5.22 notes are corrected. No limit changes.
5. The preflop chart's First in row ends with BB, disabled: "BB wins if everyone folds".
6. Nothing about training changes: the engine, the host, mwcli and every format keep
   their 5.24 source; saved studies keep their trainer, states and checkpoints their bytes.
   Cash games and Phase 9 are back in scope (5.27 and 5.26).

---------------------------------------------------------------------------------------

EightMax 5.24

Release notes: RELEASE-5.24.md. First thing to do on your PC: WINDOWS-TESTS-5.24.md.
If Windows Defender has removed or blocks a program of this folder, first run
"Allow EightMax programs in Defender.bat" (Windows asks once for administrator rights):
it allows EightMax.exe, mwcli.exe, eqtime.exe and gpustress.exe one file at a time,
restores them from quarantine if needed, and keeps an exclusion only for a file whose
SHA-256 matches SHA256SUMS.txt.
Then run ONE launcher, "Run 5.11 to 5.24 validation.bat" (75 to 175 minutes): it checks
everything 5.11 to 5.24 changed, the GPU included, and packs its reports into
EightMax-5.24-results.zip. Please send that file back with the exit status it prints.
No new measurement is needed for 5.24.
Reports: FINAL-REPORT-5.24.md, VALIDATION-5.24.md, BUILD-5.24.md.

What 5.24 is:
1. Automatic may choose rbes up to a strategy budget of 2,048 MiB (it stopped at
   1,536 MiB). On your PC, 5.23 measurement B found rbes's peak memory within the rule
   at 1,024, 1,536 and 2,048 MiB (release-5.23/RESULTS-YOUR-PC-5.23.md). Above 2,048 MiB
   Automatic keeps the default trainer, because nothing was measured there.
2. Automatic still chooses rbes: 5.23 measurement A (1,024 s on rg-turn4 and rg-river3)
   did not meet the rule that would have withdrawn it.
3. "Allow EightMax programs in Defender.bat" ships with the release.
4. Nothing else changes: the engine, eqtime, the host and every format keep their 5.23
   source; saved studies keep the trainer they stored, and states and checkpoints keep
   their bytes.

---------------------------------------------------------------------------------------

EightMax 5.23

Release notes: RELEASE-5.23.md. First thing to do on your PC: WINDOWS-TESTS-5.23.md.
Run ONE launcher, "Run 5.11 to 5.23 validation.bat" (75 to 175 minutes): it checks
everything 5.11 to 5.23 changed, the GPU included, and packs its reports into
EightMax-5.23-results.zip. Please send that file back with the exit status it prints.
Then "Run 5.23 rbes 1024 s comparison.bat" (about 4 hours) and afterwards
"Run 5.23 memory measurement.bat" (at most 2 hours); send back the five files each
names when it ends.
Reports: FINAL-REPORT-5.23.md, VALIDATION-5.23.md, BUILD-5.23.md.

What 5.23 is:
1. The two measurements 5.22 left open ship with the release: rbes against the default
   trainer at 1,024 s on the two games where its lead shrank, and the peak memory of
   both trainers at 1,024, 1,536 and 2,048 MiB. Their rules, including what would
   withdraw the automatic choice of rbes or move its 1,536 MiB cap, were written before
   any run (source/tools/kit523/plan-5.23.json).
2. mwcli.exe --memory523 measures the engine's memory on the app's path (train, then
   save the state once). mwcli --monitor uses several times its table budget for its
   own analysis of each checkpoint; that is a limit of that tool, not of the solver.
3. Nothing else changes: the engine, the interface and every format keep their 5.22
   source; studies, states and checkpoints keep their bytes and their trainer.

---------------------------------------------------------------------------------------

EightMax 5.22

Release notes: RELEASE-5.22.md. First thing to do on your PC: WINDOWS-TESTS-5.22.md.
Run ONE launcher, "Run 5.11 to 5.22 validation.bat" (75 to 170 minutes): it checks
everything 5.11 to 5.22 changed, the GPU included, and packs its reports into
EightMax-5.22-results.zip. Please send that file back with the exit status it prints.
Then, when the PC can be left alone for about 3.6 hours, "Run 5.22 rbes long
comparison.bat" (or "... 64 s only.bat", about 45 minutes); send back the folder
rbes-long-results without its "units" subfolder.
Reports: FINAL-REPORT-5.22.md, CONVERGENCE-5.22.md, VALIDATION-5.22.md, BUILD-5.22.md.

What 5.22 is:
1. New Multiway studies choose their trainer automatically: rbes when a seat holds at
   least 10 hands and rbes was validated for the study (Exact cards, turn or river
   start, sampled betting, native engine, chip EV or ICM), the default trainer
   otherwise. The form and every result say which trainer and why; the Trainer setting
   overrides the choice. Studies, fixtures and files made before 5.22 keep the default
   trainer and their bytes.
2. A kit that measures whether rbes keeps its lead at 64 s and 256 s of training on
   your PC (the rule, including what would withdraw the automatic choice, was written
   before any run: CONVERGENCE-5.22.md).
3. Six-max seats are named UTG, HJ, CO, BTN, SB, BB everywhere (through 5.21 the first
   seat was called MP). Eight-max names are unchanged. Files that say MP still load.

---------------------------------------------------------------------------------------

EightMax 5.21

Release notes: RELEASE-5.21.md. First thing to do on your PC: WINDOWS-TESTS-5.21.md.
Run ONE launcher, "Run 5.11 to 5.21 validation.bat" (70 to 160 minutes): it checks
everything 5.11 to 5.21 changed, the GPU included, and packs its reports into
EightMax-5.21-results.zip. Please send that file back with the exit status it prints.
Reports: FINAL-REPORT-5.21.md, CONVERGENCE-5.21.md, VALIDATION-5.21.md, BUILD-5.21.md.

What 5.21 is: four fixes, no new feature. Without the fixes' options every program
writes exactly what 5.20 wrote.
1. Bounty, future-hands and satellite studies trained from the Multiway tab with the
   desktop host now load the host's training (through 5.20: "Native state belongs to a
   different study").
2. The bounty training check of 5.15 that failed on four game variants: no defect was
   found; those variants converge slowly or start further away. For long bounty
   trainings use the philox64 streams (CONVERGENCE-5.21.md, section 1).
3. Compact card grouping: the Multiway form now warns when you choose it, and the Fast
   preset uses Detailed. Your saved studies and the shipped fixtures are unchanged.
4. The heads-up solver's cores (JavaScript, WebAssembly, native) give slightly different
   strategies because each breaks exact ties differently; they agree on what matters
   (all converge, none contradicts the game value). The native solver has a new
   full-precision check of its numbers.

---------------------------------------------------------------------------------------

EightMax 5.20

Release notes: RELEASE-5.20.md. First thing to do on your PC: WINDOWS-TESTS-5.20.md
("Run 5.20 focused validation.bat", about 30 to 60 minutes; then "Run 5.20 Windows
validation.bat"; then five minutes in the Preflop, Multiway and Postflop tabs).
Reports: FINAL-REPORT-5.20.md, CONVERGENCE-5.20.md, MATHEMATICAL-VALIDATION-5.20.md,
VALIDATION-5.20.md, BUILD-5.20.md.

What 5.20 is: cash games. A study can now have a rake (a rate and, if you want, a
cap; no flop, no drop) and, before the flop with three or more players, a 2 bb
straddle by the first player to act. In the Multiway tab tick "Cash game" in the
study form; in the Postflop tab fill in "Rake %" and "Cap (bb)". The Preflop tab has a
new source, "Cash 100–250bb": charts for 6 and 8 seats at 100, 150, 200 and 250 bb,
no ante, rake 5% capped at 3 bb, and a form for your own rake, cap, stack and
straddle.

What it found. On the river game with exact cards, a strategy trained with the rake
is nearer to equilibrium of the raked game than one trained without it. Ignoring a
5% rake capped at 1 bb costs about 0.3 points of the pot; ignoring 10% without a cap
costs about 1 point. On a grouped flop game with the capped rake the opposite came
out; the checks run after the measurement (they change no verdict) point to slower
training there, not to an error.
In the charts, the rake mostly changes how the small blind plays and how the opener
answers a 3-bet; removing the ante makes everyone open tighter.

Four warnings. (1) A raked game is not constant-sum: the programs report NashConv and
each player's gain, not "exploitability", and no trainer here is guaranteed to
converge on such a game. (2) The cash charts are approximate: the play after the flop
is an estimate, and the rake after the flop uses a factor measured on one kind of pot
(button against big blind, six seats) and applied to all. (3) One correctness check
I wrote beforehand failed as written (the heads-up solver's cores compared after 100
iterations, on 2 of 4 boards). JavaScript and WebAssembly drift apart with and without
rake; I read that as single against double precision, but the check run afterwards
does not show that the rake adds nothing, and the native-against-JavaScript failure
was not traced (FINAL-REPORT-5.20.md, section 5). (4) Known
limits: base-1 cash trees with unequal earlier contributions are trusted as written,
not pot-checked; a tour-5.15 or satellite study trained from the page cannot import
the desktop host's state (a 5.19 defect, not fixed); the GPU emulator's flop spots of
the identity check were not run.

In every check made so far, a study without the new options trains to the bytes of
5.19 (final chain: B0(a) identity against 5.19 (225 configurations) exit 0; B0(a) identity against 5.19 (every fixture, default and rbes, both stream kinds, one deal and frozen batches) exit 0 (224 of 224 identical); B0(c) chart model without a model and with pf-5.19-v1 against 5.19 exit 0 (54 of 54 comparisons identical (98 s)); B0(d) heads-up solver without rake, JavaScript, wasm-simd, wasm-scalar and native: all 12 spots identical to the 5.19 recording for each (exit 0); B0(d) test_gpu.c emulator, turn spots (turn, turn_icm, turn_c16): 5.19 twice and 5.20 identical (f68b52c57aa28999) exit 0; its flop spots not run; B0(e) fixture generator --check exit 0 (26 identical); B0(f), B0(i) JavaScript engine against 5.19 exit 0 (119 of 119 spots identical (200 JavaScript iterations each)); B0(g), B0(i) training continued across versions exit 0 (counts {"configurations": 25, "compared": 24, "identical": 24, "stopped": 1, "notApplicable": 0, "protocols13": 4, "protocols13Identical": 4} ok True); B0(h) gameHash of every fixture spec against 5.19 exit 0 (82 of 82 specs of 26 fixtures identical); the GPU emulator's flop spots were not run). Programs
5.10 to 5.19 refuse cash studies and their files.

----------------------------------------------------------------------------------

EightMax 5.19

Release notes: RELEASE-5.19.md. First thing to do on your PC: WINDOWS-TESTS-5.19.md
("Run 5.19 focused validation.bat", about 15 to 60 minutes; then "Run 5.19 Windows
validation.bat"; then two minutes in the Preflop tab). 5.19 changes the preflop chart
model only (JavaScript): up to four players in a pot, cold calls and cold 4-bets
against a 3-bet, and the machinery to value pots with flop solves. New charts at 25
and 100 bb are beside the 5.18 charts, which are still shown first: the solved
values failed their held-out test (FINAL-REPORT-5.19.md). No trainer, evaluator or
checkpoint changed.

----------------------------------------------------------------------------------

EightMax 5.18

Release notes: RELEASE-5.18.md. First thing to do on your PC: WINDOWS-TESTS-5.18.md
("Run 5.18 focused validation.bat", about 30 to 60 minutes; then "Run 5.18 Windows
validation.bat"). It also runs the checks of 5.11 to 5.17, the graphics-card checks of
5.17 among them. Reports: FINAL-REPORT-5.18.md, CONVERGENCE-5.18.md,
MATHEMATICAL-VALIDATION-5.18.md, VALIDATION-5.18.md, BUILD-5.18.md.

What 5.18 is: bet sizes the solved tree does not have. A study is solved for a few bet
sizes. A real opponent bets other amounts. 5.18 does two things about that.

It maps a real bet onto the solved sizes. Between two solved sizes the bet is taken as
both, with weights ("blend", the default), or as one of them ("nearest", "harmonic").
In the program window: Multiway, open a study on the desktop, "Explore strategy"; under
the action buttons there is a field for a size the tree does not have. From the command
line: mwcli --offtree, for a whole line of real actions.

And it measures what the missing size costs. A solved strategy is written into the same
game with one more bet size (mwcli --translate), and the exact check of 5.17 says how
much an opponent who uses that size can win. On the games measured the answer is: a
lot, whatever the mapping, when the size lies outside the solved sizes; little, with
"blend", when it lies between two of them. Solving with the size is better than mapping
onto the sizes you have. CONVERGENCE-5.18.md has the numbers. They are for two players
after the flop; nothing was measured for three or more players or before the flop.

Nothing trains differently: every study of 5.17 gives the same result to the byte.

EightMax 5.17

Release notes: RELEASE-5.17.md. First thing to do on your PC: WINDOWS-TESTS-5.17.md
("Run 5.17 focused validation.bat", about 30 to 55 minutes; then "Run 5.17 Windows
validation.bat"). It also runs the checks of 5.11 to 5.16. Reports:
FINAL-REPORT-5.17.md, CONVERGENCE-5.17.md, MATHEMATICAL-VALIDATION-5.17.md,
VALIDATION-5.17.md, BUILD-5.17.md.

What 5.17 is: an exact check of a heads-up postflop strategy over whole ranges. Until
now the exact best response finished only for ranges of tens of hands. The new method
("exact-hu") carries every hand of a player through the tree at once. With every hand
the board leaves for both players (1081 to 1176 hands each) it takes a fraction of a
second on a river or turn and a few seconds on a flop, on one processor core.

It runs on the CPU or on the graphics card (through OpenCL), and the two must give the
same number down to the last bit: the program checks the card's arithmetic before it
uses it and repeats part of the card's work on the CPU. Here that was tested with a
substitute for a graphics card only. Whether your RTX 4060 Ti gives the same bits, and
whether it is faster than your processor, is what the validation on your PC answers.

How to use it: from the command line (mwcli --gain with "method":"exact-hu"; see
RELEASE-5.17.md). There is no button for it in the program window yet.

Nothing trains differently: every study of 5.16 gives the same result to the byte.

EightMax 5.16

Release notes: RELEASE-5.16.md. First thing to do on your PC: WINDOWS-TESTS-5.16.md
("Run 5.16 focused validation.bat", about 25 to 45 minutes; then "Run 5.16 Windows
validation.bat"). It also runs the checks of 5.11 to 5.15. Reports:
FINAL-REPORT-5.16.md, CONVERGENCE-5.16.md, MATHEMATICAL-VALIDATION-5.16.md,
VALIDATION-5.16.md, BUILD-5.16.md.

What 5.16 is: a measurement of the three hand groupings of the Multiway tab, and one
new grouping. The same small games were solved with Compact, Detailed and Exact cards
and scored by the exact best response, which always sees the real cards.

What it found. Compact has a large error that no amount of training removes. Detailed
does not: on these games it is as good as Exact cards. So where Detailed fits in
memory, use Detailed. Where it does not, there is now a fourth choice, "Ranked (5.16)":
it sorts a hand by its place in the range of its own seat. It beats Compact on every
game measured and needs about a fifth of Detailed's memory on the large flop fixture,
but it is clearly less accurate than Detailed. It works for flop, turn and river
studies, not for preflop studies.

What it did not find out: anything about ranges of hundreds of hands (the ready-made
studies) or about preflop studies. The exact check does not exist at that size. The
games measured have 10 to 60 hands a seat.

Nothing trains differently: every study of 5.15 gives the same result to the byte, the
default grouping is still Detailed, and the ready-made studies keep their groupings.

EightMax 5.15

Release notes: RELEASE-5.15.md. First thing to do on your PC: WINDOWS-TESTS-5.15.md
("Run 5.15 focused validation.bat", about 20 to 40 minutes; then "Run 5.15 Windows
validation.bat"). It also runs the checks of 5.11 to 5.14. Reports:
FINAL-REPORT-5.15.md, CONVERGENCE-5.15.md, MATHEMATICAL-VALIDATION-5.15.md,
VALIDATION-5.15.md, BUILD-5.15.md.

What 5.15 changes for you: bounties and future hands. A tournament study can now carry
a bounty on every player (knockout, or progressive knockout where half is paid at once)
and can value each result of the hand by the next hands at the table instead of by the
stacks alone. In the Multiway tab choose Tournament ICM and fill in "Bounties" and
"Future hands simulated"; four ready-made studies are in the Study tab under "Bounties
and future hands". The push/fold calculator (Preflop > Custom / ICM) uses the same
rules and now goes up to four future hands at small tables.

Three warnings. (1) Both are models: what a bounty is worth later and how the next
hands go are assumptions, checked for arithmetic and not against real tournaments.
(2) The calculator's results with bounties are different from 5.14, on purpose: the
old rule left most of the bounty money out. (3) Future hands are slow at the start of
a study, and more of them are not shown to be better; one is a sensible correction
for who posts the big blind next.

Nothing else trains differently: every study of 5.14 gives the same result to the byte.
The two comparisons asked for with 5.14 (the rbes kit and "Run 5.14 equal-time
comparison.bat") are still open and still worth running.

EightMax 5.14

Release notes: RELEASE-5.14.md. First thing to do on your PC: WINDOWS-TESTS-5.14.md
("Run 5.14 focused validation.bat", about 15 to 30 minutes; then "Run 5.14 Windows
validation.bat"). It also runs the checks of 5.11, 5.12 and 5.13. Reports:
FINAL-REPORT-5.14.md, CONVERGENCE-5.14.md, MATHEMATICAL-VALIDATION-5.14.md,
VALIDATION-5.14.md, BUILD-5.14.md.

What 5.14 changes for you: nothing you will see, and nothing in how a study trains
unless you ask for it. This release was about training speed. Two experimental
"pruning" trainers were built and measured; they did not show a benefit at equal
training time on the 20 reference games, so they stay switched off (a study can ask
for one by name: RELEASE-5.14.md). Training on several threads writes exactly the
states it wrote before, a little faster in one stage.

What it needs from you: "Run 5.14 equal-time comparison.bat" (about 2 to 2.5 hours,
no GPU; leave the PC alone meanwhile). It measures on your processor what could only
be measured on 4 cores here: whether threads buy better results in the same time.
Send back the folder "equal-time-results" (WINDOWS-TESTS-5.14.md says which files).
The rbes comparison delivered with 5.13 is still the one that decides the next default.

EightMax 5.13

Release notes: RELEASE-5.13.md. First thing to do on your PC: WINDOWS-TESTS-5.13.md
("Run 5.13 focused validation.bat", about 10 to 25 minutes; then "Run 5.13 Windows
validation.bat"). It also runs the checks of 5.11 and 5.12. Reports:
FINAL-REPORT-5.13.md, MATHEMATICAL-VALIDATION-5.13.md, VALIDATION-5.13.md, BUILD-5.13.md.

What 5.13 changes for you: satellites. Where you type payouts you can type
"satellite 4" for four equal seats (up to 16 players in all); every value is then a
probability of winning a seat. For bigger fields the ICM tab has a card "Satellite,
large field" and the Multiway tab a payoff of the same name: enter the seats awarded
and the players at other tables as groups, for example "24x8, 38x18, 34x30, 22x52"
(24 players with 8 bb, and so on). Six satellite studies are in the Study tab.

One warning. The large-field numbers are only as good as what you enter for the other
tables. With just their number and the average stack, a result can be far off when
their stacks are very unequal (up to 35 points of seat probability in our tests).
Enter real stacks, or at least a few groups, when you can.

If you have 5.12: its two validation launchers end with "exit status 1" on every PC
because of a mistake in their script (the files are intact). Use the 5.13 launchers.

EightMax 5.12

Release notes: RELEASE-5.12.md. First thing to do on your PC: WINDOWS-TESTS-5.12.md
("Run 5.12 focused validation.bat", about 8 to 20 minutes; then "Run 5.12 Windows
validation.bat"). Reports: FINAL-REPORT-5.12.md, LIBRARY-5.12.md, VALIDATION-5.12.md,
BUILD-5.12.md.

What 5.12 changes for you: a table-size switch, 8-max / 6-max, in the header of the
application. With 6-max the Preflop tab shows a six-handed library (push/fold charts for
3 to 25 BB and the 15-100 BB charts, seats MP, HJ, CO, BTN, SB, BB), the Trainer drills
six-handed spots, the custom forms, the ICM calculator and the Multiway example start
with six players, the sample pots carry six antes, and the Study tab lists six new
six-handed studies first. With 8-max everything is as in 5.11. The choice is remembered.
Nothing in the trainer changed: a study, a saved state or a checkpoint of 5.11 gives the
same numbers in 5.12.

Two things to know about the 6-max charts. They are the 8-max charts' model with six
seats: the 15-100 BB charts value flops with an estimate (not with solved postflop
play), and the push/fold charts ignore which cards the folded players held. Both limits
are measured in LIBRARY-5.12.md. And the first seat of a six-handed table is called MP
here (the same seat is called UTG or LJ elsewhere).

The ZIP is smaller: test evidence of releases 2.3 to 5.8 that nothing in 5.12 reads is
now in a second archive beside the ZIP (EightMax-5.12-evidence-2.3-to-5.8.zip). You do
not need it to run or to validate 5.12.

EightMax 5.11

Release notes: RELEASE-5.11.md. First thing to do on your PC: WINDOWS-TESTS-5.11.md
("Run 5.11 focused validation.bat", about 5 to 12 minutes; then "Run 5.11 Windows
validation.bat"). Reports: FINAL-REPORT-5.11.md, MATHEMATICAL-VALIDATION-5.11.md,
CONVERGENCE-5.11.md, PERFORMANCE-5.11.md, VALIDATION-5.11.md, BUILD-5.11.md.

What 5.11 changes for you: a study no longer stops at 10,000,000 deals per seed. New
studies draw their random numbers from a 64-bit counter-based generator in which no
number is ever drawn twice; a study can ask for up to 2,000,000,000 deals per seed.
Results of a new study are therefore other numbers than 5.10 printed for the same seeds
(the same distribution). To get the numbers of 5.10 again, add the option
trainingStreams=5.10 to a study (mwcli --study ... trainingStreams=5.10). Saved states
and study checkpoints continue with the generator that trained them. Everything else is
as described for 5.10 and earlier below.

EightMax 5.10

Release notes: RELEASE-5.10.md. First thing to do on your PC: WINDOWS-TESTS-5.10.md
("Run 5.10 focused validation.bat", about 4 to 10 minutes; then "Run 5.10 Windows
validation.bat"). Reports: FINAL-REPORT-5.10.md, TRAINING-ENGINE-5.10.md,
MATHEMATICAL-VALIDATION-5.10.md, CONVERGENCE-5.10.md, PERFORMANCE-5.10.md,
VALIDATION-5.10.md, BUILD-5.10.md. Everything else is as described for 5.9 and earlier
below.

Extract the whole ZIP into a new folder and open EightMax.exe. No separate Python,
Node or programming runtime is needed to run the Windows app.

New in 5.10: an experimental training estimator, "rbes" (opt-in: "estimator":"rbes" in
a spec, estimator=rbes for mwcli.exe --study; not offered in the interface). Per deal it
updates every hand of a seat's range instead of the one hand that was dealt. Its
arithmetic was checked exactly against a brute-force walk of the whole betting tree and
against an independent implementation before any strategy was measured. In an experiment
planned in advance (20 small games with exact NashConv, 20 seeds each) it reached a
lower NashConv than the 5.9 trainer in the same training time on 11 games, was not
distinguishable on 9, and was worse on none. With exact NashConv it was NOT shown to
help on small six-player flops or on eight-handed push-or-fold games; on the shipped
six-player flop fixture the best available measure (a lower bound) favours it.
A response trained by "rbes" ("responseEstimator":"rbes" in a --response request) is a
much stronger quality measure than the 5.9 response: use it for large studies. The default trainer is unchanged: with the
same settings 5.10 writes the states 5.9 wrote, byte for byte, and solver checkpoints of
5.9 continue in 5.10. A state trained by "rbes" can only be continued by "rbes". No
percentage of "GTO" follows from any of this; for large games the only measure is still
a LOWER bound of what a best response wins. The 5.10 programs have not run on your PC
or on an NVIDIA GPU: your 5.9 validation results do not carry over. See
VALIDATION-5.10.md.

Version 5.9 (still true):

New in 5.9: the trained-response quality measure (mwcli.exe --response; "Run 5.9
response example.bat") now reports a confidence statement you can quote: a lower bound
of NashConv that holds for all seats at once with 95% confidence, without a normal
approximation ("summary" / "simultaneous" / "nashConvLowerBound"). The sum of per-seat
bounds that 5.8 printed is kept under an explicit name and is no longer the number to
read. Evaluating a trained response is 1.1 to 2.4 times faster with identical results
and uses all processors by default. Its random numbers now come from streams that
provably never overlap. A study the engine refuses no longer leaves a folder behind in
Documents\EightMax\studies. Training is unchanged: with the same seed 5.9 writes the
state 5.8 writes, so nothing in 5.9 makes a strategy converge faster. It is still a
LOWER bound, never an upper bound; no percentage of "GTO" follows from it. Solver
checkpoints of 5.8 continue in 5.9; saved studies of 5.8 must be finished with 5.8 or
started again. When 5.9 was released its programs had not run on Windows hardware; they have since
passed their validation on the target PC (95 of 95 focused and 192 of 192 full checks,
CUDA included: validation/5.10/baseline/windows-5.9-physical). See VALIDATION-5.9.md.

----------------------------------------------------------------------------------------

EightMax 5.8

Release notes: RELEASE-5.8.md. First thing to do on your PC: WINDOWS-TESTS-5.8.md
("Run 5.8 focused validation.bat", a few minutes; then "Run 5.8 Windows validation.bat").
Reports: FINAL-REPORT-5.8.md, CONVERGENCE-5.8.md, PERFORMANCE-5.8.md,
MATHEMATICAL-VALIDATION-5.8.md, VALIDATION-5.8.md, BUILD-5.8.md. New functions:
USER-GUIDE-5.8.md. Everything else is as described for 5.7.1 and 5.7 below.

Extract the whole ZIP into a new folder and open EightMax.exe. No separate Python,
Node or programming runtime is needed to run the Windows app.

New in 5.8: a stronger measure of strategy quality for studies with several betting
streets and for large studies, the trained response (mwcli.exe --response; "Run 5.8
response example.bat"). For every seat a response is trained against the other seats'
trained strategies and its gain is measured on independent deals; the sum over the
seats is a proven lower bound of NashConv inside the study's bet sizes. It is never an
upper bound, it is not "exploitability" with more than two players or with ICM, and
no percentage of "GTO" follows from it. On small games with exact answers it found far
more than the measures of 5.7 wherever there is more than one betting street. Five new
reference games with exact answers cover tournament situations. A study whose budget
exceeds what one engine state supports (10,000,000 updates) is now refused when it is
configured instead of failing after hours of training. The exact ICM cache wastes
fewer entries on eight-handed final tables, with identical results. A defect of the
desktop host that could refuse a checkpoint request sent immediately after another
one is repaired. The default trainer, the evaluators, the statistics, the GPU code,
the file formats and the interface are unchanged: with the same seed 5.8 writes the
state 5.7.1 writes. Solver checkpoints of 5.7.1 continue in 5.8; saved studies of
5.7.1 must be finished with 5.7.1 or started again. The 5.8 programs have not run on
Windows hardware or an NVIDIA GPU; they were run under Wine, and the PowerShell
script could not be executed in development. See VALIDATION-5.8.md.

EightMax 5.7.1

A reliability patch to 5.7. What changed: PATCH-NOTES-5.7.1.md. First thing to do on
your PC: WINDOWS-TESTS-5.7.1.md ("Run 5.7.1 focused validation.bat", a few minutes;
then "Run 5.7.1 Windows validation.bat"). Reports: FINAL-REPORT-5.7.1.md,
VALIDATION-5.7.1.md. Everything else is as described for 5.7 below.

Extract the whole ZIP into a new folder and open EightMax.exe. No separate Python,
Node or programming runtime is needed to run the Windows app.

New in 5.7.1: the first run of the 5.7 validation on a Windows PC (81 passed, 1
failed) showed that two of its checks did not test what they said. The failed one
changed only white space in a saved study's manifest and expected a refusal; the
manifest's checksum covers its data, not its formatting, so the program was right
and the check was wrong. Another gave a small study a memory budget it never
reached and counted its normal completion as a pass. Both are replaced by checks
that the program runs itself (mwcli.exe --selftest571): real damage to copies of a
checkpoint, a real memory stop, and controls that reject a mere "exit 0". One
defect of the program was found and repaired on the way: after a damaged manifest
had been recovered from the previous one, a kill during the very next save could
leave no usable manifest. Training, evaluation, statistics, GPU code, file formats
and the interface are unchanged; complete studies give the numbers of 5.7. Solver
checkpoints of 5.7 continue in 5.7.1; saved studies of 5.7 must be finished with 5.7
or started again. The 5.7.1 programs have not run on Windows hardware or an NVIDIA
GPU; they were run under Wine, and the PowerShell script could not be executed in
development. See VALIDATION-5.7.1.md.

EightMax 5.7

Current release: RELEASE-5.7.md. User instructions: USER-GUIDE-5.6.md (unchanged; what
5.7 adds is in RELEASE-5.7.md). First thing to do on your PC: WINDOWS-TESTS-5.7.md
("Run 5.7 Windows validation.bat").
Reports: FINAL-REPORT-5.7.md, PERFORMANCE-5.7.md, CONVERGENCE-5.7.md, VALIDATION-5.7.md,
BUILD-5.7.md.

Extract the whole ZIP into a new folder and open EightMax.exe. No separate Python,
Node or programming runtime is needed to run the Windows app.

New in 5.7: one training with several deals per update now uses several processor
cores for preparing, traversing and merging the deals, chooses the number of threads
by measurement, and writes exactly the state 5.6 wrote, whatever the thread count;
sampled evaluation (action values and the quality measure of large studies) no longer
rebuilds betting states and pot layouts on every visit and returns the same numbers
in much less time; the Windows validation script, its launcher and the CI workflow
were rewritten so that a failed required check cannot end in a passed run. The default
trainer and every statistic are unchanged. No new training algorithm became the
default. Solver checkpoints of 5.6 continue in 5.7; saved studies of 5.6 must be
started again. Native Windows and NVIDIA GPU execution were not physically tested in
development; the Windows programs were run under Wine, and the new PowerShell script
has never been executed. See VALIDATION-5.7.md.

EightMax 5.6

Current release: RELEASE-5.6.md. User instructions: USER-GUIDE-5.6.md.
First thing to do on your PC: WINDOWS-TESTS-5.6.md ("Run 5.6 Windows validation.bat").
Reports: FINAL-REPORT-5.6.md, CONVERGENCE-5.6.md, STATISTICAL-VALIDATION-5.6.md,
PERFORMANCE-5.6.md, VALIDATION-5.6.md, BUILD-5.6.md.

Extract the whole ZIP into a new folder and open EightMax.exe. No separate Python,
Node or programming runtime is needed to run the Windows app.

New in 5.6: the default trainer computes exactly what 5.5 computed and does it
faster; exact multiway and ICM evaluation no longer needs a large cache and skips
card-by-card runouts where nobody can act; every study result says what its number
of trainings supports and declares a best action only when that is supported; two
programs cannot work on the same saved study at once. Two experimental training
estimators are available as opt-ins and are not the default. Solver checkpoints of
5.5 continue in 5.6; saved studies of 5.5 must be started again. Native Windows and
NVIDIA GPU execution were not physically tested in development; the Windows
programs were run under Wine. See VALIDATION-5.6.md.

EightMax 5.5

Current release: RELEASE-5.5.md. User instructions: USER-GUIDE-5.5.md.
Reports: STATISTICAL-VALIDATION-5.5.md, CONVERGENCE-5.5.md, PERFORMANCE-5.5.md,
CHECKPOINT-RECOVERY-5.5.md, VALIDATION-5.5.md, BUILD-5.5.md.

Extract the whole ZIP into a new folder and open EightMax.exe. No separate Python,
Node or programming runtime is needed to run the Windows app.

New in 5.5: calibrated confidence for action rankings (or an explicit refusal),
automatic saving and resuming of decision studies, faster complete studies, and one
opt-in experimental trainer. The default trainer and the solver checkpoint formats
are unchanged. Native Windows and NVIDIA GPU execution were not physically tested in
development; see VALIDATION-5.5.md.

EightMax 5.4

Current release: RELEASE-5.4.md. User instructions: USER-GUIDE-5.4.md. Measured accuracy, convergence, performance and limitations are in the 5.4 reports. Default trainer and checkpoint formats are unchanged.

EightMax 5.3 - reliable decision-study reporting
===============================================

Extract the whole ZIP into a new folder and open EightMax.exe.
No separate Python, Node or programming runtime is needed to run the Windows app.
Use the Study tab to run a built-in fixture or open a result file.

5.3 repairs evaluation uncertainty and incomplete-study completion claims.
The headline and exports now report completed/requested seeds. Old 5.2 sampled
confidence is marked unavailable until fresh independent evaluation; recorded
frequencies, EVs, settings and timings are retained. Exact results can be reviewed
using their stored measurements. Intervals are approximate, model-dependent
confidence statements, not a claim that a strategy is GTO.

The Windows x64 executables are cross-built with MinGW-w64 GCC 14.2.
See RELEASE-5.3.md for the actual validation totals and remaining limitations.
Native Windows, Wine execution and physical RTX 4060 Ti validation were not
available in this session. Linux results are not Windows runtime certification.
See STUDY-STATISTICS-5.3.md for precise uncertainty and completion definitions.
Historical release descriptions and reports below are retained as history;
5.2 confidence claims are superseded by the 5.3 review.

EightMax 5.2 - 8-max MTT solver for Windows
============================================

NEW IN 5.2: HOW MUCH CAN I TRUST THE RECOMMENDED ACTION?
  - New Study tab. Pick one of the built-in tournament decisions (25 BB
    button open, a three-way flop, a six-way flop, a final-table ICM call)
    or open a study fixture file, then press "Run study". The solver
    trains the spot several times from different random seeds with
    growing budgets and shows, for your hand: how often each action is
    played, each action's EV, the EV gap between the two best actions
    with its uncertainty, how good the surrounding strategy is, how long
    it took and how much memory it used, and the first budget at which
    the answer was stable (or that it never became stable).
  - A near-tie is shown as a mix with its frequencies and EV gap, not as
    a forced "best action". Each study also retrains with one wider range
    and with one extra bet size, so you can see whether the advice
    changes.
  - "Open in Multiway tab" loads the same spot into the normal form.
    "Export JSON / CSV" saves every number shown. From a command prompt:
    "Run 5.2 study.bat" or  mwcli.exe --study studies\flop6-jack.emfix.json out.json
  - The growing-batch six-player trainer tested in 5.1 did NOT hold up at
    longer budgets and is not offered in the interface. Training results,
    tournament rules and checkpoints are unchanged from 5.1.
  - Everything in 5.2 was measured on a 4-CPU Linux development machine
    (Windows executables under Wine). Nothing was run on your PC or on a
    physical NVIDIA GPU.
Read RELEASE-5.2.md.

EightMax 5.1 - 8-max MTT solver for Windows
--------------------------------------------

NEW IN 5.1: FEWER CUDA CALIBRATIONS IN GPU PREFERRED AND HYBRID
  - 5.0 measured CPU against CUDA again for almost every batch: 96 times
    on the 2,400-deal turn of "Compare processing modes.bat" (7.6 ms and
    10.9 ms on your RTX 4060 Ti). 5.1 reuses a measurement for nearby
    batch sizes and measures again when the size moves out of range, the
    mode or GPU budget changes, or the GPU fails. On the simulated driver
    the count drops from 96 to 1, and the strategy is the same byte for
    byte. Most of the GPU modes' extra time on your PC is starting the
    CUDA driver, which 5.1 does not change. Not measured on a real GPU:
    run "Compare processing modes.bat" (now 5 rounds per mode).
  - An experimental growing-batch six-player trainer improved six-player
    quality at equal time on 40 fresh seeds, but it was worse early on a
    small three-player river. It is not the default. Strategies,
    tournament rules and checkpoints are unchanged; 4.9 and 5.0
    checkpoints resume to the same state.
Read RELEASE-5.1.md.

EightMax 5.0 - 8-max MTT solver for Windows
--------------------------------------------

NEW IN 5.0: AUTOMATIC MODE REALLY SKIPS THE GRAPHICS CARD FOR SMALL JOBS
  - 4.9 promised this, but the rule only worked for external-sampling
    training. The normal training used by "Compare processing modes.bat"
    (the 2,400-deal turn: 63.2 ms CPU vs 172.9 ms Automatic on your PC)
    still opened CUDA and then fell back to the CPU. 5.0 applies the rule
    to every training call. Results are byte-for-byte the same as CPU Only.
    GPU Preferred and Hybrid are unchanged.
  - The device report now explains each decision: the training path, the
    planned updates, the projected CPU time and the threshold, whether
    CUDA was opened, the calibrations, the GPU memory and the reason.
  - Run "Compare processing modes.bat" to see the new timing on your RTX
    4060 Ti. It was not measured for this release: no GPU was available.
  - A faster parallel six-player trainer was tested on ten fresh seeds. It
    trains faster but produced no proven quality gain per second, so it is
    not the default. Strategies, tournament rules and checkpoints are
    unchanged, and 4.9 checkpoints resume to the same state.
Read RELEASE-5.0.md.

EightMax 4.9 - 8-max MTT solver for Windows
--------------------------------------------

NEW IN 4.9: COMPRESSED CHECKPOINTS WORK ON A NORMAL WINDOWS ACCOUNT
  - Resuming training from a compressed (.emz) checkpoint failed on your PC
    ("cannot create a temporary file for decompression"): the old code put
    its temporary file in the root of drive C:, which normal accounts may not
    write. 4.9 creates a private temporary file in your TEMP folder (or next
    to the checkpoint if TEMP is unusable) and always cleans it up.
    "Run 4.9 checks.bat" tests this (15 checks; also run by
    "Run self-tests.bat").
  - Automatic mode no longer spends ~0.1 s preparing the graphics card for
    small training jobs the CPU finishes faster (results unchanged).
    GPU Preferred and Hybrid still try the GPU and may fall back to the CPU.
  - Exact "is this strategy good?" checks of large six-player studies use
    about half the memory of 4.8, same speed and same numbers.
  - A ten-seed study of eight training variants found none that trains
    better six-player strategies per second; the training engine is
    unchanged.
Read RELEASE-4.9.md.

EightMax 4.8 - 8-max MTT solver for Windows
--------------------------------------------

NEW IN 4.8: WORKING WINDOWS SELF-TESTS, FASTER STRATEGY-QUALITY CHECKS,
THE FOUR-PLAYER TEST FIXED
  - The Windows self-test script marked every passed section as failed
    (a PowerShell detail); fixed and confirmed on a real Windows machine of
    GitHub's build service: 126 checks passed, 8 of 8 sections.
    "Validate CUDA hardware.bat" could not start in Windows PowerShell 5.1;
    fixed.
  - "Is this strategy good?" measurements (exact best responses) are 4 to 9
    times faster on five- and six-player flop studies and on the four-player
    bubble, with exactly the same numbers as 4.7 (bit for bit).
  - A separate program written from scratch confirms the solver's exact
    best-response numbers up to the six-player flop.
  - Checkpoint comparison now says "improvement", "regression" or
    "inconclusive"; three new charts in the Quality tab.
  - The training engine and its results are unchanged. No claim of stronger
    strategies is made for 4.8 (the six-player study was not run yet).
  - Optional on your PC: "Run self-tests.bat" (now also runs
    "Run 4.8 checks.bat"). Nothing on your PC is required.
Read RELEASE-4.8.md.

EightMax 4.7 - 8-max MTT solver for Windows
--------------------------------------------

NEW IN 4.7: MEASURING STRATEGY QUALITY, A FASTER-CONVERGING EXPERIMENTAL
TRAINER, A CONVERGENCE DASHBOARD, CHECKPOINT COMPARISON AND COMPRESSION
  - Independent check of the training mathematics: a separate reference
    program (source/reference) solves Kuhn poker, Leduc hold'em, three-player
    Kuhn, a three-player push/fold game with side pots and ICM, and a
    weighted-range game by plain enumeration. It reproduces the published
    values (Kuhn -1/18, Leduc -0.0856) and statistically confirms that the
    sampled training updates (the formula EightMax uses) are unbiased.
    No defect was found in EightMax's training engine.
  - A new, OPTIONAL trainer ("own-hand enumeration") averages over all of the
    updating player's hands instead of sampling one. It is proven and tested
    to aim at the same answer as the standard trainer, with 4 to 10 times
    less random noise per update. Whether it is better PER SECOND is the
    question the ten-seed study answers - see RELEASE-4.7.md, section 2.
    The default trainer is unchanged (same strategy bytes as 4.4-4.6).
  - "Quality" tab: train a study and watch its measured quality live -
    NashConv / best-response gains (exact when possible, otherwise clearly
    labelled lower bounds or estimates with error bars), gains per seat,
    strategy changes, speed, memory and coverage, in seven charts and a
    checkpoint table. Export CSV/JSON; import earlier runs to compare.
  - mwcli --verify (quality report for a checkpoint), --compare (are two
    checkpoints different, and is either measurably stronger?), --monitor
    (training with automatic quality checks and stopping rules).
  - Checkpoints can be compressed without loss (about 45% of the original
    size on the large eight-player study): mwcli --compress / --decompress.
    Every mwcli command also reads compressed checkpoints directly.
  - Training engine inner loop: betting states are read in place instead of
    copied. Results are byte-identical to 4.6; measured 19-21% faster on two
    of five benchmark workloads with one thread, no measurable difference on
    the others (and with four threads).
  - PLEASE RUN on your PC: "Run self-tests.bat" (now also runs the new
    "Run 4.7 checks.bat") and "Validate CUDA hardware.bat"; keep
    Windows-self-test.json, EightMax-4.7-self-test.json,
    hardware-validation.json and device-results.json.
Read RELEASE-4.7.md.

EightMax 4.6 - 8-max MTT solver for Windows
============================================

NEW IN 4.6: THE FAILED 4.5 SELF-TEST, A MEMORY BUDGET FOR THE WHOLE PROGRAM
  - Your 4.5 "Run self-tests.bat" stopped because a checkpoint file
    (icm45b.state) was missing. The test script threw away the solver's
    messages and never checked whether the solver succeeded, so the real
    reason was lost. The same steps run correctly here, both natively and with
    the Windows build of 4.5 (byte-for-byte the files you ran) under Wine.
    What made them fail on your PC is still unknown and needs your next report.
  - 4.6 makes that impossible to miss again. The self-test now records, for
    every solver call: the command, folder, exit code, all output and error
    text, and the time it took. It checks that a file exists before using it.
    A failing section no longer stops the sections after it. A failed run
    keeps its files in a "Windows-self-test-evidence-..." folder next to the
    report.
  - mwcli now says exactly why a checkpoint could not be read or written
    (which step failed and the Windows error). A failed save always leaves
    the previous checkpoint untouched. If another program (for example a
    virus scanner) briefly holds a just-written file, saving retries for up
    to 3 seconds instead of failing.
  - New continuation test (25 checks, every step a separate run): 150+150,
    500+500 and 1000+1000 updates equal uninterrupted training byte for byte;
    so do four checkpoint generations, repeated save/restore, 1 or 8 threads,
    saves interrupted at three different points, cancelled training, and
    missing or damaged checkpoints. It runs inside "Run self-tests.bat".
  - One memory budget for the whole program: the open study, a checkpoint
    being restored, evaluations and background jobs now reserve from one
    shared budget before allocating. Anything that does not fit is refused
    (or a background job waits) and nothing already computed is changed.
    The budget follows EIGHTMAX_PROCESS_MIB. See it at /api/mw/memory.
  - Automatic GPU mode: the 4.5 report said Automatic was 21% slower than
    CPU-only. That comparison used 3 runs per mode, and Automatic's fastest
    run beat every CPU run. Automatic does not touch the GPU on such small
    first requests, so it ran the same CPU code. "Validate CUDA hardware.bat"
    now alternates the modes over 9 rounds and reports a 95% range.
  - Strategy quality: training is unchanged (same strategy bytes as 4.4 and
    4.5). Three exploration settings were tested on six games with ten new
    seeds; none was better or worse beyond chance, so the default was kept.
    No better-converging trainer exists yet.
  - STILL NOT DONE ON YOUR PC: please run "Run self-tests.bat" and "Validate
    CUDA hardware.bat" again and keep Windows-self-test.json,
    hardware-validation.json and device-results.json.
Read RELEASE-4.6.md.

EightMax 4.5 - 8-max MTT solver for Windows
============================================

NEW IN 4.5: MEMORY LIMITS THAT HOLD, ONE MORE WINDOWS NUMBER FIX, FASTER ICM
  - The audit was right: the strategy-coverage table used more memory than
    its limit (1.43 MB for a 1 MB limit; about 90 MB for the default 64 MB).
    4.5 counts every byte of it before allocating - including the old table
    copies that stay alive while it grows - and refuses to go over. The
    limit "coverageMiB" is now a true ceiling. If the limit is too small for
    an evaluation, counts are reported as "at least N" with an estimate, as
    before; EVs never change. Each result shows budget and peak bytes.
  - Background evaluations now reserve their coverage memory in the shared
    memory pool as well (before, only the table memory was reserved).
  - A new 200,000-number check found that the Windows C library misreads a
    few extremely large or small numbers in their last digit. EightMax now
    reads numbers with its own exact routine. Printing was already exact.
  - The 4.4 "Run self-tests.bat" could not finish on Windows: one line of
    the test script used a function that Windows PowerShell 5.1 does not
    have. Found by running the tests on a Windows machine in the cloud
    (no GPU) and fixed.
  - ICM (tournament payout) calculations for 5-8 players are about 1.4x
    faster with bit-identical results; eight-handed ICM training is 13-19%
    faster. Strategies are byte-for-byte the same as 4.4.
  - Strategy quality is the same as 4.4. Two new training options were
    tested on six games with ten seeds each; neither was better, so they
    stay off. No better-converging trainer exists yet.
  - STILL NOT DONE: nothing has run on your RTX 4060 Ti. GPU scheduling is
    unchanged. Please run "Run self-tests.bat" and "Validate CUDA
    hardware.bat" and keep Windows-self-test.json, hardware-validation.json
    and device-results.json.
Read RELEASE-4.5.md.

EightMax 4.4 - 8-max MTT solver for Windows
============================================

NEW IN 4.4: THE TWO 4.3 TEST FAILURES EXPLAINED AND REPAIRED
  - "Run self-tests.bat" failed in 4.3 on a last-digit difference
    (15.670177585564112 instead of ...113). The solver was right. Windows
    PowerShell 5.1 changed the number while the test converted it. The
    solver now also prints each exact result as its exact bit pattern, and
    the tests compare those, so no script can alter a digit. A failing
    check no longer stops the checks after it.
  - Sampled EV evaluations with a time limit came back late in 4.3 (up to
    0.2 s late in our measurements). The time went into tidying up strategy
    coverage data after the deadline. 4.4 does that work while it runs.
    Measured here: at most about 0.02 s late, for every limit and thread
    count tested. Partial results now say how many samples were completed.
  - Automatic GPU mode: your 4.3 hardware report showed Automatic staying on
    the CPU even when the warm GPU was faster. 4.4 Automatic times the
    CPU and both ways of using the GPU on real tables and uses the fastest.
    THIS HAS NOT BEEN MEASURED ON A GPU. Please run
    "Validate CUDA hardware.bat"; it now reports exactly this comparison.
  - Strategy quality is the same as 4.3. We tested nine alternative training settings on
    six games with ten seeds each; none was better across the board, so
    training is unchanged (4.3 and 4.4 produce identical study files).
  - New accuracy checks for multiway spots (six players on the flop down to
    heads-up, bubble and final-table ICM): betting rules, chip conservation,
    prize-pool sums and two independent calculations agreeing. All pass.
  - Nothing in 4.4 has been run on Windows or on an NVIDIA GPU yet. The
    Windows programs were checked under Wine (a Windows compatibility layer on Linux) only.
    Please run both .bat files and keep the three JSON reports.
Read RELEASE-4.4.md.

EightMax 4.3 - 8-max MTT solver for Windows
============================================

NEW IN 4.3: SHARED SHOWDOWN TABLES, WARM CUDA, LARGER EXACT COVERAGE
  - Exact EVs and exact response gains no longer repeat work. Your 4.2
    hardware report showed every worker (and every seat of a response-gain
    request) building its own copy of the same showdown table. 4.3 builds
    each table once per request, with all available threads helping, and
    counts showdown patterns while scoring. Numbers are identical bit for
    bit. Measured here (4 CPUs): eight-seat exact response gains 4-5x
    faster, exact eight-player EVs 1.2-2.9x faster.
    (Sampled one-decision response gains measured about 5% slower.)
  - CUDA stays warm. The device is opened, verified and kept once per
    program run; Automatic opens it in the background instead of making an
    evaluation wait for start-up; set EM_GPU_PREWARM=1 to open it when the
    desktop app starts. Unused GPU buffers are released after 60 s idle.
  - GPU and CPU work on the same table together: the GPU takes batches,
    CPU threads take the rest or count patterns of GPU-scored boards. The
    long GPU "lock waits" in your 4.2 report came from duplicate tables and
    are gone in the simulated tests.
  - Strategy coverage counts are exact up to 2 million information sets by
    default (coverageMiB to change it). Beyond the limit results say
    "lowerBound" and add an approximate estimate, clearly labelled.
  - Ten-seed convergence study: no training variant was better on every
    game, so training is unchanged (identical states).
  - Validate CUDA hardware.bat now measures cold vs warm GPU use in one
    program run for every mode and 1-24 threads. GPU speed on your RTX 4060
    Ti has NOT been measured for 4.3 yet - please run it.
Read RELEASE-4.3.md.

EARLIER (4.2): CORRECT COVERAGE, SAFE CUDA CONTEXTS, MUCH FASTER EXACT EVs
  - Strategy coverage is counted correctly. 4.1 could count one information
    set twice (observed, merged from a worker, observed again), could merge
    two different ones, and mixed the seat into bits of the betting-state
    number. 4.2 keeps every key unmodified and merges worker results as a set
    union, so counts no longer depend on the number of threads. Results now
    show distinct information sets (with a stored row / using the fallback)
    separately from policy lookups (visits). Training, regrets and EVs were
    never affected; only the reported counts were.
  - CUDA works from every worker thread. The 4.1 message "CUDA allocation,
    VRAM reserve or launch failed during an EV table" came from driver calls
    made on EV worker threads on which the CUDA context was not current (the
    driver keeps a current context per thread). 4.2 makes the context current
    for exactly the duration of each call, on whichever thread calls, and
    releases every buffer. This was reproduced and fixed with a driver test
    double that enforces the real driver's rules; it has NOT yet been
    confirmed on your RTX 4060 Ti - run Validate CUDA hardware.bat.
  - CUDA problems are reported precisely: the driver call, its error name and
    code, the thread, requested bytes, free VRAM, budget and reserve, and
    whether the CPU took over. A table that does not fit the GPU budget goes
    to the CPU without disabling the GPU; a genuine driver fault disables it
    for the session. The results are identical either way.
  - Exact EVs and exact response gains are about 5-24x faster (identical
    numbers, bit for bit). Profiling showed that 96% of the time went into
    counting showdown rank patterns, not into evaluating boards (3%), which is
    why the GPU could never speed up complete EVs much. 4.2 counts them once
    per table and derives every subset exactly.
  - Automatic processing starts CUDA only after a run has already spent at
    least the expected CUDA start-up time on CPU table work, so short
    evaluations no longer pay for GPU start-up. Results show the requested
    AND the actual device, and a time profile.
  - The GPU memory check in the hardware validator was wrong in 4.1 (the
    equity kernel needs only about 2.7 KB, so a 1 MiB budget is enough). 4.2
    measures the real request and tests one byte below it and exactly at it.
  - Validate CUDA hardware.bat re-runs the 4.1 failing configurations, the
    budget checks, response gains with 1 to 24 workers and the new
    gpustress.exe (concurrent GPU jobs, cancellation on the GPU, repeated
    CUDA start-up), all compared bit for bit with the CPU.
Training is unchanged (byte-identical states). Read RELEASE-4.2.md.

EARLIER (4.1): SAFER INPUT, RELIABLE JOBS, HONEST STATISTICS, FASTER GAINS
  - Malformed numbers are refused. Values such as 1e300, 2^64, fractions,
    null or "512" in any request field are rejected with a clear message
    BEFORE they are converted. In 4.0 such values could crash the desktop
    host (undefined behaviour reproduced in 10 of 16 tested input paths).
  - Background evaluation jobs: a job that waits in the queue now gets its
    full time limit once it starts (4.0 subtracted the waiting time). The
    intermittent Windows test failure of 4.0 was traced to the test comparing
    a live memory measurement, not to the engine; the test was corrected and a
    repeated concurrent-start stress test was added.
  - Action comparisons account for the number of actions and for picking the
    highest estimate. Labels: "best (supported)" only when an action beats
    every other one with family-wise 95% confidence; "highest estimate (not
    established)" when the top estimate is not clearly ahead; "lower
    (supported)", "difference uncertain" (never evidence of equality) and
    "equivalent within margin" (only with a margin you set). The tooltip shows
    the simultaneous interval. In simulations the 4.0 labels made a false
    claim in 20% (4 equal actions) to 50% (8 equal actions) of runs; 4.1 in
    about 5%.
  - Work budgets: the EV result reports the work done (board evaluations,
    tree visits, samples, ICM evaluations, ...). A new "Board-evaluation
    limit" and a "Memory (MiB)" field join the time limit, sample count and
    visit budget. An exact result is never shown when a budget ran out.
  - Strategy quality: "Measure response gains" (explorer) runs a background
    job and lists every seat (UTG ... BB) with the evaluator used (exact,
    restricted or sampled one-decision deviation), gain, 95% interval,
    samples, seed, time and fallback share. Seats are evaluated in parallel:
    eight-seat exact gains 19.1 s -> 4.7 s on 4 threads, identical numbers.
    Restricted and sampled gains are lower bounds, never exploitability.
  - Training is unchanged. A new convergence study (other DCFR settings, exact
    measurements, five seeds, multiplicity-adjusted) found no setting better
    than the default, so none was adopted.
  - The GPU report shows why each showdown table ran on the CPU or GPU and the
    peak VRAM used. The RTX 4060 Ti has still NOT been tested: run
    Validate CUDA hardware.bat; its "physicalNvidiaExecution" field says
    whether CUDA really ran on your PC and matched the CPU.
Read RELEASE-4.1.md for measurements, test results and limitations.

EARLIER (4.0): RESPONSIVE, CANCELLABLE AND CLEARER ACTION EVs
Open a native study, choose Explore strategy, pick a decision and a hand
class, then "Calculate EVs". 4.0 changes how that works:
  - EVs run as BACKGROUND JOBS on the desktop host. While a large evaluation
    runs you can keep navigating the explorer, change hands, look at results
    and checkpoints, and press Cancel at any time. The status line shows the
    job state, elapsed time, completed samples, runout boards scored (and how
    many on the GPU), the current stage and evaluation memory. No completion
    percentage is shown because the remaining work is not known in advance.
  - Time limits are enforced. 3.9 could ignore a 100 ms limit for more than
    ten seconds in an eight-player preflop ICM spot; 4.0 stops within a few
    milliseconds of the limit (measured: 101-102 ms for a 100 ms limit on
    Linux, under Wine and on a GitHub Windows runner). A timed-out EXACT
    evaluation shows no numbers; a timed-out sampled evaluation shows its
    completed samples marked PARTIAL, only if at least 100 were completed.
  - New controls: Method (Automatic/Exact/Sampled), Utility (ICM or chip EV in
    tournament studies), Time limit, Visit budget, Processing (Automatic, CPU
    only, GPU preferred, Hybrid CPU/GPU), Equivalence margin, and how
    untrained states are handled (uniform, fold/check or call/check fallback,
    or refuse).
  - Honest comparisons. Each action is labelled against the highest estimate:
    "lower (supported)" when the 95% interval of the paired difference
    excludes zero, "difference uncertain" when it does not - which is NOT
    evidence that the actions are equal - and "equivalent within margin" only
    if you set a margin and two one-sided tests support it. Overlapping
    intervals are never presented as equality.
  - Strategy coverage. Every result reports how many strategy lookups found a
    trained row, which fallback policy replaced the missing ones and how much
    probability passed through them. A red warning appears when the share is
    notable (default 5%) or substantial (25%), because those EVs depend on the
    fallback assumption rather than on a trained strategy.
  - Exact evaluations are much faster in multiway all-in spots (showdown tables
    shared by all terminals of a deal; e.g. 24.5 s -> 2.0-2.4 s single-threaded,
    1.3 s with threads, for the eight-player push/fold root) and use several
    CPU threads. Results do not depend on the thread count.
  - Response gains have three clearly named modes: exact best response (small
    games), restricted best response (best response on the study's first
    street, exact or sampled) and the 3.9 sampled one-decision deviation.
    None of them is a claim that an eight-player game is solved.
Training is unchanged from 3.9 (byte-identical strategies). Read
RELEASE-4.0.md for measurements, test results and limitations, and run
Run self-tests.bat and Validate CUDA hardware.bat on your PC: the RTX 4060 Ti
CUDA path for EV showdown tables has NOT been run on NVIDIA hardware yet.

EARLIER (3.9): ACTION EVs, RESPONSE GAINS AND STRICT EXPLORER REQUESTS
Open a native study and choose Explore strategy (preflop to river) as in 3.8.
At a decision, click a hand class, then "Calculate EVs of the selected class"
(or "Calculate EVs of every hand"). EightMax computes the expected value of
every legal action (fold, check, call, bet/raise sizes, all-in) for each combo,
the EV of the stored mixed strategy, and each action's difference from it.
  - EVs are COMPUTED from the game model, not read from the checkpoint (it
    does not store EVs) and not derived from strategy frequencies or regrets.
  - Every later decision of every seat follows the named continuation policy
    (Average = solver output, or Current regret matching). Opponent ranges are
    weighted by their own strategy on the path and by card removal.
  - Chip-EV studies report BB; ICM studies report tournament equity (payout
    units). Small spots are enumerated exactly; larger ones are Monte Carlo
    estimates with sample counts, a seed and 95% intervals (shown as +/-).
  - "Matrix shows" switches the 13x13 matrix between strategy frequencies, the
    EV of one action, EV minus mixed-strategy EV, and the EV standard error.
    Classes without computed combos stay empty.
Desktop API: POST /api/mw/ev and POST /api/mw/response-gain (see
source/native/MW-PROTOCOL.md). Malformed explorer, EV and response-gain
requests (for example "rangeSeat":"nonsense", negative offsets, fractional
numbers, unknown fields) are now refused with HTTP 400 instead of being
silently converted. Response gains are exact best responses for small studies
(exact exploitability for heads-up chip EV) or clearly labelled sampled
one-shot deviation gains per seat for large multiway studies; they are not
claims that an eight-player game is solved.
Read RELEASE-3.9.md for test results, measurements and limitations.

EARLIER (3.8): STRATEGY EXPLORER FOR NATIVE STUDIES
Extract the ZIP and double-click EightMax.exe. Open Multiway, then Native
checkpoint recovery, and open a saved native study (Open latest on desktop or
choose a portable .emstudy). Choose Explore strategy (preflop to river).
Click actions to move through the solved betting tree, select flop, turn and
river cards when a street ends, and click a hand in the 13x13 matrix to see
each combo. Previous decision and the history buttons go back. Strategy
switches between the average strategy (the solver output) and current regret
matching. Range of shows another seat's reach distribution. The explorer reads
one decision point at a time from the desktop host, so large studies are not
copied into the browser. EVs are not shown: saved native studies do not store
them. Branches outside the solved bet sizes are refused, not invented.
Native restores are now checked against an up-front memory estimate and are
refused with the required and available MiB when they cannot fit.
Read RELEASE-3.8.md for measured speed, accuracy, memory and test results.

CONTINUING A NATIVE STUDY
After verification, enter Additional updates and choose Continue training.
View starting-hand strategy shows root action probabilities. Use Save native
checkpoint to commit and Close desktop study to release memory.
The default storage cap is 2,048 MiB. See RELEASE-3.7.md for larger studies,
generation retention, disk estimates and RAM limits.
Use Run self-tests.bat and Validate CUDA hardware.bat for your Windows PC.

QUICK START
1. In Windows Explorer, right-click the ZIP, choose Extract All, and open the
   EightMax folder.
2. Double-click EightMax.exe. Keep its console window open while studying.
   It opens a browser at a local address, usually http://127.0.0.1:8708/.
3. Choose Multiway. For a six-way example, select 6 under Players
   in the pot, leave Players dealt in at 8, and click Solve flop.
   In Action explorer, choose Check for each player, then choose a turn card.
   Follow another betting line or deal a river when the turn betting closes.

EightMax-Offline.html is a browser-only alternative. Open it in a current
version of Edge, Chrome or Firefox. It includes the same multiway postflop solver
and preflop charts. EightMax.exe also enables native heads-up solving, GPU
support and saved heads-up solutions. Both entry points work locally.

HISTORICAL CHANGES IN 3.6
Open Multiway and use Save training for a portable .emstudy file. Enable the
autosave interval to keep recoverable generations in Documents\EightMax.
Checkpoint recovery details shows progress, generation, time, size, integrity
and disk or storage policy errors. The default per-checkpoint cap is 2 GiB
with 128 MiB of disk space reserved. Read RELEASE-3.6.md for storage policy,
validation, memory requirements and measured accuracy and performance.

Extract the ZIP completely before double-clicking EightMax.exe. Run self-tests.bat
produces Windows-self-test.json. Validate CUDA hardware.bat produces
hardware-validation.json for your Windows PC and RTX 4060 Ti.

HISTORICAL CHANGES IN 3.5
Open Multiway and choose Checkpoint recovery details to see generations,
download a portable checkpoint, or adopt an older legacy save. See
RELEASE-3.5.md for measured results and local hardware validation.

NEW IN 3.4
Desktop checkpoints are verified before commit. A failed background job can be
retried. Native full betting traversal now supports Compact and Detailed groups.
Eligible sampled batches can use CUDA for scoring. For tests, benchmark results,
known limitations and instructions for your PC, read RELEASE-3.4.md.

PREVIOUS RELEASE: NEW IN 3.2
Read RELEASE-3.2.md for checkpoint recovery, memory caps, supported grouped games,
accuracy measurements and Windows hardware validation. Results are in validation/3.2.

PREVIOUS RELEASE 3.1
Read RELEASE-3.1.md for the supported configuration matrix, measured accuracy per
second, CUDA status and known limitations.
- Large and preflop Multiway studies now train in native C++ too. Choose Wide
  ranges, Exact cards and Training engine = Native C++ when eligible. Big trees
  use native external sampling (sampled betting) instead of falling back to
  JavaScript; small trees still use full traversal. Results are identical to the
  JavaScript engine, only faster (about 8-9x on one thread, more with threads).
- Sampled-betting action streams = Per deal lets frozen batches (Deals per update
  above 1) use every CPU core. Shared keeps a single stream.
- The progress line shows which engine, algorithm, device and memory are in use,
  and why JavaScript was used if it was.
- Validate CUDA hardware.bat checks your NVIDIA GPU (e.g. RTX 4060 Ti) against the
  CPU with exact all-in equities and records speed. CUDA was not run on a physical
  GPU while preparing this release.

PREVIOUS RELEASE: NEW IN 3.0
Read RELEASE-3.0.md for supported games, accuracy measurements and outstanding hardware checks.
Balanced remains the accuracy preset. CPU Only is the initial multiway scoring device.
For native training choose Wide ranges, Exact cards and Native C++ when eligible.
The desktop interface offers CPU Only, Automatic, GPU Preferred and Hybrid CPU/GPU.
Run Compare processing modes.bat on Windows to test an identical turn study on your machine.
It records the observed device, wall time and a digest of the final strategy for each mode.
The earlier GPU self-test exercises the separate OpenCL heads-up engine.

ADDED IN 2.9
Read RELEASE-2.9.md for everything measured in this release and what remains
untested.
- Native C++ multiway training: in EightMax.exe, sampled Multiway studies that
  use Exact cards and chip EV train in native code with all CPU cores. That is
  about 7-11x faster than the browser engine, with exactly the same results.
  Choose Training engine = JavaScript to compare. Other studies train in
  JavaScript, and the result says why.
- Update scheme: Own-hand enumeration gives the most accurate strategies per
  sampled deal. Simultaneous (the default) is faster per second.
- Memory: EightMax.exe keeps the native host plus the reported browser memory
  within half of your RAM (at most 8 GB). EIGHTMAX_APP_MIB changes this. Studies
  too large for the budget are refused with an estimate.
- Browser checkpoints were tested across browser restarts and crashes.
- Version 2.9 had no CUDA support. Its executables were unsigned and tested under Wine on
  Linux, not on Windows.

PREVIOUS RELEASE: NEW IN 2.8
See RELEASE-2.8.md for setup, checkpoint recovery, resource limits, measured
accuracy, performance comparisons and release limitations.

PREVIOUS RELEASE: NEW IN 2.7
Read RELEASE-2.7.md and ACCURACY-SUMMARY.md for changes, measured results,
precision presets, and features that remain unimplemented or unverified.
The new Windows executable was cross-compiled, not run on Windows here.

PREVIOUS RELEASE: NEW IN 2.6
Full details: CHANGELOG.md. Test and benchmark results: validation/2.6/.

Seven- and eight-player presets solve again. Multiway postflop now has
Private ranges = Automatic (the default). It uses exact deal enumeration when
the spot fits the desktop limits and is practical to run, and sampled deals
(Wide ranges) otherwise. The result says which mode was chosen and why. In
2.5 the 7- and 8-player presets asked for exact enumeration and stopped with
a tree-limit error.

Fresh Windows engine. EightMax.exe is compiled from the included source
(MinGW-w64, 64-bit) and contains the native fixes that the 2.5 package's
older binary lacked. The interface, the engine and BUILD-INFO.json share a
version (2.6) and build id. The app warns if they ever differ. SHA256SUMS.txt
lists a checksum for every file. The executable is not digitally signed.

Honest accuracy numbers. Check accuracy now measures a sampled study exactly
whenever its spot can be enumerated. It copies the strategy into the exact
game and computes each seat's full best response. This showed that the old
tested-response figure understated the error: on the 3-player reference
river, sampled training is about 0.24 bb from a best response after 12,000
iterations, against 0.0003 bb for exact enumeration. Prefer exact
enumeration (Automatic does) when a spot fits. The tested-response check
used for larger spots is stronger now, but it is still a lower bound.
Completing the iterations does not make a strategy GTO.

Antes. 0.1 bb per dealt player remains the default (0.8 bb with eight dealt).
A preflop seat too short for the ante posts what it has and can win only what
it matched. With a big blind ante, the blind is posted before the ante.

Windows status: the new EightMax.exe was tested under Wine on Linux, not on
Windows. Run "Run self-tests.bat" on your PC once. GPU solving was checked
only with the built-in CPU emulator.

NEW IN 2.5
Future-game ICM (FGS). Custom push/fold with ICM has a Future hands setting:
Off, Next hand or Next 2 hands (4 players or fewer). Plain ICM values stacks
the moment the hand ends and ignores the blinds still to come. With FGS each
possible result is valued by solving the next hand at the same blinds with
the button moved one seat; busted players keep their finishing payout and
players at other tables keep their stacks. Example, 4-handed 50/30/20, big
blind ante, stacks 4/20/15/11 bb: the 4 bb player, who posts the next big
blind, jams 55% instead of 30%. Heads-up, where ICM is linear in chips, it
changes almost nothing. One hand takes about 2 s at 4 players and 15 s at 8.

Recalibrated 15-100bb charts. The equity-realization estimate behind the deep
preflop charts was hand-tuned. It is now fitted to 80 of EightMax's own flop
solves (20 representative flops, BTN-vs-BB and SB-vs-BB single-raised pots at
25 and 60 bb). On flops held out of the fit its error in pot share fell 14-19%.
Pots can now be won by more than their size when stacks are deep (heads-up
chip pots only). All nine chart depths were re-solved. Typical changes: the
button opens about 4 points wider at 40-60 bb, the small blind raises more
often instead of limping, and the big blind defends slightly wider. Re-solve
with postflop play remains the exact answer for any one spot.

Eight-player linked and postflop studies. Preflop-to-river and postflop
multiway studies now take up to eight seats (shove/call already did). Re-solve
with postflop play loads all eight seats of the 8-max chart instead of the
last six.

Faster multiway ICM. Tournament-payout studies keep many more ICM results in
memory and reuse betting labels. A six-player linked ICM study, 10,000
iterations, takes 9.2 s instead of 12.5 s in 2.3 on the same machine, with
less memory. Results are bit-for-bit unchanged.

Accuracy report. source/tools/accuracy_report.js measures accuracy and writes
validation/ACCURACY.txt. Push/fold is checked by an independent oracle with
exact card removal: the solved strategies are within 0.0004 bb (or prize
units) of a true equilibrium, and EVs agree within 0.01. On a small
three-player river, exact deals reach a 0.0003 bb best-response gain in 5,000
iterations, while sampled deals still vary by seed after 12,000. When a spot is
small enough for exact deals, use them.

Windows build and verification. .github/workflows/windows.yml, restored in the
package, runs the tests on a Windows machine, compiles a fresh EightMax.exe
from this source, checks the 2.5 host fixes, and produces a release zip
built around the fresh executable with Windows test reports in validation/.
VALIDATION-2.5.json summarizes the checks run for this package; the 2.3
reports are kept in validation/2.3.

Fixes. An empty request to the native host no longer crashes it; every route
returns an error instead. Saved solutions can no longer use Windows device
names such as CON, NUL, AUX, COM1 or LPT1, which Windows treats as devices
rather than files, and saving before solving reports a clear message instead
of a server error. Very large solves whose river data would overflow the GPU's
32-bit offsets now fall back to the CPU instead of corrupting the GPU data.

NEW IN 2.4
Ante structures. Multiway studies, linked preflop, Shove / call and custom
push/fold now offer Each dealt player (classic, default 0.1 bb), Big blind
ante (default 1 bb, posted once by the BB) or No ante. Postflop studies with a
big blind ante can name the live seat that posted it for ICM start stacks.
The built-in push/fold and 15-100bb chart libraries remain classic-ante.

Faster Wide ranges convergence. New Wide studies use linear iteration
weighting (Linear MCCFR): later, better-informed iterations count more. On a
heads-up river reference with two sizes and raises, the tested best-response
gain after 16,000 iterations fell from about 0.010 to 0.002 bb. Training
saved by 2.3 resumes with its original uniform weighting. New saves use the
2.4 format; 2.3 files still load.

Geometric bets. Enter g in a multiway bet box for the pot fraction that gets
the effective stack in by the river at the same fraction on every street.

Overcalls and solved charts. Custom push/fold has Solve with overcalls, which
opens the spot in Shove / call, where every seat can call, overcall or
isolate. The 15-100bb charts have Re-solve with postflop play, which loads the
last six seats into the linked preflop-through-river study instead of the
charts' equity-realization estimate.

Heads-up locks. A Suit isomorphism switch is now in the heads-up setup. With
it on, a strategy lock after a turn or river card that has suit twins is
refused, because it would also lock the twin cards. Turn it off to lock there.

Fixes. The native host no longer overflows when scheduling accuracy checks
for very tight targets, and Build, Load, Save and Lock can no longer race a
solve that is starting. Negative, infinite or missing stacks, range weights
and report iteration counts are rejected or clamped.

Windows: this EightMax.exe carries the 2.4 interface and all browser engines
on the verified 2.3 native heads-up core. The native fixes above are in
source/native; the included GitHub workflow compiles and tests a fresh
EightMax.exe with them. Validation: 76 regression tests and the packaged
UI/worker smoke tests pass; native checks passed on Linux.

NEW IN 2.3
Multiway training can now be saved and continued after closing the app.
After solving or pressing Stop, click Save training. Keep the downloaded
.emstudy file. Use Load saved training at the top of Multiway to reopen it,
then enter Additional iterations and click Continue training. Both browser
and desktop entry points use this format. It includes the setup, regrets,
average strategy, iteration count and both training random states.

A restored study continues the same training sequence on the same engine.
Save/load works for enumerated postflop, sampled postflop, linked preflop
and shove/call studies, with chip EV or ICM. Checkpoints use exact Float64
values and an integrity checksum. Damaged or incompatible files are rejected
without replacing the current study. This format starts with version 2.3;
older native heads-up .em8 solutions remain a separate, view-only format.
Accuracy reports are not saved and should be rerun after further training.

Wide ranges now offers three hand-grouping choices:
- Compact: the earlier broad strength/draw groups, using less memory.
- Detailed (default): separates private hand classes, made hands, flush
  blockers and draw quality, straight outs, backdoor potential, and board
  texture while remembering the earlier street signals.
- Exact cards: no card grouping; distinguishes each private combination and
  complete board history. Deals and betting branches are still sampled.

Detailed treats suit names symmetrically; use Exact cards when asymmetric
suit weights make that approximation unsuitable. Finer groups need more
training and memory. They do not automatically produce a more accurate
strategy at the same iteration count. Compare seeds and tested responses.
Automatic traversal samples betting branches for Detailed and Exact cards
studies with future streets, avoiding the rapid memory growth of full
betting traversal. Compact mode keeps the earlier automatic threshold.

Set Strategy budget from 1 to 256 MiB (default 112). This is estimated
strategy storage, not total application memory. If training stops at the
budget, increase it under Save and continue training, then continue.
The file preserves any updates made before a memory stop. Continuing that
saved state matches continuing the same stopped in-memory study; it does
not undo the partly processed iteration. Checkpoint downloads are limited
to 512 MiB. Loading and saving temporarily require additional RAM.

Tournament ICM also has an optional hand-start stack field for the live
seats, used to rank simultaneous eliminations. Leave it blank to derive
stacks from chips behind, prior wagers and antes. Preflop always uses the
entered before-posting stacks.

Double-click Run self-tests.bat to check the Windows native CPU engine.
It starts a temporary local instance, checks the version and embedded app,
tests an independently known river equilibrium, rejects duplicate cards,
and writes Windows-self-test.json. GPU self-test.bat is still separate.
A clean Windows build/test workflow is included for developer use.

Validation: 70 engine regression tests pass, including exact checkpoint
continuation and malformed-file rejection. Bundled app/worker checks cover
save, load, resume, new grouping controls and the existing study modes.
Native CPU equilibrium and 990-runout checks passed on Linux. The Windows
scripts and workflow have not been executed on Windows in this release;
physical GPU operation and real browser rendering remain unverified here.
See VALIDATION-2.3.json for the recorded scope and results.

Six-player postflop and the 0.1 bb ante per dealt player remain supported.
There is no big-blind ante. This remains an approximate research/study
solver; no complete eight-handed tournament GTO solution is certified.

NEW IN 2.2
Tournament ICM now works in multiway postflop and the new preflop studies.
Choose Tournament ICM under Payoff, enter the remaining payouts largest
first, and include every other player still in the tournament under Other
remaining stacks. Include folded seats with their chips left after posting
and betting. Up to 16 remaining players are supported. Values are expected
remaining prizes in your payout units; stacks and bets stay in bb.

ICM is calculated separately for each completed showdown and side-pot
outcome, then averaged. Simultaneous busts are ranked by hand-start stack;
equal starting stacks split the affected prizes. The postflop setup derives
hand-start stacks from chips behind, earlier wagers and the 0.1 bb ante.
This release models regular payouts, without knockout bounties or future
blind increases.

Multiway > Preflop loads a linked preflop-through-river study for two to six
live players. It trains preflop decisions with the configured postflop
betting tree, including calls, overcalls, raises, folds and side pots.
Enter stacks BEFORE posting. List seats in preflop order, SB second last
and BB last. The solver posts the blinds and antes automatically. Both
blinds must be included; any other dealt seats are assumed already folded.
For eight dealt and six live players, all eight antes are in the pot.

Opening preflop sizes are raise-to amounts in bb. Reraises use multiples,
percentages of the pot, or a for all-in. The preflop raise cap is separate
from the caps on flop, turn and river. Use random for all 1,326 private
combinations, or enter weighted ranges. After following a preflop line,
enter three flop cards in the explorer to inspect its continuation.

Multiway > Shove / call supports two to eight players, unequal stacks,
overcalls and all-in isolation raises. Play continues through every eligible
seat after a caller enters. If several players retain chips when preflop
closes, this restricted mode checks down the rest of the hand. Use the
linked mode when those players must be able to bet postflop.

Preflop studies use sampled training. Their chip EV includes each active
player's blind and ante payments, measured before posting. ICM values are
absolute expected prizes. Accuracy reports and response checks use the
selected units; the ICM reporting threshold is 0.1% of the prize pool.

Validation: 54 regression tests passed, including independent ICM ranking,
complete three-player deviation checks, tied bust payouts, six-player
linked streets, eight-player overcalls, short blinds and side-pot refunds.
Packaged UI/worker checks cover the new controls and previous workflows.
Native heads-up checks ran on Linux. Direct Windows execution and physical
GPU testing remain unverified.

The legacy eight-handed preflop charts retain their earlier approximation
and three-player flop cap. The new linked study is separate, conditional on
the entered live seats and ranges. Its postflop hand groups and chosen bet
sizes remain abstractions. A completed iteration budget does not establish
GTO convergence. See ROADMAP.md for the remaining planned work.

NEW IN 2.1
Wide ranges now handles larger betting trees automatically. Small studies
keep the full betting traversal. Larger studies sample opponent actions,
explore the updating player's actions, and create betting states as needed.
Regrets and average strategies share pooled storage. The six-player example
now offers two bet sizes plus a 2.5x raise on every street.

After solving, open Accuracy and bet sizes and press Check accuracy and bet
sizes. The default check uses three training seeds, adds the sizes entered
for each remaining street, and trains a separate response for every seat.
The original solution stays in the Action explorer. Stop ends the checks
and returns the original solution with any completed comparisons.

The report includes original and expanded EVs, observed seed ranges, root
action frequencies, and tested response gains with approximate individual
95% intervals. It flags EV changes above 0.1 bb and frequency changes above
5 percentage points. Each recorded run shows its seed, training count,
traversal and stopping reason. Errors from expanded trees appear in the report.
The regular wide-range solve also compares its halfway and final root mix.

Added-size comparisons re-solve all players at the original completed
iteration budget. Seed variation includes training and evaluation noise.
A tested response is learned against the frozen original strategy, then
evaluated with separate deals. Its gain covers that tested policy within the
chosen bets and hand groups. These checks cannot certify full-game GTO.
Exact enumeration already reports complete unilateral gains within its
configured private-deal, betting and public-card tree.

Validation covered 41 regression tests, including an independent three-player
policy and response oracle, the analytic river bluff equilibrium, side pots,
ante accounting, memory stops, comparison failures and cancellation.
Packaged UI/worker checks exercised six-player flop-through-river play and
the complete accuracy-check controls. Native heads-up checks ran on Linux.
Direct Windows execution and physical GPU validation remain outstanding.

TOURNAMENT SETUP
Each player dealt a hand posts 0.1 bb, including the small blind, the big
blind, and anyone who folds preflop. With eight dealt, the pot before the
first action is 2.3 bb (0.8 in antes plus the 0.5 and 1 bb blinds).
The push/fold charts at all 23 depths and the deeper preflop charts at all
nine depths have been regenerated for this structure.

Multiway postflop supports two through six live seats on the flop, turn and
river. The Players dealt in field controls the ante total independently.
The six-way example assumes both blinds continued, all six put in 2 bb
preflop and started at 25 bb. With eight dealt, the flop pot is 12.8 bb and
each player has 22.9 bb behind. With six dealt, the same pot is 12.6 bb.
Enter other folded blinds or wagers separately when applicable. Enter chips
behind after the ante and previous betting. The ante is added automatically.

The six-way example starts in Wide ranges with small illustrative ranges.
Flop bets are 25/50% pot, turn bets 50/100%, and river bets 75/125%. Each
street permits a 2.5x raise, with a two-bet cap. Replace the board and ranges
to match your study. Wide mode samples fresh legal cards from the full deck.
Enumeration remains available for compact reference studies.

WIDE PRIVATE RANGES
Choose Multiway > 25 bb button vs blinds > Solve flop to study an
eight-handed chart opening to 2 bb, followed by calls from both blinds.
The preset brings all three weighted ranges into a three-way 6.8 bb pot. All three have 22.9 bb behind.
The half-pot opening bet is available on each street with a one-bet cap.

In Private ranges, Wide ranges draws fresh weighted hands and legal remaining
board cards for every training deal. Hands are drawn independently, and any
colliding tuple is discarded in full. Training uses sampled regret matching with full or sampled betting traversal. Strategies share information across hands with similar visible
made-hand strength and draws, remembering preceding street signals. A narrow
starting range (at most 12 combinations in a seat) uses exact starting hands.
Showdowns always use actual hands. Wide mode uses the full physical deck,
regardless of the public-card subset selected for enumeration.

Results use 4,096 separate evaluation deals. Standard errors describe noise
in estimating the displayed strategy's EV. They exclude uncertainty from
training, hand grouping and omitted bet sizes. Rerun with other seeds before
drawing conclusions about close actions. Hand rows display effective sample
counts. Wide mode accepts up to 100,000 training iterations. Detailed and Exact cards use sampled betting traversal when future streets
remain. Compact mode switches above 2,200 betting states. Strategy storage has an
estimated configurable budget per solve (default 112 MiB), separate from total process memory.
Reaching that budget returns the current strategy with a visible stopping
reason. Stop also returns the current average strategy. Enumeration remains available for small reference studies.

LINKED POSTFLOP STREETS
- Start a two- to six-player chip-EV study with three, four or five board
  cards. The same solve trains the starting street and all later streets.
  Each player sees their own cards and the public history. Folds, stacks,
  side-pot eligibility and blockers carry through the hand.
- Set opening bets, raises and a bet/raise cap separately for each street.
  Sizes are percentages of the current pot. For raises, 2.5x is a raise-to
  multiple. Enter a for all-in. A blank size list omits that action.
- All legal cards enumerates every possible next card for each compatible
  private deal. Seeded sample keeps a repeatable subset at each public
  board. Extra cards are included when necessary so every private deal has
  a legal continuation. Sampled results describe that selected card tree.
- The explorer shows next-card probabilities conditioned on the betting line,
  per-hand frequencies and action EV. Action EV starts at the current
  decision and assumes the displayed continuation strategy. The results
  table reports each seat's EV from the start and its best-response gain.
- Use Preflop > 15-100bb to follow a three-player line. Choose Set up a
  multiway flop to carry ranges, prior wagers, stacks and action order over.
  Enter the flop and check the proposed ranges and bet sizes before solving.

WHICH SETTING TO TRY
The three-player enumerated flop example starts with four sampled cards per
later street. Its turn example uses all legal rivers. The river example has
a fixed board. Change the seed to see how sensitive a sampled result is.
For an exact small flop, try short equal stacks, a single all-in opening
size on each street, no raises, and narrow ranges.

SCOPE AND LIMITS
- Enumerated mode includes the entered, compatible private deals, up to 4,096.
  Flop/turn trees allow up to 60,000 public states and 750,000 state-deal
  pairs, subject to memory checks. A fixed river allows 4,000 states and
  180,000 state-deal pairs. A larger request returns an error. Reduce the
  betting tree, use seeded public cards, or narrow the private ranges.
- Postflop uses the chosen ranges and legal actions in the specified tree.
  The iteration limit can be reached before the selected gain target.
  Multiplayer solves report gains for this profile. Sampled gains apply
  only to the selected runouts. No whole-tournament accuracy is certified.
- The eight-seat preflop charts still estimate the value of reaching a flop.
  The handoff opens a postflop study; it does not retrain those charts.
  Multiway postflop supports chip EV or regular-payout ICM for up to 16
  remaining players. Legacy push/fold charts still end at the first caller;
  use the separate Shove / call study for overcalls.
- Version 1.7 repaired betting rights, side pots, heads-up ICM ties, equal
  simultaneous bust payouts and heads-up position transfer. Its nine
  deeper preflop charts were trained again for the 2.0 tournament structure.

NEW IN 1.6
More bet sizes, the way they're used online
- Bet size presets (Postflop > Bet sizes):
    Quick:      Fast (one size per street), Standard (two sizes)
    Online MTT: Single-raised pot (c-bets 33/75/125%, turn 50/100%,
                river 33/75/150%, 3x check-raises), Single-raised pot +
                raises (adds 3x turn and 2.5x river raises), Single-raised
                pot + leads (the caller may lead and donk 33%), 3-bet pot
                (c-bets 25/50%, turn 50/100%, river 50/100%/all-in)
    Styles:     Small ball (25-66%), Polar and overbets (75-150% and jams),
                Geometric
    Big trees:  Detailed, Deep, Max
- "Raised preflop": a preset's c-bet sizes go to the player who raised
  preflop: IP, OOP, or nobody (a limped pot). The sample spots and
  "Solve a flop from here" set it for you.
- Size editor (Edit sizes): tap a box, then tap sizes to add or remove them:
  10% to 200% of the pot, Geo and All-in for bets; 2x, 2.5x, 3x, 3.5x, 4x,
  % of the pot and All-in for raises. You can still type sizes.
- New size types:
    3x     raise to 3 times the bet you face (2x is a min-raise)
    g      geometric: the same fraction of the pot on every street left gets
           the stacks in by the river
    Donk   OOP's lead on the turn or river right after calling a bet, set
           apart from OOP's other bets (empty = no donk bets)
- 3-bets and later: "Same sizes as raises" or "All-in only".
- Auto all-in: a bet that would leave less than 10/20/30/50% of the pot
  behind becomes a shove (or Off).
- Check tree size: shows the memory and decisions before you solve, and
  whether the river fits on your graphics card.
- Your sizes are remembered between sessions.

Faster
- Leaner presets: Fast and Standard now leave out turn and river donk bets
  and make 3-bets all-in, so their trees are about 20-30% smaller with the
  same main sizes (Standard at 100bb: 3.9 GB -> 2.9 GB).
- Fewer wasted iterations: accuracy checks cost about as much as an
  iteration, so EightMax now predicts when the target will be reached and
  checks then, instead of on a timer.
- Faster showdowns on the CPU engine.
- Measured on the BTN vs BB 25bb sample flop, to 0.5% of the pot, CPU only
  (a 2-core test machine, so your times will be shorter):
    Fast       1.5: 35 s   1.6: 24 s
    Standard   1.5: 151 s  1.6: 91 s
  The same tree on its own solves about 5-15% faster than in 1.5.
- Big trees on the GPU: trees stored in 16-bit used to fall back to the CPU.
  Now the GPU solves them too, and a tree that only fits your graphics card
  in 16-bit is stored that way automatically (half the memory).

Lighter on your PC
- While the GPU works, EightMax checks on it every millisecond instead of
  waiting inside the graphics driver, which can keep one CPU core at 100%
  (NVIDIA's OpenCL driver does this).
- Power (Postflop > Edit spot):
    Full speed  every CPU thread at normal priority
    Balanced    every thread, but other programs go first (the default): as
                fast on an idle PC, and the PC stays responsive
    Quiet       half the threads at the lowest priority, and the graphics card
                rests half the time: cooler and quieter, roughly half the speed

THE GPU ENGINE
- How it works: each iteration, the CPU walks the flop and turn, the GPU
  solves every river subgame at once, and the CPU finishes the iteration
  with the river results. Results match the CPU engine.
- Requirements: a graphics card with OpenCL, which the normal NVIDIA, AMD and
  Intel drivers include. An RTX 4060 Ti with an up-to-date NVIDIA driver is
  fine. Nothing else to install.
- GPU self-test: double-click "GPU self-test.bat". It checks the GPU results
  against the CPU engine on a turn spot, in full precision and in 16-bit,
  then times both on a flop spot and prints the speed-up. If it says FAIL,
  solve with "CPU only" and please send me the output.
- Speed depends on the tree: the GPU helps most on big flop trees with wide
  ranges. I couldn't measure it on your card, so the self-test is the place
  to see how much faster it is on your PC.
- Turning it off: in Postflop > Edit spot, choose "CPU only" under Graphics
  card, or start EightMax with the environment variable EIGHTMAX_GPU=off.
- When the CPU is used anyway (the result line says why): river-only spots,
  trees too big for the card even in 16-bit, and solves with locked river
  decisions. If the GPU reports an error during a solve, EightMax finishes
  the solve on the CPU.
- Saving, viewing nodes mid-solve, locks and reports all work the same; the
  results are copied back from the GPU when needed.

WHAT THE WINDOWS VERSION ADDS
- Native multi-core postflop engine: uses every CPU thread and up to about
  three-quarters of your RAM (around 12 GB on a 16 GB PC), plus the GPU.
- Bigger trees: the online presets, plus Deep (four bets per street) and Max
  for 60-100bb. Custom trees can use 2-5 bets per street.
- Suit isomorphism: turn and river cards that are mirror images of each other
  share one solve (two-tone flops about 1.5x faster, monotone about 3.5x).
- Saved solutions: after a solve, click "Save solution". Files go to
  Documents\EightMax\*.em8. Open them later from Postflop > Edit spot >
  Saved solutions. Saved solutions are view-only until you re-solve.
  Solutions saved with 1.5 still open.
- Faster flop reports (Reports tab) running on all cores, with CSV download.

FEATURES (also in the web version)
- Preflop push/fold Nash library for 8-max with a 0.1 bb ante per player
  (3-25bb), plus custom stacks, ICM payouts and bounties.
- Preflop ranges for 15-100bb (approximate), 8-max with a 0.1 bb ante per player. Click through
  the whole tree: opens, flats, big-blind overcalls, squeezes, 3-bets, 4-bets
  and 5-bet jams for every seat, plus small-blind limps with big blind checks
  and isolation raises, at 15, 20, 25, 30, 40, 50, 60, 80 and 100bb, plus
  custom solves (2-8 players, your own sizes, up to 150bb, chip EV or ICM).
- Postflop solver for any board, ranges and bet sizes, with strategy, EV and
  equity for every hand. Tap "+ Your hand" to follow your exact two cards.
- ICM postflop with optional PKO or knockout bounties.
- Turn and river reports, Hands view (made hands and draws), Practice mode,
  node locking, flop reports, push/fold trainer and ICM calculator.

TIPS FOR SPEED AND MEMORY
- Use Check tree size before a big solve. Each extra size on a street
  multiplies the tree; deeper stacks and wider ranges grow it too.
- The quickest wins: leave donk boxes empty, set 3-bets to all-in only, and
  keep turn and river raises to all-in unless you study them.
- If a tree is too big, EightMax tells you instead of running out of memory.
  Very large trees are stored in 16-bit form automatically (about half the
  memory).

REQUIREMENTS
Windows 10 or 11, 64-bit. Uses AVX2 automatically on CPUs that have it
(almost every CPU since 2013) and falls back to SSE on older ones. The GPU
engine needs an OpenCL graphics driver; without one, everything runs on the
CPU as before.

LIMITS
- Push/fold: all-ins are heads-up (players behind a caller fold). Multiway
  all-ins below about 6bb aren't modeled.
- Preflop 15-100bb model: at most three players see a flop (a cold-caller plus
  the big blind), and players who haven't entered fold to 3-bets. Pots that
  see a flop are valued with an equity-realization model, not a postflop
  solve; with ICM they count as a lottery on the pot. It 3-bets in position
  somewhat more and flats somewhat less than full solvers do.
- Bounties: your own bounty is valued at its amount times your share of the
  chips in play (your rough chance to win it back).
- Native postflop: heads-up pots, with the bet sizes you choose (a size you leave
  out isn't in the solution). ICM uses the Malmuth-Harville model with up to
  16 players.
- Sample postflop ranges are approximate starting points. Replace them with
  your own preflop charts for the spots you study.

The source code is in the "source" folder.
