# EightMax 5.35 validation on a Windows PC. Windows PowerShell 5.1 or PowerShell 7; nothing to install.
# Run from the release folder:  "Run 5.11 to 5.35 validation.bat"   (the self-tests, then every section: 20 to 175 minutes,
#   longer within a thread limit)
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File source\tools\validate_windows535.ps1 [-Focused])
#
# WHAT 5.35 ADDS TO THIS SCRIPT. Every section of validate_windows534.ps1 is kept; the sections "5.30" to "5.33" accept
# the round-2 library where they list the chart libraries. New in 5.35 (FINAL-REPORT-5.35.md):
#   * section "5.35":
#       library     source\web\lib_deeplib535.js (EM.DEEP_LIB535, model pf-5.31-fs-v1-r2, six-max 25 bb only, 8 pots, 7 of
#                   them with values from flop solves, round 2) is the one this release measured, not shown first as decided
#                   in validation\5.35\chart\decision.json;
#       chart       its chart is chart-R2.json of validation\5.35\chart (SHA-256 of the chart; of its state when present,
#                   which is delivered beside the archive; iterations, packed exploitability); the two solves of R2 were the same;
#       page        EightMax-Offline.html carries the round-1 and the round-2 library and the third chart choice; the
#                   browser check of the release (validation\5.35\ui535.json) passed;
#       unchanged   every other chart library (lib_deeplib531.js included), the chart-check kit of 5.34 and the round-2
#                   kit of 5.33 with their launchers keep their bytes;
#       launcher    "Run 5.11 to 5.35 validation.bat" runs the busy check of 5.34 before anything else;
#       files       the release folder carries plan-5.35.json, CONVERGENCE-5.35.md and WINDOWS-CI-5.34.md.
#
# STATUS OF THIS SCRIPT. Its sections up to "5.29" are validate_windows529.ps1, which passed on the user's PC for 5.29.
# The sections up to "5.34" are validate_windows534.ps1, which passed on the user's PC for 5.34 (558 checks, 0 failed).
# The section "5.35" has NOT been executed on a physical Windows PC. Whether it ran on a hosted Windows runner is
# recorded in WINDOWS-CI-5.35.md.
#
# Reports (in the release folder, or in -OutDir):
#   full run      Windows-validation-5.35.json          Windows-validation-5.35.txt
#   -Focused      Windows-focused-validation-5.35.json  Windows-focused-validation-5.35.txt
#
# WHAT 5.34 ADDED TO THIS SCRIPT. Every section of validate_windows533.ps1 is kept. New in 5.34 (FINAL-REPORT-5.34.md):
#   * section "5.34":
#       chart check the kit of the chart check (source\tools\kit534c) matches its manifest: 8 pots at the ranges of the
#                   round-1 chart (the 7 corrected pots, then UTG Raise 2, BB Call 1), refset-5.34-v1, flopset-5.32-v1;
#       flops       refset-5.34-v1 has 164 distinct flops, none of the 5.26 reference and none of flopset-5.32-v1;
#       lock        the chart check takes the lock of the long PC launchers: while that lock is held it refuses (exit 3);
#       busy check  tools\pcbusy534.ps1 finds a running chart check by its command line (a stand-in process) and refuses
#                   with exit 3; with none running it lets the caller go on;
#       unchanged   the round-2 kit of 5.33, its runner, lock and busy check, and the library of pf-5.31-fs-v1 keep
#                   their bytes;
#       files       the release folder carries plan-5.34.json, CONVERGENCE-5.34.md and WINDOWS-CI-5.33.md.
#
# WHAT 5.33 ADDED TO THIS SCRIPT. Every section of validate_windows532.ps1 is kept. New in 5.33 (FINAL-REPORT-5.33.md):
#   * section "5.33":
#       library     source\web\lib_deeplib531.js (EM.DEEP_LIB531, model pf-5.31-fs-v1, six-max 25 bb only, 8 pots with
#                   values from flop solves or the estimate, not shown first) is the one this release measured, and the
#                   page carries it; the libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes;
#       round 2     the round-2 kit (source\tools\kit533r) matches its manifest: 7 pots, flopset-5.32-v1;
#       lock        round 2 takes the lock of the two 5.32 PC launchers: while that lock is held it refuses (exit 3);
#       busy check  tools\pcbusy533.ps1 finds a running long PC launcher by its command line (a stand-in process) and
#                   refuses with exit 3; with none running it lets the caller go on;
#       unchanged   the Stage A and three-way test kits of 5.32, their runners and launchers keep their bytes;
#       files       the release folder carries plan-5.33.json, CONVERGENCE-5.33.md and WINDOWS-CI-5.32.md.
#   * three checks of the sections "5.30", "5.31" and "5.32" allow this one library (at its SHA-256) on the page.
#
# WHAT 5.32 ADDED TO THIS SCRIPT. Every section of validate_windows531.ps1 is kept. New in 5.32 (FINAL-REPORT-5.32.md):
#   * section "5.32":
#       flop set    source\tools\kit532\flopset.json is flopset-5.32-v1: two disjoint sets of 64 flop classes, the
#                   k-medoids run inside each texture by high-card group stratum, each stratum's weights adding up to
#                   its raw weight, the textures to 3,796, 1,144, 10,296 and 6,864 of the 22,100 raw flops, none of
#                   the 164 reference flops of 5.26; its SHA-256 is the one this release measured with;
#       PC kits     the Stage A kit (source\tools\kit532a) and the three-way test kit (source\tools\kit532t) match
#                   their manifests; Stage A runs on flopset-5.32-v1 (decision D532) at the 7 pots;
#       lock        the two PC launchers of 5.32 refuse to run at the same time (two PowerShell processes);
#       charts      no chart model or library comes from 5.32: the chart libraries keep their bytes;
#       unchanged   flopset-5.30-v1, flopset-5.31-v1, pf530.js, pf531.js and the 5.29 kit keep their bytes;
#       files       the release folder carries plan-5.32.json, CONVERGENCE-5.32.md and WINDOWS-CI-5.31.md.
#
# WHAT 5.31 ADDED TO THIS SCRIPT. Every section of validate_windows530.ps1 is kept. New in 5.31 (FINAL-REPORT-5.31.md):
#   * section "5.31":
#       flop set    source\tools\kit531\flopset.json is the stratified fixed flop set flopset-5.31-v1: two sets of 64
#                   flop classes, 11 paired, 3 monotone, 30 two-tone and 20 rainbow, each stratum's weights adding up
#                   to its raw weight (3,796, 1,144, 10,296 and 6,864 of the 22,100 raw flops), each flop's stratum
#                   that of its texture tags, the two sets disjoint and disjoint from the 164 reference flops of 5.26;
#                   its SHA-256 is the one this release measured with;
#       charts      no chart model, library or correction table comes from it: the chart libraries of 5.18, 5.19,
#                   5.20 and 5.28 keep their bytes and no chart comes from 5.31 (the library EM.DEEP_LIB531 is of 5.33: section 5.33);
#       unchanged   flopset-5.30-v1 (source\tools\kit530\flopset.json), source\tools\pf530.js and the 5.29 three-way
#                   kit keep their bytes;
#       files       the release folder carries plan-5.31.json, CONVERGENCE-5.31.md and WINDOWS-CI-5.30.md.
#
# WHAT 5.30 ADDED TO THIS SCRIPT. Every section of validate_windows529.ps1 is kept. New in 5.30 (FINAL-REPORT-5.30.md):
#   * section "5.30":
#       flop set    source\tools\kit530\flopset.json is the fixed weighted flop set flopset-5.30-v1 of item 10: two
#                   sets of 64 flop classes, each weight a whole number of raw flops, adding up to 22,100 a set, the
#                   two sets disjoint and disjoint from the 164 reference flops of 5.26; its SHA-256 is the one this
#                   release measured with;
#       charts      no chart model, library or correction table comes from the flop set: the chart libraries of 5.18,
#                   5.19, 5.20 and 5.28 keep their bytes and the page carries no library 5.30;
#       kit 5.29    the 5.29 three-way kit is shipped unchanged (its files keep their bytes);
#       files       the release folder carries plan-5.30.json, CONVERGENCE-5.30.md and WINDOWS-CI-5.29.md.
#
# (5.30: the hosted Windows run never started, WINDOWS-CI-5.30.md, and 5.30 has not been run on the user's PC.)
#
# WHAT 5.29 ADDED TO THIS SCRIPT. Every section of validate_windows528.ps1 is kept. New in 5.29 (FINAL-REPORT-5.29.md):
#   * section "5.29":
#       three       mwcli.exe trains validation\5.29\windows\three\spec.json (pot 1 of plan item 7, 'CO Raise 2, SB Call
#                   1.5, BB Call 1' of the six-max 25 bb chart, on the first flop of set F) and gives the per-hand values
#                   of the first seat to act (the measurement of the 5.29 kit, at a tiny budget); with the per-deal
#                   action streams of amendment 1 it trains the same state on 1 and on 2 threads;
#       page        the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (the 5.18 charts stay first);
#       charts      the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes;
#       kit         the PC kit of items 7 to 9 is complete (the 64 flops of the plan, the launcher) and pins Node.js by
#                   SHA-256;
#       files       the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md.
#
# (5.29 ran on a hosted Windows runner, WINDOWS-CI-5.29.md, and on the user's PC: 530 passed, 0 failed, 0 untested.)
#
# WHAT 5.28 ADDED TO THIS SCRIPT. Every section of validate_windows527.ps1 is kept. New in 5.28 (FINAL-REPORT-5.28.md):
#   * section "5.28":
#       rbes        mwcli.exe trains validation\5.28\windows\rf\rbes.json (the page's raked heads-up flop study, for which
#                   Automatic chooses rbes by trainer-rule-5.28-v1) and writes a cash state;
#       page        the page carries trainer-rule-5.28-v1, the chart model cash-5.28-pt-v1 and its library EM.DEEP_LIB528;
#       charts      the chart libraries of 5.18, 5.19 and 5.20 keep their bytes; lib_deeplib528.js has those of 5.28;
#       threads     the thread limit of the long launchers: threadlimit-lib.ps1 reads EIGHTMAX_THREADS (a number, all,
#                   a bad value refused) and a program started inside the limit inherits its processor affinity;
#                   threadlimit.ps1 prints the limit for the eqtime.exe launchers;
#       files       the release folder carries plan-5.28.json, CONVERGENCE-5.28.md and WINDOWS-CI-5.27.md.
#
# (5.28 ran on a hosted Windows runner, WINDOWS-CI-5.28.md, and on the user's PC: 525 passed, 0 failed, 0 untested.)
#
# WHAT 5.27 ADDED TO THIS SCRIPT. Every section of validate_windows526.ps1 is kept. New in 5.27 (FINAL-REPORT-5.27.md):
#   * section "5.27":
#       pot check   mwcli.exe refuses validation\5.27\windows\i16\old.json (a raked three-seat river study with unequal
#                   earlier contributions, written without potInputs) with the reason, writes no state, and trains
#                   new.json (the same study written by 5.27, with potInputs);
#       page        the page writes potInputs and carries the measurement model cash-5.27-sl-v1 (not used by any chart);
#       charts      the chart libraries of 5.18, 5.19 and 5.20 keep their bytes;
#       kit         the PC kit of items 12 and 14 ("Run 5.27 cash checks on this PC.bat", kit527) is complete and pins
#                   Node.js by its SHA-256; it is run by its own launcher, not by this script;
#       files       the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md.
#
# STATUS OF validate_windows527.ps1. Its sections up to "5.26" are validate_windows526.ps1. The section "5.27" ran on a hosted
# Windows runner only (WINDOWS-CI-5.27.md); it has NOT been executed on a physical Windows PC.
#
# Reports (in the release folder, or in -OutDir):
#   full run      Windows-validation-5.27.json          Windows-validation-5.27.txt
#   -Focused      Windows-focused-validation-5.27.json  Windows-focused-validation-5.27.txt
#
# WHAT 5.26 ADDED TO THIS SCRIPT. Every section of validate_windows525.ps1 is kept. New in 5.26 (FINAL-REPORT-5.26.md):
#   * section "5.26":
#       page        the page carries the read-only three-way estimate of the preflop charts (estShare3);
#       charts      the chart libraries of 5.18, 5.19 and 5.20 keep their bytes: the 5.18 charts stay first;
#       kit         the PC kit of items 9 and 10 ("Run 5.26 preflop fit on this PC.bat", kit526) is complete and pins
#                   Node.js by its SHA-256; it is run by its own launcher, not by this script;
#       files       the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md.
#
# STATUS OF validate_windows526.ps1. Its sections up to "5.25" are validate_windows525.ps1 (they passed on the user's PC for 5.25).
# The section "5.26" ran on a hosted Windows runner only (WINDOWS-CI-5.26.md); it has NOT been executed on a physical
# Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.26.json          Windows-validation-5.26.txt
#   -Focused      Windows-focused-validation-5.26.json  Windows-focused-validation-5.26.txt
#
# WHAT 5.25 ADDED TO THIS SCRIPT. Every section of validate_windows524.ps1 is kept. New in 5.25 (FINAL-REPORT-5.25.md):
#   * section "5.25":
#       first in    the page shows BB in the First in row of the preflop chart as a disabled seat with the note
#                   "BB wins if everyone folds";
#       files       the release folder carries WINDOWS-CI-5.24.md (the hosted Windows run of 5.24) and
#                   DEFENDER-REPORT-5.25.md (how to report the Defender false positive to Microsoft).
#       kits        the two measurement launchers of 5.25 and their scripts are present (kit525: the grouped rbes
#                   comparison of item 3 and the rbes uniform check of item 2); they are run by their own launchers.
#
# STATUS OF validate_windows525.ps1. Its sections up to "5.24" are validate_windows524.ps1 (its sections up to "5.23" passed on
# the user's PC for 5.23; 5.24 has not run there yet). The section "5.25" ran on a hosted Windows runner only
# (WINDOWS-CI-5.25.md); it has NOT been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.25.json          Windows-validation-5.25.txt
#   -Focused      Windows-focused-validation-5.25.json  Windows-focused-validation-5.25.txt
#
# WHAT 5.24 ADDED TO THIS SCRIPT. Every section of validate_windows523.ps1 is kept. New in 5.24 (FINAL-REPORT-5.24.md):
#   * section "5.24":
#       rule        the page holds the 5.24 trainer rule: Automatic may choose rbes up to 2,048 MiB (the 1,536 MiB cap
#                   was removed after the 5.23 memory measurement on the user's PC);
#       state       the Automatic study at 2,048 MiB (rbes; its spec is the 5.23 rbes spec) trains with mwcli.exe to the
#                   state recorded on Linux, with one thread and with every logical processor
#                   (validation\5.24\windows\data524.json);
#       defender    source\tools\allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt.
#
# STATUS OF validate_windows524.ps1. Its sections up to "5.23" are validate_windows523.ps1, which passed on the user's PC for 5.23
# (505 passed, 0 failed, the GPU sections included, after Defender exclusions for mwcli.exe and eqtime.exe). The
# section "5.24" ran with PowerShell 7.4 on Linux against the Linux programs and on a hosted Windows runner; it has NOT
# been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.24.json          Windows-validation-5.24.txt
#   -Focused      Windows-focused-validation-5.24.json  Windows-focused-validation-5.24.txt
#
# WHAT 5.23 ADDED TO THIS SCRIPT. Every section of validate_windows522.ps1 is kept. New in 5.23 (FINAL-REPORT-5.23.md):
#   * section "5.23":
#       memory      mwcli.exe --memory523 (the engine on the path of the desktop application: train, then export the
#                   state once) saves the states recorded on Linux for the four studies of measurement B (48 MiB, one
#                   thread: validation\5.23\windows\data523.json); G1 on this PC: with every logical processor its state
#                   equals the final checkpoint of mwcli.exe --monitor with the same budget, threads and segments;
#                   information: its peak on turn8-all at 224 MiB with both trainers;
#       check       the measurement check of source\tools\kit523 (both measurements of plan-5.23.json in their quick
#                   form, never a result) passes on this PC. The measurements themselves have their own launchers:
#                   "Run 5.23 rbes 1024 s comparison.bat" (about 4 hours) and "Run 5.23 memory measurement.bat".
#
# STATUS OF validate_windows523.ps1. Its sections up to "5.22" are validate_windows522.ps1, which passed on the user's PC for 5.22
# (502 passed, 0 failed, the GPU sections included). The section "5.23" ran with PowerShell 7.4 on Linux against the
# Linux programs and on a hosted Windows runner; it has NOT been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.23.json          Windows-validation-5.23.txt
#   -Focused      Windows-focused-validation-5.23.json  Windows-focused-validation-5.23.txt
#
# WHAT 5.22 ADDED TO THIS SCRIPT. Every section of validate_windows521.ps1 is kept. New in 5.22 (FINAL-REPORT-5.22.md):
#   * section "5.22":
#       names       item 3: the page holds the one table of position names (six seats read UTG, HJ, CO, BTN, SB, BB;
#                   eight seats unchanged); mwcli.exe names the six seats of a six-seat preflop study the same way in
#                   its exported report (--monitor, analytics.json);
#       trainer     item 1: the page holds the trainer rule (Automatic, Default trainer, rbes); the reference study of
#                   validation\5.22\windows (11 hands a seat, Exact cards, turn start, external sampling) trained by
#                   mwcli.exe writes the states recorded on Linux with rbes and with the default trainer, and a frozen
#                   rbes batch writes one state with one thread and with every logical processor; EightMax.exe derives
#                   the identifier of the rbes study that the page computes and keeps the default study's identifier;
#                   information: peak memory and the table limit of both trainers on a 224 MiB study, 20 s each,
#                   every logical processor;
#       long runs   item 2: eqtime.exe rbes-long --quick: the self-check L1 (after 20,000 deals of seed 5131 both
#                   trainers reproduce the 5.13 Linux values in the six WIDE games: 12 values). The long comparison
#                   itself (64 s and 256 s, about 3.6 hours) has its own launcher: "Run 5.22 rbes long comparison.bat".
#
# STATUS OF validate_windows522.ps1. Its sections up to "fixes 5.21" are validate_windows521.ps1, which passed on the user's PC for
# 5.21 (495 passed, 0 failed, the GPU sections included). The section "5.22" ran with PowerShell 7.4 on Linux against
# the Linux programs and under Wine; it has NOT been executed on a physical Windows PC.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.22.json          Windows-validation-5.22.txt
#   -Focused      Windows-focused-validation-5.22.json  Windows-focused-validation-5.22.txt
#
# WHAT 5.21 ADDED TO THIS SCRIPT. Every section of validate_windows520.ps1 is kept. 5.21 is four fixes and no new
# feature; without their options every program writes the bytes of 5.20. New in 5.21:
#   * section "fixes 5.21":
#       import      fix 1: EightMax.exe derives the study identifier of the shipped tour-5.15 and satellite studies
#                   (bounties, future hands, satellite field) as the Linux host does and names the payoff model; the
#                   page holds the 5.21 derivation that lets it import the host's state (EM.hostStudyId, exportForHost);
#       grouping    fix 3: the page holds the warning shown when Compact is chosen and the Fast preset with Detailed;
#       heads-up    fix 4: the four heads-up presets of validation\5.21\plan.json (no rake) solved by EightMax.exe on
#                   this PC with one thread and with every logical processor, to 1,000 iterations; at 1, 5, 10, 30,
#                   100, 300 and 1,000 iterations the new route /api/check64 scores the stored strategy in double:
#                   rule A2: the solver's own float32 figure within 1e-3 points of the pot of the double one; rule A1:
#                   the interval [-BR1, BR0] of this PC meets the interval of the JavaScript core recorded on Linux
#                   (both contain the value of the game); rule A3: below 0.5 points at 1,000 iterations.
#
# STATUS OF validate_windows521.ps1. Its sections up to "cash 5.20" are validate_windows520.ps1, which ran to its end on a
# GitHub-hosted Windows runner for 5.20 (WINDOWS-CI-5.20.md). The section "fixes 5.21" ran with PowerShell 7.4 on
# Linux against the Linux programs and, before delivery, on a GitHub-hosted Windows runner (WINDOWS-CI-5.21.md). It
# has NOT been executed on a physical PC with an NVIDIA GPU.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.21.json          Windows-validation-5.21.txt
#   -Focused      Windows-focused-validation-5.21.json  Windows-focused-validation-5.21.txt
#
# WHAT 5.20 ADDED TO THIS SCRIPT. Every section of validate_windows519.ps1 is kept. 5.20 adds cash games under one
# identifier, cash-5.20-v1: a rake (a rate, an optional cap; no flop, no drop) in the multiway trainer, its exact
# evaluators and the heads-up postflop solver; a 2 bb straddle by the first seat to act; protocol-5 specs with their
# own state magics (EMMC4, EMMC1, EMMC3, EMMCG); the heads-up solution file EM8SOL3; and a cash chart library,
# source\web\lib_deeplib520.js (EM.DEEP_LIB520). Without these options every program writes the bytes of 5.19.
# New in 5.20:
#   * section "cash 5.20":
#       self-test   the checks of "mwcli.exe --selftest520" on validation\5.20\windows\cash, imported one by one:
#                   the hand-written rule tables (rake and straddle), the rake invariant at every terminal of the
#                   cases, the states and the exact / exact-hu bits recorded on Linux, refusals, states across cash
#                   rules, translation; every check the shipped cases define must be in the report;
#       interface   text checks: EightMax-Offline.html holds EM.DEEP_LIB520 and cash-5.20-v1, the shipped
#                   lib_deeplib520.js is the file of the manifest, the page EightMax.exe serves holds the library;
#       heads-up    a raked river spot solved through EightMax.exe (pot 10, stack 10, one pot-sized bet, QQ against
#                   AA and KT, rake 25% without a cap): the call and bluff frequencies of the closed form within
#                   0.015; the solution saved as EM8SOL3 and loaded again with its rake and its strategy;
#       training    two raked multiway studies of the cases (six seats on the flop; four seats preflop with a
#                   straddle and a capped rake) trained with 1, 2, 4 and all logical processors: the states recorded
#                   on Linux; the same studies in frozen batches (where the threads share the work): one state for
#                   every thread count and every processing mode, the state of the Linux build.
#     The cash chart model itself runs in the browser: this script does not run it.
#
# WHAT 5.19 ADDED TO THIS SCRIPT. Every section of validate_windows518.ps1 is kept. 5.19 changes the preflop chart
# model (pf-5.19-v1) and adds its library, source\web\lib_deeplib519.js (EM.DEEP_LIB519). Both are JavaScript: they
# are in EightMax-Offline.html and in the interface that EightMax.exe serves. No native program changed in what it
# computes, so there is no "mwcli --selftest519". New in 5.19:
#   * section "preflop 5.19": three text checks of the shipped files: the interface file holds the 5.19 library and
#     the model identifier, the library file is the one of the manifest, and the shipped source of the chart model
#     is the 5.19 one. The model itself runs in the browser: this script does not run it (see WINDOWS-TESTS-5.19.md
#     for the check in the program).
#
# WHAT 5.18 ADDED TO THIS SCRIPT. Every section of validate_windows517.ps1 is kept. 5.18 adds bet sizes outside the
# tree (map-5.18-v1): a rule that maps a size the tree does not have onto the sizes it has, "mwcli --translate"
# (a trained strategy written as a state of the same game with other bet sizes, so that the exact evaluators can
# score it there) and "mwcli --offtree" (a line of real actions mapped onto a tree). No trainer, grouping or
# evaluator changed. New in 5.18:
#   * section "self-test 5.18": the checks of "mwcli.exe --selftest518", imported one by one: the rule against its
#     recorded table, the translated states and their exact results against the files and bits recorded on Linux,
#     what must hold for every translated strategy, refusals, recorded lines of real actions.
#
# WHAT 5.17 ADDED TO THIS SCRIPT. Every section of validate_windows516.ps1 is kept. 5.17 adds a way to compute the
# exact best response of a heads-up postflop study over whole ranges (request method "exact-hu", brhu-5.17-v1), on
# the CPU and on an OpenCL GPU, with results compared bit for bit. No trainer, grouping or state changed. New in 5.17:
#   * section "self-test 5.17": the CPU checks of "mwcli.exe --selftest517", imported one by one: the states and the
#     bits recorded on Linux, thread counts, agreement with method exact, fallbacks, policy current, refusals.
#   * section "exact best response 5.17": on the GPU of THIS PC (through its OpenCL driver): the arithmetic probe,
#     the bits of the CPU for every case, every item repeated on the CPU, batch sizes, an altered result is found;
#     then the seconds of the CPU and of the GPU on three whole-range studies. Skipped, and reported as skipped,
#     when no OpenCL GPU with double precision answers.
#
# WHAT 5.16 ADDED TO THIS SCRIPT. Every section of validate_windows515.ps1 is kept. 5.16 measured the error of the
# hand groupings (validation\5.16) and adds one grouping to choose, Ranked (ranked-5.16-v1). It is off unless a study
# asks for it; the trainers and the groupings Compact, Detailed and Exact cards are those of 5.15. New in 5.16:
#   * section "self-test 5.16": the checks of "mwcli.exe --selftest516", imported one by one:
#       training    recorded states, thread counts, stop and continue, what the trainer reports;
#       checkpoint  a state continues only under the grouping it was trained with; refused specs.
#   * section "grouping 5.16": on THIS PC, a three-seat and a six-seat flop study with the Ranked grouping train with
#     1, 2, 4, 8 and all logical processors and with every processing mode to one state each, the state of the Linux
#     build; the interface file offers the grouping.
#
# WHAT 5.15 ADDED TO THIS SCRIPT. Every section of validate_windows514.ps1 is kept. 5.15 adds a tournament payoff
# model, tour-5.15-v1: knockout and progressive-knockout bounties and the simulation of future hands. It is off unless
# a study asks for it; the trainers are those of 5.14. New in 5.15:
#   * section "self-test 5.15": the checks of "mwcli.exe --selftest515", imported one by one:
#       model       recorded bits of the model's values, its sum rule, closed forms of the bounty rules, the plain
#                   ICM where no future hand can be played, what is refused;
#       training    recorded states, thread counts, stop and continue, exact NashConv as recorded, what the trainer
#                   reports;
#       checkpoint  a state continues only under the model and the parameters it was trained for; refused specs.
#   * section "tournament 5.15": on THIS PC, mwcli --tour515 prints the bits of the Linux build for four requests; a
#     progressive-knockout study and a study with two future hands train with 1, 2, 4, 8 and all logical processors
#     and with every processing mode to one state each, the state of the Linux build; the interface file carries the
#     model and the four new fixtures.
#
# WHAT 5.14 ADDED TO THIS SCRIPT. Every section of validate_windows513.ps1 is kept. 5.14 adds two experimental
# pruning algorithms (off unless a spec asks for one), a faster merge of frozen batches on several threads (the
# states are the states of 5.13) and a fourth program, eqtime.exe, for equal-training-time experiments. New in 5.14:
#   * section "self-test 5.14": the checks of "mwcli.exe --selftest514", imported one by one:
#       pruning     recorded states of both algorithms, the pruning counters, thread counts, stop and continue,
#                   the checkpoint rules, what is refused, exact NashConv as recorded;
#       merge       frozen batches spread over 1, 2, 3 and 4 threads: the state recorded from the Linux build.
#   * section "equal time 5.14": eqtime.exe names this build; its two quick trials (pruning, threads) run to the end
#     and their equal-deals checks reproduce the Linux values bit for bit; a short thread-scaling table of this PC.
#     The quick trials are trials of the tool, never results. The experiments themselves are started with
#     "Run 5.14 equal-time comparison.bat" and are not part of this validation.
#
# WHAT 5.13 ADDED TO THIS SCRIPT. Every section of validate_windows512.ps1 is kept. 5.13 adds satellites: the ordinary
# ICM with equal prizes needs no new code; large fields use a new payoff model, satfield-5.13-v1, which is off unless
# a study asks for it. New in 5.13:
#   * section "self-test 5.13": the checks of "mwcli.exe --selftest513", imported one by one:
#       model       the payoff model against the exact recursion, its sum rule, the bits recorded from the Linux build;
#       fixtures    the six satellite fixtures: accepted by the engine, every advertised decision reached;
#       training    recorded states, thread counts, stop and continue, exact NashConv as recorded;
#       closed      two games with closed-form answers (a mixed river spot; folding aces on the bubble) and one spot
#                   specified under both payoff models;
#       checkpoint  a state continues only under the payoff model, seats and field it was trained for.
#   * section "satellite 5.13": on THIS PC, mwcli --satfield prints the bits of the Linux build for three fields; a
#     large-field satellite study and a five-handed one train with 1, 2, 4, 8 and all logical processors and with
#     every processing mode to one state each, the state of the Linux build; the interface file carries the
#     satellite card.
#
# WHAT 5.12 ADDED TO THIS SCRIPT. Every section of validate_windows511.ps1 is kept. 5.12 changes no training code:
# the sections that compare the trainers with recorded states are the evidence for that on this PC. New in 5.12:
#   * section "self-test 5.12": the checks of "mwcli.exe --selftest512", imported one by one:
#       fixtures    the six 6-max study fixtures describe a six-handed table, the engine accepts every variant and
#                   reaches the advertised decision; the ten fixtures of 5.11 are still there;
#       training    6-max fixtures train to the states of the Linux build (5.10 streams and philox64), the same on
#                   1 and 3 threads, resumable byte for byte; exact NashConv of two companions as recorded;
#       study       a decision study of each small 6-max companion completes, twice to the same measurements.
#   * section "table 5.12": on THIS PC, the delivered EightMax-Offline.html carries the 6-max library and the
#     table-size switch; the four library lines (8-max and 6-max, push/fold and 15-100 BB) are the lines of the Linux
#     build, in the file and in the page EightMax.exe serves; two six-handed studies (a three-way flop, a final table
#     with ICM) train with 1, 2, 4, 8 and all logical processors and with every processing mode (CPU Only,
#     Automatic, Hybrid, GPU-Preferred) to one state, the state of the Linux build; deals per second (information).
# What this script CANNOT check: what the interface draws. The switch itself was tested in a browser before release
# (VALIDATION-5.12.md); WINDOWS-TESTS-5.12.md lists five things to look at by hand.
#
# WHAT 5.11 ADDED TO THIS SCRIPT. Every section of validate_windows510.ps1 is kept (that script passed 220 of 220
# checks on physical Windows 11 with an RTX 4060 Ti, for the 5.10 release). New in 5.11:
#   * section "self-test 5.11": the checks of "mwcli.exe --selftest511", imported one by one:
#       streams     the counter-based 64-bit training generator against its reference vectors and its inverse, the
#                   address rule, and a COUNTER AUDIT of real trainings: no counter is handed to the generator twice;
#       training    "trainingStreams":"5.10" writes the states of 5.10; philox64 is reproducible, independent of the
#                   thread count, resumable byte for byte, and writes the states of the Linux build;
#       checkpoint  a state continues only under the streams and the seed that trained it;
#       limits      a 5.10 state keeps the 10,000,000-update limit; a philox64 state is trained past it and past
#                   update index 2^32, to the states of the Linux build.
#   * section "streams 5.11": on THIS PC, a frozen-batch philox64 training with 1, 2, 4, 8 and all logical processors
#     and with every processing mode (CPU Only, Automatic, Hybrid, GPU-Preferred): one state, the state of the Linux
#     build; deals per second with the 5.10 streams and with philox64 (information).
#   * section "refused study": the over-limit study asks for the 5.10 streams by name (a study that does not choose
#     trains with philox64, which has no such limit).
# These two sections were executed before release with PowerShell 7 on Linux against the Linux programs and on a
# hosted Windows runner (see VALIDATION-5.11.md); their first run on a physical Windows PC is the user's.
#
# WHAT 5.10 ADDED TO THIS SCRIPT. Sections 1 to 12 and 15 to 19 are the 5.9 script (validate_windows59.ps1, which
# passed 192 of 192 checks on physical Windows 11 with an RTX 4060 Ti). New in 5.10:
#   * section 13, "self-test 5.10": the checks of "mwcli.exe --selftest510", imported one by one:
#       estimator   the experimental training estimator "rbes" against the quantity it must estimate, EXACTLY: the
#                   expectation of its increments over every outcome of its sampling equals a brute-force walk of the
#                   whole betting tree (eight fixture and variant combinations; chip EV, ICM, two to six players);
#       training    the DEFAULT trainer writes the states of 5.9 (14 states, SHA-256); the Detailed key cache changes
#                   nothing; rbes is deterministic, independent of threads, of its key cache and of the batch update,
#                   continues byte for byte, writes the states of the Linux build, reproduces the recorded exact
#                   NashConv of four reference fixtures; the trained response of an rbes state; a study with rbes;
#       checkpoint  a state continues only under the algorithm that trained it; headers; compressed states;
#       limits      unsupported configurations refused; the table limit stops cleanly and is resumable.
#   * section 14, "estimator 5.10": on THIS PC, a frozen-batch rbes training with 1, 2, 4, 8 and all logical
#     processors gives one state, the state the Linux build wrote; the exact check of the estimator on a table trained
#     here (mwcli --estimator-check); sampled deals per second of the default trainer and of rbes on two fixtures
#     (this PC's numbers; information).
#
# STATUS OF validate_windows520.ps1 (corrected in 5.21: through 5.20 this paragraph and the report names below were those of
# the 5.10 script; the code below was not changed). This script was executed to its end on a GitHub-hosted Windows
# Server 2025 runner (4 logical processors, no NVIDIA device, no OpenCL platform) for the delivered 5.20 archive:
# the focused run with 280 checks passed, 0 failed, 1 skipped; the full run with 473 passed, 0 failed, 2 skipped
# (WINDOWS-CI-5.20.md). It has NOT been executed on a physical PC with an NVIDIA GPU: the GPU sections run there for
# the first time. The self-tests need no PowerShell: they also ran on Linux and, as the Windows programs, under Wine;
# the launchers run "mwcli.exe --selftest520" first and keep its report (Windows-selftest520-5.20.json) whatever
# happens to this script.
#
# Reports (next to the executables, or in -OutDir):
#   full run      Windows-validation-5.20.json          Windows-validation-5.20.txt
#   -Focused      Windows-focused-validation-5.20.json  Windows-focused-validation-5.20.txt
# Nothing is installed; nothing is written outside the release folder (the reports) and one temporary folder,
# which is removed at the end. Saved studies are never touched: every corruption check works on copies inside that
# temporary folder. No check cuts the power or kills anything but the processes this script started.
#
#   1  environment      Windows version, CPU, RAM, GPU, virtual-machine and Wine indicators
#   2  integrity        the three programs start and report this build; every file against SHA256SUMS.txt
#   3  self-test 5.7    mwcli --selftest57: worker pool, deal queue, card code, thread choice; frozen-batch states of
#                       the 5.6 binary for 1 to 8 threads; evaluation with and without the path tree
#   4  golden states    11 training runs must reproduce, byte for byte, the states the 5.5 Linux binary wrote
#   5  threads          frozen-batch training with 1, 2, 4, 8 and all logical processors, every update on all of them:
#                       identical state; the times and the measured thread choice are reported
#   6  evaluator        exact best response with a 32 MiB and a 1,024 MiB cache: identical values
#   7  study            a complete study of the known game: version, statistics fields, closed form
#   8  recovery         time-limit interruption and resume, a killed process and resume, a second process refused
#   9  self-test 5.7.1  mwcli --selftest571 (checkpoint integrity, memory budget, verdict controls): 24 checks
#  10  self-test 5.8    mwcli --selftest58: engine 5.8, trained response (self-test), large-study limit: 33 checks
#  11  self-test 5.9    mwcli --selftest59: engine 5.9, statistics 5.9, response 5.9: 32 checks
#  12  trained response mwcli --response on reference games: the Linux build's bits for 5.9 and, with the 5.8
#                       streams, for 5.8; parallel seats give the same bits
#  13  self-test 5.10   mwcli --selftest510, recorded under four section names: estimator 5.10 (self-test),
#                       training 5.10 (self-test), checkpoint 5.10 (self-test), limits 5.10 (self-test): 21 checks
#  14  estimator 5.10   rbes on this PC: one state for every thread count and every processing mode (CPU Only,
#                       Automatic, Hybrid, GPU-Preferred), the state of the Linux build; the exact
#                       check on a table trained here; deals per second of both trainers
#  15  configuration    CPU-only mode, GPU-Preferred falling back to the CPU, invalid specs and options refused
#  16  throughput       sampled deals per second on the study fixtures, one thread and all threads (this PC's numbers)
#  17  desktop host     EightMax.exe starts without a browser, reports version and build, serves the Study tab
#  18  GPU              validate_hardware.ps1 and the processing modes (skipped with the reason when no NVIDIA GPU answers)
#  19  refused study    the desktop host refuses an over-limit study and leaves no folder; existing folders are kept
#  20  self-test 5.11   mwcli --selftest511, recorded under four section names: streams 5.11 (self-test),
#                       training 5.11 (self-test), checkpoint 5.11 (self-test), limits 5.11 (self-test): 26 checks
#  21  streams 5.11     philox64 on this PC: one state for every thread count and every processing mode, the state
#                       of the Linux build; deals per second with both kinds of streams
#  22  self-test 5.12   mwcli --selftest512, recorded under three section names: fixtures 5.12 (self-test),
#                       training 5.12 (self-test), study 5.12 (self-test): 8 checks
#  23  table 5.12       6-max on this PC: the library and the switch in the delivered interface and in the page
#                       EightMax.exe serves; two six-handed studies with every thread count and processing mode,
#                       the state of the Linux build; deals per second
#  24  self-test 5.13   mwcli --selftest513, recorded under five section names: model 5.13 (self-test),
#                       fixtures 5.13 (self-test), training 5.13 (self-test), closed 5.13 (self-test),
#                       checkpoint 5.13 (self-test): 14 checks
#  25  satellite 5.13   the satellite-field model on this PC: the bits of the Linux build; two satellite studies
#                       with every thread count and processing mode, the state of the Linux build
#  26  self-test 5.14   mwcli --selftest514, recorded under two section names: pruning 5.14 (self-test),
#                       merge 5.14 (self-test): 7 checks
#  27  equal time 5.14  eqtime.exe on this PC: the build it names, two quick trials with their equal-deals checks,
#                       a short thread-scaling table
#  28  self-test 5.15   mwcli --selftest515, recorded under three section names: model 5.15 (self-test),
#                       training 5.15 (self-test), checkpoint 5.15 (self-test): 12 checks
#  29  tournament 5.15  the payoff model tour-5.15-v1 on this PC: the bits of the Linux build; a bounty study and a
#                       future-hands study with every thread count and processing mode, the state of the Linux build
#  30  self-test 5.16   mwcli --selftest516, recorded under two section names: training 5.16 (self-test),
#                       checkpoint 5.16 (self-test): 6 checks
#  31  grouping 5.16    the Ranked grouping ranked-5.16-v1 on this PC: two studies with every thread count and
#                       processing mode, the state of the Linux build; the interface file offers the grouping
#  32  self-test 5.17   mwcli --selftest517 cpu, recorded as: exact best response 5.17 (self-test): 7 checks
#  33  exact best response 5.17   method exact-hu on the OpenCL GPU of this PC: 8 device checks, then seconds of
#                       the CPU and of the GPU on three whole-range studies
#  34  self-test 5.18   mwcli --selftest518, recorded as: off-tree 5.18 (self-test): 8 checks
#  35  preflop 5.19     the chart model pf-5.19-v1 and its library in the shipped files: 3 text checks
#  36  cash 5.20        cash-5.20-v1 (rake, straddle): mwcli --selftest520, recorded as: cash 5.20 (self-test), every
#                       check the shipped cases define; the cash chart library in the shipped files and in the
#                       page EightMax.exe serves; a raked heads-up solve through EightMax.exe and its EM8SOL3 save;
#                       raked multiway training with every thread count and processing mode: the Linux states
#  37  fixes 5.21       fix 1 (the host's study identifiers of tour-5.15 and satellite studies), fix 3 (the Compact
#                       warning and the Fast preset in the page), fix 4 (/api/check64 and rules A1 to A3 on the four
#                       heads-up presets, one thread and every logical processor)
#  38  5.22             item 3 (position names in the page and in mwcli's exported report), item 1 (the trainer rule;
#                       rbes and default states of the reference study; the host's rbes identifier; memory),
#                       item 2 (the self-check L1 of the long comparison)
#  39  5.23             --memory523: the Linux states of measurement B, G1 against --monitor, the measurement check;
#                       information: peak memory on this PC
#  40  5.24             the 5.24 trainer rule in the page; the Automatic study at 2,048 MiB (rbes) against the Linux
#                       state; the four programs against SHA256SUMS.txt (allow_defender524.ps1 -CheckOnly)
#  41  5.25             the First in row shows BB disabled with its note; WINDOWS-CI-5.24.md and the Defender reporting
#                       steps are in the release folder
#  42  5.26             estShare3 in the page; the chart libraries unchanged; the PC kit of items 9 and 10; the 5.26
#                       plan and reports in the release folder
#  43  5.27             the pot check of item 16 with mwcli.exe; potInputs and cash-5.27-sl-v1 in the page; the chart
#                       libraries unchanged; the PC kit of items 12 and 14; the 5.27 plan and reports
#  44  5.28             rbes trains the page's raked heads-up flop study; the trainer rule and cash-5.28-pt-v1 in the
#                       page; the chart libraries; the thread limit; the 5.28 plan and reports
#  45  5.29             one three-way flop of the 5.29 kit trained by mwcli.exe with per-hand values; pf-5.29-3w-v1 in
#                       the page; the chart libraries; the PC kit of items 7 to 9; the 5.29 plan and reports
#  46  5.30             the fixed flop set of item 10; the chart libraries; the 5.29 kit unchanged; the 5.30 plan and
#                       reports
#  47  5.31             the stratified flop set; the chart libraries; flopset-5.30-v1, pf530.js and the 5.29 kit
#                       unchanged; the 5.31 plan and reports
#  48  5.32             the flop set by texture and high card; the two PC kits; the lock between the two PC launchers;
#                       the chart libraries; the sets and kits of 5.29 to 5.31 unchanged; the 5.32 plan and reports
#  49  5.33             the chart library of pf-5.31-fs-v1; the other libraries unchanged; the round-2 kit, its lock and
#                       the busy check; the 5.32 kits unchanged; the 5.33 plan and reports
#  50  5.34             the chart-check kit and refset-5.34-v1; its lock and the busy check of 5.34; the round-2 kit and
#                       the library of 5.33 unchanged; the 5.34 plan and reports
#  51  5.35             the library of pf-5.31-fs-v1-r2 (round 2) and its chart; the page's three charts; the other
#                       libraries and the kits of 5.33 and 5.34 unchanged; the launcher's busy check; the 5.35 plan and reports
# -Focused runs sections 1, 2, 4, 5 and 20 to 51 only: the 5.10-stream trainer against the recorded states with
# every thread count, and everything 5.11 to 5.35 added.
#
# Every check has a status and a class.
#   status  passed | failed | skipped (not run on purpose: an option, or hardware that is not there; the reason is
#           given) | untested (planned, but not reached or not possible: a step it depends on failed, or the
#           condition it needs could not be produced; the reason is given) | info (a measurement)
#   class   gate (deterministic: must pass on every Windows PC) | environment (depends on this PC's configuration) |
#           hardware (needs an NVIDIA GPU) | information
# A failed or untested check carries "evidence": the exit status, standard output and standard error of the
# processes it ran.
# Exit status: 0 when no gate check failed and none is untested; 1 otherwise; 2 when the script itself failed.
# -Quick skips 16 and shortens 8; -SkipGpu skips 18; -SkipIntegrity skips the checksum pass over every file.
param([switch]$Quick, [switch]$SkipGpu, [switch]$SkipIntegrity, [switch]$Focused, [string]$Root = '', [string]$OutDir = '')
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1: extended type data on System.Array (added by some modules) makes ConvertTo-Json write
# arrays as objects with "value" and "Count"; removing it restores plain JSON arrays.
Remove-TypeData System.Array -ErrorAction SilentlyContinue
$Release = '5.35'
if (-not $Root) { $Root = Join-Path $PSScriptRoot '..\..' }
$Root = (Resolve-Path -LiteralPath $Root).Path
if (-not $OutDir) { $OutDir = $Root }
$mwcli = Join-Path $Root 'mwcli.exe'; $hostExe = Join-Path $Root 'EightMax.exe'; $stress = Join-Path $Root 'gpustress.exe'
$work = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-' + $Release + '-validation-' + [guid]::NewGuid().ToString('N'))
$records = New-Object System.Collections.Generic.List[object]
$sections = New-Object System.Collections.Generic.List[object]
$children = New-Object System.Collections.Generic.List[object]
$started = Get-Date
$logical = [Environment]::ProcessorCount
$mode = 'full'; if ($Focused) { $mode = 'focused' }
$report = [ordered]@{ tool = 'validate_windows535.ps1'; release = $Release; mode = $mode; started = $started.ToString('o'); root = $Root; quick = [bool]$Quick; scriptCompleted = $false }
$reportName = 'Windows-validation-'; if ($Focused) { $reportName = 'Windows-focused-validation-' }
$jsonPath = Join-Path $OutDir ($reportName + $Release + '.json'); $txtPath = Join-Path $OutDir ($reportName + $Release + '.txt')
# A report of an earlier run must not be mistaken for this run's: both files are removed before anything is checked.
foreach ($old in @($jsonPath, $txtPath)) { if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue } }
# -Focused: only these sections are planned and run.
$focusSections = @('environment', 'integrity', 'golden states', 'threads', 'self-test 5.11', 'streams 5.11', 'self-test 5.12', 'table 5.12', 'self-test 5.13', 'satellite 5.13', 'self-test 5.14', 'equal time 5.14', 'self-test 5.15', 'tournament 5.15', 'self-test 5.16', 'grouping 5.16', 'self-test 5.17', 'exact best response 5.17', 'self-test 5.18', 'preflop 5.19', 'cash 5.20', 'fixes 5.21', '5.22', '5.23', '5.24', '5.25', '5.26', '5.27', '5.28', '5.29', '5.30', '5.31', '5.32', '5.33', '5.34', '5.35')

