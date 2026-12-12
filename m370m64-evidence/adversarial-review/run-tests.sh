#!/bin/bash
export EIGHTMAX_M64_MWCLI=/home/user/work/scratch-solver-native/source/build/linux/mwcli
export TMPDIR=/tmp/claude-0/review64/tmp
cd /home/user/work/dev64/EightMax-Test-Workbench
for f in tests/*0370m64*.test.cjs; do
  b=$(basename $f .test.cjs)
  start=$(date +%s)
  timeout 2400 /opt/node22/bin/node --test --test-concurrency=1 --test-reporter=tap $f > /tmp/claude-0/review64/testlogs/$b.tap 2>&1
  rc=$?
  end=$(date +%s)
  echo "$b rc=$rc secs=$((end-start)) $(grep -E '^# (tests|pass|fail|skipped|todo|cancelled)' /tmp/claude-0/review64/testlogs/$b.tap | tr '\n' ' ')" >> /tmp/claude-0/review64/testlogs/SUMMARY.txt
  echo "  tmp leftovers: $(find $TMPDIR -mindepth 1 -maxdepth 2 | wc -l)" >> /tmp/claude-0/review64/testlogs/SUMMARY.txt
done
echo DONE >> /tmp/claude-0/review64/testlogs/SUMMARY.txt
