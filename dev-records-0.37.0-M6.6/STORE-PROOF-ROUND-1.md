# M6.6 strategy store resume proofs, round 1 (run 49850387900, Workbench tree 075a79a)

Results: branch m66-0370-results/49850387900-store-proof (store-proof.tap, tap-summary.json, store-resume-evidence-linux.json).
Engines: 5.36 release build 7f8469d8a33cab7f (SHA-256 66869303...3a34) and 5.37 build 7f6da16c6019e6a4 compiled in the job from
eightmax-5.37 commit fe4726e7 with the pinned gcc-13: SHA-256 f2ba4d20...6ec3, byte-identical to the development build.

| item | result |
|---|---|
| tests (strategy-store-0370m66, hu-cfg-export-0370m66) | 21: PASS 20, FAIL 0, SKIPPED 1 |
| required: M6.6 P REAL 5.36: chunked | PASS |
| required: M6.6 P REAL 5.37: chunked | PASS |
| required: M6.6 P REAL 5.36 + 5.37 | PASS |
| required: M6.6 P hu-cfg-export REAL 5.36 | PASS |
| M6.6 P REAL Windows (bundled 5.36, 5.35, 5.1) | SKIPPED on Linux (runs in the Windows suite; NOT RUN until it does) |

Chunked, paused and resumed, store-continued and killed-then-recovered runs give the same state bytes as uninterrupted runs
on both engines (store-resume-evidence-linux.json). The 5.36 -> 5.37 continuation is accepted because 5.37 lists
7f8469d8a33cab7f in resultCompatibleWith; the evidence for that claim is the compatibility suite (70/70 Linux and Windows) and
the --ev identity (PASS); the heads-up identity holds for the pinned toolchain (EightMax/T-CI-5.37-ROUND-2.md on eightmax-5.37).
