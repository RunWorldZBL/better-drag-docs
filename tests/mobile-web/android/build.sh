#!/bin/sh
set -eu
umask 077
src=tests/mobile-web/android
out=.local/mobile-web-android
sdk="${ANDROID_HOME:?Set ANDROID_HOME}/platforms/android-34/android.jar"
export PATH="$ANDROID_HOME/build-tools/34.0.0:$PATH"
export JAVA_TOOL_OPTIONS="-XX:ActiveProcessorCount=2 -Xmx384m"
mkdir -p "$out"
javac --release 8 -cp "$sdk" -d "$out" "$src/MainActivity.java"
d8 --min-api 34 --lib "$sdk" --output "$out" "$out/org/betterdrag/mobileweb/MainActivity.class"
aapt2 link -I "$sdk" --manifest "$src/AndroidManifest.xml" -o "$out/host.apk"
cd "$out"
zip -q host.apk classes.dex
zipalign -f 4 host.apk aligned.apk
# Sign only this test APK, then discard the key.
signing=$(mktemp -d ./sign.XXXXXXXX)
trap 'if test -f "$signing/test.p12"; then unlink "$signing/test.p12"; fi; rmdir "$signing"' EXIT
export TEST_PASS="$(node -p 'crypto.randomUUID()')"
keytool -genkeypair -keystore "$signing/test.p12" -storepass:env TEST_PASS \
  -alias test -keyalg RSA -dname CN=BetterDragTest -validity 365
apksigner sign --ks "$signing/test.p12" --ks-pass env:TEST_PASS --out test.apk aligned.apk
