# Skipped tests - EightMax Test Workbench 0.37.0 Milestone 6.6

A skipped test is SKIPPED, never PASS. This page lists every test that skips. For each skip it gives:

- the reason, as the test prints it after `# SKIP`;
- what the test needs to run;
- whether a 6.6 CI job supplies that.

## Source of the list

The source is a full local unit-suite run on Linux:

- Command: `node --test --test-concurrency=2 --test-timeout=1800000 tests/*.test.cjs`
- Tree: dev tree at commit 7f6df0c, 2026-12-16 01:14:38Z to 01:44:40Z.
- Real-engine environment:
  - the 5.35 Linux build in `EIGHTMAX_M64_MWCLI`;
  - the 5.36 Linux build in `EIGHTMAX_M65_MWCLI` and `EIGHTMAX_M65_HU`;
  - no `EIGHTMAX_TEST_CLI`.
- Totals: tests 1961, pass 1842, fail 0, cancelled 0, skipped 119.

This machine has no Mono, no PowerShell 7 (pwsh) and no .NET SDK. FFmpeg is present at `/usr/bin/ffmpeg`. That explains the difference in skip counts:

- This local run skipped 119 tests.
- The Milestone 6.5 Linux CI job skipped 52, because it installs Mono, Xvfb and openbox.
- On CI, no test may skip for want of a real 5.35 or 5.36 engine. The Linux job's gate fails on any such skip, and no such skip occurred in this run.

## Every skip, by dependency

### No `EIGHTMAX_TEST_CLI`: 44 tests

These tests need the native EightMax 5.1 CLI named by `EIGHTMAX_TEST_CLI`. The Workbench ships the Windows build as `native/mwcli.exe` (SHA-256 `b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72`). There is no Linux build of the 5.1 CLI, so these tests stay SKIPPED on Linux.

18 of these tests print no reason. They are written as `skip: !native`.

| File | Tests | Reason printed |
|---|---|---|
| convergence.test.cjs | 7 | (none; `skip: !native`) |
| cpu-checkpoints.test.cjs | 1 | (none; `skip: !native`) |
| native-archive.test.cjs | 2 | (none; `skip: !native`) |
| native-management.test.cjs | 2 | (none; `skip: !native`) |
| native-reviewed.test.cjs | 4 | (none; `skip: !native`) |
| reviewed-study.test.cjs | 1 | (none; `skip: !native`) |
| solver.test.cjs | 1 | (none; `skip: !native`) |
| multiway-033.test.cjs | 1 | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) |
| preflop-033.test.cjs | 4 | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) |
| release-033.test.cjs | 1 | native EightMax CLI not available (set EIGHTMAX_TEST_CLI) |
| precompute-030.test.cjs | 3 | native engine required; native engine required (linked preflop study); native engine (EIGHTMAX_TEST_CLI) required for checkpointed training |
| preflop-032.test.cjs | 7 | native engine (EIGHTMAX_TEST_CLI) required |
| quality-031.test.cjs | 2 | native engine (EIGHTMAX_TEST_CLI) required |
| solver-tree.test.cjs | 1 | native CLI (EIGHTMAX_TEST_CLI) not available: native postflop training not verified in this run |
| strategy-memory-026.test.cjs | 7 | native EightMax engine not available (set EIGHTMAX_TEST_CLI) |

### No Mono, no input driver: 34 tests

These tests need `desktop/bin/EightMaxInput.exe` on Windows, or Mono `mcs` and `mono` on Linux. The printed reason is "needs desktop/bin/EightMaxInput.exe (Windows) or Mono mcs+mono (Linux)".

| File | Tests |
|---|---|
| input-driver-035.test.cjs | 7 |
| input-driver-0362m40.test.cjs | 9 |
| input-safety-0370m6.test.cjs | 5 |
| press-trace-0370m61.test.cjs | 2 |
| raise-modes-0370m62.test.cjs | 11 |

### No Mono (other reasons): 16 tests

| File | Tests | Reason printed |
|---|---|---|
| capture-029.test.cjs | 1 | Mono not installed |
| http-029.test.cjs | 1 | Mono not installed |
| host-slots-0370m62.test.cjs | 2 | Mono not installed; Mono mcs not installed |
| windows-repairs-028.test.cjs | 7 | Mono not installed (6); Mono mcs not installed (1) |
| windows-025.test.cjs | 1 | Mono mcs not installed |
| windows-release.test.cjs | 1 | Mono mcs not installed: C# compilation NOT verified in this run |
| netfx-029.test.cjs | 2 | monodis (Mono) not installed |
| start-desktop-0362m3.test.cjs | 1 | needs Mono (mcs) with the 4.8 reference assemblies |

