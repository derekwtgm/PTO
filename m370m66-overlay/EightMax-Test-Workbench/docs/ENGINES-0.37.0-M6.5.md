# 0.37.0 Milestone 6.5 - solver engines: manifest, trust store, selection, install, rollback

> **Milestone 6.6:** `RUN-SOLVER-ANALYSIS.cmd` now uses the engine manager by default (serve, analyze, identity, verify), so the
> selection of `ENGINES.cmd` applies to it; `RUN-SOLVER-ANALYSIS.cmd 5.35 ...` keeps the pinned EightMax 5.35 program. The
> paragraph below describes the Milestone 6.5 state.

The engine manager `analysis/engine-manager.cjs` gives the offline solver analysis its engine instead of one hard-wired solver program.
**Which entry points use it (Milestone 6.5 state):** the 6.5 entry points `createAnalyzer65` / `analyze65` / `createService65`, the
service endpoints `api/analysis/engines`, and `tools/solver-analysis-0370m64.cjs <verb> --engine-manager [--data-dir DIR]` (opt-in, for
identity, analyze, batch, verify-result, verify-examples and serve). `RUN-SOLVER-ANALYSIS.cmd` and the 6.4 verbs without
`--engine-manager` still run the pinned EightMax 5.35 program exactly as in Milestone 6.4 and do **not** use the selection; switching the
shipped launcher and the Solver Analysis panel to the manager is open work for packages U (UI) and R (release). An engine is a folder of data files plus a program, described by a manifest and vouched for by a trust
store. A compatible engine (for example EightMax 5.36, or a later fix build) is added, selected, replaced or rolled back **without a
Workbench rebuild**. Gameplay, capture, input, the simulator and the desktop host never use the engine manager, and native decision
execution stays off (`NATIVE_DECISION_EXECUTION` is false). Results are engine outputs for the configured abstraction and budget. They are
never claimed to be game-theory optimal (`gtoClaim: false`, `accuracyVerified: false`).

## 1. Architecture

```
 solvers/<engineId>/ENGINE-MANIFEST.json  --+
 solvers/TRUSTED-ENGINES.json (shipped)     +--> analysis/engine-manager.cjs --> engine object (frozen) --> analysis/analyzer.cjs
 <data>/TRUSTED-ENGINES.user.json (installs)|      discover / verify / select       has() capabilities       (createAnalyzer65)
 <data>/engines/<engineId>/ (user engines) -+      install / rollback / dev override  bridge() -> analysis/mwcli-bridge.cjs
 <data>/engine-selection.json (selection)                                                          (the ONLY module that starts a process)
```

- **Discovery** (`discover()`): every folder `solvers/<id>/` and `<data>/engines/<id>/` that holds an `ENGINE-MANIFEST.json`. Folder
  names that start with `.` are skipped (`.install-*` and `.replaced-*` belong to an install in progress).
- **Verification** (`verify(id)`, `verifyAll()`): the checks in section 4, in that order. The verdict is cached until the manifest, a
  trust store or any listed file changes (size, modification time, inode). `refresh: true` checks again.
- **Engine object** (frozen, capabilities deep-frozen): `engineId, engineVersion, build, apiVersion, platform, status, origin
  (package|user|dev-override), label (trusted|dev-override), trusted, identityVerified, identityBasis, program, programDisplay, programSha256,
  manifestSha256, capabilities, capabilitiesSource (--capabilities | built-in legacy profile), resultCompatibleWith, checks, verifiedAt`.
  Its methods:
  - `has(feature)` and `feature(feature)` (section 6);
  - `compatible([features])` -> `{ok, missing, unknown}` or `engine-feature-missing`;
  - `canReuse(build)`: the build equals the engine's, or `resultCompatibleWith` lists it (design 2.4);
  - `bridge(opts)`: a bridge bound to the program;
  - `ranges(spec, statePath, {path, board, seats?}, {method, memMiB, ...})`: per-seat reach at one node. Feature use follows the
    capabilities (design 2.3): `--ranges` when the engine lists it (one state load), otherwise one `--node` call per seat (5.35),
    assembled into the same `eightmax-ranges` document (reach, usesUniform, blockedCount, mass and uniformMass summed in range order as
    5.36 sums them). `tests/engine-manager-0370m65.test.cjs` checks with the real 5.36 Linux build that both ways give the same bits;
  - `unchanged()`: the program, the manifest, every listed file and both trust stores still have their stamps (time of check vs time of use);
  - `recheck()`: verifies again when a stamp changed;
  - `summary()`.
