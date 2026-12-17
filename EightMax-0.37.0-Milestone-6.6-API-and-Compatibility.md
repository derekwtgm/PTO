# EightMax Test Workbench 0.37.0, Milestone 6.6: Solver API 1.2.0, compatibility and engines

## Summary

EightMax 5.37 (build `7f6da16c6019e6a4`) reports **Solver API 1.2.0**. EightMax 5.36 reported 1.0.0. Versions 1.1.0 and 1.2.0 are
MINOR versions, so they only add things. A request that uses no 5.37 option gets the same bytes as on 5.36. 5.37 declares
`resultCompatibleWith` = [`7f8469d8a33cab7f` (5.36), `2e68f567199245a4` (5.35)]. The Workbench may therefore reuse a 5.36 or 5.35
state or result with 5.37 for the identical request. The reverse is not allowed: 5.36 does not list 5.37.

In the Workbench, 5.37 is bundled as `eightmax-5.37` and is the **default engine**. 5.36 (supported), 5.35 (legacy) and the 5.1
rollback engine stay installed and selectable. The engine manager code is unchanged since Milestone 6.5. An older engine that is asked
for a 5.37-only feature refuses it with `engine-feature-missing`. The Workbench never emulates the feature.

**Status in short:**

- Compatibility suite (70 checks): PASS 70/70 on Linux, and on Windows with the MSYS2 runner build (T rounds 2 and 3). The shipped
  `mwcli.exe` passed the compat job with exit 0 (Windows CI round 4), but no pass count was recorded for it.
- `--ev` identity against 5.36: PASS, 15 requests, Linux only.
- Heads-up identity against 5.36: PASS **only for the pinned toolchain** (gcc 13.3, Linux: 40 cases / 120 comparisons in T round 3).
  It FAILED with the runner's gcc 15.2 in T round 2. Heads-up identity of the shipped Windows `mwcli.exe`: **NOT RUN**.
- 5.37 is released but **not fully accepted**. Its Windows CI round 4 has 1 open FAIL (c1d520).
- Workbench CI combination matrix: release CI round r1 (run 49923812397) recorded **FAIL** (FAIL 1, BLOCKED 5, NOT RUN 2, PASS 0)
  because of workflow and judge defects. Rounds r2 to r6 are on record too (r2 FAIL, r3 CANCELLED, r4 FAIL, r5 CANCELLED, r6 PASS
  on a superseded tree). The current release CI round is **r7** (run 49964783825): **PASS** (PASS 8), all five matrix cells PASS;
  it built the published Workbench 6.6 ZIP (section 8). A PASS of the release CI is not full acceptance: endurance and the PC
  hardware tests are separate, and the Workbench 6.6 release is published but **not fully accepted**.

Nothing in this document is a claim of GTO accuracy. Trained strategies stay approximate.

**Sources** (every number below comes from one of these):

- Solver 5.37 (branch `eightmax-5.37`, `EightMax/`): `API-COMPATIBILITY-5.37.md`, `SOLVER-API-1.0.md` sections 3A, 3B, 5 and 6,
  `RELEASE-5.37.md`, `BUILD-IDENTITY-5.37.md`, `WINDOWS-CI-5.37-ROUND-4.md`, `T-CI-5.37-ROUND-2.md`, `T-CI-5.37-ROUND-3.md`,
  `WINDOWS-REGRESSION-FIXES-5.37.md`, `validation/5.37/T/`; release archive `release-5.37/EightMax-Windows-5.37.sha256`.
- Workbench 0.37.0 Milestone 6.6 tree: `docs/ENGINES-0.37.0-M6.6.md`, `docs/ENGINES-0.37.0-M6.5.md`,
  `docs/EV-AND-FALLBACK-0.37.0-M6.6.md`, `docs/STRATEGY-STORE-0.37.0-M6.6.md`, `docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md`,
  `evidence/0.37.0-m66/engine-bundle-537/full-suite-2205993.txt`.
- This branch: `dev-records-0.37.0-M6.6/DESIGN-0.37.0-M6.6-and-5.37.md` (sections 0.4, 1 and 7), `dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md`,
  `dev-records-0.37.0-M6.6/STORE-PROOF-ROUND-1.md`, `dev-records-0.37.0-M6.6/release-ci-r1/` (`README.md`, `verdict.md`,
  `wb65-536-cell-result.json`, `wb65-536-identity-tool.json`), `dev-records-0.37.0-M6.6/release-ci-r2/` to `release-ci-r7/`
  (`README.md`, `verdict.md`; r7 also `clean-suite-result.json`, `clean-skip-reasons.txt`), `ci-request-0370m66.json` (round r7),
  `BUILD-IDENTITY-0.37.0-Milestone-6.6.json`.

## 1. Version and version rules

