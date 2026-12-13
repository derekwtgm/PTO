#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/engine-manager-0370m65.test.cjs).
# Good fake 5.36: answers --build-id and --capabilities (Solver API 1.0, design 2.2 item 1); refuses every other verb (usage, exit 2).
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000001' ;;
  --capabilities) echo '{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0","engine":"EightMax","version":"5.36","build":"536fa4e000000001","platform":"linux-x64","resultCompatibleWith":["2e68f567199245a4"],"protocols":{"spec":[1,3,4,5]},"verbs":["train","--node","--ev","--gain","--ranges","--hardware","--capabilities","--build-id","--state-info","--verify","--compress","--decompress","--cuda-info","--opencl-info","--equity","--offtree"],"features":{"preflopRoot":true,"postflopRoot":true,"weightedRanges":true,"maxSeats":8,"actionStreams":["shared","deal"],"trainingStreams":["default","philox64"],"abstractions":["exact","compact","detailed","ranked"],"gainMethods":["exact","sampled","restricted","exact-hu"],"evMethods":["auto","exact","sampled"],"reservedTables":true,"rangesVerb":true,"hardwareVerb":true,"icmMaxPlayers":16,"cash":{"model":"cash-5.20-v1","straddleBB":[2]},"gpu":{"cuda":"equity-and-best-response","opencl":"equity-and-best-response","training":false}},"limits":{"maxSizesPerList":5,"maxCap":8,"maxActionsPerNode":8,"maxDealsDefaultStream":10000000,"memoryMiBMax":65536}}' ;;
  *) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
esac
