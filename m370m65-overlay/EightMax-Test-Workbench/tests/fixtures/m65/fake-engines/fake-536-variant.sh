#!/bin/sh
# EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE - a FAKE engine, not a solver (tests/engine-manager-0370m65.test.cjs).
# One program, several behaviours: the variant is the first line of variant.txt next to the program (listed in its manifest).
#   full           a good fake 5.36 that also answers --hardware and --ranges (fixed JSON; --ranges reports its argument count)
#   caps-build     --capabilities names build 536fbad000000002, not the --build-id build      (expected: engine-api-incompatible)
#   caps-platform  --capabilities names platform windows-arm64                              (expected: engine-api-incompatible)
#   caps-no-verbs  --capabilities does not list --capabilities and --build-id                (expected: engine-api-incompatible)
#   caps-huge      --capabilities prints 2,000,000 bytes                                    (expected: engine-not-runnable, too much output)
V=full
D=$(dirname "$0")
if [ -f "$D/variant.txt" ]; then read -r V < "$D/variant.txt"; fi
B=536fa4e000000001; P=linux-x64; VERBS='"train","--node","--ev","--gain","--ranges","--hardware","--capabilities","--build-id","--state-info"'
case "$V" in
  caps-build) B=536fbad000000002 ;;
  caps-platform) P=windows-arm64 ;;
  caps-no-verbs) VERBS='"train","--node","--ev","--gain","--ranges","--hardware","--state-info"' ;;
esac
case "$1" in
  --build-id) echo 'EightMaxBuild=536fa4e000000001' ;;
  --capabilities)
    if [ "$V" = caps-huge ]; then head -c 2000000 /dev/zero | tr '\000' 'x'; exit 0; fi
    echo '{"format":"eightmax-solver-capabilities","apiVersion":"1.0.0","engine":"EightMax","version":"5.36","build":"'"$B"'","platform":"'"$P"'","resultCompatibleWith":["2e68f567199245a4"],"protocols":{"spec":[1,3,4,5]},"verbs":['"$VERBS"'],"features":{"preflopRoot":true,"postflopRoot":true,"weightedRanges":true,"maxSeats":8,"actionStreams":["shared","deal"],"trainingStreams":["default","philox64"],"reservedTables":true,"rangesVerb":true,"hardwareVerb":true},"limits":{"maxDealsDefaultStream":10000000,"memoryMiBMax":65536}}' ;;
  --hardware) echo '{"format":"eightmax-hardware","logicalProcessors":4,"physicalMemoryMiB":16000,"availableMemoryMiB":8000,"recommended":{"threadsShared":1,"threadsDeal":4,"batchDeals":8,"memoryMiB":4000},"basis":"fake engine fixture"}' ;;
  --ranges) echo '{"format":"eightmax-ranges","node":{"kind":"decision","street":"river","stateId":3,"actor":1},"seats":[{"seat":0,"total":3,"mass":0.75,"uniformMass":0.25,"blockedCount":1,"reach":[0.5,0.25,0],"usesUniform":[1]},{"seat":1,"total":2,"mass":1,"uniformMass":0,"blockedCount":0,"reach":[0.5,0.5],"usesUniform":[]}],"fakeArgc":'"$#"'}' ;;
  *) echo "usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]" >&2; exit 2 ;;
esac