| Item | 5.36 | 5.37 | Source |
|---|---|---|---|
| `apiVersion` (`mwcli --capabilities`) | `1.0.0` | `1.2.0` | API-COMPATIBILITY-5.37.md section 1 |
| version / build | 5.36 / `7f8469d8a33cab7f` | 5.37 / `7f6da16c6019e6a4` | API-COMPATIBILITY-5.37.md section 1; BUILD-IDENTITY-5.37.md |
| `resultCompatibleWith` | `["2e68f567199245a4"]` | `["7f8469d8a33cab7f","2e68f567199245a4"]` | API-COMPATIBILITY-5.37.md section 2 |
| verbs | - | the same list as 5.36; no verb added or removed | API-COMPATIBILITY-5.37.md section 2 |
| Linux usage text | - | byte-identical to 5.36 | API-COMPATIBILITY-5.37.md section 3 |

The version rules (SOLVER-API-1.0.md section 6):

- A caller accepts any `1.x.y`.
- MINOR means additions only. Existing bytes for existing requests stay the same, and callers ignore fields they do not know.
- `resultCompatibleWith` may list only builds that the compatibility suite proved byte-identical.
- A program without `--capabilities` (5.35 and older) is "API none". It is used only through a built-in profile of its known build.

1.1.0 is package S2 and 1.2.0 is package S3. Both ship in 5.37.

## 2. What API 1.1.0 and 1.2.0 add

Every addition is opt-in. A request without a new option gives the 5.36 bytes (API-COMPATIBILITY-5.37.md section 2).

### 2.1 Requests and output (SOLVER-API-1.0.md 3A and 3B; API-COMPATIBILITY-5.37.md section 2)

| API | Where | Addition | Default (= 5.36 behaviour) |
|---|---|---|---|
| 1.1.0 | `--ev` request | `samples` and `minSamples` up to 64,000,000 (5.36: up to 2,000,000). `--gain` keeps 64..2,000,000. | `samples` 20,000, `minSamples` 100 |
| 1.1.0 | `--ev` request | `policy` value `averageThenCurrent` (besides `average` and `current`) | `average` |
| 1.1.0 | `--ev` output, only with `averageThenCurrent` | `averageShare[]`, `currentShare[]`; in `coverage`: `currentLookups`, `averageLookups`, `maxActionCurrentShare`, `opponentReachCurrentShare[]`, `policyShares` | not printed |
| 1.2.0 | `--hu-estimate`, `--hu-solve` | `layout=full\|compact` | `full` |
| 1.2.0 | `--hu-estimate`, `--hu-solve` | `sums8=0\|1` (8-bit strategy sums). It FAILED its numerical validation and is disabled: `sums8=1` exits 1 unless `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1` is set, which exists only to re-run that validation. | `0` |
| 1.2.0 | `--hu-solve` | `checkpoint=FILE`, `checkpointEvery=K`, `resume=FILE` (format EM8SOL4). They need `checkEvery` > 0 and `det=1`. | no checkpoint |
| 1.2.0 | heads-up output, only with a 5.37 option | `storage{...}`, `predictedPeakRssMiB`; `--hu-solve` also `layout`, `sums8`, `checkpoint{...}`, `resumedFrom{...}` | not printed |
| host setting, not part of the mwcli API | desktop host `EightMax.exe` / Linux `eightmax` | environment variable `EIGHTMAX_HU_CORE=gen\|avx2\|auto`; any other value: the host does not start (exit 2) | unset = `auto` = the 5.36 choice |
| additive | Windows `mwcli.exe` | `core=gen` accepted | the 5.36 automatic core |

Notes from the API text:

- **`averageThenCurrent`.** Each information set uses the normalized average strategy where its sums are positive. Otherwise it uses
  the regret-matching current strategy where the row exists, and the fallback policy where there is no row. The API calls the
  justification "a heuristic, not a theorem": no-regret guarantees cover the average strategy, not the current one
  (SOLVER-API-1.0.md 3A).
- **`layout=compact`.** It gives the same bits per iteration as `layout=full`. With a fixed check schedule (`checkEvery` > 0) or
  `target=0` the solution is identical. With the default host schedule and a target above 0, the solve can stop at another
  iteration and give another solution. Measured saving: 3 to 7 % on flop trees from 89 MiB up. On small trees compact can need more
  memory than full. Float32 compact iterations are 20 to 25 % slower (SOLVER-API-1.0.md 3B).
- **`predictedPeakRssMiB`.** Per size band of the memory model: PASS (within 5 % on every run) for the medium (10 to 100 MiB) and
  large (from 100 MiB) bands, **FAIL** for the small band (below 10 MiB). Measured at 2 threads only (SOLVER-API-1.0.md 3B).
- **Checkpoints.** A resumed solve gives the bits of the uninterrupted solve. Resume needs the same cfg, core, build, det, checkEvery,
  layout and sums8; the thread count may differ (SOLVER-API-1.0.md 3B).

### 2.2 New `--capabilities` fields (API-COMPATIBILITY-5.37.md section 2)

