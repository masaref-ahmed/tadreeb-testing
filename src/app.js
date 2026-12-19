/* تدريب التستنج — منطق التطبيق (تصميم: كلود، مبني على نفس الهوية) */
(function () {
    'use strict';

    /* ================= التخزين ================= */
    var STORE_KEY = 'qa.v2.state';
    var EXAM_STATE_KEY = 'qa.v2.examstate';
    var APP_VERSION = '2.10';

    function loadStore() {
        try {
            var raw = localStorage.getItem(STORE_KEY) || localStorage.getItem('qa.v1.state');
            var parsed = raw ? JSON.parse(raw) : null;
            return {
                reports: (parsed && parsed.reports) ? parsed.reports : {},
                exams: (parsed && parsed.exams) ? parsed.exams : {},
                name: (parsed && parsed.name) ? parsed.name : '',
                read: (parsed && parsed.read) ? parsed.read : {},
                practice: (parsed && parsed.practice) ? parsed.practice : {},
                quiz: (parsed && parsed.quiz) ? parsed.quiz : {},
                mistakes: (parsed && parsed.mistakes) ? parsed.mistakes : {},
                audio: (parsed && parsed.audio) ? parsed.audio : {},
                lab: (parsed && parsed.lab) ? parsed.lab : {},
                audioRate: (parsed && parsed.audioRate) ? parsed.audioRate : 1
            };
        } catch (error) {
            return { reports: {}, exams: {}, name: '', read: {}, practice: {}, quiz: {}, mistakes: {}, audio: {}, audioRate: 1, lab: {} };
        }
    }

    var store = loadStore();
    var storageOK = true;

    /* فحص إن الجهاز بيسمح بالحفظ، وإلا بنحذّر المتدرب بدل ما نضحك عليه */
    (function probeStorage() {
        try {
            localStorage.setItem('qa.probe', '1');
            localStorage.removeItem('qa.probe');
        } catch (error) {
            storageOK = false;
        }
    }());

    function saveStore() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
        catch (error) { storageOK = false; }
    }

    /* ================= أدوات ================= */
    var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
    function ar(value) {
        return String(value).replace(/\d/g, function (d) { return AR_DIGITS[Number(d)]; });
    }

    function esc(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function toAsciiDigits(text) {
        return String(text === undefined || text === null ? '' : text)
            .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
            .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    }

    function norm(input) {
        return toAsciiDigits(input).toLowerCase()
            .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
            .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
            .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    }

    function conceptMatch(text, terms) {
        if (window.Grader && window.Grader.matchStrict) return window.Grader.matchStrict(text, terms);
        if (window.Grader) return window.Grader.match(text, terms);
        var list = Array.isArray(terms) ? terms : [terms];
        return list.some(function (term) { return norm(text).indexOf(norm(term)) !== -1; });
    }

    function hit(text, term) {
        var t = norm(term);
        if (!t) return false;
        if (window.Grader && Grader.matchStrict) return Grader.matchStrict(text, [term]);
        return norm(text).indexOf(t) !== -1;
    }

    function weightOf(text, terms) {
        var sum = 0;
        for (var i = 0; i < terms.length; i += 1) {
            if (hit(text, terms[i])) sum += Math.max(1, norm(terms[i]).split(' ').length);
        }
        return sum;
    }

    function stepCount(text) {
        var clean = toAsciiDigits(text);
        var byLine = clean.split(/\n+/).filter(function (line) { return line.trim().length > 3; });
        if (byLine.length >= 2) return byLine.length;
        return clean.split(/(?:^|\s)\d+\s*[).\-]\s*/).filter(function (part) { return part.trim().length > 3; }).length;
    }

    /* ================= تقييم التقرير ================= */
    function gradeReport(report) {
        var full = [report.title, report.steps, report.actual, report.expected].join(' ');
        var best = null;
        for (var i = 0; i < BUGS.length; i += 1) {
            var bug = BUGS[i];
            var score = 2 * weightOf(full, bug.area) + 2 * weightOf(full, bug.badValue) + weightOf(full, bug.symptom);
            if (!best || score > best.score) best = { bug: bug, score: score };
        }
        if (!best || best.score < 3) {
            return { bugId: null, score: 0, items: [], summary: 'مش قادر أحدد انت بتتكلم عن أنهي حقل. اكتب اسم الحقل أو العنصر اللي فيه المشكلة في العنوان والخطوات.' };
        }
        var found = best.bug;
        var items = [];

        var titleOk = weightOf(report.title, found.area) >= 1 && (weightOf(report.title, found.symptom) + weightOf(report.title, found.badValue)) >= 1;
        items.push({ key: 'title', label: 'العنوان', ok: titleOk, note: titleOk ? 'العنوان بيقول الحقل وإيه اللي بيحصل.' : 'العنوان لازم يذكر الحقل والمشكلة في جملة واحدة. مثال: «' + found.titleExample + '».' });

        var steps = stepCount(report.steps);
        var specific = weightOf(report.steps, found.badValue) >= 1 || weightOf(report.steps, found.area) >= 1;
        var stepsOk = steps >= 2 && specific;
        items.push({ key: 'steps', label: 'خطوات إعادة الإنتاج', ok: stepsOk, note: stepsOk ? 'الخطوات مرقّمة وقابلة للتكرار (' + ar(steps) + ' خطوات).' : 'اكتب خطوتين على الأقل، كل واحدة في سطر، وتكتب القيمة اللي جربتها بالحرف. مثال:\n' + found.stepsExample });

        var happened = ['قبل', 'اتقبل', 'اتعمل', 'اتسجل', 'نجح', 'مفيش رساله', 'بدون رساله', 'ظهر', 'اتضاف', 'مرق', 'بيعدي'];
        var actualOk = (weightOf(report.actual, found.symptom) + weightOf(report.actual, found.badValue) + weightOf(report.actual, happened)) >= 1 && norm(report.actual).length >= 12;
        items.push({ key: 'actual', label: 'النتيجة الفعلية', ok: actualOk, note: actualOk ? 'مكتوب اللي حصل فعلًا من غير تفسير.' : 'اكتب اللي حصل بالظبط زي ما شفته: التطبيق عمل إيه؟ وقبل إيه؟ من غير كلام عن السبب أو الحل.' });

        var expectedOk = weightOf(report.expected, found.fix) >= 1;
        items.push({ key: 'expected', label: 'النتيجة المتوقعة', ok: expectedOk, note: expectedOk ? 'فيها اللي المفروض يحصل.' : 'اكتب اللي المفروض يحصل. مثال: «' + found.expectedExample + '».' });

        var severityOk = report.severity !== '' && found.severity.indexOf(report.severity) !== -1;
        items.push({ key: 'severity', label: 'الشدة', ok: severityOk, note: severityOk ? 'الشدة مناسبة لنوع العيب.' : 'الشدة المناسبة هنا ' + found.severity.join(' أو ') + '. الشدة بتقيس أثر العيب على الاستخدام.' });

        var total = 0;
        for (var j = 0; j < items.length; j += 1) {
            if (!items[j].ok) continue;
            total += items[j].key === 'steps' || items[j].key === 'expected' ? 25 : items[j].key === 'severity' ? 10 : 20;
        }
        return { bugId: found.id, score: total, items: items, summary: total >= 70 ? 'تقرير مقبول. ده الشكل اللي الفريق بيقدر يشتغل بيه.' : 'التقرير محتاج تعديل قبل ما يتحسب. شوف الناقص تحت.' };
    }

    function foundBugs() {
        return BUGS.filter(function (bug) {
            var saved = store.reports[bug.id];
            return saved && saved.score >= 70;
        });
    }

    function readCount() {
        return LEVELS[0].lessons.filter(function (lesson, index) {
            return lesson.kind === 'lesson' && store.read['1-' + index];
        }).length;
    }

    /* ================= أيقونات ================= */
    var ICONS = {
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/></svg>',
        road: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="6" cy="6" r="2.3"/><circle cx="6" cy="12" r="2.3"/><circle cx="6" cy="18" r="2.3"/><path d="M12 6h8M12 12h8M12 18h8"/></svg>',
        play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M8 5l11 7-11 7z"/></svg>',
        exam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
        cert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M9 14.5L7 21l5-2.6L17 21l-2-6.5"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="24" stroke-dashoffset="0"><path d="M5 13l4 4 10-11"/></svg>',
        lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8.5 10V7.5a3.5 3.5 0 017 0V10"/></svg>',
        soon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.8"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/></svg>',
        doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6"/></svg>',
        chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'
    };

    var COACH = '<svg width="76" height="84" viewBox="0 0 76 84" role="img" aria-label="المدرّب سامي">' +
        '<circle cx="38" cy="64" r="22" fill="#1F6F78"/>' +
        '<rect x="22" y="40" width="32" height="14" rx="7" fill="#F2C9A0"/>' +
        '<circle cx="38" cy="30" r="22" fill="#F2C9A0"/>' +
        '<path d="M16 26c0-14 10-20 22-20s22 6 22 20c-6-8-14-10-22-10s-16 2-22 10z" fill="#0F2A33"/>' +
        '<circle cx="28" cy="32" r="7" fill="#fff" stroke="#0F2A33" stroke-width="3"/>' +
        '<circle cx="48" cy="32" r="7" fill="#fff" stroke="#0F2A33" stroke-width="3"/>' +
        '<path d="M35 32h6" stroke="#0F2A33" stroke-width="3"/>' +
        '<circle class="eye" cx="28" cy="33" r="2.4" fill="#0F2A33"/><circle class="eye" cx="48" cy="33" r="2.4" fill="#0F2A33"/>' +
        '<path d="M30 44q8 7 16 0" stroke="#0F2A33" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<g class="glass"><circle cx="64" cy="58" r="8" fill="none" stroke="#FFC400" stroke-width="4"/><path d="M58 64l-8 8" stroke="#FFC400" stroke-width="4" stroke-linecap="round"/></g>' +
        '</svg>';

    var TABS = [
        { path: '/', label: 'الرئيسية', icon: 'home' },
        { path: '/map', label: 'الطريق', icon: 'road' },
        { path: '/level', label: 'المستوى', icon: 'play' },
        { path: '/exams', label: 'الامتحانات', icon: 'exam' },
        { path: '/certificate', label: 'الشهادة', icon: 'cert' }
    ];

    /* ================= التنقل ================= */
    function currentPath() {
        var hash = location.hash || '';
        if (hash.charAt(0) === '#') hash = hash.slice(1);
        return hash || '/';
    }

    function go(path) {
        if (currentPath() === path) render();
        else location.hash = path;
    }

    function renderTabs(path) {
        var active = path.indexOf('/exam') === 0 ? '/exams' : (path.indexOf('/lesson') === 0 || path.indexOf('/level') === 0) ? '/level' : path === '/portfolio' ? '/certificate' : path;
        document.getElementById('tabbar').innerHTML = TABS.map(function (tab) {
            var on = tab.path === active;
            return '<a class="tab' + (on ? ' active' : '') + '" href="#' + tab.path + '" data-tap' + (on ? ' aria-current="page"' : '') + '>' +
                ICONS[tab.icon] + '<span>' + esc(tab.label) + '</span></a>';
        }).join('');
    }

    function updateRing() {
        var lessonsTotal = 0;
        var lessonsRead = 0;
        var practicesDone = 0;
        var examsPassed = 0;
        LEVELS.forEach(function (level) {
            lessonsTotal += explainCount(level.n);
            lessonsRead += readCountFor(level.n);
            if (practiceDone(level.n)) practicesDone += 1;
            var exam = store.exams['level-' + level.n];
            if (exam && exam.passed) examsPassed += 1;
        });
        var final = store.exams['final'];
        var ratio = 0;
        if (lessonsTotal) ratio += (lessonsRead / lessonsTotal) * 0.45;
        ratio += (practicesDone / LEVELS.length) * 0.2;
        ratio += (examsPassed / LEVELS.length) * 0.25;
        if (final && final.passed) ratio += 0.1;
        var pct = final && final.passed ? 100 : Math.min(100, Math.round(ratio * 100));
        var ring = document.getElementById('ring');
        if (!ring) return;
        var c = 2 * Math.PI * 14;
        ring.querySelector('.val').setAttribute('stroke-dasharray', c.toFixed(1));
        ring.querySelector('.val').setAttribute('stroke-dashoffset', (c * (1 - pct / 100)).toFixed(1));
        ring.querySelector('text').textContent = ar(pct) + '٪';
    }

    /* ================= الرئيسية ================= */
    function formatDate(iso) {
        if (!iso) return '—';
        var date = new Date(iso);
        if (isNaN(date.getTime())) return '—';
        return ar(date.getDate()) + '/' + ar(date.getMonth() + 1) + '/' + ar(date.getFullYear());
    }

    /* أول حاجة لسه ما خلصتش: درس، تمرين، امتحان مستوى، امتحان نهائي، شهادة */
    function nextStep() {
        for (var i = 0; i < LEVELS.length; i += 1) {
            var level = LEVELS[i];
            var n = level.n;
            if (!levelUnlocked(n)) {
                return { path: '/map', label: 'روح للطريق', sub: 'المستوى ' + ar(n) + ' لسه مقفول' };
            }
            for (var j = 0; j < level.lessons.length; j += 1) {
                if (level.lessons[j].kind !== 'lesson') continue;
                if (!store.read[n + '-' + j]) {
                    return { path: '/lesson/' + n + '/' + j, label: 'كمّل من حيث ما وقفت', sub: 'المستوى ' + ar(n) + ' · ' + level.lessons[j].t };
                }
            }
            if (!practiceDone(n)) {
                return { path: '/level/' + n, label: 'كمّل من حيث ما وقفت', sub: 'المستوى ' + ar(n) + ' · التمرين' };
            }
            var exam = store.exams['level-' + n];
            if (!exam || !exam.passed) {
                return { path: '/exam/level-' + n, label: 'كمّل من حيث ما وقفت', sub: 'المستوى ' + ar(n) + ' · امتحان المستوى' };
            }
        }
        var final = store.exams['final'];
        if (!final || !final.passed) {
            return { path: '/exam/final', label: 'الامتحان النهائي', sub: 'خلّصت المستويات كلها · باقي الامتحان النهائي' };
        }
        return { path: '/certificate', label: 'شهادتك جاهزة', sub: 'اعرض الشهادة والبورتفوليو' };
    }

    function viewHome() {
        var found = foundBugs().length;
        var level = store.exams['level-1'];
        var final = store.exams['final'];
        var currentLevel = currentLevelNumber();
        var current = LEVELS[currentLevel - 1];
        var lessonsDone = levelDoneCount(currentLevel);

        var dots = '';
        for (var i = 0; i < BUGS.length; i += 1) dots += '<i class="' + (i < found ? 'on' : '') + '"></i>';

        var lessonDots = '';
        for (var j = 0; j < current.lessons.length; j += 1) {
            var on = j < lessonsDone;
            lessonDots += '<i class="' + (on ? 'on' : '') + '"></i>';
        }

        var road = LEVELS.map(function (item) {
            var unlocked = levelUnlocked(item.n);
            var cls = item.n === currentLevel ? 'cur' : unlocked ? '' : 'lock';
            return '<li class="' + cls + '" style="--i:' + (item.n - 1) + '" data-go="/level/' + item.n + '">' +
                '<span class="n"' + (item.n > 9 ? ' style="font-size:11px"' : '') + '>' + ar(item.n) + '</span>' + esc(item.title) +
                (item.n === currentLevel ? '<span class="here">إنت هنا</span>' : '') + '</li>';
        }).join('');
        road += '<li class="certstep" style="--i:10" data-go="/certificate"><span class="n">★</span><b>الشهادة والبورتفوليو</b></li>';

        var step = nextStep();

        return '<div class="coach" id="coach">' + COACH +
            '<div class="bubble" id="bubble">أهلاً يا بطل! أنا سامي مدرّبك. هنبدأ من الصفر، وكل درس هتطبّقه على طول.</div></div>' +
            '<div class="prog"><div class="row"><span>عيوب «دفتر» اللي لقيتها</span><span>' + ar(found) + ' من ' + ar(BUGS.length) + ' عيوب</span></div>' +
            '<div class="dots">' + dots + '</div></div>' +
            '<button class="btn" data-go="' + step.path + '">' + esc(step.label) + '</button>' +
            '<div class="sm" style="text-align:center;margin-top:8px">' + esc(step.sub) + '</div>' +
            '<div class="card lvl"><div class="top"><div><div class="sm">المستوى ' + ar(currentLevel) + ' من ' + ar(10) + '</div><h2>' + esc(current.title) + '</h2></div>' +
            '<span class="tag">' + ar(lessonsDone) + ' من ' + ar(current.lessons.length) + ' خلصت</span></div>' +
            '<div class="dots">' + lessonDots + '</div>' +
            '<div class="chips"><span>' + ar(explainCount(currentLevel)) + ' دروس شرح</span><span>كويز: ' + ar(quizDoneCount(currentLevel)) + ' من ' + ar(explainCount(currentLevel)) + '</span><span>' + (PRACTICES[currentLevel].type === 'app' ? 'تمرين على «دفتر»' : 'تمرين كتابة') + '</span><span>امتحان</span></div></div>' +
            '<h2 class="sec">طريقك لحد الشغل</h2>' +
            '<ul class="road">' + road + '</ul>' +
            '<div class="card" style="margin-top:16px" data-go="/review" data-tap><div class="sm">راجع الأخطاء</div><b style="font-size:15px">' +
            (Object.keys(store.mistakes || {}).length ? ar(Object.keys(store.mistakes).length) + ' سؤال محتاج مراجعة' : 'مفيش أسئلة غلطت فيها') + '</b></div>' +
            '<div class="card" style="margin-top:10px" data-go="/settings" data-tap><div class="sm">الإعدادات</div><b style="font-size:15px">تصدير التقدم · استيراد · تصفير</b></div>';
    }

    /* ================= الطريق ================= */
    function currentLevelNumber() {
        for (var n = 1; n <= LEVELS.length; n += 1) {
            if (!levelUnlocked(n)) return n - 1;
            var exam = store.exams['level-' + n];
            if (!exam || !exam.passed) return n;
        }
        return LEVELS.length;
    }

    function totalLessons() {
        var total = 0;
        LEVELS.forEach(function (level) { total += level.lessons.filter(function (l) { return l.kind === 'lesson'; }).length; });
        return total;
    }

    function viewMap() {
        var cur = currentLevelNumber();
        var items = LEVELS.map(function (item) {
            var unlocked = levelUnlocked(item.n);
            var cls = item.n === cur ? 'cur' : unlocked ? '' : 'lock';
            var go = unlocked ? ' data-go="/level/' + item.n + '"' : '';
            return '<li class="' + cls + '" style="--i:' + (item.n - 1) + '"' + go + '>' +
                '<span class="n"' + (item.n > 9 ? ' style="font-size:11px"' : '') + '>' + ar(item.n) + '</span>' + esc(item.title) +
                (item.n === cur ? '<span class="here">إنت هنا</span>' : unlocked ? '' : '<span class="kind">مقفول</span>') + '</li>';
        }).join('') + '<li class="certstep" style="--i:10" data-go="/certificate"><span class="n">★</span><b>الشهادة والبورتفوليو</b></li>';

        return '<button class="back" data-go="/">‹ الرئيسية</button>' +
            '<h2 class="sec" style="margin-top:0">طريقك لحد الشغل</h2>' +
            '<p class="sm">عشرة مستويات. كل مستوى فيه دروس شرح قصيرة، وتمرين على تطبيق فيه عيوب، وامتحان.</p>' +
            '<ul class="road" style="margin-top:14px">' + items + '</ul>' +
            '<div class="card" style="margin-top:18px"><div class="sm">الشغل الجاهز دلوقتي</div><b style="font-size:15px">' + ar(LEVELS.length) + ' مستويات كاملة: ' + ar(totalLessons()) + ' درس شرح، وتمرين بعد كل مستوى، وامتحان لكل مستوى وامتحان نهائي</b></div>';
    }

    /* ================= المستوى الأول ================= */
    function levelUnlocked(n) {
        if (OPEN_ALL) return true;
        if (n === 1) return true;
        var prev = store.exams['level-' + (n - 1)];
        return Boolean(prev && prev.passed);
    }

    /* عدد كويزات الدرس اللي اتجاوبت صح في المستوى */
    function quizDoneCount(n) {
        var total = 0;
        LEVELS[n - 1].lessons.forEach(function (item, i) {
            var saved = (store.quiz || {})[n + '-' + i];
            if (saved && saved.correct) total += 1;
        });
        return total;
    }

    /* ترتيب عرض مختلط لاختيارات الكويز، ثابت طول الجلسة */
    var quizOrders = {};
    function quizOrder(key, length) {
        var saved = quizOrders[key];
        if (!saved || saved.length !== length) {
            var order = [];
            for (var i = 0; i < length; i += 1) order.push(i);
            for (var k = order.length - 1; k > 0; k -= 1) {
                var r = Math.floor(Math.random() * (k + 1));
                var tmp = order[k];
                order[k] = order[r];
                order[r] = tmp;
            }
            quizOrders[key] = order;
            saved = order;
        }
        return saved;
    }

    function explainCount(n) {
        return LEVELS[n - 1].lessons.filter(function (lesson) { return lesson.kind === 'lesson'; }).length;
    }

    function readCountFor(n) {
        return LEVELS[n - 1].lessons.filter(function (lesson, index) {
            return lesson.kind === 'lesson' && store.read[n + '-' + index];
        }).length;
    }

    function allReadFor(n) {
        return readCountFor(n) === explainCount(n);
    }

    function practiceDone(n) {
        if (n === 1) return foundBugs().length >= 3;
        var saved = store.practice['level-' + n];
        return Boolean(saved && saved.score >= 70);
    }

    function levelDoneCount(n) {
        var exam = store.exams['level-' + n];
        return readCountFor(n) + (practiceDone(n) ? 1 : 0) + (exam && exam.passed ? 1 : 0);
    }

    function viewLevel(n) {
        if (!n || n < 1 || n > LEVELS.length || !LEVELS[n - 1]) return notFoundScreen();
        if (!levelUnlocked(n)) {
            return '<button class="back" data-go="/map">‹ الطريق</button>' +
                '<div class="card" style="margin-top:12px"><b style="font-size:16px">المستوى ' + ar(n) + ' لسه مقفول</b>' +
                '<p class="sm" style="margin-top:6px">خلّص المستوى ' + ar(n - 1) + ' وعدّي امتحانه، والمستوى ده هيتفتح لوحده.</p>' +
                '<div class="btn-row"><button class="btn" data-go="/level/' + (n - 1) + '">روح للمستوى ' + ar(n - 1) + '</button></div></div>';
        }
        var level = LEVELS[n - 1];
        var practice = PRACTICES[n];
        var exam = EXAMS[n];
        var examOpen = OPEN_ALL || (allReadFor(n) && practiceDone(n));
        var examResult = store.exams['level-' + n];

        var lessons = level.lessons.map(function (lesson, index) {
            var cls, icon, kind;
            if (lesson.kind === 'practice') {
                cls = practiceDone(n) ? 'done' : 'now';
                icon = practiceDone(n) ? ICONS.check : ar(index + 1);
                kind = practice.type === 'app' ? 'تمرين · تطبيق' : 'تمرين · كتابة';
            } else if (lesson.kind === 'exam') {
                cls = examOpen ? 'now' : 'locked';
                icon = examOpen ? ar(index + 1) : ICONS.lock;
                kind = examOpen ? 'امتحان · متاح' : 'بعد ' + ar(explainCount(n)) + ' دروس والتمرين';
            } else if (store.read[n + '-' + index]) {
                cls = 'done'; icon = ICONS.check; kind = 'شرح · اتقرأ';
            } else {
                cls = 'avail'; icon = ar(index + 1); kind = 'شرح';
            }
            return '<li class="' + cls + '" style="--i:' + index + '" data-lesson="' + index + '"><span class="st">' + icon + '</span>' + esc(lesson.t) + '<span class="kind">' + kind + '</span></li>';
        }).join('');

        var practiceBlock;
        if (practice.type === 'app') {
            var foundCount = foundBugs().length;
            var dots = '';
            for (var i = 0; i < BUGS.length; i += 1) dots += '<i class="' + (i < foundCount ? 'mark' : '') + '"></i>';
            practiceBlock = '<div class="task"><b>المطلوب:</b> شاشة إنشاء الحساب في «دفتر» فيها ' + ar(BUGS.length) + ' عيوب مزروعة. جرّب بيانات غلط في كل حقل، ولما تلاقي عيب اكتبه في تقرير.</div>' +
                '<div class="stage"><div class="mini" id="mini">' + miniAppHtml() + '</div></div>' +
                '<div class="counter"><b>لقيت <span id="c">' + ar(foundCount) + '</span> من ' + ar(BUGS.length) + ' عيوب</b><div class="dots" id="d">' + dots + '</div></div>' +
                '<button class="btn" id="log" data-tap>سجّل العيب</button>' +
                '<div class="toast" id="t" role="status" aria-live="polite">اختار حقل وشوف التطبيق بيعمل إيه</div>' +
                '<div id="report-slot"></div>';
        } else {
            var saved = store.practice['level-' + n];
            practiceBlock = '<div class="task"><b>المطلوب:</b> ' + esc(practice.brief) + '</div>' +
                '<div class="card" id="exercise" style="margin-top:12px">' +
                practice.fields.map(function (field) {
                    return '<div class="field"><label for="p-' + field.key + '">' + esc(field.label) + '</label>' +
                        '<textarea class="inp" id="p-' + field.key + '" dir="auto" placeholder="' + esc(field.hint) + '"></textarea></div>';
                }).join('') +
                '<button class="btn" id="p-submit" data-tap>قيّم إجاباتي</button>' +
                '<div id="p-result">' + (saved ? '<div class="grade"><div class="grade-score">درجتك السابقة ' + ar(saved.score) + ' من ' + ar(100) + '</div></div>' : '') + '</div></div>';
        }

        return '<button class="back" data-go="/map">‹ المستوى ' + ar(n) + ' · ' + esc(level.title) + '</button>' +
            '<div class="prog" style="margin-top:10px"><div class="row"><span>كويزات الدرس</span><span>' + ar(quizDoneCount(n)) + ' من ' + ar(explainCount(n)) + '</span></div></div>' +
            '<ul class="lessons">' + lessons + '</ul>' +
            practiceBlock +
            '<div class="btn-row" style="margin-top:18px">' +
            (examOpen
                ? '<button class="btn secondary" data-go="/exam/level-' + n + '">امتحان المستوى' + (examResult ? ' · أفضل درجة ' + ar(examResult.best) : '') + '</button>'
                : '<button class="btn secondary" disabled>الامتحان بيفتح بعد الدروس والتمرين</button>') +
            '</div>';
    }

    function miniAppHtml() {
        function field(key, label, type, hint) {
            var mode = key === 'phone' ? ' inputmode="tel"' : key === 'email' ? ' inputmode="email"' : '';
            return '<div><label class="lab" for="f-' + key + '">' + esc(label) + '</label>' +
                '<input class="inp" id="f-' + key + '" type="' + type + '" dir="auto" autocomplete="off"' + mode + '>' +
                (hint ? '<div class="sm" style="font-size:11px;margin:-4px 0 6px">' + esc(hint) + '</div>' : '') +
                '<div class="err" id="e-' + key + '"></div></div>';
        }
        return '<div class="app"><span class="logo">د</span>دفتر</div>' +
            field('name', 'الاسم بالكامل', 'text') +
            field('email', 'البريد الإلكتروني', 'text') +
            field('phone', 'رقم الموبايل', 'text') +
            field('password', 'كلمة المرور', 'password', '٨ حروف على الأقل وفيها رقم') +
            field('confirm', 'تأكيد كلمة المرور', 'password') +
            '<label class="check" style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;margin:4px 0 8px">' +
            '<input type="checkbox" id="f-terms" style="width:18px;height:18px"> موافق على الشروط</label>' +
            '<div class="err" id="e-terms"></div>' +
            '<button class="fake" id="f-submit">إنشاء حساب جديد لتطبيق دفتر الآن</button>' +
            '<div id="f-success"></div>';
    }

    function bindMiniApp() {
        var submit = document.getElementById('f-submit');
        if (!submit) return;
        function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
        function setErr(key, message) { var el = document.getElementById('e-' + key); if (el) el.textContent = message || ''; }

        submit.addEventListener('click', function () {
            ['name', 'email', 'phone', 'password', 'confirm', 'terms'].forEach(function (k) { setErr(k, ''); });
            var name = val('f-name'), email = val('f-email'), phone = val('f-phone'), password = val('f-password');
            var terms = document.getElementById('f-terms').checked;
            var errors = {};
            function add(key, message) { (errors[key] = errors[key] || []).push(message); }

            if (!name.trim()) add('name', 'اكتب الاسم بالكامل');
            if (!email.trim()) add('password', 'من فضلك اكتب البريد الإلكتروني');
            else if (email.indexOf('@') === -1) add('email', 'البريد الإلكتروني مش صحيح');
            if (!phone.trim()) add('phone', 'اكتب رقم الموبايل');
            else if (phone.length !== 11) add('phone', 'رقم الموبايل لازم يكون 11 رقم');
            if (!password) add('password', 'اكتب كلمة المرور');
            if (!terms) add('terms', 'لازم توافق على الشروط');

            var keys = Object.keys(errors);
            if (keys.length) {
                keys.forEach(function (k) { setErr(k, errors[k].join('\n')); });
                document.getElementById('f-success').innerHTML = '';
                toast('التطبيق مش راضي يسجل، شوف الرسائل اللي ظهرت');
                return;
            }
            document.getElementById('f-success').innerHTML = '<div class="okbox">تم إنشاء الحساب<br>الاسم: ' + esc(name) + '<br>الإيميل: ' + esc(email) + '<br>الموبايل: ' + esc(phone) + '</div>';
            toast('اتعمل حساب فعلًا. راجع كل حقل: هل المفروض كان يقبل كده؟');
        });
    }

    function toast(message) {
        var el = document.getElementById('t');
        if (!el) return;
        el.textContent = message;
        el.classList.remove('show');
        void el.offsetWidth;
        el.classList.add('show');
    }

    function reportFormHtml() {
        return '<div class="sheet card">' +
            '<div class="field"><label for="r-title">عنوان العيب</label><input class="inp" id="r-title" dir="auto" placeholder="جملة واحدة: الحقل وإيه اللي بيحصل"></div>' +
            '<div class="field"><label for="r-steps">خطوات إعادة الإنتاج</label><textarea class="inp" id="r-steps" dir="auto" placeholder="1. افتح الشاشة&#10;2. اكتب ...&#10;3. اضغط ..."></textarea></div>' +
            '<div class="field"><label for="r-actual">النتيجة الفعلية</label><textarea class="inp" id="r-actual" dir="auto"></textarea></div>' +
            '<div class="field"><label for="r-expected">النتيجة المتوقعة</label><textarea class="inp" id="r-expected" dir="auto"></textarea></div>' +
            '<div class="field"><span class="lab" style="display:block;margin-bottom:6px">الشدة</span><div class="chips pick" id="r-sev">' +
            SEVERITIES.map(function (value) { return '<button type="button" class="chipbtn" data-sev="' + esc(value) + '" data-tap>' + esc(value) + '</button>'; }).join('') +
            '</div></div>' +
            '<button class="btn" id="r-submit" data-tap>قيّم التقرير</button>' +
            '<div id="r-result"></div></div>';
    }

    function bindReport() {
        var severity = '';
        var chips = document.querySelectorAll('#r-sev .chipbtn');
        for (var i = 0; i < chips.length; i += 1) {
            chips[i].addEventListener('click', function (event) {
                severity = event.currentTarget.getAttribute('data-sev');
                for (var j = 0; j < chips.length; j += 1) chips[j].classList.remove('on');
                event.currentTarget.classList.add('on');
            });
        }
        document.getElementById('r-submit').addEventListener('click', function () {
            var report = {
                title: document.getElementById('r-title').value,
                steps: document.getElementById('r-steps').value,
                actual: document.getElementById('r-actual').value,
                expected: document.getElementById('r-expected').value,
                severity: severity
            };
            var grade = gradeReport(report);
            if (grade.bugId) {
                var previous = store.reports[grade.bugId];
                if (!previous || grade.score > previous.score) {
                    store.reports[grade.bugId] = { score: grade.score, title: report.title.trim(), severity: severity, at: new Date().toISOString() };
                    saveStore();
                    var found = foundBugs().length;
                    document.getElementById('c').textContent = ar(found);
                    var dots = document.querySelectorAll('#d i');
                    for (var k = 0; k < dots.length; k += 1) dots[k].classList.toggle('mark', k < found);
                    updateRing();
                }
            }
            var checks = grade.items.map(function (item, index) {
                return '<li style="--i:' + index + '"><span class="' + (item.ok ? 'ok' : 'no') + '">' + (item.ok ? '✓' : '✗') + '</span><p><b>' + esc(item.label) + ':</b> ' + esc(item.note) + '</p></li>';
            }).join('');
            document.getElementById('r-result').innerHTML = '<div class="grade"><div class="grade-score">درجة التقرير ' + ar(grade.score) + ' من ' + ar(100) + '</div>' +
                '<div class="sm" style="margin:4px 0 0">' + esc(grade.summary) + '</div>' +
                (checks ? '<ul class="checks">' + checks + '</ul>' : '') +
                (grade.bugId ? '<div class="sm" style="margin-top:10px">اتسجل كعيب من عيوب المستوى.</div>' : '') + '</div>';
            document.getElementById('r-result').scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    }

    /* ================= الامتحانات ================= */
    function viewExams() {
        var final = store.exams['final'];
        var found = foundBugs().length;

        var allLevelsPassed = LEVELS.every(function (level) {
            var result = store.exams['level-' + level.n];
            return Boolean(result && result.passed);
        });

        var cards = LEVELS.map(function (level) {
            var result = store.exams['level-' + level.n];
            var open = levelUnlocked(level.n);
            var exam = EXAMS[level.n];
            var count = exam ? exam.mcq.length : 0;
            var note = level.n === 1 ? 'عيوب لقطتها: ' + ar(found) + ' من ' + ar(BUGS.length) + '.' : 'النجاح يفتح المستوى اللي بعده.';
            var button = open
                ? '<button class="btn' + (result ? ' secondary' : '') + '" data-go="/exam/level-' + level.n + '" data-tap>' + (result ? 'حاول تاني' : 'ابدأ الامتحان') + '</button>'
                : '<button class="btn secondary" disabled aria-disabled="true">يتفتح بعد المستوى ' + ar(level.n - 1) + '</button>';
            return '<div class="card" style="margin-top:12px' + (open ? '' : ';opacity:.62') + '">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:15px">المستوى ' + ar(level.n) + ' · ' + esc(level.title) + '</b>' +
                '<span class="tag">' + (result ? ar(result.best) + ' من ' + ar(100) : open ? 'متاح' : 'مقفول') + '</span></div>' +
                '<p class="sm" style="margin-top:6px">' + ar(count) + ' أسئلة اختيار من متعدد وسؤال كتابي. ' + note + '</p>' +
                '<div class="btn-row">' + button + '</div></div>';
        }).join('');

        return '<h2 class="sec" style="margin-top:0">الامتحانات</h2>' +
            '<p class="sm">امتحان قصير بعد كل مستوى، وامتحان نهائي شامل شرط قبل الشهادة. النجاح من ' + ar(70) + '٪، وإعادة المحاولة مفتوحة.</p>' +
            cards +
            '<div class="card" style="margin-top:18px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:16px">الامتحان النهائي</b>' +
            '<span class="tag">' + (final ? ar(final.best) + ' من ' + ar(100) : 'لسه') + '</span></div>' +
            '<p class="sm" style="margin-top:6px">' + ar(FINAL_EXAM.mcq.length) + ' أسئلة وسؤالين كتابيين، بيغطي المستويات العشرة. ' +
            (allLevelsPassed ? '' : 'بيفتح بعد ما تعدّي امتحانات المستويات العشرة.') + '</p>' +
            '<div class="btn-row">' + (allLevelsPassed
                ? '<button class="btn secondary" data-go="/exam/final" data-tap>' + (final ? 'حاول تاني' : 'ابدأ الامتحان النهائي') + '</button>'
                : '<button class="btn secondary" disabled aria-disabled="true">مقفول لحد ما تخلّص المستويات</button>') + '</div></div>';
    }

    var examState = null;

    function loadExamState() {
        if (examState) return examState;
        try {
            examState = JSON.parse(localStorage.getItem(EXAM_STATE_KEY) || '{}') || {};
        } catch (error) {
            examState = {};
        }
        return examState;
    }

    function saveExamState() {
        try { localStorage.setItem(EXAM_STATE_KEY, JSON.stringify(examState || {})); } catch (error) { /* ignored */ }
    }

    function examStore(exam) {
        var all = loadExamState();
        if (!all[exam.id]) all[exam.id] = { answers: {}, written: {}, result: null };
        return all[exam.id];
    }

    /* ترتيب عرض مختلط لكل سؤال، ثابت طول الجلسة، مع الاحتفاظ برقم الإجابة الصح */
    function shuffledOrder(state, id, length) {
        if (!state.order) state.order = {};
        var saved = state.order[id];
        if (!saved || saved.length !== length) {
            var order = [];
            for (var i = 0; i < length; i += 1) order.push(i);
            for (var k = order.length - 1; k > 0; k -= 1) {
                var r = Math.floor(Math.random() * (k + 1));
                var tmp = order[k];
                order[k] = order[r];
                order[r] = tmp;
            }
            state.order[id] = order;
            saved = order;
        }
        return saved;
    }

    function viewExam(exam) {
        var state = examStore(exam);
        var total = exam.mcq.length + exam.written.length;
        var answered = exam.mcq.filter(function (q) { return state.answers[q.id] !== undefined; }).length +
            exam.written.filter(function (q) { return (state.written[q.id] || '').trim().length > 10; }).length;
        var previous = store.exams[exam.id];
        var allAnswered = exam.mcq.every(function (q) { return state.answers[q.id] !== undefined; });

        var dots = '';
        for (var i = 0; i < total; i += 1) dots += '<i class="' + (i < answered ? 'on' : '') + '"></i>';

        var questions = exam.mcq.map(function (q, index) {
            var chosen = state.answers[q.id];
            var order = shuffledOrder(state, q.id, q.options.length);
            var options = order.map(function (oi) {
                var cls = 'opt';
                if (state.result) { if (oi === q.answer) cls += ' correct'; else if (chosen === oi) cls += ' wrong'; }
                else if (chosen === oi) cls += ' on';
                return '<button type="button" class="' + cls + '" data-q="' + q.id + '" data-i="' + oi + '" data-tap' + (state.result ? ' disabled' : '') + '>' +
                    '<span class="bullet"></span><span>' + esc(q.options[oi]) + '</span></button>';
            }).join('');
            return '<div class="q"><div class="q-text"><span class="q-num">' + ar(index + 1) + '</span><span>' + esc(q.q) + '</span></div>' +
                options + (state.result ? '<p class="why">' + esc(q.why) + '</p>' : '') + '</div>';
        }).join('');

        var written = exam.written.map(function (q) {
            var grade = state.result ? state.result.writtenGrades[q.id] : null;
            return '<div class="q"><div class="q-text">' + esc(q.q) + '</div><p class="sm">' + esc(q.hint) + '</p>' +
                '<textarea class="inp" data-w="' + q.id + '" dir="auto"' + (state.result ? ' disabled' : '') + ' placeholder="اكتب إجابتك هنا">' + esc(state.written[q.id] || '') + '</textarea>' +
                (grade ? '<div class="written-result"><p><b>نقاط لقطتها:</b> ' + (grade.matched.length ? esc(grade.matched.join('، ')) : 'مفيش') + '</p>' +
                    (grade.missed.length ? '<p><b>نقاط ناقصة:</b> ' + esc(grade.missed.join('، ')) + '</p>' : '') +
                    (grade.thin ? '<p><b>ملاحظة:</b> الإجابة قصيرة على عدد النقاط، فمحتاجة شرح أكتر لكل نقطة.</p>' : '') +
                    '<p><b>إجابة نموذجية:</b></p><p>' + esc(q.model) + '</p></div>' : '') + '</div>';
        }).join('');

        var result = '';
        if (state.result) {
            result = '<h2 class="sec">' + (state.result.passed ? 'عدّيت الامتحان 🎉' : 'الدرجة أقل من الحد') + '</h2>' +
                '<div class="card"><div class="grade-score" style="font-size:24px">' + ar(state.result.score) + ' من ' + ar(100) + '</div>' +
                '<ul class="score-lines" style="margin-top:8px"><li>اختيار من متعدد: ' + ar(state.result.mcq) + ' من ' + ar(80) + '</li>' +
                '<li>السؤال الكتابي: ' + ar(state.result.writtenScore) + ' من ' + ar(20) + '</li></ul>' +
                '<p class="sm">' + (state.result.passed ? 'الدرجة اتسجلت في تقدمك.' :
                    (state.result.score >= 70 ? 'المجموع كويس، بس الجزء الكتابي أقل من الحد (' + ar(state.result.writtenMinimum) + ' من ' + ar(20) + '). اكتب إجابة أوضح وجرب تاني.' :
                     'راجع الأسئلة وجرب تاني، المحاولة مفتوحة.')) + '</p>' +

                '<div class="btn-row"><button class="btn" id="exam-retry" data-tap>حاول تاني</button>' +
                (state.result.passed && exam.id === 'level-1' ? '<button class="btn secondary" data-go="/exam/final">الامتحان النهائي</button>' : '') +
                (state.result.passed && exam.id === 'final' ? '<button class="btn secondary" data-go="/certificate">الشهادة</button>' : '') +
                '</div></div>';
        } else {
            result = '<div class="btn-row"><button class="btn" id="exam-submit" data-tap' + (allAnswered ? '' : ' disabled') + '>سلّم الامتحان</button></div>' +
                (allAnswered ? '' : '<p class="sm" style="text-align:center;margin-top:8px">جاوب على كل أسئلة الاختيار الأول.</p>');
        }

        return '<button class="back" data-go="/exams">‹ الامتحانات</button>' +
            '<h2 class="sec" style="margin-top:0">' + esc(exam.title) + '</h2>' +
            '<p class="sm">' + esc(exam.intro) + '</p>' +
            '<div class="prog" style="margin-top:14px"><div class="row"><span>اتجاوب</span><span>' + ar(answered) + ' من ' + ar(total) + '</span></div><div class="dots">' + dots + '</div></div>' +
            (previous ? '<p class="sm">محاولاتك: ' + ar(previous.attempts) + ' · أفضل درجة: ' + ar(previous.best) + ' من ' + ar(100) + '</p>' : '') +
            '<h2 class="sec">اختيار من متعدد</h2><div class="card">' + questions + '</div>' +
            '<h2 class="sec">سؤال كتابي</h2><div class="card">' + written + '</div>' +
            result;
    }

    /* تصحيح إجابة كتابية: نقاط المحتوى + حد أدنى للكلام + منع حشو المرادفات */
    function scoreAnswer(rubric, need, answer) {
        var text = String(answer || '');
        var words = window.Grader && Grader.wordCount ? Grader.wordCount(text) : norm(text).split(' ').filter(Boolean).length;
        var matched = [];
        var missed = [];
        if (words < 5) {
            rubric.forEach(function (item) { missed.push(item.label); });
            return { matched: matched, missed: missed, words: words, thin: true };
        }
        rubric.forEach(function (item) {
            if (conceptMatch(text, item.any)) matched.push(item.label);
            else missed.push(item.label);
        });
        /* كل نقطة محتاجة سياق: ٦ كلمات على الأقل لكل نقطة، وإلا بنحسب اللي النص يستحقه */
        var allowed = Math.max(1, Math.floor(words / 6));
        var thin = false;
        if (matched.length > allowed) {
            thin = true;
            var dropped = matched.splice(allowed);
            dropped.forEach(function (label) { missed.push(label); });
        }
        return { matched: matched, missed: missed, words: words, thin: thin, need: need };
    }

    function submitExam(exam, state) {
        var mcqPoints = 80 / exam.mcq.length;
        var writtenPoints = 20 / exam.written.length;
        var correct = exam.mcq.filter(function (q) { return state.answers[q.id] === q.answer; }).length;
        var mcq = correct * mcqPoints;
        exam.mcq.forEach(function (q) {
            if (state.answers[q.id] !== q.answer) store.mistakes[q.id] = true;
            else delete store.mistakes[q.id];
        });
        var writtenGrades = {};
        var writtenScore = 0;

        exam.written.forEach(function (q) {
            var answer = state.written[q.id] || '';
            var graded = scoreAnswer(q.rubric, q.need, answer);
            writtenGrades[q.id] = { matched: graded.matched, missed: graded.missed, thin: graded.thin, words: graded.words };
            writtenScore += graded.matched.length >= q.need ? writtenPoints : (graded.matched.length / q.need) * writtenPoints;
        });

        var score = Math.round(mcq + writtenScore);
        var writtenMinimum = 10;
        var passed = score >= 70 && Math.round(writtenScore) >= writtenMinimum;
        state.result = { score: score, passed: passed, mcq: Math.round(mcq), writtenScore: Math.round(writtenScore), writtenGrades: writtenGrades, writtenMinimum: writtenMinimum };
        saveExamResult(exam, state.result);
        saveStore();
        saveExamState();
        render();
    }

    function saveExamResult(exam, result) {
        var previous = store.exams[exam.id];
        var passed = (typeof result.passed === 'boolean' ? result.passed : result.score >= 70) || Boolean(previous && previous.passed);
        store.exams[exam.id] = {
            best: Math.max(result.score, previous ? previous.best : 0),
            last: result.score,
            attempts: (previous ? previous.attempts : 0) + 1,
            passed: passed,
            passedAt: (previous && previous.passedAt) || (passed ? new Date().toISOString() : '')
        };
    }


    /* ================= مراجعة الأخطاء ================= */
    function mistakeItems() {
        var items = [];
        var examsById = {};
        LEVELS.forEach(function (level) {
            var exam = EXAMS[level.n];
            if (exam) exam.mcq.forEach(function (q) { examsById[q.id] = { q: q, where: 'امتحان المستوى ' + ar(level.n) }; });
        });
        FINAL_EXAM.mcq.forEach(function (q) { examsById[q.id] = { q: q, where: 'الامتحان النهائي' }; });

        Object.keys(store.mistakes || {}).forEach(function (key) {
            if (key.indexOf('quiz-') === 0) {
                var parts = key.split('-');
                var levelNumber = Number(parts[1]);
                var index = Number(parts[2]);
                var content = LESSON_CONTENT[levelNumber + '-' + index];
                if (!content || !content.quiz) return;
                items.push({
                    where: 'كويز المستوى ' + ar(levelNumber),
                    q: content.quiz.q,
                    answer: content.quiz.options[content.quiz.answer],
                    why: content.quiz.why
                });
                return;
            }
            var entry = examsById[key];
            if (!entry) return;
            items.push({
                where: entry.where,
                q: entry.q.q,
                answer: entry.q.options[entry.q.answer],
                why: entry.q.why
            });
        });
        return items;
    }

    function viewReview() {
        var items = mistakeItems();
        var body = items.length ? items.map(function (item, index) {
            return '<div class="card" style="margin-top:10px"><div class="sm">' + esc(item.where) + '</div>' +
                '<b style="font-size:14px">' + esc(item.q) + '</b>' +
                '<p class="sm" style="margin-top:6px"><b>الإجابة الصح:</b> ' + esc(item.answer) + '</p>' +
                '<p class="sm">' + esc(item.why) + '</p></div>';
        }).join('') : '<p class="sm">مفيش أسئلة غلطت فيها لحد دلوقتي. أول ما تغلط في كويز أو امتحان، السؤال هيظهر هنا مع الإجابة الصح.</p>';

        return '<button class="back" data-go="/">‹ الرئيسية</button>' +
            '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">راجع الأخطاء</h1>' +
            '<p class="sm">الأسئلة اللي غلطت فيها في الكويزات والامتحانات، مع الإجابة الصح والسبب.</p>' +
            '<h2 class="sec">عندك ' + ar(items.length) + ' سؤال</h2>' + body;
    }

    /* ================= الإعدادات ================= */
    function viewSettings() {
        var state = {};
        try { state = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (error) { state = {}; }
        var entries = Object.keys(state.reports || {}).length + Object.keys(state.exams || {}).length;
        return '<button class="back" data-go="/">‹ الرئيسية</button>' +
            '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">الإعدادات</h1>' +
            '<div class="card" style="margin-top:10px"><div class="sm">إصدار التطبيق</div><b>' + esc(APP_VERSION) + '</b>' +
            '<p class="sm" style="margin-top:6px">التطبيق شغال أوفلاين بالكامل. تقدمك محفوظ على الجهاز ده بس (' + ar(entries) + ' عنصر محفوظ).</p></div>' +
            '<div class="card" style="margin-top:12px"><b>تصدير التقدم</b>' +
            '<p class="sm" style="margin-top:6px">انسخ النص ده واحفظه في أي مكان، وتقدر ترجعه على جهاز تاني.</p>' +
            '<textarea class="inp" id="set-export" dir="ltr" readonly rows="4">' + esc(JSON.stringify(state)) + '</textarea>' +
            '<div class="btn-row"><button class="btn secondary" id="set-copy" data-tap>حدد الكل</button></div></div>' +
            '<div class="card" style="margin-top:12px"><b>استيراد تقدم</b>' +
            '<p class="sm" style="margin-top:6px">الصق النص اللي صدّرته، وهيحل محل التقدم الحالي.</p>' +
            '<textarea class="inp" id="set-import" dir="ltr" rows="4" placeholder="{...}"></textarea>' +
            '<div class="btn-row"><button class="btn secondary" id="set-load" data-tap>استورد</button></div>' +
            '<p class="sm" id="set-msg" role="status" aria-live="polite"></p></div>' +
            '<div class="card" style="margin-top:12px"><b>تصفير التقدم</b>' +
            '<p class="sm" style="margin-top:6px">بيمسح كل حاجة: التقارير، الدرجات، الشهادة. مفيش رجوع بعد التأكيد.</p>' +
            '<div class="btn-row"><button class="btn secondary" id="set-reset" data-tap>صفّر التقدم</button></div>' +
            '<div id="set-reset-box"></div></div>';
    }

    function bindSettings() {
        var copy = document.getElementById('set-copy');
        var load = document.getElementById('set-load');
        var reset = document.getElementById('set-reset');
        var message = document.getElementById('set-msg');

        if (copy) copy.addEventListener('click', function () {
            var box = document.getElementById('set-export');
            box.focus();
            box.select();
            try { document.execCommand('copy'); message.textContent = 'النص اتنسخ. احفظه في مكان آمن.'; }
            catch (error) { message.textContent = 'انسخ النص يدوي، هو متحدد على الشاشة.'; }
        });

        if (load) load.addEventListener('click', function () {
            var raw = (document.getElementById('set-import').value || '').trim();
            if (!raw) { message.textContent = 'الصق النص الأول.'; return; }
            try {
                var parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object' || (!parsed.exams && !parsed.reports && !parsed.read)) {
                    message.textContent = 'النص ده مش تقدم صالح للتطبيق.';
                    return;
                }
                store = loadStoreFrom(parsed);
                saveStore();
                message.textContent = 'اتستورد. التقدم بقى زي النص اللي لصقته.';
                render();
            } catch (error) {
                message.textContent = 'النص مش JSON صالح.';
            }
        });

        if (reset) reset.addEventListener('click', function () {
            var box = document.getElementById('set-reset-box');
            box.innerHTML = '<div class="card" style="margin-top:10px;border-color:#E0B4B4"><b>متأكد؟</b>' +
                '<p class="sm" style="margin-top:6px">ده هيمسح كل تقدمك نهائي.</p>' +
                '<div class="btn-row"><button class="btn" id="set-reset-yes" data-tap>أيوه، صفّر</button>' +
                '<button class="btn secondary" id="set-reset-no" data-tap>لا، رجعني</button></div></div>';
            document.getElementById('set-reset-yes').addEventListener('click', function () {
                store = { reports: {}, exams: {}, name: '', read: {}, practice: {}, quiz: {}, mistakes: {} };
                examState = {};
                saveStore();
                saveExamState();
                render();
                toast('اتصفّر التقدم');
            });
            document.getElementById('set-reset-no').addEventListener('click', function () {
                box.innerHTML = '';
            });
        });
    }

    function loadStoreFrom(parsed) {
        return {
            reports: parsed.reports || {},
            exams: parsed.exams || {},
            name: parsed.name || '',
            read: parsed.read || {},
            practice: parsed.practice || {},
            quiz: parsed.quiz || {},
            mistakes: parsed.mistakes || {},
            audio: parsed.audio || {},
            audioRate: parsed.audioRate || 1,
            lab: parsed.lab || {}
        };
    }

    /* ================= صورة الشهادة والبورتفوليو ================= */
    function certificateImage() {
        var canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 850;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#EEF3F4';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#0F2A33';
        ctx.fillRect(40, 40, canvas.width - 80, canvas.height - 80);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(70, 70, canvas.width - 140, canvas.height - 140);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#1F6F78';
        ctx.font = 'bold 34px Cairo, sans-serif';
        ctx.fillText('تدريب التستنج: من الصفر لشغل', canvas.width / 2, 190);
        ctx.fillStyle = '#0F2A33';
        ctx.font = 'bold 56px Cairo, sans-serif';
        ctx.fillText('شهادة إتمام', canvas.width / 2, 275);

        ctx.font = '28px Cairo, sans-serif';
        ctx.fillStyle = '#4A6A70';
        ctx.fillText('بتشهد المنصة إن', canvas.width / 2, 350);
        ctx.fillStyle = '#0F2A33';
        ctx.font = 'bold 52px Cairo, sans-serif';
        ctx.fillText(store.name || '', canvas.width / 2, 430);

        ctx.font = '26px Cairo, sans-serif';
        ctx.fillStyle = '#4A6A70';
        ctx.fillText('أتمّ بنجاح ١٠ مستويات في اختبار البرمجيات', canvas.width / 2, 500);

        var final = store.exams['final'];
        ctx.fillStyle = '#1F6F78';
        ctx.font = 'bold 40px Cairo, sans-serif';
        ctx.fillText((final ? ar(final.best) : '—') + ' من ' + ar(100), canvas.width / 2, 600);
        ctx.font = '22px Cairo, sans-serif';
        ctx.fillStyle = '#4A6A70';
        ctx.fillText('الدرجة', canvas.width / 2, 640);
        ctx.fillText(final ? formatDate(final.passedAt) : '—', canvas.width / 2, 700);

        ctx.beginPath();
        ctx.arc(canvas.width / 2, 762, 32, 0, Math.PI * 2);
        ctx.fillStyle = '#1F6F78';
        ctx.fill();
        ctx.strokeStyle = '#FFC400';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2 - 13, 762);
        ctx.lineTo(canvas.width / 2 - 2, 775);
        ctx.lineTo(canvas.width / 2 + 15, 749);
        ctx.stroke();

        return canvas.toDataURL('image/png');
    }

    function portfolioHtml() {
        var entries = portfolioEntries();
        var rows = entries.map(function (entry) {
            return '<li><b>' + esc(entry.title) + '</b><br><span>' + esc(entry.kind) + ' · ' + esc(entry.detail) + '</span></li>';
        }).join('');
        var final = store.exams['final'];
        return '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' +
            '<title>البورتفوليو — ' + esc(store.name || '') + '</title>' +
            '<body style="font-family:sans-serif;padding:24px;line-height:1.9">' +
            '<h1>بورتفوليو ' + esc(store.name || 'متدرب') + '</h1>' +
            '<p>تدريب التستنج: من الصفر لشغل — ' + ar(10) + ' مستويات' +
            (final && final.passed ? ' · الامتحان النهائي ' + ar(final.best) + ' من ' + ar(100) : '') + '</p>' +
            '<h2>الشغل المقبول (' + ar(entries.length) + ')</h2><ul>' + rows + '</ul>' +
            '</body></html>';
    }

    /* ================= الشهادة ================= */
    function viewCertificate() {
        var final = store.exams['final'];
        var passed = Boolean(final && final.passed);
        var showCert = passed || OPEN_ALL;
        var studentName = store.name || '';
        var found = foundBugs().length;

        var seal = '<svg width="74" height="74" viewBox="0 0 74 74" aria-label="ختم">' +
            '<g class="seal"><circle cx="37" cy="37" r="33" fill="none" stroke="#1F6F78" stroke-width="3" stroke-dasharray="3 4"/></g>' +
            '<circle cx="37" cy="37" r="25" fill="#1F6F78"/>' +
            '<path class="seal-check" d="M26 38l8 8 15-17" stroke="#FFC400" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

        var confetti = '';
        if (passed) {
            for (var i = 0; i < 14; i += 1) {
                var x = (Math.random() * 220 - 110).toFixed(0), y = (-60 - Math.random() * 90).toFixed(0);
                confetti += '<i style="--i:' + i + ';--x:' + x + 'px;--y:' + y + 'px;inset-inline-start:' + (20 + Math.random() * 60).toFixed(0) + '%"></i>';
            }
        }

        var cert = '<div class="certwrap">' +
            '<div class="cert ' + (showCert ? 'unlocked' : 'locked') + '"><div class="in">' +
            '<div class="small">تدريب التستنج: من الصفر لشغل</div>' +
            '<div class="t">شهادة إتمام</div>' +
            '<div class="small">بتشهد المنصة إن</div>' +
            '<div class="nm">' + esc(studentName || 'اسم المتدرب') + '</div>' +
            '<div class="small">أتمّ بنجاح ' + ar(10) + ' مستويات في اختبار البرمجيات</div>' +
            '<div class="foot"><div><div class="grade-big">' + (final ? ar(final.best) + ' من ' + ar(100) : '—') + '</div>الدرجة</div>' +
            seal +
            '<div><div class="grade-big" style="font-size:15px">' + (passed ? formatDate(final && final.passedAt) : '—') + '</div>التاريخ</div></div>' +
            '</div></div>' +
            (passed ? '<div class="confetti">' + confetti + '</div>' : showCert ? '' : '<div class="lockpill">' + ICONS.lock + ' مقفولة</div>') +
            '</div>';

        var portfolio = '<h2 class="sec">البورتفوليو بتاعك</h2>' +
            '<p class="sm">شغلك الحقيقي اللي هتوريه للشركات، بيتجمّع لوحده وإنت بتتعلّم.</p>' +
            '<div class="pf">' +
            '<div class="card"><span class="ico">' + ICONS.search + '</span><div><b>تقرير عيوب «دفتر»</b><span>' + ar(found) + ' من ' + ar(5) + ' عيوب · ' + (found ? 'اتجمع' : 'بيتفتح بعد التمرين') + '</span></div></div>' +
            '<div class="card empty"><span class="ico">' + ICONS.doc + '</span><div><b>حالات اختبار تسجيل الدخول</b><span>المستوى ' + ar(2) + '</span></div></div>' +
            '<div class="card empty"><span class="ico">' + ICONS.chart + '</span><div><b>مشروع التخرج</b><span>المستوى ' + ar(10) + '</span></div></div>' +
            '</div>';

        if (showCert && !studentName) {
            return '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">' + (passed ? 'مبروك، شهادتك جاهزة' : 'شكل الشهادة') + '</h1>' +
                '<p class="sm">' + (passed ? 'اكتب اسمك زي ما تحب يظهر على الشهادة، وبعدها تفتح وتقدر تحفظها صورة.' : 'اكتب اسمك وشوف الشهادة بشكلها النهائي. الشهادة الحقيقية بتتعتمد بعد الامتحان النهائي.') + '</p>' +
                '<div class="card" style="margin-top:14px"><div class="field" style="margin:0">' +
                '<label for="cert-name">الاسم على الشهادة</label>' +
                '<input class="inp" id="cert-name" dir="auto" value="" placeholder="اكتب اسمك" autocomplete="name">' +
                '<p class="sm" id="cert-msg" role="status" aria-live="polite"></p></div>' +
                '<div class="btn-row"><button class="btn" id="cert-save" data-tap>احفظ الاسم وافتح الشهادة</button></div></div>';
        }

        return '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">' + (passed ? 'مبروك، شهادتك جاهزة' : showCert ? 'شكل الشهادة' : 'شهادتك في الانتظار') + '</h1>' +
            '<p class="sm">' + (passed ? 'تقدر تعرضها مع البورتفوليو في التقديم.' : showCert ? 'دي معاينة الشهادة بشكلها النهائي. الشهادة المعتمدة بتتفتح لما تعدّي الامتحان النهائي بدرجة ' + ar(70) + '٪ أو أكتر.' : 'بتتفتح لما تعدّي الامتحان النهائي بدرجة ' + ar(70) + '٪ أو أكتر.') + '</p>' +
            cert +
            '<div class="card" style="margin-top:14px"><div class="field" style="margin:0"><label for="cert-name">الاسم على الشهادة</label>' +
            '<input class="inp" id="cert-name" dir="auto" value="' + esc(studentName) + '" placeholder="اكتب اسمك" autocomplete="name"></div>' +
            '<div class="btn-row"><button class="btn secondary" id="cert-save" data-tap>احفظ الاسم</button></div>' +
            '<p class="sm" id="cert-msg" role="status" aria-live="polite"></p></div>' +
            portfolio +
            (showCert ? '<div class="btn-row"><button class="btn" id="cert-image" data-tap>احفظ الشهادة صورة</button>' +
                '<button class="btn secondary" id="cert-share" data-tap>شارك الشهادة</button></div>' +
                '<div class="btn-row"><button class="btn secondary" id="pf-share" data-tap>شارك البورتفوليو</button></div>' : '');
    }

    /* ================= البورتفوليو ================= */
    function portfolioEntries() {
        var entries = [];
        BUGS.forEach(function (bug) {
            var report = store.reports[bug.id];
            if (report && report.score >= 70) {
                entries.push({
                    kind: 'تقرير عيب',
                    title: report.title || bug.titleExample,
                    detail: 'الشدة: ' + (report.severity || '—') + ' · الدرجة ' + ar(report.score) + ' من ' + ar(100)
                });
            }
        });
        LEVELS.forEach(function (level) {
            var practice = store.practice['level-' + level.n];
            if (practice && practice.score >= 70) {
                entries.push({
                    kind: 'تمرين المستوى ' + ar(level.n),
                    title: level.title,
                    detail: 'الدرجة ' + ar(practice.score) + ' من ' + ar(100) + (practice.at ? ' · ' + formatDate(practice.at) : '')
                });
            }
        });
        return entries;
    }

    function viewPortfolio() {
        var entries = portfolioEntries();
        var final = store.exams['final'];
        var passed = Boolean(final && final.passed);

        var items = entries.length ? entries.map(function (entry) {
            return '<div class="card" style="margin-bottom:10px;display:flex;gap:12px;align-items:center">' +
                '<span class="ico" style="background:#E1F3E8">' + ICONS.check + '</span>' +
                '<div><b style="font-size:14px">' + esc(entry.title) + '</b>' +
                '<span class="sm" style="display:block">' + esc(entry.kind) + ' · ' + esc(entry.detail) + '</span></div></div>';
        }).join('') : '<p class="sm">لسه مفيش شغل مقبول. أول تقرير عيب أو تمرين بيعدّي ٧٠٪ بيظهر هنا لوحده.</p>';

        return '<button class="back" data-go="/certificate">‹ الشهادة</button>' +
            '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">البورتفوليو</h1>' +
            '<p class="sm">' + (store.name ? 'باسم: ' + esc(store.name) + '. ' : '') + (passed ? 'البورتفوليو مفتوح.' : 'مقفول للعرض لحد الامتحان النهائي، لكن شغلك بيتجمع من دلوقتي.') + '</p>' +
            '<h2 class="sec">شغل مقبول (' + ar(entries.length) + ')</h2>' + items;
    }

    /* ================= التشغيل ================= */
    var ROUTES = {
        '/': viewHome,
        '/map': viewMap,
        '/exams': viewExams,
        '/certificate': viewCertificate,
        '/portfolio': viewPortfolio,
        '/review': viewReview,
        '/settings': viewSettings
    };

    /* تغليف كلمات النص في عناصر عشان الكلمة اللي بتتقرأ تتظلل لوحدها */
    function wordSpans(text, from) {
        var parts = String(text).split(/\s+/).filter(Boolean);
        return {
            html: parts.map(function (w, i) {
                return '<span class="w" data-w="' + (from + i) + '">' + esc(w) + '</span>';
            }).join(' '),
            count: parts.length
        };
    }

    function viewLesson(levelNumber, index) {
        var level = LEVELS[levelNumber - 1];
        var lesson = level.lessons[index];
        var content = LESSON_CONTENT[levelNumber + '-' + index];
        if (!content) {
            return '<button class="back" data-go="/map">‹ المستوى</button><p class="sm">الدرس ده لسه بيتكتب.</p>';
        }
        var explain = level.lessons.filter(function (item) { return item.kind === 'lesson'; });
        var position = explain.findIndex(function (item) { return item.t === lesson.t; }) + 1;

        var clips = (typeof AUDIO_CLIPS !== 'undefined' && AUDIO_CLIPS[levelNumber + '-' + index]) || null;
        var audioBase = clips ? 1 : 0;

        var sections = content.sections.map(function (section, si) {
            var open = '<div class="ablock" data-sec="' + (si + audioBase) + '">';
            var meta = clips ? clips[si + audioBase] : null;
            var body;
            if (meta && meta.words && !section.code) {
                var head = wordSpans(section.h, 0);
                var text = wordSpans(section.p, head.count);
                body = '<h3 class="lh">' + head.html + '</h3><p class="lp">' + text.html + '</p>';
            } else if (section.code) {
                body = '<h3 class="lh">' + esc(section.h) + '</h3><pre class="code" dir="ltr">' + esc(section.p) + '</pre>';
            } else {
                body = '<h3 class="lh">' + esc(section.h) + '</h3><p class="lp">' + esc(section.p) + '</p>';
            }
            return open + body + '</div>';
        }).join('');

        var lab = '';
        if (typeof LABS !== 'undefined' && LABS[levelNumber + '-' + index]) {
            if (!labState || labState.key !== levelNumber + '-' + index) labReset(levelNumber + '-' + index);
            lab = '<div class="ablock" id="lab">' + labHTML(levelNumber + '-' + index) + '</div>';
        }

        var quiz = '<div class="quiz" id="quiz"><div class="qz">سؤال سريع: ' + esc(content.quiz.q) + '</div>' +
            quizOrder(levelNumber + '-' + index, content.quiz.options.length).map(function (i) {
                return '<button type="button" class="opt" data-qa="' + i + '" data-tap><span class="bullet"></span><span>' + esc(content.quiz.options[i]) + '</span></button>';
            }).join('') + '<div id="qres"></div></div>';

        var isLast = index >= level.lessons.length - 1;

        var player = '';
        if (clips) {
            var savedPos = store.audio[levelNumber + '-' + index];
            player = '<div class="player" id="player">' +
                '<button type="button" class="pbtn" id="audio-toggle" aria-label="تشغيل الدرس"><span id="audio-icon">▶</span></button>' +
                '<div class="pmeta"><b id="audio-title">سمّع الدرس</b><span class="sm" id="audio-sub">' +
                (savedPos ? 'كمّل من القسم ' + ar((savedPos.sec || 0) + 1) : ar(clips.length) + ' أجزاء · أوفلاين') +
                '</span></div>' +
                '<div class="pspeeds" role="group" aria-label="سرعة القراءة">' +
                [0.75, 1, 1.25, 1.5].map(function (r) {
                    return '<button type="button" class="prate' + (Number(store.audioRate) === r ? ' on' : '') + '" data-rate="' + r + '">' + (r === 1 ? '1×' : r + '×') + '</button>';
                }).join('') + '</div>' +
                '<div class="pbar"><i id="audio-bar"></i></div></div>';
        }

        return '<button class="back" data-go="/level/' + levelNumber + '">‹ المستوى ' + ar(levelNumber) + ' · ' + esc(level.title) + '</button>' +
            '<div class="lessonhead"><span class="pill">الدرس ' + ar(position) + ' من ' + ar(explain.length) + '</span>' +
            '<div class="dots">' + explain.map(function (item, i) { return '<i class="' + (i < position ? 'on' : '') + '"></i>'; }).join('') + '</div></div>' +
            player +
            '<div class="ablock" data-sec="0">' + (clips && clips[0] && clips[0].words
                ? '<h1 class="ltitle">' + wordSpans(content.title, 0).html + '</h1><p class="lead">' + wordSpans(content.intro, wordSpans(content.title, 0).count).html + '</p>'
                : '<h1 class="ltitle">' + esc(content.title) + '</h1><p class="lead">' + esc(content.intro) + '</p>') + '</div>' +
            sections +
            (function () {
                var sec = audioBase + content.sections.length;
                var meta = clips ? clips[sec] : null;
                if (meta && meta.words) {
                    var head = wordSpans(content.example.title, 0);
                    var text = wordSpans(content.example.text, head.count);
                    return '<div class="ablock example" data-sec="' + sec + '"><b>' + head.html + '</b><p>' + text.html + '</p></div>';
                }
                return '<div class="ablock example" data-sec="' + sec + '"><b>' + esc(content.example.title) + '</b><p>' + esc(content.example.text) + '</p></div>';
            }()) +
            lab +
            quiz +
            (function () {
                var sec = audioBase + content.sections.length + 1;
                var meta = clips ? clips[sec] : null;
                if (meta && meta.words) {
                    var head = wordSpans('الخلاصة:', 0);
                    var text = wordSpans(content.summary, head.count);
                    return '<div class="ablock summary" data-sec="' + sec + '"><b>' + head.html + '</b> ' + text.html + '</div>';
                }
                return '<div class="ablock summary" data-sec="' + sec + '"><b>الخلاصة:</b> ' + esc(content.summary) + '</div>';
            }()) +
            '<div class="btn-row"><button class="btn" id="lesson-done" data-tap>' + (isLast ? 'خلصت الدرس، رجع للمستوى' : 'خلصت الدرس، اللي بعده') + '</button></div>';
    }

    var BUBBLES = [
        'أهلاً يا بطل! أنا سامي مدرّبك. هنبدأ من الصفر، وكل درس هتطبّقه على طول.',
        'كل عيب بتلاقيه بيدخل بورتفوليو بتاعك. خليك دقيق في الخطوات.',
        'التقرير الكويس بيقول الحقل، وإيه اللي حصل، وإيه المفروض يحصل.',
        'الامتحان بيفتح بعد ٣ عيوب. متستعجلش، افهم الأول.',
        'الشهادة في الآخر، بس الشغل الحقيقي هو البورتفوليو.'
    ];
    var bubbleIndex = 0;

    function notFoundScreen() {
        return '<button class="back" data-go="/">‹ الرئيسية</button>' +
            '<div class="card" style="margin-top:12px"><b style="font-size:16px">مش لاقي الصفحة دي</b>' +
            '<p class="sm" style="margin-top:6px">الرابط اللي فتحته مش موجود في التطبيق.</p>' +
            '<div class="btn-row"><button class="btn" data-go="/">رجّعني للرئيسية</button></div></div>';
    }

    function errorScreen() {
        return '<div class="card" style="margin-top:12px"><b style="font-size:16px">حصلت مشكلة في العرض</b>' +
            '<p class="sm" style="margin-top:6px">ارجع للرئيسية وكمّل. تقدمك المحفوظ مش هيتأثر.</p>' +
            '<div class="btn-row"><button class="btn" data-go="/">رجّعني للرئيسية</button></div></div>';
    }

    function allLevelExamsPassed() {
        return LEVELS.every(function (level) {
            var result = store.exams['level-' + level.n];
            return Boolean(result && result.passed);
        });
    }

    function finalLockedScreen() {
        return '<button class="back" data-go="/exams">‹ الامتحانات</button>' +
            '<div class="card" style="margin-top:12px"><b style="font-size:16px">الامتحان النهائي لسه مقفول</b>' +
            '<p class="sm" style="margin-top:6px">عدّي امتحان كل مستوى من العشرة الأول، وبعدها الامتحان النهائي بيفتح.</p>' +
            '<div class="btn-row"><button class="btn" data-go="/map">روح للطريق</button></div></div>';
    }

    function resolveView(path) {
        if (path === '/level') return viewLevel(currentLevelNumber());
        if (path === '/exam/final') return (OPEN_ALL || allLevelExamsPassed()) ? viewExam(FINAL_EXAM) : finalLockedScreen();
        if (path.indexOf('/exam/level-') === 0) {
            var examNumber = Number(path.replace('/exam/level-', ''));
            if (isNaN(examNumber) || examNumber < 1 || examNumber > LEVELS.length || !EXAMS[examNumber]) return notFoundScreen();
            if (!levelUnlocked(examNumber)) return viewLevel(examNumber);
            return viewExam(EXAMS[examNumber]);
        }
        if (path.indexOf('/level/') === 0) {
            var levelNumber = Number(path.split('/')[2]);
            if (isNaN(levelNumber) || levelNumber < 1 || levelNumber > LEVELS.length) return notFoundScreen();
            return viewLevel(levelNumber);
        }
        if (path.indexOf('/lesson/') === 0) {
            var parts = path.split('/');
            var lessonLevel = Number(parts[2]);
            var lessonIndex = Number(parts[3]);
            if (isNaN(lessonLevel) || lessonLevel < 1 || lessonLevel > LEVELS.length) return notFoundScreen();
            if (!levelUnlocked(lessonLevel)) return viewLevel(lessonLevel);
            if (isNaN(lessonIndex) || lessonIndex < 0 || lessonIndex >= LEVELS[lessonLevel - 1].lessons.length) return notFoundScreen();
            return viewLesson(lessonLevel, lessonIndex);
        }
        return ROUTES[path] ? ROUTES[path]() : notFoundScreen();
    }

    function render() {
        var path = currentPath();
        var view;
        try {
            view = resolveView(path);
        } catch (error) {
            view = errorScreen();
        }

        stopAudio();

        var html = typeof view === 'string' ? view : (view && view.html) || '';
        var viewEl = document.getElementById('view');
        viewEl.innerHTML = '<div class="screen">' +
            (storageOK ? '' : '<div class="warnbar" role="status">التقدم مش بيتحفظ على الجهاز ده. جرّب تفتح التطبيق تاني، ولو المشكلة فضلت وفّر مساحة على الموبايل.</div>') +
            html + '</div>';
        try { if (view && view.bind) view.bind(); } catch (error) { /* binding errors must not blank the screen */ }

        renderTabs(path);
        updateRing();
        bindCommon();
        syncTopbar();
        window.scrollTo(0, 0);
    }

    function syncTopbar() {
        var bar = document.querySelector('.topbar');
        if (!bar) return;
        var h = Math.round(bar.getBoundingClientRect().height);
        if (h > 0) document.documentElement.style.setProperty('--topbar-h', h + 'px');
    }

    function bindCommon() {
        var taps = document.querySelectorAll('[data-tap]');
        for (var i = 0; i < taps.length; i += 1) {
            taps[i].addEventListener('pointerdown', function (event) {
                var el = event.currentTarget;
                el.classList.remove('pop');
                void el.offsetWidth;
                el.classList.add('pop');
            });
        }
        var goers = document.querySelectorAll('[data-go]');
        for (var j = 0; j < goers.length; j += 1) {
            var goer = goers[j];
            goer.addEventListener('click', function (event) {
                go(event.currentTarget.getAttribute('data-go'));
            });
            var tag = goer.tagName.toLowerCase();
            if (tag !== 'button' && tag !== 'a') {
                goer.setAttribute('role', 'button');
                if (!goer.hasAttribute('tabindex')) goer.setAttribute('tabindex', '0');
                goer.addEventListener('keydown', function (event) {
                    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
                        event.preventDefault();
                        go(event.currentTarget.getAttribute('data-go'));
                    }
                });
            }
        }
        var coach = document.getElementById('coach');
        if (coach) coach.addEventListener('click', function () {
            var bubble = document.getElementById('bubble');
            bubbleIndex = (bubbleIndex + 1) % BUBBLES.length;
            bubble.textContent = BUBBLES[bubbleIndex];
            bubble.style.animation = 'none';
            void bubble.offsetWidth;
            bubble.style.animation = '';
        });
        var log = document.getElementById('log');
        if (log) log.addEventListener('click', function () {
            var slot = document.getElementById('report-slot');
            if (slot.innerHTML) { slot.innerHTML = ''; toast('اقفلنا نموذج التقرير'); return; }
            slot.innerHTML = reportFormHtml();
            bindReport();
            slot.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        var lessonItems = document.querySelectorAll('[data-lesson]');
        for (var k = 0; k < lessonItems.length; k += 1) {
            lessonItems[k].addEventListener('click', function (event) {
                var index = Number(event.currentTarget.getAttribute('data-lesson'));
                var levelNumber = Number(currentPath().split('/')[2]);
                var lesson = LEVELS[levelNumber - 1].lessons[index];
                if (lesson.kind === 'lesson') { go('/lesson/' + levelNumber + '/' + index); return; }
                if (lesson.kind === 'exam') {
                    if (OPEN_ALL || (allReadFor(levelNumber) && practiceDone(levelNumber))) go('/exam/level-' + levelNumber);
                    else toast('الامتحان بيفتح بعد الدروس والتمرين');
                    return;
                }
                toast(practiceDone(levelNumber) ? 'خلصت التمرين' : 'التمرين تحت، ابدأ فيه');
            });
        }
        var certSave = document.getElementById('cert-save');
        if (certSave) certSave.addEventListener('click', function () {
            var input = document.getElementById('cert-name');
            var value = (input.value || '').trim();
            var message = document.getElementById('cert-msg');
            if (value.length < 3) {
                if (message) message.textContent = 'اكتب اسم من ٣ حروف على الأقل.';
                return;
            }
            store.name = value;
            saveStore();
            render();
        });

        var certImage = document.getElementById('cert-image');
        if (certImage) certImage.addEventListener('click', function () {
            var message = document.getElementById('cert-msg');
            try {
                var dataUrl = certificateImage();
                if (window.AndroidShare && AndroidShare.shareImage) {
                    AndroidShare.shareImage(dataUrl.split(',')[1], 'شهادة-تدريب-التستنج.png');
                    if (message) message.textContent = 'جهزنا الصورة، اختار من القائمة فين تحفظها.';
                } else {
                    var link = document.createElement('a');
                    link.href = dataUrl;
                    link.download = 'certificate.png';
                    link.click();
                    if (message) message.textContent = 'الصورة اتحفظت.';
                }
            } catch (error) {
                if (message) message.textContent = 'مش قادر أعمل الصورة على الجهاز ده.';
            }
        });

        var certShare = document.getElementById('cert-share');
        if (certShare) certShare.addEventListener('click', function () {
            var message = document.getElementById('cert-msg');
            var final = store.exams['final'];
            var text = 'خلصت ' + ar(10) + ' مستويات في «تدريب التستنج: من الصفر لشغل»' +
                (final ? ' بدرجة ' + ar(final.best) + ' من ' + ar(100) : '') +
                (store.name ? ' — ' + store.name : '');
            if (window.AndroidShare && AndroidShare.shareText) {
                AndroidShare.shareText(text, 'شهادة-تدريب-التستنج.txt', 'text/plain');
                if (message) message.textContent = 'جهزنا الشهادة للمشاركة.';
            } else if (navigator.share) {
                navigator.share({ text: text });
            } else if (message) {
                message.textContent = 'المشاركة مش متاحة على الجهاز ده.';
            }
        });

        var pfShare = document.getElementById('pf-share');
        if (pfShare) pfShare.addEventListener('click', function () {
            var message = document.getElementById('cert-msg');
            if (window.AndroidShare && AndroidShare.shareText) {
                AndroidShare.shareText(portfolioHtml(), 'البورتفوليو.html', 'text/html');
                if (message) message.textContent = 'جهزنا البورتفوليو للمشاركة.';
            } else if (message) {
                message.textContent = 'المشاركة مش متاحة على الجهاز ده.';
            }
        });
        var submit = document.getElementById('exam-submit');
        if (submit) submit.addEventListener('click', function () {
            var exam = activeExam();
            submitExam(exam, examStore(exam));
        });
        var retry = document.getElementById('exam-retry');
        if (retry) retry.addEventListener('click', function () {
            var exam = activeExam();
            var state = examStore(exam);
            state.answers = {}; state.written = {}; state.result = null; state.order = null;
            saveExamState();
            render();
        });
        var opts = document.querySelectorAll('.opt');
        for (var m = 0; m < opts.length; m += 1) {
            opts[m].addEventListener('click', function (event) {
                if (event.currentTarget.hasAttribute('data-qa')) return;
                var exam = activeExam();
                var state = examStore(exam);
                if (!exam || state.result) return;
                state.answers[event.currentTarget.getAttribute('data-q')] = Number(event.currentTarget.getAttribute('data-i'));
                render();
            });
        }
        var areas = document.querySelectorAll('textarea[data-w]');
        for (var n = 0; n < areas.length; n += 1) {
            areas[n].addEventListener('input', function (event) {
                var exam = activeExam();
                if (exam) examStore(exam).written[event.target.getAttribute('data-w')] = event.target.value;
            });
        }
        if (currentPath() === '/settings') bindSettings();
        bindExercise();
        if (currentPath().indexOf('/level/') === 0 && PRACTICES[Number(currentPath().split('/')[2])] && PRACTICES[Number(currentPath().split('/')[2])].type === 'app') bindMiniApp();
        bindLesson();
    }

    function activeExam() {
        var path = currentPath();
        if (path === '/exam/final') return FINAL_EXAM;
        if (path.indexOf('/exam/level-') === 0) return EXAMS[Number(path.replace('/exam/level-', ''))];
        return null;
    }

    function bindExercise() {
        var path = currentPath();
        if (path.indexOf('/level/') !== 0) return;
        var n = Number(path.split('/')[2]);
        var practice = PRACTICES[n];
        if (!practice || practice.type !== 'exercise') return;
        var submit = document.getElementById('p-submit');
        if (!submit) return;
        submit.addEventListener('click', function () {
            var text = practice.fields.map(function (field) {
                var el = document.getElementById('p-' + field.key);
                return el ? el.value : '';
            }).join('\n');
            var graded = scoreAnswer(practice.rubric, practice.need, text);
            var matched = graded.matched;
            var missed = graded.missed;
            var score = Math.round((matched.length / practice.rubric.length) * 100);
            store.practice['level-' + n] = { score: score, at: new Date().toISOString() };
            saveStore();
            var box = document.getElementById('p-result');
            box.innerHTML = practiceResultHtml(practice, matched, missed);
            updateRing();
        });
    }

    function practiceResultHtml(practice, matched, missed) {
        var score = Math.round((matched.length / practice.rubric.length) * 100);
        return '<div class="grade"><div class="grade-score">درجتك ' + ar(score) + ' من ' + ar(100) + '</div>' +
            '<div class="sm" style="margin-top:6px">' + (matched.length >= practice.need ? 'التمرين مقبول. عرفت تغطي الحاجات المهمة.' : 'التمرين محتاج تغطية أكتر. شوف الناقص.') + '</div>' +
            '<ul class="checks" style="margin-top:10px">' +
            matched.map(function (label, i) { return '<li style="--i:' + i + '"><span class="ok">✓</span><p>' + esc(label) + '</p></li>'; }).join('') +
            missed.map(function (label, i) { return '<li style="--i:' + (matched.length + i) + '"><span class="no">✗</span><p>' + esc(label) + '</p></li>'; }).join('') +
            '</ul><div class="summary" style="margin-top:12px"><b>إجابة نموذجية:</b><br>' + esc(practice.model) + '</div></div>';
    }

    /* ================= المختبر الحي (تطبيق فيه عيوب) ================= */
    var labState = null;
    var labSeen = {};

    function labDigits(text) {
        return String(text == null ? '' : text)
            .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
            .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    }

    function labParse(raw) {
        var t = labDigits(raw).trim();
        if (!t) return { empty: true, value: 0, decimal: false };
        t = t.replace(/\u066B/g, '.').replace(/,/g, '.').replace(/[^0-9.]/g, '');
        var decimal = t.indexOf('.') >= 0;
        var v = parseFloat(t);
        if (isNaN(v)) return { empty: true, value: 0, decimal: decimal };
        return { empty: false, value: v, decimal: decimal };
    }

    function labMoney(n) {
        return ar(Math.round(Math.abs(n))) + ' جنيه';
    }

    function labBalanceText(n) {
        var whole = Math.round(n * 100) / 100;
        if (Math.abs(whole - Math.round(whole)) < 0.001) return ar(Math.round(Math.abs(whole))) + ' جنيه';
        return ar(Math.floor(Math.abs(whole))) + '\u066B' + ar(Math.round((Math.abs(whole) % 1) * 10)) + ' جنيه';
    }

    function labReset(key) {
        var cfg = LABS[key];
        var saved = (store.lab || {})[key];
        labState = {
            key: key,
            balance: cfg.balance,
            rows: cfg.seed.map(function (row) { return { label: row.label, amount: row.amount }; }),
            triggered: labSeen[key] || (labSeen[key] = {}),
            found: {},
            lastAt: 0,
            msg: '',
            msgKind: '',
            panel: false,
            note: '',
            amount: ''
        };
        (saved && saved.found ? saved.found : []).forEach(function (id) { labState.found[id] = true; });
    }

    function labSave() {
        store.lab[labState.key] = { found: Object.keys(labState.found) };
        saveStore();
    }

    function labHTML(key) {
        var cfg = LABS[key];
        var foundCount = Object.keys(labState.found).length;
        var rows = labState.rows.map(function (row) {
            var amount = row.shown !== undefined ? row.shown : row.amount;
            var cls = amount < 0 || row.label === 'تحويل' ? 'out' : 'in';
            var shown = row.label === 'تحويل' ? '-' + labMoney(amount) : (amount < 0 ? '-' + labMoney(amount) : '+' + labMoney(amount));
            return '<li class="labrow"><span>' + esc(row.label) + '</span><b class="' + cls + '">' + shown + '</b></li>';
        }).join('');

        var msg = labState.msg ? '<p class="labmsg ' + (labState.msgKind || '') + '">' + esc(labState.msg) + '</p>' : '';

        var panel = '';
        if (labState.panel) {
            var chips = cfg.defects.map(function (d) {
                var on = labState.found[d.id] ? ' on' : '';
                return '<button type="button" class="labchip' + on + '" data-claim="' + d.id + '">' + esc(d.chip) + '</button>';
            }).join('');
            panel = '<div class="labsheet"><b>إيه اللي شفته؟</b>' +
                '<div class="labchips">' + chips + '</div>' +
                '<label class="sm" for="lab-note">أو اكتبه بكلامك</label>' +
                '<textarea class="inp" id="lab-note" dir="auto" rows="2" placeholder="عملت إيه، حصل إيه، وإيه اللي كان المفروض يحصل">' + esc(labState.note || '') + '</textarea>' +
                '<div class="btn-row"><button type="button" class="btn" id="lab-send" data-tap>ابعت</button>' +
                '<button type="button" class="btn secondary" id="lab-close" data-tap>إلغاء</button></div></div>';
        }

        var foundList = '';
        var foundIds = Object.keys(labState.found);
        if (foundIds.length) {
            foundList = '<ul class="labfound">' + cfg.defects.filter(function (d) { return labState.found[d.id]; }).map(function (d) {
                return '<li><span class="ok">✓</span><p>' + esc(d.label) + '</p></li>';
            }).join('') + '</ul>';
        }

        return '<div class="labcard">' +
            '<div class="labhead"><div><b>' + esc(cfg.title) + '</b><p class="sm">' + esc(cfg.sub) + '</p></div>' +
            '<div class="labbal"><span class="sm">الرصيد</span><b>' + (labState.balance < 0 ? '-' : '') + labBalanceText(labState.balance) + '</b></div></div>' +
            '<div class="labform"><input class="inp" id="lab-amount" inputmode="decimal" dir="auto" placeholder="المبلغ" aria-label="المبلغ" value="' + esc(labState.amount || '') + '">' +
            '<button type="button" class="btn" id="lab-transfer" data-tap>تحويل</button></div>' +
            msg +
            '<div class="lablisthead"><span class="sm">آخر العمليات</span><button type="button" class="lablink" id="lab-reset">إعادة ضبط</button></div>' +
            '<ul class="lablist">' + rows + '</ul>' +
            '<div class="labbar"><span class="sm">لقيت <b>' + ar(foundCount) + '</b> من ' + ar(cfg.defects.length) + '</span>' +
            '<button type="button" class="btn secondary" id="lab-report" data-tap>لقيت عيب</button></div>' +
            foundList + panel + '</div>';
    }

    function labRender() {
        var box = document.getElementById('lab');
        if (!box) return;
        box.innerHTML = labHTML(labState.key);
        labBindLab(labState.key);
    }

    function labClaim(id) {
        var cfg = LABS[labState.key];
        var defect = null;
        cfg.defects.forEach(function (d) { if (d.id === id) defect = d; });
        if (!defect) return;
        if (labState.found[id]) {
            labState.msg = 'العيب ده مسجّل عندك خلاص.';
            labState.msgKind = 'warn';
        } else if (!labState.triggered[id]) {
            labState.msg = 'الحالة دي ما جربتهاش لسه في التطبيق. جرّبها الأول، ولو حصل نفس اللي وصفت، ابعت تاني.';
            labState.msgKind = 'warn';
        } else {
            labState.found[id] = true;
            labState.msg = 'أيوه، ده عيب حقيقي: ' + defect.label;
            labState.msgKind = 'ok';
            labSave();
            if (Object.keys(labState.found).length === cfg.defects.length) {
                labState.msg += ' لقيت الأربعة. ده بالظبط شغل التستنج: بتدوّر، وتوصّف، وتورّي إيه اللي حصل.';
            }
        }
        labState.panel = true;
        labRender();
    }

    function labClaimText() {
        var note = (document.getElementById('lab-note') || {}).value || '';
        labState.note = note;
        var text = labDigits(note).toLowerCase();
        if (!text.trim()) {
            labState.msg = 'اكتب الأول إيه اللي شفته.';
            labState.msgKind = 'warn';
            labRender();
            return;
        }
        if (/لون|شكل|خط|تصميم|زحمة|مش حلو/.test(text)) {
            labState.msg = 'ده كلام عن الشكل مش عيب وظيفي. العيب الوظيفي بيتكتب: عملت إيه، حصل إيه، وإيه اللي كان المفروض يحصل.';
            labState.msgKind = 'warn';
            labState.panel = false;
            labRender();
            return;
        }
        var matched = null;
        LABS[labState.key].defects.forEach(function (d) {
            if (matched) return;
            for (var i = 0; i < d.keywords.length; i += 1) {
                if (text.indexOf(labDigits(d.keywords[i]).toLowerCase()) >= 0) { matched = d.id; return; }
            }
        });
        if (!matched) {
            labState.msg = 'مش لاقي العيب ده في التطبيق. جرّب تصفه بشكل تاني، أو اختار من القايمة.';
            labState.msgKind = 'warn';
            labRender();
            return;
        }
        labClaim(matched);
    }

    function labTransfer() {
        var input = document.getElementById('lab-amount');
        var parsed = labParse(input ? input.value : '');
        labState.amount = input ? input.value : '';
        var now = Date.now();
        /* كشف إن المتدرب جرب الحالة دي فعلاً */
        if (labState.lastAt && now - labState.lastAt < 700) labState.triggered.double = true;
        if (!parsed.empty && parsed.value > labState.balance) labState.triggered.over = true;
        if (parsed.decimal && parsed.value !== Math.round(parsed.value)) labState.triggered.decimal = true;
        if (parsed.empty || parsed.value === 0) labState.triggered.zero = true;
        labState.lastAt = now;

        /* التنفيذ زي ما هو: مفيش تحقق من المبلغ ولا من الرصيد ولا من الضغط المتكرر */
        labState.balance = Math.round((labState.balance - parsed.value) * 100) / 100;
        labState.rows.unshift({ label: 'تحويل', amount: parsed.value, shown: Math.round(parsed.value) });
        labState.msg = 'تم التحويل ' + labMoney(parsed.value);
        labState.msgKind = 'ok';
        labState.panel = false;
        labRender();
    }

    function labBindLab(key) {
        var transfer = document.getElementById('lab-transfer');
        if (transfer) transfer.addEventListener('click', labTransfer);
        var amount = document.getElementById('lab-amount');
        if (amount) {
            amount.addEventListener('keydown', function (event) {
                if (event.key === 'Enter') { event.preventDefault(); labTransfer(); }
            });
        }
        var reset = document.getElementById('lab-reset');
        if (reset) reset.addEventListener('click', function () {
            var kept = labState.found;
            labReset(key);
            labState.found = kept;
            labState.msg = 'رجعنا للحالة الأصلية. جرّب تاني.';
            labState.msgKind = '';
            labRender();
        });
        var report = document.getElementById('lab-report');
        if (report) report.addEventListener('click', function () {
            labState.panel = true;
            labState.msg = '';
            labRender();
        });
        var close = document.getElementById('lab-close');
        if (close) close.addEventListener('click', function () {
            labState.panel = false;
            labRender();
        });
        var send = document.getElementById('lab-send');
        if (send) send.addEventListener('click', labClaimText);
        var chips = document.querySelectorAll('[data-claim]');
        for (var i = 0; i < chips.length; i += 1) {
            chips[i].addEventListener('click', function (event) {
                labClaim(event.currentTarget.getAttribute('data-claim'));
            });
        }
    }

    /* ================= الدروس المسموعة ================= */
    var audioEl = null;
    var audioNow = { key: null, clips: null, index: 0, playing: false };

    function stopAudio() {
        if (audioEl) audioEl.pause();
        if (audioNow.raf) { cancelAnimationFrame(audioNow.raf); audioNow.raf = null; }
        audioNow.playing = false;
        var lit = document.querySelectorAll('.w.on');
        for (var w = 0; w < lit.length; w += 1) lit[w].classList.remove('on');
        var icon = document.getElementById('audio-icon');
        if (icon) icon.textContent = '\u25B6';
    }

    /* المساحة المحجوزة فوق المحتوى: الشريط العلوي + مشغّل الصوت */
    function stickyOffset() {
        var topbar = document.querySelector('.topbar');
        var player = document.querySelector('.player');
        var h = (topbar ? topbar.getBoundingClientRect().height : 0) + (player ? player.getBoundingClientRect().height : 0);
        return Math.round(h) + 12;
    }

    function scrollBlockIntoView(block) {
        if (!block) return;
        var offset = stickyOffset();
        var rect = block.getBoundingClientRect();
        /* القسم بيتحاذى من فوق تحت المشغّل بالظبط، مش في نص الشاشة */
        var top = window.scrollY + rect.top - offset;
        window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: 'smooth' });
    }

    /* الكلمة اللي بتتقرأ لو طلعت تحت المشغّل أو ورا الشريط السفلي، نزحلقها للنور */
    function ensureWordVisible(el) {
        if (!el) return;
        var offset = stickyOffset();
        var rect = el.getBoundingClientRect();
        var bottomLimit = window.innerHeight - 96;
        if (rect.top < offset || rect.bottom > bottomLimit) {
            var target = window.scrollY + rect.top - offset - 28;
            window.scrollTo({ top: Math.max(0, Math.round(target)), behavior: 'smooth' });
        }
    }

    function markSection(sec) {
        var blocks = document.querySelectorAll('.ablock');
        for (var i = 0; i < blocks.length; i += 1) {
            var on = Number(blocks[i].getAttribute('data-sec')) === Number(sec);
            blocks[i].classList.toggle('on', on);
            if (on) scrollBlockIntoView(blocks[i]);
        }
    }

    function setAudioSub(text) {
        var sub = document.getElementById('audio-sub');
        if (sub) sub.textContent = text;
    }

    function bindAudio(levelNumber, index) {
        var key = levelNumber + '-' + index;
        var clips = (typeof AUDIO_CLIPS !== 'undefined' && AUDIO_CLIPS[key]) || null;
        var toggle = document.getElementById('audio-toggle');
        if (!clips || !toggle) return;

        if (!audioEl) {
            audioEl = new Audio();
            audioEl.preload = 'auto';
        }
        audioNow.key = key;
        audioNow.clips = clips;
        var saved = store.audio[key] || { sec: 0, time: 0 };
        audioNow.index = Math.min(Math.max(saved.sec || 0, 0), clips.length - 1);
        /* أول تشغيل بعد فتح الدرس يبدأ من المكان المحفوظ، وبعد كده من موضع المشغّل نفسه */
        audioNow.pendingTime = Number(saved.time) || 0;
        audioNow.loaded = false;

        function savePosition() {
            store.audio[key] = { sec: audioNow.index, time: audioEl.currentTime || 0 };
        }

        function setBar(ratio, time, total) {
            var bar = document.getElementById('audio-bar');
            if (!bar) return;
            bar.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
            if (typeof time === 'number') bar.setAttribute('data-time', time.toFixed(2));
            if (typeof total === 'number') bar.setAttribute('data-dur', total.toFixed(2));
        }

        function clipDuration(sec) {
            var clip = clips[sec];
            if (clip && typeof clip === 'object' && clip.dur) return Number(clip.dur);
            return 0;
        }

        function clipSource(sec) {
            var clip = clips[sec];
            return (clip && typeof clip === 'object') ? clip.src : clip;
        }

        function icon(value) {
            var el = document.getElementById('audio-icon');
            if (el) el.textContent = value;
        }

        var lastWord = -1;

        function clearWords() {
            var on = document.querySelectorAll('.w.on');
            for (var i = 0; i < on.length; i += 1) on[i].classList.remove('on');
            lastWord = -1;
        }

        function highlightWord(sec, t) {
            var meta = clips[sec];
            if (!meta || !meta.words) return;
            var idx = -1;
            for (var i = 0; i < meta.words.length; i += 1) {
                if (t >= meta.words[i][0] && t < meta.words[i][1]) { idx = i; break; }
            }
            if (idx === lastWord) return;
            clearWords();
            if (idx < 0) return;
            var el = document.querySelector('.ablock[data-sec="' + sec + '"] .w[data-w="' + idx + '"]');
            if (el) {
                el.classList.add('on');
                lastWord = idx;
                ensureWordVisible(el);
            }
        }

        function loop() {
            if (!audioNow.playing) { audioNow.raf = null; return; }
            highlightWord(audioNow.index, audioEl.currentTime || 0);
            audioNow.raf = requestAnimationFrame(loop);
        }

        function startLoop() {
            if (!audioNow.raf) audioNow.raf = requestAnimationFrame(loop);
        }

        function stopLoop() {
            if (audioNow.raf) { cancelAnimationFrame(audioNow.raf); audioNow.raf = null; }
            clearWords();
        }

        function playSection(sec, fromTime) {
            audioNow.index = sec;
            audioNow.loaded = true;
            audioEl.src = clipSource(sec);
            audioEl.playbackRate = Number(store.audioRate) || 1;
            try { audioEl.currentTime = fromTime || 0; } catch (error) { /* أول تحميل */ }
            markSection(sec);
            setAudioSub('القسم ' + ar(sec + 1) + ' من ' + ar(clips.length));
            var started = audioEl.play();
            if (started && started.catch) started.catch(function () { setAudioSub('اضغط عشان تبدأ'); });
            audioNow.playing = true;
            icon('\u23F8');
            lastWord = -1;
            startLoop();
        }

        toggle.addEventListener('click', function () {
            if (audioNow.playing) {
                audioEl.pause();
                audioNow.playing = false;
                icon('\u25B6');
                stopLoop();
                savePosition();
                saveStore();
                return;
            }
            playSection(audioNow.index, audioNow.loaded ? (audioEl.currentTime || 0) : audioNow.pendingTime);
        });

        audioEl.onended = function () {
            if (audioNow.index + 1 < clips.length) {
                playSection(audioNow.index + 1, 0);
            } else {
                audioNow.playing = false;
                icon('\u25B6');
                setAudioSub('خلص الدرس الصوتي');
                markSection(-1);
                store.audio[key] = { sec: 0, time: 0 };
                saveStore();
            }
        };

        var lastSaved = 0;
        audioEl.ontimeupdate = function () {
            var d = audioEl.duration;
            if (!isFinite(d) || d <= 0) d = clipDuration(audioNow.index);
            if (d) setBar(audioEl.currentTime / d, audioEl.currentTime, d);
            var now = Date.now();
            if (now - lastSaved > 2000) {
                lastSaved = now;
                savePosition();
            }
        };

        var rates = document.querySelectorAll('.prate');
        for (var r = 0; r < rates.length; r += 1) {
            rates[r].addEventListener('click', function (event) {
                var rate = Number(event.currentTarget.getAttribute('data-rate'));
                store.audioRate = rate;
                saveStore();
                audioEl.playbackRate = rate;
                for (var k = 0; k < rates.length; k += 1) rates[k].classList.toggle('on', rates[k] === event.currentTarget);
            });
        }

        if (saved.time > 0.5 || saved.sec > 0) markSection(audioNow.index);
    }

    function bindLesson() {
        var path = currentPath();
        if (path.indexOf('/lesson/') !== 0) return;
        var parts = path.split('/');
        var levelNumber = Number(parts[2]);
        var index = Number(parts[3]);
        var content = LESSON_CONTENT[levelNumber + '-' + index];
        if (!content) return;
        bindAudio(levelNumber, index);
        if (document.getElementById('lab') && typeof LABS !== 'undefined' && LABS[levelNumber + '-' + index]) {
            labBindLab(levelNumber + '-' + index);
        }
        var answered = false;
        var quizButtons = document.querySelectorAll('[data-qa]');
        for (var i = 0; i < quizButtons.length; i += 1) {
            quizButtons[i].addEventListener('click', function (event) {
                if (answered) return;
                var chosen = Number(event.currentTarget.getAttribute('data-qa'));
                var correct = chosen === content.quiz.answer;
                for (var j = 0; j < quizButtons.length; j += 1) {
                    var idx = Number(quizButtons[j].getAttribute('data-qa'));
                    quizButtons[j].classList.remove('on');
                    if (idx === content.quiz.answer) quizButtons[j].classList.add('correct');
                    else if (idx === chosen) quizButtons[j].classList.add('wrong');
                }
                document.getElementById('qres').innerHTML = '<div class="why">' + (correct ? 'صح. ' : 'لأ. ') + esc(content.quiz.why) + '</div>';
                store.quiz[levelNumber + '-' + index] = { correct: correct, at: new Date().toISOString() };
                if (!correct) store.mistakes['quiz-' + levelNumber + '-' + index] = true;
                else delete store.mistakes['quiz-' + levelNumber + '-' + index];
                saveStore();
                answered = true;
            });
        }
        var done = document.getElementById('lesson-done');
        if (done) done.addEventListener('click', function () {
            store.read[levelNumber + '-' + index] = true;
            saveStore();
            var level = LEVELS[levelNumber - 1];
            if (index < level.lessons.length - 1 && level.lessons[index + 1].kind === 'lesson') go('/lesson/' + levelNumber + '/' + (index + 1));
            else go('/level/' + levelNumber);
        });
    }

    window.addEventListener('hashchange', render);
    render();
})();