# ---- the plan: every check this script intends to make. A planned check that is never recorded is reported as
# ---- 'untested' at the end, so a section that stops early cannot make the report look complete.
$plan = New-Object System.Collections.Generic.List[object]
# $group is the section of Run-Section a check belongs to when its own section label differs (the self-tests).
function Plan([string]$section, [string]$name, [string]$class, [string]$group = '') {
  if (-not $group) { $group = $section }
  if ($Focused -and ($focusSections -notcontains $group)) { return }
  $plan.Add([pscustomobject]@{ section = $section; name = $name; class = $class })
}
Plan 'environment' 'machine' 'information'
Plan 'environment' '64-bit Windows' 'gate'
Plan 'environment' 'physical hardware' 'information'
Plan 'integrity' 'mwcli.exe present' 'gate'
Plan 'integrity' 'EightMax.exe present' 'gate'
Plan 'integrity' 'gpustress.exe present' 'gate'
Plan 'integrity' 'BUILD-INFO.json version' 'gate'
Plan 'integrity' 'mwcli.exe build id' 'gate'
Plan 'integrity' 'EightMax.exe build id' 'gate'
Plan 'integrity' 'gpustress.exe starts' 'gate'
Plan 'integrity' 'SHA256SUMS.txt' 'gate'
Plan 'self-test 5.7' 'mwcli --selftest57 ran and wrote its report' 'gate'
Plan 'golden states' 'every golden state reproduced' 'gate'
Plan 'threads' 'identical state for every thread count' 'gate'
Plan 'threads' 'state equals the 5.6 binary' 'gate'
Plan 'threads' 'thread scaling on this PC' 'information'
Plan 'evaluator' 'exact NashConv with 32 and 1,024 MiB caches' 'gate'
Plan 'study' 'study of the known game completes' 'gate'
Plan 'study' 'version and build in the result' 'gate'
Plan 'study' 'replication statistics present' 'gate'
Plan 'study' 'closed form of the known game' 'gate'
Plan 'recovery' 'uninterrupted reference' 'gate'
Plan 'recovery' 'time-limit interruption and resume' 'gate'
Plan 'recovery' 'second process refused while the first runs' 'gate'
Plan 'recovery' 'killed process, then resume' 'gate'
Plan 'self-test 5.7.1' 'mwcli --selftest571 ran and wrote its report' 'gate'
Plan 'self-test 5.7.1' 'every expected 5.7.1 check is in the report' 'gate'
Plan 'self-test 5.7.1' 'the report agrees with the exit status of mwcli' 'gate'
Plan 'self-test 5.8' 'mwcli --selftest58 ran and wrote its report' 'gate'
Plan 'self-test 5.8' 'every expected 5.8 check is in the report' 'gate'
Plan 'self-test 5.8' 'the 5.8 report agrees with the exit status of mwcli' 'gate'
Plan 'self-test 5.9' 'mwcli --selftest59 ran and wrote its report' 'gate'
Plan 'self-test 5.9' 'every expected 5.9 check is in the report' 'gate'
Plan 'self-test 5.9' 'the 5.9 report agrees with the exit status of mwcli' 'gate'
Plan 'trained response' 'every 5.9 reference response reproduced' 'gate'
Plan 'trained response' 'the 5.8 streams reproduce the 5.8 reference responses' 'gate'
Plan 'trained response' 'parallel seats give the same bits' 'gate'
Plan 'trained response' 'every statement of the references holds against the exact values' 'gate'
Plan 'self-test 5.10' 'mwcli --selftest510 ran and wrote its report' 'gate'
Plan 'self-test 5.10' 'every expected 5.10 check is in the report' 'gate'
Plan 'self-test 5.10' 'the 5.10 report agrees with the exit status of mwcli' 'gate'
Plan 'estimator 5.10' 'identical rbes state for every thread count' 'gate'
Plan 'estimator 5.10' 'rbes state equals the Linux build' 'gate'
Plan 'estimator 5.10' 'rbes thread scaling on this PC' 'information'
Plan 'estimator 5.10' 'rbes: every processing mode writes the same state' 'gate'
Plan 'estimator 5.10' 'rbes processing modes on this PC' 'information'
Plan 'estimator 5.10' 'exact check of the estimator on a table trained on this PC' 'gate'
Plan 'estimator 5.10' 'default and rbes training throughput on this PC' 'information'
Plan 'self-test 5.11' 'mwcli --selftest511 ran and wrote its report' 'gate'
Plan 'self-test 5.11' 'every expected 5.11 check is in the report' 'gate'
Plan 'self-test 5.11' 'the 5.11 report agrees with the exit status of mwcli' 'gate'
Plan 'streams 5.11' 'identical philox64 state for every thread count' 'gate'
Plan 'streams 5.11' 'philox64 state equals the Linux build' 'gate'
Plan 'streams 5.11' 'philox64 thread scaling on this PC' 'information'
Plan 'streams 5.11' 'philox64: every processing mode writes the same state' 'gate'
Plan 'streams 5.11' 'philox64 processing modes on this PC' 'information'
Plan 'streams 5.11' 'training throughput with the 5.10 streams and with philox64 on this PC' 'information'
Plan 'self-test 5.12' 'mwcli --selftest512 ran and wrote its report' 'gate'
Plan 'self-test 5.12' 'every expected 5.12 check is in the report' 'gate'
Plan 'self-test 5.12' 'the 5.12 report agrees with the exit status of mwcli' 'gate'
Plan 'table 5.12' 'the interface file carries the 6-max library, the switch and the six 6-max studies' 'gate'
Plan 'table 5.12' 'the library lines of the interface file are the lines of the Linux build' 'gate'
Plan 'table 5.12' 'EightMax.exe serves the same library and the switch' 'gate'
Plan 'table 5.12' 'identical 6-max state for every thread count' 'gate'
Plan 'table 5.12' '6-max state equals the Linux build' 'gate'
Plan 'table 5.12' '6-max thread scaling on this PC' 'information'
Plan 'table 5.12' '6-max: every processing mode writes the same state' 'gate'
Plan 'table 5.12' '6-max processing modes on this PC' 'information'
Plan 'table 5.12' '6-max training throughput on this PC' 'information'
Plan 'self-test 5.13' 'mwcli --selftest513 ran and wrote its report' 'gate'
Plan 'self-test 5.13' 'every expected 5.13 check is in the report' 'gate'
Plan 'self-test 5.13' 'the 5.13 report agrees with the exit status of mwcli' 'gate'
Plan 'satellite 5.13' 'mwcli --satfield prints the bits of the Linux build' 'gate'
Plan 'satellite 5.13' 'the interface file carries the satellite card and the satellite fixtures' 'gate'
Plan 'satellite 5.13' 'identical satellite state for every thread count' 'gate'
Plan 'satellite 5.13' 'satellite state equals the Linux build' 'gate'
Plan 'satellite 5.13' 'satellite: every processing mode writes the same state' 'gate'
Plan 'satellite 5.13' 'satellite processing modes and times on this PC' 'information'
Plan 'self-test 5.14' 'mwcli --selftest514 ran and wrote its report' 'gate'
Plan 'self-test 5.14' 'every expected 5.14 check is in the report' 'gate'
Plan 'self-test 5.14' 'the 5.14 report agrees with the exit status of mwcli' 'gate'
Plan 'equal time 5.14' 'eqtime.exe is present and names this build' 'gate'
Plan 'equal time 5.14' 'eqtime quick trial of the pruning experiment' 'gate'
Plan 'equal time 5.14' 'eqtime quick trial of the threads experiment' 'gate'
Plan 'equal time 5.14' 'thread scaling of frozen batches on this PC (quick)' 'information'
Plan 'self-test 5.15' 'mwcli --selftest515 ran and wrote its report' 'gate'
Plan 'self-test 5.15' 'every expected 5.15 check is in the report' 'gate'
Plan 'self-test 5.15' 'the 5.15 report agrees with the exit status of mwcli' 'gate'
Plan 'tournament 5.15' 'mwcli --tour515 prints the bits of the Linux build' 'gate'
Plan 'tournament 5.15' 'the interface file carries the payoff model and the new fixtures' 'gate'
Plan 'tournament 5.15' 'identical tournament state for every thread count' 'gate'
Plan 'tournament 5.15' 'tournament state equals the Linux build' 'gate'
Plan 'tournament 5.15' 'tournament: every processing mode writes the same state' 'gate'
Plan 'tournament 5.15' 'tournament processing modes and times on this PC' 'information'
Plan 'self-test 5.16' 'mwcli --selftest516 ran and wrote its report' 'gate'
Plan 'self-test 5.16' 'every expected 5.16 check is in the report' 'gate'
Plan 'self-test 5.16' 'the 5.16 report agrees with the exit status of mwcli' 'gate'
Plan 'grouping 5.16' 'the interface file offers the Ranked grouping' 'gate'
Plan 'grouping 5.16' 'identical Ranked state for every thread count' 'gate'
Plan 'grouping 5.16' 'Ranked state equals the Linux build' 'gate'
Plan 'grouping 5.16' 'Ranked: every processing mode writes the same state' 'gate'
Plan 'grouping 5.16' 'Ranked processing modes and times on this PC' 'information'
Plan 'self-test 5.17' 'mwcli --selftest517 ran and wrote its report' 'gate'
Plan 'self-test 5.17' 'every expected 5.17 check is in the report' 'gate'
Plan 'self-test 5.17' 'the 5.17 report agrees with the exit status of mwcli' 'gate'
Plan 'exact best response 5.17' 'OpenCL GPU' 'hardware'
Plan 'self-test 5.18' 'mwcli --selftest518 ran and wrote its report' 'gate'
Plan 'self-test 5.18' 'every expected 5.18 check is in the report' 'gate'
Plan 'self-test 5.18' 'the 5.18 report agrees with the exit status of mwcli' 'gate'
Plan 'preflop 5.19' 'EightMax-Offline.html holds the 5.19 chart library' 'gate'
Plan 'preflop 5.19' 'source/web/lib_deeplib519.js is the library of the manifest' 'gate'
Plan 'preflop 5.19' 'the chart model without the option is the model of 5.18' 'gate'
Plan 'cash 5.20' 'mwcli --selftest520 ran and wrote its report' 'gate'
Plan 'cash 5.20' 'every expected 5.20 check is in the report' 'gate'
Plan 'cash 5.20' 'the 5.20 report agrees with the exit status of mwcli' 'gate'
Plan 'cash 5.20' 'EightMax-Offline.html holds the 5.20 chart library' 'gate'
Plan 'cash 5.20' 'source/web/lib_deeplib520.js is the library of the manifest' 'gate'
Plan 'cash 5.20' 'EightMax.exe serves the 5.20 chart library' 'gate'
Plan 'cash 5.20' 'raked heads-up river spot through EightMax.exe: the frequencies of the closed form' 'gate'
Plan 'cash 5.20' 'raked heads-up solution saved as EM8SOL3 and loaded again with its rake' 'gate'
Plan 'cash 5.20' 'raked multiway studies: the Linux state for every thread count' 'gate'
Plan 'cash 5.20' 'raked multiway studies in frozen batches: one state for every thread count, the Linux state' 'gate'
Plan 'cash 5.20' 'raked frozen batches: every processing mode writes the same state' 'gate'
Plan 'cash 5.20' 'raked training on this PC: threads used, processing modes and times' 'information'
Plan 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' 'gate'
Plan 'fixes 5.21' 'the page holds the 5.21 import of the host state (EM.hostStudyId, exportForHost)' 'gate'
Plan 'fixes 5.21' 'the page holds the Compact warning and the Fast preset with Detailed' 'gate'
Plan 'fixes 5.21' '/api/check64 answers at every checkpoint' 'gate'
Plan 'fixes 5.21' 'rule A2: the float32 figure within 1e-3 points of the double evaluation' 'gate'
Plan 'fixes 5.21' 'rule A1: the interval of this PC meets the JavaScript interval recorded on Linux' 'gate'
Plan 'fixes 5.21' 'rule A3: below 0.5 points of the pot at 1,000 iterations' 'gate'
Plan 'fixes 5.21' 'heads-up solver on this PC: instruction set, threads, differences from the JavaScript core' 'information'
Plan '5.22' 'the page holds the one table of position names (six seats UTG, HJ, CO, BTN, SB, BB; eight seats unchanged)' 'gate'
Plan '5.22' 'mwcli.exe names the six seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report' 'gate'
Plan '5.22' 'the page holds the trainer rule and the Trainer setting' 'gate'
Plan '5.22' 'the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)' 'gate'
Plan '5.22' 'a frozen rbes batch writes the Linux state with one thread and with every logical processor' 'gate'
Plan '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' 'gate'
Plan '5.22' 'item 2 self-check L1 on this PC: eqtime.exe rbes-long --quick reproduces the 5.13 Linux values' 'gate'
Plan '5.22' 'memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)' 'information'
Plan '5.23' 'mwcli.exe --memory523 saves the Linux states of the four studies of measurement B (48 MiB, one thread)' 'gate'
Plan '5.23' 'G1: the state of mwcli.exe --memory523 equals the final checkpoint of mwcli.exe --monitor (every logical processor)' 'gate'
Plan '5.23' 'the measurement check passes on this PC (both measurements of plan-5.23.json in their quick form)' 'gate'
Plan '5.23' 'peak memory of mwcli.exe --memory523 on turn8-all at 224 MiB, both trainers, every logical processor' 'information'
Plan '5.24' 'the page holds the 5.24 trainer rule (Automatic may choose rbes up to 2,048 MiB)' 'gate'
Plan '5.24' 'the Automatic study at 2,048 MiB (rbes) trains to the Linux state with one thread and with every logical processor' 'gate'
Plan '5.24' 'allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt' 'gate'
Plan '5.25' 'the page shows BB in the First in row as a disabled seat with the note "BB wins if everyone folds"' 'gate'
Plan '5.25' 'the release folder carries WINDOWS-CI-5.24.md and DEFENDER-REPORT-5.25.md' 'gate'
Plan '5.25' 'the measurement launchers of 5.25 and their scripts are present (kit525)' 'gate'
Plan '5.26' 'the page carries the read-only three-way estimate (estShare3)' 'gate'
Plan '5.26' 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes (the 5.18 charts stay first)' 'gate'
Plan '5.26' 'the PC kit of items 9 and 10 is complete and pins Node.js by SHA-256' 'gate'
Plan '5.26' 'the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md' 'gate'
Plan '5.27' 'mwcli.exe refuses a cash study with unequal earlier contributions written without potInputs, with the reason, and trains it with potInputs' 'gate'
Plan '5.27' 'the page writes potInputs and carries the measurement model cash-5.27-sl-v1' 'gate'
Plan '5.27' 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes' 'gate'
Plan '5.27' 'the PC kit of items 12 and 14 is complete and pins Node.js by SHA-256' 'gate'
Plan '5.27' 'the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md' 'gate'
Plan '5.28' 'mwcli.exe trains the page''s raked heads-up flop study with rbes (trainer-rule-5.28-v1) and writes a cash state' 'gate'
Plan '5.28' 'the page carries trainer-rule-5.28-v1 and the chart model cash-5.28-pt-v1 with its library' 'gate'
Plan '5.28' 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes and lib_deeplib528.js has those of 5.28' 'gate'
Plan '5.28' 'the thread limit is read and refused with a reason when bad, and a program started inside it inherits its affinity' 'gate'
Plan '5.28' 'the release folder carries plan-5.28.json, CONVERGENCE-5.28.md and WINDOWS-CI-5.27.md' 'gate'
Plan '5.29' 'mwcli.exe trains a three-way flop of the 5.29 kit and gives the per-hand values of the first seat to act' 'gate'
Plan '5.29' 'the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (the 5.18 charts stay first)' 'gate'
Plan '5.29' 'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes' 'gate'
Plan '5.29' 'the PC kit of items 7 to 9 is complete and pins Node.js by SHA-256' 'gate'
Plan '5.29' 'the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md' 'gate'
Plan '5.30' 'the fixed flop set flopset-5.30-v1 is shipped: two disjoint sets of 64 flops, weights adding up to 22,100, none of the 164 reference flops' 'gate'
Plan '5.30' 'no chart comes from the flop set: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library 5.30' 'gate'
Plan '5.30' 'the 5.29 three-way kit is shipped unchanged' 'gate'
Plan '5.30' 'the release folder carries plan-5.30.json, CONVERGENCE-5.30.md and WINDOWS-CI-5.29.md' 'gate'
Plan '5.31' 'the stratified flop set flopset-5.31-v1 is shipped: two disjoint sets of 64 flops (11 paired, 3 monotone, 30 two-tone, 20 rainbow), each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops' 'gate'
Plan '5.31' 'no chart comes from the flop set: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and no chart comes from 5.31 (the library EM.DEEP_LIB531 is of 5.33: section 5.33)' 'gate'
Plan '5.31' 'flopset-5.30-v1, tools\pf530.js and the 5.29 three-way kit are shipped unchanged' 'gate'
Plan '5.31' 'the release folder carries plan-5.31.json, CONVERGENCE-5.31.md and WINDOWS-CI-5.30.md' 'gate'
Plan '5.32' 'the flop set flopset-5.32-v1 is shipped: two disjoint sets of 64 flops, k-medoids inside texture by high-card group strata, each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops' 'gate'
Plan '5.32' 'the Stage A kit matches its manifest and runs on the set decision D532 kept, at the 7 pots of the plan' 'gate'
Plan '5.32' 'the three-way test kit matches its manifest: 8 new pots, 32 flops, the fit of pf-5.32-3r-v1' 'gate'
Plan '5.32' 'the two PC launchers of 5.32 refuse to run at the same time (the lock, held by one PowerShell process, refuses another)' 'gate'
Plan '5.32' 'no chart comes from 5.32: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library or model of 5.32' 'gate'
Plan '5.32' 'flopset-5.30-v1, flopset-5.31-v1, tools\pf530.js, tools\pf531.js and the 5.29 three-way kit are shipped unchanged' 'gate'
Plan '5.32' 'the release folder carries plan-5.32.json, CONVERGENCE-5.32.md and WINDOWS-CI-5.31.md' 'gate'
Plan '5.33' 'the chart library of pf-5.31-fs-v1 is the one this release measured: six-max 25 bb only, 8 pots, not shown first, and the page carries it' 'gate'
Plan '5.33' 'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and no other library is shipped' 'gate'
Plan '5.33' 'the round-2 kit matches its manifest: 7 pots at the ranges of the round-1 chart, flop set flopset-5.32-v1' 'gate'
Plan '5.33' 'round 2 takes the lock of the 5.32 PC launchers: while it is held round 2 refuses (exit 3), afterwards it runs' 'gate'
Plan '5.33' 'the busy check finds a running long PC launcher by its command line and refuses (exit 3); with none running it goes on' 'gate'
Plan '5.33' 'the Stage A and three-way test kits of 5.32, their runners and their launchers are shipped byte for byte' 'gate'
Plan '5.33' 'the release folder carries plan-5.33.json, CONVERGENCE-5.33.md and WINDOWS-CI-5.32.md' 'gate'
Plan '5.34' 'the chart-check kit matches its manifest: 8 pots at the ranges of the round-1 chart, refset-5.34-v1, flopset-5.32-v1' 'gate'
Plan '5.34' 'refset-5.34-v1 has 164 distinct flops, none of the 5.26 reference and none of flopset-5.32-v1' 'gate'
Plan '5.34' 'the chart check takes the lock of the long PC launchers: while it is held the chart check refuses (exit 3), afterwards it runs' 'gate'
Plan '5.34' 'the busy check of 5.34 finds a running chart check by its command line and refuses (exit 3); with none running it goes on' 'gate'
Plan '5.34' 'the round-2 kit of 5.33, its runner, lock and busy check, and the library of pf-5.31-fs-v1 are shipped byte for byte' 'gate'
Plan '5.34' 'the release folder carries plan-5.34.json, CONVERGENCE-5.34.md and WINDOWS-CI-5.33.md' 'gate'
Plan '5.35' 'the library of pf-5.31-fs-v1-r2 is the one this release measured: six-max 25 bb only, 8 pots (7 from flop solves), round 2, not shown first as decided' 'gate'
Plan '5.35' 'the chart of the library is chart-R2.json of validation\5.35\chart (chart as recorded, its state by the recorded SHA-256 when present: it is delivered beside the archive; iterations, packed exploitability); the two solves of R2 were the same' 'gate'
Plan '5.35' 'the page offers the three charts for six-max 25 bb (5.18, round 1, round 2), and the browser check of the release passed' 'gate'
Plan '5.35' 'every other chart library keeps its bytes (lib_deeplib531.js included), and the chart-check kit of 5.34 and the round-2 kit of 5.33 with their launchers' 'gate'
Plan '5.35' 'the validation launcher runs the busy check of 5.34 before anything else' 'gate'
Plan '5.35' 'the release folder carries plan-5.35.json, CONVERGENCE-5.35.md and WINDOWS-CI-5.34.md, and the R2 records in validation\5.35\chart' 'gate'
Plan 'configuration' 'CPU-only study completes on the CPU' 'gate'
Plan 'configuration' 'GPU-Preferred gives the CPU measurements' 'gate'
Plan 'configuration' 'invalid training spec refused, nothing written' 'gate'
Plan 'configuration' 'unreadable spec refused' 'gate'
Plan 'configuration' 'unknown study option refused' 'gate'
Plan 'configuration' 'invalid study option value refused' 'gate'
Plan 'throughput' 'training throughput' 'information'
Plan 'desktop host' 'starts without a browser and answers /api/info' 'gate'
Plan 'desktop host' '/api/info version and build' 'gate'
Plan 'desktop host' 'interface served with the Study tab and this build' 'gate'
Plan 'desktop host' 'saved-study list answers' 'gate'
Plan 'desktop host' 'host process ends when stopped' 'environment'
Plan 'GPU' 'CUDA validation' 'hardware'
Plan 'refused study' 'the host starts with a private profile folder' 'gate'
Plan 'refused study' 'an over-limit study is refused and leaves no folder' 'gate'
Plan 'refused study' 'a folder that existed before is kept with its files' 'gate'
Plan 'refused study' 'an ordinary study completes after the refusal' 'gate'

function Text($detail) { if ($null -eq $detail) { return '' } if ($detail -is [string]) { return $detail } try { return ($detail | ConvertTo-Json -Compress -Depth 6) } catch { return [string]$detail } }
# Evidence of one finished process: what a failed check needs to be understood without running it again.
function Clip([string]$t, [int]$max = 4000) { if ($null -eq $t) { return '' }; if ($t.Length -le $max) { return $t }; return ($t.Substring(0, [int]($max / 2)) + "`n...[" + ($t.Length - $max) + " characters omitted]...`n" + $t.Substring($t.Length - [int]($max / 2))) }
function Run-Evidence($r, [string]$what = '') {
  if ($null -eq $r) { return $null }
  return [ordered]@{ process = $what; exitCode = $r.exit; timedOut = [bool]$r.timedOut; seconds = $r.seconds; standardOutput = (Clip ([string]$r.out)); standardError = (Clip ([string]$r.err)) }
}
function Add-Check([string]$section, [string]$name, [string]$status, $detail, [string]$class = '', $evidence = $null) {
  if (-not $class) { $p = $plan | Where-Object { $_.section -eq $section -and $_.name -eq $name } | Select-Object -First 1; if ($p) { $class = $p.class } else { $class = 'gate' } }
  # evidence is kept for every check that carries it; a passed check without evidence has null
  $records.Add([pscustomobject]@{ section = $section; name = $name; status = $status; class = $class; detail = $detail; evidence = $evidence })
  $mark = 'PASS'
  if ($status -eq 'failed') { $mark = 'FAIL' } elseif ($status -eq 'skipped') { $mark = 'SKIP' } elseif ($status -eq 'info') { $mark = 'INFO' } elseif ($status -eq 'untested') { $mark = 'UNTESTED' }
  Write-Host ('  [{0}] {1}: {2}' -f $mark, $name, (Text $detail))
}
function Check([string]$section, [string]$name, [bool]$ok, $detail, [string]$class = '', $evidence = $null) { $s = 'failed'; if ($ok) { $s = 'passed' }; Add-Check $section $name $s $detail $class $evidence }
function Run-Section([string]$name, [scriptblock]$body) {
  if ($Focused -and ($focusSections -notcontains $name)) { return }
  Write-Host ''; Write-Host ('== ' + $name)
  $t = Get-Date; $err = $null
  try { & $body } catch { $err = $_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')'; Write-Host ('  [ERROR] section stopped: ' + $err) }
  $sections.Add([pscustomobject]@{ section = $name; seconds = [math]::Round(((Get-Date) - $t).TotalSeconds, 2); error = $err })
  Save-Report
}
function Sha256([string]$path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
# One argument for a Windows command line (CommandLineToArgvW rules: backslashes are literal unless they precede a quote).
function Quote-Arg([string]$a) {
  if ($a -ne '' -and $a -notmatch '[\s"]') { return $a }
  $backslash = [char]92; $quote = [char]34
  $sb = New-Object System.Text.StringBuilder; [void]$sb.Append($quote); $bs = 0
  foreach ($c in $a.ToCharArray()) {
    if ($c -eq $backslash) { $bs++; continue }
    if ($c -eq $quote) { [void]$sb.Append($backslash, ($bs * 2 + 1)); [void]$sb.Append($quote); $bs = 0; continue }
    if ($bs -gt 0) { [void]$sb.Append($backslash, $bs); $bs = 0 }
    [void]$sb.Append($c)
  }
  if ($bs -gt 0) { [void]$sb.Append($backslash, ($bs * 2)) }
  [void]$sb.Append($quote); return $sb.ToString()
}
function Join-Args([string[]]$arguments) { (@($arguments) | ForEach-Object { Quote-Arg $_ }) -join ' ' }
# Runs a program to completion. Returns exit code, stdout, stderr, seconds, peak working set and whether it timed out.
function Invoke-Exe([string]$exe, [string[]]$arguments, [hashtable]$environment = @{}, [int]$timeoutSeconds = 3600) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $exe; $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true; $psi.WorkingDirectory = $work
  $psi.Arguments = Join-Args $arguments
  foreach ($k in $environment.Keys) { $psi.EnvironmentVariables[$k] = [string]$environment[$k] }
  $p = New-Object System.Diagnostics.Process; $p.StartInfo = $psi
  $t = Get-Date
  try { [void]$p.Start() } catch { return [pscustomobject]@{ exit = -998; out = ''; err = ('could not start: ' + $_.Exception.Message); seconds = 0; timedOut = $false; peakMiB = 0 } }
  $outTask = $p.StandardOutput.ReadToEndAsync(); $errTask = $p.StandardError.ReadToEndAsync()
  # Wait in short steps so that the peak working set can be read while the process is alive (it is not available afterwards).
  $peakBytes = 0; $finished = $false; $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  while (-not $finished) {
    $finished = $p.WaitForExit(100)
    if (-not $finished) { try { $p.Refresh(); if ($p.PeakWorkingSet64 -gt $peakBytes) { $peakBytes = $p.PeakWorkingSet64 } } catch {}; if ((Get-Date) -gt $deadline) { break } }
  }
  if (-not $finished) { try { $p.Kill() } catch {}; [void]$p.WaitForExit(15000) } else { $p.WaitForExit() }
  $o = ''; $e = ''
  try { if ($outTask.Wait(15000)) { $o = $outTask.Result } } catch {}
  try { if ($errTask.Wait(15000)) { $e = $errTask.Result } } catch {}
  $code = -999; if ($finished) { $code = $p.ExitCode }
  # 5.7.1: a process that ended before the first 100 ms reading has no sampled peak; 5.7 reported that as 0 MiB.
  $peak = $null; if ($peakBytes -gt 0) { $peak = [math]::Round($peakBytes / 1MB, 1) }
  [pscustomobject]@{ exit = $code; out = $o; err = $e; seconds = [math]::Round(((Get-Date) - $t).TotalSeconds, 3); timedOut = (-not $finished); peakMiB = $peak }
}
# Starts a program that keeps running; it is stopped by Stop-Child or, at the latest, when the script ends.
function Start-Child([string]$exe, [string[]]$arguments) {
  # 5.9: -WindowStyle exists on Windows only. Windows PowerShell 5.1 has no IsWindows variable (it is always Windows);
  # PowerShell 7 on another system (where this script was executed in development) must not pass the parameter.
  $platformVariable = Get-Variable -Name 'IsWindows' -ErrorAction SilentlyContinue
  $onWindows = ($null -eq $platformVariable) -or [bool]$platformVariable.Value
  if ($onWindows) { $p = Start-Process -FilePath $exe -ArgumentList (Join-Args $arguments) -WorkingDirectory $work -PassThru -WindowStyle Hidden }
  else { $p = Start-Process -FilePath $exe -ArgumentList (Join-Args $arguments) -WorkingDirectory $work -PassThru }
  $children.Add($p); return $p
}
function Stop-Child($p) { if ($p) { try { if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; [void]$p.WaitForExit(15000) } } catch {} } }
function Read-Json([string]$path) { if (-not (Test-Path -LiteralPath $path)) { return $null }; try { return (Get-Content -LiteralPath $path -Raw | ConvertFrom-Json) } catch { return $null } }
function Parse-Json([string]$text) { if (-not $text) { return $null }; try { return ($text | ConvertFrom-Json) } catch { return $null } }
function Write-Text([string]$path, [string]$text) { [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false))) }
# A number as text that distinguishes every value (Windows PowerShell prints a double with 15 digits by default).
function Num($x) {
  if ($null -eq $x) { return 'null' }
  if ($x -is [double]) { return $x.ToString('R', [System.Globalization.CultureInfo]::InvariantCulture) }
  if ($x -is [single]) { return ([double]$x).ToString('R', [System.Globalization.CultureInfo]::InvariantCulture) }
  if ($x -is [System.IFormattable]) { return $x.ToString($null, [System.Globalization.CultureInfo]::InvariantCulture) }
  return [string]$x
}
# The measurements of a study, one line per (variant, seed, budget).
function Study-Points($doc) {
  if (-not $doc) { return '' }
  $rows = @()
  foreach ($v in @($doc.variants)) { foreach ($s in @($v.perSeed)) { foreach ($p in @($s.budgets)) {
    $rows += ('' + $v.name + '|' + $s.seed + '|' + $p.budgetDeals + '|' + $p.deals + '|' + ((@($p.ev) | ForEach-Object { Num $_ }) -join ',') + '|' + ((@($p.frequency) | ForEach-Object { Num $_ }) -join ',') + '|' + (Num $p.quality))
  } } }
  return ($rows -join "`n")
}
function Study-Complete($doc) { return [bool]($doc -and $doc.completion -and $doc.completion.complete) }
function Http-Get([string]$url, [int]$timeoutMs = 5000) {
  # A direct request to this PC (no system proxy), usable in Windows PowerShell 5.1 and PowerShell 7.
  $req = [System.Net.HttpWebRequest]::Create($url); $req.Proxy = $null; $req.Timeout = $timeoutMs; $req.ReadWriteTimeout = $timeoutMs; $req.Method = 'GET'
  $resp = $req.GetResponse()
  try { $reader = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8); $body = $reader.ReadToEnd(); $reader.Close(); return [pscustomobject]@{ status = [int]$resp.StatusCode; body = $body } } finally { $resp.Close() }
}
# 5.9: a POST to this PC. Returns the status and the body also for 4xx and 5xx answers (which .NET raises as exceptions).
function Http-Post([string]$url, [string]$json, [int]$timeoutMs = 30000) {
  $req = [System.Net.HttpWebRequest]::Create($url); $req.Proxy = $null; $req.Timeout = $timeoutMs; $req.ReadWriteTimeout = $timeoutMs; $req.Method = 'POST'; $req.ContentType = 'application/json'
  $req.Headers.Add('X-EightMax', '1'); $bytes = [System.Text.Encoding]::UTF8.GetBytes($json); $req.ContentLength = $bytes.Length
  $stream = $req.GetRequestStream(); $stream.Write($bytes, 0, $bytes.Length); $stream.Close()
  $resp = $null
  try { $resp = $req.GetResponse() } catch [System.Net.WebException] { $resp = $_.Exception.Response; if (-not $resp) { throw } }
  try { $reader = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8); $body = $reader.ReadToEnd(); $reader.Close(); return [pscustomobject]@{ status = [int]$resp.StatusCode; body = $body } } finally { $resp.Close() }
}
# 5.9: a program that keeps running, started with additional environment variables (Start-Process cannot set them
# in Windows PowerShell 5.1). Stopped by Stop-Child or, at the latest, when the script ends.
function Start-ChildWith([string]$exe, [string[]]$arguments, [hashtable]$environment) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $exe; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; $psi.WorkingDirectory = $work; $psi.Arguments = Join-Args $arguments
  foreach ($k in $environment.Keys) { $psi.EnvironmentVariables[$k] = [string]$environment[$k] }
  $p = New-Object System.Diagnostics.Process; $p.StartInfo = $psi; [void]$p.Start(); $children.Add($p); return $p
}
# The evidence of a check as indented text lines (hash tables written by this script, objects read from JSON).
function Evidence-Lines($e) {
  $out = New-Object System.Collections.Generic.List[string]
  if ($null -eq $e) { return $out }
  if ($e -is [System.Collections.IDictionary]) { foreach ($k in @($e.Keys)) { $out.Add('      ' + $k + ': ' + (Text $e[$k])) } }
  elseif ($e -is [string]) { $out.Add('      ' + $e) }
  else { foreach ($p in @($e.PSObject.Properties)) { $out.Add('      ' + $p.Name + ': ' + (Text $p.Value)) } }
  return $out
}
function Save-Report {
  $failed = @($records | Where-Object { $_.status -eq 'failed' }); $skipped = @($records | Where-Object { $_.status -eq 'skipped' }); $untested = @($records | Where-Object { $_.status -eq 'untested' })
  $passed = @($records | Where-Object { $_.status -eq 'passed' })
  $gateFailed = @($failed | Where-Object { $_.class -eq 'gate' }); $gateUntested = @($untested | Where-Object { $_.class -eq 'gate' })
  $report.finished = (Get-Date).ToString('o'); $report.seconds = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
  $report.summary = [ordered]@{ passed = $passed.Count; failed = $failed.Count; skipped = $skipped.Count; untested = $untested.Count; gateFailed = $gateFailed.Count; gateUntested = $gateUntested.Count
    environmentFailed = @($failed | Where-Object { $_.class -eq 'environment' }).Count; hardwareFailed = @($failed | Where-Object { $_.class -eq 'hardware' }).Count
    allGatesPassed = ($gateFailed.Count -eq 0 -and $gateUntested.Count -eq 0 -and [bool]$report.scriptCompleted) }
  $report.sections = $sections; $report.checks = $records
  try {
    Write-Text $jsonPath ($report | ConvertTo-Json -Depth 12)
    $title = 'EightMax ' + $Release + ' Windows validation'; if ($Focused) { $title = 'EightMax ' + $Release + ' focused Windows validation (5.35: the round-2 chart of pf-5.31-fs-v1 and its library; 5.34: the chart check of pf-5.31-fs-v1, its lock and the busy check; 5.33: the chart of pf-5.31-fs-v1, round 2, its lock and the busy check; 5.32: the flop set by texture and high card, the two PC kits and their lock; 5.31: the stratified flop set; 5.30: the fixed flop set; 5.29: pf-5.29-3w-v1 and the three-way kit; 5.28: raked flop rbes, cash-5.28-pt-v1, thread limit; 5.27: cash pot check and kit; 5.26: preflop fit kit; 5.25: BB in the First in row; 5.24: the trainer rule up to 2,048 MiB and the Defender check; 5.23: the memory measurement of the engine and the measurement check; 5.22: the automatic trainer, six-max position names, the long-run self-check; the four fixes of 5.21; the cash rules of 5.20: rake and straddle; the preflop chart model of 5.19 in the shipped files; bet sizes outside the tree; the exact best response of heads-up studies on the CPU and on the GPU; the Ranked hand grouping; bounties and future hands; pruning and the merge of frozen batches; the equal-time tool; satellites; 6-max; the counter-based streams; the unchanged trainer against the recorded states)' }
    $lines = @($title, ('Started ' + $report.started + ', ' + $report.seconds + ' s'), ('Script ran to its end: ' + $report.scriptCompleted),
      ('Physical Windows (no Wine or virtual-machine indicator): ' + $report.physicalWindows),
      ('Passed ' + $passed.Count + ', failed ' + $failed.Count + ' (gate ' + $gateFailed.Count + '), skipped ' + $skipped.Count + ', untested ' + $untested.Count), '')
    foreach ($c in $records) {
      $lines += ('[' + $c.status.ToUpper() + '] (' + $c.class + ') ' + $c.section + ' / ' + $c.name + ': ' + (Text $c.detail))
      if (($c.status -eq 'failed' -or $c.status -eq 'untested') -and $null -ne $c.evidence) { foreach ($l in (Evidence-Lines $c.evidence)) { $lines += $l } }
    }
    Write-Text $txtPath ($lines -join "`r`n")
  } catch { Write-Host ('  could not write the report: ' + $_.Exception.Message) }
}

