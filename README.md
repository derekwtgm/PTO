# EightMax solver 5.36 development branch

This branch holds the EightMax solver source and its 5.36 development.

- `EightMax/` - the solver release tree: `source/` (native engine, hosts, mwcli, web interface, tests, tools), the release documents and
  `BUILD-INFO.json`. Executables, `validation/` and `studies/` are not committed here; they are in the delivered archives.
- The first commit of this branch is the EightMax 5.35 tree **byte for byte** as delivered in `EightMax-Windows-5.35.zip`
  (SHA-256 `62a8789ae4afeecdd7bb9dd3f065a0494c75be374d51c2fa5f207d7d9bc75a21`, build `2e68f567199245a4`; repository derekwtgm/pie,
  branch `ccr-41954eea-d8hzru`, commit `391449c`), restricted to the paths above. The 5.35 release itself is not changed.
- `EightMax/.github/workflows/windows.yml` is part of the build fingerprint of the release tree. GitHub does not run it from this folder.
- 5.36 work follows in later commits; `release-5.36/` holds the delivered 5.36 archive and its records.
