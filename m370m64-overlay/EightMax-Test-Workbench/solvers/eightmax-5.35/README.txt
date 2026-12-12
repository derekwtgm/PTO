EightMax 5.35 solver files - EightMax Test Workbench 0.37.0 Milestone 6.4
=========================================================================

What this folder is
  Unchanged copies of files from EightMax-Windows-5.35.zip (build 2e68f567199245a4):
    mwcli.exe      the native multiway solver command line (Windows x86-64)
    web/lib_*.js   the precomputed strategy chart libraries
  IDENTITY.json lists every file with its size and SHA-256, the archive, the solver
  repository commit and what was NOT bundled (EightMax.exe, eqtime.exe, gpustress.exe,
  the source).

How it is used
  Offline replay analysis only (Solver Analysis). The Workbench checks the SHA-256 of
  mwcli.exe and its build id (mwcli --build-id must print
  EightMaxBuild=2e68f567199245a4) before every use and refuses a changed file.
  Gameplay, capture, input, the simulator and the desktop host never use this folder.
  Solver work files go to %TEMP%\EightMax-Workbench-Analysis\, never into this folder.

Using your own extracted EightMax 5.35 folder instead
  Extract EightMax-Windows-5.35.zip anywhere and choose that folder (the one that holds
  EightMax\mwcli.exe). Its mwcli.exe must have exactly the same SHA-256 as the copy here
  (621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841); any other file is
  refused.

Rollback
  native\mwcli.exe (EightMax 5.1, build 7d08acc7eb4577ee, SHA-256
  b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72) is unchanged and is
  still the only solver the 6.3 tools use. Gameplay never depends on this folder.

No claim
  Results are engine outputs for the configured abstraction and budget. They are not
  claimed to be game-theory optimal and their accuracy is not verified.