$exitCode = 2
try {
New-Item -ItemType Directory -Path $work | Out-Null

Run-Section 'environment' {
  $os = $null; $cs = $null; $cpu = $null; $gpus = @()
  try { $os = Get-CimInstance Win32_OperatingSystem; $cs = Get-CimInstance Win32_ComputerSystem; $cpu = Get-CimInstance Win32_Processor | Select-Object -First 1 } catch {}
  # Win32_VideoController.AdapterRAM is a 32-bit field: a card with more than 4 GiB is reported as 4,095 MiB.
  try { $gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object { [pscustomobject]@{ name = $_.Name; driver = $_.DriverVersion; adapterRamMiBAtMost4GiBField = [math]::Round([double]$_.AdapterRAM / 1MB) } }) } catch {}
  $smi = $null
  try { $cmd = Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue; if ($cmd) { $r = Invoke-Exe $cmd.Source @('--query-gpu=name,memory.total,driver_version', '--format=csv,noheader') @{} 30; if ($r.exit -eq 0) { $smi = $r.out.Trim() } } } catch {}
  $wine = $false; try { $wine = [bool](Get-ItemProperty -Path 'HKLM:\Software\Wine' -ErrorAction SilentlyContinue) } catch {}
  $vm = $false; if ($cs) { $vm = ($cs.Model -match 'Virtual|VMware|KVM|HVM|VirtualBox') -or ($cs.Manufacturer -match 'QEMU|Xen|innotek|Parallels') }
  $arch = ''; if ($os) { $arch = [string]$os.OSArchitecture }
  $cpuName = ''; $cores = $null; if ($cpu) { $cpuName = ([string]$cpu.Name).Trim(); $cores = $cpu.NumberOfCores }
  $ram = $null; if ($cs) { $ram = [math]::Round([double]$cs.TotalPhysicalMemory / 1GB, 1) }
  $caption = [System.Environment]::OSVersion.VersionString; $osVersion = [System.Environment]::OSVersion.Version.ToString(); $osBuild = ''
  if ($os) { $caption = $os.Caption; $osVersion = $os.Version; $osBuild = $os.BuildNumber }
  $manufacturer = ''; $model = ''; if ($cs) { $manufacturer = $cs.Manufacturer; $model = $cs.Model }
  $envInfo = [ordered]@{ windows = $caption; windowsVersion = $osVersion; build = $osBuild; architecture = $arch; is64BitProcess = [Environment]::Is64BitProcess; is64BitOperatingSystem = [Environment]::Is64BitOperatingSystem
    cpu = $cpuName; physicalCores = $cores; logicalProcessors = $logical; ramGiB = $ram; gpus = $gpus; nvidiaSmi = $smi; manufacturer = $manufacturer; model = $model
    wineDetected = $wine; virtualMachineIndicators = [bool]$vm; hardwareQueriesAnswered = [bool]($os -and $cs -and $cpu); powershell = $PSVersionTable.PSVersion.ToString() }
  $report.environment = $envInfo
  Add-Check 'environment' 'machine' 'info' ('{0}; {1}; {2} logical processors; {3} GiB RAM; GPU: {4}' -f $caption, $cpuName, $logical, $ram, ((@($gpus) | ForEach-Object { $_.name }) -join ', '))
  Check 'environment' '64-bit Windows' ([Environment]::Is64BitOperatingSystem) ('64-bit operating system: ' + [Environment]::Is64BitOperatingSystem + ' ' + $arch)
  $report.physicalWindows = ((-not $wine) -and (-not $vm) -and [bool]($os -and $cs))
  if ($report.physicalWindows) { Add-Check 'environment' 'physical hardware' 'info' 'no Wine or virtual-machine indicator' }
  else { Add-Check 'environment' 'physical hardware' 'info' 'Wine or a virtual machine was detected, or the hardware queries did not answer: this report does NOT count as physical Windows validation' }
}

Run-Section 'integrity' {
  foreach ($f in @($mwcli, $hostExe, $stress)) { Check 'integrity' ((Split-Path $f -Leaf) + ' present') (Test-Path -LiteralPath $f) $f }
  $info = Read-Json (Join-Path $Root 'BUILD-INFO.json')
  if (-not $info) { Add-Check 'integrity' 'BUILD-INFO.json version' 'failed' 'BUILD-INFO.json is missing or unreadable'; return }
  $report.build = $info.build; $report.version = $info.version
  Check 'integrity' 'BUILD-INFO.json version' ($info.version -eq $Release) ([string]$info.version)
  $a = Invoke-Exe $mwcli @('--build-id') @{} 60; $b = Invoke-Exe $hostExe @('--build-id') @{} 60
  Check 'integrity' 'mwcli.exe build id' ($a.exit -eq 0 -and $a.out.Trim() -eq ('EightMaxBuild=' + $info.build)) ('exit ' + $a.exit + ': ' + $a.out.Trim() + $a.err.Trim())
  Check 'integrity' 'EightMax.exe build id' ($b.exit -eq 0 -and $b.out.Trim() -eq ('EightMaxBuild=' + $info.build)) ('exit ' + $b.exit + ': ' + $b.out.Trim() + $b.err.Trim())
  $g = Invoke-Exe $stress @() @{} 60
  Check 'integrity' 'gpustress.exe starts' ((-not $g.timedOut) -and (($g.out + $g.err) -match 'usage: gpustress')) ('exit ' + $g.exit + ' (it prints its usage and exits when given no arguments)')
  $sums = Join-Path $Root 'SHA256SUMS.txt'
  if ($SkipIntegrity) { Add-Check 'integrity' 'SHA256SUMS.txt' 'skipped' '-SkipIntegrity was given' }
  elseif (-not (Test-Path -LiteralPath $sums)) { Add-Check 'integrity' 'SHA256SUMS.txt' 'failed' 'file missing' }
  else {
    $bad = New-Object System.Collections.Generic.List[string]; $count = 0
    foreach ($line in [System.IO.File]::ReadAllLines($sums)) {
      if ($line.Length -lt 67) { continue }
      $hash = $line.Substring(0, 64); $rel = $line.Substring(66); $count++
      # the two reports of this script are written into the release folder after the manifest was made
      $p = Join-Path $Root $rel
      if (-not (Test-Path -LiteralPath $p)) { $bad.Add('missing: ' + $rel) } elseif ((Sha256 $p) -ne $hash) { $bad.Add('changed: ' + $rel) }
    }
    $shown = @($bad | Select-Object -First 10); $detail = 'every file matches (' + $count + ' files)'
    if ($bad.Count) { $detail = ('' + $bad.Count + ' of ' + $count + ' files: ' + ($shown -join '; ')) }
    Check 'integrity' 'SHA256SUMS.txt' ($bad.Count -eq 0 -and $count -gt 1000) $detail
  }
}

Run-Section 'self-test 5.7' {
  $dir = Join-Path $work 'st57'; $fixtures = Join-Path $Root 'validation\5.7\fixtures'
  $r = Invoke-Exe $mwcli @('--selftest57', $fixtures, $dir) @{} 3600
  $doc = Read-Json (Join-Path $dir 'selftest57.json')
  Check 'self-test 5.7' 'mwcli --selftest57 ran and wrote its report' ($null -ne $doc -and -not $r.timedOut) ('exit ' + $r.exit + ', ' + $r.seconds + ' s' + $(if (-not $doc) { '; no report: ' + $r.err.Trim() } else { '; passed ' + $doc.passed + ', failed ' + $doc.failed }))
  if ($doc) {
    foreach ($c in @($doc.checks)) { Check 'self-test 5.7' ('selftest57: ' + $c.name) ([bool]$c.passed) $c.detail 'gate' }
    $report.selftest57 = [ordered]@{ passed = $doc.passed; failed = $doc.failed; seconds = $doc.seconds }
  }
}

Run-Section 'golden states' {
  $dir = Join-Path $Root 'validation\5.7\windows\golden'; $g = Read-Json (Join-Path $dir 'golden.json'); $rows = @(); $bad = 0
  if (-not $g) { Add-Check 'golden states' 'every golden state reproduced' 'failed' ('golden.json is missing or unreadable in ' + $dir); return }
  foreach ($c in @($g.cases)) {
    $state = Join-Path $work ($c.name + '.state')
    $r = Invoke-Exe $mwcli @((Join-Path $dir $c.spec), [string]$c.updates, [string]$c.threads, $state, [string]$c.memoryMiB) @{} 1800
    $hash = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $hash = Sha256 $state }
    $same = ($hash -eq $c.stateSha256); if (-not $same) { $bad++ }
    $rows += [pscustomobject]@{ name = $c.name; exit = $r.exit; seconds = $r.seconds; identical = $same; sha256 = $hash; expected = $c.stateSha256; error = $r.err.Trim() }
    Check 'golden states' ('golden state ' + $c.name) $same $(if ($same) { 'identical to the 5.5 trainer (' + $r.seconds + ' s)' } else { 'exit ' + $r.exit + ', sha256 ' + $hash + ', expected ' + $c.stateSha256 + ' ' + $r.err.Trim() }) 'gate'
  }
  $report.goldenStates = $rows
  Check 'golden states' 'every golden state reproduced' ($bad -eq 0 -and $rows.Count -ge 11) ('' + ($rows.Count - $bad) + ' of ' + $rows.Count)
}

