# EightMax 5.24 - Workbench Compatibility Report (0.37.0 Milestone 1)

**Purpose.** This report describes what the Workbench needs to know about EightMax 5.24 before a future milestone
connects it.

**Method.** This was a read-only inspection of the 5.24 source and documents inside the 5.24 release archive.

* No 5.24 program was executed.
* No solver file was modified.
* No older solver version was used for any 5.24 finding.
* The 5.1 sources embedded in the Workbench were read only to state what changed.

**Connection status.** EightMax 5.24 is **not connected** to the Workbench in this milestone (section 10).

## 1. Version, build and source

| Item | Value |
|---|---|
| Version | `5.24` (`source/VERSION`, `BUILD-INFO.json`) |
| Build identity | `78d3759b04b55a3b`: the first 16 hex digits of the SHA-256 over `source/VERSION` plus 1,061 source files. It is compiled into the programs as `EM_BUILD_ID` |
| Repository | github.com/derekwtgm/pie (not modified) |
| Branch / commit | `claude/pensive-newton-v5vxf6`, commit `43d56673b46d118abbbdf6a31050ddf06641d1fc` ("EightMax 5.24: hosted Windows run of the delivered archive (493 passed, 0 failed)") |
| Archive | `release-5.24/EightMax-Windows-5.24.zip`, SHA-256 `606165930b347bb4f6b24deb54906d27473e9e0f77ada1e2df3c09102bc827d1` (recomputed; matches `EightMax-Windows-5.24.identity.json`) |
| Executables (SHA-256) | `mwcli.exe` `47bfda80...8c03` (4,819,456 bytes); `EightMax.exe` `cc0ba06c...9946`; `gpustress.exe` `d137235f...e4a2`; `eqtime.exe` `519b0daa...50e4`. Build string `EightMaxBuild=78d3759b04b55a3b` found in mwcli.exe and EightMax.exe by byte search (not executed) |
| Identity commands | `mwcli --build-id` prints `EightMaxBuild=<id>`; `EightMax.exe --build-id` gives the same output; host `GET /api/info` returns `version` and `build`. **There is no `--version` flag** |

The source commit is not recorded inside the archive itself. The commit above is the repository commit that holds the
archive. The Workbench identifies 5.24 by build id, never by file name.

5.24 is on a non-default branch of the solver repository.

## 2. Supported game formats

| Format | 5.24 | Workbench Milestone 1 |
|---|---|---|
| Tournament (chip EV, ICM, equal-seat satellites, satellite field, bounty/PKO, future-game simulation) | supported. This is the product's purpose ("8-max MTT solver") | `tournament-6max` and `tournament-8max` configuration, chip EV only. Engine status: `engine-supports-not-verified` |
| Cash (`cash-5.20-v1`, spec protocol 5: rake with rate at most 0.25 and an optional cap, no flop no drop; 2 bb straddle by seat 0 only; chip EV only) | code present since 5.20. The 5.22-5.24 release notes say *"Cash games and Phase 9: out of scope (unchanged)"* | `cash-6max` and `cash-8max` structure only. Engine status: `engine-rules-present-out-of-scope` |

5.24 refuses cash combined with ICM, with shove mode or with `utility:"icm"`. It also refuses a `cash` key under spec
protocol 1, 3 or 4.

Known cash limitations in 5.24:

* no button straddle and no re-straddle;
* one rake rule;
* convergence on raked games is not guaranteed;
* no GPU path for raked heads-up.

## 3. Player counts and positions

* **Native study:** 2 to 8 seats (`mw.cpp:633`, "Native engine needs 2 to 8 seats"). Tables are 2 to 8 seats
  (`lib_pots.js`). The ICM model supports up to 16 players in total (study seats plus others). The satellite field is
  larger.
* **Heads-up:** supported, labelled "SB (button)" / "BB".
* **Position identifiers** (`source/web/lib_pushfold.js` `POSITION_NAMES`, copied in `native/analytics.hpp`). Preflop
  order, seat 0 first, the last two are the blinds:

