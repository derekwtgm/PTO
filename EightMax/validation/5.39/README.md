# EightMax 5.39 • Live solver validation

The native build keeps --live538 for compatibility and adds --live539. Use the Windows Workbench release for the complete controller, test target and process isolation. Workbench uses the 5.39 executable only for live-mode decisions. The offline engine list still defaults to 5.38.

## Decision model

The actor sees only the acting hand, exposed board, public contributions, folded flags and stacks. A legal full raise-to lower bound is supplied by the game, or zero when raising is closed. Candidates are check/call, fold facing a bet, and distinct legal raises at minimum, approximately one third pot, half pot, pot and effective cap. The pot size includes the cost of calling. Short all-ins are considered when allowed. A player facing a prior raise can re-raise on that player's new turn. A full sequence of future raises is not searched inside one decision.

Each opponent gets a four-class prior. Premium is TT+ or AQ/AK, followed by other pairs, remaining suited hands and remaining offsuit hands. The weights apply per combination. With uniform weights the prior is uniform over possible cards. The weighted joint sampler rejects whole colliding deals including shared cards, then completes the board without replacement. Card-blocked ranges and persistently infeasible joint samples fail closed. Folds to a raise use a deterministic heuristic based on price and visible strength when enabled. Calling and checking down otherwise remains a simplified continuation. No fitted opponent histories or future betting rounds are inferred.

All alternatives share each sampled deal. The random stream is independent of the request ID. Heads-up river decisions enumerate all eligible opposing combinations. Other decisions draw 16,384 deals and extend to 32,768 when the top two estimates differ by at most 2.5 paired standard errors plus a tolerance of one chip or 0.02% of first prize. This is a sampling rule, not a guarantee of strategy quality.

Chip values are net of further investment. Side pots are resolved by layer with fractional ties. ICM uses post-settlement stacks and a subset recursion for the probability of each finishing position. Same-hand eliminations are ordered by initial stack and equal stacks split the relevant prizes. This models one table, with no bounty, field beyond eight seats or future-game simulation. Costs increase with the number of actors, possible raises and distinct ICM outcomes.

## Reproduction

- The build inputs and pinned hashes are recorded in the Workbench release report. The solver workflow is .github/workflows/solver539.yml.
- From EightMax/validation/5.39 run python3 check-icm.py. It builds a small test driver against the production ICM helper and compares with ordered permutations for field sizes 2 through 8 and simultaneous eliminations.
- Run g++ -std=c++20 -O2 -I../../source/native check-pots.cpp -o check-pots and then ./check-pots. The independent reference distributes chips at one-chip heights, including unmatched chips, ties and folded contributions.
- benchmark.cjs is the exact Workbench benchmark. Run it as m69/benchmark.cjs from the extracted Windows Workbench directory with its bundled runtime/node/node.exe. Create ../../proof first. It uses the packaged JavaScript evaluator as a separate 7-card ranking reference and the two pinned Windows executables for the comparison.
- The included benchmark.json contains the measured native outputs and independent references. The four eight-player scenarios are synthetic timing probes. The heads-up comparison concerns continue EV only. Neither benchmark measures full-game exploitability.
