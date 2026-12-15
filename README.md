# EightMax solver 5.36 development branch

This branch holds the EightMax solver source and its 5.36 development.

- `EightMax/` - the solver release tree: `source/` (native engine, hosts, mwcli, web interface, tests, tools), the release documents and
  `BUILD-INFO.json`. Executables, `validation/` and `studies/` are not committed here; they are in the delivered archives.
- The first commit of this branch is the EightMax 5.35 tree **byte for byte** as delivered in `EightMax-Windows-5.35.zip`
  (SHA-256 `62a8789ae4afeecdd7bb9dd3f065a0494c75be374d51c2fa5f207d7d9bc75a21`, build `2e68f567199245a4`; repository derekwtgm/pie,
  branch `ccr-41954eea-d8hzru`, commit `391449c`), restricted to the paths above. The 5.35 release itself is not changed.
- `EightMax/.github/workflows/windows.yml` is part of the build fingerprint of the release tree. GitHub does not run it from this folder.
- 5.36 work follows in later commits; `release-5.36/` holds the delivered 5.36 archive and its records.

## 5.36 (build `7f8469d8a33cab7f`)

- `EightMax/` now holds the 5.36 release tree source: versioned solver API 1.0.0 (`mwcli --api-info`, capabilities, engine manifest),
  postflop-rooted and preflop-rooted heads-up DCFR studies, quality gate (enforce by default), persistent strategy store with
  checkpoints and resume, and the fixed v510 scheduling test. `node EightMax/source/tools/fingerprint.js`-style check:
  `require('./EightMax/source/tools/fingerprint.js')('EightMax/source').build` gives `7f8469d8a33cab7f`.
- Results of 5.36 are compatible with 5.35 build `2e68f567199245a4` (compatibility suite); 5.35 and 5.1 stay available as rollback engines
  in Workbench 0.37.0 Milestone 6.5.
- `.github/workflows/eightmax-5.36-windows.yml` (repository root, so it does not change the build id) builds 5.36 on Windows and Linux,
  compares each program with `EightMax/SHA256SUMS.txt`, and runs the regression and compatibility suites. It is started by a change to
  `ci-request-536.json`; results are pushed to `eightmax-536-results/<run id>`.
- `release-5.36/` holds the delivered archives: `EightMax-Windows-5.36.zip` (SHA-256
  `5ebd762378bbb96bb5c34e6d1a4d444f41e9ef247b0f83d922ae6d0ee0f4fe77`, 101,463,402 bytes) and `EightMax-5.36-evidence-beside.zip`
  (`364ce9afb667700d8e818a3fbf82422d0d0fe3305942be8108d195444914fc84`: nine old Linux programs and two archived flop-solve files
  moved beside the archive to keep it under 100 MiB; extract both into the same folder to get the complete tree), the identity
  record of `validation/5.36/release536.py`, its log and the SHA-256 file (`sha256sum -c EightMax-Windows-5.36.sha256`).