| Players | 5.24 | Workbench | Same? |
|---:|---|---|---|
| 2 | SB, BB | BTN/SB, BB | no (same seats, different name) |
| 3 | BTN, SB, BB | BTN, SB, BB | yes |
| 4 | CO, BTN, SB, BB | UTG, BTN, SB, BB | no |
| 5 | HJ, CO, BTN, SB, BB | UTG, CO, BTN, SB, BB | no |
| 6 | UTG, HJ, CO, BTN, SB, BB | UTG, HJ, CO, BTN, SB, BB | yes |
| 7 | UTG+1, MP, HJ, CO, BTN, SB, BB | UTG, UTG+1, HJ, CO, BTN, SB, BB | no |
| 8 | UTG, UTG+1, MP, HJ, CO, BTN, SB, BB | UTG, UTG+1, MP, HJ, CO, BTN, SB, BB | yes |

Notes on the labels:

* 5.24 has no `LJ` label.
* The 6-max first position became `UTG` in 5.22. Before that, and in the embedded 5.1, it was `MP`, because 5.1 takes
  the last n of the 8-max list.
* A preflop study with six live seats at an *eight*-seat table is still named with the last six 8-max names (MP...BB).
* Names are display only in 5.24.

The Workbench mapping (`position-map.js mapEngineLabels('eightmax-5.24', n)`) works as follows:

* It maps by preflop order index, so the BB is always the last position and is never dropped.
* It is tested for every player count from 2 to 8.
* It refuses unknown engines and malformed label tables (`unmapped-engine-positions`).

## 4. Configuration (study specification)

### 4.1 Native spec protocols

The native specs are sent to `/api/mw/init` or given to `mwcli` as a file. Protocols:

* **1:** full traversal, JS-built tree.
* **3:** native ICM, preflop root.
* **4:** external sampling with native betting rules: `rules{stacks, prior, folded, common, pot0, ownAnte, posted,
  open, pre, shove, noLimp, sizes}`.
* **5:** cash, `baseProtocol` 1, 3 or 4 plus `cash{}`.

### 4.2 Units

All amounts are in **big blinds** (`bigBlind 1`, `smallBlind 0.5`). The Workbench works in chips with a configurable
`chipsPerBigBlind`. `engine-adapter.js describeStudyTable()` previews the conversion offline.

### 4.3 Antes

* `anteType` is `classic` (every dealt player, default 0.1 bb), `bba` (big blind only, default 1 bb) or `none`.
* The native spec carries per-seat `anteOf`, `ownAnte` and `posted`.
* Workbench mapping: `per-player` maps to `classic`, and `none` maps to `none`. `big-blind-ante` is reserved in the
  Workbench and not yet implemented.

### 4.4 Payoff models and other identifiers

* Payoff models: chip EV, ICM (Malmuth-Harville), `satfield-5.13-v1`, `tour-5.15-v1` (bounty/PKO/FGS) and
  `cash-5.20-v1`. The Workbench uses chip EV only.
* Study fixture: `"EightMax study fixture"` v1. Its table is `{players, smallBlind 0.5, bigBlind 1, antePerPlayer 0.1,
  unit "BB"}`.
* Browser training file: `.emstudy` `"EightMax training"` v1.

## 5. Communication protocol

* **Desktop host (`EightMax.exe`)**
  * HTTP on `127.0.0.1`, default port 8708.
  * POST requires the header `X-EightMax: 1`.
  * `Host` must be `127.0.0.1:<port>` or `localhost:<port>`.
  * Multiway protocol 1.
  * Routes include `/api/info`, `/api/mw/{init,import,train,status,stop,state,free,node,ev,response-gain,...}` and
    `/api/study/{start,status,result,stop,checkpoints,resume,discard}`.
* **`mwcli`**
  * One command per process: arguments and files in, one JSON document on stdout. It is not a line protocol.
  * Training: `mwcli spec.json iterations threads out.state [memoryMiB] [in.state]`.
  * Exit codes: 0 ok, 1 refused, 2 usage, 3 unreadable input checkpoint, 4 save failed.
  * Commands added since 5.1: `--study`, `--response`, `--offtree`, `--translate`, `--satfield`, `--tour515`,
    `--opencl-info`, `--memory523`, `--estimator-check` and more self-tests.
* **Capability discovery**
  * There is no dedicated command. `GET /api/info` returns `multiwayProtocol` 1, `multiwaySpecProtocols:[1,3,4]`,
    `studyApi`, `studyCheckpoints`, `gpu` and `cuda`.
  * `multiwaySpecProtocols` is hard-coded and does **not** list protocol 5 (cash), although protocol 5 is accepted.
    A future adapter must therefore not rely on `/api/info` alone to detect cash support.