- **Processes**: the manager starts programs only through `analysis/mwcli-bridge.cjs` (`MB.create(...).run / .node / .ranges /
  .hardware`; `--build-id` and `--capabilities` with a 1 MiB output limit). The bridge runs them without a shell, with a timeout, and kills the whole process tree on a timeout.
  `tests/isolation-0370m65.test.cjs` proves this.
- **Bridge (additive)**: `VERBS_65 = ['capabilities', 'hardware', 'ranges']`, with schemas for their outputs. The 6.4 verb list `VERBS`
  is unchanged. `ranges(spec, state, request, {memMiB})` passes `--ranges spec state request [memoryMiB]`, the form of the 5.36 usage
  text (`source/native/mwcli.cpp` of the 5.36 development tree); the memory argument is only passed when given.
- **Analyzer**: `createAnalyzer65(cfg)` (or `createAnalyzer({engine | engineManager})`) runs in engine mode:
  - the identity comes from the manager. Before each start the engine is checked again: a changed program, manifest, listed file or
    trust store makes it verify again through the manager (`engine.recheck()`, or `current({refresh})`), and nothing starts unless that
    passes; it is resolved again when the selection file changes;
  - an engine without a verified identity (an unpinned development override) is refused with `identity-not-verified` BEFORE anything
    is trained (a native result needs a verified identity), so it never fills the state cache;
  - results carry `repro.engine` and the label "EightMax <v> native calculation ([dev-override, ]engine <id>, mwcli build ...)";
  - state-cache keys get the suffix `-b<build>`, and each entry records `trainedBy {engineId, build, label, identityVerified,
    programSha256, manifestSha256}`. A cached state is reused only if `canReuse(stateBuild)` and its record names a verified trainer of
    that build; results name it in `reproducibility.stateTrainedByEngine`;
  - `source.detail.engine` names the engine version (`EightMax <version> multiway (mwcli spec protocol N)`);
  - the 6.4 entry points `createAnalyzer` and `analyze` behave exactly as before when no engine is given.
- **Service**: `createService65` (or `createService` with `engineManager`) adds three endpoints:
  - `GET api/analysis/engines` returns the list;
  - `POST api/analysis/engines/select {engineId}` selects an engine;
  - `POST api/analysis/engines/rollback` selects the previous engine.

  Both POST endpoints answer 409 while a job runs and 409 with the manager code on a refusal; select answers 400 without engineId.
  Without a manager, every engines path answers 404 `engines-not-configured`. The service still binds 127.0.0.1:48764 only.

## 2. Manifest `solvers/<engineId>/ENGINE-MANIFEST.json`

```json
{"format":"eightmax-engine-manifest","version":1,"engineId":"eightmax-5.36","engineVersion":"5.36","build":"<16 hex>",
 "apiVersion":"1.0.0","program":"mwcli.exe","platform":"windows-x64",
 "files":[{"path":"mwcli.exe","sha256":"<64 hex>","bytes":123}, ...],
 "resultCompatibleWith":["2e68f567199245a4"],
 "source":{"buildIdFrom":"...","apiVersionFrom":"...", "...": "where it came from"},
 "createdBy":{"tool":"tools/engine-manifest-0370m65.cjs","workbench":"0.37.0-m6.5"}}
```

- `engineId` must equal the folder name: a renamed folder is `engine-untrusted`.
- `apiVersion` is `null` for a legacy engine without `--capabilities` (5.35, 5.1).
- `platform` is one of windows-x64, linux-x64, windows-arm64, linux-arm64, darwin-x64, darwin-arm64.
- `files` uses safe relative `/` paths (no `..`, no absolute path, no drive letter) and must include the program.
- `filesRelativeTo: "application"` (optional) lists the files relative to the application folder. It is allowed only for a manifest
  shipped in the package, and it is refused on install. The 5.1 rollback uses it.
- There is no time stamp: the same folder and arguments give the same bytes on every computer.

Create one with the tool (it hashes every file, runs `--build-id` and `--capabilities` through the bridge when the platform matches this
computer, and otherwise needs `--build` / `--api-version`; an engine with an apiVersion whose `resultCompatibleWith` was not read from
its own `--capabilities` here also needs `--result-compatible-with`, because the manager requires the two lists to be equal):

