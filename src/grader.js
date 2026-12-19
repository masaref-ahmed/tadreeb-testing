/* مصحح الصياغة: مطابقة معنى محلية بالمرادفات وجذور الكلمات، مع تسامح في الأخطاء المطبعية */
(function () {
    'use strict';


    /* ================= تطبيع وجذور ================= */
    function norm(input) {
        return String(input || '').toLowerCase()
            .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
            .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
            .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/(.)\1{2,}/g, '$1').replace(/\s+/g, ' ').trim();
    }

    var PREFIX = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ب', 'ل', 'ف'];
    var SUFFIX = ['هما', 'هم', 'ها', 'كم', 'نا', 'ات', 'ون', 'ين', 'ان', 'يه', 'ية', 'ه', 'ي'];

    function stem(word) {
        var s = String(word || '');
        for (var i = 0; i < PREFIX.length; i += 1) {
            if (s.indexOf(PREFIX[i]) === 0 && s.length - PREFIX[i].length >= 3) { s = s.slice(PREFIX[i].length); break; }
        }
        for (var j = 0; j < SUFFIX.length; j += 1) {
            if (s.length > SUFFIX[j].length + 2 && s.slice(-SUFFIX[j].length) === SUFFIX[j]) { s = s.slice(0, -SUFFIX[j].length); break; }
        }
        return s;
    }

    function lev(a, b) {
        if (Math.abs(a.length - b.length) > 2) return 9;
        var prev = [], cur = [], i, j;
        for (j = 0; j <= b.length; j += 1) prev[j] = j;
        for (i = 1; i <= a.length; i += 1) {
            cur[0] = i;
            for (j = 1; j <= b.length; j += 1) {
                cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
            }
            prev = cur.slice();
        }
        return prev[b.length];
    }

    /* ================= مرادفات المفاهيم ================= */
    var SYNONYMS = [
        ['مخاطر', 'خطر', 'مخاطرة', 'خطورة', 'ريزي', 'خسارة محتملة'],
        ['أهم', 'أولوية', 'أولى', 'ترتيب', 'الأهم', 'يبدأ', 'البداية'],
        ['خطوات', 'خطوة', 'افتح', 'اضغط', 'جرب', 'تشغيل', 'إعادة إنتاج', 'تكرر', 'طريقة التكرار', 'دخلت', 'ضغطت', 'سجلت', 'عملت'],
        ['رابط', 'لينك', 'url', 'اللينك'],
        ['توثيق', 'سجل', 'مكتوب', 'تقرير', 'إثبات', 'دليل', 'صورة', 'لقطة'],
        ['تصعيد', 'أبلغ', 'بلغ', 'مسؤول', 'إدارة', 'رفعت', 'علمت الفريق'],
        ['مستخدم', 'مستخدمين', 'عميل', 'عملاء', 'زائر', 'ناس', 'المستخدمين'],
        ['بيانات', 'داتا', 'معلومات', 'داتابيز', 'قاعدة بيانات', 'البيانات'],
        ['انتظار', 'استنى', 'انتظر', 'ينتظر', 'وقت كافي', 'wait'],
        ['محدد', 'محددات', 'selector', 'locator', 'معرف', 'testid', 'data-testid'],
        ['أداء', 'سرعة', 'زمن الرد', 'وقت التحميل', 'بطيء', 'بطء', 'بطئ'],
        ['صلاحيات', 'صلاحية', 'إذن', 'تصريح', 'وصول', 'permission', 'مسموح'],
        ['مصادقة', 'تسجيل دخول', 'هوية', 'login', 'دخول', 'تحقق من الهوية'],
        ['اختبار', 'اختبارات', 'فحص', 'تجربة', 'تست', 'test'],
        ['عيب', 'عيوب', 'مشكلة', 'مشاكل', 'بق', 'خطأ', 'فشل', 'باج'],
        ['دفع', 'فلوس', 'مبلغ', 'سعر', 'رصيد', 'تحويل', 'شراء'],
        ['فريق', 'مطور', 'مطورين', 'تيم', 'زميل', 'قائد الفريق'],
        ['قرار', 'قرارك', 'يوافق', 'موافقة', 'صاحب القرار'],
        ['نطاق', 'تغطية', 'مغطى', 'مختبرش', 'مش مختبر', 'التغطية'],
        ['دليل', 'مثال', 'برهان', 'إثبات', 'صورة', 'سكرين'],
        ['نموذج', 'موديل', 'نمط', 'pattern', 'page object'],
        ['تشغيل تلقائي', 'ci', 'pipeline', 'دمج', 'pr', 'pull request'],
        ['بيانات تجريبية', 'بيانات الاختبار', 'seed', 'داتا تجريب', 'تنظيف'],
        ['تشفير', 'مشفر', 'https', 'ssl', 'حماية النقل'],
        ['كلمة مرور', 'باسورد', 'password', 'كلمة السر'],
        ['حقن', 'sql injection', 'injection', 'استعلام'],
        ['سكربت', 'script', 'كود', 'javascript', 'xss'],
        ['مستخدم عادي', 'مستخدم غير مصرح', 'غير مصرح', 'هاكر', 'مهاجم'],
        ['تقرير', 'ريبورت', 'report', 'ملاحظات'],
        ['سرعة الاستجابة', 'response time', 'زمن الاستجابة', 'استجابة'],
        ['حمل', 'load', 'ضغط', 'مستخدمين متزامنين', 'متزامن'],
        ['فشل', 'error', 'خطأ', 'أخطاء', 'crash', 'وقع'],
        ['عربي', 'مصري', 'عامية', 'لهجة'],
        ['إعادة المحاولة', 'retry', 'يحاول تاني', 'كرر'],
        ['وقت', 'مدة', 'أيام', 'يوم', 'ساعات'],
        ['تأجيل', 'نأجل', 'ندخل جزء', 'مرحلة أولى', 'بعدين'],
        ['شفافية', 'أقول', 'أبلغ', 'أوضح', 'أوضح للفريق'],
        ['مقارنة', 'أقارن', 'أراجع', 'مطابقة', 'أطابق']
    ];

    var SYN_INDEX = {};
    (function buildIndex() {
        SYNONYMS.forEach(function (group) {
            group.forEach(function (word) {
                var key = stem(norm(word).split(' ')[0]);
                if (!SYN_INDEX[key]) SYN_INDEX[key] = [];
                group.forEach(function (member) { if (SYN_INDEX[key].indexOf(member) === -1) SYN_INDEX[key].push(member); });
            });
        });
    }());

    function expand(term) {
        var t = norm(term);
        var first = stem(t.split(' ')[0]);
        return SYN_INDEX[first] || [];
    }

    function containsConcept(text, term) {
        var t = norm(term);
        if (!t) return false;
        var hay = ' ' + norm(text) + ' ';
        if (hay.indexOf(' ' + t + ' ') !== -1) return true;
        if (t.indexOf(' ') !== -1 && hay.indexOf(t) !== -1) return true;
        var words = hay.split(' ').filter(Boolean);
        var tw = t.split(' ');
        if (tw.length === 1) {
            var st = stem(tw[0]);
            for (var i = 0; i < words.length; i += 1) {
                var h = stem(words[i]);
                if (h === st) return true;
                if (st.length >= 4 && h.length > st.length && h.indexOf(st) !== -1) return true;
                if (st.length >= 4 && h.length >= 3 && Math.abs(h.length - st.length) <= 2 && lev(h, st) <= (st.length >= 7 ? 2 : 1)) return true;
            }
        }
        return false;
    }

    var NEGATIONS = ['مش', 'ما', 'لا', 'غير', 'مفيش', 'بدون', 'ملوش', 'ملها'];

    /* كلمات النص بجذورها */
    function words(text) {
        return norm(text).split(' ').filter(Boolean);
    }

    function isNegated(list, index) {
        var from = Math.max(0, index - 3);
        for (var i = from; i < index; i += 1) {
            var word = stem(list[i]);
            for (var j = 0; j < NEGATIONS.length; j += 1) {
                if (word === stem(NEGATIONS[j])) return true;
            }
        }
        return false;
    }

    /* كل مواضع كلمة المفهوم في النص، مع تجاهل اللي قبلها نفي */
    function occurrences(text, term) {
        var list = words(text);
        var t = norm(term);
        var found = [];
        if (!t) return found;
        if (t.indexOf(' ') !== -1) {
            if (norm(text).indexOf(t) !== -1) found.push(0);
            return found;
        }
        var st = stem(t);
        for (var i = 0; i < list.length; i += 1) {
            var w = stem(list[i]);
            var same = w === st || (st.length >= 4 && w.length > st.length && w.indexOf(st) !== -1);
            if (!same && st.length >= 4 && w.length >= 3 && Math.abs(w.length - st.length) <= 2) {
                same = lev(w, st) <= (st.length >= 7 ? 2 : 1);
            }
            if (same && !isNegated(list, i)) found.push(i);
        }
        return found;
    }

    /* مطابقة نقطة تصحيح: النص الأصلي، أو أي مرادف ليها */
    function match(text, terms) {
        var list = Array.isArray(terms) ? terms : [terms];
        for (var i = 0; i < list.length; i += 1) {
            if (containsConcept(text, list[i])) return true;
            var syn = expand(list[i]);
            for (var j = 0; j < syn.length; j += 1) {
                if (containsConcept(text, syn[j])) return true;
            }
        }
        return false;
    }

    function matchStrict(text, terms) {
        var list = Array.isArray(terms) ? terms : [terms];
        for (var i = 0; i < list.length; i += 1) {
            if (occurrences(text, list[i]).length) return true;
            var syn = expand(list[i]);
            for (var j = 0; j < syn.length; j += 1) {
                if (occurrences(text, syn[j]).length) return true;
            }
        }
        return false;
    }

    function wordCount(text) {
        return words(text).length;
    }

    window.Grader = {
        norm: norm,
        stem: stem,
        match: match,
        matchStrict: matchStrict,
        wordCount: wordCount,
        contains: containsConcept
    };
}());
