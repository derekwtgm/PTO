# Strategy import formats and structural validation (0.37.0 Milestone 4)

`src/strategy-import.js` recognises and reads EightMax strategy files. `src/strategy-validate.js` checks their structure.

The command-line tool `tools/engine-tools-0370m4.cjs` and the Engine management section both use these modules.

## 1. Preservation of originals

- **Read only.** Inspection reads the bytes and never changes them. The SHA-256 of the original is recorded in every inspection and report.
- **Byte-for-byte copies.** `engine-tools import-strategies <files> --library <dir>` copies each original into `<dir>/originals/<sha256>/<name>`. It checks the SHA-256 of the source, the copy and the inspected bytes. If they differ, nothing is written.
- **Reports and index.** It writes `reports/<sha256>.inspection.json`, `.validation.json` and `.validation.txt`, plus `index.json`.
- **Sources untouched.** The sources are never modified.

## 2. Recognised formats

| format id | recognised by | read |
|---|---|---|
| `eightmax-study-result-v1` | JSON `format: "EightMax study result"`, `formatVersion` 1 | engine version and build, fixture (game, positions, stacks, ranges), every variant's decision (actor, street, board, committed and behind amounts, legal actions with sizes) and its budgets (frequencies with confidence, EVs, convergence, completeness) |
| `eightmax-study-fixture-v1` | JSON `format: "EightMax study fixture"` | table, stacks, ranges, bet sizes, variants; each stated range count and weight sum is checked against the parsed range (section 2a) |
| `eightmax-native-state-emmw4` / `-emmc4` | magic `EMMW4` / `EMMC4` | header JSON (rowCrc32 checked), state tree (9 bytes per state), rows (hand, public cards, regrets, cumulative weights). The **average strategy** is the normalised cumulative weights. Rows whose weights are all zero have **no** strategy (the engine's own node query also returns `average: null` for them). Hands and ranges need the companion `.spec.json` (native spec, protocol 4 or 5). |
| `eightmax-native-spec` | JSON with `protocol` 4 or 5, `hands`, `rules` | seats, stacks, hand weights, bet-size kinds (all-in, geometric, pot fraction, raise multiple, absolute) |
| `eightmax-study-checkpoint-v1` | JSON `format: "EightMax study checkpoint"` | status, budgets done, body checksum (`bodySha256` over the raw body text) |
| `eightmax-training-v1` | magic `EMCP36\r\n` | envelope: version, metadata, block descriptors with SHA-256, the final manifest SHA-256 and the inner state magic. The packed blocks are not decoded. |
| `eightmax-analytics-1` | JSON `schema: "eightmax-analytics/1"` | run summary and timing |
| `eightmax-native-state-legacy` | magics `EMMW1` / `EMMW3` / `EMMWG` / `EMMC1` / `EMMC3` / `EMMCG` | **recognised, not decoded** |
| `eightmax-compressed-state-emz1` | magic `EMZ1` | **recognised, not decoded**; its validation verdict is `not-validated` |

### 2a. Range notation

Ranges are read in the engine's own notation, mirroring EightMax `source/web/lib_cards.js` (`parseRange`) and the hand list built in `lib_river.js`:

- **Tokens.** Tokens are separated by spaces, commas or semicolons:
  - `random` or `any` (all 1,326 combinations);
  - exact combinations such as `AsKd`;
  - pairs such as `TT`, `22+` or `TT-77`;
  - classes such as `AKs`, `KQo`, `AK`, `A5s+`, `A5s-A2s` or `KTo-K7o`.
- **Weights.** An optional weight follows a colon, as in `AA:0.5`. A value above 1 is a percentage, and weights are capped at 1.
- **Overwriting.** A later token overwrites the weight an earlier token gave a combination.
- **Precision.** Weights are kept in single precision, as the engine stores them.
- **The hand list.** Every combination with weight above 0 that uses no board card is kept, as the engine does. The fixture's stated `combinations` and `weightSum` (rounded by the engine to 4 decimals) are checked against this list, and the list is compared with the native spec's hands.
- **Duplicates.** An exact combination written twice is reported as a duplicate record.

Any other file is reported as unrecognised, with the reason: `corrupted-json`, `unsupported-format`, `unsupported-format-version` or `unrecognised-file`.

## 3. Availability: nothing is filled in

Each inspection lists, per item, whether the file contains it:

- preflop and postflop;
- positions and stacks;
- ranges and frequencies;
- expected values and bet sizes;
- boards and multiway;
- ICM and cash;
- convergence and validation.

Missing information is listed as unavailable with the reason. **No value is ever approximated, interpolated or taken from another file.**

## 4. Structural validation report (`eightmax-strategy-validation-report`, version 1)

Every check has a status: `pass`, `fail`, `warn`, `not-applicable` or `not-checkable`. The categories are:

| category | examples |
|---|---|
| format | recognised format, supported version, header and row checksums |
| positions | labels valid for the player count; actor and seats consistent |
| seat-counts | 2 to 8 seats; spec and study agree |
| stack-depths | finite and non-negative; committed amounts within the stacks |
| cards | valid cards; no duplicates between hands and board; board length fits the street |
| frequencies | within 0..1; each strategy sums to 1 (normalisation) |
| legal-actions | fold only facing a bet; check only when not facing one; call amount = min(price, stack + committed); raises within the stack |
| bet-sizes | known size kinds; positive amounts; sizes consistent with the actions |
| records | missing, duplicate, corrupt and out-of-range rows; rows for chance states; wrong action counts; negative or non-finite weights |
| engine-compatibility | the file's engine version and build against the catalogue and the selected engine's strategy formats |
| completeness | complete budgets, convergence present, every variant has a decision |

The verdict is one of `structurally-valid`, `structurally-valid-with-warnings`, `structurally-invalid` or `not-validated`.

Each report also carries:

- the list of unavailable items;
- the engine's own accuracy statements, quoted separately (`engineReportedAccuracy`);
- `gtoClaim: false` and `accuracyVerified: false`;
- this disclaimer:

> Structural validation checks that the data is well formed and internally consistent. It is not a measure of accuracy and it is not a claim that any strategy is game-theory optimal (GTO).

## 5. Fixtures

`examples/engine-fixtures/README.md` lists the shipped fixtures and how each was produced.