Run-Section 'threads' {
  # A frozen-batch study (64 deals per update, per-deal action streams): the only mode in which one training uses
  # several threads. EIGHTMAX_THREAD_CHOICE=fixed puts every update on all the threads of the run, so each thread
  # count is really exercised; the last run uses the measured choice and reports what it chose.
  $fixtures = Join-Path $Root 'validation\5.7\fixtures'; $golden = Read-Json (Join-Path $fixtures 'golden57.json')
  $case = $null; if ($golden) { $case = @($golden.training) | Where-Object { $_.name -eq 'flop3-kings-compact-batch64' } | Select-Object -First 1 }
  if (-not $case) { Add-Check 'threads' 'identical state for every thread count' 'failed' 'golden57.json or its flop3-kings-compact-batch64 entry is missing'; return }
  $spec = Join-Path $fixtures $case.spec
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $hashes = @(); $rows = @()
  foreach ($n in $counts) {
    $state = Join-Path $work ('threads-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
    $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
    $i = Parse-Json $r.out; $wall = $null; $used = $null; if ($i) { $wall = $i.wallSeconds; $used = $i.threads }
    $rows += [pscustomobject]@{ threads = $n; mode = 'every update on all threads'; exit = $r.exit; wallSeconds = $wall; threadsUsed = $used; sha256 = $h }
  }
  $state = Join-Path $work 'threads-auto.state'; $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$logical, $state, [string]$case.memoryMiB) @{} 1800
  $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
  $i = Parse-Json $r.out; $wall = $null; $chosen = $null; if ($i) { $wall = $i.wallSeconds; if ($i.threadChoice) { $chosen = $i.threadChoice.selected } }
  $rows += [pscustomobject]@{ threads = $logical; mode = 'measured thread choice'; exit = $r.exit; wallSeconds = $wall; threadsChosen = $chosen; sha256 = $h }
  $distinct = @($hashes | Sort-Object -Unique)
  Check 'threads' 'identical state for every thread count' ($distinct.Count -eq 1 -and $distinct[0] -ne '') (($counts -join ', ') + ' threads and the measured choice: ' + $distinct.Count + ' distinct state(s)')
  Check 'threads' 'state equals the 5.6 binary' ($distinct.Count -eq 1 -and $distinct[0] -eq $case.stateSha256) ('' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  Add-Check 'threads' 'thread scaling on this PC' 'info' (($rows | ForEach-Object { '' + $_.threads + ' threads (' + $_.mode + '): ' + $_.wallSeconds + ' s' }) -join '; ')
  $report.threadScaling = $rows
}

Run-Section 'evaluator' {
  $dir = Join-Path $Root 'validation\5.7\windows\golden'; $rows = @(); $ok = $true; $done = 0
  foreach ($name in @('g04-bubble4', 'g05-flop6', 'g06-final8')) {
    $spec = Join-Path $dir ($name + '.spec.json'); $state = Join-Path $work ($name + '.state')
    if (-not (Test-Path -LiteralPath $state)) { Add-Check 'evaluator' ($name + ': exact NashConv') 'untested' 'its golden state was not produced' 'gate'; $ok = $false; continue }
    $values = @{}
    foreach ($mem in @(32, 1024)) {
      $q = Join-Path $work ('q' + $mem + '.json'); Write-Text $q ('{"method":"exact","device":"cpu","threads":1,"timeLimitMs":900000,"maxVisits":2000000000,"memoryMiB":' + $mem + '}')
      $r = Invoke-Exe $mwcli @('--gain', $spec, $state, $q, '128') @{} 1800; $d = Parse-Json $r.out; $nc = $null; if ($d) { $nc = $d.nashConv }
      $values[$mem] = Num $nc; $rows += [pscustomobject]@{ game = $name; cacheMiB = $mem; exit = $r.exit; seconds = $r.seconds; peakMiB = $r.peakMiB; nashConv = $nc }
    }
    $same = ($values[32] -ne 'null' -and $values[32] -eq $values[1024]); if (-not $same) { $ok = $false }; $done++
    Check 'evaluator' ($name + ': exact NashConv') $same ('' + $values[32] + ' / ' + $values[1024]) 'gate'
  }
  $report.evaluator = $rows
  Check 'evaluator' 'exact NashConv with 32 and 1,024 MiB caches' ($ok -and $done -eq 3) ('' + $done + ' of 3 games evaluated with both caches')
}

Run-Section 'study' {
  $fixture = Join-Path $Root 'studies\known-akq-river.emfix.json'; $out = Join-Path $work 'known.json'
  $r = Invoke-Exe $mwcli @('--study', $fixture, $out, 'quiet=1', 'seeds=3', 'budgets=1000,100000,1000000', 'processingMode=cpu', 'checkpoint=off') @{} 1800
  $d = Read-Json $out
  Check 'study' 'study of the known game completes' ($r.exit -eq 0 -and (Study-Complete $d)) ('exit ' + $r.exit + ', ' + $r.seconds + ' s ' + $r.err.Trim())
  if (-not $d) { return }
  $v = @($d.variants)[0]; $b = @($v.budgets)[@($v.budgets).Count - 1]
  Check 'study' 'version and build in the result' ($d.version -eq $Release -and $d.build -eq $report.build) ('' + $d.version + ' ' + $d.build)
  Check 'study' 'replication statistics present' ($d.replicationCalculation -eq 'study-5.6-replication-v1' -and $null -ne $b.bestAction -and $null -ne $b.confidence.replication) ([string]$d.replicationCalculation)
  $call = @($b.actions) | Where-Object { $_.label -eq 'Call 10' } | Select-Object -First 1
  $freq = $null; $gap = $null; if ($call) { $freq = [double]$call.frequency.mean }; if ($b.gap) { $gap = [double]$b.gap.mean }
  Check 'study' 'closed form of the known game' (($null -ne $freq) -and ($null -ne $gap) -and ([math]::Abs($freq - 0.5) -lt 0.03) -and ([math]::Abs($gap) -lt 0.05)) ('call frequency ' + (Num $freq) + ' (closed form 1/2), EV gap ' + (Num $gap) + ' BB (closed form 0)')
  $report.knownGameStudy = [ordered]@{ seconds = $r.seconds; peakMiB = $r.peakMiB; callFrequency = $freq; evGapBB = $gap; verdict = $b.verdict }
}

Run-Section 'recovery' {
  $fixture = Join-Path $Root 'studies\known-akq-river.emfix.json'; $budgets = 'budgets=20000,400000,6000000'; if ($Quick) { $budgets = 'budgets=20000,400000,1500000' }
  $opts = @('seeds=2', $budgets, 'threads=2', 'quiet=1', 'processingMode=cpu')
  $ref = Join-Path $work 'ref.json'; $r = Invoke-Exe $mwcli (@('--study', $fixture, $ref) + $opts + @('checkpoint=off')) @{} 3600
  $refDoc = Read-Json $ref
  Check 'recovery' 'uninterrupted reference' ($r.exit -eq 0 -and (Study-Complete $refDoc)) ('exit ' + $r.exit + ', ' + $r.seconds + ' s ' + $r.err.Trim()) '' (Run-Evidence $r 'the uninterrupted study')
  if (-not (Study-Complete $refDoc)) { return }
  $want = Study-Points $refDoc
  # (a) time limit, then resume until complete. Every resume must add to the work that is saved, so the loop is
  # bounded by the reference run's own duration instead of by a fixed number of rounds (a slow or busy PC needs
  # more rounds, not a different result).
  $ck = Join-Path $work 'ck-time'; $out = Join-Path $work 'time.json'; $rounds = 0; $limitSeconds = 0.5
  $maxRounds = [int][math]::Max(60, [math]::Ceiling(8 * $r.seconds / $limitSeconds) + 40)
  $r1 = Invoke-Exe $mwcli (@('--study', $fixture, $out) + $opts + @(('checkpoint=' + $ck), ('timeLimitSeconds=' + $limitSeconds), 'checkpointSeconds=0.1')) @{} 600
  $doc = Read-Json $out; $firstComplete = Study-Complete $doc; $lastExit = $r1.exit; $lastRun = $r1
  while ($doc -and -not (Study-Complete $doc) -and $rounds -lt $maxRounds) {
    $rounds++; $rr = Invoke-Exe $mwcli (@('--study', $fixture, $out) + $opts + @(('checkpoint=' + $ck), 'resume=1', ('timeLimitSeconds=' + $limitSeconds), 'checkpointSeconds=0.1')) @{} 600
    $lastExit = $rr.exit; $lastRun = $rr; $doc = Read-Json $out
  }
  $equal = ((Study-Points $doc) -eq $want)
  # 5.7.1: a study that finished inside its first time limit was never interrupted, so nothing was resumed. 5.7
  # passed that case; it is now reported as untested with the reason (it cannot happen unless the PC is far faster
  # than the one this was written for: the limit is 0.5 s and the reference study took over a second there).
  $timeDetail = ('first run complete: ' + $firstComplete + '; resumes: ' + $rounds + ' of at most ' + $maxRounds + '; complete: ' + (Study-Complete $doc) + '; equals the uninterrupted study: ' + $equal + '; last exit ' + $lastExit)
  if ($firstComplete) { Add-Check 'recovery' 'time-limit interruption and resume' 'untested' ('the study finished inside its ' + $limitSeconds + ' s time limit, so there was no interruption to resume from; ' + $timeDetail) '' (Run-Evidence $r1 'the first, time-limited run') }
  else { Check 'recovery' 'time-limit interruption and resume' ((Study-Complete $doc) -and $equal -and $rounds -ge 1) $timeDetail '' (Run-Evidence $lastRun 'the last resume') }
  # (b) a second process is refused while the first runs; the first is killed; resume completes the study
  $ck2 = Join-Path $work 'ck-kill'; $out2 = Join-Path $work 'kill.json'
  $p = Start-Child $mwcli (@('--study', $fixture, $out2) + $opts + @(('checkpoint=' + $ck2), 'checkpointSeconds=0.1'))
  $waited = 0; while (-not (Test-Path -LiteralPath (Join-Path $ck2 'manifest.json')) -and $waited -lt 400 -and -not $p.HasExited) { Start-Sleep -Milliseconds 50; $waited++ }
  if ($p.HasExited) { Add-Check 'recovery' 'second process refused while the first runs' 'skipped' 'the first study finished before the second could be started (a very fast PC); run without -Quick' }
  else {
    $second = Invoke-Exe $mwcli (@('--study', $fixture, (Join-Path $work 'second.json')) + $opts + @(('checkpoint=' + $ck2), 'resume=1')) @{} 600
    if ($p.HasExited) { Add-Check 'recovery' 'second process refused while the first runs' 'skipped' 'the first study finished during the attempt' }
    else { Check 'recovery' 'second process refused while the first runs' ($second.exit -ne 0 -and (($second.err + $second.out) -match 'in use')) ('exit ' + $second.exit + ': ' + $second.err.Trim()) '' (Run-Evidence $second 'the second process') }
  }
  $killed = (-not $p.HasExited); Stop-Child $p
  $r3 = Invoke-Exe $mwcli (@('--study', $fixture, $out2) + $opts + @(('checkpoint=' + $ck2), 'resume=1')) @{} 3600
  $done2 = Read-Json $out2
  # 5.7.1: the resume must really have followed a kill. If the first process had already finished there was nothing
  # to recover, and the check says so instead of passing.
  $killDetail = ('the first process was killed while running: ' + $killed + '; resume exit ' + $r3.exit + ' ' + $r3.err.Trim())
  if (-not $killed) { Add-Check 'recovery' 'killed process, then resume' 'untested' ('the first study had finished before it could be killed, so no interrupted checkpoint was resumed; ' + $killDetail) '' (Run-Evidence $r3 'the resume') }
  else { Check 'recovery' 'killed process, then resume' ($r3.exit -eq 0 -and (Study-Complete $done2) -and ((Study-Points $done2) -eq $want)) $killDetail '' (Run-Evidence $r3 'the resume after the kill') }
  # (c) 5.7 changed white space in manifest.json here and expected a refusal. That is not damage (the checksum covers
  # the manifest's data, not its formatting) and the check is gone; real damage is tested in section 9.
}

Run-Section 'self-test 5.7.1' {
  # Checkpoint integrity and the process memory budget, tested by mwcli itself: every study is a separate mwcli
  # process, every corruption is made on a copy inside this run's temporary folder, and each check says whether the
  # condition it is about was really produced. This section records what the report says, check by check, and adds
  # nothing of its own to the verdicts.
  $dir = Join-Path $work 'st571'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest571', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest571.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.7.1' 'mwcli --selftest571 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest571')
  if (-not $ran) { return }
  $report.selftest571 = $doc
  $labels = @{ checkpoint = 'checkpoint integrity'; memory = 'memory budget'; controls = 'verdict controls' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    # the evidence of the check itself and, when it did not pass, of every process it ran
    $ev = [ordered]@{ id = [string]$c.id; exercisedTheIntendedCondition = [bool]$c.exercised; evidence = $c.evidence }
    if ($status -ne 'passed') {
      $wanted = @($c.steps); $runs = @()
      foreach ($s in @($doc.steps)) { if ($wanted -contains $s.label) { $runs += [ordered]@{ process = $s.label; command = $s.command; exitCode = $s.exitCode; timedOut = $s.timedOut; resultFileWritten = $s.resultFileWritten; errorClassification = $s.errorClassification; standardOutput = $s.stdout; standardError = $s.stderr } } }
      $ev.processes = $runs
    }
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' $ev
  }
  # every check the 5.7.1 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('checkpoint P', 'checkpoint A', 'checkpoint B1', 'checkpoint B2', 'checkpoint C1', 'checkpoint C2', 'checkpoint D1', 'checkpoint D2', 'checkpoint E1', 'checkpoint E2', 'checkpoint F1', 'checkpoint F2', 'checkpoint F3', 'checkpoint S',
    'memory E', 'memory A', 'memory B', 'memory C', 'memory D1', 'memory D2', 'controls N1', 'controls N2', 'controls N3', 'controls N4')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.7.1' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest571' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.7.1' 'every expected 5.7.1 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  # mwcli exits with 0 only when every check passed; the report and the exit status must tell the same story
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.7.1' 'the report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'self-test 5.8' {
  # The mathematics added in 5.8, tested by mwcli itself (see source\native\mwcli_selftest58.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st58'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest58', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest58.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.8' 'mwcli --selftest58 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest58')
  if (-not $ran) { return }
  $report.selftest58 = $doc
  $labels = @{ engine = 'engine 5.8'; response = 'trained response (self-test)'; limits = 'large-study limit' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.8 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('engine E1', 'engine E2', 'engine E3', 'engine E4', 'response life-cycle')
  foreach ($f in @('known-akq-river', 'flop3-kings-small', 'flop6-jack-small', 'icm8-bb-call-small')) { foreach ($k in @('R1', 'R2', 'R3', 'R4', 'R5', 'R6')) { $expected += ('response ' + $f + ' ' + $k) } }
  $expected += @('limits L1', 'limits L2', 'limits L3', 'limits L4')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.8' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest58' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.8' 'every expected 5.8 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.8' 'the 5.8 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'self-test 5.9' {
  # What 5.9 added to the mathematics of the trained response, tested by mwcli itself (see
  # source\native\mwcli_selftest59.hpp). This section records what the report says, check by check, and adds nothing
  # of its own to the verdicts.
  $dir = Join-Path $work 'st59'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest59', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest59.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.9' 'mwcli --selftest59 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest59')
  if (-not $ran) { return }
  $report.selftest59 = $doc
  $labels = @{ engine = 'engine 5.9'; statistics = 'statistics 5.9'; response = 'response 5.9 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.9 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('engine E1', 'engine E2', 'engine E3', 'statistics S1', 'statistics S2', 'statistics S3', 'statistics S4', 'statistics S5', 'statistics S6')
  foreach ($f in @('known-akq-river', 'flop3-kings-small', 'flop6-jack-small', 'icm8-bb-call-small')) { foreach ($k in @('R1', 'R2', 'R3', 'R6')) { $expected += ('response ' + $f + ' ' + $k) } }
  $expected += @('response known-akq-river R4', 'response flop3-kings-small R4', 'response known-akq-river R5', 'response flop6-jack-small R5', 'response incomplete', 'response family', 'response requests')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.9' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest59' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.9' 'every expected 5.9 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.9' 'the 5.9 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'trained response' {
  # Reference games small enough for exact values: this PC must compute, bit for bit, what the Linux build recorded.
  # Training, response training and both evaluations use only IEEE 754 additions, multiplications, divisions,
  # square roots and comparisons, and the random numbers are integer arithmetic, so the bits do not depend on the
  # platform. (The logarithm inside a confidence bound is the C library's: the summary bounds are compared bit for
  # bit as well, and a difference there alone would name the C library, not the measure.)
  #   golden59.json  the 5.9 streams: estimate, sample variance, exact gain and exact best-response gain of every
  #                  seat, and the four bounds of the summary
  #   golden58.json  the 5.8 streams (request-58-streams.json): the bits the 5.8 release recorded
  $dir = Join-Path $Root 'validation\5.9\windows\response'; $g = Read-Json (Join-Path $dir 'golden59.json'); $rows = @(); $bad = 0; $parallelBad = 0; $parallelRuns = 0; $statementsBad = 0; $statementRuns = 0
  if (-not $g) { Add-Check 'trained response' 'every 5.9 reference response reproduced' 'failed' ('golden59.json is missing or unreadable in ' + $dir); return }
  $states = @{}
  foreach ($c in @($g.cases)) {
    $spec = Join-Path $dir $c.spec; $state = Join-Path $work ($c.name + '.r59.state'); $request = Join-Path $dir $c.request
    $t = Invoke-Exe $mwcli @($spec, [string]$c.updates, '1', $state, [string]$c.memoryMiB) @{} 1800
    $hash = ''; if ($t.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $hash = Sha256 $state }
    $r = $null; $doc = $null; $got = @(); $sum = @(); $same = $false
    if ($hash -eq $c.stateSha256) {
      $states[[string]$c.name] = $state
      $r = Invoke-Exe $mwcli @('--response', $spec, $state, $request, [string]$c.memoryMiB) @{} 3600
      $doc = Parse-Json $r.out
      if ($r.exit -eq 0 -and $doc -and $doc.seats) {
        foreach ($s in @($doc.seats)) { $got += ([string]$s.seat + ':' + [string]$s.sampled.gain.gainBits + ':' + [string]$s.sampled.statistics.sampleVarianceBits + ':' + [string]$s.exact.gainBits + ':' + [string]$s.exact.bestResponseGainBits) }
        $sum = @([string]$doc.summary.simultaneous.bits.sumOfResponseGainsLowerBound, [string]$doc.summary.simultaneous.bits.nashConvLowerBound, [string]$doc.summary.pooledIndependent.bits.sumOfResponseGainsLowerBound, [string]$doc.summary.pooledIndependent.bits.bestSubset)
        $same = ((($got -join ' ') -eq (@($c.seatBits) -join ' ')) -and (($sum -join ' ') -eq (@($c.summaryBits) -join ' ')))
        $statementRuns++
        $a = $doc.summary.againstExact
        if (-not ($a -and $a.simultaneousHolds -eq $true -and $a.simultaneousNashConvBoundHolds -eq $true -and $a.pooledAllSeatsHolds -eq $true -and $a.pooledBestSubsetHolds -eq $true -and $a.seatBoundsHolding -eq $a.seatBoundsChecked)) { $statementsBad++ }
      }
    }
    if (-not $same) { $bad++ }
    $detail = 'identical to the Linux build (' + $got.Count + ' seats, 4 summary bounds)'
    if (-not $same) {
      $detail = 'training exit ' + $t.exit + ', state sha256 ' + $hash + ' (expected ' + $c.stateSha256 + ')'
      if ($r) { $detail += '; response exit ' + $r.exit + '; got ' + ($got -join ' ') + ' | ' + ($sum -join ' ') + '; expected ' + (@($c.seatBits) -join ' ') + ' | ' + (@($c.summaryBits) -join ' ') + ' ' + $r.err.Trim() } else { $detail += '; ' + $t.err.Trim() }
    }
    $ev = $null; if (-not $same) { if ($r) { $ev = Run-Evidence $r 'mwcli --response' } else { $ev = Run-Evidence $t 'mwcli (training)' } }
    Check 'trained response' ('5.9 reference response ' + $c.name) $same $detail 'gate' $ev
    $rows += [pscustomobject]@{ name = $c.name; streams = '5.9'; identical = $same; stateSha256 = $hash; seatBits = $got; summaryBits = $sum }
    # the same request with the seats handled side by side
    if ($same -and $c.parallelRequest) {
      $parallelRuns++
      $p = Invoke-Exe $mwcli @('--response', $spec, $state, (Join-Path $dir $c.parallelRequest), [string]$c.memoryMiB) @{} 3600
      $pd = Parse-Json $p.out; $pg = @()
      if ($p.exit -eq 0 -and $pd -and $pd.seats) { foreach ($s in @($pd.seats)) { $pg += ([string]$s.seat + ':' + [string]$s.sampled.gain.gainBits + ':' + [string]$s.sampled.statistics.sampleVarianceBits + ':' + [string]$s.exact.gainBits + ':' + [string]$s.exact.bestResponseGainBits) } }
      if (($pg -join ' ') -ne ($got -join ' ')) { $parallelBad++ }
    }
  }
  Check 'trained response' 'every 5.9 reference response reproduced' ($bad -eq 0 -and $rows.Count -ge 4) ('' + ($rows.Count - $bad) + ' of ' + $rows.Count)
  Check 'trained response' 'parallel seats give the same bits' ($parallelBad -eq 0 -and $parallelRuns -ge 1) ('' + ($parallelRuns - $parallelBad) + ' of ' + $parallelRuns + ' requests with parallelSeats gave the bits of the sequential request')
  Check 'trained response' 'every statement of the references holds against the exact values' ($statementsBad -eq 0 -and $statementRuns -ge 4) ('' + ($statementRuns - $statementsBad) + ' of ' + $statementRuns + ' results: every seat bound, the simultaneous bounds and the pooled bounds are at most the exact values')
  # the 5.8 references, with the 5.8 streams
  $dir58 = Join-Path $Root 'validation\5.8\windows\response'; $g58 = Read-Json (Join-Path $dir58 'golden58.json'); $bad58 = 0; $n58 = 0; $legacy = Join-Path $dir 'request-58-streams.json'
  if (-not $g58) { Add-Check 'trained response' 'the 5.8 streams reproduce the 5.8 reference responses' 'failed' ('golden58.json is missing or unreadable in ' + $dir58) }
  else {
    foreach ($c in @($g58.cases)) {
      $n58++; $spec = Join-Path $dir58 $c.spec; $state = Join-Path $work ($c.name + '.r58.state')
      $t = Invoke-Exe $mwcli @($spec, [string]$c.updates, '1', $state, [string]$c.memoryMiB) @{} 1800
      $hash = ''; if ($t.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $hash = Sha256 $state }
      $got = @(); $r = $null
      if ($hash -eq $c.stateSha256) {
        $r = Invoke-Exe $mwcli @('--response', $spec, $state, $legacy, [string]$c.memoryMiB) @{} 3600; $doc = Parse-Json $r.out
        if ($r.exit -eq 0 -and $doc -and $doc.seats) { foreach ($s in @($doc.seats)) { $got += ([string]$s.seat + ':' + [string]$s.sampled.gain.gainBits + ':' + [string]$s.exact.gainBits + ':' + [string]$s.exact.bestResponseGainBits) } }
      }
      $same = (($got.Count -gt 0) -and (($got -join ' ') -eq (@($c.seatBits) -join ' ')))
      if (-not $same) { $bad58++; $ev = $null; if ($r) { $ev = Run-Evidence $r 'mwcli --response (5.8 streams)' } else { $ev = Run-Evidence $t 'mwcli (training)' }
        Add-Check 'trained response' ('5.8 reference response ' + $c.name) 'failed' ('state sha256 ' + $hash + ' (expected ' + $c.stateSha256 + '); got ' + ($got -join ' ') + '; expected ' + (@($c.seatBits) -join ' ')) 'gate' $ev }
      $rows += [pscustomobject]@{ name = $c.name; streams = '5.8'; identical = $same; stateSha256 = $hash; seatBits = $got }
    }
    Check 'trained response' 'the 5.8 streams reproduce the 5.8 reference responses' ($bad58 -eq 0 -and $n58 -ge 4) ('' + ($n58 - $bad58) + ' of ' + $n58 + ' reference responses of the 5.8 release reproduced with {"randomStreams":"5.8"}')
  }
  $report.trainedResponse = $rows
}

Run-Section 'self-test 5.10' {
  # What 5.10 added to the trainer, tested by mwcli itself (see source\native\mwcli_selftest510.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st510'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest510', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest510.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.10' 'mwcli --selftest510 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest510')
  if (-not $ran) { return }
  $report.selftest510 = $doc
  $labels = @{ estimator = 'estimator 5.10 (self-test)'; training = 'training 5.10 (self-test)'; checkpoint = 'checkpoint 5.10 (self-test)'; limits = 'limits 5.10 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.10 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('estimator X1', 'estimator X2', 'estimator X3', 'estimator X4', 'estimator X5', 'estimator X6', 'estimator X7', 'estimator X8',
                'training D1', 'training D2', 'training R1', 'training R2', 'training R3', 'training R4', 'training R5', 'training R6',
                'checkpoint C1', 'checkpoint C2', 'checkpoint C3', 'limits L1', 'limits L2')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.10' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest510' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.10' 'every expected 5.10 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.10' 'the 5.10 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'estimator 5.10' {
  # The experimental estimator on this PC. Frozen batches (64 deals per update, per-deal action streams) are the mode
  # in which one training uses several threads; EIGHTMAX_THREAD_CHOICE=fixed puts every update on all the threads of
  # the run, so each thread count is really exercised. The state must be the one the Linux build of this release
  # wrote (validation\5.10\windows\estimator\reference.json): the estimator promises the same bytes on every platform.
  $dir = Join-Path $Root 'validation\5.10\windows\estimator'; $ref = Read-Json (Join-Path $dir 'reference.json')
  if (-not $ref) { Add-Check 'estimator 5.10' 'identical rbes state for every thread count' 'failed' 'validation\5.10\windows\estimator\reference.json is missing or unreadable'; return }
  $case = $ref.threads; $spec = Join-Path $dir ([string]$case.spec)
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $hashes = @(); $rows = @()
  foreach ($n in $counts) {
    $state = Join-Path $work ('rbes-threads-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
    $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
    $i = Parse-Json $r.out; $wall = $null; if ($i) { $wall = $i.wallSeconds }
    $rows += [pscustomobject]@{ threads = $n; mode = 'every update on all threads'; exit = $r.exit; wallSeconds = $wall; sha256 = $h }
  }
  $state = Join-Path $work 'rbes-threads-auto.state'; $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$logical, $state, [string]$case.memoryMiB) @{} 1800
  $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
  $i = Parse-Json $r.out; $wall = $null; $chosen = $null; if ($i) { $wall = $i.wallSeconds; if ($i.threadChoice) { $chosen = $i.threadChoice.selected } }
  $rows += [pscustomobject]@{ threads = $logical; mode = 'measured thread choice'; exit = $r.exit; wallSeconds = $wall; threadsChosen = $chosen; sha256 = $h }
  $distinct = @($hashes | Sort-Object -Unique)
  Check 'estimator 5.10' 'identical rbes state for every thread count' ($distinct.Count -eq 1 -and $distinct[0] -ne '') (($counts -join ', ') + ' threads and the measured choice: ' + $distinct.Count + ' distinct state(s)')
  Check 'estimator 5.10' 'rbes state equals the Linux build' ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256) ('' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  Add-Check 'estimator 5.10' 'rbes thread scaling on this PC' 'info' (($rows | ForEach-Object { '' + $_.threads + ' threads (' + $_.mode + '): ' + $_.wallSeconds + ' s' }) -join '; ')
  $report.rbesThreadScaling = $rows
  # CPU Only, Automatic, Hybrid and GPU-Preferred. The traversal of rbes runs on the CPU in every mode; what a mode
  # decides is where the showdowns of a batch are scored (the scheduler of the default trainer, unchanged). With an
  # NVIDIA GPU the last two modes open CUDA; without one they fall back to the CPU. The state must be the reference
  # state either way. The spec is the reference spec with a "device" field put in front (it has none).
  $text = [System.IO.File]::ReadAllText($spec); $mh = @(); $ml = @(); $modes = @()
  foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) {
    $ms = Join-Path $work ('rbes-mode-' + $mode + '.spec.json'); $state = Join-Path $work ('rbes-mode-' + $mode + '.state')
    $at = $text.IndexOf('{'); Write-Text $ms ($text.Substring(0, $at + 1) + '"device":"' + $mode + '",' + $text.Substring($at + 1))
    $r = Invoke-Exe $mwcli @($ms, [string]$case.updates, '4', $state, [string]$case.memoryMiB) @{} 1800
    $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
    $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
    $ml += ('' + $mode + ': ' + $decision + ' (CUDA opened: ' + $opened + ')'); $modes += [pscustomobject]@{ mode = $mode; exit = $r.exit; sha256 = $h; decision = $decision; cudaOpened = $opened }
  }
  $md = @($mh | Sort-Object -Unique)
  Check 'estimator 5.10' 'rbes: every processing mode writes the same state' ($md.Count -eq 1 -and $md[0] -eq [string]$case.stateSha256) ('cpu, auto, hybrid, gpu: ' + $md.Count + ' distinct state(s); ' + $md[0] + ' (expected ' + $case.stateSha256 + ')')
  Add-Check 'estimator 5.10' 'rbes processing modes on this PC' 'info' ($ml -join '; ')
  $report.rbesProcessingModes = $modes
  # the exact check of the estimator on a table trained by this program on this PC
  $x = $ref.exactCheck; $xs = Join-Path $dir ([string]$x.spec)
  $r = Invoke-Exe $mwcli @('--estimator-check', $xs, [string]$x.updates, [string]$x.deals) @{} 1800
  $d = Parse-Json $r.out
  $okx = ($r.exit -eq 0 -and $null -ne $d -and [bool]$d.passed -and [double]$d.largestDifferenceOverScale -le 1e-11 -and [long]$d.entriesCompared -gt 0)
  $dx = 'exit ' + $r.exit; if ($d) { $dx += '; ' + $d.deals + ' deals, ' + $d.traversalOutcomesEnumerated + ' traversal outcomes enumerated, ' + $d.entriesCompared + ' table entries compared; largest difference / scale ' + $d.largestDifferenceOverScale + ' (tolerance 1e-11); production against reference walk ' + $d.largestProductionReferenceDifferenceOverScale } else { $dx += '; ' + $r.err.Trim() }
  Check 'estimator 5.10' 'exact check of the estimator on a table trained on this PC' $okx $dx '' (Run-Evidence $r 'mwcli --estimator-check')
  # deals per second of both trainers (information: this PC's numbers, one thread and all threads)
  $lines = @(); $tp = @()
  foreach ($t in @($ref.throughput)) {
    foreach ($arm in @('default', 'rbes')) {
      $sf = Join-Path $dir ([string]$t.($arm + 'Spec')); $st = Join-Path $work ('tp-' + $arm + '.state'); $upd = [string]$t.($arm + 'Updates')
      foreach ($n in @(1, $logical)) {
        $r = Invoke-Exe $mwcli @($sf, $upd, [string]$n, $st, '2048') @{} 1800; $i = Parse-Json $r.out
        if ($r.exit -eq 0 -and $i -and [double]$i.wallSeconds -gt 0) {
          $rate = [math]::Round([double]$i.trainingDeals / [double]$i.wallSeconds); $lines += ('' + $t.name + ', ' + $arm + ', ' + $n + ' thread(s) offered: ' + $rate + ' sampled deals per second (' + $i.rows + ' rows)')
          $tp += [pscustomobject]@{ fixture = [string]$t.name; trainer = $arm; threadsOffered = $n; deals = $i.trainingDeals; wallSeconds = $i.wallSeconds; dealsPerSecond = $rate; rows = $i.rows; tableMiB = $i.tableMiB; processPeakRssMiB = $i.processPeakRssMiB }
        } else { $lines += ('' + $t.name + ', ' + $arm + ', ' + $n + ' thread(s): exit ' + $r.exit) }
      }
    }
  }
  Add-Check 'estimator 5.10' 'default and rbes training throughput on this PC' 'info' ($lines -join '; ')
  $report.estimatorThroughput = $tp
}

Run-Section 'self-test 5.11' {
  # What 5.11 added to the trainer, tested by mwcli itself (see source\native\mwcli_selftest511.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st511'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest511', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest511.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.11' 'mwcli --selftest511 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest511')
  if (-not $ran) { return }
  $report.selftest511 = $doc
  $labels = @{ streams = 'streams 5.11 (self-test)'; training = 'training 5.11 (self-test)'; checkpoint = 'checkpoint 5.11 (self-test)'; limits = 'limits 5.11 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.11 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('streams G1', 'streams G2', 'streams G3', 'streams A1', 'streams A2', 'streams N1', 'streams L1', 'streams U1', 'streams U2',
                'training D1', 'training W1', 'training W2', 'training W3', 'training W4', 'training W5', 'training W6', 'training W7', 'training W8',
                'checkpoint C1', 'checkpoint C2', 'checkpoint C3', 'limits L1', 'limits L2', 'limits L3', 'limits L4', 'limits L5')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.11' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest511' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.11' 'every expected 5.11 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.11' 'the 5.11 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'streams 5.11' {
  # The counter-based training streams on this PC. Frozen batches (64 deals per update) are the mode in which one
  # training uses several threads; EIGHTMAX_THREAD_CHOICE=fixed puts every update on all the threads of the run, so
  # each thread count is really exercised. Every number of a philox64 training is a function of its address (seed,
  # update, deal, purpose), so the state must be the one the Linux build of this release wrote
  # (validation\5.11\windows\streams\reference.json), whatever the thread count, the processor or the operating system.
  $dir = Join-Path $Root 'validation\5.11\windows\streams'; $ref = Read-Json (Join-Path $dir 'reference.json')
  if (-not $ref) { Add-Check 'streams 5.11' 'identical philox64 state for every thread count' 'failed' 'validation\5.11\windows\streams\reference.json is missing or unreadable'; return }
  $case = $ref.threads; $spec = Join-Path $dir ([string]$case.spec)
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $hashes = @(); $rows = @()
  foreach ($n in $counts) {
    $state = Join-Path $work ('wide-threads-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
    $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
    $i = Parse-Json $r.out; $wall = $null; if ($i) { $wall = $i.wallSeconds }
    $rows += [pscustomobject]@{ threads = $n; mode = 'every update on all threads'; exit = $r.exit; wallSeconds = $wall; sha256 = $h }
  }
  $state = Join-Path $work 'wide-threads-auto.state'; $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$logical, $state, [string]$case.memoryMiB) @{} 1800
  $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
  $i = Parse-Json $r.out; $wall = $null; $chosen = $null; $named = ''; if ($i) { $wall = $i.wallSeconds; $named = [string]$i.trainingStreams; if ($i.threadChoice) { $chosen = $i.threadChoice.selected } }
  $rows += [pscustomobject]@{ threads = $logical; mode = 'measured thread choice'; exit = $r.exit; wallSeconds = $wall; threadsChosen = $chosen; sha256 = $h }
  $distinct = @($hashes | Sort-Object -Unique)
  Check 'streams 5.11' 'identical philox64 state for every thread count' ($distinct.Count -eq 1 -and $distinct[0] -ne '' -and $named -eq [string]$ref.algorithm) (($counts -join ', ') + ' threads and the measured choice: ' + $distinct.Count + ' distinct state(s); streams named by the program: ' + $named)
  Check 'streams 5.11' 'philox64 state equals the Linux build' ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256) ('' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  Add-Check 'streams 5.11' 'philox64 thread scaling on this PC' 'info' (($rows | ForEach-Object { '' + $_.threads + ' threads (' + $_.mode + '): ' + $_.wallSeconds + ' s' }) -join '; ')
  $report.wideThreadScaling = $rows
  # CPU Only, Automatic, Hybrid and GPU-Preferred. The traversal runs on the CPU in every mode; what a mode decides is
  # where the showdowns of a batch are scored. With an NVIDIA GPU the last two modes open CUDA; without one they fall
  # back to the CPU. The state must be the reference state either way. The spec is the reference spec with a "device"
  # field put in front (the fixture's own "device" is removed by make_reference511.py).
  $text = [System.IO.File]::ReadAllText($spec); $mh = @(); $ml = @(); $modes = @()
  foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) {
    $ms = Join-Path $work ('wide-mode-' + $mode + '.spec.json'); $state = Join-Path $work ('wide-mode-' + $mode + '.state')
    $at = $text.IndexOf('{'); Write-Text $ms ($text.Substring(0, $at + 1) + '"device":"' + $mode + '",' + $text.Substring($at + 1))
    $r = Invoke-Exe $mwcli @($ms, [string]$case.updates, '4', $state, [string]$case.memoryMiB) @{} 1800
    $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
    $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
    $ml += ('' + $mode + ': ' + $decision + ' (CUDA opened: ' + $opened + ')'); $modes += [pscustomobject]@{ mode = $mode; exit = $r.exit; sha256 = $h; decision = $decision; cudaOpened = $opened }
  }
  $md = @($mh | Sort-Object -Unique)
  Check 'streams 5.11' 'philox64: every processing mode writes the same state' ($md.Count -eq 1 -and $md[0] -eq [string]$case.stateSha256) ('cpu, auto, hybrid, gpu: ' + $md.Count + ' distinct state(s); ' + $md[0] + ' (expected ' + $case.stateSha256 + ')')
  Add-Check 'streams 5.11' 'philox64 processing modes on this PC' 'info' ($ml -join '; ')
  $report.wideProcessingModes = $modes
  # deals per second with both kinds of streams (information: this PC's numbers, one thread and all threads)
  $lines = @(); $tp = @()
  foreach ($t in @($ref.throughput)) {
    foreach ($arm in @('streams510', 'philox64')) {
      $sf = Join-Path $dir ([string]$t.($arm + 'Spec')); $st = Join-Path $work ('tp511-' + $arm + '.state'); $upd = [string]$t.updates
      foreach ($n in @(1, $logical)) {
        if ($n -gt 1 -and -not [bool]$t.batch) { continue }
        $r = Invoke-Exe $mwcli @($sf, $upd, [string]$n, $st, '2048') @{} 1800; $i = Parse-Json $r.out
        if ($r.exit -eq 0 -and $i -and [double]$i.wallSeconds -gt 0) {
          $rate = [math]::Round([double]$i.trainingDeals / [double]$i.wallSeconds); $lines += ('' + $t.name + ', ' + $arm + ', ' + $n + ' thread(s) offered: ' + $rate + ' sampled deals per second')
          $tp += [pscustomobject]@{ fixture = [string]$t.name; streams = $arm; threadsOffered = $n; deals = $i.trainingDeals; wallSeconds = $i.wallSeconds; dealsPerSecond = $rate; rows = $i.rows; processPeakRssMiB = $i.processPeakRssMiB }
        } else { $lines += ('' + $t.name + ', ' + $arm + ', ' + $n + ' thread(s): exit ' + $r.exit) }
      }
    }
  }
  Add-Check 'streams 5.11' 'training throughput with the 5.10 streams and with philox64 on this PC' 'info' ($lines -join '; ')
  $report.streamsThroughput = $tp
}

Run-Section 'self-test 5.12' {
  # What 5.12 added (the six-handed study fixtures), tested by mwcli itself (see source\native\mwcli_selftest512.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st512'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest512', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest512.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.12' 'mwcli --selftest512 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest512')
  if (-not $ran) { return }
  $report.selftest512 = $doc
  $labels = @{ fixtures = 'fixtures 5.12 (self-test)'; training = 'training 5.12 (self-test)'; study = 'study 5.12 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.12 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('fixtures F1', 'fixtures F2', 'fixtures F3', 'training T1', 'training T2', 'training T3', 'study S1', 'study S2')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.12' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest512' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.12' 'every expected 5.12 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.12' 'the 5.12 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'table 5.12' {
  # 6-max on this PC. Reference values were written by the Linux build of this release
  # (validation\5.12\windows\sixmax\reference.json, made by validation\5.12\make_reference512.py).
  $dir = Join-Path $Root 'validation\5.12\windows\sixmax'; $ref = Read-Json (Join-Path $dir 'reference.json')
  if (-not $ref) { Add-Check 'table 5.12' 'the interface file carries the 6-max library, the switch and the six 6-max studies' 'failed' 'validation\5.12\windows\sixmax\reference.json is missing or unreadable'; return }
  # ---- the interface: a text check. What the page DRAWS is not tested here (see WINDOWS-TESTS-5.12.md, section 4).
  $names = @('EM.CHARTS', 'EM.CHARTS6', 'EM.DEEP_LIB', 'EM.DEEP_LIB6')
  function Lib-Line([string]$text, [string]$name) { $m = [regex]::Match($text, [regex]::Escape($name) + ' = \{[^\n]+\};'); if ($m.Success) { return $m.Value }; return '' }
  function Sha256-Text([string]$t) { $sha = [System.Security.Cryptography.SHA256]::Create(); try { return (($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($t)) | ForEach-Object { $_.ToString('x2') }) -join '') } finally { $sha.Dispose() } }
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''
  if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  $missing = @(); foreach ($needle in @('id="table-size"', 'data-table="6"', 'data-table="8"', 'id="table-label"', 'EM.CHARTS6 = ', 'EM.DEEP_LIB6 = ', 'function setTable(')) { if (-not $page.Contains($needle)) { $missing += $needle } }
  foreach ($id in @($ref.fixtures6max)) { if (-not $page.Contains('"id":"' + [string]$id + '"')) { $missing += ('study ' + $id) } }
  Check 'table 5.12' 'the interface file carries the 6-max library, the switch and the six 6-max studies' ($page.Length -gt 0 -and $missing.Count -eq 0) ('EightMax-Offline.html, ' + $page.Length + ' characters; missing: ' + $missing.Count + ' ' + ($missing -join ', '))
  $fileHash = @{}; $bad = @()
  foreach ($n in $names) { $line = Lib-Line $page $n; $h = ''; if ($line) { $h = Sha256-Text $line }; $fileHash[$n] = $h; if ($h -ne [string]$ref.library.$n.sha256) { $bad += ($n + ': ' + $h + ' instead of ' + $ref.library.$n.sha256) } }
  Check 'table 5.12' 'the library lines of the interface file are the lines of the Linux build' ($bad.Count -eq 0) ('8-max and 6-max, push/fold and 15-100 BB: ' + ($names.Count - $bad.Count) + ' of ' + $names.Count + ' lines identical' + $(if ($bad.Count) { '; ' + ($bad -join '; ') } else { '' }))
  # the page the desktop host serves (the interface is compiled into EightMax.exe)
  $proc = $null; $port = Get-Random -Minimum 20000 -Maximum 45000; $base = 'http://127.0.0.1:' + $port
  try {
    $proc = Start-Child $hostExe @('--no-browser', ('--port=' + $port))
    $info = $null; $tries = 0
    while (-not $info -and $tries -lt 150 -and -not $proc.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($base + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
    if (-not $info) { Add-Check 'table 5.12' 'EightMax.exe serves the same library and the switch' 'failed' ('no answer on ' + $base + ' (host exited: ' + $proc.HasExited + ')') }
    else {
      $served = Http-Get ($base + '/') 30000; $body = [string]$served.body; $sb = @()
      foreach ($n in $names) { $line = Lib-Line $body $n; $h = ''; if ($line) { $h = Sha256-Text $line }; if ($h -ne [string]$ref.library.$n.sha256) { $sb += ($n + ': ' + $h) } }
      foreach ($needle in @('id="table-size"', 'data-table="6"', 'function setTable(')) { if (-not $body.Contains($needle)) { $sb += ('missing ' + $needle) } }
      Check 'table 5.12' 'EightMax.exe serves the same library and the switch' ($served.status -eq 200 -and $sb.Count -eq 0 -and $info.version -eq $Release -and $body.Contains([string]$report.build)) ('status ' + $served.status + ', ' + $body.Length + ' characters, version ' + $info.version + '; differences: ' + $sb.Count + ' ' + ($sb -join '; '))
    }
  } finally { Stop-Child $proc }
  # ---- six-handed training on this PC: every thread count, the state of the Linux build
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $rows = @(); $sameAll = $true; $refAll = $true; $lines = @(); $named = ''
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $hashes = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('six-' + $case.name + '-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
      $i = Parse-Json $r.out; $wall = $null; if ($i) { $wall = $i.wallSeconds; $named = [string]$i.trainingStreams }
      $rows += [pscustomobject]@{ fixture = [string]$case.name; threads = $n; mode = 'every update on all threads'; exit = $r.exit; wallSeconds = $wall; sha256 = $h }
    }
    $state = Join-Path $work ('six-' + $case.name + '-auto.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$logical, $state, [string]$case.memoryMiB) @{} 1800
    $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
    $i = Parse-Json $r.out; $wall = $null; $chosen = $null; if ($i) { $wall = $i.wallSeconds; if ($i.threadChoice) { $chosen = $i.threadChoice.selected } }
    $rows += [pscustomobject]@{ fixture = [string]$case.name; threads = $logical; mode = 'measured thread choice'; exit = $r.exit; wallSeconds = $wall; threadsChosen = $chosen; sha256 = $h }
    $distinct = @($hashes | Sort-Object -Unique)
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -ne '')) { $sameAll = $false }
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256)) { $refAll = $false }
    $lines += ('' + $case.name + ': ' + $distinct.Count + ' distinct state(s), ' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  }
  Check 'table 5.12' 'identical 6-max state for every thread count' ($sameAll -and $named -eq [string]$ref.algorithm) (($counts -join ', ') + ' threads and the measured choice; ' + ($lines -join '; ') + '; streams named by the program: ' + $named)
  Check 'table 5.12' '6-max state equals the Linux build' $refAll ($lines -join '; ')
  Add-Check 'table 5.12' '6-max thread scaling on this PC' 'info' (($rows | ForEach-Object { '' + $_.fixture + ' ' + $_.threads + ' threads (' + $_.mode + '): ' + $_.wallSeconds + ' s' }) -join '; ')
  $report.sixMaxThreadScaling = $rows
  # CPU Only, Automatic, Hybrid and GPU-Preferred. With an NVIDIA GPU the last two modes open CUDA and score the
  # showdowns of a batch there; without one they fall back to the CPU. The state must be the reference state either way.
  $modesOk = $true; $ml = @(); $modes = @()
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $text = [System.IO.File]::ReadAllText($spec); $mh = @()
    foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) {
      $ms = Join-Path $work ('six-mode-' + $mode + '.spec.json'); $state = Join-Path $work ('six-mode-' + $mode + '.state')
      $at = $text.IndexOf('{'); Write-Text $ms ($text.Substring(0, $at + 1) + '"device":"' + $mode + '",' + $text.Substring($at + 1))
      $r = Invoke-Exe $mwcli @($ms, [string]$case.updates, '4', $state, [string]$case.memoryMiB) @{} 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
      $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
      $ml += ('' + $case.name + ' ' + $mode + ': ' + $decision + ' (CUDA opened: ' + $opened + ')'); $modes += [pscustomobject]@{ fixture = [string]$case.name; mode = $mode; exit = $r.exit; sha256 = $h; decision = $decision; cudaOpened = $opened }
    }
    $md = @($mh | Sort-Object -Unique)
    if (-not ($md.Count -eq 1 -and $md[0] -eq [string]$case.stateSha256)) { $modesOk = $false; $ml += ('' + $case.name + ': ' + $md.Count + ' distinct state(s), ' + $md[0] + ' (expected ' + $case.stateSha256 + ')') }
  }
  Check 'table 5.12' '6-max: every processing mode writes the same state' $modesOk ('cpu, auto, hybrid, gpu on ' + @($ref.cases).Count + ' six-handed studies: ' + $(if ($modesOk) { 'one state each, the state of the Linux build' } else { 'NOT one state' }))
  Add-Check 'table 5.12' '6-max processing modes on this PC' 'info' ($ml -join '; ')
  $report.sixMaxProcessingModes = $modes
  # deals per second on the three large 6-max fixtures, both kinds of streams (information: this PC's numbers)
  $tl = @(); $tp = @()
  foreach ($t in @($ref.throughput)) {
    foreach ($arm in @('streams510', 'philox64')) {
      $sf = Join-Path $dir ([string]$t.($arm + 'Spec')); $st = Join-Path $work ('tp512-' + $arm + '.state'); $upd = [string]$t.updates
      foreach ($n in @(1, $logical)) {
        $r = Invoke-Exe $mwcli @($sf, $upd, [string]$n, $st, '2048') @{} 1800; $i = Parse-Json $r.out
        if ($r.exit -eq 0 -and $i -and [double]$i.wallSeconds -gt 0) {
          $rate = [math]::Round([double]$i.trainingDeals / [double]$i.wallSeconds); $tl += ('' + $t.name + ', ' + $arm + ', ' + $n + ' thread(s) offered: ' + $rate + ' sampled deals per second')
          $tp += [pscustomobject]@{ fixture = [string]$t.name; streams = $arm; threadsOffered = $n; deals = $i.trainingDeals; wallSeconds = $i.wallSeconds; dealsPerSecond = $rate; rows = $i.rows; processPeakRssMiB = $i.processPeakRssMiB }
        } else { $tl += ('' + $t.name + ', ' + $arm + ', ' + $n + ' thread(s): exit ' + $r.exit) }
      }
    }
  }
  Add-Check 'table 5.12' '6-max training throughput on this PC' 'info' ($tl -join '; ')
  $report.sixMaxThroughput = $tp
}

Run-Section 'self-test 5.13' {
  # What 5.13 added (satellites), tested by mwcli itself (see source\native\mwcli_selftest513.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st513'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest513', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest513.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.13' 'mwcli --selftest513 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest513')
  if (-not $ran) { return }
  $report.selftest513 = $doc
  $labels = @{ model = 'model 5.13 (self-test)'; fixtures = 'fixtures 5.13 (self-test)'; training = 'training 5.13 (self-test)'; closed = 'closed 5.13 (self-test)'; checkpoint = 'checkpoint 5.13 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.13 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('model M1', 'model M2', 'model M3', 'model M4', 'model M5', 'fixtures F1', 'fixtures F2', 'training T1', 'training T2', 'training T3', 'closed K1', 'closed K2', 'closed K3', 'checkpoint C1')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.13' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest513' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.13' 'every expected 5.13 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.13' 'the 5.13 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'satellite 5.13' {
  # Satellites on this PC. Reference values were written by the Linux build of this release
  # (validation\5.13\windows\satellite\reference.json, made by validation\5.13\make_reference513.py).
  $dir = Join-Path $Root 'validation\5.13\windows\satellite'; $ref = Read-Json (Join-Path $dir 'reference.json')
  if (-not $ref) { Add-Check 'satellite 5.13' 'mwcli --satfield prints the bits of the Linux build' 'failed' 'validation\5.13\windows\satellite\reference.json is missing or unreadable'; return }
  # the payoff model uses no library exponential: every platform must print the same 17 digits
  $bad = @(); $n = 0
  foreach ($v in @($ref.values)) {
    $r = Invoke-Exe $mwcli @('--satfield', (Join-Path $dir ([string]$v.request))) @{} 600; $doc = Parse-Json $r.out
    if ($r.exit -ne 0 -or -not $doc) { $bad += ('' + $v.request + ': exit ' + $r.exit); continue }
    $got = @($doc.bits); $want = @($v.bits)   # the program prints the bit patterns itself: no decimal is parsed here
    for ($i = 0; $i -lt $want.Count; $i++) { $n++; $hex = ''; if ($i -lt $got.Count) { $hex = [string]$got[$i] }; if ($hex -ne [string]$want[$i]) { $bad += ('' + $v.request + ' value ' + $i + ': ' + $hex + ' instead of ' + $want[$i]) } }
  }
  Check 'satellite 5.13' 'mwcli --satfield prints the bits of the Linux build' ($bad.Count -eq 0 -and $n -gt 0) ('' + ($n - $bad.Count) + ' of ' + $n + ' values identical in three fields (4, 121 and 2,000 players at other tables)' + $(if ($bad.Count) { '; ' + ($bad -join '; ') } else { '' }))
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''
  if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  $missing = @(); foreach ($needle in @('id="sat-card"', 'function satelliteField(', 'satfield-5.13-v1', 'value="satfield"', '"id":"sat5-bubble-bb-call"', '"id":"satfield-bb-call"', '"id":"known-sat-akq-river"', '"id":"sat3-fold-aces"')) { if (-not $page.Contains($needle)) { $missing += $needle } }
  Check 'satellite 5.13' 'the interface file carries the satellite card and the satellite fixtures' ($page.Length -gt 0 -and $missing.Count -eq 0) ('EightMax-Offline.html, ' + $page.Length + ' characters; missing: ' + $missing.Count + ' ' + ($missing -join ', '))
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $sameAll = $true; $refAll = $true; $lines = @(); $times = @(); $modelNamed = $true
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $hashes = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('sat-' + $case.name + '-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
      $i = Parse-Json $r.out; if ($i) { $times += ('' + $case.name + ' ' + $n + ' threads: ' + $i.wallSeconds + ' s'); if ([string]$case.payoffModel -ne '' -and [string]$i.payoffModel -ne [string]$case.payoffModel) { $modelNamed = $false } }
    }
    $distinct = @($hashes | Sort-Object -Unique)
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -ne '')) { $sameAll = $false }
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256)) { $refAll = $false }
    $lines += ('' + $case.name + ': ' + $distinct.Count + ' distinct state(s), ' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  }
  Check 'satellite 5.13' 'identical satellite state for every thread count' ($sameAll -and $modelNamed) (($counts -join ', ') + ' threads; ' + ($lines -join '; ') + '; payoff model named by the program: ' + $modelNamed)
  Check 'satellite 5.13' 'satellite state equals the Linux build' $refAll ($lines -join '; ')
  $modesOk = $true; $ml = @()
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $text = [System.IO.File]::ReadAllText($spec); $mh = @()
    foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) {
      $ms = Join-Path $work ('sat-mode-' + $mode + '.spec.json'); $state = Join-Path $work ('sat-mode-' + $mode + '.state')
      $at = $text.IndexOf('{'); Write-Text $ms ($text.Substring(0, $at + 1) + '"device":"' + $mode + '",' + $text.Substring($at + 1))
      $r = Invoke-Exe $mwcli @($ms, [string]$case.updates, '4', $state, [string]$case.memoryMiB) @{} 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
      $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
      $ml += ('' + $case.name + ' ' + $mode + ': ' + $decision + ' (CUDA opened: ' + $opened + ')')
    }
    $md = @($mh | Sort-Object -Unique)
    if (-not ($md.Count -eq 1 -and $md[0] -eq [string]$case.stateSha256)) { $modesOk = $false; $ml += ('' + $case.name + ': ' + $md.Count + ' distinct state(s), ' + $md[0] + ' (expected ' + $case.stateSha256 + ')') }
  }
  Check 'satellite 5.13' 'satellite: every processing mode writes the same state' $modesOk ('cpu, auto, hybrid, gpu on ' + @($ref.cases).Count + ' satellite studies: ' + $(if ($modesOk) { 'one state each, the state of the Linux build' } else { 'NOT one state' }))
  Add-Check 'satellite 5.13' 'satellite processing modes and times on this PC' 'info' (($ml + $times) -join '; ')
}

Run-Section 'self-test 5.14' {
  # What 5.14 added (pruning; the merge of frozen batches), tested by mwcli itself (see source\native\mwcli_selftest514.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st514'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest514', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest514.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.14' 'mwcli --selftest514 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest514')
  if (-not $ran) { return }
  $report.selftest514 = $doc
  $labels = @{ pruning = 'pruning 5.14 (self-test)'; merge = 'merge 5.14 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.14 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('pruning P1', 'pruning P2', 'pruning P3', 'pruning P4', 'pruning P5', 'pruning P6', 'merge G1')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.14' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest514' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.14' 'every expected 5.14 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.14' 'the 5.14 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'equal time 5.14' {
  # eqtime.exe: the equal-training-time tool of 5.14 (source\tools\eqtime514.cpp), built from the same engine object
  # as mwcli.exe. The quick trials below are trials of the tool on this PC and never results; what they must show is
  # that the tool runs to its end here and that its equal-deals check reproduces the values of the Linux build.
  $eqtime = Join-Path $Root 'eqtime.exe'
  if (-not (Test-Path -LiteralPath $eqtime)) { Add-Check 'equal time 5.14' 'eqtime.exe is present and names this build' 'failed' 'eqtime.exe is missing from the release folder'; return }
  $b = Invoke-Exe $eqtime @('--build-id') @{} 60; $want = 'EightMaxBuild=' + [string]$report.build
  Check 'equal time 5.14' 'eqtime.exe is present and names this build' ($b.exit -eq 0 -and $b.out.Trim() -eq $want) ('exit ' + $b.exit + ': ' + $b.out.Trim() + ' (expected ' + $want + ')')
  foreach ($part in @('pruning', 'threads')) {
    $out = Join-Path $work ('eqtime-' + $part); $name = 'eqtime quick trial of the ' + $part + ' experiment'
    $r = Invoke-Exe $eqtime @($part, '--quick', '--jobs', '2', '--out', $out) @{} 1800
    $doc = Read-Json (Join-Path $out 'summary.json'); $ok = $false; $detail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s'
    if ($doc) {
      $ok = ($r.exit -eq 0 -and [bool]$doc.quick -and [int]$doc.errors -eq 0 -and [int]$doc.rows -gt 0 -and [bool]$doc.equalDealsCheck.passed -and [int]$doc.equalDealsCheck.compared -gt 0 -and [string]$doc.engineBuild -eq [string]$report.build)
      $detail += '; rows ' + $doc.rows + ', errors ' + $doc.errors + '; equal-deals check: ' + $doc.equalDealsCheck.identical + ' of ' + $doc.equalDealsCheck.compared + ' values identical to the Linux build ' + [string]$doc.equalDealsCheck.differing + '; engine build ' + $doc.engineBuild
    } else { $detail += '; no readable summary.json: ' + (Clip $r.err.Trim() 600) }
    Check 'equal time 5.14' $name $ok $detail '' (Run-Evidence $r ('eqtime ' + $part + ' --quick'))
  }
  $out = Join-Path $work 'eqtime-scaling'; $r = Invoke-Exe $eqtime @('scaling', '--quick', '--out', $out) @{} 1800; $table = ''
  $file = Join-Path $out 'scaling.txt'; if (Test-Path -LiteralPath $file) { $table = [System.IO.File]::ReadAllText($file) }
  Add-Check 'equal time 5.14' 'thread scaling of frozen batches on this PC (quick)' 'info' ('exit ' + $r.exit + ', ' + $r.seconds + ' s; half a second a run, up to four threads: a first look, not a measurement. ' + (Clip ($table -replace "`r", '' -replace "`n", ' | ') 3500))
}

Run-Section 'self-test 5.15' {
  # What 5.15 added (bounties and future hands: the payoff model tour-5.15-v1), tested by mwcli itself (see source\native\mwcli_selftest515.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st515'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest515', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest515.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.15' 'mwcli --selftest515 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest515')
  if (-not $ran) { return }
  $report.selftest515 = $doc
  $labels = @{ model = 'model 5.15 (self-test)'; training = 'training 5.15 (self-test)'; checkpoint = 'checkpoint 5.15 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.15 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('model M1', 'model M2', 'model M3', 'model M4', 'model M5', 'training T1', 'training T2', 'training T3', 'training T4', 'checkpoint C1', 'checkpoint C2', 'checkpoint C3')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.15' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest515' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.15' 'every expected 5.15 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.15' 'the 5.15 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'tournament 5.15' {
  # The payoff model tour-5.15-v1 (bounties, future hands) on this PC. Reference values were written by the Linux
  # build of this release (validation\5.15\windows\tournament\reference.json, made by validation\5.15\make_reference515.py).
  $dir = Join-Path $Root 'validation\5.15\windows\tournament'; $ref = Read-Json (Join-Path $dir 'reference.json')
  if (-not $ref) { Add-Check 'tournament 5.15' 'mwcli --tour515 prints the bits of the Linux build' 'failed' 'validation\5.15\windows\tournament\reference.json is missing or unreadable'; return }
  # the model uses additions, multiplications, divisions and square roots only: every platform must print the same bits
  $bad = @(); $n = 0
  foreach ($v in @($ref.values)) {
    $r = Invoke-Exe $mwcli @('--tour515', (Join-Path $dir ([string]$v.request))) @{} 600; $doc = Parse-Json $r.out
    if ($r.exit -ne 0 -or -not $doc) { $bad += ('' + $v.request + ': exit ' + $r.exit); continue }
    $got = @(); foreach ($o in @($doc.outcomes)) { $got += @($o.bits) }; $want = @($v.bits)   # the program prints the bit patterns itself: no decimal is parsed here
    for ($i = 0; $i -lt $want.Count; $i++) { $n++; $hex = ''; if ($i -lt $got.Count) { $hex = [string]$got[$i] }; if ($hex -ne [string]$want[$i]) { $bad += ('' + $v.request + ' value ' + $i + ': ' + $hex + ' instead of ' + $want[$i]) } }
  }
  Check 'tournament 5.15' 'mwcli --tour515 prints the bits of the Linux build' ($bad.Count -eq 0 -and $n -gt 0) ('' + ($n - $bad.Count) + ' of ' + $n + ' values identical in four requests (bounties with players at other tables; bounties with one future hand; two future hands; a folded seat that plays the next hand)' + $(if ($bad.Count) { '; ' + ($bad -join '; ') } else { '' }))
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''
  if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  $missing = @(); foreach ($needle in @('function tour515(', 'tour-5.15-v1', 'id="rv-bounty"', 'id="rv-fgsHands"', 'data-pfc-fgs=', '"id":"pko6-bb-call"', '"id":"pko6-bb-call-small"', '"id":"fgs4-bubble-bb-call"', '"id":"fgs4-bubble-bb-call-small"')) { if (-not $page.Contains($needle)) { $missing += $needle } }
  Check 'tournament 5.15' 'the interface file carries the payoff model and the new fixtures' ($page.Length -gt 0 -and $missing.Count -eq 0) ('EightMax-Offline.html, ' + $page.Length + ' characters; missing: ' + $missing.Count + ' ' + ($missing -join ', '))
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $sameAll = $true; $refAll = $true; $lines = @(); $times = @(); $modelNamed = $true
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $hashes = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('tour-' + $case.name + '-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
      $i = Parse-Json $r.out; if ($i) { $times += ('' + $case.name + ' ' + $n + ' threads: ' + $i.wallSeconds + ' s'); if ([string]$case.payoffModel -ne '' -and [string]$i.payoffModel -ne [string]$case.payoffModel) { $modelNamed = $false } }
    }
    $distinct = @($hashes | Sort-Object -Unique)
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -ne '')) { $sameAll = $false }
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256)) { $refAll = $false }
    $lines += ('' + $case.name + ': ' + $distinct.Count + ' distinct state(s), ' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  }
  Check 'tournament 5.15' 'identical tournament state for every thread count' ($sameAll -and $modelNamed) (($counts -join ', ') + ' threads; ' + ($lines -join '; ') + '; payoff model named by the program: ' + $modelNamed)
  Check 'tournament 5.15' 'tournament state equals the Linux build' $refAll ($lines -join '; ')
  $modesOk = $true; $ml = @()
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $text = [System.IO.File]::ReadAllText($spec); $mh = @()
    foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) {
      $ms = Join-Path $work ('tour-mode-' + $mode + '.spec.json'); $state = Join-Path $work ('tour-mode-' + $mode + '.state')
      $at = $text.IndexOf('{'); Write-Text $ms ($text.Substring(0, $at + 1) + '"device":"' + $mode + '",' + $text.Substring($at + 1))
      $r = Invoke-Exe $mwcli @($ms, [string]$case.updates, '4', $state, [string]$case.memoryMiB) @{} 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
      $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
      $ml += ('' + $case.name + ' ' + $mode + ': ' + $decision + ' (CUDA opened: ' + $opened + ')')
    }
    $md = @($mh | Sort-Object -Unique)
    if (-not ($md.Count -eq 1 -and $md[0] -eq [string]$case.stateSha256)) { $modesOk = $false; $ml += ('' + $case.name + ': ' + $md.Count + ' distinct state(s), ' + $md[0] + ' (expected ' + $case.stateSha256 + ')') }
  }
  Check 'tournament 5.15' 'tournament: every processing mode writes the same state' $modesOk ('cpu, auto, hybrid, gpu on ' + @($ref.cases).Count + ' studies under tour-5.15-v1: ' + $(if ($modesOk) { 'one state each, the state of the Linux build' } else { 'NOT one state' }))
  Add-Check 'tournament 5.15' 'tournament processing modes and times on this PC' 'info' (($ml + $times) -join '; ')
}