### No PowerShell 7 (pwsh): 21 tests

| File | Tests | Reason printed |
|---|---|---|
| runner-0362m31.test.cjs | 14 | pwsh not installed |
| windows-repairs-028.test.cjs | 7 | pwsh not installed |

### No .NET SDK: 2 tests

| File | Tests | Reason printed |
|---|---|---|
| wgc-027.test.cjs | 2 | .NET SDK not installed; .NET SDK not installed: WGC compilation NOT verified in this run |

### Other: 2 tests

| File | Tests | Reason printed |
|---|---|---|
| engine-manager-0370m65.test.cjs | 1 | the Windows fake engine runs on Windows only (Linux CI uses the shell fakes; Wine was used as functional evidence) |
| engine-inspector-0370m4.test.cjs | 1 | EIGHTMAX_525_DIR does not name an unpacked 5.25 release folder here (the release is not part of the Workbench package) |

### Total: 119 tests

The table above sums to 119 = 44 + 34 + 16 + 21 + 2 + 2. That matches the `# skipped 119` line of the run.

Some tests may also skip for want of a browser: the Playwright and Chromium dashboard tests skip without one. No test skipped for that reason in this run. The Milestone 6.5 Windows full job counts them separately.

### FFmpeg tests

`tests/video-replay-026.test.cjs` skips without FFmpeg, with the reason "FFmpeg not available (put ffmpeg in tools/ffmpeg, set EIGHTMAX_FFMPEG or PATH)". FFmpeg was present in this run, so the file ran and did not skip.

The Milestone 6.5 Linux CI job did not install FFmpeg, so the file skipped there.

## Package Q (review fix pass): the new real-engine skip, and 165 vs 119

Package Q adds one test that needs a real engine: `tests/ev-two-stage-0370m66.test.cjs` "M6.6 Q EV REAL 5.37 ...", skipped with
"EIGHTMAX_M66_MWCLI_537 (a Linux 5.37 mwcli) not set". It needs a Linux 5.37 mwcli whose `--capabilities` lists `averageThenCurrent`
in `features.evPolicies`. No 6.6 CI job supplies one yet (CI does not build 5.37; the CI change must add it, and the real-engine skip
gate above already matches `EIGHTMAX_M66_MWCLI`). It was run separately with the 5.37 build `2c03b20574616669` (em537 commit
`f1f6370`): pass (1.4 s).

The full local suite of the package Q review fix pass (tree at commit `a8c1703`, 2026-12-16 05:55 to 06:09Z;
`node --test --test-concurrency=2 --test-timeout=1800000 tests/*.test.cjs`) was run WITHOUT any real-engine variable
(`EIGHTMAX_M64_MWCLI`, `EIGHTMAX_M65_MWCLI`, `EIGHTMAX_M65_HU`, `EIGHTMAX_M66_MWCLI_537`, `EIGHTMAX_TEST_CLI` unset), unlike the W1 run
above: tests 1996, pass 1831, fail 0, cancelled 0, skipped 165. 165 = 119 + 46:

