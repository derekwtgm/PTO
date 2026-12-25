#!/usr/bin/env bash
# Runs the Windows half of the tests in Wine, with the Node.js for Windows. That proves the test programs before they go to a real Windows;
# it does not prove Windows, and every result says so.
#   bash tests/windows/in-wine.sh <new work folder> <release folder> <tools folder> <inputs> <part> [more arguments for run.js]
#   with <part> = long: the arguments go to long.js
# in-wine.js stands in for what Wine does not have: PowerShell, and a browser that Playwright can start.
# EMW_DISPLAY: a display that is not used yet (default :149). NODE_PATH: where the package playwright is.
set -euo pipefail
{
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd) work=$(realpath -m "$1") release=$(realpath "$2") tools=$(realpath "$3") inputs=$(realpath "$4") part=$5
shift 5
unset TMPDIR
display=${EMW_DISPLAY:-:149}
there() { echo "Z:${1//\//\\}"; }
mkdir -p "$work/temp" "$work/results"
modules=$(dirname "$(realpath "$(node -p 'path.dirname(require.resolve("playwright/package.json"))')")")      # Wine does not follow links of Linux
started=()
stop() { "${wine[@]}" "$server" -k || true; for p in "${started[@]}"; do kill "$p" 2>/dev/null || true; done; }
server=$(command -v wineserver64 || ls /usr/lib/wine/wineserver64) wine64=/usr/lib/wine/wine64
wine=(env -i HOME="$HOME" PATH=/usr/bin:/bin LANG=C.UTF-8 LC_ALL=C.UTF-8 WINEPREFIX="$work/prefix" WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml=;winemenubuilder.exe=d" DISPLAY="$display"
  GITHUB_ACTIONS=true RUNNER_TEMP="$(there "$work/temp")" ImageOS=wine EMW_STANDIN="$(there "$work/browser.txt")" NODE_PATH="$(there "$modules")" NODE_OPTIONS="--require $(there "$here/in-wine.js" | sed 's/\\/\\\\/g')")
trap stop EXIT
Xvfb "$display" -screen 0 1920x1080x24 -nolisten tcp 2>/dev/null & started+=($!)
# A Chromium for Linux that listens; the tests connect to it instead of starting Microsoft Edge.
node -e 'require("playwright").chromium.launchServer({ host: "127.0.0.1" }).then((s) => require("fs").writeFileSync(process.argv[1], s.wsEndpoint()))' "$work/browser.txt" & started+=($!)
for _ in $(seq 100); do [ -s "$work/browser.txt" ] && break; sleep 0.1; done
mkdir -p "$work/prefix"
"${wine[@]}" "$server" -p600
"${wine[@]}" "$wine64" wineboot -i </dev/null >"$work/wineboot.log" 2>&1
"${wine[@]}" "$wine64" reg add 'HKCU\Software\Wine\X11 Driver' /v Managed /d N /f </dev/null >>"$work/wineboot.log" 2>&1      # no window manager here
for font in 'Segoe UI' 'Segoe UI Semibold'; do "${wine[@]}" "$wine64" reg add 'HKCU\Software\Wine\Fonts\Replacements' /v "$font" /d 'Liberation Sans' /f </dev/null >>"$work/wineboot.log" 2>&1; done
script=run.js
if [ "$part" = long ]; then script=long.js; set -- "$@" --work "$(there "$work/long")"; else set -- "$part" "$@"; fi
set +e      # the output goes to a file, because Node.js for Windows cannot use a pipe of Linux
"${wine[@]}" "$wine64" "$inputs/windows/node.exe" "$(there "$here/$script")" "$@" --release "$(there "$release")" --tools "$(there "$tools")" --out "$(there "$work/results")" </dev/null >"$work/output.txt" 2>&1
code=$?
cat "$work/output.txt"
exit $code
}
