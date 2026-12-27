#!/usr/bin/env bash
# Makes the solver programs of EightMax 5.41: the unchanged source of 5.39, the live mode of 5.40 (unchanged too) and the live solver of 5.41 in this folder.
#   bash solver/build.sh <EightMax-solver-5.39-source.zip> <new output folder> [linux] [windows] [source]
# Result: <out>/linux/mwcli, <out>/windows/mwcli.exe, <out>/EightMax-solver-5.41-source.zip, <out>/build-id.txt
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); fail() { echo "solver build: $*" >&2; exit 1; }
[ $# -ge 3 ] || fail "see the first lines of solver/build.sh"
zip=$(realpath "$1"); out=$(realpath -m "$2"); shift 2
[ "$(sha256sum "$zip" | cut -c1-64)" = "$(cat "$here/source539.sha256")" ] || fail "$zip is not the source of 5.39 that belongs to release 6.12"
[ -z "$(ls -A "$out" 2>/dev/null)" ] || fail "the output folder is not empty: $out"
export LC_ALL=C.UTF-8 TZ=UTC; umask 022; mkdir -p "$out/tree"
(cd "$out/tree" && python3 -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall()' "$zip")
tree=$(find "$out/tree" -maxdepth 3 -name VERSION -path '*/source/VERSION' | head -1); tree=${tree%/source/VERSION}; [ -n "$tree" ] || fail "the source ZIP has another shape"
cp "$here"/{game540,policy540,live540}.hpp "$here"/{game,prizes,policy,model,river,worth,live,players,modes}541.hpp "$here/live541.cpp" "$tree/source/native/"
mkdir -p "$tree/source/live540" "$tree/source/live541"; cp "$here"/{train540,look540,match540,tune540}.cpp "$here/learn540.hpp" "$here/README-5.40.md" "$tree/source/live540/"
cp "$here"/{train,exploit,gain,allin,equity,known,match,tune,recognise}541.cpp "$here"/{learn,rules}541.hpp "$here/README.md" "$tree/source/live541/"
printf '5.41\n' >"$tree/source/VERSION"
python3 - "$tree/source/native" <<'PY'
import sys
def change(name, pairs):
    s = open(name, encoding='utf-8').read()
    for old, new, times in pairs:
        if s.count(old) != times: sys.exit(name + ': not found %d times: ' % times + old)
        s = s.replace(old, new)
    open(name, 'w', encoding='utf-8').write(s)
change(sys.argv[1] + '/mwcli.cpp', [
    ('  "--live539", "--live538",', '  "--live541", "--read541", "--node541", "--spot541", "--live540", "--live539", "--live538",', 1),
    ('#include "live539.hpp"\n', '#include "live539.hpp"\n#include "live540.hpp"\nint em541_mode(const char* name, const char* build);\n', 1),
    ('  if(argc==2 && !std::strcmp(argv[1],"--live539")) return live539();\n', '  if(argc==2 && (!std::strcmp(argv[1],"--live541") || !std::strcmp(argv[1],"--read541") || !std::strcmp(argv[1],"--node541") || !std::strcmp(argv[1],"--spot541"))) return em541_mode(argv[1],EM_BUILD_ID);\n  if(argc==2 && !std::strcmp(argv[1],"--live540")) return em540::live(EM_BUILD_ID);\n  if(argc==2 && !std::strcmp(argv[1],"--live539")) return live539();\n', 1)])
# The live solver of 5.41 is compiled apart, for speed, and stands behind mwcli.cpp: what both contain is taken from mwcli.cpp, so the older modes stay what they were. -ffp-contract=off: the same answers everywhere.
change(sys.argv[1] + '/build.sh', [
    (' mwcli.cpp "$obj/mw.o"', ' mwcli.cpp "$obj/live541.o" "$obj/mw.o"', 2),
    ('  "$cc" -O2 -c hu_gpu_none536.c -o "$obj/hu_gpu_none.o"\n', '  "$cc" -O2 -c hu_gpu_none536.c -o "$obj/hu_gpu_none.o"\n  "$cxx" -std=c++20 -O3 -march=x86-64-v2 -ffp-contract=off -I. -c live541.cpp -o "$obj/live541.o"\n', 2)])
PY
cd "$tree"; node source/tools/build.js build >"$out/ui.log" 2>&1 || { tail -5 "$out/ui.log"; fail "the user interface could not be built"; }
python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["build"])' build/build-info.json >"$out/build-id.txt"
for target in "$@"; do case "$target" in
  linux) mkdir -p "$out/linux"; sh source/native/build.sh linux "$PWD/build/native.html" "$PWD/build/linux" >"$out/linux.log" 2>&1 || { grep -m5 -E "error|Error" "$out/linux.log"; fail "linux"; }; cp build/linux/{mwcli,eightmax} "$out/linux/" ;;
  windows) mkdir -p "$out/windows"; CC=x86_64-w64-mingw32-gcc-posix CXX=x86_64-w64-mingw32-g++-posix sh source/native/build.sh windows "$PWD/build/native.html" "$PWD/build/windows" >"$out/windows.log" 2>&1 || { grep -m5 -E "error|Error" "$out/windows.log"; fail "windows"; }; cp build/windows/mwcli.exe "$out/windows/" ;;
  source) rm -rf "$out/source"; mkdir "$out/source"; (cd "$tree/.." && find "$(basename "$tree")" -path '*/build' -prune -o -type f -print | sort | python3 -c '
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED, compresslevel=9)
for name in sys.stdin.read().split("\n"):
    if not name: continue
    i = zipfile.ZipInfo(name, (2026, 12, 24, 0, 0, 0)); data = open(name, "rb").read(); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = (0o755 if data[:2] == b"#!" else 0o644) << 16; z.writestr(i, data)
z.close()' "$out/EightMax-solver-5.41-source.zip"); rmdir "$out/source" ;;
  *) fail "unknown target $target" ;;
esac; done
echo "solver 5.41, build $(cat "$out/build-id.txt"): $(cd "$out" && ls -d linux/* windows/* ./*.zip 2>/dev/null | tr '\n' ' ')"