```
node tools/engine-manifest-0370m65.cjs solvers/eightmax-5.36 --engine-id eightmax-5.36 --version 5.36 --program mwcli.exe --platform windows-x64 \
     [--build HEX16] [--api-version 1.0.0|null] [--result-compatible-with B1,B2] [--source-json FILE] [--source-note TEXT] [--no-run] [--json]
```

Exit codes: 0 written, 1 refused, 2 usage. The refusal codes are build-required, api-required, rcw-required, build-mismatch,
capabilities-mismatch, build-id-failed, capabilities-failed, bad-program, bad-path, bad-folder, manifest-invalid and usage.

The Windows 5.36 folder made on Linux (the program does not run here), with the values its `--capabilities` prints (read them on
Windows, or under Wine as functional evidence):

```
node tools/engine-manifest-0370m65.cjs solvers/eightmax-5.36 --engine-id eightmax-5.36 --version 5.36 --program mwcli.exe --platform windows-x64 \
     --build <the 16-hex build of mwcli.exe --build-id> --api-version 1.0.0 --result-compatible-with 2e68f567199245a4
```

## 3. Trust store `solvers/TRUSTED-ENGINES.json`

```json
{"format":"eightmax-trusted-engines","version":1,"note":"...","engines":[
 {"engineId":"eightmax-5.35","engineVersion":"5.35","build":"2e68f567199245a4","manifestSha256":"<sha of the manifest FILE bytes>",
  "programSha256":"<64 hex>","platform":"windows-x64","apiVersion":null,"status":"legacy"}]}
```

- `status`: `supported` (can be the default), `legacy` (the default only when no supported engine is usable), or `rollback` (never the
  default; used only when selected).
