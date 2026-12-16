# Workbench 6.6 development CI round 2 (run 49736053984): success

Workbench dev head 10075b2 (packages W1 + Q: two-stage EV, averageThenCurrent EV policy, value stability, fallback by action). Base ZIP: 6.5 RC2. Overlay commit dfd4691e.

| job | tests | pass | fail | cancelled | skipped |
|---|---:|---:|---:|---:|---:|
| Windows | 1996 | 1861 | 0 | 0 | 135 |
| Linux | 1996 | 1949 | 0 | 0 | 47 |

- Launcher on Windows: `RUN-SOLVER-ANALYSIS.cmd identity` exit 0; `RUN-SOLVER-ANALYSIS.cmd 5.35 identity` exit 0.
- Probe: 5.35 exit 0; 5.36 exit 0 (build 7f8469d8a33cab7f); 5.1 rollback CLI exit 0 on the same inputs.
- Skipped tests are not passes; each skip reason is listed in docs/SKIPPED-TESTS-0.37.0-M6.6.md (Windows: Linux-only, /bin/sh, Mono and similar platform needs; the REAL 5.37 two-stage test needs EIGHTMAX_M66_MWCLI_537, which this round does not set).
- Not in this round: the REAL 5.37 engine test and the value-stability tool on CI (package B adds those jobs).
