EightMax 5.37 package T (m66-design section 8.1): threads, checkpoints, GPU checks, release preparation
=========================================================================================================

Build of package T: 7f6da16c6019e6a4 (previous builds: e8192df0b53af998 before T; 247e956fd84faaab, the first T build,
superseded after the review because a source comment claimed a Windows result that does not exist). The source
changes of T: source/native/mwcli.cpp, --capabilities "resultCompatibleWith" ["7f8469d8a33cab7f","2e68f567199245a4"]
(was ["2e68f567199245a4"]) and its comment (the evidence: suite 70/70 on Linux, mwcli.exe 70/70 under Wine,
functional only, Windows: CI); test change source/tests/v536.test.js (TEST-EXPECTATION-CHANGES-5.37.md section 9).
Program hashes: programs-sha256.txt. Build logs: build-linux.log, build-windows.log (6 and 4 warnings, as in S2/S3).
Every result file below was made again on 7f6da16c6019e6a4; the result hashes of threads-linux-local.json and the
compatibility suite are the same as on 247e956fd84faaab (the engine code is identical; only a comment differs).
Machine: Linux development machine, 4 logical processors, 15 GiB, shared with another agent's work at the same time.
Paths in these files: <em537> = the tree's parent, <scratch> = a scratch folder, <tmp>, <home>.

Tools (none is fingerprinted)
-----------------------------
lib-537.cjs           shared helpers: measure() (wall time; peak RSS: Linux getrusage of the child through a small
                      python3 -I wrapper; Windows PeakWorkingSet64 polled every 50 ms by PowerShell), hashes, path hiding
make-inputs-537.cjs   writes inputs/ (preflop8-shared.spec.json, hu-flop-f32.cfg.json, hu-m-a.cfg.json); --check
inputs/plan-537.json  workloads and scales (local, ci, pc): iterations, thread lists, repeats, memory
threads-537.cjs       node validation/5.37/T/threads-537.cjs --scale local|ci|pc [--threads 1,2] [--repeats N]
                      [--mwcli P] [--out F] [--work D]: per workload and thread count wall time, rate, peak RSS,
                      result hash; verdict per workload PASS only if every count completed with one hash (a different
                      hash = FAIL); speedupVs1 from the median wall time. Each run is labelled from the threads the
                      engine reports it ran (effectiveThreads = engine.threads): "oversubscribed" only if more engine
                      threads than logical processors (MCCFR training takes the count as given); heads-up DCFR
                      (threads=) and --ev ("threads") clamp to the logical processors, so a request above them is
                      "clamped to N" and cannot be oversubscribed; mccfr-shared runs one traversal thread, a
                      single-thread control (threadingTested false: it tests that the thread argument does not change
                      the result, no threading). Exit 0 PASS, 1 FAIL, 2 usage.
checkpoint-537.cjs    node validation/5.37/T/checkpoint-537.cjs --scale local|ci [--out F] [--work D]: MCCFR (EMMW4;
                      deal and shared streams) save at N/2 + resume vs uninterrupted, save/resume threads 1/1, 1/2,
                      2/1, 2/2; heads-up DCFR (EM8SOL4; flop-f32 and turn-16 trees, checkEvery, det=1) checkpoint=/resume=
                      at 1 and 2 threads; a heads-up solve SIGKILLed after its first checkpoint and resumed. JSON verdict;
                      exit 0 PASS, 1 FAIL.
gpu-537.cjs           node validation/5.37/T/gpu-537.cjs [--mwcli P] [--eightmax P] [--out F]: cuda-info, opencl-info,
                      CUDA equity against the CPU (5 cases, device both), OpenCL exact best response
                      (--selftest517 ... gpu), EightMax --gpu-test. PASS only where a GPU ran and agreed; BLOCKED where
                      none is usable; FAIL otherwise, also when the OpenCL device is usable but checks were skipped or
                      untested. --cuda-info and --opencl-info are device probes ("device present"), never checks.
                      Exit 0 PASS, 1 FAIL, 3 BLOCKED or NOT RUN.
