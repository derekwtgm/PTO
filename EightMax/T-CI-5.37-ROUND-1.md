# EightMax 5.37 package T job, round 1 (run 49815438305, commit fe4726e7, build 7f6da16c6019e6a4)

Result branches: eightmax-537-results/49815438305-{linux,windows,verdict}. Counts: PASS 19, BLOCKED 6, FAIL 3, NOT RUN 2.

| item | Linux | Windows |
|---|---|---|
| threads (same result at every thread count) | PASS: MCCFR deal x1.65 at 2, x2.23 at 4 threads; heads-up DCFR x1.93 / x2.40; sampled EV x2.06 / x3.21 | PASS: MCCFR deal x1.61 / x2.00; heads-up x1.69 / x2.31; EV x1.85 / x2.88 |
| threads, 8 asked on 4 logical processors | MCCFR oversubscribed (x1.96 auto, x0.55 fixed); heads-up and EV clamped to 4 | same pattern (x1.70 auto, x0.72 fixed) |
| checkpoints | PASS: MCCFR 8/8, heads-up 8/8, killed 1/1 identical | PASS, same |
| compatibility suite | PASS 70/70 | PASS 70/70 (first real Windows compat result of 5.37) |
| GPU cuda-equity, gpu-test | BLOCKED (no GPU on hosted runners) | BLOCKED |
| GPU opencl-brhu | FAIL (exit 2, no report) | FAIL, also in pc-537.ps1 |
| ev-identity, hu-identity vs 5.36 | NOT RUN | - |
| pc-537.ps1 (Windows PowerShell 5.1) | - | threads PASS at 1 and 2 threads; GPU as above |

Causes (both are defects of the job, not of the engine):
- NOT RUN identity: the job copied validation/5.36/linux-bin/mwcli from the branch, but that file is not committed on this
  branch (only validation/5.37 is). Round 2 extracts it from release-5.36/EightMax-Windows-5.36.zip, SHA-256 and build id checked as before.
- FAIL opencl-brhu: --selftest517 reads validation/5.17/windows/brhu, which is not on this branch either; mwcli exited 2 with
  no report. The FAIL class is right (the check did not run its fixtures); it is not a GPU result. Round 2 extracts validation/
  and studies/ of the 5.36 archive first (existing files kept), as eightmax-5.37-windows.yml does. On hosted runners the check
  is then expected to be BLOCKED (no OpenCL GPU), never PASS.
Speed-ups are hosted 4-CPU runners, not the target PC (i7-13700F, 24 threads): thread defaults stay provisional until the
PC results.