- The shipped store is part of the package and **never changed** by the Workbench.
- An install writes its entry into the user trust store `<data>/TRUSTED-ENGINES.user.json` (same format, plus `addedFrom` and `addedAt`).
  The entry is taken only from a trust file the user names explicitly (the release's `TRUSTED-ENGINES-ADDITION.json`), never from the
  engine folder itself.
- An invalid user store is ignored and reported (`list().trust.problems`). An invalid or missing shipped store trusts nothing, also
  not the entries of the user store (they only extend a valid shipped store).
- Write or extend a store with the tool:
  `node tools/trusted-engines-0370m65.cjs --out FILE --manifest M --status S [--manifest M2 --status S2 ...] [--merge] [--note TEXT]`.
  The tool hashes every listed file again before it writes an entry. `--merge` keeps the entries for other engine ids and, when
  `--note` is not given, the existing note of FILE (`--note` replaces it).

Shipped in Milestone 6.5:

| engineId | folder | build | API | status | program |
|---|---|---|---|---|---|
| `eightmax-5.36` | `solvers/eightmax-5.36/` (3 files: mwcli.exe, IDENTITY.json, README.txt) | `7f8469d8a33cab7f` | 1.0.0 | **supported (the default)** | `mwcli.exe` 3f50fa09...17bd, 5,188,608 bytes |
| `eightmax-5.35` | `solvers/eightmax-5.35/` (18 files: mwcli.exe, IDENTITY.json, README.txt, 15 web/lib_*.js) | `2e68f567199245a4` | none (legacy profile) | legacy | `mwcli.exe` 621f81b1...a841 |
| `eightmax-5.1-rollback` | `solvers/eightmax-5.1-rollback/` (manifest + README only; `filesRelativeTo: application`) | `7d08acc7eb4577ee` | none (legacy profile) | rollback | `native/mwcli.exe` b3e675bf...2f72, unchanged and in place |

**EightMax 5.36** is the final 5.36 release program: the root `mwcli.exe` of the 5.36 release tree, byte-identical to its
`build/windows/mwcli.exe` (BUILD-5.36.md, package S4: build `7f8469d8a33cab7f` from source commit `c80d64e`, built three times with the
same bytes). `solvers/eightmax-5.36/IDENTITY.json` lists every file with its size and SHA-256, the source commit and what was not
bundled. Not bundled: `EightMax.exe`, `eqtime.exe`, `gpustress.exe`, `EightMax-Offline.html` and the source (not used by the
analysis), and the web chart libraries: the 15 chart libraries the Workbench uses (those of `solvers/eightmax-5.35/web/`) are
byte-identical to the files of the same name in 5.36 `source/web/` (5.36 has 34 `lib_*.js` in all; the other 19 have no reader in
the Workbench), the engine manager reads no web library, and the chart source (`analysis/chart-source.cjs`) reads the
pinned 5.35 copies, so a second copy would add about 1.9 MB with no reader. The Linux build of the same source (`build/linux/mwcli`,
SHA-256 `66869303c113fd2eea4526e4c643bfaf813cda4a0040d98844d74adc10f43a34`) is not bundled; CI and development use it through
`EIGHTMAX_M65_MWCLI` with `EIGHTMAX_M65_MWCLI_SHA256` (section 9).

The manifest was written with
`node tools/engine-manifest-0370m65.cjs solvers/eightmax-5.36 --engine-id eightmax-5.36 --version 5.36 --program mwcli.exe --platform windows-x64 --build 7f8469d8a33cab7f --api-version 1.0.0 --result-compatible-with 2e68f567199245a4 --source-json <source block>`
(the Windows program does not run on the Linux development machine, so build, API version and the compatibility list are given; each
is the value the 5.36 documents state and the value `mwcli.exe --build-id` / `--capabilities` printed under Wine, functional evidence
only), and the trust entry with
`node tools/trusted-engines-0370m65.cjs --out solvers/TRUSTED-ENGINES.json --merge --manifest solvers/eightmax-5.36/ENGINE-MANIFEST.json --status supported --note "<note>"`,
where `<note>` is the `note` of the shipped file, verbatim: "Shipped trust store of EightMax Test Workbench 0.37.0 Milestone 6.5 (design 2.3). EightMax 5.36 (build 7f8469d8a33cab7f, status supported, the default engine) was added with tools/trusted-engines-0370m65.cjs --merge; EightMax 5.35 (legacy) and the 5.1 rollback are unchanged. User installs never change this file (they go to the user trust store in the data dir)."
(the tool at that time dropped the existing note on `--merge` without `--note`; it now keeps it).
The engine (engineId, manifest SHA-256 `5fb4f5e6...caa71`, program path and SHA-256) is pinned in
`tests/fixtures/m65/pinned-engines-0370m65.cjs`: the isolation and release tests accept a shipped engine program only when it is
pinned there, never because the trust store names it.

**Default, compatibility, rollback.**
- Default: with nothing selected the engine manager takes the newest usable `supported` engine (section 7), which is 5.36, the only
  supported engine. On a computer where 5.36 is rejected (for example a changed file), the default falls back to the newest usable
  legacy engine, 5.35, and the rejection is listed with its code.
- 5.35 has status **legacy**: it stays installed and selectable (`ENGINES.cmd select eightmax-5.35`) for regression comparisons, and it
  never competes with 5.36 for the default.
- Result compatibility: 5.36 lists `2e68f567199245a4` (5.35) in `resultCompatibleWith` (5.36 SOLVER-API-1.0.md 3.4, 3.5 and 5): for
  every training 5.35 completes, 5.36 gives the same bytes (states, node outputs, EV bits, gain bits); a training 5.35 stopped at its
  memory limit may train further in 5.36 with the same budget. So `canReuse('2e68f567199245a4')` is true for 5.36: a cached 5.35 state
  is reused only under the rules of section 1 (a verified trainer of that build, the same canonical inputs). The reverse is not true:
  5.35 lists no build, so it does not reuse 5.36 states.
- Rollback: `ENGINES.cmd rollback` returns to the engine in effect before the last selection; `select eightmax-5.1-rollback` uses the
  unchanged EightMax 5.1 `native/mwcli.exe`, which is never the default.

## 4. Verification order and rejection codes

| # | Check | Code on failure |
|---|---|---|
| 1 | the manifest is readable and valid, `engineId` = folder name, its SHA-256 is in the trust store (shipped + user), and the entry agrees on engineId, build, platform, apiVersion and programSha256 | `engine-untrusted` |
| 2 | the same engineId was already found in another folder (package before user) | `engine-duplicate` |
| 3 | every listed file has its size and SHA-256 (the program is never started when a file differs) | `engine-file-mismatch` |
| 4 | the manifest platform is this computer's platform (checked before any start: a Windows program is never started on Linux) | `engine-platform-mismatch` |
| 5 | `--build-id` through the bridge: exactly one line `EightMaxBuild=<manifest build>` | `engine-build-mismatch` (another build, or not exactly one line); `engine-not-runnable` (crash, signal, timeout, start failure) |
| 6 | capabilities: a known legacy build (built-in profile) when apiVersion is null; otherwise `--capabilities` prints exactly one JSON line in the format `eightmax-solver-capabilities`, apiVersion major 1 and equal to the manifest's, and build, platform, version and `resultCompatibleWith` equal to the manifest's | `engine-api-incompatible` (also for a usage/refused answer); `engine-not-runnable` (crash or hang) |

A rejected engine is listed with its code and reason (`list().rejected`) and is never used.

Manager codes (refusals of an action):

| Code | Meaning |
|---|---|
| `engine-unknown` | no such engine |
| `engine-none-usable` | no usable engine for the default |
| `engine-selected-rejected` | the selected engine is rejected now; it is reported and NOT replaced by another engine |
| `engine-feature-missing` | the engine lacks a requested feature (e.g. `--hardware` on 5.35) |
| `engine-no-previous` | rollback without a previous engine |
| `engine-not-selectable` | `dev-override` or an invalid id |
| `engine-data-dir-refused` | the data dir is relative, missing, or inside the application folder |
| `engine-selection-write-failed` | the selection file could not be written |
| `engine-already-installed` | install without replace, or the id exists in the other engines folder |
| `engine-install-failed` | install failed after copying; everything was rolled back |
| `engine-trust-file-invalid` | the trust file is not absolute, not readable or valid, or lies inside the engine folder |
| `engine-bad-request` | invalid arguments |

## 5. Built-in legacy profiles (engines without `--capabilities`)

- **5.35, build `2e68f567199245a4`**: 47 verbs (`train` plus the 46 verbs of the 5.35 usage text), spec protocols 1, 3, 4 and 5 (the
  protocols `mw.cpp` parseRules of 5.35 accepts; its `/api/info` list `[1,3,4]` is stale). It has no `--ranges`, `--hardware` or
  `--capabilities`, and `reservedTables` is false. It has preflop and postflop roots, weighted ranges, deal streams, philox64, the
  abstractions exact/compact/detailed/ranked, and the gain methods exact/sampled/restricted/exact-hu.
- **5.1, build `7d08acc7eb4577ee`**: 22 verbs (`train` plus 21), spec protocols 1, 3 and 4 (`native/source/mw.cpp`), preflop roots only.

## 6. Feature names for `has()`

The verbs are ranges, hardware, capabilities, buildId, node, ev, gain, train, stateInfo, compress, offtree, equity, cudaInfo,
openclInfo and verify. Each is true only when its verb is listed; ranges and hardware are also false when `rangesVerb` or `hardwareVerb`
is false.

The other names:
- booleans: preflopRoot, postflopRoot, weightedRanges, reservedTables, icm;
- dealStreams, philox64, cash;
- huSolver (design addendum A: `capabilities.huSolver.verbs` includes `--hu-solve`);
- `spec:N`, `maxSeats:N`, `abstraction:x`, `gain:x`, `ev:x`, `actionStream:x`, `trainingStream:x`.

An unknown name is false. `compatible()` reports it as unknown. Feature use follows capabilities: `engine.ranges()` uses `--ranges` when
present, otherwise N `--node` calls (5.35). The linked analysis that consumes the ranges is package T's. Reserved-table budgets (a
training memory budget that relies on `reservedTables`) are not used by any 6.5 analysis path yet: `has('reservedTables')` is exposed,
and the budget rule belongs to the measured budget ladder (package M) and the analysis (T); until then every engine gets the 6.4 budgets.

