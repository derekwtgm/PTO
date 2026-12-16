# EightMax 5.37: Solver API and compatibility

For programs that drive `mwcli` (the EightMax Test Workbench among them). The full contract is SOLVER-API-1.0.md
(sections 3A and 3B are new in 5.37); the wire details are in `source/native/MW-PROTOCOL.md` ("5.37" sections).
Every statement below names its source. Wine results are functional evidence only, never a Windows result.

## 1. Version

- `mwcli --capabilities` reports `"apiVersion":"1.2.0"` (5.36: `1.0.0`). 1.1.0 (package S2) and 1.2.0 (package S3) are
  MINOR versions: additions only (SOLVER-API-1.0.md section 6). A caller written for 1.0.0 keeps working; it accepts
  any `1.x.y` and ignores fields it does not know.
- `version` `5.37`, `build` `7f6da16c6019e6a4` (BUILD-IDENTITY-5.37.md).

## 2. What 5.37 adds (all opt-in; a request without them gives the 5.36 bytes)

Found by comparing the `source/native` diff against 5.36 (commit 8d5f383) and the `--capabilities` output of the
5.37 Linux `mwcli` with that of the 5.36 release program (`validation/5.36/linux-bin/mwcli`): no verb was added or
removed; the `verbs` lists are equal. The Linux usage text is unchanged.

