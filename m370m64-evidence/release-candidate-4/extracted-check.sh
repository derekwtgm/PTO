#!/bin/bash
# Candidate check as the user gets it: the committed ZIP extracted with entry times kept (unzip) into a new folder whose path holds
# spaces and an accented letter; the 8 shipped example states are then dated 6 hours ahead (the condition of release run 1, where the
# extracted files were newer than the tests); then the startup checks (option A's mode), the whole suite in the C locale, and the UI
# test file in a UTF-8 locale. Arguments: ZIP  WORKDIR  EVIDENCE-DIR  LINUX-MWCLI
set -u
ZIP=$1; W=$2; E=$3; MW=$4; NODE=/opt/node22/bin/node
X="$W/rc extract é"; rm -rf "$X"; mkdir -p "$X" "$E"
unzip -q "$ZIP" -d "$X"; A="$X/EightMax-Test-Workbench"
{
  echo "# extracted with: unzip -q ZIP -d '<work>/rc extract é' (entry times kept)"
  echo "# ZIP sha256: $(sha256sum "$ZIP" | cut -d' ' -f1)"
  echo "# the 8 example states before re-dating (mtime UTC, path):"
  find "$A/examples/engine-fixtures" -name '*.state' -print0 | sort -z | xargs -0 stat -c '%y  %n' | TZ=UTC sed "s#$A/##"
  find "$A/examples/engine-fixtures" -name '*.state' -print0 | xargs -0 touch -d '+6 hours'
  echo "# re-dated with: find examples/engine-fixtures -name '*.state' | xargs touch -d '+6 hours'   (now: $(date -u '+%F %T') UTC)"
  find "$A/examples/engine-fixtures" -name '*.state' -print0 | sort -z | xargs -0 stat -c '%y  %n' | sed "s#$A/##"
} > "$E/example-states-redated.txt" 2>&1
cd "$A" || exit 2
"$NODE" tools/m64-0370-tests.cjs --mode startup --out "$E/startup" > "$E/startup-console.txt" 2>&1; echo "startup exit $?" >> "$E/startup-console.txt"
LC_ALL=C LANG=C EIGHTMAX_M64_MWCLI="$MW" timeout 1500 "$NODE" --test tests/*0370m64*.test.cjs tests/release-0370m63.test.cjs tests/release-0370m4.test.cjs tests/isolation-0370m4.test.cjs > "$E/extracted-zip-c-locale.tap" 2>&1; echo "exit $?" >> "$E/extracted-zip-c-locale.tap"
LC_ALL=C.UTF-8 LANG=C.UTF-8 EIGHTMAX_M64_MWCLI="$MW" timeout 600 "$NODE" --test tests/solver-analysis-ui-0370m64.test.cjs > "$E/extracted-zip-ui-tests-utf8-locale.tap" 2>&1; echo "exit $?" >> "$E/extracted-zip-ui-tests-utf8-locale.tap"
echo done
