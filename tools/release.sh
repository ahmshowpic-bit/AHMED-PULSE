#!/usr/bin/env bash
# إصدار كامل بأمر واحد: بناء + توقيع + باتش فرقي + version.json
#
#   tools/release.sh <versionCode> <versionName> "ملاحظات الإصدار"
#   مثال: tools/release.sh 69 2.52 "إصلاح كذا وكذا"
#
# المطلوب مرة واحدة في البيئة:
#   - JAVA_HOME لجافا 17، وANDROID_HOME للـSDK
#   - ملف الباسورد: $KS_PASS_FILE (أو /home/sandbox/.vault/almotakhasess-signing-keystore-f36a96/password)
#   - ملف التوقيع: $KS_FILE (أو /downloads/private/almotakhasess-signing.p12) و alias في $KS_ALIAS (أو fixmanager)
set -euo pipefail

CODE="${1:?usage: release.sh <versionCode> <versionName> \"notes\"}"
NAME="${2:?usage: release.sh <versionCode> <versionName> \"notes\"}"
NOTES="${3:-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export JAVA_HOME="${JAVA_HOME:-/downloads/work/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-/downloads/work/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/build-tools/34.0.0:$PATH"

KS_FILE="${KS_FILE:-/downloads/private/almotakhasess-signing.p12}"
KS_ALIAS="${KS_ALIAS:-fixmanager}"
KS_PASS_FILE="${KS_PASS_FILE:-/home/sandbox/.vault/almotakhasess-signing-keystore-f36a96/password}"
APKSIGNER_JAR="${APKSIGNER_JAR:-/tmp/kit/03-signing/lib/apksigner.jar}"
OUT_APK="update/almotakhasess-store.apk"
VJSON="update/version.json"

echo "== 1/6 رقم الإصدار"
python3 - "$CODE" "$NAME" <<'PY'
import re, sys
code, name = sys.argv[1], sys.argv[2]
p = 'android/app/build.gradle'
s = open(p, encoding='utf-8').read()
s = re.sub(r'versionCode \d+', 'versionCode ' + code, s, count=1)
s = re.sub(r'versionName "[^"]*"', 'versionName "' + name + '"', s, count=1)
open(p, 'w', encoding='utf-8').write(s)
print('   versionCode', code, 'versionName', name)
PY

echo "== 2/6 بناء الويب + نسخه للمشروع"
rm -rf dist
npx vite build > /tmp/release-vite.log 2>&1 || { tail -20 /tmp/release-vite.log; exit 1; }
npx cap copy android > /tmp/release-cap.log 2>&1 || { tail -20 /tmp/release-cap.log; exit 1; }

echo "== 3/6 بناء الـAPK"
( cd android && ./gradlew assembleRelease --no-daemon -q ) || exit 1
UNSIGNED="android/app/build/outputs/apk/release/app-release-unsigned.apk"
ls -la "$UNSIGNED"

echo "== 4/6 توقيع"
[ -f "$KS_PASS_FILE" ] || { echo "مفيش ملف باسورد التوقيع: $KS_PASS_FILE"; exit 1; }
TMP1="$(mktemp)"; TMP2="$(mktemp)"
cp "$KS_PASS_FILE" "$TMP1"; cp "$KS_PASS_FILE" "$TMP2"
trap 'rm -f "$TMP1" "$TMP2"' EXIT
OLD_APK="$(mktemp --suffix=.apk)"
[ -f "$OUT_APK" ] && cp "$OUT_APK" "$OLD_APK" || OLD_APK=""
java -jar "$APKSIGNER_JAR" sign --ks "$KS_FILE" --ks-type PKCS12 --ks-key-alias "$KS_ALIAS" \
     --ks-pass file:"$TMP1" --key-pass file:"$TMP2" --out "$OUT_APK" "$UNSIGNED"
rm -f "$TMP1" "$TMP2"; trap - EXIT
NEW_SHA="$(sha256sum "$OUT_APK" | cut -d' ' -f1)"
NEW_SIZE="$(stat -c%s "$OUT_APK")"
echo "   sha256 $NEW_SHA  ($NEW_SIZE بايت)"

echo "== 5/6 باتش فرقي من النسخة القديمة"
PATCH_INFO=""
if [ -n "$OLD_APK" ] && [ -f "$OLD_APK" ]; then
  OLD_CODE="$(python3 -c "import json;print(json.load(open('$VJSON'))['versionCode'])" 2>/dev/null || echo 0)"
  OLD_SHA="$(python3 -c "import json;print(json.load(open('$VJSON')).get('sha256',''))" 2>/dev/null || echo '')"
  PATCH_FILE="update/patch-${OLD_CODE}-${CODE}.patch"
  python3 tools/apatch.py make --old "$OLD_APK" --new "$OUT_APK" --out "$PATCH_FILE" > /tmp/patch.json
  cat /tmp/patch.json
  PATCH_SHA="$(sha256sum "$PATCH_FILE" | cut -d' ' -f1)"
  PATCH_SIZE="$(stat -c%s "$PATCH_FILE")"
  # اختبار حقيقي: نطبّق الباتش على القديم ونتأكد إن الناتج = الجديد بالحرف
  TMPOUT="$(mktemp --suffix=.apk)"
  python3 tools/apatch.py apply --old "$OLD_APK" --patch "$PATCH_FILE" --out "$TMPOUT" > /tmp/patch-apply.json
  GOT="$(sha256sum "$TMPOUT" | cut -d' ' -f1)"; rm -f "$TMPOUT"
  if [ "$GOT" != "$NEW_SHA" ]; then echo "   ✗ الباتش مش مطابق! $GOT != $NEW_SHA"; exit 1; fi
  echo "   ✓ الباتش اطّبق والناتج مطابق للـAPK الجديد"
  PATCH_INFO="{\"from\": $OLD_CODE, \"to\": $CODE, \"file\": \"$(basename "$PATCH_FILE")\", \"sha256\": \"$PATCH_SHA\", \"size\": $PATCH_SIZE}"
fi
rm -f "$OLD_APK"

echo "== 6/6 تحديث version.json"
python3 - "$CODE" "$NAME" "$NOTES" "$NEW_SHA" "$PATCH_INFO" <<'PY'
import json, sys
code, name, notes, sha, pinfo = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
p = 'update/version.json'
try:
    j = json.load(open(p, encoding='utf-8'))
except Exception:
    j = {}
patches = [x for x in (j.get('patches') or []) if isinstance(x, dict)]
if pinfo:
    new = json.loads(pinfo)
    patches = [x for x in patches if int(x.get('to', -1)) != int(code)]
    patches.insert(0, new)
patches = patches[:3]          # آخر 3 باتشات بس (حجم الريبو)
j.update({
    'versionCode': int(code),
    'versionName': name,
    'notes': notes,
    'apk': 'almotakhasess-store.apk',
    'force': j.get('force', True),
    'sha256': sha,
    'patches': patches,
})
open(p, 'w', encoding='utf-8').write(json.dumps(j, ensure_ascii=False, indent=1) + '\n')
print(json.dumps(j, ensure_ascii=False, indent=1))
PY

echo
echo "تم. الملفات: $OUT_APK + $VJSON ${PATCH_INFO:+و update/patch-*.patch}"
echo "الخطوة الجاية: git add update/ && git commit && git push  (الرفع على GitHub = النشر)"