## 7. Selection, default and rollback

- Data dir precedence:
  1. the `dataDir` option;
  2. env `EIGHTMAX_WB_DATA` (absolute);
  3. Windows: `%LOCALAPPDATA%\EightMax-Test-Workbench`;
  4. `$XDG_DATA_HOME/EightMax-Test-Workbench`;
  5. `~/.local/share/EightMax-Test-Workbench`.

  A data dir inside the application folder is refused, so nothing of the selection is ever written into the package.
- `engine-selection.json`: `{"format":"eightmax-engine-selection","version":1,"selected":id|null,"previous":id|null,"history":[...]}`.
  History is capped at 50 entries of `{at, action: select|rollback|install, from, to, build, engineVersion}`. An invalid file is treated
  as empty and reported (`list().selectionProblem`).
- **Default** (nothing selected): the newest usable `supported` engine (by engineVersion, then id). If there is none, the newest usable
  `legacy` engine. A `rollback` engine is never the default.
- **select(id)**: the engine must pass verification now. `previous` becomes the engine in effect before the change (selected or
  default), if it passed verification.
- **rollback()**: selects `previous`, and the engine that was current becomes the new previous. It returns `engine-no-previous` when
  there is none.
- **current()**: the selected engine if it is usable, `engine-selected-rejected` if it is rejected, otherwise the default. The dev
  override, when set, takes precedence (section 9).

