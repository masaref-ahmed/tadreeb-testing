# تدريب التستنج — السورس

تطبيق أندرويد تعليمي عربي (لهجة مصرية) لتعليم software testing من الصفر:
10 مستويات، كل مستوى فيه دروس شرح + تمرين + امتحان، وامتحان نهائي، وشهادة وبورتفوليو.
الواجهة HTML/CSS/JS جوه WebView، والتقدم بيتحفظ على الجهاز (localStorage).

**مفيش أي اتصال بالنت ولا بأي موديل ذكاء اصطناعي.** التطبيق بيطلب صفر أذونات،
والتصحيح كله كود محلي شغال أوفلاين.

## المجلدات

```
src/                     واجهة التطبيق (تتحط في assets وقت البناء)
  index.html             هيكل الصفحة
  style.css              التصميم
  data.js                المستويات، أسئلة «دفتر» (التطبيق اللي فيه عيوب)، الامتحان النهائي
  globals.js             حاويات المحتوى (LESSON_CONTENT / PRACTICES / EXAMS)
  lessons.js             دروس المستوى الأول
  level2.js … level10.js دروس وتمارين وامتحانات المستويات 2-10
  grader.js              مصحح الصياغة (مرادفات + جذور + تسامح مطبعي) — كود بالكامل
  app.js                 منطق التطبيق: الشاشات، التقدم، التصحيح، الشهادة
  fonts/                 خط Cairo (woff2) مدمج عشان يشتغل أوفلاين
android/
  AndroidManifest.xml    إعدادات التطبيق (من غير أي permission)
  res/                   أيقونة وشاشة البداية
  src/com/tadreeb/testing/MainActivity.java
                         WebView بيعرض الملفات المحلية
```

## إزاي تبني APK من غير Android Studio

محتاج JDK 17 و Android SDK (build-tools 34 و platform android-34).

```bash
cd android
BT=$ANDROID_HOME/build-tools/34.0.0
PLATFORM=$ANDROID_HOME/platforms/android-34/android.jar

cp ../src/*.html ../src/*.js ../src/*.css assets/
cp ../src/fonts/*.woff2 assets/fonts/

$BT/aapt2 compile --dir res -o build/res.zip
$BT/aapt2 link -o build/base.apk -I $PLATFORM --manifest AndroidManifest.xml \
  -A assets --java build/gen --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 12 --version-name 2.2 build/res.zip

javac -encoding UTF-8 -source 8 -target 8 -bootclasspath $PLATFORM \
  -d build/classes src/com/tadreeb/testing/MainActivity.java \
  build/gen/com/tadreeb/testing/R.java

$BT/d8 --release --lib $PLATFORM --min-api 24 --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q -u ../base.apk classes.dex)
$BT/zipalign -f -p 4 build/base.apk build/aligned.apk
$BT/apksigner sign --ks مفتاحك.jks --out app.apk build/aligned.apk
```

للتحديث على نفس الجهاز لازم نفس مفتاح التوقيع، وإلا لازم إلغاء تثبيت النسخة القديمة الأول.

## التصحيح (كود بالكامل، أوفلاين)

`grader.js` بيطبّع النص العربي (همزات، تاء مربوطة، تشكيل)، بيشيل السوابق واللواحق
(ال، و، ب، ها، ين…)، بيحوّل كل كلمة لجذرها، وبيطابق مع قاموس مرادفات لمفاهيم الاختبار.
وفيه تسامح مطبعي: مسافة تعديل واحدة للكلمات القصيرة، واتنين للكلمات الطويلة،
وتجميع الحروف المكررة، ومطابقة الكلمة الملزوقة.

كل نقطة في الـ rubric بتتحقق لو أي مرادف ليها موجود في الإجابة، والدرجة بتتحسب من عدد
النقاط المحققة، والشاشة بتوريه النقاط اللي لقطها والناقصة + إجابة نموذجية.

## تعديل المحتوى

- الدروس: `src/levelN.js` → `LESSON_CONTENT['N-i']` (عنوان، مقدمة، أقسام، مثال، سؤال سريع، خلاصة).
  لو القسم فيه كود، حط `code: true` عشان يتعرض في بوكس LTR.
- التمارين: `PRACTICES[N]` (حقول + rubric بكلمات/مرادفات).
- الامتحانات: `EXAMS[N]` (mcq + written + rubric).
- أي مستوى جديد لازم يتضاف في `data.js` (LEVELS) وفي `index.html` (script tag).
