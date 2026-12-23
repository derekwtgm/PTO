#!/usr/bin/env bash
# Makes every file of a release with one command. docs/BUILD.md explains the inputs, the tools and each step.
#
#   bash tools/build.sh [--inputs <folder>] [--out <new folder>] [--manual <pdf>] [--test-build]
#
#   --inputs       folder with windows/node.exe, windows/mwcli.exe and the others (default: $EMW_INPUTS)
#   --out          a folder that does not exist yet or is empty (default: "out" beside this source folder)
#   --manual       the finished manual (default: docs/User Manual.pdf)
#   --test-build   also build without a manual; every file is then marked TEST and must not be published
#   --launcher     another script in place of launcher/build.sh; only together with --test-build
#
# Result: <out>/release  the files to publish     <out>/program  the program folder     <out>/work  file list and logs
set -euo pipefail
{    # bash reads up to the closing brace before it starts, so an edit of this file during a build does no harm

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
inputs=${EMW_INPUTS:-} out=$root/../out manual="$root/docs/User Manual.pdf" kind=release launcher=$root/launcher/build.sh

fail() { echo "build: $*" >&2; exit 1; }
full() { case "$1" in /*) echo "$1" ;; *) echo "$PWD/$1" ;; esac; }
while [ $# -gt 0 ]; do
  case "$1" in
    --test-build) kind=test; shift; continue ;;
    --inputs | --out | --manual | --launcher) [ $# -ge 2 ] || fail "$1 needs a value" ;;
    *) fail "unknown option $1. The first lines of tools/build.sh explain the options." ;;
  esac
  case "$1" in
    --inputs) inputs=$(full "$2") ;;
    --out) out=$(full "$2") ;;
    --manual) manual=$(full "$2"); [ -f "$manual" ] || fail "there is no manual at $2" ;;
    --launcher) launcher=$(full "$2") ;;
  esac
  shift 2
done

for tool in node makensis x86_64-w64-mingw32-g++-posix x86_64-w64-mingw32-windres; do
  command -v "$tool" >/dev/null || fail "$tool is not installed. docs/BUILD.md lists the packages."
done
node -e 'process.exit(typeof require("zlib").crc32 === "function" ? 0 : 1)' || fail "Node.js 22.2 or later is needed; this is $(node --version)."
[ -n "$inputs" ] || fail "say where the pinned input files are: --inputs <folder>. docs/BUILD.md explains how to get them."
[ -z "$(ls -A "$out" 2>/dev/null)" ] || fail "the output folder is not empty: $out"
[ -f "$launcher" ] || fail "the script that builds the launcher is missing: $launcher"
if [ ! -f "$manual" ]; then
  [ "$kind" = test ] || fail "a release needs the finished manual: --manual <pdf>. For a trial use --test-build."
  manual=-
fi
[ "$kind" = test ] || [ "$launcher" = "$root/launcher/build.sh" ] || fail "--launcher is only for test builds"

# The same bytes on every PC: no local language, time zone, clock or file permissions.
export LC_ALL=C.UTF-8 TZ=UTC
SOURCE_DATE_EPOCH=$(node -p 'require(process.argv[1]).STAMP / 1000' "$root/tools/tree.js")
export SOURCE_DATE_EPOCH
umask 022

version=$(node -p 'require(process.argv[1]).IDENTITY.version' "$root/tools/tree.js")
milestone=$(node -p 'require(process.argv[1]).IDENTITY.milestone' "$root/tools/tree.js")
name="EightMax-Workbench-$version-M$milestone"
[ "$kind" = release ] || name="$name-TEST"
program=$out/program release=$out/release work=$out/work
mkdir -p "$program" "$release" "$work"
step() { echo "[$((SECONDS / 60)):$(printf %02d $((SECONDS % 60)))] $*"; }

step "program folder"
node "$root/tools/tree.js" windows "$program" --inputs "$inputs" >"$work/build.json"
node "$root/tools/release.js" texts "$program" "$manual"
node "$root/tools/pack.js" manifest "$program" "$work/manifest.txt"

step "launcher"
bash "$launcher" "$work/manifest.txt" "$program/EightMax Workbench.exe" >"$work/launcher.log" 2>&1 || { cat "$work/launcher.log" >&2; fail "the launcher could not be built"; }
node "$root/tools/release.js" launcher "$program/EightMax Workbench.exe" "$work/manifest.txt"
chmod 755 "$program/EightMax Workbench.exe"
touch -d "@$SOURCE_DATE_EPOCH" "$program/EightMax Workbench.exe"

step "packed copy for repairs"
node "$root/tools/pack.js" repair "$program" "$work/manifest.txt" "$program/repair.dat"
touch -d "@$SOURCE_DATE_EPOCH" "$program/repair.dat"

step "Setup program and portable ZIP (the longest step, one to two minutes)"
node "$root/tools/release.js" lists "$program" "$work"
makensis -NOCONFIG -NOCD -V2 -WX -INPUTCHARSET UTF8 "-DPROGRAM=$program" "-DLISTS=$work" \
  "-DOUT=$release/$name-Setup.exe" "$root/installer/setup.nsi" >"$work/setup.log" 2>&1 &
setup=$!
node "$root/tools/zip.js" "$release/$name-portable.zip" "$program" "EightMax Workbench" &
zip=$!
wait $zip || fail "the portable ZIP could not be written"
wait $setup || { cat "$work/setup.log" >&2; fail "the Setup program could not be built"; }

step "source ZIP, texts, build record, check sums"
node "$root/tools/release.js" source "$release/$name-source.zip"
cp "$program/User Manual.pdf" "$release/$name-User-Manual.pdf"
cp "$program/READ ME FIRST.txt" "$release/$name-READ-ME-FIRST.txt"    # says what to do before anything is installed
node "$root/tools/release.js" identity "$program" "$release" "$kind"
node "$root/tools/release.js" sums "$release"

step "finished: build $(node -p 'require(process.argv[1]).build' "$program/app/build.json")"
(cd "$release" && ls -l | awk 'NR > 1 { printf "  %12d  %s\n", $5, substr($0, index($0, $9)) }')
[ "$kind" = release ] || echo "This is a TEST BUILD. Do not publish these files."
exit 0
}