summarize-537.cjs     node validation/5.37/T/summarize-537.cjs <files or folders> [--expect linux-threads,...] [--md F]
                      [--json F]: one table of threads, checkpoint, gpu, pc-script, compat (PASS only if
                      summary.allPass), ev-identity (status PASS) and hu-identity (summary.allIdentical) files; items
                      <os>-<kind>; an expected item without its file is NOT RUN. Exit 0 all PASS, 1 a FAIL, 3 else.
pc-537.ps1            the PC script (Windows PowerShell 5.1; started by "Run 5.37 thread and GPU checks on this PC.bat";
                      PC-TESTS-5.37.md). Thread workloads of plan-537.json scale pc and the GPU checks; one results
                      folder + zip. EV hash = SHA-256 of evBits|samples|status (narrower than threads-537.cjs). Labels
                      and GPU classes as threads-537.cjs and gpu-537.cjs; local paths in every file it writes are
                      replaced by <work>, <em537>, <tmp>, <home>. Not run after the review changes (no PowerShell on
                      this machine now): the CI step pc-script is its test.
rerun-evidence.sh     sh validation/5.37/T/rerun-evidence.sh WORK [compat|ev-identity|hu-identity|threads|checkpoint|gpu|all]
rusage-floor.py       python3 -I validation/5.37/T/rusage-floor.py build/linux/mwcli (the RSS floor below)
linux-tests/final.sh  self-tests and the touched test files (SRC=..., M535=an executable copy of the 5.35 Linux mwcli)
CI draft: ci-drafts/eightmax-537-T.yml (NOT RUN). Release: validation/5.37/release537.py, release-inputs-537.json,
beside-the-archive.txt.

Results on the development machine (build 7f6da16c6019e6a4)
-----------------------------------------------------------
compat-linux-T.json/.log      compatibility suite, 70 of 70 PASS (Linux)
compat-wine-T.json/.log       the same suite with build/windows/mwcli.exe under Wine: 70 of 70 PASS, 284 s
                              (functional evidence only, not a Windows result). Command: EM_WINE_HOME=<scratch>/whome
                              EM_WINEPREFIX=<scratch>/wine2 node source/tests/compat/run-compat.cjs build/windows/mwcli.exe
                              --wine --ranges --out ...
ev-identity-T.json/.log       --ev, 15 requests, against validation/5.36/linux-bin/mwcli (7f8469d8a33cab7f): PASS,
                              0 requests with differences (volatile fields excluded as listed in the file)
hu-identity-T.json/.log       heads-up, 40 cases (cores gen and avx2), 120 comparisons with the 5.36 release program:
                              all identical
threads-linux-local.json/.log scale local, threads 1 and 2, 1 repeat: verdict PASS for every workload
                                mccfr-deal auto   6.09 s -> 4.13 s, 11,325 -> 17,756 deals/s, speed-up 1.47, 201 MiB
                                mccfr-deal fixed  6.19 s -> 4.18 s, speed-up 1.48
                                mccfr-shared      4.64 s and 4.53 s (single-thread control: the engine ran 1 thread
                                                  at both; no threading tested)
                                hu-dcfr flop-f32  8.24 s -> 4.43 s, 8 -> 15 iterations/s, speed-up 1.86, 97 MiB
                                ev-sampled        7.14 s -> 3.83 s, 29,641 -> 59,375 samples/s, speed-up 1.87
                              (one run each on a shared machine: timings, not a benchmark)
