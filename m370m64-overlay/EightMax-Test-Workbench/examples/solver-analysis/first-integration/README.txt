EightMax Test Workbench 0.37.0 Milestone 6.4 - FIRST INTEGRATION TEST: committed expectations
===========================================================================================

Decision: examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl, hand 1, before action 7.
8-max tournament, 25 bb stacks (2,500 chips), SB 50 / BB 100, individual ante 10, button seat 0. UTG, UTG+1, MP, HJ fold,
CO raises to 250 (2.5 bb), BTN and SB fold. Hero: BB (seat 2) with 5d 5h, pot 480, to call 150, raise 400..2490.
The same table with a 2.0 bb open (first-integration-bb-vs-co-open-2.0.jsonl) checks the precomputed chart path.

Produced by:  node tools/first-integration-0370m64.cjs --out DIR --update-expected
  (500,000 deals, threads 2 requested - the shared stream trains on one thread -, memory 2048 MiB, training seed 1899539349,
   EV seed 7, 20,000 EV samples, EV method auto)
  with the Linux build of the EightMax 5.35 source (mwcli SHA-256 28c32ebe60e17a069703a3502ea8eb2b56022e5b7c9e30ac14907d0651666e58,
  build 2e68f567199245a4).

Files
  standalone-spec.json            the study spec written by the independent Python reference tools/standalone-spec-0370m64.py
  standalone-node-request.json    its --node request (the hero hand 5d5h = range index 585 at path [2,0,0])
  standalone-ev-request.json      the --ev request (identical bytes to the Workbench's EV request)
  standalone-python-summary.json  the Python reference's own expectation of the engine node (pot, price, stacks, actions)
  expected-node-output.json       mwcli --node output, raw bytes (deterministic: the same bytes on every run of the same program)
  expected-ev-output.json         mwcli --ev output, raw bytes (contains run times; the EV numbers are compared as evBits)
  expected-sha256.txt             deals, trained state SHA-256, node output SHA-256 (LF, and nodecrlf: CRLF), EV bits, program SHA-256 (read by
                                  STANDALONE-SOLVER-CHECK.cmd). The state file itself (437,177,588 bytes) is not committed.
  expected.json                   all hashes, hero numbers, quality and training figures of that run
  comparison.json / comparison.md the Workbench-vs-standalone comparison of that run (facts, hashes, outputs, differences)
  workbench-result.json           the Workbench analysis result (native calculation) of the decision
  precomputed-2.0-result.json     the Workbench result for the 2.0 bb open (exact precomputed strategy, EightMax 5.35 chart 5.18)
  chart-refusal-2.5-result.json   the 2.5 bb open asked of the charts only: unsupported, with the reason
  approximation-2.5-result.json   the 2.5 bb open with approximation allowed: labelled APPROXIMATION, mapped to legal actions

Reproduce
  Windows, the solver alone (no Workbench code, no Node.js):   STANDALONE-SOLVER-CHECK.cmd
  The whole comparison (Workbench and standalone):              RUN-SOLVER-ANALYSIS.cmd first-test
  Linux/CI:  EIGHTMAX_M64_MWCLI=<Linux mwcli> node tools/first-integration-0370m64.cjs --out <folder outside the app>
  Re-verify the saved results (replay, legality, hashes):       node tools/solver-analysis-0370m64.cjs verify-examples
Windows: in the Windows CI round 6 (recorded in the Milestone 6.4 follow-up notes, not run in this folder's own tests) the
release program mwcli.exe gave the same trained state f69a794b..., the same EV bits and the same node output apart from the line
ending: mwcli.exe writes the node JSON with CRLF (SHA-256 b32c6963c711fe87cc5af49864ab6b1f4bde60062305501ebef8cfbb63683952, the
'nodecrlf' line of expected-sha256.txt), the Linux build with LF (3bec7cce..., the committed file). STANDALONE-SOLVER-CHECK.cmd and
the first integration tool accept either and report which. Its native 100,000-deal hero answer 5d5h [0.0917, 0.1723, 0.2075,
0.5285] was the same as the Linux one.
The EV output (expected-ev-output.json) is compared without its run times and work counters, and with one more rule: mwcli
computes its inference statistics (hands[].multipleComparisons and hands[].bounded: p-values, critical values, simultaneous
intervals) through erfc, pow, log, sin and cos of the C library, which can differ in the last binary place on another CPU or C
library. In the Windows and Linux development round 7 the same Linux program printed one Holm-adjusted p-value as 0.006107846109778493
on a GitHub runner instead of ...494 here, with every EV bit identical. Inside those two fields ONLY, a number may differ by at most
1e-12 relative, and the first integration result lists each such value; every EV, EV bit, strategy and count must still be identical.
The threads: the committed run requested threads 2; the default shared action stream trains on ONE thread (mwcli reports
threadsUsed 1), the threads go to the EV calculation.
The 500,000-deal answer is one budget-dependent sample of the engine's own model, not a recommendation: the most frequent action
(raise to 7.5) and the action with the best EV (call, 0.573 +- 0.084 bb against 0.539 +- 0.149 bb) differ within the noise, the
call EV leaned 46.6 % on the uniform fallback policy (influence substantial), and the chart answer for the 2.0 bb open (call 100 %)
is very different. Other budgets give other samples.
The numbers are the solver's results for its own model at this budget; the EV report says that a substantial share of the
evaluation used the uniform fallback policy. No claim of game-theory-optimal play; accuracy not verified.