| where | addition | API | default (= 5.36 behaviour) | source |
|---|---|---|---|---|
| `--ev` request | `samples` and `minSamples` up to 64,000,000 (5.36: 2,000,000) | 1.1.0 | `samples` 20,000, `minSamples` 100 | SOLVER-API-1.0.md 3A; `source/native/action_ev.hpp` |
| `--ev` request | `policy`: `average` \| `current` \| `averageThenCurrent` (new value) | 1.1.0 | `average` | SOLVER-API-1.0.md 3A |
| `--ev` output (with `averageThenCurrent` only) | `averageShare[]`, `currentShare[]`; `coverage.currentLookups`, `averageLookups`, `maxActionCurrentShare`, `opponentReachCurrentShare[]`, `policyShares` | 1.1.0 | not printed | SOLVER-API-1.0.md 3A |
| `--hu-estimate`, `--hu-solve` | `layout=full\|compact` | 1.2.0 | `full` | SOLVER-API-1.0.md 3B; `source/native/mwcli_hu536.hpp` |
| `--hu-estimate`, `--hu-solve` | `sums8=0\|1` (8-bit sums: FAILED their validation, disabled: `sums8=1` exits 1 unless `EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1`, for re-validation only) | 1.2.0 | `0` | SOLVER-API-1.0.md 3B |
| `--hu-solve` | `checkpoint=FILE`, `checkpointEvery=K`, `resume=FILE` (EM8SOL4; need `checkEvery` > 0 and `det=1`) | 1.2.0 | no checkpoint | SOLVER-API-1.0.md 3B |
| heads-up output (with a 5.37 option only) | `storage{...}`, `predictedPeakRssMiB`; `--hu-solve` also `layout`, `sums8`, `checkpoint{...}`, `resumedFrom{...}` | 1.2.0 | not printed | SOLVER-API-1.0.md 3B |
| desktop host (`EightMax.exe`, Linux `eightmax`) | environment `EIGHTMAX_HU_CORE=gen\|avx2\|auto` (heads-up core of the host); any other value: the host does not start (exit 2) | host setting, not part of the mwcli API | unset = `auto` = the 5.36 choice (Windows avx2 with AVX2+FMA, else sse; Linux gen) | RELEASE-5.37.md S1; `source/native/hu_run536.h` |
| Windows `mwcli.exe` | `core=gen` accepted (the Linux host's core) | additive | the 5.36 automatic core | RELEASE-5.37.md S1 |

`--capabilities` fields new in 5.37 (5.37 Linux output against the 5.36 release program):

| field | 5.37 value | absent (5.36 and older) means |
|---|---|---|
| `features.evPolicies` | `["average","current","averageThenCurrent"]` | only `average` and `current` |
| `features.evMaxSamples` | `64000000` | 2,000,000 |
| `huSolver.layouts` | `["full","compact"]` | full only; do not send `layout=` |
| `huSolver.sums8` | `{"default":false,"enabled":false,"validated":false,"experimentalEnv":"EIGHTMAX_HU_SUMS8_EXPERIMENTAL"}` | no `sums8=` |
| `huSolver.rssModel` | `"5.37"` | no `predictedPeakRssMiB`; use `stats.memMB` |
| `huSolver.checkpoint` | `{"format":"EM8SOL4","resume":"bit-identical","requires":["checkEvery>0","det=1","same build","same core","same cfg bytes","same layout and sums8"]}` | no heads-up checkpoints |
| `huSolver.cores` (Windows) | `["avx2","sse","gen"]` (5.36 Windows: `["avx2","sse"]`; seen under Wine, functional evidence) | no `core=gen` on Windows |
| `resultCompatibleWith` | `["7f8469d8a33cab7f","2e68f567199245a4"]` (5.36: `["2e68f567199245a4"]`) | section 4 |

## 3. Defaults unchanged against 5.36

- Every verb, its arguments, exit codes, the state formats (EMMW4 and earlier), node, EV and gain output: the tested
  requests 5.36 completes (70 compatibility checks, 15 `--ev` requests, 40 heads-up cases; section 4) gave the same
  bytes. The `--ev` and heads-up identity checks ran on Linux only; Windows heads-up identity with 5.36: NOT RUN. Only requests 5.36 refuses can now succeed
  (`--ev` `samples` 2,000,001 to 64,000,000; the out-of-range message names the new bound).
- `--ev` default policy `average`; `--gain` keeps 64..2,000,000 samples.
- Heads-up: default `layout=full`, `sums8=0`, no checkpoint; the default core choice; `stats.memMB` stays the
  admission estimate. A heads-up request without a 5.37 option prints no 5.37 field (`source/tests/v537_hu.test.js`).
- `--hardware` gives the same recommendation as 5.36 (threadsShared 1, threadsDeal min(2, logical processors),
  batchDeals 8; compared on the development machine for this document). These thread defaults are **provisional**
  until the PC thread results exist (PC-TESTS-5.37.md).
- The Linux usage text is byte-identical to 5.36's.

## 4. resultCompatibleWith and its evidence

`resultCompatibleWith` = `["7f8469d8a33cab7f", "2e68f567199245a4"]`: a state or result made by the 5.36 release build
or by 5.35's build may be reused by 5.37 for the identical request (SOLVER-API-1.0.md; m65-design 2.4).

| evidence | result | source |
|---|---|---|
| compatibility suite (`source/tests/compat`, 70 checks), Linux | PASS 70/70 (local; T round 2; T round 3 with the pinned gcc-13 runner build, byte-identical to `f2ba4d20...`) | `validation/5.37/T/compat-linux-T.json`; T-CI-5.37-ROUND-2.md (run 49826063202); T-CI-5.37-ROUND-3.md (run 49849110349) |
| the same suite, Windows hosted runner | PASS 70/70 (T rounds 2 and 3, the MSYS2 runner build, not the shipped mwcli.exe); shipped mwcli.exe: compat job exit 0, no count recorded (Windows CI round 4, run 49815438673); 70/70 under Wine (functional only, `validation/5.37/T/compat-wine-T.json`) | T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md; WINDOWS-CI-5.37-ROUND-4.md |
| `--ev` identity with the 5.36 release program | PASS, 15 requests, 0 differences outside timing and memory fields (local, T round 2 and T round 3; Linux) | `validation/5.37/T/ev-identity-T.json`; T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md |
| heads-up identity with the 5.36 release program | identical **for the pinned toolchain only** (gcc 13.3: 40 cases / 120 comparisons locally, 16/16 in probe run 49843117542); FAIL with the runner's gcc 15.2 (T round 2); T round 3 (run 49849110349) with the pinned gcc-13: PASS, 40 cases / 120 comparisons identical (Linux); the shipped Windows mwcli.exe: NOT RUN | `validation/5.37/T/hu-identity-T.json`; T-CI-5.37-ROUND-2.md; T-CI-5.37-ROUND-3.md |

The heads-up claim therefore holds for the shipped programs (built with the pinned toolchain, BUILD-IDENTITY-5.37.md)
and not for a rebuild with another compiler.

## 5. What a Workbench must do with older engines

1. Read `--capabilities` of every engine (5.36 and later). Accept `apiVersion` major 1. Use a 5.37 option only when
   the capability that announces it is present (section 2 table); otherwise refuse the feature with
   `engine-feature-missing` and the engine's build in the message. Never emulate a 5.37 feature silently on 5.36 or
   older (for example: do not cap `samples` at 2,000,000 without saying so, do not drop `layout=compact`, do not run
   a heads-up solve without the checkpoint the user asked for).
2. 5.36 (`7f8469d8a33cab7f`, API 1.0.0): every 5.36 verb works as before; no 5.37 option.
3. 5.35 (`2e68f567199245a4`, no `--capabilities`): the built-in legacy profile (5.35 verbs; no `--ranges`,
   `--hardware`, `--capabilities`, heads-up verbs of 5.36, reserved tables false), as in m65-design 2.3.
4. 5.1 rollback engine: rollback status only, through its own built-in profile.
5. Result reuse: a stored result made by build B may be reused by 5.37 only if B is `7f6da16c6019e6a4` or is in its
   `resultCompatibleWith`, and only for the identical canonical request (spec, deals, seeds, streams, abstraction,
   options). A result made by 5.37 with a 5.37 option (for example `averageThenCurrent`, `layout=compact`) has no
   5.36 equivalent and must not be offered to a 5.36 engine. 5.36 does not list 5.37, so 5.37 results are not
   reusable by 5.36.
6. Heads-up checkpoints (EM8SOL4) resume only on the same build, core, cfg bytes, layout and sums8; a different
   engine must start the solve again.
7. Trust: an engine is used only through the Workbench trust store (manifest SHA-256, file sizes and SHA-256, the
   program's `--build-id` equal to the manifest build), as in m65-design 2.3.

Nothing in this document is a claim of GTO accuracy; trained strategies stay approximate.
