#!/usr/bin/env bash
# Opens "Snow Pals.dmg", copies the app out as a person would, checks its signature and both chips, and runs it.
set -euo pipefail
dmg="dist/out/Snow Pals.dmg"
mount="$(mktemp -d)"
copy="$(mktemp -d)"

hdiutil attach "$dmg" -nobrowse -readonly -mountpoint "$mount"
test -L "$mount/Applications"
cp -R "$mount/Snow Pals.app" "$copy/"
hdiutil detach "$mount"

app="$copy/Snow Pals.app"
codesign --verify --deep --strict --verbose=2 "$app"
chips="$(lipo -archs "$app/Contents/MacOS/Snow Pals")"
echo "chips: $chips"
[[ "$chips" == *x86_64* && "$chips" == *arm64* ]]
test ! -e "$app/Contents/Resources/app-update.yml"

SNOWPALS_DATA="$(mktemp -d)" "$app/Contents/MacOS/Snow Pals" > "$copy/log.txt" 2>&1 &
pid=$!
sleep 20
cat "$copy/log.txt"
if ! kill -0 "$pid"; then echo 'FAILED: it stopped within 20 seconds'; exit 1; fi
echo 'ok: still running after 20 seconds'
kill "$pid"
if grep -q 'could not start' "$copy/log.txt"; then exit 1; fi