- the 119 skips of the table above (same dependencies: 5.1 CLI, Mono, pwsh, .NET SDK, other);
- 45 tests that need the real 5.35 / 5.36 engines (`EIGHTMAX_M64_MWCLI`, `EIGHTMAX_M65_MWCLI` with or without
  `EIGHTMAX_M65_MWCLI_SHA256`, `EIGHTMAX_M65_HU`), which the W1 run had set. Reasons as printed (counts): "EIGHTMAX_M64_MWCLI is not
  set to the pinned Linux mwcli build of EightMax 5.35" 11, "no runnable EightMax 5.35 mwcli here (...)" 6, "no real mwcli: No runnable EightMax 5.35 mwcli on linux ..." 1, "EIGHTMAX_M65_MWCLI
  is not set to an EightMax 5.36 (Linux) mwcli / a Linux 5.36 mwcli" 6, "EIGHTMAX_M65_MWCLI + EIGHTMAX_M65_MWCLI_SHA256 (a 5.36
  mwcli) not set" 3, "needs EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli)" 3, "needs Linux and EIGHTMAX_M64_MWCLI = the pinned 5.35 Linux
  mwcli ..." 3, "needs the real EightMax 5.35 program ..." 3, "EIGHTMAX_M64_MWCLI (Linux build of the EightMax 5.35 mwcli) not set:
  NOT RUN" 2, "no EightMax 5.36 mwcli that lists capabilities.huSolver ..." 2, "needs EIGHTMAX_M64_MWCLI (pinned Linux 5.35 mwcli)
  and EIGHTMAX_M65_MWCLI_536 / EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli)" 1 (the panel test Q-1), and one each of "neither
  EIGHTMAX_M64_MWCLI nor EIGHTMAX_M65_MWCLI is set", "no Linux mwcli (set EIGHTMAX_M65_MWCLI or EIGHTMAX_M64_MWCLI)", "no Linux
  mwcli", "no heads-up DCFR program with the design 7.1 verbs (set EIGHTMAX_M65_HU)";
- 1 new: the REAL 5.37 test above.

The set of skipped tests is identical (by name and reason) to that of the package Q implementation run (165 skips; that run also had
1 fail and 1 cancelled in `tests/solver-pool.test.cjs`, which passed in this run; no source of that area changed).

The real-engine tests that package Q changed or added were run separately with real engines (scratch copies, 2026-12-16): Q-2
(`tests/linked-quality-0370m65.test.cjs` REAL 5.36, build `7f8469d8a33cab7f`): pass; Q-1 (`tests/solver-analysis-ui-0370m65.test.cjs`
real engines in the browser, 5.35 `2e68f567199245a4` + 5.36 `7f8469d8a33cab7f`, Playwright): see `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`
Package Q; the REAL 5.37 test: pass.

## Package H: one new real-engine skip, 166 = 165 + 1

Package H adds one test that needs a real engine: `tests/engine-manifest-537-0370m66.test.cjs` "M6.6 H P1: a REAL 5.37 Linux mwcli
(temporary copy) gives the committed Linux manifest byte for byte", skipped with "set EIGHTMAX_M66_MWCLI_537 to a Linux 5.37 mwcli"
(the same variable as the package Q test; it needs the 5.37 build `94e4ca4f56a7eba9` of the evidence
`evidence/0.37.0-m66/engine-manifest-537/`, and skips with a stated reason for another 5.37 binary). It was run separately with a
scratch copy of that build (SHA-256 `1851a014...76c1`): pass. The other new package H tests (`tests/hu-limits-0370m66.test.cjs`,
`tests/abstraction-0370m66.test.cjs`) use stub engines and skip only on Windows (POSIX shell fakes).

The full local suite of package H (tree at commit `768e827`, 2026-12-16; `node --test --test-concurrency=2 --test-timeout=1800000
tests/*.test.cjs`, no real-engine variable set, as in the package Q run above): tests 2013, pass 1847, fail 0, cancelled 0, skipped
166 = the 165 of the package Q run + the new skip above.

## Package P: five new real-engine skips, 173 = 168 + 5

Package P (design 8.4) adds five tests that need a real engine; without it each is SKIPPED with its reason (a skip is not a pass):

- `tests/strategy-store-0370m66.test.cjs` "M6.6 P REAL 5.36: ..." and "M6.6 P REAL 5.36 + 5.37: ..." (reason names `EIGHTMAX_M65_MWCLI`),
  "M6.6 P REAL 5.37: ..." (reason names `EIGHTMAX_M66_MWCLI_537`), "M6.6 P REAL Windows: ..." (runs on win32 only: the bundled 5.36,
  5.35 and 5.1 rollback engines; on Windows CI it runs inside the full unit suite);
- `tests/hu-cfg-export-0370m66.test.cjs` "M6.6 P hu-cfg-export REAL 5.36: ..." (reason names `EIGHTMAX_M65_MWCLI`; since the review fix
  pass the test computes `EIGHTMAX_M65_MWCLI_SHA256` from that program itself, so `EIGHTMAX_M65_MWCLI` alone runs it, as for the store
  REAL tests).