Run-Section 'self-test 5.16' {
  # What 5.16 added (the Ranked hand grouping ranked-5.16-v1), tested by mwcli itself (see source\native\mwcli_selftest516.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st516'; $studies = Join-Path $Root 'studies'
  $r = Invoke-Exe $mwcli @('--selftest516', $studies, $dir, 'all') @{} 3600
  $reportFile = Join-Path $dir 'selftest516.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.16' 'mwcli --selftest516 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest516')
  if (-not $ran) { return }
  $report.selftest516 = $doc
  $labels = @{ training = 'training 5.16 (self-test)'; checkpoint = 'checkpoint 5.16 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.16 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('training T1', 'training T2', 'training T3', 'checkpoint C1', 'checkpoint C2', 'checkpoint C3')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.16' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest516' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.16' 'every expected 5.16 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.16' 'the 5.16 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'grouping 5.16' {
  # The Ranked hand grouping ranked-5.16-v1 on this PC. Reference states were written by the Linux build of this
  # release (validation\5.16\windows\grouping\reference.json, made by validation\5.16\make_reference516.py).
  $dir = Join-Path $Root 'validation\5.16\windows\grouping'; $ref = Read-Json (Join-Path $dir 'reference.json')
  if (-not $ref) { Add-Check 'grouping 5.16' 'Ranked state equals the Linux build' 'failed' 'validation\5.16\windows\grouping\reference.json is missing or unreadable'; return }
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''
  if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  $missing = @(); foreach ($needle in @('ranked-5.16-v1', 'function rankedGroup(', "['ranked','Ranked (5.16)']", 'Ranked grouping needs a study that starts on the flop, turn or river')) { if (-not $page.Contains($needle)) { $missing += $needle } }
  Check 'grouping 5.16' 'the interface file offers the Ranked grouping' ($page.Length -gt 0 -and $missing.Count -eq 0) ('EightMax-Offline.html, ' + $page.Length + ' characters; missing: ' + $missing.Count + ' ' + ($missing -join ', '))
  $counts = @(@(1, 2, 4, 8, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique); $sameAll = $true; $refAll = $true; $lines = @(); $times = @(); $modelNamed = $true
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $hashes = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('rank-' + $case.name + '-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, [string]$case.memoryMiB) @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
      $i = Parse-Json $r.out; if ($i) { $times += ('' + $case.name + ' ' + $n + ' threads: ' + $i.wallSeconds + ' s'); if (-not $i.handGroups -or [string]$i.handGroups.abstraction -ne [string]$case.grouping) { $modelNamed = $false } }
    }
    $distinct = @($hashes | Sort-Object -Unique)
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -ne '')) { $sameAll = $false }
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256)) { $refAll = $false }
    $lines += ('' + $case.name + ': ' + $distinct.Count + ' distinct state(s), ' + $distinct[0] + ' (expected ' + $case.stateSha256 + ')')
  }
  Check 'grouping 5.16' 'identical Ranked state for every thread count' ($sameAll -and $modelNamed) (($counts -join ', ') + ' threads; ' + ($lines -join '; ') + '; grouping named by the program: ' + $modelNamed)
  Check 'grouping 5.16' 'Ranked state equals the Linux build' $refAll ($lines -join '; ')
  $modesOk = $true; $ml = @()
  foreach ($case in @($ref.cases)) {
    $spec = Join-Path $dir ([string]$case.spec); $text = [System.IO.File]::ReadAllText($spec); $mh = @()
    foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) {
      $ms = Join-Path $work ('rank-mode-' + $mode + '.spec.json'); $state = Join-Path $work ('rank-mode-' + $mode + '.state')
      $at = $text.IndexOf('{'); Write-Text $ms ($text.Substring(0, $at + 1) + '"device":"' + $mode + '",' + $text.Substring($at + 1))
      $r = Invoke-Exe $mwcli @($ms, [string]$case.updates, '4', $state, [string]$case.memoryMiB) @{} 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
      $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
      $ml += ('' + $case.name + ' ' + $mode + ': ' + $decision + ' (CUDA opened: ' + $opened + ')')
    }
    $md = @($mh | Sort-Object -Unique)
    if (-not ($md.Count -eq 1 -and $md[0] -eq [string]$case.stateSha256)) { $modesOk = $false; $ml += ('' + $case.name + ': ' + $md.Count + ' distinct state(s), ' + $md[0] + ' (expected ' + $case.stateSha256 + ')') }
  }
  Check 'grouping 5.16' 'Ranked: every processing mode writes the same state' $modesOk ('cpu, auto, hybrid, gpu on ' + @($ref.cases).Count + ' studies with ranked-5.16-v1: ' + $(if ($modesOk) { 'one state each, the state of the Linux build' } else { 'NOT one state' }))
  Add-Check 'grouping 5.16' 'Ranked processing modes and times on this PC' 'info' (($ml + $times) -join '; ')
}

Run-Section 'self-test 5.17' {
  # What 5.17 added (method exact-hu, brhu-5.17-v1: the CPU checks), tested by mwcli itself (see source\native\mwcli_selftest517.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st517'; $studies = Join-Path $Root 'studies'
  $cases = Join-Path $Root 'validation\5.17\windows\brhu'
  $r = Invoke-Exe $mwcli @('--selftest517', $cases, $studies, $dir, 'cpu') @{} 7200
  $reportFile = Join-Path $dir 'selftest517.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.17' 'mwcli --selftest517 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest517')
  if (-not $ran) { return }
  $report.selftest517 = $doc
  $labels = @{ cpu = 'exact best response 5.17 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.17 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('cpu S1', 'cpu B1', 'cpu B2', 'cpu B3', 'cpu B4', 'cpu B5', 'cpu B6')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.17' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest517' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.17' 'every expected 5.17 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.17' 'the 5.17 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'exact best response 5.17' {
  # Method exact-hu on the GPU of this PC, through its OpenCL driver. The device checks are made by mwcli itself
  # (source\native\mwcli_selftest517.hpp, section gpu); this section records them one by one, then measures seconds.
  $cases = Join-Path $Root 'validation\5.17\windows\brhu'; $studies = Join-Path $Root 'studies'; $dir = Join-Path $work 'st517gpu'
  $info = Invoke-Exe $mwcli @('--opencl-info') @{} 900; $dev = Parse-Json $info.out; $report.openclDevice = $dev; $report.physicalOpenclGpu = $false
  if (-not $dev -or -not $dev.usable) {
    $why = 'mwcli --opencl-info gave no readable answer'; if ($dev) { $why = [string]$dev.why }
    Add-Check 'exact best response 5.17' 'OpenCL GPU' 'skipped' ('no usable OpenCL GPU with double precision answered on this PC (' + $why + '): nothing about method exact-hu on a GPU was tested')
    return
  }
  Check 'exact best response 5.17' 'OpenCL GPU' ([bool]$dev.chosenIsGpu) ('' + $dev.chosenName + '; kernel compiled by the driver: ' + $dev.kernelCompiled + '; arithmetic probe: ' + $dev.arithmeticProbe.values + ' values identical to the CPU: ' + $dev.arithmeticProbe.identicalToCpu)
  $r = Invoke-Exe $mwcli @('--selftest517', $cases, $studies, $dir, 'gpu') @{} 7200
  $reportFile = Join-Path $dir 'selftest517.json'; $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s'
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested + ', skipped ' + $doc.skipped } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'exact best response 5.17' 'mwcli --selftest517 gpu ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest517 gpu')
  if (-not $ran) { return }
  $report.selftest517gpu = $doc
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $status = [string]$c.status; if (@('passed', 'failed', 'untested', 'skipped') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check 'exact best response 5.17 (device)' ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  $expected = @('gpu G0', 'gpu G1', 'gpu G2', 'gpu G3', 'gpu G4', 'gpu G5', 'gpu G6')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'exact best response 5.17' 'every expected device check is in the report and passed' ($missing.Count -eq 0 -and $notPassed -eq 0 -and $r.exit -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText + '; not passed: ' + $notPassed + '; exit ' + $r.exit)
  $report.physicalOpenclGpu = ([bool]$dev.chosenIsGpu -and $missing.Count -eq 0 -and $notPassed -eq 0 -and $r.exit -eq 0 -and [bool]$report.physicalWindows)
  # Seconds. Rule (validation\5.17\plan.json): three runs each; the GPU is called faster on a study only if its
  # slowest run is faster than the fastest CPU run. The CPU runs use every logical processor.
  $ref = Read-Json (Join-Path $cases 'reference.json'); $lines = @(); $timing = @(); $bitsOk = $true
  foreach ($name in @('wr-turn-wide-ranked', 'wr-flop-compact', 'wr-flop-allin-ranked')) {
    $case = @($ref.cases | Where-Object { $_.name -eq $name })[0]; if (-not $case) { continue }
    $spec = Join-Path $cases ([string]$case.spec); $state = Join-Path $work ('brhu-' + $name + '.state')
    $t = Invoke-Exe $mwcli @($spec, [string]$case.deals, '1', $state, '2048') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 3600
    if ($t.exit -ne 0 -or -not (Test-Path -LiteralPath $state) -or (Sha256 $state) -ne [string]$case.stateSha256) { $lines += ($name + ': the state could not be trained to the one recorded on Linux'); $bitsOk = $false; continue }
    $cpu = @(); $gpuT = @(); $cpuItems = @(); $gpuItems = @()
    foreach ($run in 1..3) {
      foreach ($where in @('cpu', 'gpu')) {
        $rq = Join-Path $work ('brhu-' + $where + '.json'); Write-Text $rq ('{"method":"exact-hu","timeLimitMs":3600000,"memoryMiB":4096,"threads":' + $logical + ',"brDevice":"' + $where + '"}')
        $g = Invoke-Exe $mwcli @('--gain', $spec, $state, $rq, '4096') @{} 3600; $j = Parse-Json $g.out
        if ($g.exit -ne 0 -or -not $j -or [string]$j.nashConvBits -ne [string]$case.nashConvBits) { $bitsOk = $false; $lines += ($name + ' ' + $where + ' run ' + $run + ': exit ' + $g.exit + ', NashConv bits ' + $(if ($j) { [string]$j.nashConvBits } else { 'none' }) + ' (expected ' + $case.nashConvBits + ')'); continue }
        if ($where -eq 'cpu') { $cpu += [double]$g.seconds; $cpuItems += [double]$j.exactHu.secondsItems } else { $gpuT += [double]$g.seconds; $gpuItems += [double]$j.exactHu.secondsItems }
      }
    }
    if ($cpu.Count -eq 3 -and $gpuT.Count -eq 3) {
      $cs = @($cpu | Sort-Object); $gs = @($gpuT | Sort-Object); $ci = @($cpuItems | Sort-Object); $gi = @($gpuItems | Sort-Object)
      $verdict = 'unresolved'; if ($gs[2] -lt $cs[0]) { $verdict = 'GPU faster' } elseif ($cs[2] -lt $gs[0]) { $verdict = 'CPU faster' }
      $lines += ('' + $name + ' (' + $case.items + ' items): CPU with ' + $logical + ' threads ' + $cs[1] + ' s (items ' + $ci[1] + ' s), GPU ' + $gs[1] + ' s (items ' + $gi[1] + ' s), medians of 3 whole processes: ' + $verdict)
      $timing += [ordered]@{ study = $name; items = $case.items; cpuThreads = $logical; cpuSeconds = $cs; gpuSeconds = $gs; cpuItemSeconds = $ci; gpuItemSeconds = $gi; verdict = $verdict }
    }
  }
  $report.exactHuTiming = $timing
  Check 'exact best response 5.17' 'CPU and GPU give the NashConv bits recorded on Linux in every timed run' $bitsOk ('three whole-range studies, three runs each on the CPU (every logical processor) and on the GPU' + $(if ($bitsOk) { ': every run has the recorded bits' } else { ': NOT every run' }))
  Add-Check 'exact best response 5.17' 'seconds of exact-hu on this PC, CPU and GPU' 'info' ($lines -join '; ')
}

