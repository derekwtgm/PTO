# Engine adapter interface and engine profiles (0.37.0 Milestone 4)

The compatibility layer (`src/engine-compat.js`) is version-independent:

- **Engine data lives in profiles.** Everything specific to an engine release (versions, build ids, program hashes, protocols, capabilities, strategy formats, known issues) lives in a JSON engine profile under `engine-profiles/`, or in a profile imported at run time.
- **Code holds only vocabulary.** The code holds the vocabulary (capability ids, statuses, strategy format ids) and the rules.
- **No version is hard-coded.** A test enforces this (tests/engine-compat-0370m4.test.cjs, "no hard-coded engine versions").
- **Supporting a newer release needs no rebuild.** Import its profile in the Engine management section, or pass it to `tools/engine-tools-0370m4.cjs --profile`.

The Milestone 1 descriptive adapters (`src/engine-adapter.js`) are kept unchanged beside the new layer.

## 1. Engine profile (schema `eightmax-engine-profile`, version 1)

| field | meaning |
|---|---|
| `profileId` | unique id, for example `eightmax-5.25` |
| `adapterKind` | `eightmax-family`, a release folder inspected statically; or `eightmax-legacy-embedded`, the 5.1 CLI bundled in `native/` |
| `adapterApi` | the adapter API the profile was written for; must equal `ADAPTER_API` (2) |
| `engine` | `{ family, version, builds: [{ build, programs: { name: { bytes, sha256 } }, archive, source }] }` |
| `identity` | where the identity is read: `buildIdPrefix` (`EightMaxBuild=`), `buildInfoFile`, `versionFile`, `checksumFile`, `identityDocument`, `programsWithBuildString`, `buildIdDefinition` |
| `protocols` | spec protocols accepted and advertised, study fixture / result / request / checkpoint, training and analytics versions, native state magics |
| `units`, `positions`, `limits` | amount units, the engine's position labels per player count, limits such as player counts |
| `capabilities` | `{ <capability id>: { status, evidence, note } }`. The status is one of `supported`, `supported-out-of-scope`, `partial`, `not-supported` or `unknown`. An id missing from the profile counts as `unknown`. |
| `strategyFormats` | strategy file formats the engine writes, by `KNOWN_STRATEGY_FORMATS` id |
| `backwardCompatibility` | statements about other versions, each marked `verified-by-workbench` or `engine-claim` |
| `knownIssues` | issues found while inspecting the release |
| `connection` | must be `disabled` (`eightmax-family`) or `legacy-unchanged` (embedded). Any other value is refused. |
| `provenance` | how the profile was made |

A profile is refused (`validateProfile`) for any of these reasons:

- a wrong schema or schema version;
- an adapter API mismatch;
- an execution or connection flag;
- an unknown capability id or status;
- a missing build or program hash;
- a duplicate profile id or build within the catalogue.

## 2. Identification (`identify(evidence, catalog)`)

Evidence comes from static inspection (`src/engine-inspector.js`). The inspector reads files; it never runs them. Evidence includes:

- the version from `source/VERSION`, `BUILD-INFO.json` or the identity document;
- build ids from those files and from `EightMaxBuild=` strings inside the programs;
- program SHA-256s.

The result is `verified` when the version is known, every build source agrees, and every program hash matches the profile. Otherwise it is `rejected` with one of these codes:

| code | when |
|---|---|
| `no-identity` | nothing identifies the engine |
| `conflicting-identity` | the version or build differs between sources |
| `unsupported-engine-version` | no profile covers the version; import a profile for it |
| `build-identity-mismatch` | the version is known but the build is not one of its builds |
| `program-hash-mismatch` | a program differs from the build's recorded program |

## 3. Adapter API 2

`AdapterFactory` maps `adapterKind` to an adapter class. It refuses classes that are not adapters (`adapter-not-available`) and profiles written for another adapter API (`adapter-api-mismatch`). Every adapter extends `OfflineEngineAdapter`:

| method | returns |
|---|---|
| `describe()` | profile id, family, version, builds, adapter kind, connection, `executionEnabled: false` |
| `capabilities()` | the capability map, engine statuses beside what the Workbench represents |
| `assess(need)` | for a game configuration (`requiredCapabilities(cfg)`): agreed, out of scope, missing and unknown capabilities, and an overall verdict |
| `checkProtocol(kind, version)` | whether a protocol or strategy format version is accepted |
| `positions(players)` | the engine's position labels mapped onto the Workbench's |
| `requestDecision()`, `start()` | always throw `CompatError('native-decision-execution-disabled')` |

`EightMaxFamilyAdapter` adds `studyTable()`, which describes study results. `LegacyEmbeddedAdapter` describes the bundled 5.1 CLI.

`NATIVE_DECISION_EXECUTION` is `false` and frozen in both the Milestone 1 and Milestone 4 layers.

## 4. Engine support versus Workbench representation

`WORKBENCH_REPRESENTS` is derived from `src/game-format.js`. For each capability id it says whether the Workbench:

- **represents** it: a game configuration can express it;
- **plays** it: the bundled simulator plays it (Milestones 2 and 3);
- **inspects** it: the offline strategy reader can show it.

The Engine management section shows engine support and Workbench representation side by side. A capability the engine does not state is shown as "not stated (unavailable)", never as supported. Nothing unsupported is advertised.

## 5. The engine register (`src/engine-registry.js`)

- **Storage.** The register is kept in browser local storage under `eightmax.workbench.engineRegistry.v1`.
- **Registration.** Only verified inspection reports can be registered.
- **Several versions.** Several versions (or several folders of one version) can be registered side by side.
- **Selection.** `selectForStudy` marks one installation for offline study inspection and returns `executionEnabled: false`.
- **Execution flags.** A stored document that claims `executionEnabled: true` is repaired on load, the repair is saved, and a notice is reported.
- **Corruption.** A corrupted document is reset, with a notice.
- **Imported profiles.** Imported profiles are stored with the register. Removing one also removes the installations that use it.
- **No paths.** The register stores inspection summaries, never a path that anything executes.
