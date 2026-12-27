#!/usr/bin/env bash
# Makes everything the tests on Windows need, on Ubuntu 24.04 and from nothing but this repository and nodejs.org:
#   bash tests/windows/build.sh <new folder> <m614-windows-request.json>
# Result: <folder>/in       the pinned input files of the release, see tools/inputs.json and docs/BUILD.md
#         <folder>/out      the release, made by tools/build.sh. Without docs/User Manual.pdf in the repository it is a test build
#         <folder>/tools    the test programs, made by tools.sh
#         <folder>/results  what was done, for report.js
#         <folder>/before   only when the request asks for an update test: the earlier release, made by this script of its own commit
# Finished input files in the folder strategy/ready are taken as they are (the build compares their check sums), the others are made here. So a solver
# program that this computer cannot build with the same bytes can lie in the repository instead.
# For trials: EMW_READY=<another folder than strategy/ready>, EMW_STRATEGY=<another folder than strategy>.
set -euo pipefail
{    # bash reads up to the closing brace before it starts, so an edit of this file meanwhile does no harm
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd) here=$root/tests/windows out=$(realpath -m "$1") request=$(realpath "$2") strategy=${EMW_STRATEGY:-$root/strategy}
ready=${EMW_READY:-$strategy/ready}
[ -z "$(ls -A "$out" 2>/dev/null)" ] || { echo "build.sh: the folder is not empty: $out" >&2; exit 1; }
in=$out/in/windows
mkdir -p "$in" "$out/results" "$out/work"

fail() { echo "build.sh: $*" >&2; exit 1; }
step() { echo "[$((SECONDS / 60)):$(printf %02d $((SECONDS % 60)))] $*"; }
# What tools/inputs.json says about where an input file comes from: the part that fits the pattern.
from() { node -p 'const m = require(process.argv[1]).windows[process.argv[2]].obtained.match(new RegExp(process.argv[3])); if (!m) throw new Error("tools/inputs.json does not say " + process.argv[3]); m[1]' "$root/tools/inputs.json" "$1" "$2"; }

source539() {
  # the source of the older solver is on another branch of the same repository. solver/build.sh compares the check sum of this ZIP
  local commit top; commit=$(from solver/EightMax.exe 'commit ([0-9a-f]{40})') top=$(git -C "$root" rev-parse --show-toplevel)
  git -C "$top" cat-file -e "$commit^{commit}" 2>/dev/null || git -C "$top" fetch -q --depth 1 origin "$commit"
  git -C "$top" archive --format=zip -9 "$commit" EightMax >"$out/work/source539.zip"      # from the top folder: elsewhere git looks for another EightMax
}
live() { bash "$root/solver/build.sh" "$out/work/source539.zip" "$out/work/live" windows; cp "$out/work/live/windows/mwcli.exe" "$in/"; }
study() (
  export LC_ALL=C.UTF-8 TZ=UTC; umask 022
  mkdir "$out/work/study"; cd "$out/work/study"; unzip -q ../source539.zip; cd EightMax
  node source/tools/build.js build >../ui.log
  CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix sh source/native/build.sh windows "$PWD/build/native.html" "$PWD/build/windows" >../windows.log 2>&1 || { tail -20 ../windows.log; exit 1; }
  cp build/windows/EightMax.exe "$in/"
)
runtime() {
  local url sum top; url=$(from runtime/node.exe '(https://nodejs\.org/\S+-win-x64\.zip)'); sum=$(from runtime/node.exe 'SHA-256 of that ZIP ([0-9a-f]{64})'); top=$(basename "$url" .zip)
  curl -fsSL --retry 5 --retry-all-errors --max-time 600 -o "$out/work/node.zip" "$url"
  echo "$sum  $out/work/node.zip" | sha256sum -c --quiet - || return 1
  unzip -q -j "$out/work/node.zip" "$top/node.exe" "$top/LICENSE" -d "$in"; cp "$here/PROVENANCE.json" "$in/"
}
learned() { local f; for f in $(node -p 'Object.values(require(process.argv[1]).windows).map((p) => p.from).filter((f) => f.endsWith(".dat")).join(" ")' "$root/tools/inputs.json"); do node "$root/tools/strategy.js" unpack "$strategy/${f%.dat}" "$in/$f"; done; }

main() (
  set -euo pipefail      # not inherited: main is called on the left side of a pipe, and its exit code is asked for
  if [ -d "$ready" ]; then step "finished input files from $ready"; cp "$ready"/* "$in/"; fi
  if [ ! -f "$in/node.exe" ]; then step "Node.js for Windows from nodejs.org"; runtime; fi
  step "strategy files"; learned
  if [ ! -f "$in/mwcli.exe" ] || [ ! -f "$in/EightMax.exe" ]; then
    step "solver programs from the source, both at the same time"; source539
    live >"$out/results/solver.txt" 2>&1 & a=$!
    study >"$out/results/study.txt" 2>&1 & b=$!
    wait $a || { tail -20 "$out/results/solver.txt"; fail "the live solver could not be built"; }
    wait $b || { tail -20 "$out/results/study.txt"; fail "the solver for the study page could not be built"; }
  fi
  step "release"
  if [ -f "$root/docs/User Manual.pdf" ]; then kind=(); else kind=(--test-build); fi
  bash "$root/tools/build.sh" --inputs "$out/in" --out "$out/out" ${kind[@]+"${kind[@]}"}      # it compares every input file with its check sum
  (cd "$out/out/release" && sha256sum -c --quiet SHA256SUMS.txt)
  node "$here/plan.js" check "$request" "$out/out/release"
  step "test programs"; bash "$here/tools.sh" "$out/in" "$out/out" "$out/tools"
  local commit top; commit=$(node "$here/plan.js" before "$request" "$out/work/before.json")
  if [ -n "$commit" ]; then
    step "the earlier release, commit $commit"; top=$(git -C "$root" rev-parse --show-toplevel)
    git -C "$top" cat-file -e "$commit^{commit}" 2>/dev/null || git -C "$top" fetch -q --depth 1 origin "$commit"
    git -C "$top" worktree add -q --detach "$out/work/before" "$commit"
    bash "$out/work/before/workbench/tests/windows/build.sh" "$out/before" "$out/work/before.json"      # it compares its own inputs and its own release
  fi
  step "finished"
)
set +e
main 2>&1 | tee "$out/results/build.txt"
code=${PIPESTATUS[0]}
node "$here/plan.js" built "$code" "$out/results" "$out/out/release"
exit "$code"
}