## 8. Install, replace and rollback of an install

`install(folder, trustFile, {to: auto|package|user, replace})`. CLI:
`ENGINES.cmd install FOLDER TRUSTFILE`, or
`node tools/engine-manager-0370m65.cjs install FOLDER --trust FILE [--to ...] [--replace]`.

1. Before anything is copied:
   - the trust file must be explicit, absolute, valid and outside the engine folder;
   - it must have an entry for the manifest's SHA-256, and the entry must agree with the manifest;
   - the manifest must not use `filesRelativeTo: application`;
   - every source file must match;
   - the platform must be this computer's;
   - `--build-id`, and the capabilities (or the legacy profile), must pass.
2. Target:
   - `package` is `solvers/<id>`;
   - `user` is `<data>/engines/<id>`;
   - `auto` means package if `solvers/` is writable, else user. A read-only installation folder (e.g. under Program Files) therefore
     installs per user.
3. Only the listed files and the manifest are copied, into `<target parent>/.install-<id>-XXXX`. The copy is verified again, and on
   replace the old folder is moved aside to `.replaced-<id>-XXXX`. The copy is then renamed into place, and the trust entry is written
   (atomically) into the user trust store.
4. The installed engine is verified through the manager. Only then is the old folder deleted and the install recorded in the
   selection history.
5. **Any failure** after step 1 rolls back everything: it removes the new folder, restores the old one and restores the user trust
   store. The result is `engine-install-failed` with `rolledBack[]`.

To go back to the previous engine after an install, use `rollback` (selection) or select another engine. The shipped engines are never
removed.

**Adding a compatible engine without a Workbench rebuild**: obtain the release folder and its `TRUSTED-ENGINES-ADDITION.json`, run
`ENGINES.cmd install <folder> <addition>`, then `ENGINES.cmd select <id>` (or nothing, if it is the newest supported engine).
Releases make the addition with the trust tool.

**The EightMax 5.36 release (decided in the merge).** The final 5.36 release (`EightMax-Windows-5.36.zip`) ships neither an
`ENGINE-MANIFEST.json` nor a `TRUSTED-ENGINES-ADDITION.json`, and it is final, so it is not changed. A user does not need to install it:
its program is bundled as `solvers/eightmax-5.36` and is the default engine. To test the install path with the real release program the
Workbench brings the two files itself, in `engine-install/` (outside `solvers/`, so they are never discovered as an engine):
`engine-install/eightmax-5.36-release/ENGINE-MANIFEST.json` (engineId `eightmax-5.36-release`, the one file `mwcli.exe`, SHA-256
`3f50fa09...17bd`, build `7f8469d8a33cab7f`, API 1.0.0; a second engine id because the package already holds `eightmax-5.36` and an
install never replaces a package engine) and `engine-install/TRUSTED-ENGINES-ADDITION-eightmax-5.36-release.json` (the trust entry for
exactly that manifest, SHA-256 `1a58ef74...19ec`, status supported; outside the engine folder). Both were written with the shipped tools
(`tools/engine-manifest-0370m65.cjs --build 7f8469d8a33cab7f --api-version 1.0.0 --result-compatible-with 2e68f567199245a4 --no-run`,
`tools/trusted-engines-0370m65.cjs`). Choice E / I of `RUN-0370-MILESTONE6.5-TESTS.cmd` asks for the extracted release folder (the folder
`EightMax` that holds `mwcli.exe`, or the folder that holds `EightMax`); the runner checks the program's SHA-256, copies it with the
manifest into a folder of its results (the release is only read) and runs `install <that folder> --trust <the addition> --to user` with
the run's own data folder, then verify, select and rollback (`tools/m65-0370-tests.cjs` `installSource`; `engine-install/README.txt`
also gives the same steps by hand with `ENGINES.cmd install ... --to user`). Tested on Linux by `tests/runner-0370m65.test.cjs`: the
manifest, the trust entry and the file check are accepted and the install stops at `engine-platform-mismatch` (a Windows program); the
install itself runs only on Windows (NOT RUN here).

