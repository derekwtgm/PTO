# Regression evidence (Linux dev, Node 22.23.5, 4 vCPU)

| Run | Tree | Tests | Pass | Fail | Skipped | Duration |
|---|---|---:|---:|---:|---:|---:|
| `milestone-6.3-tests-on-6.3-tree.tap` | the Milestone 6.3 ZIP, extracted | 1500 | 1382 | 0 | 118 | 721.1 s |
| `milestone-6.3-tests-on-6.4-tree.tap` | the Milestone 6.4 release tree, the 182 test files of 6.3 | 1500 | 1382 | 0 | 118 | 728.6 s |
| `milestone-6.4-tests-real-linux-mwcli.tap` | the 18 Milestone 6.4 test files, with the Linux build of EightMax 5.35 (`EIGHTMAX_M64_MWCLI`) | 214 | 214 | 0 | 0 | 89.1 s |

Comparison of the two 6.3 runs, test by test (by name): 1470 distinct names in each, none only in one run, no change of outcome. The
118 skipped tests are skipped in both runs because this Linux container lacks what they need: the Windows programs or Mono (50), the
.NET SDK (2), PowerShell (21), the EightMax 5.1 native engine via EIGHTMAX_TEST_CLI (26), an unpacked 5.25 release folder (1), or a
condition of their own whose skip carries no reason (18: older tests of the native 5.1 engine, convergence and checkpoints that skip without printing a reason). They are NOT counted as passed here; the Windows CI of the final run executes them.

Command: `node --test --test-concurrency=2 <files>` with TMPDIR set to a private scratch folder.
