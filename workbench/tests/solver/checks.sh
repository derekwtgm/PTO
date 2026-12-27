#!/usr/bin/env bash
# One share of the counts around the rule for all-ins (Live::guard in solver/live541.hpp), from nothing but this repository; for .github/workflows/m614-checks.yml.
#   bash tests/solver/checks.sh <second:1/8 | played | noticed> <new folder>          the result is <folder>/result.json
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd) part=$1 out=$2; mkdir "$out"; out=$(realpath "$out"); cd "$root"; top=$(git rev-parse --show-toplevel)
# The second count sets its numbers beside those of two earlier solvers: the one of the second set of files for the raises, the one of the third set for the all-ins.
raises=edbae0dbbb76bb4754e4631bdad12eeb2f7c765b allins=7811fc72178b73ef6568408623a4ee06c9a5ce25
fetch() { git -C "$top" cat-file -e "$1^{commit}" 2>/dev/null || git -C "$top" fetch -q --depth 1 origin "$1"; }
program() {      # <name> <its folder workbench>: the solver for Linux, with the strategy file beside it. Its build id, a check sum of the whole source, must be the one that tools/inputs.json names there. The file itself can have other bytes, because every
                 # computer links something of its own system into it; then second-count.js same asks the program that was tested, too
  bash "$2/solver/build.sh" "$out/source539.zip" "$out/$1" linux; ln "$out/live541.dat" "$out/$1/linux/"
  local build sum; build=$(node -p 'require(process.argv[1]).solver.build' "$2/tools/inputs.json"); [ "$build" = "$(cat "$out/$1/build-id.txt")" ] || { echo "This is not build $build" >&2; exit 1; }
  sum=$(node -p 'require(process.argv[1]).linux["solver/mwcli"].sha256' "$2/tools/inputs.json"); echo "$sum  $out/$1/linux/mwcli" | sha256sum -c - || echo "The same build, but this computer has made a file with other bytes"
}
node tools/strategy.js unpack strategy/live541 "$out/live541.dat"
if [ "$part" != played ]; then
  commit=$(node -p 'require("./tools/inputs.json").windows["solver/EightMax.exe"].obtained.match(/commit ([0-9a-f]{40})/)[1]'); fetch "$commit"; git -C "$top" archive --format=zip -9 "$commit" EightMax >"$out/source539.zip"      # solver/build.sh compares its check sum
  program now "$root"
fi
case "$part" in
  second:*)
    for name in raises allins; do fetch "${!name}"; mkdir "$out/$name-tree"; git -C "$top" archive "${!name}" workbench/solver workbench/tools | tar -x -C "$out/$name-tree"; program "$name" "$out/$name-tree/workbench"; done
    node tests/solver/second-count.js "$out/now/linux/mwcli" "$out/live541.dat" "$out/result.json" 1 "$out/raises/linux/mwcli" "$out/allins/linux/mwcli" "${part#second:}" ;;
  played) node tests/solver/allins-played.js "$out/live541.dat" "$out/result.json" 6 ;;
  noticed) node tests/solver/noticed.js "$out/now/linux/mwcli" "$out/live541.dat" "$out/result.json" ;;
  *) echo "Unknown part: $part" >&2; exit 2 ;;
esac
