#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/linked-analysis-0370m65.test.cjs).
# A 5.36 that lists capabilities.huSolver and answers the heads-up verbs --hu-estimate / --hu-solve / --hu-node / --hu-check64 with
# outputs recorded in tests/fixtures/m65/hu-fake/ (see its README). It accepts only the recorded cfg and node request (cmp) and
# refuses every other verb (usage, exit 2).
D=$(dirname "$0")/../hu-fake
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000001' ;;
  --capabilities) echo '{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0","engine":"EightMax","version":"5.36","build":"536fa4e000000001","platform":"linux-x64","resultCompatibleWith":["2e68f567199245a4"],"protocols":{"spec":[1,3,4,5]},"verbs":["train","--node","--ev","--ranges","--capabilities","--build-id","--hu-estimate","--hu-solve","--hu-node","--hu-check64"],"huSolver":{"verbs":["--hu-estimate","--hu-solve","--hu-node","--hu-check64"],"cores":["gen"],"maxIter":49000,"rangeWeights":true},"features":{"preflopRoot":true,"postflopRoot":true,"weightedRanges":true,"maxSeats":8,"rangesVerb":true},"limits":{"maxSizesPerList":5,"maxCap":8,"maxActionsPerNode":8,"memoryMiBMax":65536}}' ;;
  --hu-estimate) cmp -s "$2" "$D/cfg.json" || { echo "fake-hu: not the recorded cfg" >&2; exit 1; }; cat "$D/hu-estimate.out" ;;
  --hu-solve) cmp -s "$2" "$D/cfg.json" || { echo "fake-hu: not the recorded cfg" >&2; exit 1; }; printf 'FAKE-HUSOL recorded fixture\n' > "$3"; cat "$D/hu-solve.out" ;;
  --hu-check64) cat "$D/hu-check64.out" ;;
  --hu-node) cmp -s "$3" "$D/req.json" || { echo "fake-hu: not the recorded node request" >&2; exit 1; }; cat "$D/hu-node.out" ;;
  *) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
esac
