#!/usr/bin/env bash
# يبني APK من السورس من غير Android Studio.
# الاستخدام: ./build.sh [مسار مفتاح التوقيع] [مسار المخرج]
# لو مضفتش مفتاح، بيطلع APK غير موقّع (ينفع للتجربة، مش للتثبيت).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
PLATFORM="$ANDROID_HOME/platforms/android-34/android.jar"
VERSION_CODE="${VERSION_CODE:-15}"
VERSION_NAME="${VERSION_NAME:-2.5}"
KEYSTORE="${1:-}"
OUT="${2:-$ROOT/dist/tadreeb-$VERSION_NAME.apk}"

mkdir -p "$ROOT/android/assets/fonts" "$ROOT/android/build/gen" "$ROOT/android/build/classes" "$ROOT/android/build/dex" "$(dirname "$OUT")"
cp "$ROOT"/src/*.html "$ROOT"/src/*.js "$ROOT"/src/*.css "$ROOT/android/assets/"
cp "$ROOT"/src/fonts/*.woff2 "$ROOT/android/assets/fonts/"
# الدروس المسموعة: ملفات الصوت بتتحزم جوه الـAPK (أوفلاين، بدون إذن)
if [ -d "$ROOT/src/audio" ]; then
  mkdir -p "$ROOT/android/assets/audio"
  rm -f "$ROOT"/android/assets/audio/*.ogg
  cp "$ROOT"/src/audio/*.ogg "$ROOT/android/assets/audio/"
fi

cd "$ROOT/android"
rm -rf build/gen build/classes build/dex build/*.apk build/res.zip
mkdir -p build/gen build/classes build/dex

"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$PLATFORM" \
  --manifest AndroidManifest.xml -A assets --java build/gen \
  --min-sdk-version 24 --target-sdk-version 36 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" build/res.zip

javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLATFORM" \
  -d build/classes src/com/tadreeb/testing/*.java build/gen/com/tadreeb/testing/R.java

"$BT/d8" --release --lib "$PLATFORM" --min-api 24 --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q -u ../base.apk classes.dex)
"$BT/zipalign" -f -p 4 build/base.apk build/aligned.apk

if [ -n "$KEYSTORE" ]; then
  PASS="${KEYSTORE_PASS:-}"
  if [ -n "$PASS" ]; then
    "$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$PASS" --key-pass "pass:$PASS" --out "$OUT" build/aligned.apk
  else
    "$BT/apksigner" sign --ks "$KEYSTORE" --out "$OUT" build/aligned.apk
  fi
  "$BT/apksigner" verify "$OUT"
else
  cp build/aligned.apk "$OUT"
  echo "APK غير موقّع: $OUT"
fi

echo "تم: $OUT"
