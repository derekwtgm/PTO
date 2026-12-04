# EightMax Test Workbench 0.37.0 Milestone 4: user guide

Milestone 4 lets the Workbench **recognise, inspect and describe** EightMax solver engines of any version: the embedded 5.1, 5.24, 5.25 and newer ones once their engine profile is imported. It also lets you **import and structurally validate** their strategy files offline.

It does **not** connect any engine to the Workbench's play:

- no engine is started;
- decision execution stays disabled;
- imported strategies are never used by the simulator, by table control or by mouse input.

The Workbench runs exactly as before without EightMax 5.25.

## 1. Engine management

Open `START.html` (or `START-DESKTOP.cmd`) and choose **Engine management (0.37 M4, offline)** in the left column.

### Inspect an engine folder

1. Press **Choose engine folder** and pick an unpacked EightMax release folder. This is the folder that holds `mwcli.exe`, `EightMax.exe`, `BUILD-INFO.json` and `SHA256SUMS.txt`, for example the folder of `EightMax-Windows-5.25.zip`.
2. The browser reads the files on your computer. Nothing is uploaded, started or changed.
3. Tick **Check every file listed in SHA256SUMS.txt** for a complete integrity check. It is slower. Without it, the programs and identity files are checked.

The inspection shows:

- **Identity.** Version, build id, release layout, and where each value was read: `source/VERSION`, `BUILD-INFO.json`, the identity record and the `EightMaxBuild=` strings inside the programs. The verdict is **verified** only when every source agrees and every program matches its engine profile. A program that differs, a build of a known version the profile does not list, or an unknown version is **rejected** with the reason.
- **Integrity.** Files checked against `SHA256SUMS.txt`, with mismatches and missing files listed.
- **Capabilities, from the engine profile.** Game formats, seat counts, stack depths, strategy types and strategy file formats. Missing and out-of-scope capabilities are shown beside what the Workbench itself represents. A capability the engine does not state is shown as *not stated (unavailable)*, never as supported. For example, EightMax 5.25 supports cash games, but its release states they are outside its scope; this is shown as such.
- **Warnings and known issues**, such as protocol versions the engine accepts but does not advertise.
- **Backward compatibility.** What the Workbench verified, for example that 5.24 and 5.25 write byte-identical native states for the same study, kept apart from what the engine claims.
- **Strategy databases** found in the folder.

### Register, select and remove

- **Register this installation** keeps the inspected engine in the register. Only a verified engine can be registered. Several versions, or several copies of one version, can be registered side by side.
- **Select for study inspection** marks one installation as the engine whose strategy files you are studying. It is used for the compatibility checks of strategy files and game formats. It does **not** enable decisions. *Decision execution: disabled* is shown throughout.
- **Remove** takes an installation off the register. The folder itself is never touched.

### Newer engines without a new Workbench

**Import engine profile (JSON)** adds the profile of a newer release, for example a future 5.26 profile. Its folders can then be inspected and registered without rebuilding the Workbench. Imported profiles can be removed again; removing one also removes the installations that use it.

A folder of a version no profile covers is rejected with *unsupported engine version*.

### Check a game format

Choose a format under the compatibility check. The Workbench lists, for the selected engine:

- the capabilities it needs;
- which the engine supports;
- which are outside the engine's scope;
- which are missing.

## 2. Strategy files

Press **Open strategy files**, or **Inspect the strategy databases in this folder** after an inspection. These files are accepted:

- study results (`.result.json`);
- study fixtures (`.emfix.json`);
- native states (`.state`), opened together with their `.spec.json`;
- checkpoints;
- training files (`.emstudy`);
- analytics.

Older compressed states (`.emz`) and legacy state formats are recognised but not decoded. `docs/STRATEGY-IMPORT-FORMATS-0.37.0-M4.md` lists every format.

For each file you get:

- **an inspection:** engine version and build, game, positions, stacks, ranges, frequencies, EVs, bet sizes, boards, multiway, ICM, cash, convergence, and **what is not in the file**. Missing data is listed as unavailable and is never filled in or approximated.
- **a structural validation report:** format, positions, seat counts, stacks, cards, frequency normalisation, legal actions, bet sizes, missing, corrupt or duplicate records, engine compatibility, completeness. Download it as text or JSON.

> Structural validation checks that the data is well formed and internally consistent. It is **not a measure of accuracy** and **not a claim that any strategy is game-theory optimal (GTO)**. The engine's own accuracy statements are quoted separately and are not verified by the Workbench.

The original files are only read.

## 3. Command-line tools

These use the bundled Node.js (`runtime\node\node.exe`), or `RUN-NODE-TOOL.cmd`:

```
node tools\engine-tools-0370m4.cjs inspect-engine "D:\EightMax-5.25\EightMax" [--deep] [--out report.json]
node tools\engine-tools-0370m4.cjs import-strategies <files or folders> --library "D:\My strategy library"
node tools\engine-tools-0370m4.cjs validate <files or folders> [--out reports-folder]
```

`import-strategies` copies each original byte for byte into `originals\<sha256>\<name>`, verifies the copy, and writes inspection and validation reports plus `index.json`.

## 4. The solver interface

`docs/SOLVER-INTERFACE-0.37.0-M4.md` specifies interface 1.0. A future milestone will use it between the Workbench and any engine. It covers game configuration, positions, stacks, pot, hole cards, board, history, legal actions, bet sizing, requests, responses, errors and version negotiation.

In Milestone 4 it is tested with synthetic messages and with the shipped 5.25 study results only. It is not connected to gameplay.

## 5. What Milestone 4 does not do

- It does not start any engine, run decisions, or connect an engine or an imported strategy to the simulator, table control, capture, mouse input or any external poker application.
- It does not ship EightMax 5.24 or 5.25 programs. The embedded EightMax 5.1 (`native\mwcli.exe`) is byte-identical.
- It does not judge strategy quality.
- `docs/ENGINE-ADAPTER-INTERFACE-0.37.0-M4.md` describes engine profiles and adapters for developers.