## 9. Development override (Linux only)

`EIGHTMAX_M65_MWCLI=/abs/path/mwcli` (ignored on Windows) uses a program outside the trust store, for development:
- it is labelled `dev-override` everywhere: engineId, status and label in list, results, repro and the analyzer label;
- it is still checked: `--build-id`, then the legacy profile by build or `--capabilities` 1.x;
- `identityVerified` is true only when the program's SHA-256 is the pinned 5.35 Linux build, a `programSha256` of the trust store, or
  equals `EIGHTMAX_M65_MWCLI_SHA256`. A different `EIGHTMAX_M65_MWCLI_SHA256` value gives `engine-file-mismatch`;
- it takes precedence over the selection while it is set. It is never selectable and never written into the selection.

## 10. CLI and launcher

`node tools/engine-manager-0370m65.cjs list | verify [ID] | select ID | rollback | install FOLDER --trust FILE [--to auto|package|user] [--replace] | capabilities [ID] | hardware [ID]`
with `--json` (one JSON document) and `--data-dir DIR`. Exit codes:

| Exit | Meaning |
|---|---|
| 0 | ok |
| 1 | refused: an engine rejected, a selection or install refused, a feature missing |
| 2 | usage |
| 3 | no usable engine |

`ENGINES.cmd` (Windows) runs the same CLI with the bundled `runtime\node\node.exe`: `ENGINES.cmd [list]`, `verify [ID]`, `select ID`,
`rollback`, `capabilities [ID]`, `hardware [ID]`, `install FOLDER TRUSTFILE`. It exits 5 when the bundled node is missing.
`hardware` prints the 5.36 `--hardware` recommendations as advice only; nothing is applied.

## 11. Tests

- `tests/engine-manager-0370m65.test.cjs` covers:
  - the shipped data (regenerated byte for byte by the tool), including the bundled 5.36 (supported, build `7f8469d8a33cab7f`, API
    1.0.0, `resultCompatibleWith` the 5.35 build, program and manifest pinned); on Windows the three shipped engines verify and the
    default is 5.36; on Linux each is `engine-platform-mismatch` after its files were checked, and none is started;
  - every rejection code, with fake engines `tests/fixtures/m65/fake-engines/*.sh` (Linux) and the Windows fake `win/fake-engine.exe`
    (the reproducible mingw build of `win/fake-engine.c`; its test runs on Windows only; its hang mode starts a child copy of itself,
    so a Windows run proves the process-tree kill);
  - a timeout kill that leaves no process;
  - trust store and file tampering;
  - selection, previous and rollback;
  - atomic install with rollback on every failure;
  - the dev override;
  - the analyzer and service wiring and the tools;
  - capability mismatches (build, platform, missing verbs, too much output), `--hardware` and `--ranges` through a fake
    (`fake-536-variant.sh`), and the `--node` fallback;
  - a real training through the manager with the 5.35 Linux mwcli (skipped when `EIGHTMAX_M64_MWCLI` is not the pinned build): the
    `--node` ranges fallback bit for bit, the cache trainer record, the refusal of an unpinned program;
  - with `EIGHTMAX_M65_MWCLI` = a Linux 5.36 mwcli (skipped otherwise): a trusted 5.36 engine through `--capabilities`, `--ranges`
    equal to the `--node` fallback bit for bit, and the 5.35 analysis numbers.
- `tests/fixtures/m65/pinned-engines-0370m65.cjs`: the engine programs (path, SHA-256, manifest SHA-256) and the Windows fake that the
  isolation and release tests accept.
- `tests/isolation-0370m65.test.cjs` checks the isolation rules against the frozen 6.4 manifest
  `evidence/0.37.0-m65/milestone-6.4-SHA256SUMS.txt`.