| Field | 5.37 value | When absent (5.36 and older) |
|---|---|---|
| `features.evPolicies` | `["average","current","averageThenCurrent"]` | only `average` and `current` |
| `features.evMaxSamples` | `64000000` | 2,000,000 |
| `huSolver.layouts` | `["full","compact"]` | full only; do not send `layout=` |
| `huSolver.sums8` | `{"default":false,"enabled":false,"validated":false,"experimentalEnv":"EIGHTMAX_HU_SUMS8_EXPERIMENTAL"}` | no `sums8=` |
| `huSolver.rssModel` | `"5.37"` | no `predictedPeakRssMiB`; use `stats.memMB` |
| `huSolver.checkpoint` | `{"format":"EM8SOL4","resume":"bit-identical","requires":[...]}` | no heads-up checkpoints |
| `huSolver.cores` (Windows) | `["avx2","sse","gen"]` (5.36 Windows: `["avx2","sse"]`; seen under Wine, functional evidence only) | no `core=gen` on Windows |
| `resultCompatibleWith` | `["7f8469d8a33cab7f","2e68f567199245a4"]` | section 4 below |

A caller uses an option only when the capability that announces it is present (SOLVER-API-1.0.md 3A and 3B).

### 2.3 Defaults that did not change (API-COMPATIBILITY-5.37.md section 3)

- Every verb, its arguments, exit codes, state formats (EMMW4 and earlier), node, EV and gain output.
- `--ev` default policy `average`.
- Heads-up defaults: `layout=full`, `sums8=0`, no checkpoint, the default core. `stats.memMB` stays the admission estimate.
- `--hardware` gives the same recommendation as 5.36. The thread defaults are **provisional** until the PC thread results exist.
- Only requests that 5.36 refuses can now succeed (`--ev` `samples` 2,000,001 to 64,000,000).

### 2.4 Which 5.37 additions the Workbench 6.6 uses

| Addition | Used by the Workbench 6.6? | Source |
|---|---|---|
| `averageThenCurrent` | Yes. EV policy `auto` (the 6.6 default) uses it when the engine lists it in `features.evPolicies`, and labels the result (`coverage.quality.evPolicy`). | docs/EV-AND-FALLBACK-0.37.0-M6.6.md |
| `evMaxSamples` | Yes, as the engine cap of the two-stage EV. An engine that lists no value is treated as 5.35 / 5.36 (2,000,000). A needed sample count above the cap gives no second run and the warning `ev-samples-capped`. | docs/EV-AND-FALLBACK-0.37.0-M6.6.md section 1 |
| heads-up checkpoint EM8SOL4 | No. The strategy store keeps MCCFR training states; heads-up DCFR solutions are not stored. | docs/STRATEGY-STORE-0.37.0-M6.6.md section 8 |

A fallback share measured under `averageThenCurrent` counts a strictly smaller set than under `average`. It is **not comparable**
with 6.5 figures (policy `average`), and the current-strategy share is reported separately as a non-gating figure
(docs/EV-AND-FALLBACK-0.37.0-M6.6.md). The frozen fallback threshold 0.25 is unchanged.

## 3. 5.37 as released

| Item | Value | Source |
|---|---|---|
| Release archive | `EightMax-Windows-5.37.zip`, SHA-256 `99363813d434a2aa373ced99b5d188de09aa0892a30e7ffc6d5c15e9ffd44f01`, 103,575,837 bytes | branch `eightmax-5.37`, `release-5.37/EightMax-Windows-5.37.sha256`; docs/ENGINES-0.37.0-M6.6.md section 2 |
| Evidence beside the archive | `EightMax-5.37-evidence-beside.zip`, SHA-256 `35e326268d42b36d88c42242a6e242d482768b5f2067ac64ab484f9ea51cbd5b` | same |
| Shipped `mwcli.exe` | `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96` (5,364,736 bytes). The pinned-toolchain Windows CI build of round 4 (run 49815438673) reproduced it byte for byte. | docs/ENGINES-0.37.0-M6.6.md section 1; WINDOWS-CI-5.37-ROUND-4.md |
| Linux full regression of the release build | 1047 tests: 1008 PASS, 0 FAIL, 39 SKIPPED | RELEASE-5.37.md |
| Windows CI round 4 regression | 933 passed, 1 FAILED, 113 skipped | WINDOWS-CI-5.37-ROUND-4.md |
| The open FAIL | c1d520 (v520_hu, the heads-up host with its automatic AVX2+FMA core): raked difference 8.674e-3 against the bound 6.450e-3. Deterministic; the bound is not widened. OPEN. Recorded cause: FMA contraction. | WINDOWS-CI-5.37-ROUND-4.md; WINDOWS-REGRESSION-FIXES-5.37.md sections 4 and 8 |
| Acceptance | **released but not fully accepted** | RELEASE-5.37.md |

Skipped tests are not passes. The Linux regression does not change the Windows c1d520 FAIL.

## 4. `resultCompatibleWith` and its evidence

**Claim.** A state or result made by 5.36 (`7f8469d8a33cab7f`) or 5.35 (`2e68f567199245a4`) may be reused by 5.37 for the identical
canonical request (spec, deals, seeds, streams, abstraction, options). A result made by 5.37 with a 5.37 option (for example
`averageThenCurrent` or `layout=compact`) has no 5.36 equivalent and must not be offered to 5.36 (API-COMPATIBILITY-5.37.md sections 4
and 5).

