EightMax 5.37 solver files - EightMax Test Workbench 0.37.0 Milestone 6.6
=========================================================================

What this folder is
  An unchanged copy of the EightMax 5.37 program (build 7f6da16c6019e6a4,
  EightMax Solver API 1.2.0):
    mwcli.exe      the native multiway solver command line (Windows x86-64)
  IDENTITY.json lists every file with its size and SHA-256, the source commit of the
  5.37 tree and what was NOT bundled (EightMax.exe, eqtime.exe, gpustress.exe,
  EightMax-Offline.html, the web chart libraries, the source), with their SHA-256.
  ENGINE-MANIFEST.json describes the engine for the engine manager; the trust store
  solvers\TRUSTED-ENGINES.json lists it with status "supported".

How it is used
  Offline replay analysis only (Solver Analysis), through the engine manager. 5.37 is the
  default engine of Milestone 6.6 (the newest usable supported engine) unless another
  engine is selected (ENGINES.cmd select ID). Before every use the Workbench checks the
  size and SHA-256 of every file of the manifest, then mwcli --build-id (must print
  EightMaxBuild=7f6da16c6019e6a4) and mwcli --capabilities (API 1.x, build, platform,
  version and resultCompatibleWith equal to the manifest), and refuses a changed file.
  Gameplay, capture, input, the simulator and the desktop host never use this folder.
  Solver work files go to %TEMP%\EightMax-Workbench-Analysis\, never into this folder.

Results and EightMax 5.36 / 5.35
  5.37 lists the 5.36 build 7f8469d8a33cab7f and the 5.35 build 2e68f567199245a4 in
  resultCompatibleWith (the 5.36 compatibility suite: states, node outputs, EV bits, gain
  bits). Evidence on this mwcli.exe: the Windows compat run of 5.37 Windows CI round 4
  (exit 0). The 70 of 70 of T job round 2 was measured on other builds of the same
  source; heads-up identity of this mwcli.exe against 5.36 is NOT RUN (IDENTITY.json).
  New 5.37 behaviour (for example the EV policy averageThenCurrent) is used
  only when the engine lists it; on 5.36, 5.35 and 5.1 such a request is refused with
  engine-feature-missing, never emulated. EightMax 5.36 (solvers\eightmax-5.36, status
  supported) and 5.35 (solvers\eightmax-5.35, status legacy) stay installed and
  selectable.

Rollback
  ENGINES.cmd rollback returns to the engine in effect before the last selection;
  ENGINES.cmd select eightmax-5.36 selects 5.36, ENGINES.cmd select eightmax-5.35 selects
  5.35. native\mwcli.exe (EightMax 5.1, build 7d08acc7eb4577ee) is unchanged and is the
  rollback engine eightmax-5.1-rollback (used only when selected). Gameplay never
  depends on this folder.

No claim
  Results are engine outputs for the configured abstraction and budget. They are not
  claimed to be game-theory optimal and their accuracy is not verified.
