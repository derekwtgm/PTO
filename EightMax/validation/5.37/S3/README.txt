EightMax 5.37 package S3 (m66-design section 4, items 1, 2, 3, 5): evidence for build e8192df0b53af998 (Linux
build/linux/mwcli, Windows build/windows/*.exe). Paths: <em537> = the 5.37 source tree, <scratch> = a scratch folder.

hu-cfgs-537.cjs                     the heads-up cfgs of the tools (10 small trees; memory trees m-a..m-e; m-f, m-g above 4096 MiB)
hu-identity-537.cjs / .json / .log  item 1: new vs the 5.36 RELEASE program 7f8469d8a33cab7f (validation/5.36/linux-bin/mwcli),
                                    10 trees x gen/avx2 x 1/2 threads x (default, layout=full, layout=compact): solution, checks,
                                    --hu-node precision=full, --hu-check64: 120 of 120 identical
compat-linux-S3.json / .log         the 5.36 compatibility suite with --ranges: 70 of 70 PASS
rss-537.cjs / .json / .log          items 1-2: --hu-estimate predictedPeakRssMiB vs the measured peak (ru_maxrss) of a 30-iteration
                                    --hu-solve, 2 threads, layouts full and compact, and the 5.36 program on the same trees;
                                    run in two parts (rss-537-a.json / .log: 6 trees to m-b; rss-537-b.json / .log: m-d, m-c,
                                    m-e; each under 20 minutes) merged by --merge into rss-537.json, whose summary gives a
                                    verdict per size band (small < 10 MiB: FAIL; medium, large: PASS) and the design target
rss-537-estimates-large.json / .log estimates only (no solve) of m-e, m-f (4382 MiB), m-g (10513 MiB)
ci-cells-537.cjs / .json            the 16 cells B0 refused (hu-memory-refused at hu.memMiB 6000): before (5.36 estimate, from the
                                    durable B0 record, path and sha256 in the file) and a PROJECTION after compact; the exact
                                    figures are BLOCKED: no Workbench tool exports the cells' heads-up cfgs (header of the tool)
resume-537.cjs / .json / .log       item 5 after the review (MAJOR-1): checkpoint=/resume= refused without checkEvery > 0 or with
                                    det=0; resume with a target that stops the solve after the resume point (6 cases): the
                                    uninterrupted stop, checks and solution; 1-thread checkpoint resumed at 2 threads: identical;
                                    another checkEvery: refused by the run field
precision-537.cjs / .json / .log    item 3: float32 vs 16-bit vs sums8 on 11 trees, 300 iterations; rule fixed after the pilots;
                                    sums8 FAILS on 3 trees -> disabled (MATHEMATICAL-VALIDATION-5.37.md section 9)
dev/precision-pilot-*.json          the development-build pilots (round-to-nearest, then dithered 8-bit sums); not product builds
c1d520-linux-avx2-S3.json, .stderr.txt  tools/c1d520.js with EIGHTMAX_HU_CORE=avx2 on this build: 29/30, the S1 figures (left failing)
wine/wine-S3.txt                    Wine functional evidence only (not a Windows result): capabilities, compact gen/avx2 = Linux bits,
                                    sums8 refused, checkpoint= without checkEvery refused, checkpoint resume
rerun-evidence.sh                   the commands of the items above, one step at a time (solver runs at most 2 threads)
linux-tests/                        final.sh, self-tests (selftest/), regression TAP: regress-S3-hu (v537_hu, v536_hu, v520_hu,
                                    v521), regress-S3-touched (v536, v537_ev)
build-linux.log, build-windows.log  build output (6 and 4 warnings, as S2); programs-sha256.txt, programs-sizes.txt, linux-build-id.txt

For CI (not run here; this machine allows 4096 MiB a process, 2 solver threads and 20-minute runs): the manual workflow
.github/workflows/hu-memory-537.yml (workflow_dispatch; gates nothing), NOT RUN:
  * job step "trees": the RSS of m-f and m-g (rss-537.cjs --trees m-f,m-g --threads 2; runner memory: at least 12 GiB)
  * job step "threads4": m-a, m-b, m-e at 4 threads (the Workbench default; measured here at 2 threads only)
  * job step "cells": BLOCKED until the Workbench exports the 16 cells' heads-up cfgs (input cell_cfgs: a zip URL);
    then rss-537.cjs --cfgdir --estimate-only (exact before/after), and the solves with cell_solves (up to 25 GiB)
  * Windows: predictedPeakRssMiB uses the Linux process base (6.3 MiB); the Windows base is not measured
