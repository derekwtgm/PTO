EightMax 5.1 rollback engine - EightMax Test Workbench 0.37.0 Milestone 6.5
============================================================================

What this folder is
  Only ENGINE-MANIFEST.json and this file. The manifest describes the EightMax 5.1
  solver program native\mwcli.exe (build 7d08acc7eb4577ee, SHA-256
  b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72), which stays where
  it has always been and is not copied or changed: the manifest lists its file
  relative to the application folder ("filesRelativeTo": "application").

How it is used
  The engine manager (analysis\engine-manager.cjs, ENGINES.cmd) lists it with status
  "rollback". It is used for offline solver analysis only when a user selects it
  (ENGINES.cmd select eightmax-5.1-rollback); it is never chosen by default.
  Gameplay, capture, input, the simulator and the desktop host never use the engine
  manager. The 6.3 tools keep using native\mwcli.exe exactly as before.

No claim
  Results are engine outputs for the configured abstraction and budget. They are not
  claimed to be game-theory optimal and their accuracy is not verified.
