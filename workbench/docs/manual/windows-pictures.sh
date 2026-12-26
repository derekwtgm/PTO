#!/usr/bin/env bash
# The pictures of the manual that need the Windows program, taken in Wine: the Setup window, the small EightMax window, and
# the page "Check & repair" (check, pc-test, missing-solver) in a Linux browser.
#   bash docs/manual/windows-pictures.sh <release folder> <empty scratch folder>
# Needs wine64, xvfb, imagemagick and Playwright (NODE_PATH). The scaling is 200 %, so that the letters stay sharp in print.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd) release=$(cd "$1" && pwd) work=$2 screen=:95
mkdir -p "$work"; work=$(cd "$work" && pwd); [ -z "$(ls -A "$work")" ] || { echo "not empty: $work" >&2; exit 2; }
setup=$(ls "$release"/*-Setup.exe)
export HOME=${HOME:-/root}
wine() { env -i USER=You HOME="$HOME" PATH=/usr/bin:/bin LANG=C.UTF-8 WINEPREFIX="$work/prefix" WINEDEBUG=-all WINEDLLOVERRIDES='mscoree,mshtml=;winemenubuilder.exe=d' DISPLAY=$screen /usr/lib/wine/wine64 "$@"; }
server() { env -i HOME="$HOME" PATH=/usr/bin:/bin WINEPREFIX="$work/prefix" /usr/lib/wine/wineserver64 "$@"; }
win() { echo "Z:$1" | tr / '\\'; }
Xvfb $screen -screen 0 2600x1700x24 -nolisten tcp >/dev/null 2>&1 & x=$!
trap 'kill ${dashboard:-} 2>/dev/null || true; server -k || true; kill $x' EXIT
sleep 1
wine wineboot -i >/dev/null 2>&1; { server -p600 >/dev/null 2>&1 || true; }
wine reg add 'HKCU\Control Panel\Desktop' /v LogPixels /t REG_DWORD /d 192 /f >/dev/null 2>&1
wine reg add 'HKCU\Software\Wine\Fonts' /v LogPixels /t REG_DWORD /d 192 /f >/dev/null 2>&1
wine reg add 'HKCU\Software\Wine\Fonts\Replacements' /v 'Segoe UI' /d 'Liberation Sans' /f >/dev/null 2>&1
server -k || true; sleep 1; { server -p600 >/dev/null 2>&1 || true; }

# The window on the black screen: wait until it has its full size and stands still, cut off everything black around it, then a thin border.
shot() {
  local last= now= wide= still=0
  for _ in $(seq 90); do
    import -window root -display $screen "$work/all.png"; convert "$work/all.png" -trim +repage "$work/window.png" 2>/dev/null || true
    now=$(convert "$work/window.png" rgb:- | sha256sum) wide=$(identify -format %w "$work/window.png")
    if [ "$now" = "$last" ] && [ "$wide" -ge 900 ]; then still=$((still + 1)); else still=0; fi
    if [ $still -ge 2 ]; then convert "$work/window.png" -bordercolor '#aab3c4' -border 1 "$here/pictures/$1.png"; identify "$here/pictures/$1.png"; return; fi
    last=$now; sleep 1
  done
  echo "The window for the picture $1 did not come" >&2; exit 1
}

wine "$(win "$setup")" >/dev/null 2>&1 & shot setup
server -k || true; sleep 1; { server -p600 >/dev/null 2>&1 || true; }
wine "$(win "$setup")" /S >/dev/null 2>&1
program="$work/prefix/drive_c/users/You/AppData/Local/Programs/EightMax Workbench"
[ -f "$program/EightMax Workbench.exe" ] || { echo "Setup has not installed the program" >&2; exit 1; }
exe='C:\users\You\AppData\Local\Programs\EightMax Workbench\EightMax Workbench.exe'
wine "$exe" --no-browser --url-file "$(win "$work/address.txt")" >/dev/null 2>&1 &
for _ in $(seq 120); do [ -s "$work/address.txt" ] && break; sleep 1; done; [ -s "$work/address.txt" ] || { echo "The program has not started" >&2; exit 1; }; sleep 3
# There is no Edge in Wine. This connection stands for the open dashboard, and the second start brings the window back from the
# taskbar, so that it says what it says on a real PC.
address=$(cat "$work/address.txt"); curl -sN -H "Authorization: Bearer ${address#*#}" "${address%%#*}api/stream" >/dev/null & dashboard=$!
sleep 2; wine "$exe" --no-browser >/dev/null 2>&1; sleep 2; shot launcher
node "$here/pictures.js" "$address" "$program" "$program/app/solver/mwcli.exe"
