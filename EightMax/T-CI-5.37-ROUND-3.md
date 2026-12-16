# EightMax 5.37 package T job, round 3 (run 49849110349, build 7f6da16c6019e6a4, Linux job on ubuntu-24.04 with the pinned gcc-13)

Result branches: eightmax-537-results/49849110349-{linux,windows,verdict}. Counts: **PASS 21, BLOCKED 9, FAIL 0**. Only PASS is a pass.

- Toolchain (linux/toolchain.txt): gcc-13 / g++-13 13.3.0-6ubuntu2~24.04.1; the runner-built mwcli has SHA-256
  f2ba4d200cd11e94f20f7e4a723a721d7e3c6463713f90dadcfa6cf819c26ec3, byte-identical to the development build.
- **Heads-up identity vs 5.36: PASS, 40 cases, 120 comparisons, all identical** (round 2's FAIL came from gcc 15.2; T-CI-5.37-ROUND-2.md).
- --ev identity vs 5.36: PASS (15 requests, 0 differences). Compatibility suite: PASS 70/70 on Linux and on Windows.
- Checkpoints: PASS on both (MCCFR 8/8, heads-up 8/8, killed 1/1 identical to uninterrupted).
- Threads: PASS on both, the same result at every thread count. Speed-up at 4 threads on the 4-CPU hosted runners:
  Linux MCCFR deal x2.12, heads-up DCFR x2.56, sampled EV x3.36; Windows x1.95, x2.44, x2.69. pc-537.ps1 (Windows PowerShell 5.1)
  threads PASS at 1 and 2 threads.
- GPU: BLOCKED on both and in pc-537.ps1 (no CUDA or OpenCL device on hosted runners). Not a GPU result; the GPU checks are a PC test.
Thread defaults stay provisional until the 24-thread PC results.
