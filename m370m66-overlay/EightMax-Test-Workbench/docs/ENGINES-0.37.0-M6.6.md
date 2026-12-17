# 0.37.0 Milestone 6.6 - engines: EightMax 5.37 bundled, the default engine

The engine manager, manifests, trust store, selection, install and rollback are unchanged since Milestone 6.5
(`docs/ENGINES-0.37.0-M6.5.md`). Milestone 6.6 adds one engine folder and one trust entry; no engine code changed for it.

## 1. Installed engines

| engineId | version | build | API | status | program | SHA-256 of the program |
|---|---|---|---|---|---|---|
| `eightmax-5.37` | 5.37 | `7f6da16c6019e6a4` | 1.2.0 | supported (**default**) | `solvers/eightmax-5.37/mwcli.exe` (5,364,736 bytes) | `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96` |
| `eightmax-5.36` | 5.36 | `7f8469d8a33cab7f` | 1.0.0 | supported | `solvers/eightmax-5.36/mwcli.exe` | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` |
| `eightmax-5.35` | 5.35 | `2e68f567199245a4` | none (built-in legacy profile) | legacy | `solvers/eightmax-5.35/mwcli.exe` | `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841` |
| `eightmax-5.1-rollback` | 5.1 | `7d08acc7eb4577ee` | none (built-in legacy profile) | rollback | `native/mwcli.exe` | `b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72` |

`solvers/eightmax-5.37/` was made as Milestone 6.5 made `solvers/eightmax-5.36/`:

- `mwcli.exe`: the unchanged `build/windows/mwcli.exe` of the final 5.37 build `7f6da16c6019e6a4` (source commit
  `559fd0d` of the 5.37 tree, the same source as commit `fe4726e7` of the eightmax-5.37 branch). The pinned-toolchain
  Windows CI build of 5.37 (round 4, run 49815438673) reproduced it, and the other three Windows programs of that build, byte
  for byte. Only `mwcli.exe` is bundled: `EightMax.exe` (`d0e5d98a...c99c5a`), `eqtime.exe` (`ef5e4c73...9c4ab3`) and
  `gpustress.exe` (`cacef950...b749`) are listed in `IDENTITY.json` with their SHA-256 and are not used by the Workbench (as for 5.36).
- `ENGINE-MANIFEST.json`: written by `tools/engine-manifest-0370m65.cjs` with `--build 7f6da16c6019e6a4 --api-version 1.2.0
  --result-compatible-with 7f8469d8a33cab7f,2e68f567199245a4 --check-embedded-build --workbench 0.37.0-m6.6`. Its `mwcli.exe` entry,
  build, API version and `resultCompatibleWith` equal the evidence manifest
  `evidence/0.37.0-m66/engine-manifest-537/windows-x64.ENGINE-MANIFEST.json`; like the 5.36 manifest it also lists `IDENTITY.json` and
  `README.txt`, so a changed record is refused too. Manifest SHA-256 `963ead8247efd1b6aa179f45bc6c2494d663b3b49b6332273f5635bef30db3dd`.
- `solvers/TRUSTED-ENGINES.json`: the 5.37 entry added with `tools/trusted-engines-0370m65.cjs --merge` (status supported); the
  three 6.5 entries and their manifests are byte-identical to Milestone 6.5. The test pins
  (`tests/fixtures/m65/pinned-engines-0370m65.cjs`) name the 5.37 manifest and program SHA-256.
- Checks at bundling (`evidence/0.37.0-m66/engine-bundle-537/`): `mwcli.exe --build-id` and `--capabilities` under Wine
  (functional evidence only, not a Windows result) print build `7f6da16c6019e6a4`, apiVersion `1.2.0`, platform `windows-x64` and the
  same capabilities as the Linux build of the same source except the order of `huSolver.cores` and `huSolver.autoCore`
  (`avx2` on Windows, `gen` on Linux).

## 2. The default engine of Milestone 6.6: EightMax 5.37

**Decision.** The default engine of Milestone 6.6 is EightMax 5.37 (`eightmax-5.37`). Nothing selected, the engine manager
uses the newest usable engine with status `supported` (rule of m65-design 2.3, `defaultOf` in `analysis/engine-manager.cjs`,
unchanged); with 5.37 and 5.36 both supported that is 5.37. 5.36 (supported), 5.35 (legacy) and the 5.1 rollback stay installed
and selectable (`ENGINES.cmd select ID`, `ENGINES.cmd rollback`).

**Reason.**

1. m66-design 0.4 and m65-design 2: the Workbench uses the newest trusted engine whose capabilities cover the request. 5.37's
   capabilities contain every verb, feature, list entry and limit of 5.36 (checked by `tests/engines-537-0370m66.test.cjs` on the
   recorded capability documents), so the newest engine covers every request that 5.36 covers, plus the 5.37 additions
   (EV policy `averageThenCurrent`, `evMaxSamples` 64,000,000, the deterministic heads-up checkpoint `EM8SOL4`).
2. Results stay comparable: 5.37 lists `7f8469d8a33cab7f` (5.36) and `2e68f567199245a4` (5.35) in `resultCompatibleWith`. Evidence,
   by the program it was measured on:
   - on the bundled bytes: the Windows compat run of Windows CI round 4 (run 49815438673, exit 0); that pinned-toolchain build
     reproduced `mwcli.exe` (`15082670...8f96`) byte for byte. This is the only compatibility result on the bundled program;
   - on other builds of the same source (same build id `7f6da16c6019e6a4`, NOT these bytes): T job round 2 (run 49826063202), the 5.36
     compatibility suite 70 of 70 on Linux and on Windows and the EV identity check against 5.36 (PASS, 15 requests). Its Linux
     program was built with the runner's gcc 15.2 and its Windows programs with the current MSYS2 UCRT64 GCC, so they are not identity
     evidence (WINDOWS-REGRESSION-FIXES-5.37.md section 8);
   - on the pinned gcc 13.3 Linux build of this source (`f2ba4d20...6ec3`, not bundled): identical to 5.36 in 16 of 16 heads-up cases
     (probe run 49843117542);
   - T job round 3 (run 49849110349, record T-CI-5.37-ROUND-3.md; PASS 21, BLOCKED 9 GPU, FAIL 0), NOT these bytes either:
     Linux on the pinned gcc-13 build (runner `mwcli` byte-identical to `f2ba4d20...6ec3`): heads-up identity against 5.36 PASS,
     40 cases / 120 comparisons, `--ev` identity PASS (15 requests), compatibility suite 70 of 70; Windows on the MSYS2 UCRT64
     runner build (not the bundled `mwcli.exe`): compatibility suite 70 of 70;
   - heads-up identity of the bundled `mwcli.exe` against 5.36: NOT RUN (round 4 skipped it; the 5.36 reference program is a Linux program).

   Stored states and cached results of 5.36 and 5.35 are reusable by 5.37 because 5.37 claims it (m65-design 2.4); 5.36 does NOT
   reuse 5.37 results (its list names only 5.35).
3. No silent change of an existing request: 5.37 changes behaviour only behind new request options (m66-design 0.4); for every
   request of the compatibility suite 5.37 gives the same bytes as 5.36. With policy `auto` (the 6.6 linked default) 5.37 uses `averageThenCurrent` and labels it; a
   request with `evPolicy: 'average'` keeps the 6.5 EV exactly.

**What an older engine does with a 5.37-only feature.** Refused with `engine-feature-missing`, never emulated: an explicit
`evPolicy: 'averageThenCurrent'` on 5.36, 5.35 or 5.1 is refused before anything is trained; `auto` falls back to `average` with
the label "the 6.5 behaviour". The heads-up DCFR route needs `capabilities.huSolver` (5.36 and 5.37); on 5.35 and 5.1 it is refused
`engine-feature-missing` unless the request opts into the labelled MCCFR fallback (unchanged since 6.5).

**The 5.37 release archive.** `EightMax-Windows-5.37.zip` (SHA-256 `99363813d434a2aa373ced99b5d188de09aa0892a30e7ffc6d5c15e9ffd44f01`,
103,575,837 bytes) and `EightMax-5.37-evidence-beside.zip` (`35e326268d42b36d88c42242a6e242d482768b5f2067ac64ab484f9ea51cbd5b`),
branch `eightmax-5.37`, folder `release-5.37/`. It ships the same programs as `solvers/eightmax-5.37/` (build 7f6da16c6019e6a4,
`mwcli.exe` `15082670...8f96`). Its regression record is the full Linux regression of the release build (1047 tests, 1008 PASS,
0 FAIL, 39 SKIPPED); the Windows CI regression still has the c1d520 FAIL below, so 5.37 is released but not fully accepted.

**Open items that concern 5.37 (not hidden by the default).**

- c1d520 (v520_hu, the heads-up host `EightMax.exe` with its automatic AVX2+FMA core): FAILS on the Windows CI runner (round 4,
  raked 8.674472795149324e-3 vs bound 6.450e-3), OPEN; cause recorded as FMA contraction (WINDOWS-REGRESSION-FIXES-5.37.md sections 4
  and 8). `mwcli.exe` lists `autoCore` `avx2` under Wine, so its heads-up solves on a processor with AVX2+FMA use that core unless
  another is asked for.
- Heads-up identity against 5.36 FAILED on T round 2 because of the runner's gcc 15.2 (probe run 49843117542: the gcc 13.3 build
  is identical to 5.36). T round 3 (run 49849110349, build 7f6da16c6019e6a4, record T-CI-5.37-ROUND-3.md on branch `eightmax-5.37`)
  with the pinned gcc-13 on ubuntu-24.04: PASS 21, BLOCKED 9 (GPU: no device on hosted runners), FAIL 0; heads-up identity
  against 5.36 PASS, 40 cases / 120 comparisons, on the runner's Linux `mwcli` (byte-identical to f2ba4d20...6ec3); `--ev`
  identity PASS (15 requests); compatibility suite 70/70 on Linux and on Windows (Windows: the MSYS2 UCRT64 runner build, not
  the bundled `mwcli.exe`); checkpoints and threads PASS. The note "PENDING / NOT RUN when this folder was made" in
  `solvers/eightmax-5.37/IDENTITY.json` predates round 3; it is left unchanged because changing that file would need a new
  manifest and trust entry.
- Heads-up identity of the bundled Windows `mwcli.exe` against 5.36: NOT RUN (see 2.2).
- The bundled `mwcli.exe` has not been run on Windows by this package (Wine only). The Windows checks of
  `tests/engines-537-0370m66.test.cjs` (bundled engine verifies, default, launcher identity) run on the Windows CI job: NOT RUN here.

## 3. Launcher

`RUN-SOLVER-ANALYSIS.cmd` (package W1) prints the engine in effect through `tools/solver-analysis-0370m64.cjs identity
--engine-manager`; with nothing selected it now names `eightmax-5.37 (EightMax 5.37, build 7f6da16c6019e6a4, supported, trusted) -
chosen: the default engine` (checked with fake engines on Linux; the check with the bundled program on Windows CI: NOT RUN yet). `RUN-SOLVER-ANALYSIS.cmd
5.35 ...` keeps the pinned EightMax 5.35 program of Milestone 6.4.

## 4. Limits

Every new path is at most 120 characters inside the 6.6 ZIP (top folder `EightMax-Test-Workbench-0.37.0-Milestone-6.6/` counted; the
longest new one is `EightMax-Test-Workbench-0.37.0-Milestone-6.6/evidence/0.37.0-m66/engine-bundle-537/windows-wine-capabilities.json`,
113 characters) and every file is under 100 MiB (the largest new file is `mwcli.exe`, 5,364,736 bytes).

Open release item (not caused by this package, not judged by its test): the Milestone 6.5 ZIP used the top folder
`EightMax-Test-Workbench/` (24 characters; its longest entry is exactly 120 characters). Under the longer 6.6 top folder
`EightMax-Test-Workbench-0.37.0-Milestone-6.6/` (46 characters), 341 of the 2,738 files of `SHA256SUMS.txt` would exceed 120 characters
(327 from Milestone 6.5 and earlier, for example `evidence/0.36.2-m3/relocated/...`, and 14 added by other 6.6 packages under
`evidence/0.37.0-m66/`); under `EightMax-Test-Workbench/` none does. The release tool must either keep the 6.5 top folder or
relocate those files (the test prints the count as a diagnostic).

## 5. Tests

`tests/engines-537-0370m66.test.cjs` (new) and the changed expectations of `tests/engine-manager-0370m65.test.cjs` and
`tests/fixtures/m65/pinned-engines-0370m65.cjs` (`docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`, package R-W1).

## 6. Errata (fix pass)

Wrong SHA-256 abbreviations corrected in Milestone 6.6 texts: `eqtime.exe` above (`ef5e4c73...9c4ab3`), the 5.36 Linux program
`66869303...3a34` in `evidence/0.37.0-m66/engine-bundle-537/full-suite-2205993.txt`, `docs/BENCHMARKS-0.37.0-M6.6.md`,
`docs/ENDURANCE-0.37.0-M6.6.md` and `docs/STRATEGY-STORE-0.37.0-M6.6.md` (there also the 5.37 Linux program `f2ba4d20...9c26ec3`).
Not changed, recorded here: `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.5.md` (a Milestone 6.5 file) writes the 5.36 Linux program with the wrong suffix `0a34`, and
`evidence/0.37.0-m66/store/store-resume-linux-536-537.json` (a runner statement recorded by package P, not measured) writes the wrong suffix `3f34`;
the full value is `66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34`.
`tests/engines-537-0370m66.test.cjs` checks every abbreviation in this package's texts against the full values it knows.

## 7. Release CI round r4: install rename on Windows (fixed)

In release CI round r4 (run 49939472685) the clean-folder suite had one failure: the 6.5 runner test that installs the extracted 5.36
release into a user data folder was refused `engine-install-failed` with `EPERM: operation not permitted, rename
'...\data\engines\.install-eightmax-5.36-release-XXXX' -> '...\data\engines\eightmax-5.36-release'`, after "copy verified", and was
rolled back correctly. The same test passed in rounds r1 to r3 on the same code. A folder that holds a program copied a moment ago can
be held open briefly on Windows (typically by the virus scanner reading the new `mwcli.exe`), and renaming the folder then fails with a
sharing error. A user's install could fail the same way, so this was a product defect, not a test defect.

Fix (`analysis/engine-manager.cjs`, `renameDir`): on Windows only, a rename of the install folder (and of the previous folder moved
aside on `replace`) that fails with `EPERM`, `EACCES` or `EBUSY` is tried again after 50, 100, 200, 400, 800, 1000, 1500 and 2000 ms
(at most 9 attempts, about 6 s). Every retry is a line of the install steps (`new folder: rename attempt N failed with EPERM (a file
still in use); retrying in M ms`). Any other error, any error on Linux or macOS, and a failure of the last attempt are reported as
before (`engine-install-failed`, rolled back). No check of the install was removed or weakened; the copy is verified before the rename
and the installed engine is verified after it, as before. Tests: two new tests in `tests/engines-537-0370m66.test.cjs` (the helper,
and an install with an injected rename failing twice, always, and on Linux); both fail without the fix (mutation check).
The three error codes have plain-language entries in `src/solver-explain-0370m66.js` (`EPERM`, `EACCES`, `EBUSY`), because an install
message can name them; the full suite of dev commit f8bfb9b found them missing (`tests/solver-explain-0370m66.test.cjs`, 1 fail of
2128), fixed in dev commit aa44e6c. The standalone `START.html` embeds that file and was rebuilt with `tools/build.py` in the next commit
(the full suite of aa44e6c found it stale: `tests/release-consistency.test.cjs`, 1 fail of 2128).
