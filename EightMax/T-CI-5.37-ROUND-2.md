# EightMax 5.37 package T job, round 2 (run 49826063202, commit 78ab1f8c, build 7f6da16c6019e6a4)

Result branches: eightmax-537-results/49826063202-{linux,windows,verdict}. Counts: PASS 20, BLOCKED 9, FAIL 1. Only PASS is a pass.

| item | Linux | Windows |
|---|---|---|
| threads, same result at every thread count | PASS: MCCFR deal x1.70 at 2, x2.32 at 4; heads-up x1.94 / x2.41; EV x2.09 / x3.28 | PASS: x1.53 / x1.92; x1.79 / x2.43; x1.93 / x2.64 |
| checkpoints | PASS (MCCFR 8/8, heads-up 8/8, killed 1/1) | PASS |
| compatibility suite | PASS 70/70 | PASS 70/70 |
| GPU cuda-equity, opencl-brhu, gpu-test | BLOCKED (no GPU) | BLOCKED; pc-537.ps1 the same |
| --ev identity vs 5.36 | PASS: 15 requests, 0 differences | - |
| heads-up identity vs 5.36 | **FAIL**: 40 cases, all AVX2 float32 cases differ | - |
| pc-537.ps1 under Windows PowerShell 5.1 | - | threads PASS at 1 and 2 threads |

The two round 1 defects are fixed: the identity tools ran, and opencl-brhu is BLOCKED (exit 3, no OpenCL), not FAIL.

## The heads-up identity FAIL: the compiler, not the engine source and not the processor

- Only the AVX2 core on float32 trees differed (river, turn, turn-rake, turn-icm, flop, flop-allin, flop-iso at 1 and 2
  threads). The generic core and the 16-bit trees were identical.
- The 5.36 reference program gave exactly the same results on the AMD runner as on the Intel development machine, so the
  5.37 side changed. The T job had compiled 5.37 on the runner with ubuntu-latest's default compiler, **gcc 15.2**
  (SHA-256 91a8665f...); the development builds and the release use **gcc 13.3**.
- Probe run 49843117542 (`.github/workflows/eightmax-537-hu-probe.yml`, branch eightmax-537-results/49843117542-probe)
  ran both 5.37 programs on one AMD EPYC 9V74 runner: the committed local build (gcc 13.3, SHA-256 f2ba4d20...) was
  identical to 5.36 in 16 of 16 cases; the runner build (gcc 15.2) differed in all 6 AVX2 float32 cases.
- Cause and consequences: WINDOWS-REGRESSION-FIXES-5.37.md section 8. The AVX2 core is compiled without
  `-ffp-contract=off`, and GCC 15 fuses multiply-add operations differently from GCC 13. The release programs are built with
  the pinned toolchain and are not affected; the identity claim holds for that toolchain only.

Round 3 (ci-537-T.json): the Linux job runs on ubuntu-24.04 with the pinned gcc-13 13.3.0-6ubuntu2~24.04.1 and records
toolchain.txt. The heads-up identity FAIL of round 2 stays on record; it is not re-labelled.
Speed-ups are 4-CPU hosted runners, not the target PC: thread defaults stay provisional.
