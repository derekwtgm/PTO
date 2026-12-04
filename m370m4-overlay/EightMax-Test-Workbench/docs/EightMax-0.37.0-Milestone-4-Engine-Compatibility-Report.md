# EightMax engine compatibility report: 5.25, 5.24 and the embedded 5.1 (0.37.0 Milestone 4)

## Scope and method

The newest EightMax release found is **5.25**, build `4479fa8a974291e7`.

- **Source.** github.com/derekwtgm/pie, branch `ccr-41954eea-d8hzru`, commit `d660688`. The repository was read only and not modified. Archive: `EightMax-Windows-5.25.zip`, SHA-256 `4309cb7a…20bd`, 99,911,417 bytes.
- **Earlier releases.** 5.24 (build `78d3759b04b55a3b`) and the embedded 5.1 (build `7d08acc7eb4577ee`) are described too.
- **Static inspection.** Everything below comes from inspecting the release (identity files, checksums, program build strings, documentation, the engine's own source) and from running the engine's **Linux** build (compiled from the same source) offline to produce strategy files.
- **No Windows engine programs were run.** No engine is connected to the Workbench.
- **Where the data lives.** The engine profiles `engine-profiles/eightmax-5.25.json`, `eightmax-5.24.json` and `eightmax-5.1-embedded.json` hold every statement in machine-readable form, each with its evidence.

## 1. Identification

| item | 5.25 |
|---|---|
| version sources | `source/VERSION` = 5.25; `BUILD-INFO.json` = 5.25 |
| build sources | `BUILD-INFO.json` and the `EightMaxBuild=` string in each of `EightMax.exe`, `mwcli.exe`, `eqtime.exe` and `gpustress.exe`: all `4479fa8a974291e7` |
| build id definition | the first 16 hex digits of the SHA-256 over `source/VERSION` and the source files (`tools/fingerprint.js`) |
| programs | `EightMax.exe` 6,944,768 B `af37d3be…b311`; `mwcli.exe` 4,819,456 B `5f0e9d1a…df15`; `gpustress.exe` 2,818,560 B `eda60bff…465f`; `eqtime.exe` 2,965,504 B `4c0e55d9…2731` |
| layout | Windows release folder: programs at the top, `source/`, `validation/`, `SHA256SUMS.txt` with 7,176 entries |

### Inspection of the real unpacked 5.25 folder

These results come from the Linux development container, with `tools/engine-tools-0370m4.cjs inspect-engine --deep`:

- **Verdict:** verified.
- **Integrity:** 7,176 of 7,176 files listed in `SHA256SUMS.txt` matched, with 0 missing.
- **Strategy databases:** 113 found:
  - 52 study fixtures;
  - 21 study results;
  - 22 EMMW4 states;
  - 17 EMZ1 compressed states;
  - 1 EMCP36 training file.
- **Execution:** no program was executed.

The same folder was verified in Chromium through the Engine management section, then registered and selected; execution stayed disabled.

**Not yet done:** the same inspection on Windows and on the target PC. See the deferred tests.

## 2. Capabilities: engine support beside Workbench representation

Statuses come from the 5.25 profile. `supported-out-of-scope` means the engine contains the feature, but the 5.25 release notes state it is outside the release's scope: "Cash games and Phase 9 are back in scope: Phase 9 is release 5.26, the cash repairs 5.27." 5.25 does not repair or validate cash play.

| capability | EightMax 5.25 | Workbench game configuration represents it |
|---|---|---|
| tournament six-max / eight-max | supported | yes |
| cash six-max / eight-max | supported-out-of-scope | yes (played by the simulator since Milestone 3) |
| 2 to 8 players (short-handed, heads-up) | supported | yes |
| any stack depth, unequal stacks | supported. Shipped fixtures cover 11.4 to 40 BB. | yes |
| individual ante | supported | yes |
| big-blind ante | supported | **reserved** in the game configuration; expressible in solver interface 1.0 |
| rake: percent, cap, no-flop-no-drop | supported-out-of-scope. No-flop-no-drop is not optional in the engine. | yes |
| rake: optional no-flop-no-drop, caps by players | not-supported | yes (the Workbench simulator has them) |
| straddle: UTG live 2 BB | supported-out-of-scope | yes |
| straddle: other amounts or types | not-supported | other amounts yes; other types no |
| chip-EV | supported | yes |
| ICM, satellite, bounty | supported | **reserved** in the game configuration. ICM is expressible in interface 1.0; bounty and satellite are refused there too. |
| preflop, postflop, multiway, heads-up strategies | supported | inspected offline |
| action frequencies, EVs, bet sizes, convergence | supported | inspected offline |
| preflop charts | not-supported | not applicable |

The dashboard shows these rows side by side. A capability the engine does not state is shown as "not stated (unavailable)". Nothing unsupported is advertised.

## 3. Protocols and strategy formats

| kind | accepted by 5.25 |
|---|---|
| spec protocols | 1, 3, 4, 5 accepted. Only 1, 3 and 4 are advertised: `/api/info` lists `multiwaySpecProtocols` [1, 3, 4] although protocol 5 (cash) is accepted. This is a known issue. |
| study fixture, result, request, checkpoint | format version 1 |
| training (`.emstudy`) | version 1 |
| analytics | `eightmax-analytics/1` |
| native state magics | EMMW1, EMMW3, EMMWG, EMMW4, EMMC1, EMMC3, EMMCG, EMMC4, EMZ1, EMCP36 |

The Workbench reads these formats:

- study results, fixtures, checkpoints and analytics;
- EMMW4 and EMMC4 states, with their specs;
- the EMCP36 envelope.

It recognises EMZ1 and the legacy state magics but does not decode them.

**Reader cross-check.** The EMMW4 / EMMC4 reader agrees exactly with the engine's own node query (`mwcli --node`, 5.25) on more than 300 rows across 7 states. That includes the rows the engine leaves undefined (`average: null`), which the Workbench also leaves empty.

### All 113 strategy databases of the real 5.25 release

| verdict | count | reasons |
|---|---|---|
| structurally-valid | 60 | |
| structurally-valid-with-warnings | 36 | 12 results written by earlier engines (5.2, 5.4, 5.15) that no profile describes, so the writer is unverified; 10 studies not marked complete; 15 states with rows of zero total weight (no average strategy; shown as missing); 3 results with incomplete budgets |
| not-validated | 17 | EMZ1 compressed states (recognised, not decoded) |
| structurally-invalid | 0 | |

All 26 range-versus-native-spec cross-checks pass. Structural validity is not a statement about accuracy or GTO.

## 4. Backward compatibility

| with | statement | basis |
|---|---|---|
| 5.24 | EMMW4 / EMMC4 states, study fixtures v1, study results v1 | **verified by the Workbench:** the 5.24 and 5.25 mwcli builds wrote a byte-identical state for the same spec (`known-akq-river`), and the Workbench reads both with the same result |
| 5.24 | native engine, host and mwcli source unchanged; only the build id differs | engine claim (RELEASE-5.25.md) |
| 5.1 | separate legacy embedded engine (`native/mwcli.exe`, SHA-256 `b3e675bf…2f72`) | unchanged; described by the `eightmax-legacy-embedded` adapter |

## 5. Known issues found in the 5.25 release

- `FINAL-REPORT-5.25.md` names `WINDOWS-CI-5.25.md` as beside the archive, but `release-5.25` holds `WINDOWS-CI-5.24.md` only. The hosted Windows run of the 5.25 archive is not in the repository.
- The rbes trainer blow-ups on rg-river3 are described with no cause stated (FINAL-REPORT-5.25.md item 2).
- Neither 5.24 nor 5.25 has run on the target PC (FINAL-REPORT-5.25.md).
- Windows Defender may quarantine the unsigned programs (DEFENDER-REPORT-5.25.md).
- Native state files record no engine version or build, so a state cannot be attributed to 5.24 or 5.25 from its bytes.
- Spec protocol 5 is accepted but not advertised (section 3).

## 6. What is not done

- No engine is connected, started or used for decisions. Native decision execution is disabled in both compatibility layers.
- The 5.24 and 5.25 programs are not shipped in the Workbench package. The package verifier refuses every program hash named by their profiles.
- Future releases (5.26 or later) are not described. A profile for one can be imported at run time without rebuilding the Workbench; this was tested with a synthetic 5.26 profile and folder.
