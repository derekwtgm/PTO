#!/usr/bin/env bash
# Makes on Linux what the tests on Windows need, because the compiler for Windows programs and NSIS are here:
#   bash tests/windows/tools.sh <pinned input files> <output of tools/build.sh> <new folder>
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd) inputs=$1 build=$2 out=$3
[ ! -e "$out" ] || { echo "tools.sh: $out is there already" >&2; exit 1; }
mkdir -p "$out/launcher" "$out/package"
# Launcher: the probe, the stand-in browser, the unit tests and the program folder with the stand-in service. This needs no Wine.
EMW_INPUTS=$inputs EMW_WORK=$out/launcher node -e 'require(process.argv[1]).build().catch((e) => { console.error(e); process.exit(1) })' "$root/tests/launcher/bench.js"
# Setup: the same commands as in tests/package/run.sh, and the tiny Setups that helpers.js makes there while the tests run.
x86_64-w64-mingw32-g++-posix -std=c++20 -O1 -Wall -Wextra -municode -static -s "$root/tests/package/helper.cpp" -o "$out/package/helper.exe" -lgdi32 -lole32 -luuid
printf 'EMWMAN1 0000000000000000 0\n' >"$out/package/no-files.txt"
bash "$root/tests/package/standin.sh" "$out/package/no-files.txt" "$out/package/standin.exe"
PACKAGE_WORK=$out/package PACKAGE_BUILD=$build node "$root/tests/package/smalls.js" "$out/package/smalls"
# The long run: a solver that gives wrong answers on purpose.
if [ -f "$root/tests/system/stability-steps.js" ]; then node -e 'require(process.argv[1]).buildLiar(process.argv[2], true)' "$root/tests/system/stability-steps.js" "$out"; fi
[ -f "$out/lying-solver.exe" ] || echo "tools.sh: there is no lying-solver.exe, so the long run cannot test wrong answers"
