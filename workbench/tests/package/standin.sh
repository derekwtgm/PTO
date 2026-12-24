#!/usr/bin/env bash
# Builds the stand-in launcher; called like launcher/build.sh:  bash standin.sh <manifest.txt> <output.exe> [version]
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
version=${3:-$(node -p 'require(process.argv[1]).IDENTITY.version' "$here/../../tools/tree.js")}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$1" "$work/manifest.txt"
cp "$here/../../launcher/icon.ico" "$work/icon.ico"
cat >"$work/standin.rc" <<RC
1 ICON "icon.ico"
101 RCDATA "manifest.txt"
1 VERSIONINFO
FILEVERSION ${version//./,},0
PRODUCTVERSION ${version//./,},0
BEGIN
  BLOCK "StringFileInfo" { BLOCK "040904B0" { VALUE "FileDescription", "Stand-in for tests" VALUE "ProductVersion", "$version" } }
  BLOCK "VarFileInfo" { VALUE "Translation", 0x409, 1200 }
END
RC
(cd "$work" && x86_64-w64-mingw32-windres standin.rc -O coff -o standin.o)
x86_64-w64-mingw32-g++-posix -std=c++20 -O1 -Wall -Wextra -municode -mwindows -static -s -Wl,--no-insert-timestamp \
  "$here/standin.cpp" "$work/standin.o" -o "$2"
