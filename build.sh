#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Set ANDROID_HOME}}"
bt="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/gen" "$tmp/classes" "$tmp/dex" build
"$bt/aapt" package -f -m -J "$tmp/gen" -M AndroidManifest.xml -S res -I "$jar"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$jar" -d "$tmp/classes" ./*.java "$tmp/gen/local/cx/mobile/R.java"
"$bt/d8" --min-api 30 --lib "$jar" --output "$tmp/dex" "$tmp"/classes/local/cx/mobile/*.class
"$bt/aapt" package -f -M AndroidManifest.xml -S res -A assets -I "$jar" -F "$tmp/raw.apk" "$tmp/dex"
"$bt/zipalign" -f 4 "$tmp/raw.apk" build/unsigned.apk
"$bt/aapt" dump badging build/unsigned.apk | head -1 || true
if [[ -n "${CX_KEYSTORE:-}" ]]; then
  "$bt/apksigner" sign --ks "$CX_KEYSTORE" --out build/Codex.apk build/unsigned.apk
  "$bt/apksigner" verify build/Codex.apk
fi
