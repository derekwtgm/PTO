/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package U, design 8.3): PLAIN-LANGUAGE EXPLANATIONS of every warning, refusal, error
 * and quality-check code of the offline solver analysis - ONE table (pure; Node and the browser; no I/O, no network, no timers).
 *
 * Every code the analysis can emit (analysis/*.cjs: string literals, the CODES objects of the modules; the warning codes of
 * src/solver-analysis-result.js; the refusal codes of the translators src/solver-translate-535.js / -536.js and of
 * src/decision-validator.js; the check ids of analysis/quality.cjs; the codes of the panel's own request function; the code-position
 * literals of src/solver-analysis-ui.js and the default validation problem of src/solver-analysis-result.js) has an entry here.
 * NOT covered (shown as "no plain-language explanation", never guessed): the field-level shape problems of the result-file check
 * (src/solver-analysis-result.js validate) and the internal self-check codes of the translators and src/solver-tree.js;
 * tests/solver-explain-0370m66.test.cjs greps the sources and fails for a code without one, and for an entry that names no code.
 *   explain(code)              -> {code, known, kind, kindText, meaning, action}   (an unknown code is reported as unknown, never guessed)
 *   explainList(items)         -> the same for a list of codes or {code|id, message} objects, each code once, in the order given
 *   CODES                      -> the sorted list of the codes in the table
 * kind: refusal (no strategy is shown), warning (a strategy is shown with a caveat), error (something failed; nothing is shown),
 *       check (a quality check of analysis/quality.cjs), class (a result class), engine (the engine manager), store (the strategy store),
 *       service (the local analysis service), info (a note; nothing is wrong).
 * The texts explain what a code means and what the user can do. They never claim game-theory-optimal play and never give an accuracy
 * percentage: the analysis keeps gtoClaim false and accuracyVerified false. Nothing here is sent anywhere. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchSolverExplain66 = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KINDS = Object.freeze({ refusal: 'refusal (no strategy is shown)', warning: 'warning (shown with a caveat)', error: 'error (nothing is shown)', check: 'quality check',
    class: 'result class', engine: 'engine', store: 'strategy store', service: 'analysis service', info: 'note' });
  const RAISE = 'Raise the deal budget of the stage (Run: Budget ...) or use Compare to run it again at twice the budget.';
  const MORE_MEM = 'Give the run more memory (Run: Memory) if the computer has it, or choose a smaller decision.';
  const NOTHING = 'Nothing to do: it is shown so that you know.';
  const RETRY = 'Try again; if it repeats, keep the report (Export) and the service window text for the developers.';
  const ENGINES = 'See 7.1 Engines: choose another usable engine, or repair this one (ENGINES.cmd verify / install with its trust file).';
  const E = (kind, meaning, action) => Object.freeze({ kind, meaning, action });

  const TABLE = Object.freeze({
    // ---------------------------------------------------------------- result classes (src/solver-analysis-result.js, analysis/quality.cjs)
    'exact': E('class', 'Exact: the numbers come from an exact calculation of the model (a closed-form game or an exact best response).', NOTHING),
    'approximate': E('class', 'Approximate: a trained strategy; the required quality checks passed and no check failed, but some checks may be NOT RUN (seed, budget and value stability usually are: see the convergence summary). It is the solver\'s answer for its own model at this budget, not a verified optimum.', 'Read the convergence checks and the fallback figures before you rely on it.'),
    'approximate-abstracted': E('class', 'Approximate on an ABSTRACTED tree: a heads-up tree did not fit memory and was solved with fewer bet sizes or a lower raise cap (opt-in setting). Every mapping is listed; it is counted separately from exact-tree results.', 'Read the abstraction table (which sizes were removed). For an exact-tree answer give the heads-up solve more memory and switch the abstraction setting off.'),
    'precomputed': E('class', 'Precomputed: the strategy comes from a bundled chart, not from a calculation of this hand.', 'Check the chart label: a chart answers its own situation (stack, positions, payout).'),
    'insufficiently-trained': E('refusal', 'Insufficiently trained: the quality checks failed for this budget, so no recommendation is shown. Any figures are shown only as WITHHELD for inspection.', RAISE),
    'unsupported': E('refusal', 'Unsupported: the model cannot represent this hand or decision (the reason code says why).', 'Nothing in the settings changes it; the reason code names the missing feature.'),
    'error': E('error', 'Error: the analysis failed; no figures are shown.', RETRY),
    // ---------------------------------------------------------------- quality checks (analysis/quality.cjs CHECKS)
    'row-trained': E('check', 'Row trained: the hero hand has a stored strategy row at the decision that is not just the untrained uniform start.', 'If it fails: ' + RAISE),
    'visits': E('check', 'Visits: the training reached the hero decision (the node was visited while training).', 'If it fails: ' + RAISE),
    'seed-stability': E('check', 'Seed stability: the strategy is similar when the same decision is trained with different random seeds. One analysis has one seed, so it is NOT RUN here (the study tools run several seeds).', 'Run tools/convergence-0370m65.cjs or tools/stability-0370m66.cjs for several seeds.'),
    'budget-stability': E('check', 'Budget stability: the action frequencies change little when the budget is doubled (budgets B and 2B, same engine).', 'Use Compare: "Run A again at twice its budgets", then compare A and B.'),
    'ev-ci95': E('check', 'EV precision: the 95 % interval of every action EV is narrow enough (half width at most 2 % of the pot; the threshold is fixed and never loosened).', 'If it fails: more EV samples (Run: EV samples); the two-stage EV already runs a larger second EV when the engine allows it.'),
    'continuation-fallback': E('check', 'Continuation fallback: at most 25 % of an action\'s EV probability mass passed through situations with no trained strategy (where the uniform fallback was used). The threshold is fixed.', 'If it fails: ' + RAISE),
    'range-fallback': E('check', 'Range fallback: the ranges built for later streets used little of the uniform fallback.', 'If it fails: raise the budget of the earlier stages (preflop, flop ...).'),
    'hu-exploitability': E('check', 'Heads-up exploitability: how much a perfect opponent could win against the stored strategy, within the solved bet-size tree, as a share of the pot (at most 1 % to pass). It is a property of the solved tree, not of the real game.', 'If it fails: more DCFR iterations, or more memory so the exact tree fits.'),
    'multiway-deviation-gain': E('check', 'Multiway deviation gain: how much one player could gain by deviating, estimated by sampling. Not run by one analysis.', 'Run the study tools with --gain sampled.'),
    'value-stability': E('check', 'Value stability (reported, never a gate): the node value and the action EVs agree across at least 3 independent seeds (95 % prediction half width at most 2 % of the pot). In two-player zero-sum games these values are unique; for multiway it is stability, not accuracy.', 'Run tools/stability-0370m66.cjs for the decision (it is not run by one analysis).'),
    // ---------------------------------------------------------------- warnings of a result (src/solver-analysis-result.js WARNING_CODES)
    'node-not-visited': E('refusal', 'The training never reached the hero decision: there is no trained strategy for it.', RAISE),
    'row-missing': E('refusal', 'The hero hand has no stored strategy row at this decision.', RAISE),
    'key-not-found': E('refusal', 'The hero hand\'s abstraction key is not in the trained table.', RAISE),
    'reach-uses-uniform': E('warning', 'The hero\'s own earlier decisions in this hand had no trained strategy, so the hand\'s reach used the uniform fallback.', 'Raise the budget of the earlier stages.'),
    'influence-notable': E('warning', 'Between 5 % and 25 % of the EV probability mass passed through situations without a stored strategy (uniform fallback).', 'Read the fallback-by-action table; ' + RAISE),
    'influence-substantial': E('warning', '25 % or more of the EV probability mass passed through situations without a stored strategy: the EVs depend a lot on the uniform fallback.', RAISE),
    'fallback-share-high': E('warning', 'An action\'s EV relies on the uniform fallback for 25 % or more of its probability mass (the continuation-fallback threshold).', RAISE),
    'ev-not-run': E('info', 'Action EVs were not requested for this analysis.', 'Set EV samples above 0 to get EVs.'),
    'ev-incomplete': E('warning', 'The EV calculation did not complete; its numbers are not used.', 'Give the run more time (Run: Time limit) or fewer EV samples.'),
    'ev-unavailable': E('warning', 'The engine reported no EV for the hero hand.', RAISE),
    'rounded-size': E('info', 'An engine bet size is not whole chips; it is shown rounded to whole chips.', NOTHING),
    'not-in-tree': E('warning', 'A Workbench action is not part of the solved tree, so it has no frequency.', 'The tree has a fixed list of sizes; the missing action cannot be judged here.'),
    'identity-not-verified': E('warning', 'The solver program\'s identity (SHA-256 and build) was not verified.', ENGINES),
    'approximation': E('warning', 'APPROXIMATION: the answer belongs to a nearby situation (a chart), not to this exact hand. Every mapping is listed.', 'Read the mappings; a native calculation answers this hand itself.'),
    'chart-warning': E('info', 'A note of the precomputed chart.', 'Read the note.'),
    'model-assumption': E('info', 'An assumption of the translation into the engine model (for example the payout or the bet-size menu).', 'Read the assumption: the result holds only under it.'),
    'icm-context': E('info', 'The hand has a tournament payout, but this result is chip EV (no ICM).', 'Keep in mind that chip EV and tournament equity can differ near pay jumps.'),
    'cache-hit': E('info', 'The trained state came from the analysis cache (same spec and deals): nothing was trained again.', NOTHING),
    'threads-not-used': E('info', 'The engine trained on fewer threads than requested (the shared action stream trains on one thread).', 'Use Training streams "deal" to train on more threads.'),
    'range-fallback-override': E('warning', 'OVERRIDE: a range fallback above the threshold was accepted on request. The quality is not established.', 'Remove the override and raise the budgets of the earlier stages.'),
    'hero-floor': E('info', 'The hero hand had almost no weight in its range, so it was raised to a small floor so that the engine reports it.', 'The hero line is unlikely under the trained ranges; read the result with care.'),
    'frequencies-renormalised': E('info', 'The engine printed rounded frequencies; they were rescaled to sum to 1.', NOTHING),
    'size-not-in-tree': E('warning', 'A recorded bet size could not be added to the solved tree.', 'The decision cannot be judged at its exact size.'),
    'mw-route-for-heads-up': E('warning', 'A heads-up spot was solved with the multiway MCCFR route (labelled fallback) because the heads-up DCFR solver was not available or not chosen.', 'Choose "DCFR only" and an engine with the heads-up solver (5.36 or newer) for the exact heads-up route.'),
    'ev-second-run': E('info', 'Two-stage EV: the first EV was not precise enough, so an independent second EV with more samples was run; only the second run is judged (the runs are never pooled).', NOTHING),
    'ev-samples-capped': E('warning', 'Two-stage EV: the samples needed for the EV precision are above the engine maximum or the time budget; no second run was made and ev-ci95 stays FAIL.', 'Use an engine with a higher EV sample limit (5.37: 64,000,000) or allow more time.'),
    'ev-second-run-failed': E('warning', 'Two-stage EV: the second EV run failed; the first run is shown and its ev-ci95 FAIL stands.', RETRY),
    'ev-second-seed-shared': E('warning', 'Two-stage EV: no fully independent second seed was found; the second run shares some random streams with the first (recorded).', NOTHING),
    'abstracted-tree': E('warning', 'A heads-up stage did not fit memory and was solved on an explicitly abstracted tree (opt-in). Result class approximate-abstracted; every mapping is listed.', 'Read the abstraction table; give more memory for the exact tree.'),
    'hu-time-limit': E('info', 'The time limit of the heads-up DCFR solve was set from the measured time model (prediction x safety, between the floor and the ceiling).', NOTHING),
    'budget-reduced-table-limit': E('warning', 'The deal budget of a stage was reduced because the strategy table reached its memory limit.', MORE_MEM),
    'quality-check-failed': E('warning', 'A quality check failed, but the quality gate was set to "record": the result class was NOT changed.', 'Treat the result as insufficiently trained; ' + RAISE),
    'range-fallback': E('warning', 'A linked stage built a range partly from the uniform fallback (situations without a stored strategy).', 'Raise the budget of the earlier stages.'),
    // ---------------------------------------------------------------- refusals and errors of the analyzers (analysis/analyzer.cjs, linked-analyzer.cjs)
    'analysis-cancelled': E('error', 'The analysis was cancelled.', NOTHING),
    'analysis-timeout': E('error', 'The analysis time limit was reached before the result was complete.', 'Raise the time limit (Run: Time limit) or lower the budgets.'),
    'analyzer-closed': E('error', 'The analyzer was closed (the service is stopping).', 'Start the service again (RUN-SOLVER-ANALYSIS.cmd).'),
    'analyzer-error': E('error', 'An unexpected error inside the analyzer.', RETRY),
    'abstraction-mapping-failed': E('error', 'The abstracted tree would not keep every recorded action at its exact amount, so it was not used.', 'Give the heads-up solve more memory for the exact tree.'),
    'decision-validation-failed': E('error', 'The engine output failed the decision validation (an action or amount does not fit the recorded decision); it is not shown.', RETRY),
    'engine-action-illegal': E('error', 'The engine offered an action the recorded rules do not allow.', RETRY),
    'hu-memory-refused': E('refusal', 'The heads-up DCFR solve needs more memory than allowed; the engine refused before allocating. No smaller tree was substituted.', MORE_MEM + ' Or switch on the labelled abstraction setting.'),
    'invalid-action-index': E('error', 'The action index does not name a decision of the recorded hand.', 'Choose a decision point from the list.'),
    'translation-error': E('error', 'The offline translation check of the decision point failed with an unexpected error (src/solver-analysis-ui.js); nothing was sent to the engine.', RETRY),
    'not-validated': E('refusal', 'The result was not validated against the decision (it carries no validation block), so its numbers are not trusted.', 'Run the analysis again, or import a result file that carries its validation.'),
    'invalid-decision-point': E('refusal', 'The decision point cannot be rebuilt from the recorded hand.', 'Check the recorded hand (section 2); it may be incomplete.'),
    'invalid-record': E('error', 'The recorded hand is not valid.', 'Record or import the hand again.'),
    'invalid-request': E('error', 'A setting of the request is out of range or malformed (the message names it).', 'Correct the named setting.'),
    'line-not-covered': E('error', 'The linked stages do not cover every recorded action of the line.', RETRY),
    'no-decision': E('refusal', 'The recorded decision has no other player to act against in the tree.', NOTHING),
    'no-strategy-row': E('refusal', 'The hero hand has no stored strategy at this decision after the budget.', RAISE),
    'node-mismatch': E('error', 'The engine node is not the recorded decision (pot, price, board or line differ).', RETRY),
    'range-empty': E('refusal', 'A player\'s range has no weight left at this street under the trained strategy.', 'The recorded line is (almost) never played by the trained strategy; raise the earlier budgets.'),
    'range-propagation-failed': E('error', 'The ranges could not be carried from one stage to the next.', RETRY),
    'range-propagation-mismatch': E('error', 'A propagated range weight is inconsistent with the stored strategy.', RETRY),
    'ranges-failed': E('error', 'Reading the ranges from the engine failed.', RETRY),
    'ranges-node-mismatch': E('error', 'The ranges were read at another node than expected.', RETRY),
    'ranges-seat-missing': E('error', 'The engine returned no range for a seat.', RETRY),
    'ranges-shape': E('error', 'A range from the engine has the wrong number of hands.', RETRY),
    'result-invalid': E('error', 'The result failed the result-format and honesty validation; it is not shown.', RETRY),
    'solver-identity-error': E('error', 'Checking the solver program identity failed.', ENGINES),
    'state-cache-failed': E('error', 'The trained state could not be stored in the analysis cache.', 'Check the free disk space of the work folder.'),
    'strategy-invalid': E('error', 'The stored hero strategy row does not sum to 1.', RETRY),
    'strategy-not-trained': E('refusal', 'The stored strategy of the hero hand is exactly the uniform start: it was never trained.', RAISE),
    // ---------------------------------------------------------------- translation into the engine model (src/solver-translate-535.js / -536.js)
    'invalid-options': E('error', 'The translation options are malformed.', RETRY),
    'unsupported-players': E('refusal', 'Too many or too few players for the route (preflop: at most 8 live seats; postflop: at most 6).', 'Nothing in the settings changes it.'),
    'unsupported-street-root': E('refusal', 'The root street does not fit the decision (it is after the decision street, or the engine has only a preflop root).', 'Use an engine with postflop roots (5.36 or newer), or the preflop-rooted mode.'),
    'unsupported-limp-line': E('refusal', 'A limp on the line cannot be represented in the engine tree.', 'Nothing in the settings changes it.'),
    'unsupported-size': E('refusal', 'A recorded bet size cannot be put exactly into the tree.', 'Nothing in the settings changes it; no nearby size is substituted.'),
    'unsupported-payoff': E('refusal', 'The payout (bounty, satellite, ICM without context, ICM for cash, more than 16 players) is not supported.', 'Nothing in the settings changes it.'),
    'unsupported-cash-feature': E('refusal', 'A cash-game rule the engine cannot model (for example a straddle other than 2 bb).', 'Nothing in the settings changes it.'),
    'engine-rules-mismatch': E('refusal', 'The engine rules reach another player, street or amount than the recorded hand.', 'Nothing in the settings changes it.'),
    'unsupported-ante-side-pot': E('refusal', 'A big-blind-ante hand with a stack below the big blind plus the ante: the engine splits the ante differently.', 'Nothing in the settings changes it.'),
    'missing-ranges': E('error', 'A postflop root needs a range for every live seat.', RETRY),
    'invalid-ranges': E('refusal', 'A range is malformed or has no weight on this board.', 'Raise the budgets of the earlier stages.'),
    'unsupported-dead-money': E('refusal', 'More folded wagers than the engine takes (folded plus live players above 8).', 'Nothing in the settings changes it.'),
    'engine-feature-missing': E('refusal', 'The engine lacks a feature this route or option needs (for example the heads-up DCFR solver, or the EV policy averageThenCurrent).', 'Choose a newer engine in 7.1 Engines (the route list shows which engine can run what). The feature is never emulated silently.'),
    'invalid-route': E('error', 'The requested route does not fit the decision.', 'Use the default route.'),
    // ---------------------------------------------------------------- decision validation (src/decision-validator.js)
    'invalid-result': E('error', 'Validation: the result is not an object.', RETRY),
    'actions-missing': E('error', 'Validation: the result lists no actions.', RETRY),
    'action-malformed': E('error', 'Validation: an action has no id or kind.', RETRY),
    'unknown-kind': E('error', 'Validation: an action kind is not fold, check, call, raise or all-in.', RETRY),
    'id-mismatch': E('error', 'Validation: an action id does not match its kind and amount.', RETRY),
    'duplicate-action': E('error', 'Validation: the same action is listed twice.', RETRY),
    'illegal-fold': E('error', 'Validation: a fold the decision does not offer.', RETRY),
    'fold-when-check-free': E('error', 'Validation: a fold although checking is free.', RETRY),
    'illegal-check': E('error', 'Validation: a check facing a bet.', RETRY),
    'illegal-call': E('error', 'Validation: a call with nothing to call.', RETRY),
    'call-amount': E('error', 'Validation: the call does not put in the call amount.', RETRY),
    'raise-not-allowed': E('error', 'Validation: a raise although raising is not open.', RETRY),
    'raise-below-min': E('error', 'Validation: a raise below the minimum that is not all-in.', RETRY),
    'raise-above-max': E('error', 'Validation: a raise above the hero\'s stack.', RETRY),
    'all-in-amount': E('error', 'Validation: the all-in amount is not the hero\'s whole stack.', RETRY),
    'non-integer-chips': E('error', 'Validation: an amount is not whole chips.', RETRY),
    'bb-mismatch': E('error', 'Validation: an amount in big blinds does not match its amount in chips.', RETRY),
    'amount-mismatch': E('error', 'Validation: a fold or check changes the wager.', RETRY),
    'legal-flag-mismatch': E('error', 'Validation: an action\'s legal flag disagrees with the rules.', RETRY),
    'frequency-missing': E('error', 'Validation: a frequency is missing.', RETRY),
    'frequency-not-finite': E('error', 'Validation: a frequency is not a number.', RETRY),
    'frequency-out-of-range': E('error', 'Validation: a frequency is outside 0..1.', RETRY),
    'frequency-sum': E('error', 'Validation: the frequencies do not sum to 1.', RETRY),
    'ev-not-finite': E('error', 'Validation: an EV is not a finite number.', RETRY),
    'stderr-invalid': E('error', 'Validation: an EV standard error is invalid.', RETRY),
    'bet-sizes-invalid': E('error', 'Validation: the bet-size list is malformed.', RETRY),
    'bet-size-illegal': E('error', 'Validation: a bet size is not a legal raise.', RETRY),
    'bet-sizes-mismatch': E('error', 'Validation: the bet sizes are not the raise sizes of the actions.', RETRY),
    'node-missing': E('error', 'Validation: the result has no node.', RETRY),
    'node-street': E('error', 'Validation: the node is on another street.', RETRY),
    'node-pot': E('error', 'Validation: the node pot differs from the recorded decision.', RETRY),
    'node-price': E('error', 'Validation: the price to call differs from the recorded decision.', RETRY),
    'node-hero-stack': E('error', 'Validation: the hero stack differs from the recorded decision.', RETRY),
    'node-board': E('error', 'Validation: the board differs from the recorded decision.', RETRY),
    'node-history-length': E('error', 'Validation: the node history has another length than the recorded line.', RETRY),
    'node-history-index': E('error', 'Validation: the node history names recorded actions out of order.', RETRY),
    'node-line-mismatch': E('error', 'Validation: the node does not match the recorded line.', RETRY),
    'source-missing': E('error', 'Validation: the result has no source.', RETRY),
    'source-kind-unknown': E('error', 'Validation: the source kind is unknown.', RETRY),
    'source-label-missing': E('error', 'Validation: the source has no label.', RETRY),
    'gto-claim': E('error', 'Validation: the result claims game-theory-optimal play, which this Workbench never does; it is refused.', RETRY),
    // ---------------------------------------------------------------- precomputed charts (analysis/chart-source.cjs)
    'no-exact-precomputed-strategy': E('refusal', 'No bundled chart answers exactly this situation.', 'Use the native calculation, or allow a labelled approximation.'),
    'chart-file-hash-mismatch': E('error', 'A bundled chart file does not match its recorded SHA-256 (damaged or changed).', 'Extract the Workbench again from its release ZIP.'),
    'chart-file-missing': E('error', 'A bundled chart file is missing.', 'Extract the Workbench again from its release ZIP.'),
    'chart-identity-mismatch': E('error', 'A chart file is not the recorded chart.', 'Extract the Workbench again from its release ZIP.'),
    'chart-load-failed': E('error', 'A chart file could not be loaded.', 'Extract the Workbench again from its release ZIP.'),
    'approximation-not-allowed': E('refusal', 'Only a nearby chart situation exists, and approximations were not allowed.', 'Allow the labelled approximation, or use the native calculation.'),
    'no-approximation': E('refusal', 'No chart situation is near enough for an approximation.', 'Use the native calculation.'),
    'unknown-chart-library': E('error', 'The chart library named is not bundled.', 'Choose a bundled chart library.'),
    'chart-lookup-error': E('error', 'The chart lookup failed.', RETRY),
    // ---------------------------------------------------------------- the engine manager of the analysis service
    'engine-untrusted': E('engine', 'The engine is not in the trust store: its manifest SHA-256 is not listed, so it is never run.', 'Install it with ENGINES.cmd install and the release\'s own trust file.'),
    'engine-file-mismatch': E('engine', 'A file of the engine folder does not match its manifest (size or SHA-256): changed or damaged.', 'Install the engine again from its release archive.'),
    'engine-build-mismatch': E('engine', 'The program reports another build than its manifest.', 'Install the engine again from its release archive.'),
    'engine-api-incompatible': E('engine', 'The program speaks another Solver API version than this Workbench.', 'Use an engine of a supported version.'),
    'engine-not-runnable': E('engine', 'The program does not run on this computer, crashed or did not answer in time.', 'Check that it is the program for this system; try ENGINES.cmd verify.'),
    'engine-platform-mismatch': E('engine', 'The engine is built for another system (for example Windows on Linux).', 'Install the engine for this system.'),
    'engine-duplicate': E('engine', 'Two engine folders claim the same engine id.', 'Remove one of the folders.'),
    'engine-unknown': E('engine', 'No engine with this id is installed.', 'Refresh the engine list and choose a listed engine.'),
    'engine-none-usable': E('engine', 'No installed engine passed the checks.', ENGINES),
    'engine-selected-rejected': E('engine', 'The selected engine failed its checks. It is NOT replaced by another engine silently.', 'Select another engine or roll back (7.1 Engines).'),
    'engine-no-previous': E('engine', 'There is no previous engine to roll back to.', 'Select an engine instead.'),
    'engine-data-dir-refused': E('engine', 'The Workbench data folder is not usable (inside the application folder, or not writable).', 'Set EIGHTMAX_WB_DATA to a writable folder outside the application.'),
    'engine-selection-write-failed': E('engine', 'The engine selection could not be saved in the data folder.', 'Check that the data folder is writable.'),
    'engine-not-selectable': E('engine', 'This engine cannot be selected (rejected or not installed).', ENGINES),
    'engine-already-installed': E('engine', 'An engine with this id is already installed.', 'Nothing to do, or remove the old folder first.'),
    'engine-install-failed': E('engine', 'Installing the engine failed; everything was undone.', 'Read the message; check the trust file and the folder.'),
    // Windows sharing errors named in an install message (0.37.0 Milestone 6.6, release CI r4): the install retried the folder rename before giving up
    'EPERM': E('engine', 'Windows refused to rename the engine folder: a file in it was still in use (often the virus scanner checking the program just copied). The install tried again for about 6 seconds and then undid everything.', 'Wait a minute and install again; if it keeps failing, close programs that may use the folder.'),
    'EACCES': E('engine', 'Windows denied access to the engine folder while renaming it (a file still in use, or no permission). The install tried again for about 6 seconds and then undid everything.', 'Wait a minute and install again; check that the data folder is writable.'),
    'EBUSY': E('engine', 'Windows reported the engine folder busy while renaming it (a file still in use). The install tried again for about 6 seconds and then undid everything.', 'Wait a minute and install again.'),
    'engine-trust-file-invalid': E('engine', 'The trust file given for the install is invalid.', 'Use the trust-addition file that came with the engine release.'),
    'engine-bad-request': E('engine', 'The engine request is malformed.', RETRY),
    'engine-list-failed': E('engine', 'The engine list could not be made.', RETRY),
    'engines-not-configured': E('service', 'The service runs without the engine manager (5.35 choice of RUN-SOLVER-ANALYSIS.cmd), so engines, runs and the store are not available.', 'Start RUN-SOLVER-ANALYSIS.cmd without the 5.35 choice.'),
    // ---------------------------------------------------------------- solver program identity (analysis/solver-identity.cjs)
    'identity-record-missing': E('error', 'The record of the bundled solver identity is missing.', 'Extract the Workbench again from its release ZIP.'),
    'identity-record-mismatch': E('error', 'The record of the bundled solver identity does not match.', 'Extract the Workbench again from its release ZIP.'),
    'solver-not-available': E('error', 'No solver program is available.', ENGINES),
    'solver-program-missing': E('error', 'The solver program file is missing.', 'Extract the Workbench again from its release ZIP.'),
    'solver-sha256-mismatch': E('error', 'The solver program does not have its recorded SHA-256 (changed or damaged).', 'Extract the Workbench again from its release ZIP.'),
    'solver-build-mismatch': E('error', 'The solver program reports another build than recorded.', 'Extract the Workbench again from its release ZIP.'),
    'solver-not-runnable-here': E('error', 'The solver program does not run on this system.', 'Use the engine for this system.'),
    'bundled-file-mismatch': E('error', 'A bundled file differs from its recorded SHA-256.', 'Extract the Workbench again from its release ZIP.'),
    // ---------------------------------------------------------------- the solver process (analysis/mwcli-bridge.cjs)
    'solver-timeout': E('error', 'The solver did not finish within its time limit and was stopped (its process tree was killed).', 'Raise the time limit, or lower the budget / iterations.'),
    'solver-cancelled': E('error', 'The solver run was cancelled.', NOTHING),
    'solver-output-too-large': E('error', 'The solver printed more output than allowed.', RETRY),
    'solver-crashed': E('error', 'The solver program crashed.', RETRY),
    'solver-output-corrupt': E('error', 'The solver output could not be read.', RETRY),
    'solver-refused': E('error', 'The solver refused the request (for example its memory guard).', 'Read the message; often: more memory or a smaller budget.'),
    'solver-usage-error': E('error', 'The solver did not accept its command line.', RETRY),
    'solver-checkpoint-unreadable': E('error', 'The solver could not read a saved state.', 'The stored state may be damaged: verify the strategy database.'),
    'solver-save-failed': E('error', 'The solver could not save its state.', 'Check the free disk space of the work folder.'),
    'solver-spawn-failed': E('error', 'The solver program could not be started.', ENGINES),
    'solver-program-invalid': E('error', 'The solver program path is not a valid program.', ENGINES),
    'solver-limits-refused': E('error', 'A limit (threads, memory, deals, time) is outside the allowed range.', 'Correct the setting named in the message.'),
    'solver-busy': E('error', 'The solver is already running another job.', 'Wait for it to end.'),
    'solver-workdir-refused': E('error', 'The work folder is not usable (inside the application folder, or not writable).', 'Use a writable work folder outside the application.'),
    'solver-bad-request': E('error', 'The solver request is malformed.', RETRY),
    'solver-training-incomplete': E('error', 'The training ended before reaching its deal budget.', 'Raise the time limit or the memory.'),
    'solver-bridge-error': E('error', 'An unexpected error while running the solver.', RETRY),
    'ok': E('info', 'The solver run ended normally.', NOTHING),
    'file-unreadable': E('error', 'A solver output file could not be read.', RETRY),
    // ---------------------------------------------------------------- strategy store (the persistent store of the analysis service)
    'cache-corrupt': E('store', 'A stored state failed its SHA-256 check (damaged): it was removed (unless in use) and is never trusted.', 'Nothing to do: it is trained again when needed.'),
    'cache-incompatible': E('store', 'A stored state was made by an engine build whose results this engine cannot reuse.', 'Use the engine that made it, or prune incompatible entries.'),
    'cache-miss': E('store', 'No stored state for this key.', NOTHING),
    'cache-conflict': E('store', 'The store already holds another state for this key (a training that is not reproducible).', 'Keep the report for the developers.'),
    'cache-in-use': E('store', 'The entry is in use by a running job and is not changed now.', 'Wait for the job to end.'),
    'cache-engine-unverified': E('store', 'Only states of an engine with a verified identity are stored.', ENGINES),
    'cache-deals-mismatch': E('store', 'The deals are not a multiple of the batch size.', 'Correct the deals.'),
    'cache-mixed-builds': E('store', 'The state was trained in part by an engine build whose results this engine cannot reuse (its training history names that build): it is not stored or reused.', 'Continue it with an engine that lists every build of its history in resultCompatibleWith, or train it again.'),
    'same-state': E('info', 'Compare: the two stored states are byte-identical (same state SHA-256).', NOTHING),
    'a-is-intermediate-of-b': E('info', 'Compare: state A is a recorded intermediate state of B (B continued the training of A with more deals).', NOTHING),
    'b-is-intermediate-of-a': E('info', 'Compare: state B is a recorded intermediate state of A (A continued the training of B with more deals).', NOTHING),
    'store-bad-request': E('store', 'The store request is malformed (for example a key that is not 64 hex digits, or a relative path).', 'Correct the named field.'),
    'store-data-dir-refused': E('store', 'The data folder for the store is not usable.', 'Set EIGHTMAX_WB_DATA to a writable folder outside the application.'),
    'store-io-error': E('store', 'Reading or writing the store failed.', 'Check the disk space and the folder permissions.'),
    'store-locked': E('store', 'Another process holds the store index lock.', 'Wait a moment and try again.'),
    'store-invalid': E('store', 'The store folder has another format.', 'Use another data folder, or move the old store away.'),
    'bundle-invalid': E('store', 'The strategy bundle failed its checks (manifest, a file hash, an extra file, a key or a state hash); nothing was imported.', 'Export the bundle again from its source.'),
    'bundle-exists': E('store', 'An export bundle with this name exists already.', 'Choose another name.'),
    // ---------------------------------------------------------------- checkpointed trainings (the training runner of the analysis service)
    'run-bad-request': E('error', 'The training run request is malformed.', RETRY),
    'run-unknown': E('error', 'No such training run.', NOTHING),
    'run-active': E('error', 'The training run is active already.', 'Wait for it to end.'),
    'run-not-resumable': E('error', 'The training run cannot be resumed (no complete checkpoint).', 'Start the run again.'),
    'run-checkpoint-corrupt': E('error', 'A run checkpoint failed its SHA-256 check; partial files are never trusted.', 'Start the run again.'),
    'run-deals-mismatch': E('error', 'The checkpoint has another deal count than the run expects.', 'Start the run again.'),
    'run-store-failed': E('error', 'The finished training could not be stored.', 'Check the disk space of the data folder.'),
    'run-engine-incompatible': E('error', 'The checkpoint was made by an engine build this engine cannot continue.', 'Resume with the engine that made it, or start again.'),
    'run-io-error': E('error', 'Reading or writing the training run failed.', 'Check the disk space and the folder permissions.'),
    'run-failed': E('error', 'The training run failed.', RETRY),
    // ---------------------------------------------------------------- the analysis service (analysis/service.cjs, service-0370m65.cjs)
    'busy': E('service', 'Another analysis, a hardware probe or a store change is running: one engine run at a time.', 'Wait for it to end (or cancel it), then try again.'),
    'job-paused': E('info', 'The job is paused at a chunk boundary; its checkpoint is kept.', 'Press Resume to continue.'),
    'job-cancelled': E('info', 'The job was cancelled; its partial run was removed.', NOTHING),
    'job-pause': E('info', 'The job is stopping for a pause (an internal step of the store lookup; the job then shows paused).', 'Press Resume to continue.'),
    'job-cancel': E('info', 'The job is stopping because it was cancelled (an internal step of the store lookup).', NOTHING),
    'job-finished': E('service', 'The job has already ended.', NOTHING),
    'job-not-paused': E('service', 'The job is not paused, so it cannot be resumed.', NOTHING),
    'job-not-running': E('service', 'The job is not running, so it cannot be paused.', NOTHING),
    'no-result': E('service', 'The job has no result yet.', 'Wait for the job to end.'),
    'unknown-run': E('service', 'No run with this id (finished runs are kept for this session only).', NOTHING),
    'unknown-result': E('service', 'No saved result with this id.', 'Load the store contents again.'),
    'unknown-job': E('service', 'No analysis job with this id.', NOTHING),
    'save-failed': E('service', 'The result could not be saved.', 'Check that the data folder is writable.'),
    'workdir-failed': E('service', 'The job folder could not be created.', 'Check the disk space of the work folder.'),
    'service-error': E('service', 'An unexpected error in the analysis service.', RETRY),
    'method-not-allowed': E('service', 'The request used a method the service does not answer.', RETRY),
    'not-found': E('service', 'The service has no such path.', RETRY),
    'limits-refused': E('service', 'A setting is above the service maximum.', 'Lower the setting (the maximum is shown in the run section).'),
    'host-refused': E('service', 'The request did not come to the local address of the service.', 'Open the panel from the address the service window shows.'),
    'origin-refused': E('service', 'The request came from another web page; the service answers only its own page.', 'Open the panel from the address the service window shows.'),
    'token-refused': E('service', 'The page token is missing or wrong (an old page).', 'Reload the page from the service address.'),
    'body-too-large': E('service', 'The request is too large.', 'Import fewer hands at once.'),
    'body-unreadable': E('service', 'The request could not be read.', RETRY),
    'invalid-json': E('service', 'The request is not valid JSON.', RETRY),
    'invalid-port': E('service', 'The port number is not valid.', 'Use a port between 1024 and 65535.'),
    'listen-failed': E('service', 'The service could not open its port.', 'Use another port.'),
    'port-in-use': E('service', 'The port is used by another program.', 'Use another port, or close the other program.'),
    'page-missing': E('service', 'START.html could not be read.', 'Extract the Workbench again from its release ZIP.'),
    // the panel's own request function (src/solver-analysis-ui-0370m65.js)
    'no-service': E('service', 'The page was opened without the local analysis service.', 'Start RUN-SOLVER-ANALYSIS.cmd and open the address it shows.'),
    'no-answer': E('service', 'The local analysis service did not answer.', 'Check that the service window is still open.'),
    'no-json': E('service', 'The service answer was not JSON.', RETRY),
  });
  const CODES = Object.freeze(Object.keys(TABLE).sort());
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  /** The explanation of one code. An unknown code is reported as such (known false), never guessed. */
  function explain(code) {
    const c = String(code === undefined || code === null ? '' : code), e = Object.prototype.hasOwnProperty.call(TABLE, c) ? TABLE[c] : null;
    if (!e) return { code: c, known: false, kind: 'unknown', kindText: 'unknown code', meaning: 'No plain-language explanation is recorded for this code.', action: 'Read the message next to the code.' };
    return { code: c, known: true, kind: e.kind, kindText: KINDS[e.kind], meaning: e.meaning, action: e.action };
  }
  /** Explanations of a list of codes or {code|id, message} objects, each code once, in the order given (a message is kept). */
  function explainList(items) {
    const out = [], seen = new Set();
    for (const it of Array.isArray(items) ? items : []) {
      const code = isObj(it) ? (it.code !== undefined ? it.code : it.id) : it;
      if (code === undefined || code === null || code === '' || seen.has(String(code))) continue;
      seen.add(String(code)); out.push(Object.assign(explain(code), isObj(it) && it.message ? { message: String(it.message) } : {}));
    }
    return out;
  }
  return Object.freeze({ VERSION: 1, KINDS, TABLE, CODES, explain, explainList });
});