The four Linux tests were run separately with 5.36 (build 7f8469d8a33cab7f) and a local 5.37 build (7f6da16c6019e6a4): pass
(`evidence/0.37.0-m66/store/real-linux.tap`, re-run in the review fix pass: tests 21, pass 20, fail 0, skipped 1 = the Windows test). The CI draft `ci-drafts/m66-store-proof.yml` runs them
with a compiled 5.37 and fails on a skip of a required test. The real-engine skip gate of section "CI changes" below already matches
`EIGHTMAX_M6[456]_MWCLI` and `5\.36`, so on a Linux CI job without a 5.37 mwcli the 5.37 test counts as a gate failure, as the package
Q and H tests do.

Full local suite of package P: the first pass reported tests 2064, pass 1891, fail 0, skipped 173 for commit `93d171d` without a
committed file; that figure is withdrawn (review finding 7). The review fix pass ran the suite again and committed its summary:
`evidence/0.37.0-m66/store/full-suite-summary.txt` (commit `be7b7aa`): tests 2072, pass 1897, fail 1, cancelled 1, skipped 173 =
FAIL. The failure and the cancellation are both in `tests/solver-pool.test.cjs`, a 6.4 test whose files no later commit changed.
One test failed and the file then hung until its 30 min timeout, while another agent's endurance run shared the CPUs. Run alone
three times afterwards, that file passed 8 of 8 each time. Those runs do not make the full-suite run a pass. The 173 skips are the 168
of the package U run + the five skips above.

## Package I: the full suite with the real 5.36 and final 5.37 engines, 145 skips

Package I ran the full suite with `EIGHTMAX_M66_MWCLI_537` = the final 5.37 build `7f6da16c6019e6a4` and `EIGHTMAX_M65_MWCLI` /
`EIGHTMAX_M65_HU` = the 5.36 release build `7f8469d8a33cab7f` (`evidence/0.37.0-m66/integration-537/full-suite-summary.txt`): tests 2084,
pass 1939, fail 0, cancelled 0, skipped 145. The real-engine tests of packages Q, H, U, P and E that skip without those variables RAN
(21 real-engine tests, listed in that file); among them the package H manifest test, which now compares the committed manifest with the
FINAL build (it was run before with `94e4ca4f56a7eba9`, section "Package H"). The 145 skips are the dependency skips of the list above
(no `EIGHTMAX_TEST_CLI`, Mono, pwsh, .NET), the tests that need the pinned Linux 5.35 mwcli (`EIGHTMAX_M64_MWCLI`, not set: NOT RUN),
the Windows-only tests and the 5.25 folder test. The summary file counts the skips by their reason text; 18 of them have NO reason
text (a boolean `skip` option) and are listed there only as "(no reason text ...)". Those 18 were classified by test name afterwards
(review of package I, nit 4): all are `{skip: !native}` with `native = process.env.EIGHTMAX_TEST_CLI` (no native 5.1 test engine set),
i.e. the same dependency skip as the "native engine (EIGHTMAX_TEST_CLI)" reasons: `tests/convergence.test.cjs` 7,
`tests/native-reviewed.test.cjs` 4, `tests/native-archive.test.cjs` 2, `tests/native-management.test.cjs` 2,
`tests/cpu-checkpoints.test.cjs` 1, `tests/reviewed-study.test.cjs` 1, `tests/solver.test.cjs` 1. A skip is not a pass.

That run was on 2972d2a plus uncommitted changes. The package I fix pass ran the full suite again on the COMMITTED tree `1b8d64b`
(`evidence/0.37.0-m66/integration-537/full-suite-summary-1b8d64b.txt`): tests 2085, pass 1938, fail 1, cancelled 1, skipped 145 (the
same 145 skips; the 18 without reason text are listed there by test name). The failure and the cancellation are both in
`tests/solver-pool.test.cjs` ("a factory that fails to initialise is reported, not hidden": missing expected rejection; then the file
timed out after 1,800 s), the known load-sensitive failure that another package investigates; that run is a FAIL, not a pass.

## Package R-W1: one new Windows-only skip, 146 = 145 + 1