**Evidence, by the program it was measured on.** The build id is a source fingerprint, so the same build id does not mean the same
program bytes. The table therefore names the program.

| Evidence | Program | Platform | Result | Source |
|---|---|---|---|---|
| Compatibility suite (70 checks) | pinned gcc-13 build `f2ba4d20...6ec3` (T round 3); locally the same | Linux | **PASS 70/70** | `validation/5.37/T/compat-linux-T.json`; T-CI-5.37-ROUND-3.md (run 49849110349) |
| Compatibility suite | runner gcc 15.2 build (T round 2) | Linux | PASS 70/70 | T-CI-5.37-ROUND-2.md (run 49826063202) |
| Compatibility suite | MSYS2 UCRT64 runner build, **not** the shipped `mwcli.exe` | Windows hosted runner | PASS 70/70 (T rounds 2 and 3) | T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md |
| Compatibility suite | the shipped `mwcli.exe` bytes (reproduced in CI) | Windows hosted runner | compat job **exit 0; no pass count recorded** | WINDOWS-CI-5.37-ROUND-4.md (run 49815438673) |
| Compatibility suite | Windows `mwcli.exe` | Wine | 70/70, functional evidence only, not a Windows result | `validation/5.37/T/compat-wine-T.json` |
| `--ev` identity against the 5.36 release program | Linux builds (local, T round 2, T round 3) | Linux | **PASS**: 15 requests, 0 differences outside timing and memory fields | `validation/5.37/T/ev-identity-T.json`; T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md |
| Heads-up identity against the 5.36 release program | pinned gcc 13.3 build | Linux | **PASS**: 40 cases / 120 comparisons locally and in T round 3; 16/16 in probe run 49843117542 | `validation/5.37/T/hu-identity-T.json`; T-CI-5.37-ROUND-3.md |
| Heads-up identity against 5.36 | runner gcc 15.2 build | Linux | **FAIL**: all AVX2 float32 cases differ. The cause is the compiler, not the engine source. The FAIL stays on record. | T-CI-5.37-ROUND-2.md |
| Heads-up identity against 5.36 | the shipped Windows `mwcli.exe` | Windows | **NOT RUN** (round 4 skipped it: the 5.36 reference program is a Linux program) | API-COMPATIBILITY-5.37.md section 4; WINDOWS-CI-5.37-ROUND-4.md |

What this means:

- The heads-up identity claim holds for programs built with the pinned toolchain (the shipped programs, BUILD-IDENTITY-5.37.md).
  It does not hold for a rebuild with another compiler (API-COMPATIBILITY-5.37.md section 4).
- On Windows, the heads-up identity of the shipped program against 5.36 is not measured. It is NOT RUN, not a pass.
- T round 3 in total: PASS 21, BLOCKED 9 (GPU: no device on hosted runners), FAIL 0 (T-CI-5.37-ROUND-3.md). BLOCKED is not a pass.

### 4.1 Reuse in the Workbench strategy store

| Case | Result | Source |
|---|---|---|
| Rule | A build is reusable by an engine when it is the engine's own build or listed in its `resultCompatibleWith`. An entry is reusable only when every build in its history is reusable. | docs/STRATEGY-STORE-0.37.0-M6.6.md section 2 |
| 5.36 run continued by 5.37 | Accepted. State equal to the 5.36 uninterrupted state; entry history [5.36 segment, 5.37 segment], `mixedBuilds` true. | docs/STRATEGY-STORE-0.37.0-M6.6.md |
| 5.37 run resumed by 5.36 | Refused with `run-engine-incompatible` | same |
| Store proof in CI, round 1 (run 49850387900): 5.36 release build and the 5.37 build compiled in the job from `eightmax-5.37` commit `fe4726e7` with the pinned gcc-13 (byte-identical to `f2ba4d20...6ec3`) | 21 tests: PASS 20, FAIL 0, SKIPPED 1. Required items "REAL 5.36", "REAL 5.37", "REAL 5.36 + 5.37" and "hu-cfg-export REAL 5.36": PASS. The Windows item was SKIPPED on Linux. | dev-records-0.37.0-M6.6/STORE-PROOF-ROUND-1.md |
| Windows store proof with the bundled 5.36, 5.35 and 5.1 rollback | PASS in development CI round 4 (ok 1892). That tree did not bundle 5.37 yet. | dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md |
| Windows store proof with the bundled 5.37 | **PASS** on a hosted Windows runner: the test "M6.6 P REAL Windows: the bundled 5.37, 5.36, 5.35 and 5.1 rollback engines - chunked, paused + resumed, store-continued, killed + recovered == uninterrupted" ran and passed in the clean-folder suite of release CI round r7 (run 49964783825). On the PC: NOT RUN. | dev-records-0.37.0-M6.6/release-ci-r7/README.md; docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md |

