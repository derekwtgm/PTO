# EightMax Workbench 0.37.0 M6.7 · Windows x64 evaluation

Extract the whole folder. Run START-DESKTOP.cmd and keep the host open. In Table control leave live solver execution checked, select Tournament, choose one table, and press Start. The main dashboard plays all funded seats using 5.38. Watch the inspector, events and decision timing. Try Pause, Resume, Stop or Emergency stop (Escape with dashboard focus). Save execution history before Reset. Then try 2, 5 and 10 tables. History is a rolling 10,000 confirmed decisions and includes simulated acting cards. Replay holds the most recent 1,200 frames.

Tournament carries chips between hands until one seat remains. Independent hands reset every deal. Use one stack or eight comma-separated BB amounts, 2.10 to 10,000 per seat, with up to two decimal places. Fixed 0.5/1 blinds and individual 0.1 antes. For a short tournament try 2.5,3,4,5,6,7,8,9.

## Decision model and limits

The authenticated DesktopHost route accepts bounded numeric observations and launches only the hash-pinned mwcli.exe --live538. Only the acting cards, board, public contributions, stacks, folds and legal sizing enter the calculation. Up to three workers run independently. No cached decision is reused. Each decision compares fold when facing a bet, call or check, and one legal opening size (half pot after calling, adjusted for minimum and stack). No re-raises. Opponents are modeled as uniform and calling to the target then checking down. The native evaluator samples 16,384 deals shared across alternatives, splitting ties fractionally. The UI reports estimated continue EV and its sampling standard error, even when folding. This is an experimental model, with no GTO, ICM, exploitability or strategy-library approval. No changes to existing study quality thresholds.

The simulator rechecks the table, actor, revision, epoch, state, build, request ID, 1.5-second deadline and legality, executes on the integrated table and checks the action count, pot or payout and chip balance. A failure stops the session. Pause and stop discard pending results. A bounded computation may finish after the stop. The Windows test measures from due time through application and validation including queue delay, excluding deliberate 150 ms pacing. This is a CI runner, not a benchmark of the target GPU or PC.

## Execution boundaries

The 5.38 entry in TRUSTED-ENGINES is the newest supported engine on a clean installation. Existing study selections remain separate. Inspection-only engine-adapter, engine-compat, engine-inspector and engine-registry cannot grant execution to an imported program. The other training, recorded observation, input broker and study-library paths remain separate. No external client was identified with automation permission. No external control, screen recognition or external acceptance is claimed. Use the main Table control panel, not the legacy standalone simulator or HTML file.

The workflow starts from the hash-verified M6.6 ZIP, installs the run 50074109548 native artifact, compiles DesktopHost and seals all files. M6.7 engine tests add independent pins and expect the new clean-install default. Existing historical manifests and reports describe their own builds. See the Windows acceptance artifact for applied actions and screenshots.

### Verification update, December 17
The 1.5 second expiry includes the scheduler queue. CI checks launcher integrity in build-only mode, then exercises the shipped DesktopHost in Edge. Replay with --native recalculates every logged decision using the packaged binary and checks build, ID, action, size, sample count, EV and SE before reapplying the action. See native-replay.json in the proof artifact. The prior Windows run 50076203055 recorded 970 actions across 43 hands plus 75 actions in an eight-hand tournament. These counts are specific to that run.