## 6. Checkpoints and stored data

* **Formats**
  * Native state magics: `EMMW1`, `EMMW3`, `EMMWG`, `EMMW4`.
  * Cash state magics: `EMMC1`, `EMMC3`, `EMMCG`, `EMMC4`.
  * `EMZ1` (compressed) and the `EMCP36` streaming archive.
  * Study checkpoint manifest: `"EightMax study checkpoint"` v1.
  * `.emstudy` engines: `multiway-2.3`, `-2.4`, `-2.8` and `multiway-cash-5.20-v1`.
* **5.1 states:** they continue under 5.24, per the regression test `tests/v52.test.js`, which feeds states written by
  the 5.1 release mwcli. This is a 5.24 claim. The Workbench did not run it.
* **No migration.** 5.24 enforces identity instead: a state continues only under the same study, estimator, streams,
  payoff model and cash key.
* **Workbench rules for this milestone:**
  * The Workbench does **not** migrate solver databases.
  * It does **not** convert checkpoints.
  * It does **not** read 5.24 state files.

## 7. Requirements for a future connection

1. Identify the engine by build id (`mwcli --build-id` and/or `GET /api/info` `build`) and select the adapter with
   `AdapterRegistry.select()`. An unknown version is refused with `unsupported-engine-version`; a build mismatch with
   `build-identity-mismatch`.
2. Keep the 5.24 programs outside the Workbench payload and treat them as optional. The Workbench must start and run
   without 5.24 (tested).
3. Convert the configuration from chips to big blinds, and positions by preflop index (section 3).
4. Generate spec protocol 4 (or 3 for ICM) from `game-state`. Cash (protocol 5) needs its own decision, because 5.24
   itself declares cash out of scope.
5. Use loopback HTTP with the `X-EightMax: 1` header, or the mwcli one-shot form. Respect the exit codes and the 409
   identity refusals.
6. Validate on Windows and on the target PC before any decision reaches the simulator. Decisions must never reach
   external poker applications.
7. Note that Windows Defender may quarantine the unsigned 5.24 executables (5.24 release notes).

## 8. Unsupported or not yet supported (by the Workbench in Milestone 1)

* Not connected at all:
  * native 5.24 decision execution;
  * starting any 5.24 program;
  * reading 5.24 states.
* Payoff models: ICM, satellites, bounty/PKO and FGS.
* Antes: the big-blind ante.
* Cash: rake, straddle and the cash payoff model (5.24 itself: out of scope).
* Bet sizes and abstraction settings: not modelled in the Workbench configuration yet.

## 9. Open points and known 5.24 issues

* The 5.24 documents disagree on the bounty/satellite host-import defect:
  * `ROADMAP.md` says it is "documented, not fixed";
  * `RELEASE-5.21.md` says it is fixed on the page side.

  This is not resolved here.
* The 5.24 validation reports one intermittent heads-up check failure, C1(d).
* The 5.24 build is untested on the target PC, according to its own final report.
* The OpenCL GPU path has not been run on real GPU hardware (5.24 roadmap). The Workbench itself has no GPU dependency.

## 10. Confirmation of disconnection

* No 5.24 file or executable is in the Milestone 1 package.
  * `make-release-0370m1.py verify` checks the four 5.24 executable hashes and refuses `5.24` archives.
  * `engine-separation-0370m1.test.cjs` checks that no 5.24 executable or archive is shipped.
* The Workbench does not start any EightMax 5.24 process.
  * The tests load every new module with `child_process` replaced by a trap.
  * A source scan for process, network and file APIs finds none in the new modules.
  * The Windows CI launcher job watches for `mwcli`, `EightMax`, `eqtime` and `gpustress` processes during the
    Milestone 1 tests.
* `engine-adapter.js` exports `NATIVE_DECISION_EXECUTION = false`.
  * The export object is frozen.
  * `requestDecision()` always returns `{ok: false, code: 'native-decision-execution-disabled'}`.
  * Every compatibility result includes `engine-connection-disabled` and `verified: false`.
* The 5.24 capability profile has `connection: 'disabled'`.
* The legacy 5.1 engine (`native/mwcli.exe`, build `7d08acc7eb4577ee`) is unchanged.
  * It is never represented as 5.24.
  * Its existing 0.36.2 integration is not routed through the new adapter boundary.
* The solver repository was not modified.