The store document calls the 5.36 -> 5.37 mixed-build acceptance **provisional** until CI repeats it with a committed 5.37 build
(docs/STRATEGY-STORE-0.37.0-M6.6.md sections 5 and 8). STORE-PROOF-ROUND-1 ran the same tests in CI on Linux with a 5.37 build compiled
in the job from the committed `fe4726e7` (PASS, see the table). No record withdraws the word "provisional": the store document
still names the CI repetition as open, and STORE-PROOF-ROUND-1 does not say that it lifts it. The Windows store proof of the
bundled engines passed in release CI round r7 (see the table); it proves each bundled engine on its own, and no record says that it
repeats the 5.36 -> 5.37 mixed-build case, so it does not lift the word "provisional" either.

## 5. The engine manager in the Workbench 6.6

The engine manager, manifests, trust store, selection, install and rollback are **unchanged since Milestone 6.5**. Milestone 6.6 adds
one engine folder and one trust entry; no engine code changed (docs/ENGINES-0.37.0-M6.6.md).

### 5.1 Installed engines (docs/ENGINES-0.37.0-M6.6.md section 1)

| engineId | Version | Build | API | Status | Program SHA-256 |
|---|---|---|---|---|---|
| `eightmax-5.37` | 5.37 | `7f6da16c6019e6a4` | 1.2.0 | supported, **default** | `15082670bc3ca20870bc347dfdda3f2222a06a97040b5b1f5ad2b901fc2c8f96` |
| `eightmax-5.36` | 5.36 | `7f8469d8a33cab7f` | 1.0.0 | supported | `3f50fa09f9c815bc28ca721b3bc590b49c01807231a7f3fb505b51d56fa117bd` |
| `eightmax-5.35` | 5.35 | `2e68f567199245a4` | none (built-in legacy profile) | legacy | `621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841` |
| `eightmax-5.1-rollback` | 5.1 | `7d08acc7eb4577ee` | none (built-in legacy profile) | rollback | `b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72` |

The 5.37 folder holds `mwcli.exe`, `ENGINE-MANIFEST.json` (SHA-256 `963ead8247efd1b6aa179f45bc6c2494d663b3b49b6332273f5635bef30db3dd`),
`IDENTITY.json` and `README.txt`. Only `mwcli.exe` is bundled; the other three 5.37 Windows programs are listed in `IDENTITY.json` with
their SHA-256 and are not used. The three Milestone 6.5 trust entries and their manifests are byte-identical to Milestone 6.5.

### 5.2 Trust, default, select, rollback, install

| Action | How | Rule | Source |
|---|---|---|---|
| Trust | automatic, before any use | An engine is used only through the trust store: manifest SHA-256, every file's size and SHA-256, and `--build-id` equal to the manifest build. | API-COMPATIBILITY-5.37.md section 5; docs/ENGINES-0.37.0-M6.5.md |
| Default | nothing selected | The newest usable `supported` engine (by version, then id). If none, the newest usable `legacy` engine. A `rollback` engine is never the default. With 5.37 and 5.36 both supported, the default is 5.37. | docs/ENGINES-0.37.0-M6.5.md section 7; docs/ENGINES-0.37.0-M6.6.md section 2 |
| Select | `ENGINES.cmd select ID` | The engine must pass verification now. A selected engine that is rejected later is reported (`engine-selected-rejected`) and NOT replaced by another engine. | docs/ENGINES-0.37.0-M6.5.md sections 4 and 7 |
| Roll back | `ENGINES.cmd rollback` | Selects the engine in effect before the last selection; `engine-no-previous` if there is none. `ENGINES.cmd select eightmax-5.1-rollback` uses the 5.1 program. | docs/ENGINES-0.37.0-M6.5.md sections 3 and 7 |
| Install | `ENGINES.cmd install FOLDER TRUSTFILE` | Copy to a temporary folder, verify, then replace. Any failure rolls the install back (`engine-install-failed`). A read-only installation folder installs per user. | docs/ENGINES-0.37.0-M6.5.md section 8 |

Why 5.37 is the default (docs/ENGINES-0.37.0-M6.6.md section 2):

1. 5.37's capabilities contain every verb, feature, list entry and limit of 5.36. `tests/engines-537-0370m66.test.cjs` checks this on
   the recorded capability documents.
2. Results stay comparable through `resultCompatibleWith` (section 4).
3. No existing request changes silently. With EV policy `auto`, 5.37 uses `averageThenCurrent` and labels it. A request with
   `evPolicy: 'average'` keeps the 6.5 EV exactly.

### 5.3 Launcher

With nothing selected, `RUN-SOLVER-ANALYSIS.cmd` names `eightmax-5.37 (EightMax 5.37, build 7f6da16c6019e6a4, supported, trusted) -
chosen: the default engine`. This was checked with fake engines on Linux, and with the bundled program on a hosted Windows runner
in the clean-folder suite of release CI round r7 (run 49964783825): the test "M6.6 R-W1 REAL Windows: the bundled 5.37 verifies
(build, --capabilities 1.2.0) and is the default; the launcher identity names it; 5.36 selectable" ran and passed
(dev-records-0.37.0-M6.6/release-ci-r7/README.md). On your PC it is NOT RUN.
`RUN-SOLVER-ANALYSIS.cmd 5.35 ...` keeps the pinned 5.35 program of Milestone 6.4 (docs/ENGINES-0.37.0-M6.6.md section 3).

