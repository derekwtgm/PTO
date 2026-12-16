# Workbench 6.6 development CI round 1 (run 49712338410): success

Overlay commit 0988497c, Workbench dev head f79f6c7 (package W1). Base ZIP: 6.5 RC2.

| job | tests | pass | fail | cancelled | skipped |
|---|---:|---:|---:|---:|---:|
| Windows | 1971 | 1843 | 0 | 0 | 128 |
| Linux | 1971 | 1925 | 0 | 0 | 46 |

- Windows: EIGHTMAX_TEST_CLI set (5.1 CLI, SHA checked), so the 44 CLI tests ran on Windows. The 128 skips need Linux, /bin/sh, PowerShell scenarios, Linux engines, Mono or FFmpeg (6); each is listed in docs/SKIPPED-TESTS-0.37.0-M6.6.md. A skip is not a pass.
- Linux: FFmpeg installed; no FFmpeg skip.
- Launcher: `RUN-SOLVER-ANALYSIS.cmd identity` printed VERIFIED EightMax 5.36 build 7f8469d8a33cab7f chosen by the engine manager; `RUN-SOLVER-ANALYSIS.cmd 5.35 identity` printed build 2e68f567199245a4.
- Probe: 5.35 exit 0; 5.36 exit 0 (build 7f8469d8a33cab7f).