EightMax 5.37 bundled (`docs/ENGINES-0.37.0-M6.6.md`). New skip on Linux: "M6.6 R-W1 REAL Windows: the bundled 5.37 verifies ..."
(`tests/engines-537-0370m66.test.cjs`; reason "Windows only: the bundled programs are windows-x64"). The Windows-only test "M6.6 P REAL
Windows: the bundled 5.37, 5.36, 5.35 and 5.1 rollback engines ..." (`tests/strategy-store-0370m66.test.cjs`) now also covers 5.37 (its
name and reason changed; still one skip on Linux). The real Linux 5.36 + 5.37 test of `tests/engines-537-0370m66.test.cjs` RAN.
Full suite on the committed tree `2205993`: `evidence/0.37.0-m66/engine-bundle-537/full-suite-2205993.txt`.

## CI changes for Milestone 6.6 (design 5.5)

Package W1 does not edit the workflow files; they live in the PTO repository. The changes below are written for `windows-0370-m66.yml`. Until those workflow changes run on CI, the skips they would remove are still SKIPPED there.

### 1. Linux job: install FFmpeg, and make an FFmpeg skip a failure

Install step, next to Mono, Xvfb and openbox:

```yaml
run: sudo apt-get update -q && sudo apt-get install -y -q mono-devel xvfb openbox ffmpeg > /dev/null && mono --version | head -1 && ffmpeg -version | head -1
```

In the gate that turns a real-engine skip into a failure, also count a skip for want of FFmpeg:

```bash
grep -E '# SKIP.*(EIGHTMAX_M6[456]_MWCLI|EIGHTMAX_M65_HU|5\.36|[Ll]inux mwcli|huSolver|heads-up DCFR program|FFmpeg not available)' "$o/skipped-M66.txt" > "$o/skipped-engine-M66.txt"
```

### 2. Windows full job: set `EIGHTMAX_TEST_CLI` to the shipped 5.1 CLI

Before the unit suite runs, set the variable to the shipped CLI, as `windows-0361.yml` line 44 did:

```powershell
$env:EIGHTMAX_TEST_CLI = (Resolve-Path (Join-Path $env:APP 'native\mwcli.exe')).Path
```

Check it before use, so that a wrong file fails instead of skipping:

```powershell
if ((Get-FileHash $env:EIGHTMAX_TEST_CLI -Algorithm SHA256).Hash -ne 'B3E675BFE2AE231E7D637DE07886AF6B511905D5225DB96FE12CE2C3CCAB2F72') { throw 'native/mwcli.exe is not the shipped 5.1 CLI' }
```

The 44 tests listed above then run on Windows. They have never run on Windows CI (the Milestone 6.5 jobs did not set the variable), so their first outcome there is NOT RUN until measured; real failures are possible.

The gate should also fail on a skip whose reason names `EIGHTMAX_TEST_CLI` or the native CLI. It must not fail on the 18 tests that print no reason; count those from the totals instead. After the unit suite, with its TAP in `$tap`:

```powershell
$cliSkips = Select-String -Path $tap -Pattern '# SKIP.*(EIGHTMAX_TEST_CLI|native EightMax CLI not available|native engine required|native CLI)'
if ($cliSkips) { $cliSkips | ForEach-Object { $_.Line }; throw ('{0} test(s) skipped for want of the native 5.1 CLI although EIGHTMAX_TEST_CLI is set' -f @($cliSkips).Count) }
```

### 3. What stays SKIPPED on CI

- Linux CI: the 44 tests that need `EIGHTMAX_TEST_CLI`, because no Linux 5.1 CLI exists.
- Linux CI: the PowerShell and .NET tests, unless pwsh and the .NET SDK are installed.
- Linux CI: the Windows fake-engine test.
- Both CI jobs: the 5.25 folder test, because `EIGHTMAX_525_DIR` is not set.

## Release CI round r2 (run 49925284770): one new skip on a machine without Python 3

The clean-folder job of the release CI is the first run of the FULL unit suite on a machine with no Python (the 6.5 clean job
ran the launcher test sets). There `tests/release-consistency.test.cjs` "standalone START.html is exactly what tools/build.py
produces from the sources" FAILED with `spawnSync python3 ENOENT`: it starts `tools/build.py`, a build-machine tool. It now
skips with "NOT RUN: no Python 3 on this machine" when no Python 3 is found, as the release-tool tests already do; where
Python 3 exists it runs unchanged (it also accepts `python` when that is Python 3). On the clean folder this is one more
SKIPPED (NOT RUN) test, never a pass. Coverage of the check: the development suite on Linux and the dev CI jobs, which have
Python 3, on the identical tree. Linux full suite with Python: the count of skips is unchanged (146).