In development CI round 4 (run 49850386087) the Windows launcher identity named `eightmax-5.36` as the default. That tree did not
bundle 5.37 yet (dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md). It is therefore not evidence for 5.37 as the default on Windows.

## 6. What older engines do with 5.37-only features

The rule (design 0.4; API-COMPATIBILITY-5.37.md section 5): use a 5.37 option only when its capability is present. Otherwise refuse
with `engine-feature-missing`, with the engine's build in the message. **Never emulate a 5.37 feature silently.** For example: do not
cap `samples` at 2,000,000 without saying so, do not drop `layout=compact`, and do not run a heads-up solve without the checkpoint the
user asked for.

| Request | 5.37 | 5.36 (API 1.0.0) | 5.35 (legacy profile) | 5.1 rollback (legacy profile) | Source |
|---|---|---|---|---|---|
| explicit `evPolicy: 'averageThenCurrent'` | used, labelled | refused `engine-feature-missing` before anything is trained | refused, same | refused, same | docs/ENGINES-0.37.0-M6.6.md section 2; docs/EV-AND-FALLBACK-0.37.0-M6.6.md |
| `evPolicy: 'auto'` (default) | `averageThenCurrent`, labelled | `average`, labelled "the 6.5 behaviour" | same as 5.36 | same as 5.36 | same |
| EV samples above 2,000,000 | up to 64,000,000 | capped at 2,000,000 with the warning `ev-samples-capped`; no second run; `ev-ci95` stays the stage-1 result | same as 5.36 | same as 5.36 | docs/EV-AND-FALLBACK-0.37.0-M6.6.md section 1 |
| heads-up DCFR route (needs `capabilities.huSolver`) | available | available | refused `engine-feature-missing`, unless the request opts into the labelled MCCFR fallback | same as 5.35 | docs/ENGINES-0.37.0-M6.6.md section 2 |
| continue a stored strategy (needs `capabilities.train`) | continues | continues | per its profile | per its profile | docs/STRATEGY-STORE-0.37.0-M6.6.md section 1 (otherwise refused `engine-feature-missing`, never retrained from zero) |
| reuse a result made by 5.37 | yes | no (5.36 does not list 5.37); resuming a 5.37 run is refused `run-engine-incompatible` | no | no | API-COMPATIBILITY-5.37.md section 5; docs/STRATEGY-STORE-0.37.0-M6.6.md section 2 |

These refusals are tested by `tests/engines-537-0370m66.test.cjs`: `averageThenCurrent` is refused on 5.36 and on the 5.35 / 5.1
profiles, `huSolver` is refused on 5.35 / 5.1, and with REAL Linux 5.36 + 5.37 builds a selected 5.36 refuses `averageThenCurrent`
before training. The same file's REAL Windows checks (bundled 5.37 verifies, is the default, the launcher names it) run only on
Windows (docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md). They ran and passed in the clean-folder suite of release CI round r7 on a
hosted Windows runner (dev-records-0.37.0-M6.6/release-ci-r7/README.md); on the PC they are NOT RUN.

The full Linux suite with the real 5.36 and 5.37 engines on tree 2205993 (evidence/0.37.0-m66/engine-bundle-537/full-suite-2205993.txt):

