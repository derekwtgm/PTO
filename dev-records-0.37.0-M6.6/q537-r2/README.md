# Real 5.37 tests and value stability, round 2 (run 49850386199, Workbench tree 075a79a)

Engine compiled in the job from eightmax-5.37 commit fe4726e7 with the pinned gcc-13: build 7f6da16c6019e6a4, API 1.2.0,
SHA-256 f2ba4d20...6ec3 (byte-identical to the development build; engine.json, problems: none).

## Real-engine tests: 39 PASS, 0 FAIL, 0 SKIPPED (real-tests.tap)

Required tests: "M6.6 Q EV REAL 5.37" PASS, "M6.6 H abstraction REAL 5.37" PASS. The round 1 harness defect (evidence/ not packed,
2 ENOENT failures) is fixed: "a REAL 5.37 Linux mwcli (temporary copy) gives the committed Linux manifest byte for byte" ran and
passed (it skips for any other binary; here the CI build is the same bytes).

## Value stability (stab-smoke, 3 seeds, reported, not gating)

| street | decisions | PASS | FAIL | NOT RUN |
|---|---:|---:|---:|---:|
| preflop | 1 | 0 | 0 | 1 |
| flop | 2 | 1 | 1 | 0 |
| turn | 1 | 0 | 1 | 0 |
| river | 2 | 1 | 0 | 1 |
| total | 6 | 2 | 2 | 2 |

The same split as round 1 (build e8192df0b53af998). Multiway value stability has no uniqueness theorem: it is a stability
measure, not accuracy, and gates nothing. FAIL and NOT RUN are reported as they are; details in BENCH-REPORT.md / .json.
