#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../.."
: "${SDK_PLATFORM:?android platform dir}" "${BUILD_TOOLS:?build tools dir}" "${USB_SERIAL_SRC:?usb-serial-for-android v3.9.0 checkout}" "${ANNOTATION_JAR:?AndroidX annotation JVM jar}" "${SIGNING_STORE:?keystore}" "${SIGNING_PASS:?keystore password}"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/classes" "$out/dex" "$out/generated"
echo 'package com.hoho.android.usbserial; public final class BuildConfig { public static final boolean DEBUG = false; }' > "$out/generated/BuildConfig.java"
find tablet/android/src "$USB_SERIAL_SRC/usbSerialForAndroid/src/main/java" "$out/generated" -name '*.java' > "$out/sources"
if [ -n "${ECJ_JAR:-}" ]; then
 java -jar "$ECJ_JAR" -nowarn -8 -bootclasspath "$SDK_PLATFORM/android.jar:$BUILD_TOOLS/core-lambda-stubs.jar" -cp "$ANNOTATION_JAR" -d "$out/classes" @"$out/sources"
else
 javac -source 8 -target 8 -bootclasspath "$SDK_PLATFORM/android.jar:$BUILD_TOOLS/core-lambda-stubs.jar" -cp "$ANNOTATION_JAR" -d "$out/classes" @"$out/sources"
fi
(cd "$out/classes" && zip -qr "$out/input.jar" .)
"$BUILD_TOOLS/d8" --min-api 26 --lib "$SDK_PLATFORM/android.jar" --classpath "$ANNOTATION_JAR" --output "$out/dex" "$out/input.jar"
cp -r dist "$out/assets"
cp "$USB_SERIAL_SRC/LICENSE.txt" "$out/assets/USB_SERIAL_LICENSE.txt"
"$BUILD_TOOLS/aapt" package -f -M tablet/android/AndroidManifest.xml -S tablet/android/res -A "$out/assets" -I "$SDK_PLATFORM/android.jar" -F "$out/base.apk"
(cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$SIGNING_STORE" --ks-pass env:SIGNING_PASS --out "${APK_OUT:-CubeLink-Tablet-Unified-1.2.0.apk}" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "${APK_OUT:-CubeLink-Tablet-Unified-1.2.0.apk}"