| Run | Tests | Pass | Fail | Cancelled | Skipped | Class |
|---|---|---|---|---|---|---|
| 1 | 2104 | 1947 | 11 | 0 | 146 | INVALID (all 11 failures name one stray file the package's own check left in the tree) |
| 2 | 2104 | 1957 | 1 | 0 | 146 | FAIL (one intermittent browser test with a stub engine, `solver-analysis-ui-0370m66` "database table rows 3 !== 2"; it passed in run 1 and 3 of 3 alone; OPEN in this record) |

Later, the R-W1 fix pass found a race in that test, not in the page: the test counted the table rows before the page redrew the
table. The test now waits until the table shows 2 rows, then asserts exactly 2 rows as before; the expected count is unchanged
(docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md, package R-W1 fix pass). Run 2 stays a FAIL on record. Later full suites ran on later
trees: the published tree 1cd9a8e gave, on Linux with the real 5.36 and 5.37 engines, 2154 tests, 2008 pass, 0 fail, 146 skipped
(dev-records-0.37.0-M6.6/release-ci-r7/README.md).

The one new skip is the Windows-only test "M6.6 R-W1 REAL Windows: the bundled 5.37 verifies ...". A skip is not a pass. On Windows
that test ran and passed in the clean-folder suite of release CI round r7 (section 5.3).

## 7. Heads-up checkpoints and other engines

Heads-up checkpoints (EM8SOL4) resume only on the same build, core, cfg bytes, layout and sums8. A different engine must start the
solve again (API-COMPATIBILITY-5.37.md section 5). The Workbench 6.6 does not use this format (section 2.4).

## 8. CI combination matrix

The design asks for these combinations in CI: WB 6.5 + 5.36, WB 6.6 + 5.36, WB 6.6 + 5.37, WB 6.6 + 5.35 (legacy) and WB 6.6 + 5.1
(rollback) (dev-records-0.37.0-M6.6/DESIGN-0.37.0-M6.6-and-5.37.md section 7; `ci-request-0370m66.json`).

| Combination | Expected engine and build | Release CI round r1, run 49923812397 (recorded) | Release CI, current round r7, run 49964783825 (Workbench dev commit `1cd9a8e`, the published build) |
|---|---|---|---|
| WB 6.5 + 5.36 (`wb65-536`) | `eightmax-5.36`, `7f8469d8a33cab7f` | **FAIL** (judge defect, see below) | **PASS** |
| WB 6.6 + 5.36 (`wb66-536`) | `eightmax-5.36`, `7f8469d8a33cab7f` | BLOCKED (no 6.6 ZIP from the package job) | **PASS** |
| WB 6.6 + 5.37 (`wb66-537`) | `eightmax-5.37`, `7f6da16c6019e6a4` | BLOCKED (same) | **PASS** |
| WB 6.6 + legacy 5.35 (`wb66-535`) | `eightmax-5.35`, `2e68f567199245a4` | BLOCKED (same) | **PASS** |
| WB 6.6 + 5.1 rollback (`wb66-51`) | `eightmax-5.1-rollback`, `7d08acc7eb4577ee` | BLOCKED (same) | **PASS** |

Source of the r1 column: dev-records-0.37.0-M6.6/release-ci-r1/README.md and verdict.md. The r1 verdict over all items: **FAIL**
(FAIL 1, BLOCKED 5, NOT RUN 2, PASS 0). The other items of r1 are: package and combined package NOT RUN, clean folder BLOCKED. Only PASS
is a pass.

What happened in r1 (dev-records-0.37.0-M6.6/release-ci-r1/README.md):

- **WB 6.5 + 5.36: FAIL, caused by the CI judge.** Every step succeeded: selection, the 6.5 launcher identity (pinned 5.35, verified),
  the engine-manager identity (`ok` true, `solver.engineId` `eightmax-5.36`, build `7f8469d8a33cab7f`, API 1.0.0, trusted, every check
  ok) and the analysis (native calculation, build `7f8469d8a33cab7f`, engine `eightmax-5.36`, validation ok, coverage exact, no errors)
  (`wb65-536-cell-result.json`, `wb65-536-identity-tool.json`). The judge read the engine id from a field the tool does not write and
  judged FAIL. The judge was fixed to read `solver.engineId`. **The FAIL of r1 stays on record.**
- **The four WB 6.6 legs: BLOCKED.** The package step built the 6.6 ZIP twice with identical SHA-256 and `verify` reported ok, then
  stopped at a bash syntax error in the workflow before writing its result file. No 6.6 ZIP reached the matrix job. The workflow was
  fixed, and a new test runs `bash -n` on every bash step.
- No Workbench program, test threshold or solver changed for the fixes.

Source of the r7 column: dev-records-0.37.0-M6.6/release-ci-r7/README.md and verdict.md. The r7 verdict over all items: **PASS**
(PASS 8): package (the 6.6 ZIP `5f4a819873fc09b5c448fe3ff1c9128f3e2bba08a4006ab916e8b70233bd6fe9`, 95,675,811 bytes, 2696 entries,
the longest 120 characters, built twice byte-identical and verified from a fresh extraction), combined package
(`abfc6716a61353207241de1ebd80a4ae198ff880f5032f9abed9653bd1b4471c`, built twice byte-identical, verified), the clean folder and the
five matrix cells. The clean folder (Windows, a path with spaces and a non-ASCII character, bundled Node.js only, no Python): 2158
tests, 1973 pass, 0 fail, 0 cancelled, 185 skipped (`clean-suite-result.json`). The 185 skipped tests are **not passes**; their
reasons, counted, are in `clean-skip-reasons.txt`.

Rounds r2 to r6, between r1 and r7 (each recorded in `dev-records-0.37.0-M6.6/release-ci-r<N>/`):

| Round | Run | Overlay head | Verdict | Matrix (5 cells) | What stopped it |
|---|---|---|---|---|---|
| r2 | 49925284770 | 46a842a | **FAIL** (PASS 7, FAIL 1) | 5 of 5 PASS | clean folder: 1 fail, a test that started `tools/build.py` with `python3` on a folder with no Python by design |
| r3 | 49930959218 | cbcb9dd | **CANCELLED** by hand | the jobs had finished with result success; nothing of r3 is used | the local full suite found the release record did not name the changed test (3 fails) |
| r4 | 49939472685 | cd5aeb7 | **FAIL** (PASS 7, FAIL 1) | 5 of 5 PASS | clean folder: 1 fail, the 5.36 install refused with `EPERM` on the install folder rename (product defect, fixed in f8bfb9b; docs/ENGINES-0.37.0-M6.6.md section 7) |
| r5 | 49949006792 | aa44e6c | **NOT PASS** (PASS 7, CANCELLED 1) | 5 of 5 PASS | clean folder CANCELLED by hand: the local full suite found the standalone `START.html` stale (fixed in 5037b5d) |
| r6 | 49953024645 | 5037b5d | **PASS** (PASS 8) | 5 of 5 PASS | not the release tree: endurance round e4 found a strategy-store defect (docs/STRATEGY-STORE-0.37.0-M6.6.md section 9); the fix changed the tree |

CANCELLED is not a pass. The FAIL and CANCELLED rounds stay on record. The first CI run of WB 6.6 with every engine in this matrix
was r2 (5 of 5 PASS); r7 is the round of the published build.

Related results outside this matrix:

- Development CI round 4 (run 49850386087), tree without 5.37 bundled: Windows 2098 tests, 1946 pass, 0 fail, 0 cancelled, 152
  skipped; Linux 2095 tests, 2042 pass, 0 fail, 0 cancelled, 53 skipped; probe of 5.35, 5.36 and 5.1 rollback: success
  (dev-records-0.37.0-M6.6/DEV-CI-ROUND-4.md).
- WB 6.5 + 5.37 is not part of the matrix. It is not tested: NOT RUN.

## 9. Open items and items that are not passes

| Item | Class | Source |
|---|---|---|
| c1d520, Windows CI round 4 of 5.37 (automatic AVX2+FMA heads-up core) | FAIL, OPEN | WINDOWS-CI-5.37-ROUND-4.md |
| Heads-up identity of the shipped Windows `mwcli.exe` against 5.36 | NOT RUN | API-COMPATIBILITY-5.37.md section 4 |
| Pass count of the compat suite on the shipped `mwcli.exe` | not recorded (job exit 0) | WINDOWS-CI-5.37-ROUND-4.md |
| Heads-up identity with a non-pinned compiler (gcc 15.2) | FAIL (T round 2, on record) | T-CI-5.37-ROUND-2.md |
| GPU checks of T round 3 | BLOCKED (no device on hosted runners) | T-CI-5.37-ROUND-3.md |
| `predictedPeakRssMiB`, small band (below 10 MiB) | FAIL | SOLVER-API-1.0.md 3B |
| `sums8=1` | failed its validation; disabled | SOLVER-API-1.0.md 3B |
| `--hardware` thread defaults | provisional until the PC thread results exist | API-COMPATIBILITY-5.37.md section 3 |
| Bundled 5.37 on Windows: verify, default, launcher identity, store proof | PASS on a hosted Windows runner: both REAL Windows tests ("M6.6 R-W1 REAL Windows ..." and "M6.6 P REAL Windows ...") ran and passed in the clean-folder suite of release CI round r7 (run 49964783825). On the PC: NOT RUN. | dev-records-0.37.0-M6.6/release-ci-r7/README.md; docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md |
| Release CI round r1 (run 49923812397) | FAIL (FAIL 1, BLOCKED 5, NOT RUN 2) | dev-records-0.37.0-M6.6/release-ci-r1/verdict.md |
| Release CI rounds r2 to r6 | r2 FAIL, r3 CANCELLED, r4 FAIL, r5 CANCELLED (NOT PASS), r6 PASS on a superseded tree; on record | dev-records-0.37.0-M6.6/release-ci-r2/ to release-ci-r6/ |
| Release CI, current round r7 (run 49964783825) | PASS (PASS 8); 185 skipped tests in its clean folder are not passes; not full acceptance (endurance and the PC tests are separate) | section 8; dev-records-0.37.0-M6.6/release-ci-r7/verdict.md |
| Linux full suite on tree 2205993, run 2 | FAIL (1 intermittent test; the test was later changed for a race in the test; stays a FAIL on record; the full suite of the published tree 1cd9a8e: 2154 tests, 2008 pass, 0 fail, 146 skipped) | evidence/0.37.0-m66/engine-bundle-537/full-suite-2205993.txt; docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md |
| `IDENTITY.json` of `solvers/eightmax-5.37/` still says "PENDING / NOT RUN" for heads-up identity. That note predates T round 3 and is left unchanged, because a change would need a new manifest and trust entry. | recorded, not changed | docs/ENGINES-0.37.0-M6.6.md section 2 |
| Top folder of the 6.6 ZIP: under `EightMax-Test-Workbench-0.37.0-Milestone-6.6/`, 341 of 2,738 files would exceed 120 characters (docs/ENGINES-0.37.0-M6.6.md section 4). Package R-W2 decided to keep the 6.5 top folder `EightMax-Test-Workbench/`, with which every entry is at most 120 characters. The ZIP built in release CI r1 had 2696 entries, the longest 120 characters, but the r1 package item has no result file. The published ZIP of round r7 (`5f4a8198...6fe9`, 95,675,811 bytes) has 2696 entries, the longest 120 characters, top folder `EightMax-Test-Workbench/`; its package item is PASS. | decided (6.5 top folder kept); r1 package item NOT RUN; r7 package item PASS | docs/TEST-EXPECTATION-CHANGES-0.37.0-M6.6.md, package R-W2; docs/ENGINES-0.37.0-M6.6.md section 4; dev-records-0.37.0-M6.6/release-ci-r1/README.md; dev-records-0.37.0-M6.6/release-ci-r7/README.md; BUILD-IDENTITY-0.37.0-Milestone-6.6.json |
