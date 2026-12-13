# Engine and strategy fixtures (0.37.0 Milestone 4)

These are offline test data for the compatibility layer, strategy import and validation, and the solver interface. **No program of any engine is included.**

## How the fixtures were made

The EightMax 5.25 and 5.24 study files were produced by the real engines, compiled for Linux from the published solver source:

- 5.25: build `4479fa8a974291e7`;
- 5.24: build `78d3759b04b55a3b`.

Source repository: github.com/derekwtgm/pie (read only, not modified). Branches and commits are recorded in `engine-profiles/eightmax-5.25.json` and `engine-profiles/eightmax-5.24.json`.

The engines ran the engine's own study fixtures (`study --budgets ...`) with small budgets so that the files stay small. **These fixtures test structure, not strategy quality.**

## strategies/5.25/

| file | what it is |
|---|---|
| `*.emfix.json`, `*.result.json` | study fixture and study result for each study (see the table below) |
| `states/*.state`, `states/*.spec.json` | native states (EMMW4 tournament, EMMC4 cash) with the native spec the engine wrote beside them |
| `states/*.node-oracle.json` | the engine's own node query (`mwcli --node`, 5.25) for chosen states and hands. Tests compare the Workbench reader with it row by row. These are test data, not strategy files. |
| `checkpoint/manifest.json` | checkpoint written by the engine (status complete) |
| `checkpoint/manifest.prev.json` | the previous checkpoint (status running) |
| `analytics/analytics.json` | run analytics (`eightmax-analytics/1`) as written by the engine, except that the build-machine folder prefix in its paths is replaced by `<build-dir>/` |

The studies are:

| study | contents |
|---|---|
| `known-akq-river` | known small game: A-K-Q river with a closed-form mixed equilibrium |
| `known-sat-akq-river` | the same game with satellite values (three left, two seats); its seats are not named, so it cannot be expressed as an interface request |
| `icm6-bb-call-small` | six-handed final table (ICM), small exact companion |
| `pko6-bb-call-small` | progressive knockout, six left, small exact companion |
| `sat3-fold-aces` | known small game: folding aces on the satellite bubble (three left, two seats) |
| `btn25-open-small`, `btn25-open-6max-small` | button open at 25 BB, eight-max and six-max |
| `flop3-queens-6max-small` | three-way flop Q-7-3, six-handed, flop betting only |

The native states `cash-btn25-rake`, `cash-btn25-straddle` and `cash-flop3-queens-rake` are EMMC4 cash states (protocol 5) with rake and a live straddle.

## strategies/5.24/

`known-akq-river.result.json` and `known-akq-river.state` come from EightMax 5.24. The state is byte-identical to the 5.25 state of the same study. This verifies backward compatibility for that file kind.

## strategies/older/

These files are copied unchanged from the engine's own validation fixtures:

| file | origin | handling |
|---|---|---|
| `eight-seat-3.6.emstudy` | EightMax 3.6 training file, `validation/3.7/fixtures` | envelope read and checksummed; packed blocks not decoded |
| `v51-sched-5.emz` | EightMax 5.1 compressed state, `validation/5.2/fixtures` | recognised, not decoded |

## engine-folders/

| folder | contents |
|---|---|
| `eightmax-5.25-identity-only/` | the real `BUILD-INFO.json`, `SHA256SUMS.txt` and `source/VERSION` of the 5.25 release, without programs. Inspection verifies the identity and reports the programs as missing. |
| `eightmax-5.24-repo/` | the real `EightMax-Windows-5.24.identity.json` of the 5.24 repository release (folder `eightmax-5.24-repository-identity-only/` until Milestone 6.4; renamed in 6.5 so that every ZIP entry fits in 120 characters, see `evidence/RELOCATED-PATHS-0370m65.json`) |
