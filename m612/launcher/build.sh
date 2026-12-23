#!/bin/bash
# Builds "EightMax Workbench.exe" with the given file list inside: bash launcher/build.sh <manifest.txt> <output.exe>
# Needs MinGW-w64 (posix threads) with the static zlib. The same input gives the same bytes, wherever it is built.
set -euo pipefail

[ $# -eq 2 ] || { echo "usage: bash launcher/build.sh <manifest.txt> <output.exe>" >&2; exit 2; }
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
list=$(realpath -e -- "$1")
output=$(realpath -m -- "$2")
cxx=${CXX_WINDOWS:-x86_64-w64-mingw32-g++-posix}
windres=${WINDRES:-x86_64-w64-mingw32-windres}

work=$(mktemp -d)
trap 'wait; rm -rf -- "$work"' EXIT
# Everything is compiled from this copy with relative names, so no path of the building computer ends up in the program.
cp -R -- "$here/src" "$here/launcher.rc" "$here/launcher.manifest" "$here/icon.ico" "$work/"
cp -- "$list" "$work/manifest.txt"
cd "$work"

flags=(-std=c++20 -O2 -Wall -Wextra -Wshadow -Wconversion -Wno-missing-field-initializers -fstack-protector-strong
  -municode -mwindows -DUNICODE -D_UNICODE -DWIN32_LEAN_AND_MEAN -DNOMINMAX -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000006)
running=0
for source in src/*.cpp; do
  "$cxx" "${flags[@]}" -c "$source" -o "$(basename "$source" .cpp).o" &
  running=$((running + 1))
  # Two at a time: enough on a small computer, and a failed one stops the build.
  if [ $running -ge "${JOBS:-2}" ]; then wait -n; running=$((running - 1)); fi
done
while [ $running -gt 0 ]; do wait -n; running=$((running - 1)); done
"$windres" --codepage=65001 -I. -O coff -o resources.o launcher.rc
"$cxx" -static -municode -mwindows -s -Wl,--no-insert-timestamp -Wl,--dynamicbase -Wl,--nxcompat -Wl,--high-entropy-va -o launcher.exe \
  $(printf '%s\n' src/*.cpp | LC_ALL=C sort | sed 's|src/||; s|\.cpp$|.o|') resources.o \
  -lz -lbcrypt -lgdiplus -lcomctl32 -ldwmapi -lole32 -lshell32 -luuid -ladvapi32 -lgdi32 -luser32

mkdir -p -- "$(dirname -- "$output")"
cp -- launcher.exe "$output"