threads-label-check-local.json/.log  a functional check of the thread labels, NOT a thread measurement: the tool run
                              under taskset -c 0,1 (2 CPUs; node sees 2 logical processors, the engine 4) at 1 and 6
                              threads for mccfr-deal, hu-dcfr and ev-sampled: MCCFR ran 6 engine threads
                              ("oversubscribed"); heads-up and EV ran 4 ("clamped to 4 by the engine (6 asked),
                              oversubscribed (4 engine threads on 2 logical processors)"); every workload one hash, PASS.
                              The CPU use stayed on 2 CPUs (the 2-thread rule of the machine).
checkpoint-linux-local.json/.log  PASS: MCCFR 8 of 8, heads-up 8 of 8, killed and resumed 1 of 1
gpu-linux-local.json/.log     BLOCKED 3 of 3 agreement checks (cuda-equity, opencl-brhu, gpu-test); device probes: no
                              usable CUDA device, no usable OpenCL GPU (no GPU here; nothing about a GPU was tested)
pc-scale-probe.txt            the largest pc-scale workload once: 960,000 deals, 50.9 s, 2,179.4 MiB, state 622 MB
ci-scale-probe.txt            the largest ci-scale workload once: 18.6 s, 908.9 MiB
rusage-floor.txt              Linux ru_maxrss includes the parent's RSS (below)
release-trial-537.txt         release537.py --draft trials (+ release-trial-537.identity.json, trial 3): over 100 MiB
                              with the 5.36 beside list (247e956fd84faaab); trial 3 on 7f6da16c6019e6a4 with
                              raw-merged.jsonl moved beside: 103,260,792 bytes; the beside rule's negative checks
linux-tests/                  --selftest47/48/49/57/571 all exit 0 (selftest/exits.txt; reports kept, work files
                              removed; paths hidden); regress-T-touched (v536, v537_ev) 16 of 16, regress-T-hu
                              (v537_hu, v536_hu) 14 of 14 (the "# tests" and "# pass" lines of the .tap files), node
                              --test --test-concurrency=2. (The first T report swapped these two counts; corrected.)
The FIRST version of pc-537.ps1 was run under PowerShell 7.4 on Linux at scale local on build 247e956fd84faaab (all
thread workloads PASS with the hashes of threads-537.cjs for MCCFR and heads-up; GPU 5 BLOCKED; exit 3), a functional
check whose results were not kept. The version after the review (labels from the engine threads, GPU probes, path
hiding) has NOT been run anywhere: PowerShell is not installed on this machine now; the CI step pc-script runs it.

Incidents and caveats
---------------------
* hu-identity: the first run was started by mistake concurrently with a second run in the same work folder; it showed
  3 differences (node and check64 outputs) caused by the two runs overwriting each other's files, and briefly 4 solver
  threads. It was discarded and re-run alone: 120 of 120 identical (hu-identity-T.json). The discarded run is not kept.
* Peak RSS on Linux: getrusage ru_maxrss of a child, and the engine's own processPeakRssMiB, include the RSS of the
  parent at the fork: rusage-floor.txt shows mwcli --build-id at 9.6, 109.3 and 309.7 MiB when started from a Python
  process of 8.6, 108.3 and 308.6 MiB. threads-537.cjs starts programs from a small Python wrapper, so a figure near
  its size would be a floor; every figure of threads-linux-local.json is far above it. This may matter for any Linux
  RSS band with small trees (S3: "small < 10 MiB" fails the 5 % target). Windows PeakWorkingSet64 has no such floor.
* Thread defaults are unchanged (5.36) and provisional until the PC results exist.
* The engine clamps --hu-solve threads= and --ev "threads" to the logical processors: on a 4-CPU CI runner the
  requested 8 is oversubscribed only for MCCFR training; for heads-up and EV it is a second 4-thread run, labelled
  "clamped to 4". mccfr-shared tests no threading (single-thread control).
* summarize-537.cjs was checked on a mock CI layout (copies of these files in <os>/<os>/ folders, one hu-identity copy
  edited to allIdentical false, the Windows parts missing): the edited file was a FAIL row, the 5 missing Windows items
  NOT RUN rows, exit 1. That mock is not kept.
* NOT RUN here: threads above 2 (except the label check above, pinned to 2 CPUs), Windows, any GPU, the CI draft,
  Windows PowerShell 5.1, the reviewed pc-537.ps1.
