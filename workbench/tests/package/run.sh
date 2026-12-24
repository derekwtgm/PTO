#!/usr/bin/env bash
# Tests of the build, the packages and the installer with one command:
#
#   bash tests/package/run.sh [options] [group ...]         without a group: all of them
#
#   tools     the build tools with small files                                          Linux, some seconds
#   files     what is in the release files, also inside the archive of Setup            Linux, 20 s
#   repeat    a second build from the source ZIP, compared byte for byte                Linux, no time of its own, see --build
#   setup     the real Setup: install, start, install again while it runs, uninstall    Wine,  1 min
#   upgrade   Setup and uninstaller in difficult situations, with a tiny program        Wine,  1 min
#   windows   the windows of Setup and uninstaller, used with the mouse; pictures       Wine,  1 min
#
#   --inputs <folder>    the pinned input files (default: $EMW_INPUTS)
#   --build <folder>     the output of tools/build.sh to test. Without it a test build is made first: 2 min
#   --work <folder>      for everything temporary; new or empty (default: a new one in the temporary folder of the system)
#   --prefix <folder>    Wine prefix only for these tests, which install and delete the app there (default: a new one in <work>)
#   --display <:n>       a running X display (default: an invisible one of our own)
#   --stand-in           the test build gets the small stand-in instead of the real launcher
#
# The words of private.js can be extended: EMW_PRIVATE_WORDS="first,second".
set -euo pipefail
{    # bash reads up to the closing brace before it starts, so an edit of this file during a run does no harm

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)
inputs=${EMW_INPUTS:-} build= work= prefix= display= launcher=
fail() { echo "run.sh: $*" >&2; exit 2; }
full() { case "$1" in /*) echo "$1" ;; *) echo "$PWD/$1" ;; esac; }
groups=()
while [ $# -gt 0 ]; do
  case "$1" in
    --stand-in) launcher=$here/standin.sh; shift; continue ;;
    --inputs | --build | --work | --prefix | --display) [ $# -ge 2 ] || fail "$1 needs a value" ;;
    tools | files | repeat | setup | upgrade | windows) groups+=("$1"); shift; continue ;;
    *) fail "unknown option or group $1. The first lines of run.sh explain them." ;;
  esac
  case "$1" in
    --inputs) inputs=$(full "$2") ;;
    --build) build=$(full "$2"); [ -d "$build/release" ] || fail "there is no folder release in $2" ;;
    --work) work=$(full "$2") ;;
    --prefix) prefix=$(full "$2") ;;
    --display) display=$2 ;;
  esac
  shift 2
done
[ ${#groups[@]} -gt 0 ] || groups=(tools files repeat setup upgrade windows)
wants() { local g; for g in "${groups[@]}"; do case " $* " in *" $g "*) return 0 ;; esac; done; return 1; }
[ -d "$inputs/windows" ] || fail "say where the pinned input files are: --inputs <folder>. docs/BUILD.md explains them."
[ -z "$work" ] || [ -z "$(ls -A "$work" 2>/dev/null)" ] || fail "the work folder is not empty: $work"
work=${work:-$(mktemp -d)}
mkdir -p "$work"
export EMW_INPUTS=$inputs PACKAGE_WORK=$work

server= screen= jobs_=()
stop() {
  [ -z "$server" ] || "${in_wine[@]}" "$server" -k || true      # only the programs of this prefix
  [ -z "$screen" ] || kill "$screen" 2>/dev/null || true
  local j; for j in "${jobs_[@]}"; do kill "$j" 2>/dev/null || true; done
}
trap stop EXIT

# ---- builds ----

# One build from the unpacked source ZIP $1 in the folder $2.
from_zip() {
  mkdir -p "$2"
  unzip -q "$1" -d "$2"
  local options=(--inputs "$inputs" --out "$2/out")
  if [ -n "$build" ]; then options+=(--manual "$build/program/User Manual.pdf"); fi      # the manual is a finished input of a build
  if [ -z "$build" ] || ! grep -q '"kind": "release"' "$build/release/BUILD-IDENTITY.json"; then options+=(--test-build); fi
  [ -z "$launcher" ] || options+=(--launcher "$launcher")
  JOBS=1 nice bash "$2/workbench/tools/build.sh" "${options[@]}" >"$2/build.log" 2>&1 || { cat "$2/build.log" >&2; return 1; }
}
again="$work/second build (ü) & more"
if wants files repeat setup; then
  if [ -n "$build" ]; then
    source=$(ls "$build"/release/*-source.zip)
  else
    source=$work/source.zip       # both builds start from this one, so nobody can change the source between them
    node "$root/tools/release.js" source "$source"
    from_zip "$source" "$work/first" & jobs_+=($!)
  fi
  # Another time zone, language and set of file permissions: none of them may change a byte.
  if wants repeat; then (umask 077; export TZ=Pacific/Auckland LANG=tr_TR.UTF-8 LC_ALL= USER=someone; from_zip "$source" "$again") & jobs_+=($!); fi
  [ ${#jobs_[@]} -eq 0 ] || echo "building (${#jobs_[@]} at the same time, about two minutes) ..."
  for j in "${jobs_[@]}"; do wait "$j" || fail "a build failed"; done
  jobs_=()
  build=${build:-$work/first/out}
fi
export PACKAGE_BUILD=$build PACKAGE_AGAIN="$again/out"

# ---- Wine ----

if wants setup upgrade windows; then
  x86_64-w64-mingw32-g++-posix -std=c++20 -O1 -Wall -Wextra -municode -static -s "$here/helper.cpp" -o "$work/helper.exe" -lgdi32 -lole32 -luuid
  printf 'EMWMAN1 0000000000000000 0\n' >"$work/no-files.txt"
  bash "$here/standin.sh" "$work/no-files.txt" "$work/standin.exe"
  prefix=${prefix:-$work/wine}
  if [ ! -e "$prefix/.package-tests" ]; then
    for at in "$prefix"/drive_c/users/*/AppData/Local/{Programs/,}"EightMax Workbench"; do [ ! -e "$at" ] || fail "this Wine prefix already holds the app or its data, and the tests would delete them: $at"; done
    mkdir -p "$prefix"
    touch "$prefix/.package-tests"
  fi
  if [ -z "$display" ]; then
    Xvfb -displayfd 3 -screen 0 1280x800x24 -nolisten tcp 3>"$work/display" 2>/dev/null &
    screen=$!
    for _ in $(seq 50); do [ -s "$work/display" ] && break; sleep 0.1; done
    display=:$(cat "$work/display")
  fi
  server=$(command -v wineserver || ls /usr/lib/wine/wineserver64)
  in_wine=(env -i HOME="$HOME" PATH=/usr/bin:/bin WINEPREFIX="$prefix" WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml=;winemenubuilder.exe=d" DISPLAY="$display")
  "${in_wine[@]}" "$server" -k || true
  "${in_wine[@]}" "$server" -p600
  # The first program also starts the services of Wine. They would keep the pipes of a test open, so this one has none. It
  # must see the same screen as the tests: otherwise every later program waits ten seconds for the desktop.
  "${in_wine[@]}" /usr/lib/wine/wine64 wineboot -i </dev/null >"$work/wine.log" 2>&1
  # Without any window Wine ends its desktop, and the next program can wait ten seconds for a new one. So one window stays.
  cp "$work/helper.exe" "$work/desktop.exe"
  "${in_wine[@]}" /usr/lib/wine/wine64 "$work/desktop.exe" stay - </dev/null >"$work/desktop.log" 2>&1 &
  for _ in $(seq 100); do [ -s "$work/desktop.log" ] && break; sleep 0.1; done
  # The font of Windows 10 and 11 is not here. This one has nearly the same width, so the pictures show what fits.
  "${in_wine[@]}" /usr/lib/wine/wine64 reg add 'HKCU\Software\Wine\Fonts\Replacements' /v 'Segoe UI' /d 'Liberation Sans' /f </dev/null >>"$work/wine.log" 2>&1
  export PACKAGE_PREFIX=$prefix PACKAGE_DISPLAY=$display
fi

# ---- tests ----

echo "Tested on: $(. /etc/os-release; echo "$PRETTY_NAME"), Node $(node --version)$([ -z "$prefix" ] || echo ", $(/usr/lib/wine/wine64 --version 2>/dev/null || echo Wine). Not on Windows")"
bad=0
for g in "${groups[@]}"; do
  from=$SECONDS
  if nice node --test --test-reporter=tap "$here/$g.test.js" >"$work/$g.log" 2>&1; then result=passed; else result=FAILED; bad=1; fi
  printf '%-8s %s in %d s: %s passed, %s failed, %s skipped\n' "$g" "$result" $((SECONDS - from)) $(sed -n 's/^# \(pass\|fail\|skipped\) //p' "$work/$g.log")
  grep -E '^\s*(not ok|# NOT TESTED|ok .* # SKIP)' "$work/$g.log" | sed 's/^/         /' || true
done
echo "Logs and pictures: $work"
exit $bad
}