Run-Section 'self-test 5.18' {
  # What 5.18 added (bet sizes outside the tree, map-5.18-v1), tested by mwcli itself (see source\native\mwcli_selftest518.hpp). This section
  # records what the report says, check by check, and adds nothing of its own to the verdicts.
  $dir = Join-Path $work 'st518'; $studies = Join-Path $Root 'studies'
  $cases = Join-Path $Root 'validation\5.18\windows\offtree'
  $r = Invoke-Exe $mwcli @('--selftest518', $cases, $dir, 'all') @{} 7200
  $reportFile = Join-Path $dir 'selftest518.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + ', untested ' + $doc.untested } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'self-test 5.18' 'mwcli --selftest518 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest518')
  if (-not $ran) { return }
  $report.selftest518 = $doc
  $labels = @{ 'off-tree' = 'off-tree 5.18 (self-test)' }
  $seen = @{}; $notPassed = 0
  foreach ($c in @($doc.checks)) {
    $label = [string]$c.section; if ($labels.ContainsKey($label)) { $label = $labels[$label] }
    $status = [string]$c.status; if (@('passed', 'failed', 'untested') -notcontains $status) { $status = 'failed' }
    if ($status -ne 'passed') { $notPassed++ }
    $seen[([string]$c.section + ' ' + [string]$c.id)] = $true
    Add-Check $label ([string]$c.id + ': ' + [string]$c.name) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
  }
  # every check the 5.18 release defines must be there: a report that is shorter than expected is not a pass
  $expected = @('off-tree M1', 'off-tree T1', 'off-tree T2', 'off-tree T3', 'off-tree T4', 'off-tree T5', 'off-tree T6', 'off-tree T7')
  $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
  foreach ($m in $missing) { Add-Check 'self-test 5.18' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest518' 'gate' }
  $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
  Check 'self-test 5.18' 'every expected 5.18 check is in the report' ($missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported; missing: ' + $missingText)
  $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and (([int]$doc.failed + [int]$doc.untested) -eq $notPassed)
  Check 'self-test 5.18' 'the 5.18 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ', untested ' + $doc.untested + ')')
}

Run-Section 'preflop 5.19' {
  # What 5.19 added (the preflop chart model pf-5.19-v1 and its library EM.DEEP_LIB519) is JavaScript. These are text
  # checks of the shipped files: they show that this folder carries the 5.19 library and the 5.19 source. They do not
  # run the model (see WINDOWS-TESTS-5.19.md for the check in the program).
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $hasPage = Test-Path -LiteralPath $pageFile; $pageLib = $false; $pageId = $false; $pageLength = 0
  if ($hasPage) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8); $pageLength = $page.Length; $pageLib = $page.Contains('EM.DEEP_LIB519'); $pageId = $page.Contains('pf-5.19-v1'); $page = '' }
  Check 'preflop 5.19' 'EightMax-Offline.html holds the 5.19 chart library' ($hasPage -and $pageLib -and $pageId) ('EightMax-Offline.html present: ' + $hasPage + ', ' + $pageLength + ' characters; contains EM.DEEP_LIB519: ' + $pageLib + '; contains pf-5.19-v1: ' + $pageId)
  $rel = 'source/web/lib_deeplib519.js'; $libFile = Join-Path $Root 'source\web\lib_deeplib519.js'; $hasLib = Test-Path -LiteralPath $libFile; $libId = $false; $libHash = ''
  if ($hasLib) { $libId = [System.IO.File]::ReadAllText($libFile, [System.Text.Encoding]::UTF8).Contains('pf-5.19-v1'); $libHash = Sha256 $libFile }
  $listed = ''; $sums = Join-Path $Root 'SHA256SUMS.txt'
  if (Test-Path -LiteralPath $sums) {
    foreach ($line in [System.IO.File]::ReadAllLines($sums)) {
      if ($line.Length -lt 67) { continue }
      if ($line.Substring(66).Replace('\', '/') -eq $rel) { $listed = $line.Substring(0, 64).ToLowerInvariant() }
    }
  }
  $libDetail = $rel + ' present: ' + $hasLib + '; contains pf-5.19-v1: ' + $libId + '; sha256 ' + $libHash
  if ($listed) { Check 'preflop 5.19' 'source/web/lib_deeplib519.js is the library of the manifest' ($hasLib -and $libId -and $libHash -eq $listed) ($libDetail + '; SHA256SUMS.txt lists ' + $listed) }
  else { Check 'preflop 5.19' 'source/web/lib_deeplib519.js is the library of the manifest' ($hasLib -and $libId) ($libDetail + '; no manifest entry was available (SHA256SUMS.txt is missing or does not list this file), so the file was not compared with the manifest') }
  $modelFile = Join-Path $Root 'source\web\lib_deep.js'; $hasModel = Test-Path -LiteralPath $modelFile; $modelId = $false; $modelRefuses = $false
  if ($hasModel) { $model = [System.IO.File]::ReadAllText($modelFile, [System.Text.Encoding]::UTF8); $modelId = $model.Contains('pf-5.19-v1'); $modelRefuses = $model.Contains('Unknown preflop model'); $model = '' }
  Check 'preflop 5.19' 'the chart model without the option is the model of 5.18' ($hasModel -and $modelId -and $modelRefuses) ('source/web/lib_deep.js present: ' + $hasModel + '; contains pf-5.19-v1: ' + $modelId + '; contains "Unknown preflop model": ' + $modelRefuses + '. This only shows that the shipped source is the 5.19 one: the model itself runs in the browser; see WINDOWS-TESTS-5.19.md for the check in the program')
}

Run-Section 'cash 5.20' {
  # What 5.20 added: cash games, cash-5.20-v1 (rake and straddle; DESIGN-5.20.md). (a) the checks of mwcli itself
  # (source\native\mwcli_selftest520.hpp), recorded one by one: this part adds nothing of its own to those verdicts;
  # (b) text checks of the shipped interface and library; (c) a raked heads-up solve through EightMax.exe; (d) raked
  # multiway training on this PC.
  $cases = Join-Path $Root 'validation\5.20\windows\cash'; $dir = Join-Path $work 'st520'
  $tables = Read-Json (Join-Path $cases 'tables.json'); $rec = Read-Json (Join-Path $cases 'recorded.json')
  # ---- (a) mwcli --selftest520 on the shipped cases
  $r = Invoke-Exe $mwcli @('--selftest520', $cases, $dir, 'all') @{} 7200
  $reportFile = Join-Path $dir 'selftest520.json'; $written = Test-Path -LiteralPath $reportFile
  $doc = Read-Json $reportFile
  $ran = ($null -ne $doc -and -not $r.timedOut -and $null -ne $doc.checks)
  $ranDetail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s; report file written: ' + $written
  if ($ran) { $ranDetail += '; passed ' + $doc.passed + ', failed ' + $doc.failed + '; model ' + $doc.model + ', build ' + $doc.build } else { $ranDetail += '; no readable report: ' + $r.err.Trim() }
  Check 'cash 5.20' 'mwcli --selftest520 ran and wrote its report' $ran $ranDetail '' (Run-Evidence $r 'mwcli --selftest520')
  if ($ran) {
    $report.selftest520 = $doc
    $seen = @{}; $notPassed = 0
    foreach ($c in @($doc.checks)) {
      $status = [string]$c.status; if (@('passed', 'failed') -notcontains $status) { $status = 'failed' }
      if ($status -ne 'passed') { $notPassed++ }
      $seen[([string]$c.id)] = $true
      Add-Check 'cash 5.20 (self-test)' ([string]$c.id) $status ([string]$c.detail) 'gate' ([ordered]@{ id = [string]$c.id })
    }
    # every check the shipped cases define must be there (a report that is shorter than expected is not a pass): one
    # per rule-table row, per refused spec, two per recorded spec (invariant, state), its exact or exact-hu bits when
    # recorded, "exploitability" for a raked exact-hu spec, and the built-in checks of the 5.20 release
    $expected = New-Object System.Collections.Generic.List[string]; $listed = ($null -ne $tables -and $null -ne $rec)
    if ($tables) { foreach ($row in @($tables.rake)) { if ($row) { $expected.Add('tables rake ' + [string]$row.name) } }; foreach ($row in @($tables.straddle)) { if ($row) { $expected.Add('tables straddle ' + [string]$row.name) } } }
    $refuseDir = Join-Path $cases 'refuse'
    if (Test-Path -LiteralPath $refuseDir) { foreach ($f in @(Get-ChildItem -LiteralPath $refuseDir -Filter '*.json' | Sort-Object Name)) { $expected.Add('refuse ' + $f.BaseName) } }
    if ($rec) {
      foreach ($case in @($rec.cases)) {
        if (-not $case) { continue }
        $name = [string]$case.name; $expected.Add('invariant ' + $name); $expected.Add('state ' + $name)
        if ($case.method -is [string] -and $case.method) {
          $expected.Add([string]$case.method + ' ' + $name)
          if ([string]$case.method -eq 'exact-hu') { $sp = Read-Json (Join-Path $cases ('specs\' + [string]$case.file)); if ($sp -and $sp.cash -and $null -ne $sp.cash.rake) { $expected.Add('exploitability ' + $name) } }
        }
      }
    }
    foreach ($b in @('protocol 5 without cash', 'cash under protocol 4', 'baseProtocol 2', 'unknown cash model', 'cash with icm', 'rake rate 0', 'rake rate 0.3', 'rake rate -0.05', 'rake rate "x"', 'rake cap 0',
      'train the raked and the plain study', 'raked state into the plain study', 'plain state into the raked study', 'state of other cash rules', 'translate raked to plain', 'translate plain to raked', 'translate raked to other rake', 'translate across a straddle difference')) { $expected.Add('built-in ' + $b) }
    $missing = @($expected | Where-Object { -not $seen.ContainsKey($_) })
    foreach ($m in $missing) { Add-Check 'cash 5.20' ('expected check ' + $m) 'untested' 'this check is not in the report of mwcli --selftest520' 'gate' }
    $missingText = 'none'; if ($missing.Count) { $missingText = ($missing -join ', ') }
    $listText = ''; if (-not $listed) { $listText = '; tables.json or recorded.json of validation\5.20\windows\cash is missing or unreadable, so the list is incomplete' }
    Check 'cash 5.20' 'every expected 5.20 check is in the report' ($listed -and $missing.Count -eq 0) ('' + ($expected.Count - $missing.Count) + ' of ' + $expected.Count + ' expected checks reported (' + @($doc.checks).Count + ' in the report); missing: ' + $missingText + $listText)
    $agree = (($r.exit -eq 0) -eq ($notPassed -eq 0 -and $missing.Count -eq 0)) -and ([int]$doc.failed -eq $notPassed) -and (([int]$doc.passed + [int]$doc.failed) -eq @($doc.checks).Count)
    Check 'cash 5.20' 'the 5.20 report agrees with the exit status of mwcli' $agree ('exit ' + $r.exit + '; checks not passed in the report: ' + $notPassed + ' (failed ' + $doc.failed + ' of ' + @($doc.checks).Count + ')')
  }
  # ---- (b) the cash chart library in the shipped files (the model itself runs in the browser)
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $hasPage = Test-Path -LiteralPath $pageFile; $pageLib = $false; $pageId = $false; $pageLength = 0
  if ($hasPage) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8); $pageLength = $page.Length; $pageLib = $page.Contains('EM.DEEP_LIB520'); $pageId = $page.Contains('cash-5.20-v1'); $page = '' }
  Check 'cash 5.20' 'EightMax-Offline.html holds the 5.20 chart library' ($hasPage -and $pageLib -and $pageId) ('EightMax-Offline.html present: ' + $hasPage + ', ' + $pageLength + ' characters; contains EM.DEEP_LIB520: ' + $pageLib + '; contains cash-5.20-v1: ' + $pageId)
  $rel = 'source/web/lib_deeplib520.js'; $libFile = Join-Path $Root 'source\web\lib_deeplib520.js'; $hasLib = Test-Path -LiteralPath $libFile; $libId = $false; $libHash = ''
  if ($hasLib) { $libText = [System.IO.File]::ReadAllText($libFile, [System.Text.Encoding]::UTF8); $libId = ($libText.Contains('cash-5.20-v1') -and $libText.Contains('EM.DEEP_LIB520')); $libText = ''; $libHash = Sha256 $libFile }
  $listedHash = ''; $sums = Join-Path $Root 'SHA256SUMS.txt'
  if (Test-Path -LiteralPath $sums) {
    foreach ($line in [System.IO.File]::ReadAllLines($sums)) {
      if ($line.Length -lt 67) { continue }
      if ($line.Substring(66).Replace('\', '/') -eq $rel) { $listedHash = $line.Substring(0, 64).ToLowerInvariant() }
    }
  }
  $libDetail = $rel + ' present: ' + $hasLib + '; contains EM.DEEP_LIB520 and cash-5.20-v1: ' + $libId + '; sha256 ' + $libHash
  if ($listedHash) { Check 'cash 5.20' 'source/web/lib_deeplib520.js is the library of the manifest' ($hasLib -and $libId -and $libHash -eq $listedHash) ($libDetail + '; SHA256SUMS.txt lists ' + $listedHash) }
  else { Check 'cash 5.20' 'source/web/lib_deeplib520.js is the library of the manifest' ($hasLib -and $libId) ($libDetail + '; no manifest entry was available (SHA256SUMS.txt is missing or does not list this file), so the file was not compared with the manifest') }
  # ---- (c) a raked heads-up solve through the API of EightMax.exe: the river spot of DESIGN-5.20 section 7 (pot P 10,
  # stack B 10, one pot-sized bet, QQ against AA and KT), rake r 25% without a cap. The caller calls with
  # c = (P - R0) / (P + B - R0), R0 = r P (a fold); the bettor bluffs KT with b = B / (P + B - R1), R1 = r (P + 2 B).
  # The host runs with a private profile folder inside the temporary folder, so its saves are never the user's.
  # A step of this part that cannot be made ends this part only (return inside the script block): (d) still runs.
  try { & {
    $profile520 = Join-Path $work 'profile520'; [void](New-Item -ItemType Directory -Force -Path $profile520)
    $proc = $null; $port = Get-Random -Minimum 20000 -Maximum 45000; $base = 'http://127.0.0.1:' + $port
    try {
      $proc = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $profile520; HOME = $profile520; EIGHTMAX_GPU = 'off' }
      $info = $null; $tries = 0
      while (-not $info -and $tries -lt 150 -and -not $proc.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($base + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
      if (-not $info) { Add-Check 'cash 5.20' 'EightMax.exe serves the 5.20 chart library' 'failed' ('no answer on ' + $base + ' (host exited: ' + $proc.HasExited + ')'); return }
      $served = Http-Get ($base + '/') 30000; $body = [string]$served.body
      Check 'cash 5.20' 'EightMax.exe serves the 5.20 chart library' ($served.status -eq 200 -and $body.Contains('EM.DEEP_LIB520') -and $body.Contains('cash-5.20-v1') -and $info.version -eq $Release -and $body.Contains([string]$report.build)) ('status ' + $served.status + ', ' + $body.Length + ' characters, version ' + $info.version + '; contains EM.DEEP_LIB520: ' + $body.Contains('EM.DEEP_LIB520') + '; contains cash-5.20-v1: ' + $body.Contains('cash-5.20-v1'))
      $body = ''
      $saveDir = [string]$info.saveDir
      if (-not $saveDir.StartsWith($profile520, [System.StringComparison]::OrdinalIgnoreCase)) { Add-Check 'cash 5.20' 'raked heads-up river spot through EightMax.exe: the frequencies of the closed form' 'failed' ('the host does not save into the private profile folder (' + $saveDir + '): nothing was solved or saved'); return }
      function Card520([string]$t) { return 4 * '23456789TJQKA'.IndexOf($t[0]) + 'cdhs'.IndexOf($t[1]) }
      function HandId520([string]$t) { $a = Card520 ($t.Substring(0, 2)); $b = Card520 ($t.Substring(2, 2)); if ($a -gt $b) { $x = $a; $a = $b; $b = $x }; return [int]($a * (103 - $a) / 2 + $b - $a - 1) }
      function Range520([string[]]$hands) { $w = New-Object int[] 1326; foreach ($h in $hands) { $w[(HandId520 $h)] = 1 }; return ('[' + ($w -join ',') + ']') }
      function Wait-Solve520 { $s = $null; for ($i = 0; $i -lt 6000; $i++) { $s = Parse-Json (Http-Get ($base + '/api/status') 30000).body; if ($s -and $s.done -and -not $s.running) { return $s }; Start-Sleep -Milliseconds 50 }; return $s }
      $board = '[' + ((@('2c', '4d', '7h', '9s', 'Jc') | ForEach-Object { Card520 $_ }) -join ',') + ']'
      $spot = '"board":' + $board + ',"pot":10,"stack":10,"ranges":[' + (Range520 @('QhQd')) + ',' + (Range520 @('AsAd', 'KsTh')) + '],"sizes":{"bet":[["",""],["",""],["","100"]],"raise":[["",""],["",""],["",""]]},"compress":0,"iso":0,"gpu":0,"forceAllin":0,"maxBets":1'
      $built = Http-Post ($base + '/api/build') ('{' + $spot + ',"rake":{"rate":0.25}}') 60000; $meta = Parse-Json $built.body
      $solve = Http-Post ($base + '/api/solve') '{"maxIter":2000,"target":0.01,"power":0}' 30000; $st = Wait-Solve520
      $ip = Parse-Json (Http-Post ($base + '/api/node') '{"path":[0]}' 30000).body; $oop = Parse-Json (Http-Post ($base + '/api/node') '{"path":[0,1]}' 30000).body
      $aa = -1; $kt = -1; $nq = 0
      if ($meta -and $meta.combos) { $combos = @($meta.combos[1]); $nq = $combos.Count; for ($i = 0; $i -lt $nq; $i++) { if ([int]$combos[$i] -eq (HandId520 'AsAd')) { $aa = $i }; if ([int]$combos[$i] -eq (HandId520 'KsTh')) { $kt = $i } } }
      $P = 10.0; $B = 10.0; $rate = 0.25; $R0 = $rate * $P; $R1 = $rate * ($P + 2 * $B); $wantCall = ($P - $R0) / ($P + $B - $R0); $wantBluff = $B / ($P + $B - $R1)
      $value = $null; $bluff = $null; $call = $null; $shape = $false
      if ($ip -and $oop -and $aa -ge 0 -and $kt -ge 0) { $shape = (@($ip.actions).Count -eq 2 -and @($oop.actions).Count -eq 2); $value = [double]$ip.strategy[$nq + $aa]; $bluff = [double]$ip.strategy[$nq + $kt]; $call = [double]$oop.strategy[1] }
      $solved = ($built.status -eq 200 -and $solve.status -eq 200 -and $st -and $st.done -and -not $st.running -and $null -eq $st.error -and $st.raked -eq $true)
      $freqOk = ($solved -and $shape -and $value -gt 0.995 -and [math]::Abs($call - $wantCall) -le 0.015 -and [math]::Abs($bluff - $wantBluff) -le 0.015)
      $stText = ''; if ($st) { $stText = 'iterations ' + $st.it + ', average gain from deviating ' + $st.ex + '%, raked ' + $st.raked + ', error ' + $st.error }
      Check 'cash 5.20' 'raked heads-up river spot through EightMax.exe: the frequencies of the closed form' $freqOk ('build ' + $built.status + ', solve ' + $solve.status + '; ' + $stText + '; AA bets ' + (Num $value) + '; KT bluffs ' + (Num $bluff) + ' (closed form ' + (Num $wantBluff) + '); QQ calls ' + (Num $call) + ' (closed form ' + (Num $wantCall) + '); tolerance 0.015') '' ([ordered]@{ build = (Clip ([string]$built.body) 600); status = $st })
      if (-not $solved) { return }
      $name = 'cash520 raked river'
      $sv = Http-Post ($base + '/api/save') ('{"name":"' + $name + '"}') 60000; $saved = Parse-Json $sv.body; $file = ''; if ($saved) { $file = [string]$saved.file }
      $magic = ''; if ($file -and (Test-Path -LiteralPath $file)) { $bytes = [System.IO.File]::ReadAllBytes($file); if ($bytes.Length -ge 8) { $magic = [System.Text.Encoding]::ASCII.GetString($bytes, 0, 8) } }
      # another spot replaces the solved one before the file is loaded again
      $other = Http-Post ($base + '/api/build') ('{' + $spot + '}') 60000
      $ld = Http-Post ($base + '/api/load') ('{"name":"' + $name + '"}') 60000; $l = Parse-Json $ld.body
      $st2 = Parse-Json (Http-Get ($base + '/api/status') 30000).body; $ip2 = Parse-Json (Http-Post ($base + '/api/node') '{"path":[0]}' 30000).body
      $rakeBack = ($l -and $l.cfg -and $l.cfg.rake -and [double]$l.cfg.rake.rate -eq 0.25 -and $null -eq $l.cfg.rake.cap)
      # the file keeps the strategy in 16 bits (as EM8SOL2 does), so the reloaded strategy is compared within 0.001
      $before = @($ip.strategy | ForEach-Object { Num $_ }); $after = @(); if ($ip2) { $after = @($ip2.strategy | ForEach-Object { Num $_ }) }
      $sameStrategy = ($before.Count -gt 0 -and $before.Count -eq $after.Count); if ($sameStrategy) { for ($k = 0; $k -lt $before.Count; $k++) { if ([math]::Abs($before[$k] - $after[$k]) -gt 0.001) { $sameStrategy = $false } } }
      $loadOk = ($sv.status -eq 200 -and $magic -eq ('EM8SOL3' + [char]0) -and $other.status -eq 200 -and $ld.status -eq 200 -and $rakeBack -and [int]$l.it -eq [int]$st.it -and $st2 -and $st2.raked -eq $true -and $sameStrategy)
      $magicText = $magic.Replace([string][char]0, '\0')
      $loadDetail = 'save ' + $sv.status + ', file starts with ' + $magicText + '; load ' + $ld.status + ': rake ' + $(if ($l -and $l.cfg) { Text $l.cfg.rake } else { 'none' }) + ', iterations ' + $(if ($l) { $l.it } else { '' }) + ' (solved ' + $st.it + '), raked after the load: ' + $(if ($st2) { $st2.raked } else { '' }) + '; the strategy of the bettor is the same: ' + ($before -eq $after)
      Check 'cash 5.20' 'raked heads-up solution saved as EM8SOL3 and loaded again with its rake' $loadOk $loadDetail '' ([ordered]@{ save = (Clip ([string]$sv.body) 600); load = (Clip ([string]$ld.body) 600) })
      $null = Http-Post ($base + '/api/delete') ('{"name":"' + $name + '"}') 30000
    } finally { Stop-Child $proc }
  } } catch { Add-Check 'cash 5.20' 'the raked heads-up solve through EightMax.exe stopped' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- (d) raked multiway training on this PC. The studies of the cases train without frozen batches (the trainer
  # uses one thread whatever it is offered): their states must be the ones recorded on Linux for every thread count.
  # Their frozen-batch forms (batchDeals 64, philox64, action streams per deal; written here from the spec) share the
  # work between the threads: one state for every thread count and processing mode, the state recorded on Linux with
  # the 5.20 build from the spec file named by its SHA-256 (tests\v520_win.test.js trains them again on Linux).
  $recCases = @(); if ($rec) { $recCases = @($rec.cases) }
  $studies = @(
    [pscustomobject]@{ name = 'b4-six-seat-flop-rake5-500'; specSha256 = '1bfef7e9b25449d8ac60970a74cc3fe47cc61610037c08da60d7ebbf2c1dae72'; batchUpdates = 60; batchStateSha256 = 'fe256b11ec4c25409dd5fe9c8dc7647541fcd9bded72d9f8a9cd331133731fdb' },
    [pscustomobject]@{ name = 'pre4-straddle-rake5cap3-1500'; specSha256 = '03e31b38c581a6656195f309251cd69980a7f7fd08fa050b321d6840f63baceb'; batchUpdates = 60; batchStateSha256 = '70261c2212b5b382caf5268ba808c5bd60f93a655c0ee3738c897be77d19cf39' })
  $counts = @(@(1, 2, 4, $logical) | Where-Object { $_ -le $logical } | Sort-Object -Unique)
  $recOk = $true; $named = $true; $lines = @(); $fbOk = $true; $fbThreads = $true; $fbLines = @(); $modesOk = $true; $ml = @(); $times = @()
  foreach ($study in $studies) {
    $case = @($recCases | Where-Object { [string]$_.name -eq $study.name })[0]
    $spec = ''; if ($case) { $spec = Join-Path $cases ('specs\' + [string]$case.file) }
    if (-not $case -or -not (Test-Path -LiteralPath $spec)) { $recOk = $false; $fbOk = $false; $modesOk = $false; $lines += ($study.name + ': not in validation\5.20\windows\cash (recorded.json and specs)'); continue }
    $hashes = @(); $used = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('cash-' + $study.name + '-' + $n + '.state'); $r = Invoke-Exe $mwcli @($spec, [string]$case.updates, [string]$n, $state, '2048') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $hashes += $h
      $i = Parse-Json $r.out; $u = ''; if ($i) { $u = [string]$i.threads; $times += ('' + $study.name + ' ' + $n + ' threads: ' + $i.wallSeconds + ' s'); if ([string]$i.payoffModel -ne 'cash-5.20-v1') { $named = $false } } else { $named = $false }
      $used += ('' + $n + ':' + $u)
    }
    $distinct = @($hashes | Sort-Object -Unique)
    if (-not ($distinct.Count -eq 1 -and $distinct[0] -eq [string]$case.stateSha256)) { $recOk = $false }
    $lines += ('' + $study.name + ' (' + $case.updates + ' updates): ' + $distinct.Count + ' distinct state(s), ' + $distinct[0] + ' (recorded ' + $case.stateSha256 + '); threads offered:used ' + ($used -join ' '))
    # the frozen-batch form
    $text = [System.IO.File]::ReadAllText($spec); $specHash = Sha256 $spec; $key = '"batchDeals":1,'
    $once = (($text.Length - $text.Replace($key, '').Length) -eq $key.Length)
    if (-not ($specHash -eq $study.specSha256 -and $once -and -not $text.Contains('trainingStreams'))) { $fbOk = $false; $modesOk = $false; $fbLines += ($study.name + ': the spec file (sha256 ' + $specHash + ') is not the one its frozen-batch state was recorded from (' + $study.specSha256 + ')'); continue }
    $fb = $text.Replace($key, '"batchDeals":64,').Replace('"actionStreams":"shared"', '"actionStreams":"deal"'); $at = $fb.IndexOf('{'); $fb = $fb.Substring(0, $at + 1) + '"trainingStreams":"philox64",' + $fb.Substring($at + 1)
    $fbSpec = Join-Path $work ('cash-' + $study.name + '-batch64.spec.json'); Write-Text $fbSpec $fb
    $fh = @(); $fu = @()
    foreach ($n in $counts) {
      $state = Join-Path $work ('cash-' + $study.name + '-batch64-' + $n + '.state'); $r = Invoke-Exe $mwcli @($fbSpec, [string]$study.batchUpdates, [string]$n, $state, '2048') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $fh += $h
      $i = Parse-Json $r.out; $u = ''; if ($i) { $u = [string]$i.threads; $times += ('' + $study.name + ' in frozen batches, ' + $n + ' threads: ' + $i.wallSeconds + ' s') }
      if ($u -ne [string][math]::Min($n, 64)) { $fbThreads = $false }   # a frozen batch of 64 deals uses at most 64 threads
      $fu += ('' + $n + ':' + $u)
    }
    $fd = @($fh | Sort-Object -Unique)
    if (-not ($fd.Count -eq 1 -and $fd[0] -eq $study.batchStateSha256)) { $fbOk = $false }
    $fbLines += ('' + $study.name + ' in frozen batches of 64 (' + $study.batchUpdates + ' updates): ' + $fd.Count + ' distinct state(s), ' + $fd[0] + ' (Linux ' + $study.batchStateSha256 + '); threads offered:used ' + ($fu -join ' '))
    # CPU Only, Automatic, Hybrid and GPU-Preferred (with an NVIDIA GPU the last two score the showdowns of a batch there)
    $mh = @()
    foreach ($pm in @('cpu', 'auto', 'hybrid', 'gpu')) {
      $ms = Join-Path $work ('cash-mode-' + $pm + '.spec.json'); $state = Join-Path $work ('cash-mode-' + $pm + '.state')
      if ($fb.Contains('"device":"cpu"')) { $mt = $fb.Replace('"device":"cpu"', '"device":"' + $pm + '"') } else { $at = $fb.IndexOf('{'); $mt = $fb.Substring(0, $at + 1) + '"device":"' + $pm + '",' + $fb.Substring($at + 1) }
      Write-Text $ms $mt
      $r = Invoke-Exe $mwcli @($ms, [string]$study.batchUpdates, '4', $state, '2048') @{} 1800
      $h = ''; if ($r.exit -eq 0 -and (Test-Path -LiteralPath $state)) { $h = Sha256 $state }; $mh += $h
      $i = Parse-Json $r.out; $decision = ''; $opened = $null; if ($i -and $i.scheduling) { $decision = [string]$i.scheduling.decision; $opened = $i.scheduling.cudaOpenedThisCall }
      $ml += ('' + $study.name + ' ' + $pm + ': ' + $decision + ' (CUDA opened: ' + $opened + ')')
    }
    $md = @($mh | Sort-Object -Unique)
    if (-not ($md.Count -eq 1 -and $md[0] -eq $study.batchStateSha256)) { $modesOk = $false; $ml += ('' + $study.name + ': ' + $md.Count + ' distinct state(s), ' + $md[0] + ' (Linux ' + $study.batchStateSha256 + ')') }
  }
  Check 'cash 5.20' 'raked multiway studies: the Linux state for every thread count' ($recOk -and $named) (($counts -join ', ') + ' threads offered; ' + ($lines -join '; ') + '; payoff model named by the program: ' + $named)
  Check 'cash 5.20' 'raked multiway studies in frozen batches: one state for every thread count, the Linux state' ($fbOk -and $fbThreads) (($counts -join ', ') + ' threads offered; ' + ($fbLines -join '; ') + '; every count used as offered: ' + $fbThreads)
  Check 'cash 5.20' 'raked frozen batches: every processing mode writes the same state' $modesOk ('cpu, auto, hybrid, gpu on ' + $studies.Count + ' raked studies in frozen batches: ' + $(if ($modesOk) { 'one state each, the state of the Linux build' } else { 'NOT one state' }))
  Add-Check 'cash 5.20' 'raked training on this PC: threads used, processing modes and times' 'info' (($ml + $times) -join '; ')
}

Run-Section 'fixes 5.21' {
  # What 5.21 fixed (FINAL-REPORT-5.21.md). Fix 2 changed no code (a measurement), so there is nothing of it to run here.
  $dir521 = Join-Path $Root 'validation\5.21\windows'
  # ---- (a) fix 1 and (c) fix 4 need EightMax.exe; one host per thread count, each with a private profile folder
  $imp = Read-Json (Join-Path $dir521 'import521.json'); $hu = Read-Json (Join-Path $dir521 'hu521.json')
  function Start-Host521([int]$threads, [string]$tag) {
    $prof = Join-Path $work ('profile521-' + $tag); [void](New-Item -ItemType Directory -Force -Path $prof)
    $port = Get-Random -Minimum 20000 -Maximum 45000; $b = 'http://127.0.0.1:' + $port
    $p = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $prof; HOME = $prof; EIGHTMAX_GPU = 'off'; EIGHTMAX_THREADS = [string]$threads }
    $info = $null; $tries = 0
    while (-not $info -and $tries -lt 300 -and -not $p.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($b + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
    return [pscustomobject]@{ proc = $p; base = $b; info = $info }
  }
  try { & {
    $h = Start-Host521 2 'import'
    try {
      if (-not $h.info) { Add-Check 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' 'failed' ('EightMax.exe did not answer on ' + $h.base); return }
      $ok = ($null -ne $imp -and @($imp.cases).Count -ge 4); $lines = @()
      foreach ($c in @($imp.cases)) {
        $specText = [System.IO.File]::ReadAllText((Join-Path $dir521 ('import\' + [string]$c.fixture + '.spec.json')), [System.Text.Encoding]::UTF8)
        $r = Http-Post ($h.base + '/api/mw/init') $specText 120000; $j = Parse-Json $r.body; $e = $null; if ($j) { $e = $j.engine }
        $got = ''; $model = $null; $key = $null; if ($e) { $got = [string]$e.studyId; $model = $e.payoffModel; $key = $e.payoffKey }
        $want = [string]$c.hostStudyId; $one = ($r.status -eq 200 -and $got -eq $want -and [string]$model -eq [string]$c.payoffModel -and [string]$key -eq [string]$c.payoffKey)
        if (-not $one) { $ok = $false }
        $lines += ([string]$c.fixture + ': ' + $got + ' (Linux ' + $want + '), model ' + $model + ', derived ' + $c.derived)
        $null = Http-Post ($h.base + '/api/mw/free') '{}' 30000
      }
      Check 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' $ok ($lines -join '; ')
    } finally { Stop-Child $h.proc }
  } } catch { Add-Check 'fixes 5.21' 'the host derives the identifier of tour-5.15 and satellite studies as on Linux' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- (a) and (b): the shipped page
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''; if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  Check 'fixes 5.21' 'the page holds the 5.21 import of the host state (EM.hostStudyId, exportForHost)' ($page.Contains('EM.hostStudyId=function') -and $page.Contains('function exportForHost(engine)') -and $page.Contains('g.exportForHost(init.engine)')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  Check 'fixes 5.21' 'the page holds the Compact warning and the Fast preset with Detailed' ($page.Contains('id="rv-compact-warning"') -and $page.Contains("fast:[1,48,'detailed',1000]") -and -not $page.Contains("fast:[1,48,'compact',1000]")) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  $page = ''
  # ---- (c) fix 4 on this PC
  $answered = $true; $a2 = $true; $a1 = $true; $a3 = $true; $info = @(); $worstA2 = 0.0; $worstGap = -1e300
  if (-not $hu) { foreach ($n in @('/api/check64 answers at every checkpoint', 'rule A2: the float32 figure within 1e-3 points of the double evaluation', 'rule A1: the interval of this PC meets the JavaScript interval recorded on Linux', 'rule A3: below 0.5 points of the pot at 1,000 iterations')) { Add-Check 'fixes 5.21' $n 'untested' 'validation\5.21\windows\hu521.json is missing or unreadable' } }
  else {
    $tol = 1e-9 * [double]$hu.P0
    foreach ($threads in @(@(1, $logical) | Sort-Object -Unique)) {
      $h = $null
      try {
        $h = Start-Host521 $threads ('hu' + $threads)
        if (-not $h.info) { $answered = $false; $info += ('' + $threads + ' threads: EightMax.exe did not answer'); continue }
        foreach ($spot in @($hu.spots)) {
          $built = Http-Post ($h.base + '/api/build') ([string]$spot.build) 120000
          if ($built.status -ne 200) { $answered = $false; $info += ([string]$spot.name + ': build ' + $built.status); continue }
          $k = 0; $maxDiff = 0.0; $build = ''; $last = $null
          foreach ($cp in @($hu.checkpoints)) {
            $null = Http-Post ($h.base + '/api/solve') ('{"maxIter":' + $cp + ',"target":0,"power":0}') 30000
            $st = $null; for ($i = 0; $i -lt 24000; $i++) { $st = Parse-Json (Http-Get ($h.base + '/api/status') 30000).body; if ($st -and $st.done -and -not $st.running) { break }; Start-Sleep -Milliseconds 25 }
            $c = Parse-Json (Http-Post ($h.base + '/api/check64') '{}' 600000).body
            $js = @($spot.js)[$k]; $k++
            if (-not $c -or -not $c.double -or [int]$c.iterations -ne [int]$cp) { $answered = $false; $info += ([string]$spot.name + ' ' + $threads + ' threads at ' + $cp + ': no double evaluation'); continue }
            $build = [string]$c.build; $last = $c
            $d2 = [math]::Abs([double]$c.float32.pct - [double]$c.double.pct); if ($d2 -gt $worstA2) { $worstA2 = $d2 }; if ($d2 -gt 1e-3) { $a2 = $false }
            $lo = [math]::Max([double]$c.double.interval[0], [double]$js.interval[0]); $hi = [math]::Min([double]$c.double.interval[1], [double]$js.interval[1]); $gap = $lo - $hi
            if ($gap -gt $worstGap) { $worstGap = $gap }; if ($gap -gt $tol) { $a1 = $false }
            $dd = [math]::Abs([double]$c.double.pct - [double]$js.pct); if ($dd -gt $maxDiff) { $maxDiff = $dd }
            if ([int]$cp -eq 1000 -and [double]$c.double.pct -ge 0.5) { $a3 = $false }
          }
          $at = ''; if ($last) { $at = '; at ' + $last.iterations + ' iterations native ' + (Num ([double]$last.double.pct)) + ', JavaScript ' + (Num ([double]@($spot.js)[-1].pct)) }
          $info += ([string]$spot.name + ', ' + $threads + ' thread(s), build ' + $build + ': largest |native - JavaScript| ' + (Num $maxDiff) + ' points' + $at)
        }
      } catch { $answered = $false; $info += ('' + $threads + ' threads: ' + $_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
      finally { if ($h) { Stop-Child $h.proc } }
    }
    Check 'fixes 5.21' '/api/check64 answers at every checkpoint' $answered ('' + @($hu.spots).Count + ' presets, checkpoints ' + (@($hu.checkpoints) -join ', ') + ', threads 1 and ' + $logical)
    Check 'fixes 5.21' 'rule A2: the float32 figure within 1e-3 points of the double evaluation' ($answered -and $a2) ('largest |float32 - double| ' + (Num $worstA2) + ' points of the pot (limit 0.001)')
    Check 'fixes 5.21' 'rule A1: the interval of this PC meets the JavaScript interval recorded on Linux' ($answered -and $a1) ('largest gap between the intervals ' + (Num $worstGap) + ' chips (negative: they overlap; limit ' + $tol + ')')
    Check 'fixes 5.21' 'rule A3: below 0.5 points of the pot at 1,000 iterations' ($answered -and $a3) 'double evaluation at 1,000 iterations, every preset and thread count'
    Add-Check 'fixes 5.21' 'heads-up solver on this PC: instruction set, threads, differences from the JavaScript core' 'info' ($info -join '; ')
  }
}

Run-Section '5.22' {
  # What 5.22 added (FINAL-REPORT-5.22.md): rbes as the automatic trainer (item 1), the long-run kit (item 2), six-max
  # position names (item 3). The reference files were recorded from the Linux build by tools\windows522_data.js.
  $dir522 = Join-Path $Root 'validation\5.22\windows'; $d = Read-Json (Join-Path $dir522 'data522.json')
  $pageFile = Join-Path $Root 'EightMax-Offline.html'; $page = ''; if (Test-Path -LiteralPath $pageFile) { $page = [System.IO.File]::ReadAllText($pageFile, [System.Text.Encoding]::UTF8) }
  # ---- item 3: the page and mwcli's exported report
  $six = "6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']"; $eight = "8: ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']"
  Check '5.22' 'the page holds the one table of position names (six seats UTG, HJ, CO, BTN, SB, BB; eight seats unchanged)' ($page.Contains('const POSITION_NAMES = Object.freeze({') -and $page.Contains($six) -and $page.Contains($eight) -and $page.Contains('function positionLabel(stored, table)')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  try {
    $mon = Join-Path $work 'monitor522-six'
    $r = Invoke-Exe $mwcli @('--monitor', (Join-Path $dir522 'six-seat.spec.json'), $mon, 'updates=200', 'first=200', 'threads=2', 'eval=sampled', 'samples=300', 'keep=last') @{} 1800
    $a = Read-Json (Join-Path $mon 'analytics.json'); $names = @()
    if ($a) { $names = @(@($a.evaluations)[-1].evaluation.seats | ForEach-Object { [string]$_.position }) }
    Check '5.22' 'mwcli.exe names the six seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report' ($r.exit -eq 0 -and (($names -join ',') -eq 'UTG,HJ,CO,BTN,SB,BB')) ('exit ' + $r.exit + ', ' + $r.seconds + ' s; positions in analytics.json: ' + ($names -join ', ')) '' (Run-Evidence $r 'mwcli --monitor six-seat.spec.json')
  } catch { Add-Check '5.22' 'mwcli.exe names the six seats of a six-seat preflop study UTG, HJ, CO, BTN, SB, BB in its exported report' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- item 1: the page, the states, the host
  Check '5.22' 'the page holds the trainer rule and the Trainer setting' ($page.Contains('EM.chooseTrainer=function') -and $page.Contains('id="rv-trainer"') -and $page.Contains("EM.RBES_MIN_HANDS=10") -and $page.Contains('rbes is refused with ')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  $page = ''
  if (-not $d) {
    foreach ($n in @('the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)', 'a frozen rbes batch writes the Linux state with one thread and with every logical processor', 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier')) { Add-Check '5.22' $n 'untested' 'validation\5.22\windows\data522.json is missing or unreadable' }
  } else {
    try {
      $ok = $true; $lines = @()
      foreach ($k in @('rbes', 'default')) {
        $f = Join-Path $work ('ref522-' + $k + '.state'); $r = Invoke-Exe $mwcli @((Join-Path $dir522 ($k + '.spec.json')), '400', '1', $f, '256') @{} 1800
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }; $want = [string]$d.trainer.states.$k.sha256
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ($k + ': exit ' + $r.exit + ', ' + $got + ' (Linux ' + $want + ')')
      }
      Check '5.22' 'the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)' $ok ($lines -join '; ')
      $ok = $true; $lines = @()
      foreach ($t in @(@(1, $logical) | Sort-Object -Unique)) {
        $f = Join-Path $work ('ref522-batch-' + $t + '.state'); $r = Invoke-Exe $mwcli @((Join-Path $dir522 'rbes-batch.spec.json'), '100', [string]$t, $f, '256') @{} 1800
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }; $want = [string]$d.trainer.states.rbesBatch1.sha256
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ('' + $t + ' thread(s): exit ' + $r.exit + ', ' + $got)
      }
      Check '5.22' 'a frozen rbes batch writes the Linux state with one thread and with every logical processor' $ok (($lines -join '; ') + ' (Linux ' + [string]$d.trainer.states.rbesBatch1.sha256 + ')')
    } catch { Add-Check '5.22' 'the reference study: the rbes and default states of mwcli.exe equal the Linux states (one thread)' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
    try { & {
      $prof = Join-Path $work 'profile522'; [void](New-Item -ItemType Directory -Force -Path $prof)
      $port = Get-Random -Minimum 20000 -Maximum 45000; $b = 'http://127.0.0.1:' + $port
      $p = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $prof; HOME = $prof; EIGHTMAX_GPU = 'off' }
      try {
        $info = $null; $tries = 0
        while (-not $info -and $tries -lt 300 -and -not $p.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($b + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
        if (-not $info) { Add-Check '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' 'failed' ('EightMax.exe did not answer on ' + $b); return }
        $got = @{}; $est = ''
        foreach ($k in @('rbes', 'default')) {
          $specText = [System.IO.File]::ReadAllText((Join-Path $dir522 ($k + '.spec.json')), [System.Text.Encoding]::UTF8)
          $r = Http-Post ($b + '/api/mw/init') $specText 120000; $j = Parse-Json $r.body
          if ($r.status -eq 200 -and $j -and $j.engine) { $got[$k] = [string]$j.engine.studyId; if ($k -eq 'rbes' -and $j.engine.trainer) { $est = [string]$j.engine.trainer.estimator } } else { $got[$k] = 'status ' + $r.status }
          $null = Http-Post ($b + '/api/mw/free') '{}' 30000
        }
        $ok = ($got['rbes'] -eq [string]$d.trainer.hostRbesStudyId -and $got['default'] -eq [string]$d.trainer.defaultStudyId -and $est -like 'Rao-Blackwellised*')
        Check '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' $ok ('rbes study ' + $got['rbes'] + ' (page ' + [string]$d.trainer.hostRbesStudyId + '), estimator ' + $est + '; default study ' + $got['default'] + ' (5.21 ' + [string]$d.trainer.defaultStudyId + ')')
      } finally { Stop-Child $p }
    } } catch { Add-Check '5.22' 'EightMax.exe derives the rbes study identifier the page computes and keeps the default study identifier' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  }
  # ---- item 2: the self-check of the long comparison
  $eqtime = Join-Path $Root 'eqtime.exe'
  try {
    $out = Join-Path $work 'eqtime-rbes-long-quick'
    $wantBuild = [string]$report.build; if (-not $wantBuild) { $wantBuild = ((Invoke-Exe $eqtime @('--build-id') @{} 60).out.Trim() -replace '^EightMaxBuild=', '') }   # the integrity section did not run
    $r = Invoke-Exe $eqtime @('rbes-long', '--quick', '--out', $out) @{} 3600
    $doc = Read-Json (Join-Path $out 'summary.json'); $ok = $false; $detail = 'exit ' + $r.exit + ', ' + $r.seconds + ' s'
    if ($doc) {
      $ok = ($r.exit -eq 0 -and [bool]$doc.quick -and [int]$doc.errors -eq 0 -and [bool]$doc.selfCheck.passed -and [int]$doc.selfCheck.compared -eq 12 -and [int]$doc.selfCheck.identical -eq 12 -and [string]$doc.engineBuild -eq $wantBuild)
      $detail += '; rows ' + $doc.rows + ', errors ' + $doc.errors + '; self-check L1: ' + $doc.selfCheck.identical + ' of ' + $doc.selfCheck.compared + ' values identical to the 5.13 Linux build ' + [string]$doc.selfCheck.differing + '; build ' + $doc.engineBuild
    } else { $detail += '; no readable summary.json: ' + (Clip $r.err.Trim() 600) }
    Check '5.22' 'item 2 self-check L1 on this PC: eqtime.exe rbes-long --quick reproduces the 5.13 Linux values' $ok $detail '' (Run-Evidence $r 'eqtime rbes-long --quick')
  } catch { Add-Check '5.22' 'item 2 self-check L1 on this PC: eqtime.exe rbes-long --quick reproduces the 5.13 Linux values' 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  # ---- item 1, information: memory and the table limit on this PC
  try {
    $lines = @()
    foreach ($k in @('default', 'rbes')) {
      $mon = Join-Path $work ('monitor522-memory-' + $k)
      $r = Invoke-Exe $mwcli @('--monitor', (Join-Path $dir522 ('memory-' + $k + '.spec.json')), $mon, 'updates=10000000', 'seconds=20', ('threads=' + $logical), 'memory=224', 'eval=none', 'keep=last') @{} 1800
      $a = Read-Json (Join-Path $mon 'analytics.json'); $e = $null; if ($a) { $e = @($a.evaluations)[-1] }
      if ($e) { $lines += ($k + ': ' + $e.updates + ' updates in ' + (Num ([double]$e.trainSeconds)) + ' s, peak ' + (Num ([double]$e.peakRssMiB)) + ' MiB (process ' + $r.peakMiB + ' MiB), table ' + (Num ([double]$e.tableMiB)) + ' MiB, stop: ' + [string]$a.stop.reason) }
      else { $lines += ($k + ': exit ' + $r.exit + ', no analytics.json') }
    }
    Add-Check '5.22' 'memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)' 'info' ($lines -join '; ')
  } catch { Add-Check '5.22' 'memory and table limit of rbes and the default trainer on this PC (224 MiB, every logical processor)' 'info' ($_.Exception.Message) }
}

Run-Section '5.23' {
  # What 5.23 added (FINAL-REPORT-5.23.md): mwcli --memory523 and the two measurements of plan-5.23.json. The reference
  # file was recorded from the Linux build by tools\windows523_data.js.
  $dir523 = Join-Path $Root 'validation\5.23\windows'; $d = Read-Json (Join-Path $dir523 'data523.json')
  $specDir = Join-Path $Root 'source\tools\kit523\specs'; $studies = @('turn8-all-default', 'turn8-all-rbes', 'river8-all-default', 'river8-all-rbes')
  $n1 = 'mwcli.exe --memory523 saves the Linux states of the four studies of measurement B (48 MiB, one thread)'
  $n2 = 'G1: the state of mwcli.exe --memory523 equals the final checkpoint of mwcli.exe --monitor (every logical processor)'
  if (-not $d) { Add-Check '5.23' $n1 'untested' 'validation\5.23\windows\data523.json is missing or unreadable' }
  else {
    try {
      $ok = $true; $lines = @()
      foreach ($k in $studies) {
        $f = Join-Path $work ('mem523-' + $k + '.state'); $res = Join-Path $work ('mem523-' + $k + '.json')
        $r = Invoke-Exe $mwcli @('--memory523', (Join-Path $specDir ($k + '.json')), $res, 'memory=48', 'threads=1', 'seconds=3600', ('save=' + $f)) @{} 3600
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }; $want = [string]$d.states.$k.sha256
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ($k + ': exit ' + $r.exit + ', ' + $got + ' (Linux ' + $want + ')')
      }
      Check '5.23' $n1 $ok ($lines -join '; ')
    } catch { Add-Check '5.23' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  }
  try {
    $ok = $true; $lines = @()
    foreach ($k in $studies) {
      $spec = Join-Path $specDir ($k + '.json'); $f = Join-Path $work ('g1-' + $k + '.state'); $res = Join-Path $work ('g1-' + $k + '.json'); $mon = Join-Path $work ('g1-monitor-' + $k)
      $r1 = Invoke-Exe $mwcli @('--memory523', $spec, $res, 'memory=48', ('threads=' + $logical), 'seconds=3600', ('save=' + $f)) @{} 3600
      $r2 = Invoke-Exe $mwcli @('--monitor', $spec, $mon, 'updates=10000000', 'seconds=3600', ('threads=' + $logical), 'memory=48', 'eval=none', 'keep=last') @{} 3600
      $a = Read-Json (Join-Path $mon 'analytics.json'); $ck = ''; if ($a -and $a.finalCheckpoint) { $ck = Join-Path $mon (Split-Path -Leaf ([string]$a.finalCheckpoint)) }
      $h1 = ''; if (Test-Path -LiteralPath $f) { $h1 = Sha256 $f }; $h2 = ''; if ($ck -and (Test-Path -LiteralPath $ck)) { $h2 = Sha256 $ck }
      if ($r1.exit -ne 0 -or $r2.exit -ne 0 -or -not $h1 -or $h1 -ne $h2) { $ok = $false }
      $lines += ($k + ': --memory523 exit ' + $r1.exit + ' ' + $h1 + ', --monitor exit ' + $r2.exit + ' ' + $h2)
    }
    Check '5.23' $n2 $ok ($logical.ToString() + ' threads; ' + ($lines -join '; '))
  } catch { Add-Check '5.23' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the measurement check passes on this PC (both measurements of plan-5.23.json in their quick form)'
  try {
    $ps = (Get-Process -Id $PID).Path; $out = Join-Path $work 'measurement-check'
    $r = Invoke-Exe $ps @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Root 'source\tools\kit523\check.ps1'), '-OutDir', $out) @{} 3600
    $ok = ($r.exit -eq 0 -and $r.out.Contains('Measurement check: 1,024 s part exit 0, memory part exit 0: PASSED') -and $r.out.Contains('12 of 12 identical: PASSED'))
    Check '5.23' $n3 $ok ('exit ' + $r.exit + ', ' + $r.seconds + ' s') '' (Run-Evidence $r 'kit523\check.ps1')
  } catch { Add-Check '5.23' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'peak memory of mwcli.exe --memory523 on turn8-all at 224 MiB, both trainers, every logical processor'
  try {
    $lines = @()
    foreach ($k in @('turn8-all-default', 'turn8-all-rbes')) {
      $res = Join-Path $work ('peak523-' + $k + '.json')
      $r = Invoke-Exe $mwcli @('--memory523', (Join-Path $specDir ($k + '.json')), $res, 'memory=224', ('threads=' + $logical), 'seconds=120') @{} 1800
      $j = Read-Json $res
      if ($j) { $lines += ($k + ': ' + $j.updates + ' updates, table ' + (Num ([double]$j.tableMiB)) + ' MiB, stop ' + [string]$j.stop.reason + ', peak ' + (Num ([double]$j.peakMiB)) + ' MiB (after training ' + (Num ([double]$j.peakRssMiB.trained)) + ' MiB; state ' + (Num ([double]$j.exportMiB)) + ' MiB)') }
      else { $lines += ($k + ': exit ' + $r.exit + ', no result') }
    }
    Add-Check '5.23' $n4 'info' ($lines -join '; ')
  } catch { Add-Check '5.23' $n4 'info' ($_.Exception.Message) }
}

Run-Section '5.24' {
  # What 5.24 changed (FINAL-REPORT-5.24.md): the cap of 1,536 MiB on the automatic choice of rbes is removed. The
  # reference file was recorded from the Linux build by tools\windows524_data.js.
  $n1 = 'the page holds the 5.24 trainer rule (Automatic may choose rbes up to 2,048 MiB)'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = $page.Contains('EM.RBES_AUTO_MAX_BUDGET_MIB=2048;') -and -not $page.Contains('EM.RBES_AUTO_MAX_BUDGET_MIB=1536') -and $page.Contains('EM.chooseTrainer=function') -and $page.Contains('EM.RBES_MIN_HANDS=10') -and $page.Contains('rbes is refused with ')
    Check '5.24' $n1 $ok ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.24' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the Automatic study at 2,048 MiB (rbes) trains to the Linux state with one thread and with every logical processor'
  $d = Read-Json (Join-Path $Root 'validation\5.24\windows\data524.json')
  if (-not $d) { Add-Check '5.24' $n2 'untested' 'validation\5.24\windows\data524.json is missing or unreadable' }
  else {
    try {
      $spec = Join-Path $Root ([string]$d.state.spec).Replace('/', '\'); $want = [string]$d.state.sha256; $ok = ([string]$d.trainer -eq 'rbes'); $lines = @()
      foreach ($t in @(1, $logical)) {
        $f = Join-Path $work ('auto2048-' + $t + '.state')
        $r = Invoke-Exe $mwcli @($spec, [string]$d.state.updates, [string]$t, $f, [string]$d.state.memoryMiB) @{} 1800
        $got = ''; if (Test-Path -LiteralPath $f) { $got = Sha256 $f }
        if ($r.exit -ne 0 -or $got -ne $want) { $ok = $false }; $lines += ([string]$t + ' thread(s): exit ' + $r.exit + ', ' + $got)
      }
      Check '5.24' $n2 $ok (($lines -join '; ') + ' (Linux ' + $want + ')')
    } catch { Add-Check '5.24' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  }
  $n3 = 'allow_defender524.ps1 -CheckOnly: the four programs match SHA256SUMS.txt'
  if ($SkipIntegrity -and -not (Test-Path -LiteralPath (Join-Path $Root 'SHA256SUMS.txt'))) { Add-Check '5.24' $n3 'skipped' '-SkipIntegrity was given and this folder has no SHA256SUMS.txt (it is not a packaged release)' }
  else { try {
    $ps = (Get-Process -Id $PID).Path
    $r = Invoke-Exe $ps @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Root 'source\tools\allow_defender524.ps1'), '-CheckOnly', '-Root', $Root) @{} 600
    $ok = ($r.exit -eq 0 -and $r.out.Contains('4 of 4 programs match SHA256SUMS.txt'))
    Check '5.24' $n3 $ok ('exit ' + $r.exit + ', ' + $r.seconds + ' s') '' (Run-Evidence $r 'allow_defender524.ps1 -CheckOnly')
  } catch { Add-Check '5.24' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') } }
}

Run-Section '5.25' {
  # What 5.25 changed in the page (FINAL-REPORT-5.25.md, item 5): the First in row shows BB, disabled, with its note.
  $n1 = 'the page shows BB in the First in row as a disabled seat with the note "BB wins if everyone folds"'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = $page.Contains('id="dp-first-bb" disabled aria-disabled="true" title="BB wins if everyone folds"') -and $page.Contains('id="dp-first-bb-note">BB wins if everyone folds</span>')
    Check '5.25' $n1 $ok ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.25' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the release folder carries WINDOWS-CI-5.24.md and DEFENDER-REPORT-5.25.md'
  try {
    $a = Join-Path $Root 'WINDOWS-CI-5.24.md'; $b = Join-Path $Root 'DEFENDER-REPORT-5.25.md'
    $ok = (Test-Path -LiteralPath $a) -and (Test-Path -LiteralPath $b)
    if ($ok) { $ok = ([System.IO.File]::ReadAllText($b)).Contains('wdsi/filesubmission') }
    Check '5.25' $n2 $ok ('WINDOWS-CI-5.24.md ' + (Test-Path -LiteralPath $a) + ', DEFENDER-REPORT-5.25.md ' + (Test-Path -LiteralPath $b))
  } catch { Add-Check '5.25' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the measurement launchers of 5.25 and their scripts are present (kit525)'
  try {
    $need = @('Run 5.25 grouped rbes comparison.bat', 'Run 5.25 rbes uniform check.bat', 'source\tools\kit525\common.ps1', 'source\tools\kit525\group256.ps1', 'source\tools\kit525\uniform.ps1', 'source\tools\kit525\uniform-reference.json')
    $missing = @($need | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $specs = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\tools\kit525\specs') -Filter '*.json' -ErrorAction SilentlyContinue).Count
    Check '5.25' $n3 ($missing.Count -eq 0 -and $specs -eq 40) ('missing: ' + ($missing -join ', ') + '; specs ' + $specs + ' of 40')
  } catch { Add-Check '5.25' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.26' {
  # What 5.26 changed (FINAL-REPORT-5.26.md): a read-only three-way estimate in the chart model, the fitting tools and the
  # PC kit of items 9 and 10. The charts shown first are the 5.18 charts, byte for byte.
  $n1 = 'the page carries the read-only three-way estimate (estShare3)'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.26' $n1 ($page.Contains('function estShare3(id, reach)') -and $page.Contains('estShare, estShare3, setSolved')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.26' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes (the 5.18 charts stay first)'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.26' $n2 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.26' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the PC kit of items 9 and 10 is complete and pins Node.js by SHA-256'
  try {
    $need = @('Run 5.26 preflop fit on this PC.bat', 'source\tools\pf526.js', 'source\tools\pc526.js', 'source\tools\kit526\run.ps1', 'source\tools\kit526\flops-check.json', 'source\tools\kit526\benchmark-compare.json')
    $missing = @($need | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $ok = $missing.Count -eq 0
    if ($ok) {
      $ps = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit526\run.ps1'))
      $fl = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit526\flops-check.json'))
      $ok = $ps.Contains('4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3') -and ([regex]::Matches($fl, '"[2-9TJQKA][shdc][2-9TJQKA][shdc][2-9TJQKA][shdc]"').Count -eq 164)
    }
    Check '5.26' $n3 $ok ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.26' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the release folder carries plan-5.26.json, CONVERGENCE-5.26.md and WINDOWS-CI-5.25.md'
  try {
    $missing = @(@('plan-5.26.json', 'CONVERGENCE-5.26.md', 'WINDOWS-CI-5.25.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.26' $n4 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.26' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.27' {
  # What 5.27 changed (FINAL-REPORT-5.27.md): the native pot check of postflop cash studies with unequal earlier
  # contributions (item 16), a measurement-only chart model, and the PC kit of items 12 and 14.
  $n1 = 'mwcli.exe refuses a cash study with unequal earlier contributions written without potInputs, with the reason, and trains it with potInputs'
  try {
    $dir = Join-Path $Root 'validation\5.27\windows\i16'; $o1 = Join-Path $work 'i16-old.state'; $o2 = Join-Path $work 'i16-new.state'
    Remove-Item -LiteralPath $o1, $o2 -Force -ErrorAction SilentlyContinue
    $r1 = Invoke-Exe $mwcli @((Join-Path $dir 'old.json'), '20', '1', $o1, '1024') @{} 300
    $r2 = Invoke-Exe $mwcli @((Join-Path $dir 'new.json'), '20', '1', $o2, '1024') @{} 300
    $ok = ($r1.exit -eq 1) -and (($r1.err + $r1.out).Contains('the earlier contributions are not in the spec (written before 5.27)')) -and (-not (Test-Path -LiteralPath $o1)) -and ($r2.exit -eq 0) -and (Test-Path -LiteralPath $o2)
    Check '5.27' $n1 $ok ('old.json exit ' + $r1.exit + ', new.json exit ' + $r2.exit + '; ' + ($r1.err.Trim() -replace '\s+', ' '))
  } catch { Add-Check '5.27' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the page writes potInputs and carries the measurement model cash-5.27-sl-v1'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.27' $n2 ($page.Contains('spec.potInputs={prior:rules.prior.slice()') -and $page.Contains("const MODEL27SL = 'cash-5.27-sl-v1'")) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.27' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.27' $n3 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.27' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the PC kit of items 12 and 14 is complete and pins Node.js by SHA-256'
  try {
    $need = @('Run 5.27 cash checks on this PC.bat', 'source\tools\pf527.js', 'source\tools\pc527.js', 'source\tools\kit527\run.ps1', 'source\tools\kit527\refs.json', 'source\tools\kit527\flops.json', 'validation\5.27\c14\rghuflop-rungs.sh')
    $missing = @($need | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $ok = $missing.Count -eq 0
    if ($ok) {
      $ps = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit527\run.ps1'))
      $fl = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit527\flops.json'))
      $ok = $ps.Contains('4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3') -and ([regex]::Matches($fl, '"text":"[2-9TJQKA][shdc][2-9TJQKA][shdc][2-9TJQKA][shdc]"').Count -eq 164)
    }
    Check '5.27' $n4 $ok ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.27' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the release folder carries plan-5.27.json, CONVERGENCE-5.27.md and WINDOWS-CI-5.26.md'
  try {
    $missing = @(@('plan-5.27.json', 'CONVERGENCE-5.27.md', 'WINDOWS-CI-5.26.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.27' $n5 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.27' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.28' {
  # What 5.28 changed (FINAL-REPORT-5.28.md): Automatic chooses rbes for raked heads-up flop studies (item 2), the chart
  # model cash-5.28-pt-v1 and its library (item 3), and the thread limit of the long launchers (item 5).
  $n1 = 'mwcli.exe trains the page''s raked heads-up flop study with rbes (trainer-rule-5.28-v1) and writes a cash state'
  try {
    $spec = Join-Path $Root 'validation\5.28\windows\rf\rbes.json'; $o1 = Join-Path $work 'rf-rbes.state'
    Remove-Item -LiteralPath $o1 -Force -ErrorAction SilentlyContinue
    $js = [System.IO.File]::ReadAllText($spec)
    $r1 = Invoke-Exe $mwcli @($spec, '20000', '1', $o1, '512') @{} 600
    $magic = ''; if (Test-Path -LiteralPath $o1) { $b = [System.IO.File]::ReadAllBytes($o1); $magic = [System.Text.Encoding]::ASCII.GetString($b, 0, 5) }
    $ok = $js.Contains('"estimator":"rbes"') -and $js.Contains('"rake":{"rate":0.05,"cap":1}') -and ($r1.exit -eq 0) -and ($magic -eq 'EMMC4') -and $r1.out.Contains('"iterations":20000')
    Check '5.28' $n1 $ok ('exit ' + $r1.exit + ', state ' + $magic + '; ' + ($r1.err.Trim() -replace '\s+', ' '))
  } catch { Add-Check '5.28' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the page carries trainer-rule-5.28-v1 and the chart model cash-5.28-pt-v1 with its library'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.28' $n2 ($page.Contains("EM.TRAINER_RULE='trainer-rule-5.28-v1'") -and $page.Contains("const MODEL28PT = 'cash-5.28-pt-v1'") -and $page.Contains('EM.DEEP_LIB528 = ')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.28' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the chart libraries of 5.18, 5.19 and 5.20 keep their bytes and lib_deeplib528.js has those of 5.28'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.28' $n3 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.28' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the thread limit is read and refused with a reason when bad, and a program started inside it inherits its affinity'
  try {
    $lib = Join-Path $Root 'source\tools\threadlimit-lib.ps1'; $tl = Join-Path $Root 'source\tools\threadlimit.ps1'
    $total = [Environment]::ProcessorCount
    $probe = { param($v, $cmd) $old = $env:EIGHTMAX_THREADS; $env:EIGHTMAX_THREADS = $v; try { (& powershell.exe -NoProfile -ExecutionPolicy Bypass -Command $cmd 2>&1 | Out-String).Trim() } finally { $env:EIGHTMAX_THREADS = $old } }
    $get = ". '" + $lib + "'; try { (Get-EightMaxThreadLimit '').Limit } catch { 'refused: ' + `$_.Exception.Message }"
    $a2 = & $probe '2' $get; $aAll = & $probe 'all' $get; $aBad = & $probe 'two' $get
    $aff = & $probe '1' (". '" + $lib + "'; `$null = Set-EightMaxThreadLimit ''; (& powershell.exe -NoProfile -Command '[System.Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity.ToInt64()' | Out-String).Trim()")
    $pr = & $probe '2' ("& '" + $tl + "'")
    $affOk = if ($total -gt 1) { ($aff -split "`n")[-1].Trim() -eq '1' } else { $true }
    $ok = ($a2 -eq '2') -and ($aAll -eq [string]$total) -and $aBad.StartsWith('refused: ') -and $aBad.Contains('give a whole number from 1 to') -and $affOk -and ($pr -match ('EMLIMIT 3 2 ' + $total + ' 1'))
    Check '5.28' $n4 $ok ('EIGHTMAX_THREADS=2: ' + $a2 + '; all: ' + $aAll + ' of ' + $total + '; two: ' + $aBad + '; affinity of a program started inside a limit of 1: ' + (($aff -split "`n")[-1].Trim()) + '; threadlimit.ps1: ' + $pr + '; this run: EIGHTMAX_THREADS=' + $env:EIGHTMAX_THREADS)
  } catch { Add-Check '5.28' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the release folder carries plan-5.28.json, CONVERGENCE-5.28.md and WINDOWS-CI-5.27.md'
  try {
    $missing = @(@('plan-5.28.json', 'CONVERGENCE-5.28.md', 'WINDOWS-CI-5.27.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.28' $n5 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.28' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.29' {
  # What 5.29 changed (FINAL-REPORT-5.29.md): the chart model pf-5.29-3w-v1 (one correction in three-way pots, item 8; no
  # library of it is shipped until the PC results return) and the PC kit of the three-way measurement (items 7 to 9).
  $n1 = 'mwcli.exe trains a three-way flop of the 5.29 kit and gives the per-hand values of the first seat to act'
  try {
    $spec = Join-Path $Root 'validation\5.29\windows\three\spec.json'; $req = Join-Path $Root 'validation\5.29\windows\three\req.json'; $o1 = Join-Path $work 'three.state'
    Remove-Item -LiteralPath $o1 -Force -ErrorAction SilentlyContinue
    $r1 = Invoke-Exe $mwcli @($spec, '2000', '1', $o1, '512') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 900
    $o2 = Join-Path $work 'three2.state'; Remove-Item -LiteralPath $o2 -Force -ErrorAction SilentlyContinue
    $r3 = Invoke-Exe $mwcli @($spec, '2000', '2', $o2, '512') @{ EIGHTMAX_THREAD_CHOICE = 'fixed' } 900
    $same = (Test-Path -LiteralPath $o1) -and (Test-Path -LiteralPath $o2) -and ((Get-FileHash -Algorithm SHA256 -LiteralPath $o1).Hash -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $o2).Hash)
    $magic = ''; if (Test-Path -LiteralPath $o1) { $b = [System.IO.File]::ReadAllBytes($o1); $magic = [System.Text.Encoding]::ASCII.GetString($b, 0, 4) }
    $r2 = Invoke-Exe $mwcli @('--ev', $spec, $o1, $req, '512') @{} 900
    $ev = $null; try { $ev = $r2.out | ConvertFrom-Json } catch { }
    $hands = @(); if ($ev) { $hands = @($ev.hands) }
    $finite = @($hands | Where-Object { $_.mixed -ne $null -and -not [double]::IsNaN([double]$_.mixed) }).Count
    $ok = ($r1.exit -eq 0) -and ($magic -eq 'EMMW') -and $r1.out.Contains('"trainingDeals":64000') -and ($r3.exit -eq 0) -and $same -and ($r2.exit -eq 0) -and $ev -and ([string]$ev.status -eq 'completed') -and ($hands.Count -eq 4) -and ($finite -eq 4)
    $first = ''; if ($hands.Count -gt 0) { $first = 'first hand ' + (@($hands[0].cards) -join ',') + ' mixed ' + [string]$hands[0].mixed }
    Check '5.29' $n1 $ok ('train exit ' + $r1.exit + ', state ' + $magic + '; on 2 threads exit ' + $r3.exit + ', the same state: ' + $same + '; ev exit ' + $r2.exit + ', status ' + $(if ($ev) { [string]$ev.status } else { 'unreadable' }) + ', ' + $hands.Count + ' hands; ' + $first + '; ' + (($r1.err + ' ' + $r2.err).Trim() -replace '\s+', ' '))
  } catch { Add-Check '5.29' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the page carries the chart model pf-5.29-3w-v1 and no library 5.29 (the 5.18 charts stay first)'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    Check '5.29' $n2 ($page.Contains("const MODEL29 = 'pf-5.29-3w-v1'") -and $page.Contains('EM.DEEP_LIB = ') -and $page.Contains('EM.DEEP_LIB6 = ') -and -not $page.Contains('EM.DEEP_LIB529')) ('EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.29' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    Check '5.29' $n3 ($bad.Count -eq 0) ('changed: ' + ($bad -join ', '))
  } catch { Add-Check '5.29' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the PC kit of items 7 to 9 is complete and pins Node.js by SHA-256'
  try {
    $files = @('Run 5.29 three-way check on this PC.bat', 'source\tools\kit529\run.ps1', 'source\tools\kit529\flops.json', 'source\tools\pc529.js', 'source\tools\pf529.js', 'source\tools\pf519.js', 'source\tools\threadlimit-lib.ps1', 'plan-5.29.json')
    $missing = @($files | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    $run = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit529\run.ps1'))
    $fl = Read-Json (Join-Path $Root 'source\tools\kit529\flops.json'); $flops = @(); if ($fl) { $flops = @($fl.flops) }
    $nF = @($flops | Where-Object { $_.set -eq 'F' }).Count; $nH = @($flops | Where-Object { $_.set -eq 'H' }).Count; $distinct = @($flops | ForEach-Object { $_.text } | Sort-Object -Unique).Count
    $ok = ($missing.Count -eq 0) -and $run.Contains('4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3') -and $run.Contains('pc529.js') -and ($nF -eq 32) -and ($nH -eq 32) -and ($distinct -eq 64) -and ([int]$fl.seed -eq 5290001)
    Check '5.29' $n4 $ok ('missing: ' + ($missing -join ', ') + '; flops F ' + $nF + ', H ' + $nH + ', distinct ' + $distinct)
  } catch { Add-Check '5.29' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the release folder carries plan-5.29.json, CONVERGENCE-5.29.md and WINDOWS-CI-5.28.md'
  try {
    $missing = @(@('plan-5.29.json', 'CONVERGENCE-5.29.md', 'WINDOWS-CI-5.28.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.29' $n5 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.29' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.30' {
  # What 5.30 changed (FINAL-REPORT-5.30.md): the fixed weighted flop set flopset-5.30-v1 (item 10) and the benchmark of
  # set-5.30-v1 on it (item 11). Values only: no chart model, chart library or correction table comes from it.
  $n1 = 'the fixed flop set flopset-5.30-v1 is shipped: two disjoint sets of 64 flops, weights adding up to 22,100, none of the 164 reference flops'
  try {
    $f = Join-Path $Root 'source\tools\kit530\flopset.json'; $fs = Read-Json $f; $ref = Read-Json (Join-Path $Root 'source\tools\kit526\flops-check.json')
    $refTexts = @(); if ($ref) { $refTexts = @($ref.flops | ForEach-Object { [string]$_ }) }
    $sets = @(); if ($fs) { $sets = @($fs.sets) }
    $detail = @(); $ok = $fs -and ([string]$fs.method -eq 'flopset-5.30-v1') -and ([int]$fs.K -eq 64) -and ($sets.Count -eq 2) -and ($refTexts.Count -eq 164)
    $all = @()
    foreach ($st in $sets) {
      $fl = @($st.flops); $w = 0; $whole = $true; foreach ($x in $fl) { $w += [double]$x.weight; if ([double]$x.weight -ne [math]::Floor([double]$x.weight) -or [double]$x.weight -le 0) { $whole = $false } }
      $texts = @($fl | ForEach-Object { [string]$_.text }); $inRef = @($texts | Where-Object { $refTexts -contains $_ }).Count; $all += $texts
      $ok = $ok -and ($fl.Count -eq 64) -and ($w -eq 22100) -and $whole -and ($inRef -eq 0) -and (@($texts | Sort-Object -Unique).Count -eq 64)
      $detail += ('set ' + $st.set + ': ' + $fl.Count + ' flops, weight ' + $w + ', reference flops in it ' + $inRef)
    }
    $ok = $ok -and (@($all | Sort-Object -Unique).Count -eq 128)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $ok = $ok -and ($hash -eq '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe')
    Check '5.30' $n1 $ok (($detail -join '; ') + '; distinct ' + @($all | Sort-Object -Unique).Count + '; SHA-256 ' + $hash)
  } catch { Add-Check '5.30' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'no chart comes from the flop set: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library 5.30'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not ($want.ContainsKey($_.Name) -or ($_.Name -eq 'lib_deeplib531.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772') -or ($_.Name -eq 'lib_deeplib535.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697')) } | ForEach-Object { $_.Name })   # 5.33: its library of pf-5.31-fs-v1 is allowed   # 5.35: and the round-2 library
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = ($bad.Count -eq 0) -and ($extra.Count -eq 0) -and $page.Contains('EM.DEEP_LIB = ') -and $page.Contains('EM.DEEP_LIB6 = ') -and -not $page.Contains('EM.DEEP_LIB530') -and -not $page.Contains('set-5.30-v1')
    Check '5.30' $n2 $ok ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', ') + '; EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.30' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the 5.29 three-way kit is shipped unchanged'
  try {
    $want = @{ 'source\tools\kit529\flops.json' = '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727'; 'source\tools\kit529\run.ps1' = '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee'; 'source\tools\pc529.js' = '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4'; 'source\tools\pf529.js' = '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b'; 'Run 5.29 three-way check on this PC.bat' = '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.30' $n3 ($bad.Count -eq 0) ('changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.30' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the release folder carries plan-5.30.json, CONVERGENCE-5.30.md and WINDOWS-CI-5.29.md'
  try {
    $missing = @(@('plan-5.30.json', 'CONVERGENCE-5.30.md', 'WINDOWS-CI-5.29.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.30' $n4 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.30' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.31' {
  # What 5.31 changed (FINAL-REPORT-5.31.md): the stratified fixed flop set flopset-5.31-v1 (Stage 0 of
  # EXTENSION-PROPOSAL-5.30.md), measured by item 10 and item 11 of 5.30 again. Values only: no chart model, chart library
  # or correction table comes from it.
  $n1 = 'the stratified flop set flopset-5.31-v1 is shipped: two disjoint sets of 64 flops (11 paired, 3 monotone, 30 two-tone, 20 rainbow), each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops'
  try {
    $f = Join-Path $Root 'source\tools\kit531\flopset.json'; $fs = Read-Json $f; $ref = Read-Json (Join-Path $Root 'source\tools\kit526\flops-check.json')
    $refTexts = @(); if ($ref) { $refTexts = @($ref.flops | ForEach-Object { [string]$_ }) }
    $sets = @(); if ($fs) { $sets = @($fs.sets) }
    $wantK = @{ 'paired' = 11; 'monotone' = 3; 'two-tone' = 30; 'rainbow' = 20 }; $wantW = @{ 'paired' = 3796; 'monotone' = 1144; 'two-tone' = 10296; 'rainbow' = 6864 }
    $detail = @(); $ok = $fs -and ([string]$fs.method -eq 'flopset-5.31-v1') -and ([int]$fs.K -eq 64) -and ($sets.Count -eq 2) -and ($refTexts.Count -eq 164)
    $all = @()
    foreach ($st in $sets) {
      $fl = @($st.flops); $w = 0; $whole = $true; $tagged = $true; $nS = @{}; $wS = @{}
      foreach ($x in $fl) {
        $wx = [double]$x.weight; $w += $wx; if ($wx -ne [math]::Floor($wx) -or $wx -le 0) { $whole = $false }
        $t = 'rainbow'; if ([string]$x.tags.paired -ne 'Unpaired') { $t = 'paired' } elseif ([string]$x.tags.suits -eq 'Monotone') { $t = 'monotone' } elseif ([string]$x.tags.suits -eq 'Two-tone') { $t = 'two-tone' }
        if ([string]$x.stratum -ne $t) { $tagged = $false }
        $nS[$t] = 1 + [int]$nS[$t]; $wS[$t] = $wx + [double]$wS[$t]
      }
      $strataOk = $true; foreach ($k in $wantK.Keys) { if ([int]$nS[$k] -ne $wantK[$k] -or [double]$wS[$k] -ne $wantW[$k]) { $strataOk = $false } }
      $texts = @($fl | ForEach-Object { [string]$_.text }); $inRef = @($texts | Where-Object { $refTexts -contains $_ }).Count; $all += $texts
      $ok = $ok -and ($fl.Count -eq 64) -and ($w -eq 22100) -and $whole -and $tagged -and $strataOk -and ($inRef -eq 0) -and (@($texts | Sort-Object -Unique).Count -eq 64)
      $detail += ('set ' + $st.set + ': ' + $fl.Count + ' flops, weight ' + $w + ', paired ' + [int]$nS['paired'] + ' (' + [double]$wS['paired'] + '), monotone ' + [int]$nS['monotone'] + ' (' + [double]$wS['monotone'] + '), two-tone ' + [int]$nS['two-tone'] + ' (' + [double]$wS['two-tone'] + '), rainbow ' + [int]$nS['rainbow'] + ' (' + [double]$wS['rainbow'] + '), strata as tagged ' + $tagged + ', reference flops in it ' + $inRef)
    }
    $ok = $ok -and (@($all | Sort-Object -Unique).Count -eq 128)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $ok = $ok -and ($hash -eq '56ff94ec95af8c93a2e12d6cc2721c5f181771bdb628195a1d0aab189bd93c24')
    Check '5.31' $n1 $ok (($detail -join '; ') + '; distinct ' + @($all | Sort-Object -Unique).Count + '; SHA-256 ' + $hash)
  } catch { Add-Check '5.31' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'no chart comes from the flop set: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and no chart comes from 5.31 (the library EM.DEEP_LIB531 is of 5.33: section 5.33)'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not ($want.ContainsKey($_.Name) -or ($_.Name -eq 'lib_deeplib531.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772') -or ($_.Name -eq 'lib_deeplib535.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697')) } | ForEach-Object { $_.Name })   # 5.33: its library of pf-5.31-fs-v1 is allowed   # 5.35: and the round-2 library
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = ($bad.Count -eq 0) -and ($extra.Count -eq 0) -and $page.Contains('EM.DEEP_LIB = ') -and $page.Contains('EM.DEEP_LIB6 = ') -and -not $page.Contains('flopset-5.31-v1')
    Check '5.31' $n2 $ok ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', ') + '; EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.31' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'flopset-5.30-v1, tools\pf530.js and the 5.29 three-way kit are shipped unchanged'
  try {
    $want = @{ 'source\tools\kit530\flopset.json' = '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe'; 'source\tools\pf530.js' = '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4'; 'source\tools\kit529\flops.json' = '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727'; 'source\tools\kit529\run.ps1' = '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee'; 'source\tools\pc529.js' = '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4'; 'source\tools\pf529.js' = '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b'; 'Run 5.29 three-way check on this PC.bat' = '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.31' $n3 ($bad.Count -eq 0) ('changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.31' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the release folder carries plan-5.31.json, CONVERGENCE-5.31.md and WINDOWS-CI-5.30.md'
  try {
    $missing = @(@('plan-5.31.json', 'CONVERGENCE-5.31.md', 'WINDOWS-CI-5.30.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.31' $n4 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.31' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.32' {
  # What 5.32 changed (FINAL-REPORT-5.32.md): the flop set flopset-5.32-v1 (texture by high-card group), measured by item 10
  # and item 11 again, decision D532; the Stage A kit for the PC; the role-based three-way correction pf-5.32-3r-v1 (a
  # tool-level value model, fitted on the 5.29 PC results) and its test kit for the PC. No chart model or library.
  $n1 = 'the flop set flopset-5.32-v1 is shipped: two disjoint sets of 64 flops, k-medoids inside texture by high-card group strata, each stratum weighing its raw weight, 22,100 in all, none of the 164 reference flops'
  try {
    $f = Join-Path $Root 'source\tools\kit532\flopset.json'; $fs = Read-Json $f; $ref = Read-Json (Join-Path $Root 'source\tools\kit526\flops-check.json')
    $refTexts = @(); if ($ref) { $refTexts = @($ref.flops | ForEach-Object { [string]$_ }) }
    $sets = @(); if ($fs) { $sets = @($fs.sets) }
    $wantT = @{ 'paired' = 3796; 'monotone' = 1144; 'two-tone' = 10296; 'rainbow' = 6864 }
    $wantS = @{}; $wantK = @{}; if ($fs) { foreach ($t in @($fs.strata)) { foreach ($g in @($t.groups)) { $wantS[[string]$t.texture + '/' + [string]$g.name] = [double]$g.rawWeight; $wantK[[string]$t.texture + '/' + [string]$g.name] = [int]$g.K } } }
    $sumT = @{}; foreach ($k in $wantS.Keys) { $t = $k.Split('/')[0]; $sumT[$t] = $wantS[$k] + [double]$sumT[$t] }
    $detail = @(); $ok = $fs -and ([string]$fs.method -eq 'flopset-5.32-v1') -and ([int]$fs.K -eq 64) -and ($sets.Count -eq 2) -and ($refTexts.Count -eq 164)
    foreach ($t in $wantT.Keys) { if ([double]$sumT[$t] -ne $wantT[$t]) { $ok = $false } }
    # 5.32 (fixed after the hosted run): a stratum may be merged (plan-5.32.json part1: a group that gets no flop joins its
    # neighbour, e.g. monotone/AK); each flop's stratum is the group of its texture that holds its high-card group, as
    # flopset.json lists it (strata[].groups[].groups, indices into A, K, QJ, T9), and the high-card group is read from its tags.
    $hcOf = @{ 'A-high' = 'A'; 'K-high' = 'K'; 'Q-high' = 'QJ'; 'J-high' = 'QJ'; 'T-high' = 'T9'; '9-high or lower' = 'T9' }
    $hcIdx = @{ 'A' = 0; 'K' = 1; 'QJ' = 2; 'T9' = 3 }
    $stratumOf = @{}; if ($fs) { foreach ($t in @($fs.strata)) { foreach ($g in @($t.groups)) { foreach ($i in @($g.groups)) { $stratumOf[[string]$t.texture + '/' + [string][int]$i] = [string]$t.texture + '/' + [string]$g.name } } } }
    $all = @()
    foreach ($st in $sets) {
      $fl = @($st.flops); $w = 0; $whole = $true; $tagged = $true; $nS = @{}; $wS = @{}
      foreach ($x in $fl) {
        $wx = [double]$x.weight; $w += $wx; if ($wx -ne [math]::Floor($wx) -or $wx -le 0) { $whole = $false }
        $t = 'rainbow'; if ([string]$x.tags.paired -ne 'Unpaired') { $t = 'paired' } elseif ([string]$x.tags.suits -eq 'Monotone') { $t = 'monotone' } elseif ([string]$x.tags.suits -eq 'Two-tone') { $t = 'two-tone' }
        $h = [string]$hcOf[[string]$x.tags.high]
        if (-not $h -or [string]$x.texture -ne $t -or [string]$x.highCardGroup -ne $h -or [string]$x.stratum -ne [string]$stratumOf[$t + '/' + [string]$hcIdx[$h]]) { $tagged = $false }
        $k = [string]$x.stratum; $nS[$k] = 1 + [int]$nS[$k]; $wS[$k] = $wx + [double]$wS[$k]
      }
      $strataOk = ($wantS.Count -ge 12); foreach ($k in $wantS.Keys) { if ([int]$nS[$k] -ne $wantK[$k] -or [double]$wS[$k] -ne $wantS[$k]) { $strataOk = $false } }
      foreach ($k in $nS.Keys) { if (-not $wantS.ContainsKey($k)) { $strataOk = $false } }
      $texts = @($fl | ForEach-Object { [string]$_.text }); $inRef = @($texts | Where-Object { $refTexts -contains $_ }).Count; $all += $texts
      $ok = $ok -and ($fl.Count -eq 64) -and ($w -eq 22100) -and $whole -and $tagged -and $strataOk -and ($inRef -eq 0) -and (@($texts | Sort-Object -Unique).Count -eq 64)
      $detail += ('set ' + $st.set + ': ' + $fl.Count + ' flops, weight ' + $w + ', ' + $nS.Count + ' strata each at its raw weight ' + $strataOk + ', strata as tagged ' + $tagged + ', reference flops in it ' + $inRef)
    }
    $ok = $ok -and (@($all | Sort-Object -Unique).Count -eq 128)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $ok = $ok -and ($hash -eq '4b480a8a71b6168943f8d1f50f68863faf81720aed1a9407791b8b7a9c29db5b')
    Check '5.32' $n1 $ok (($detail -join '; ') + '; ' + $wantS.Count + ' strata; distinct ' + @($all | Sort-Object -Unique).Count + '; SHA-256 ' + $hash)
  } catch { Add-Check '5.32' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the Stage A kit matches its manifest and runs on the set decision D532 kept, at the 7 pots of the plan'
  try {
    $kd = Join-Path $Root 'source\tools\kit532a'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $set = Read-Json (Join-Path $kd 'flopset.json'); $pots = Read-Json (Join-Path $kd 'pots.json')
    $np = 0; if ($pots) { $np = @($pots.pots).Count }
    $ok = $man -and ($names.Count -ge 3) -and ($bad.Count -eq 0) -and $set -and ([string]$set.method -eq 'flopset-5.32-v1') -and ($np -eq 7) -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.32 Stage A on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc532a.js'))
    Check '5.32' $n2 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; set ' + [string]$set.method + '; pots ' + $np)
  } catch { Add-Check '5.32' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the three-way test kit matches its manifest: 8 new pots, 32 flops, the fit of pf-5.32-3r-v1'
  try {
    $kd = Join-Path $Root 'source\tools\kit532t'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $pots = Read-Json (Join-Path $kd 'pots.json'); $fl = Read-Json (Join-Path $kd 'flops.json'); $fit = Read-Json (Join-Path $kd 'fit.json')
    $np = 0; if ($pots) { $np = @($pots.pots).Count }; $nf = 0; if ($fl) { $nf = @($fl.flops).Count }
    $ok = $man -and ($names.Count -eq 3) -and ($bad.Count -eq 0) -and ($np -eq 8) -and ($nf -eq 32) -and $fit -and ([string]$fit.model -eq 'pf-5.32-3r-v1') -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.32 three-way test on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc532t.js'))
    Check '5.32' $n3 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; pots ' + $np + '; flops ' + $nf + '; model ' + [string]$fit.model)
  } catch { Add-Check '5.32' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the two PC launchers of 5.32 refuse to run at the same time (the lock, held by one PowerShell process, refuses another)'
  try {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.32-lock-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    $lib = Join-Path $Root 'source\tools\pclock532.ps1'; $exe = (Get-Process -Id $PID).Path
    $cmd = ". '" + $lib.Replace("'", "''") + "'; `$l = Enter-EightMax532Lock '" + $dir.Replace("'", "''") + "' 'second'; `$l.Close(); exit 0"
    . $lib; $held = Enter-EightMax532Lock $dir 'first'
    $p1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    $held.Close()
    $p2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    $both = @((Get-Content -LiteralPath (Join-Path $Root 'source\tools\kit532a\run.ps1') -Raw), (Get-Content -LiteralPath (Join-Path $Root 'source\tools\kit532t\run.ps1') -Raw) | Where-Object { $_.Contains('Enter-EightMax532Lock') }).Count
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    Check '5.32' $n4 (($p1.ExitCode -eq 3) -and ($p2.ExitCode -eq 0) -and ($both -eq 2)) ('while held: exit ' + $p1.ExitCode + ' (3 = refused); after release: exit ' + $p2.ExitCode + '; launchers taking the lock: ' + $both + ' of 2')
  } catch { Add-Check '5.32' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'no chart comes from 5.32: the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and the page carries no library or model of 5.32'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not ($want.ContainsKey($_.Name) -or ($_.Name -eq 'lib_deeplib531.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772') -or ($_.Name -eq 'lib_deeplib535.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697')) } | ForEach-Object { $_.Name })   # 5.33: its library of pf-5.31-fs-v1 is allowed   # 5.35: and the round-2 library
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $ok = ($bad.Count -eq 0) -and ($extra.Count -eq 0) -and $page.Contains('EM.DEEP_LIB = ') -and -not $page.Contains('EM.DEEP_LIB532') -and -not $page.Contains('pf-5.32-3r-v1')
    Check '5.32' $n5 $ok ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', ') + '; EightMax-Offline.html: ' + $page.Length + ' characters')
  } catch { Add-Check '5.32' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = 'flopset-5.30-v1, flopset-5.31-v1, tools\pf530.js, tools\pf531.js and the 5.29 three-way kit are shipped unchanged'
  try {
    $want = @{ 'source\tools\kit530\flopset.json' = '23f6f3a5d8981fce5838770dff2a181749b016edf744f99938f23be26856dcfe'; 'source\tools\pf530.js' = '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4'; 'source\tools\kit531\flopset.json' = '56ff94ec95af8c93a2e12d6cc2721c5f181771bdb628195a1d0aab189bd93c24'; 'source\tools\pf531.js' = '63dcccd5bcbfdb83fb03e25710adb2844e5b0b76c48d4e9081f16cadf4176607'; 'source\tools\kit529\flops.json' = '134161df97ecb3d2fcb71c7e8abc06e9da0134e8d1c8e2247c2b00910772d727'; 'source\tools\kit529\run.ps1' = '16ae5c5c48a8939859312723d146acb56bf660f3d9ebb89ec56b9f7686ac00ee'; 'source\tools\pc529.js' = '4d198eb5b248cd227d81fb62709004263d551aa28bb638bc829f1dcfdc387da4'; 'source\tools\pf529.js' = '21e04c19aa74d8b8188f9eb67013544efca5bd1d83f41d91184ceb332b3df59b'; 'Run 5.29 three-way check on this PC.bat' = '5e3e084299385a5cca1339c85c912c323fa29485667fd3205b77e77799520c0e' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.32' $n6 ($bad.Count -eq 0) ('changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.32' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n7 = 'the release folder carries plan-5.32.json, CONVERGENCE-5.32.md and WINDOWS-CI-5.31.md'
  try {
    $missing = @(@('plan-5.32.json', 'CONVERGENCE-5.32.md', 'WINDOWS-CI-5.31.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.32' $n7 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.32' $n7 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.33' {
  # What 5.33 changed (FINAL-REPORT-5.33.md): the Stage A results of 5.32 were filed and recomputed; the chart model
  # pf-5.31-fs-v1 (six-max 25 bb, the pots of Stage A corrected from flop solves) in its own library, not shown first; the
  # kit and launcher of round 2 for the PC; a check that refuses the long launchers while another one runs.
  $n1 = 'the chart library of pf-5.31-fs-v1 is the one this release measured: six-max 25 bb only, 8 pots, not shown first, and the page carries it'
  try {
    $f = Join-Path $Root 'source\web\lib_deeplib531.js'; $t = [System.IO.File]::ReadAllText($f)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html'))
    $np = ([regex]::Matches($t, '"shareOfDeals":')).Count
    $ok = ($hash -eq '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772') -and $t.Contains('EM.DEEP_LIB531') -and $t.Contains('"model":"pf-5.31-fs-v1"') -and $t.Contains('"first":false') -and $t.Contains('"depths":[25]') -and ($np -eq 8) -and $page.Contains('EM.DEEP_LIB531') -and $page.Contains('pf-5.31-fs-v1') -and $page.Contains('data-dp-src6')
    Check '5.33' $n1 $ok ('SHA-256 ' + $hash + '; pots ' + $np + '; page holds EM.DEEP_LIB531: ' + $page.Contains('EM.DEEP_LIB531') + '; chart choice on the page: ' + $page.Contains('data-dp-src6'))
  } catch { Add-Check '5.33' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the chart libraries of 5.18, 5.19, 5.20 and 5.28 keep their bytes and no other library is shipped'
  try {
    $want = @{ 'lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928'; 'lib_deeplib531.js' = '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772' }
    $bad = @($want.Keys | Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root ('source\web\' + $_))).Hash.ToLower() -ne $want[$_] })
    $extra = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | Where-Object { -not ($want.ContainsKey($_.Name) -or ($_.Name -eq 'lib_deeplib535.js' -and (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower() -eq 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697')) } | ForEach-Object { $_.Name })   # 5.35: the round-2 library is allowed
    Check '5.33' $n2 (($bad.Count -eq 0) -and ($extra.Count -eq 0)) ('changed: ' + ($bad -join ', ') + '; other libraries: ' + ($extra -join ', '))
  } catch { Add-Check '5.33' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the round-2 kit matches its manifest: 7 pots at the ranges of the round-1 chart, flop set flopset-5.32-v1'
  try {
    $kd = Join-Path $Root 'source\tools\kit533r'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $set = Read-Json (Join-Path $kd 'flopset.json'); $pots = Read-Json (Join-Path $kd 'pots.json')
    $np = 0; if ($pots) { $np = @($pots.pots).Count }
    $ok = $man -and ($names.Count -eq 3) -and ($bad.Count -eq 0) -and $set -and ([string]$set.method -eq 'flopset-5.32-v1') -and ($np -eq 7) -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.33 round 2 on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc533r.js'))
    Check '5.33' $n3 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; set ' + [string]$set.method + '; pots ' + $np)
  } catch { Add-Check '5.33' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'round 2 takes the lock of the 5.32 PC launchers: while it is held round 2 refuses (exit 3), afterwards it runs'
  try {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.33-lock-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    $lib2 = Join-Path $Root 'source\tools\pclock532.ps1'; $lib3 = Join-Path $Root 'source\tools\pclock533.ps1'; $exe = (Get-Process -Id $PID).Path
    $cmd = ". '" + $lib3.Replace("'", "''") + "'; `$l = Enter-EightMax533Lock '" + $dir.Replace("'", "''") + "' 'round 2 (test)'; `$l.Close(); exit 0"
    . $lib2; $held = Enter-EightMax532Lock $dir 'the three-way test of 5.32 (test)'
    $p1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    $held.Close()
    $p2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    $said = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $r = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit533r\run.ps1')); $takes = $r.Contains('Enter-EightMax533Lock') -and $r.Contains('pcbusy533.ps1')
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    Check '5.33' $n4 (($p1.ExitCode -eq 3) -and ($p2.ExitCode -eq 0) -and $said.Contains('three-way test of 5.32') -and $takes) ('while the 5.32 lock is held: exit ' + $p1.ExitCode + ' (3 = refused), names the holder: ' + $said.Contains('three-way test of 5.32') + '; after release: exit ' + $p2.ExitCode + '; the round-2 launcher takes the lock and the busy check: ' + $takes)
  } catch { Add-Check '5.33' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the busy check finds a running long PC launcher by its command line and refuses (exit 3); with none running it goes on'
  try {
    $exe = (Get-Process -Id $PID).Path; $busy = Join-Path $Root 'source\tools\pcbusy533.ps1'
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.33-busy-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    # a stand-in for a running three-way test: a PowerShell process whose command line names its runner (it runs nothing)
    $stand = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-Command', 'Start-Sleep -Seconds 120 # stand-in for node source\tools\pc532t.js') -PassThru -WindowStyle Hidden
    $null = $stand.Handle; Start-Sleep -Seconds 2
    $q1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    Stop-Process -Id $stand.Id -Force -ErrorAction SilentlyContinue; $stand.WaitForExit(20000) | Out-Null
    $q2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    # an empty output file (the check prints nothing when nothing runs) reads as an empty string, never as null
    $said1 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said1 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $said2 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out2.txt')) { $said2 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out2.txt')) }
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    $bat = [System.IO.File]::ReadAllText((Join-Path $Root 'Run 5.11 to 5.33 validation.bat')); $batChecks = $bat.Contains('pcbusy533.ps1') -and $bat.Contains('-Check')
    $listed = -not $said2.Contains('could not be listed')
    Check '5.33' $n5 (($q1.ExitCode -eq 3) -and $said1.Contains('three-way test of 5.32') -and ($q2.ExitCode -eq 0) -and $listed -and $batChecks) ('with the stand-in running: exit ' + $q1.ExitCode + ' (3 = refused), names the three-way test: ' + $said1.Contains('three-way test of 5.32') + '; after it stopped: exit ' + $q2.ExitCode + ', processes listed: ' + $listed + '; the validation launcher runs the check: ' + $batChecks)
  } catch { Add-Check '5.33' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = 'the Stage A and three-way test kits of 5.32, their runners and their launchers are shipped byte for byte'
  try {
    $want = @{ 'source\tools\kit532\flopset.json' = '4b480a8a71b6168943f8d1f50f68863faf81720aed1a9407791b8b7a9c29db5b'; 'source\tools\kit532a\devtimes.json' = 'f16778aada2685f941be56d7dc2bc66a7aa6cc57faf02722dbd09dc0f60bc6b5'; 'source\tools\kit532a\flopset.json' = '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba'; 'source\tools\kit532a\manifest.json' = 'e3da1277a492a091fdc69668d4cc131c621d9bd3a7a229a7b4cb4eea7b11a56c'; 'source\tools\kit532a\pots.json' = '55b7b480d26acc3d90ce40ae055adc74f2b4b7b90c8f5824c36edf4fde56588c'; 'source\tools\kit532a\refflops.json' = 'dca27e80063f8b053cc1a2bc79c40fafee87a12b436a9174f763fa4b68479326'; 'source\tools\kit532a\run.ps1' = 'b4bdeb0d9026661bfdd79bae371f1075c9cc2fc6fc8a14c0bd3266b03335db9d'; 'source\tools\kit532t\fit.json' = 'a2850b5d0d6ea980f181111856d086877c3af86b2e9f2b46a004e365f7a5a671'; 'source\tools\kit532t\flops.json' = '1244a96b9997294bbb80e411b0e17f175c478b4af62910c79a47b854c1d96745'; 'source\tools\kit532t\manifest.json' = 'c24419e1a2ad93de1eae62bc469b70f050a64fcf00afb7b880ed2cec6ba75cc4'; 'source\tools\kit532t\pots.json' = '7b2148e0c05b246023f2385abd970a83599ab17afb666ac88d814485946112bc'; 'source\tools\kit532t\run.ps1' = '763d3e9712ceabd06063384dc79320d854006adec13b466d112d309cbe938ea6'; 'source\tools\pc532a.js' = '6ea9f568d1489ab7165eceb00bd056b9c884f03a3ca958598bec2caa77d3ae18'; 'source\tools\pc532t.js' = '2bda06a6972f9a397f689d1c37ba87cda2e6dbde151088e5803aec7e8615559f'; 'source\tools\pclock532.ps1' = '267ef325b258dd7ef24c3b4ab46cbd24aef4a92a5f47946cd3c60c21a201c352'; 'source\tools\pf532.js' = '1d04ed7326beee89a964d169428b9fa755dc6bbbbb837fe32ccc05bd5f1502ba'; 'source\tools\pf532a.js' = 'b89fdd9d0d8ab58dfd4c9c3a7ddff127b8805bbac97febd53cc7f93c1d8d4f0e'; 'source\tools\pf532t.js' = 'c736fdba65c8cd8a6c13f0756119357a6a255b39ffc167e39fa74a8c96dc45ad'; 'Run 5.32 Stage A on this PC.bat' = '7fe5366e08f5975e8c9c3c49dac2fbfda9aa4d09392b8e5329089216ca970bc4'; 'Run 5.32 three-way test on this PC.bat' = '8f2b7ec9daaaf9701663a15fe9a06a59d8ec505566f6068b5c689853e02b26e7' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.33' $n6 ($bad.Count -eq 0) ('' + $want.Count + ' files; changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.33' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n7 = 'the release folder carries plan-5.33.json, CONVERGENCE-5.33.md and WINDOWS-CI-5.32.md'
  try {
    $missing = @(@('plan-5.33.json', 'CONVERGENCE-5.33.md', 'WINDOWS-CI-5.32.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.33' $n7 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.33' $n7 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.34' {
  # What 5.34 changed (FINAL-REPORT-5.34.md): no chart; the chart check of pf-5.31-fs-v1 for the PC (G534 and the retest of
  # UTG Raise 2, BB Call 1 on 164 fresh reference flops at the ranges of the round-1 chart), its lock and its busy check.
  $n1 = 'the chart-check kit matches its manifest: 8 pots at the ranges of the round-1 chart, refset-5.34-v1, flopset-5.32-v1'
  try {
    $kd = Join-Path $Root 'source\tools\kit534c'; $man = Read-Json (Join-Path $kd 'manifest.json'); $bad = @(); $names = @()
    if ($man) { foreach ($p in $man.PSObject.Properties) { $names += $p.Name; $q = Join-Path $kd $p.Name; if (-not (Test-Path -LiteralPath $q) -or (Get-FileHash -Algorithm SHA256 -LiteralPath $q).Hash.ToLower() -ne [string]$p.Value) { $bad += $p.Name } } }
    $set = Read-Json (Join-Path $kd 'flopset.json'); $pots = Read-Json (Join-Path $kd 'pots.json'); $ref = Read-Json (Join-Path $kd 'refflops.json')
    $np = 0; $p1 = 0; $p2 = ''; if ($pots) { $np = @($pots.pots).Count; $p1 = @($pots.pots | Where-Object { [int]$_.part -eq 1 }).Count; $p2 = '' + (@($pots.pots | Where-Object { [int]$_.part -eq 2 }) | ForEach-Object { $_.key }) }
    $nr = 0; if ($ref) { $nr = @($ref.flops).Count }
    $ok = $man -and ($names.Count -eq 5) -and ($bad.Count -eq 0) -and $set -and ([string]$set.method -eq 'flopset-5.32-v1') -and ($np -eq 8) -and ($p1 -eq 7) -and ($p2 -eq '0:Raise 2|5:Call 1') -and ([string]$ref.identifier -eq 'refset-5.34-v1') -and ($nr -eq 164) -and (Test-Path -LiteralPath (Join-Path $Root 'Run 5.34 chart check on this PC.bat')) -and (Test-Path -LiteralPath (Join-Path $Root 'source\tools\pc534c.js'))
    Check '5.34' $n1 $ok ('files ' + ($names -join ', ') + '; not matching: ' + ($bad -join ', ') + '; set ' + [string]$set.method + '; pots ' + $np + ' (part 1: ' + $p1 + ', part 2: ' + $p2 + '); reference flops ' + $nr)
  } catch { Add-Check '5.34' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'refset-5.34-v1 has 164 distinct flops, none of the 5.26 reference and none of flopset-5.32-v1'
  try {
    $key = { param($c) (@($c | ForEach-Object { [int]$_ } | Sort-Object) -join ',') }
    $ref = Read-Json (Join-Path $Root 'source\tools\kit534c\refflops.json'); $old = Read-Json (Join-Path $Root 'source\tools\kit532a\refflops.json'); $fset = Read-Json (Join-Path $Root 'source\tools\kit533r\flopset.json')
    $mine = @($ref.flops | ForEach-Object { & $key $_.cards }); $excl = @{}
    foreach ($f in @($old.flops)) { $excl[(& $key $f.cards)] = 1 }; foreach ($s in @($fset.sets)) { foreach ($f in @($s.flops)) { $excl[(& $key $f.cards)] = 1 } }
    $distinct = @($mine | Sort-Object -Unique).Count; $hit = @($mine | Where-Object { $excl.ContainsKey($_) }).Count
    Check '5.34' $n2 (($mine.Count -eq 164) -and ($distinct -eq 164) -and ($hit -eq 0) -and ($excl.Count -eq 292)) ('flops ' + $mine.Count + ', distinct ' + $distinct + '; excluded flops ' + $excl.Count + ', of them in refset-5.34-v1: ' + $hit)
  } catch { Add-Check '5.34' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the chart check takes the lock of the long PC launchers: while it is held the chart check refuses (exit 3), afterwards it runs'
  try {
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.34-lock-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    $lib3 = Join-Path $Root 'source\tools\pclock533.ps1'; $lib4 = Join-Path $Root 'source\tools\pclock534.ps1'; $exe = (Get-Process -Id $PID).Path
    $cmd = ". '" + $lib4.Replace("'", "''") + "'; `$l = Enter-EightMax534Lock '" + $dir.Replace("'", "''") + "' 'the chart check of 5.34 (test)'; `$l.Close(); exit 0"
    . $lib3; $held = Enter-EightMax533Lock $dir 'round 2 (test)'
    $p1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    $held.Close()
    $p2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $cmd) -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    $said = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $r = [System.IO.File]::ReadAllText((Join-Path $Root 'source\tools\kit534c\run.ps1')); $takes = $r.Contains('Enter-EightMax534Lock') -and $r.Contains('pcbusy534.ps1') -and ($r.IndexOf('pcbusy534.ps1') -lt $r.IndexOf('Enter-EightMax534Lock $Root'))
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    Check '5.34' $n3 (($p1.ExitCode -eq 3) -and ($p2.ExitCode -eq 0) -and $said.Contains('round 2') -and $takes) ('while round 2 holds the lock: exit ' + $p1.ExitCode + ' (3 = refused), names the holder: ' + $said.Contains('round 2') + '; after release: exit ' + $p2.ExitCode + '; the chart check runs the busy check and then takes the lock: ' + $takes)
  } catch { Add-Check '5.34' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'the busy check of 5.34 finds a running chart check by its command line and refuses (exit 3); with none running it goes on'
  try {
    $exe = (Get-Process -Id $PID).Path; $busy = Join-Path $Root 'source\tools\pcbusy534.ps1'
    $dir = Join-Path ([System.IO.Path]::GetTempPath()) ('EightMax-5.34-busy-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $dir | Out-Null
    # a stand-in for a running chart check: a PowerShell process whose command line names its runner (it runs nothing)
    $stand = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-Command', 'Start-Sleep -Seconds 120 # stand-in for node source\tools\pc534c.js') -PassThru -WindowStyle Hidden
    $null = $stand.Handle; Start-Sleep -Seconds 2
    $q1 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out1.txt') -RedirectStandardError (Join-Path $dir 'err1.txt')
    Stop-Process -Id $stand.Id -Force -ErrorAction SilentlyContinue; $stand.WaitForExit(20000) | Out-Null
    $q2 = Start-Process -FilePath $exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $busy, '-Check', '-Who', 'The test') -Wait -PassThru -NoNewWindow -RedirectStandardOutput (Join-Path $dir 'out2.txt') -RedirectStandardError (Join-Path $dir 'err2.txt')
    # an empty output file (the check prints nothing when nothing runs) reads as an empty string, never as null
    $said1 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out1.txt')) { $said1 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out1.txt')) }
    $said2 = ''; if (Test-Path -LiteralPath (Join-Path $dir 'out2.txt')) { $said2 = '' + [System.IO.File]::ReadAllText((Join-Path $dir 'out2.txt')) }
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    $bat = [System.IO.File]::ReadAllText((Join-Path $Root 'Run 5.11 to 5.34 validation.bat')); $batChecks = $bat.Contains('pcbusy534.ps1') -and $bat.Contains('-Check')
    $listed = -not $said2.Contains('could not be listed')
    Check '5.34' $n4 (($q1.ExitCode -eq 3) -and $said1.Contains('chart check of 5.34') -and ($q2.ExitCode -eq 0) -and $listed -and $batChecks) ('with the stand-in running: exit ' + $q1.ExitCode + ' (3 = refused), names the chart check: ' + $said1.Contains('chart check of 5.34') + '; after it stopped: exit ' + $q2.ExitCode + ', processes listed: ' + $listed + '; the validation launcher runs the check: ' + $batChecks)
  } catch { Add-Check '5.34' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the round-2 kit of 5.33, its runner, lock and busy check, and the library of pf-5.31-fs-v1 are shipped byte for byte'
  try {
    $want = @{ 'source\tools\kit533r\pots.json' = 'bf1ea29a0cac6024b0fe4b66bb86e65ba98339697a7883311cb0970ec3e5febe'; 'source\tools\kit533r\flopset.json' = '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba'; 'source\tools\kit533r\times.json' = '1e51746d55d091fa41de50ff20227772d1ebb29d6603912fbcd8a5ce903ce724'; 'source\tools\kit533r\manifest.json' = 'ac7c301dce7fc5a773698ac5c4aaff98f652d2bde1cdb8184931de401a2cf0eb'; 'source\tools\kit533r\run.ps1' = '3c9a3341e47100741060ac1ac5a671241d815c448168db3012c4322d2b7833d3'; 'source\tools\pf533r.js' = 'cb498ae397b99e62f179aa11e5a5421fb065d04bf85584feab829fc572312550'; 'source\tools\pc533r.js' = '1a786f919ba23254d59d39f1fc7da55031021dbb84ecff960bd813ca67680655'; 'source\tools\pcbusy533.ps1' = '9c724802e4ceb42e4386fe0ed3d38e54204cc568acd6602980784567cdeea4ac'; 'source\tools\pclock533.ps1' = '5cc2e8c0087147494ccb1697c24f9811c4f2c5c33b9743e0d4513ea060239052'; 'source\tools\pclock532.ps1' = '267ef325b258dd7ef24c3b4ab46cbd24aef4a92a5f47946cd3c60c21a201c352'; 'source\web\lib_deeplib531.js' = '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772'; 'Run 5.33 round 2 on this PC.bat' = '7239d8863eaa68233d86808a64321094731222be87fb24b2c14f43d8e7ea4c0e'; 'source\tools\pf533.js' = 'deb82140284b1523c4aef480d53f8623568b83d29fdd03a5ddbbff40432d82c9'; 'source\tools\pf532a.js' = 'b89fdd9d0d8ab58dfd4c9c3a7ddff127b8805bbac97febd53cc7f93c1d8d4f0e'; 'source\tools\pf530.js' = '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4'; 'source\tools\pf519.js' = 'a1a668bd623b327bfc4d72070140729d9f8d1b82c0fda940a671c3038d9a3f8e'; 'source\tools\pf526.js' = '28b0a9ce102d763b39deaf98a487ec8c27ef0006d904dcadf6f09b907e9ebedd' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    Check '5.34' $n5 ($bad.Count -eq 0) ('' + $want.Count + ' files; changed or missing: ' + ($bad -join ', '))
  } catch { Add-Check '5.34' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = 'the release folder carries plan-5.34.json, CONVERGENCE-5.34.md and WINDOWS-CI-5.33.md'
  try {
    $missing = @(@('plan-5.34.json', 'CONVERGENCE-5.34.md', 'WINDOWS-CI-5.33.md') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.34' $n6 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.34' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section '5.35' {
  # What 5.35 changed (FINAL-REPORT-5.35.md): rule F4 of plan-5.33.json decided. The round-2 chart R2 of pf-5.31-fs-v1, solved
  # with the round-2 values from the user's PC, in its own library (model pf-5.31-fs-v1-r2) and as a third chart on the page.
  $n1 = 'the library of pf-5.31-fs-v1-r2 is the one this release measured: six-max 25 bb only, 8 pots (7 from flop solves), round 2, not shown first as decided'
  try {
    $f = Join-Path $Root 'source\web\lib_deeplib535.js'; $t = [System.IO.File]::ReadAllText($f)
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower()
    $dec = Read-Json (Join-Path $Root 'validation\5.35\chart\decision.json')
    $np = ([regex]::Matches($t, '"shareOfDeals":')).Count; $nfs = ([regex]::Matches($t, '"values":"flop solves"')).Count
    $first = '"first":false'
    $ok = ($hash -eq 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697') -and $t.Contains('EM.DEEP_LIB535') -and $t.Contains('"model":"pf-5.31-fs-v1-r2"') -and $t.Contains('"engineModel":"pf-5.19-v1"') -and $t.Contains('"depths":[25]') -and $t.Contains('"chart":"R2","round":2') -and ($np -eq 8) -and ($nfs -eq 7) -and $t.Contains($first) -and $dec -and ([string]$dec.chart -eq 'R2') -and ([string]$dec.shownFirst -eq 'False')
    Check '5.35' $n1 $ok ('SHA-256 ' + $hash + '; pots ' + $np + ' (from flop solves ' + $nfs + '); shown first: ' + [string]$dec.shownFirst + ' (' + [string]$dec.why + ')')
  } catch { Add-Check '5.35' $n1 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n2 = 'the chart of the library is chart-R2.json of validation\5.35\chart (chart as recorded, its state by the recorded SHA-256 when present: it is delivered beside the archive; iterations, packed exploitability); the two solves of R2 were the same'
  try {
    $cd = Join-Path $Root 'validation\5.35\chart'; $t = [System.IO.File]::ReadAllText((Join-Path $Root 'source\web\lib_deeplib535.js'))
    $hj = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $cd 'chart-R2.json')).Hash.ToLower(); $sp = Join-Path $cd 'chart-R2.state'; $hs = if (Test-Path -LiteralPath $sp) { (Get-FileHash -Algorithm SHA256 -LiteralPath $sp).Hash.ToLower() } else { 'delivered beside the archive' }
    $same = Read-Json (Join-Path $cd 'same.json'); $rules = Read-Json (Join-Path $cd 'rules.json')
    $ok = ($hj -eq 'dfc1421c25bc2e37d7b38aec025eb19d91d387d9ae9b6437eefa4be3d690c8b2') -and (($hs -eq '0a99a5f499bd59e825d794289a5e97a21a705a1e749c9abfc22d1e88755143a0') -or ($hs -eq 'delivered beside the archive')) -and $t.Contains('"it":900,"ex":0.0005') -and $same -and ($same.same -eq $true) -and ([string]$same.stateSha256 -eq '0a99a5f499bd59e825d794289a5e97a21a705a1e749c9abfc22d1e88755143a0') -and $rules -and ($null -ne $rules.F4.d_R2_R1)
    Check '5.35' $n2 $ok ('chart-R2.json ' + $hj + '; chart-R2.state ' + $hs + '; the two solves the same: ' + [string]$same.same + '; d(R2, R1) ' + [string]$rules.F4.d_R2_R1 + ' against d(C1, C2) ' + [string]$rules.F2.d.C1_C2)
  } catch { Add-Check '5.35' $n2 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n3 = 'the page offers the three charts for six-max 25 bb (5.18, round 1, round 2), and the browser check of the release passed'
  try {
    $page = [System.IO.File]::ReadAllText((Join-Path $Root 'EightMax-Offline.html')); $ui = Read-Json (Join-Path $Root 'validation\5.35\ui535.json')
    $need = @('EM.DEEP_LIB535', 'EM.DEEP_LIB531', 'pf-5.31-fs-v1-r2', 'data-dp-src6="535"', '5.35 flop solves, round 2', 'dp-535-note', 'dp-531-round')
    $miss = @($need | Where-Object { -not $page.Contains($_) })
    $ok = ($miss.Count -eq 0) -and $ui -and ([int]$ui.failed -eq 0) -and ([int]$ui.passed -ge 15)
    Check '5.35' $n3 $ok ('missing from the page: ' + ($miss -join ', ') + '; browser check at release: ' + [string]$ui.passed + ' passed, ' + [string]$ui.failed + ' failed')
  } catch { Add-Check '5.35' $n3 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n4 = 'every other chart library keeps its bytes (lib_deeplib531.js included), and the chart-check kit of 5.34 and the round-2 kit of 5.33 with their launchers'
  try {
    $want = @{ 'source\web\lib_deeplib.js' = '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'; 'source\web\lib_deeplib6.js' = '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'; 'source\web\lib_deeplib519.js' = '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'; 'source\web\lib_deeplib520.js' = '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'; 'source\web\lib_deeplib528.js' = '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928'; 'source\web\lib_deeplib531.js' = '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772'; 'source\web\lib_deep.js' = '933fcf5342cd0cae6033e70946f8d8238a03001ebaa6ff170f4ed287ffd84374'; 'source\tools\kit534c\devtimes.json' = 'c18afbf83d8b9e0e5e1a77c9d667a162e5af83139faef103f56fb1db570386a9'; 'source\tools\kit534c\flopset.json' = '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba'; 'source\tools\kit534c\manifest.json' = '124d11c9302474bca6e3ca9f58dd21946ad95735dfdd908aefb51be3a1841505'; 'source\tools\kit534c\pots.json' = '8920bea171909e8aca4bf4165564d1029a65e347538e58db4d5aab2981e2f3e0'; 'source\tools\kit534c\refflops.json' = '5ac2339fb2ce81db4f3f8f29464b7d820796640ef783b187037ef9f36d3bbf5a'; 'source\tools\kit534c\run.ps1' = '195e93c79280595866d5fe4f5ce61117201e83a02a8798155107effc313c3a8c'; 'source\tools\kit534c\times.json' = '77d9589f65248e8fc3576f7753e3e0c6d4e48a65e74d9d744a7c0f304ed821a3'; 'source\tools\pc534c.js' = '0722668e61012299ff1427a037a8a157a7dabe7848a1baf1f7286f9cfb72888b'; 'source\tools\pf534.js' = 'e5b30e2f1dd548387acf8226593d5fed52491d6c314aa95a794d99690f6669d9'; 'source\tools\pcbusy534.ps1' = '1cc83744b47b0da20ed82827af74303dfd9418f185b7415f80a84af716cc5e62'; 'source\tools\pclock534.ps1' = '0b03b5fe2681c7c7ce541c8fcd7091eeae6f1cb390b5f5bfae1101c47cfe685e'; 'Run 5.34 chart check on this PC.bat' = '232054fe45bedda63408dcb12d175e324cceada7684bd7101c5db343e548ced1'; 'source\tools\kit533r\flopset.json' = '2163d4596d69473074c76ef35fc9eb101240682d02d97bb3f3ed95e7770355ba'; 'source\tools\kit533r\manifest.json' = 'ac7c301dce7fc5a773698ac5c4aaff98f652d2bde1cdb8184931de401a2cf0eb'; 'source\tools\kit533r\pots.json' = 'bf1ea29a0cac6024b0fe4b66bb86e65ba98339697a7883311cb0970ec3e5febe'; 'source\tools\kit533r\run.ps1' = '3c9a3341e47100741060ac1ac5a671241d815c448168db3012c4322d2b7833d3'; 'source\tools\kit533r\times.json' = '1e51746d55d091fa41de50ff20227772d1ebb29d6603912fbcd8a5ce903ce724'; 'source\tools\pf533.js' = 'deb82140284b1523c4aef480d53f8623568b83d29fdd03a5ddbbff40432d82c9'; 'source\tools\pf533r.js' = 'cb498ae397b99e62f179aa11e5a5421fb065d04bf85584feab829fc572312550'; 'source\tools\pc533r.js' = '1a786f919ba23254d59d39f1fc7da55031021dbb84ecff960bd813ca67680655'; 'source\tools\pcbusy533.ps1' = '9c724802e4ceb42e4386fe0ed3d38e54204cc568acd6602980784567cdeea4ac'; 'source\tools\pclock533.ps1' = '5cc2e8c0087147494ccb1697c24f9811c4f2c5c33b9743e0d4513ea060239052'; 'source\tools\pclock532.ps1' = '267ef325b258dd7ef24c3b4ab46cbd24aef4a92a5f47946cd3c60c21a201c352'; 'Run 5.33 round 2 on this PC.bat' = '7239d8863eaa68233d86808a64321094731222be87fb24b2c14f43d8e7ea4c0e'; 'source\tools\pf526.js' = '28b0a9ce102d763b39deaf98a487ec8c27ef0006d904dcadf6f09b907e9ebedd'; 'source\tools\pf519.js' = 'a1a668bd623b327bfc4d72070140729d9f8d1b82c0fda940a671c3038d9a3f8e'; 'source\tools\pf530.js' = '80e95f782968353c9f0976e0856d530572469f8a5603fe55f68b70ec782f08e4'; 'source\tools\pf532a.js' = 'b89fdd9d0d8ab58dfd4c9c3a7ddff127b8805bbac97febd53cc7f93c1d8d4f0e'; 'source\tools\pf_ui533.js' = '6e7b6ae1e1181c9e8d61aaf9ebffcd825d43a3717906ad7993d7b001eca17cab'; 'source\tools\validate_windows534.ps1' = 'e0885b4f938b90b839eb5a1e13fd94071113f549f619c85354ed6c17e583ffd5'; 'Run 5.11 to 5.34 validation.bat' = '57b91d69e163453d0e04dc27a60e126e4d72812b8a64a8fd255205bb8fc04177'; 'source\tools\allow_defender524.ps1' = '94169bebeb8e38d2f6d373ba8062588242e1c5138d59344217f94efaad361f97'; 'Allow EightMax programs in Defender.bat' = '956f94b1948569d796161046138603967f7807058c618edff5ae04ef885bcffe' }
    $bad = @($want.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) -or (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Root $_)).Hash.ToLower() -ne $want[$_] })
    $libs = @(Get-ChildItem -LiteralPath (Join-Path $Root 'source\web') -Filter 'lib_deeplib*.js' | ForEach-Object { $_.Name })
    $wantLibs = @('lib_deeplib.js', 'lib_deeplib519.js', 'lib_deeplib520.js', 'lib_deeplib528.js', 'lib_deeplib531.js', 'lib_deeplib535.js', 'lib_deeplib6.js'); $d = @(Compare-Object -ReferenceObject $wantLibs -DifferenceObject $libs)
    $ok = ($bad.Count -eq 0) -and ($d.Count -eq 0) -and ($libs.Count -eq 7)
    Check '5.35' $n4 $ok ('' + $want.Count + ' files; changed or missing: ' + ($bad -join ', ') + '; chart libraries: ' + ($libs -join ', '))
  } catch { Add-Check '5.35' $n4 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n5 = 'the validation launcher runs the busy check of 5.34 before anything else'
  try {
    $bat = [System.IO.File]::ReadAllText((Join-Path $Root 'Run 5.11 to 5.35 validation.bat'))
    $i = $bat.IndexOf('pcbusy534.ps1" -Check'); $j = $bat.IndexOf('mwcli.exe'); $k = $bat.IndexOf('validate_windows535.ps1')
    $ok = ($i -gt 0) -and ($j -gt $i) -and ($k -gt $i) -and $bat.Contains('-Who "The validation of 5.11 to 5.35"')
    Check '5.35' $n5 $ok ('busy check at ' + $i + ', first self-test at ' + $j + ', validation script at ' + $k)
  } catch { Add-Check '5.35' $n5 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
  $n6 = 'the release folder carries plan-5.35.json, CONVERGENCE-5.35.md and WINDOWS-CI-5.34.md, and the R2 records in validation\5.35\chart'
  try {
    $missing = @(@('plan-5.35.json', 'CONVERGENCE-5.35.md', 'WINDOWS-CI-5.34.md', 'validation\5.35\chart\decision.json', 'validation\5.35\chart\rules.json', 'validation\5.35\chart\pre.json', 'validation\5.35\chart\p2.json', 'validation\5.35\chart\dcheck.json', 'validation\5.35\chart\tables-R2.json') | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
    Check '5.35' $n6 ($missing.Count -eq 0) ('missing: ' + ($missing -join ', '))
  } catch { Add-Check '5.35' $n6 'failed' ($_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') }
}

Run-Section 'configuration' {
  $fixture = Join-Path $Root 'studies\icm8-bb-call-small.emfix.json'; $points = @{}; $paths = @{}
  foreach ($mode in @('cpu', 'gpu')) {
    $o = Join-Path $work ('cfg-' + $mode + '.json'); $r = Invoke-Exe $mwcli @('--study', $fixture, $o, 'seeds=2', 'budgets=2000,8000', 'threads=2', 'quiet=1', 'checkpoint=off', ('processingMode=' + $mode)) @{} 1800
    $d = Read-Json $o
    if ($r.exit -eq 0 -and (Study-Complete $d)) { $points[$mode] = Study-Points $d; $paths[$mode] = [string](@(@(@($d.variants)[0].perSeed)[0].budgets)[0].trainingDevicePath) } else { $points[$mode] = 'failed: exit ' + $r.exit + ' ' + $r.err.Trim(); $paths[$mode] = '' }
  }
  Check 'configuration' 'CPU-only study completes on the CPU' ((-not ($points['cpu'] -like 'failed*')) -and ($paths['cpu'] -like 'CPU*')) ('training device: ' + $paths['cpu'] + ' ' + $(if ($points['cpu'] -like 'failed*') { $points['cpu'] } else { '' }))
  # With an NVIDIA GPU this compares the GPU-Preferred mode with the CPU; without one it checks the fall-back to the CPU.
  Check 'configuration' 'GPU-Preferred gives the CPU measurements' ((-not ($points['gpu'] -like 'failed*')) -and $points['gpu'] -eq $points['cpu']) ('GPU-Preferred training device: ' + $paths['gpu'] + ' ' + $(if ($points['gpu'] -like 'failed*') { $points['gpu'] } else { '' }))
  $bad = Join-Path $work 'bad-spec.json'; Write-Text $bad '{"protocol":4,"n":99}'; $state = Join-Path $work 'bad.state'
  $r = Invoke-Exe $mwcli @($bad, '10', '1', $state, '64') @{} 120
  Check 'configuration' 'invalid training spec refused, nothing written' ($r.exit -eq 1 -and ($r.err -match 'error') -and -not (Test-Path -LiteralPath $state)) ('exit ' + $r.exit + ': ' + $r.err.Trim())
  $r = Invoke-Exe $mwcli @((Join-Path $work 'no such spec.json'), '10', '1', $state, '64') @{} 120
  Check 'configuration' 'unreadable spec refused' ($r.exit -eq 2 -and -not (Test-Path -LiteralPath $state)) ('exit ' + $r.exit + ': ' + $r.err.Trim())
  $known = Join-Path $Root 'studies\known-akq-river.emfix.json'; $o = Join-Path $work 'cfg-option.json'
  $r = Invoke-Exe $mwcli @('--study', $known, $o, 'nonsense=1', 'quiet=1') @{} 120
  Check 'configuration' 'unknown study option refused' ($r.exit -eq 2 -and ($r.err -match 'unknown option') -and -not (Test-Path -LiteralPath $o)) ('exit ' + $r.exit + ': ' + $r.err.Trim())
  $r = Invoke-Exe $mwcli @('--study', $known, $o, 'seeds=0', 'quiet=1') @{} 120
  Check 'configuration' 'invalid study option value refused' ($r.exit -eq 1 -and ($r.err -match 'seeds') -and -not (Test-Path -LiteralPath $o)) ('exit ' + $r.exit + ': ' + $r.err.Trim())
}

Run-Section 'throughput' {
  if ($Quick) { Add-Check 'throughput' 'training throughput' 'skipped' '-Quick was given'; return }
  $rows = @(); $dir = Join-Path $Root 'validation\5.7\windows\specs'; $index = Read-Json (Join-Path $dir 'index.json')
  if (-not $index) { Add-Check 'throughput' 'training throughput' 'failed' ('index.json is missing in ' + $dir) 'information'; return }
  foreach ($s in @($index.specs)) {
    # one deal per update on one thread (how a study trains a seed), and 64 deals per update on all threads
    foreach ($arm in @(@{ file = $s.spec; threads = 1; updates = 300000; label = 'one deal per update, 1 thread' }, @{ file = $s.frozenSpec; threads = $logical; updates = 4688; label = ('64 deals per update, ' + $logical + ' threads offered') })) {
      if (-not $arm.file) { continue }
      $best = $null; $info = $null
      foreach ($rep in 1..3) { $r = Invoke-Exe $mwcli @((Join-Path $dir $arm.file), [string]$arm.updates, [string]$arm.threads, (Join-Path $work 'tp.state'), [string]$s.memoryMiB) @{} 1800; if ($r.exit -ne 0) { break }; $i = Parse-Json $r.out; if ($i -and ($null -eq $best -or $i.wallSeconds -lt $best)) { $best = $i.wallSeconds; $info = $i } }
      if ($null -eq $best) { Add-Check 'throughput' ($s.id + ', ' + $arm.label) 'failed' 'training did not run' 'information'; continue }
      $chosen = $null; if ($info.threadChoice) { $chosen = $info.threadChoice.selected }
      $row = [pscustomobject]@{ fixture = $s.id; mode = $arm.label; deals = $info.trainingDeals; bestSeconds = $best; dealsPerSecond = [math]::Round($info.trainingDeals / $best); stateVisitsPerSecond = [math]::Round($info.stateVisits / $best); threadsChosen = $chosen; tableMiB = $info.tableMiB; processPeakRssMiB = $info.processPeakRssMiB }
      $rows += $row; Add-Check 'throughput' ($s.id + ', ' + $arm.label) 'info' ('' + $row.dealsPerSecond + ' sampled deals per second (' + $best + ' s for ' + $info.trainingDeals + ' deals; threads chosen: ' + $chosen + ')') 'information'
    }
  }
  $report.trainingThroughput = $rows
  Add-Check 'throughput' 'training throughput' 'info' ('' + $rows.Count + ' measurements; see trainingThroughput in the JSON report')
}

Run-Section 'desktop host' {
  # A fixed local port is asked for, so nothing has to be read from the host's console output.
  $proc = $null; $port = Get-Random -Minimum 20000 -Maximum 45000; $base = 'http://127.0.0.1:' + $port
  try {
    $proc = Start-Child $hostExe @('--no-browser', ('--port=' + $port))
    $info = $null; $tries = 0
    while (-not $info -and $tries -lt 150 -and -not $proc.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($base + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
    if (-not $info) { Add-Check 'desktop host' 'starts without a browser and answers /api/info' 'failed' ('no answer on ' + $base + ' (host exited: ' + $proc.HasExited + ')'); return }
    Check 'desktop host' 'starts without a browser and answers /api/info' $true $base
    Check 'desktop host' '/api/info version and build' ($info.version -eq $Release -and $info.build -eq $report.build) ('' + $info.version + ' ' + $info.build + '; studyApi ' + $info.studyApi + '; studyCheckpoints ' + $info.studyCheckpoints)
    $page = Http-Get ($base + '/') 30000
    Check 'desktop host' 'interface served with the Study tab and this build' ($page.status -eq 200 -and $page.body -match 'data-tab="study"' -and $page.body.Contains([string]$report.build)) ('' + $page.body.Length + ' characters')
    $saved = Http-Get ($base + '/api/study/checkpoints') 30000
    Check 'desktop host' 'saved-study list answers' ($saved.status -eq 200 -and $null -ne (Parse-Json $saved.body)) ('status ' + $saved.status)
  } finally {
    Stop-Child $proc
    if ($proc) { $ended = $false; try { $ended = $proc.HasExited } catch {}; Check 'desktop host' 'host process ends when stopped' $ended ('process ' + $proc.Id + ' exited: ' + $ended) }
  }
}

Run-Section 'GPU' {
  if ($SkipGpu) { Add-Check 'GPU' 'CUDA validation' 'skipped' '-SkipGpu was given'; $report.physicalNvidiaExecution = $false; return }
  $r = Invoke-Exe $mwcli @('--cuda-info') @{} 120; $cuda = Parse-Json $r.out
  $report.cudaInfo = $cuda
  $available = [bool]($cuda -and $cuda.available)
  if (-not $available) {
    $reason = $r.out.Trim(); if ($cuda -and $cuda.reason) { $reason = [string]$cuda.reason }
    Add-Check 'GPU' 'CUDA validation' 'skipped' ('no usable NVIDIA CUDA device answered on this PC (' + $reason + '): nothing about the GPU was tested')
    $report.physicalNvidiaExecution = $false; return
  }
  Add-Check 'GPU' 'CUDA device' 'info' $r.out.Trim() 'information'
  $script = Join-Path $Root 'source\tools\validate_hardware.ps1'; $hw = Join-Path $Root 'hardware-validation.json'
  $t = Get-Date; $code = -1
  try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script | Out-Host; $code = $LASTEXITCODE } catch { $code = -1 }
  $doc = Read-Json $hw
  Check 'GPU' 'validate_hardware.ps1 (CPU against CUDA, bit for bit; budgets; cold and warm device; cancellation)' ($code -eq 0) ('exit ' + $code + ' after ' + [math]::Round(((Get-Date) - $t).TotalSeconds) + ' s; see hardware-validation.json') 'hardware'
  $ran = [bool]($doc -and $doc.physicalNvidiaExecution); $report.physicalNvidiaExecution = $ran
  Check 'GPU' 'CUDA scored boards on this PC and matched the CPU' $ran ('physicalNvidiaExecution: ' + $ran) 'hardware'
  # the four processing modes must give the same study measurements
  $fixture = Join-Path $Root 'studies\icm8-bb-call-small.emfix.json'; $points = @{}
  foreach ($mode in @('cpu', 'auto', 'hybrid', 'gpu')) { $o = Join-Path $work ('mode-' + $mode + '.json'); $rr = Invoke-Exe $mwcli @('--study', $fixture, $o, 'seeds=2', 'budgets=2000,8000', 'threads=4', 'quiet=1', 'checkpoint=off', ('processingMode=' + $mode)) @{} 1800; if ($rr.exit -eq 0) { $points[$mode] = Study-Points (Read-Json $o) } else { $points[$mode] = 'failed: ' + $rr.err.Trim() } }
  $same = (@($points.Values | Sort-Object -Unique).Count -eq 1 -and -not ($points['cpu'] -like 'failed*'))
  Check 'GPU' 'CPU, Automatic, Hybrid and GPU-Preferred give identical study measurements' $same ((@($points.Keys) | Sort-Object) -join ', ') 'hardware'
  $gpuFailed = @($records | Where-Object { $_.section -eq 'GPU' -and $_.status -eq 'failed' }).Count
  Check 'GPU' 'CUDA validation' ($gpuFailed -eq 0) ('' + $gpuFailed + ' GPU check(s) failed')
}

Run-Section 'refused study' {
  # 5.9: a study the engine refuses must leave nothing behind in the desktop host's study folder (native\study_jobs.h).
  # The host is started with a private profile folder inside the temporary folder: its "Documents\EightMax" is there,
  # so the user's saved studies are not even looked at.
  $profile59 = Join-Path $work 'profile59'; [void](New-Item -ItemType Directory -Force -Path $profile59)
  $proc = $null; $port = Get-Random -Minimum 20000 -Maximum 45000; $base = 'http://127.0.0.1:' + $port
  $fixture = [System.IO.File]::ReadAllText((Join-Path $Root 'studies\flop6-jack-small.emfix.json'), [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
  $over = '{"variants":"baseline","seeds":[1,2],"budgets":[1000,20000000],"threads":2,"trainingStreams":"5.10"}'; $small = '{"variants":"baseline","seeds":[1,2],"budgets":[1000,4000],"threads":2,"evaluationSamples":256,"qualitySamples":64}'
  try {
    $proc = Start-ChildWith $hostExe @('--no-browser', ('--port=' + $port)) @{ USERPROFILE = $profile59; HOME = $profile59; EIGHTMAX_GPU = 'off' }
    $info = $null; $tries = 0
    while (-not $info -and $tries -lt 150 -and -not $proc.HasExited) { $tries++; try { $info = Parse-Json (Http-Get ($base + '/api/info') 5000).body } catch { Start-Sleep -Milliseconds 100 } }
    $list = $null; if ($info) { try { $list = Parse-Json (Http-Get ($base + '/api/study/checkpoints') 30000).body } catch {} }
    $private = ($null -ne $list -and ([string]$list.directory).StartsWith($profile59, [System.StringComparison]::OrdinalIgnoreCase))
    $dirText = ''; if ($list) { $dirText = [string]$list.directory }
    Check 'refused study' 'the host starts with a private profile folder' ($null -ne $info -and $private) ('' + $base + '; study folder: ' + $dirText)
    if (-not $info -or -not $private) { return }   # never continue against the user's own study folder
    $studiesDir = [string]$list.directory
    function Wait-Study { $s = $null; for ($i = 0; $i -lt 3000; $i++) { $s = Parse-Json (Http-Get ($base + '/api/study/status') 30000).body; if ($s -and -not $s.running) { return $s }; Start-Sleep -Milliseconds 20 }; return $s }
    function Folders { if (Test-Path -LiteralPath $studiesDir) { return @(Get-ChildItem -LiteralPath $studiesDir -Force | ForEach-Object { $_.Name }) }; return @() }
    # 1. a budget above the update limit
    $t = Get-Date; $start = Http-Post ($base + '/api/study/start') ('{"fixture":' + $fixture + ',"options":' + $over + '}'); $st = Wait-Study; $ms = [int]((Get-Date) - $t).TotalMilliseconds; $left = @(Folders)
    $refused = ($st -and ([string]$st.error) -match 'study budget too large' -and ([string]$st.error) -match 'Nothing was trained')
    Check 'refused study' 'an over-limit study is refused and leaves no folder' ($start.status -eq 200 -and $refused -and $left.Count -eq 0 -and ([string]$st.refusedStudyFolder) -eq 'removed') ('start ' + $start.status + '; refused after ' + $ms + ' ms; refusedStudyFolder: ' + [string]$st.refusedStudyFolder + '; folders left: ' + $left.Count + ' ' + ($left -join ', ') + '; ' + [string]$st.error)
    # 2. a folder that existed before, with a file that is not EightMax's
    $own = Join-Path $studiesDir 'my-own-folder'; [void](New-Item -ItemType Directory -Force -Path $own); $note = Join-Path $own 'notes.txt'; Write-Text $note 'my notes, not EightMax data'; $before = Sha256 $note
    $start2 = Http-Post ($base + '/api/study/start') ('{"fixture":' + $fixture + ',"options":' + $over + ',"checkpointId":"my-own-folder"}'); $st2 = Wait-Study
    $names = @(); if (Test-Path -LiteralPath $own) { $names = @(Get-ChildItem -LiteralPath $own -Force | ForEach-Object { $_.Name }) }
    $kept = ((Test-Path -LiteralPath $note) -and ((Sha256 $note) -eq $before) -and $names.Count -eq 1)
    Check 'refused study' 'a folder that existed before is kept with its files' ($start2.status -eq 200 -and $kept -and ([string]$st2.error) -match 'study budget too large' -and ([string]$st2.refusedStudyFolder) -like 'kept: the folder existed before*') ('start ' + $start2.status + '; files in the folder afterwards: ' + ($names -join ', ') + '; refusedStudyFolder: ' + [string]$st2.refusedStudyFolder)
    Remove-Item -LiteralPath $own -Recurse -Force -ErrorAction SilentlyContinue
    # 3. an ordinary study afterwards
    $start3 = Http-Post ($base + '/api/study/start') ('{"fixture":' + $fixture + ',"options":' + $small + '}'); $id = [string](Parse-Json $start3.body).checkpointId; $st3 = Wait-Study
    $doc = Parse-Json (Http-Get ($base + '/api/study/result') 60000).body; $files = @(); if ($id -and (Test-Path -LiteralPath (Join-Path $studiesDir $id))) { $files = @(Get-ChildItem -LiteralPath (Join-Path $studiesDir $id) -Force | ForEach-Object { $_.Name }) }
    $okStudy = ($start3.status -eq 200 -and $st3 -and -not $st3.error -and (Study-Complete $doc) -and ($files -contains 'manifest.json') -and ($files -contains 'request.json') -and $null -eq $st3.refusedStudyFolder)
    Check 'refused study' 'an ordinary study completes after the refusal' $okStudy ('start ' + $start3.status + '; error: ' + [string]$st3.error + '; complete: ' + (Study-Complete $doc) + '; files: ' + ($files -join ', '))
  } finally { Stop-Child $proc }
}

$report.scriptCompleted = $true
} catch {
  $report.scriptError = $_.Exception.Message + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')'
  Write-Host ('SCRIPT ERROR: ' + $report.scriptError)
} finally {
  foreach ($c in $children) { Stop-Child $c }
  # every planned check that was not reached
  foreach ($p in $plan) { if (-not ($records | Where-Object { $_.section -eq $p.section -and $_.name -eq $p.name })) { Add-Check $p.section $p.name 'untested' 'not reached: an earlier step of this section, or the script, stopped before it' $p.class } }
  Save-Report
  try { if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue } } catch {}
}
$failed = @($records | Where-Object { $_.status -eq 'failed' }); $untested = @($records | Where-Object { $_.status -eq 'untested' }); $skipped = @($records | Where-Object { $_.status -eq 'skipped' }); $passed = @($records | Where-Object { $_.status -eq 'passed' })
$gateBad = @($records | Where-Object { $_.class -eq 'gate' -and ($_.status -eq 'failed' -or $_.status -eq 'untested') })
Write-Host ''
Write-Host ('Passed ' + $passed.Count + ', failed ' + $failed.Count + ', skipped ' + $skipped.Count + ', untested ' + $untested.Count + '. Report: ' + $jsonPath)
if ($failed.Count) { Write-Host 'FAILED checks:'; foreach ($c in $failed) { Write-Host ('  (' + $c.class + ') ' + $c.section + ' / ' + $c.name) } }
if ($untested.Count) { Write-Host 'UNTESTED checks:'; foreach ($c in $untested) { Write-Host ('  (' + $c.class + ') ' + $c.section + ' / ' + $c.name) } }
if ($skipped.Count) { Write-Host 'SKIPPED checks:'; foreach ($c in $skipped) { Write-Host ('  ' + $c.section + ' / ' + $c.name + ': ' + (Text $c.detail)) } }
if (-not $report.scriptCompleted) { $exitCode = 2 } elseif ($gateBad.Count) { $exitCode = 1 } else { $exitCode = 0 }
exit $exitCode
