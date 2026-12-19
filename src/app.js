/* تدريب التستنج — منطق التطبيق (تصميم: كلود، مبني على نفس الهوية) */
(function () {
    'use strict';

    /* ================= التخزين ================= */
    var STORE_KEY = 'qa.v2.state';

    function loadStore() {
        try {
            var raw = localStorage.getItem(STORE_KEY) || localStorage.getItem('qa.v1.state');
            var parsed = raw ? JSON.parse(raw) : null;
            return {
                reports: (parsed && parsed.reports) ? parsed.reports : {},
                exams: (parsed && parsed.exams) ? parsed.exams : {},
                name: (parsed && parsed.name) ? parsed.name : '',
                read: (parsed && parsed.read) ? parsed.read : {},
                practice: (parsed && parsed.practice) ? parsed.practice : {}
            };
        } catch (error) {
            return { reports: {}, exams: {}, name: '', read: {}, practice: {} };
        }
    }

    EXAMS[1] = LEVEL1_EXAM;
    PRACTICES[1] = { type: 'app' };

    var store = loadStore();
    var storageOK = true;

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

    function norm(input) {
        return String(input || '').toLowerCase()
            .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
            .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
            .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    }

    function conceptMatch(text, terms) {
        if (window.Grader) return window.Grader.match(text, terms);
        var list = Array.isArray(terms) ? terms : [terms];
        return list.some(function (term) { return norm(text).indexOf(norm(term)) !== -1; });
    }

    function hit(text, term) {
        var t = norm(term);
        return Boolean(t) && norm(text).indexOf(t) !== -1;
    }

    function weightOf(text, terms) {
        var sum = 0;
        for (var i = 0; i < terms.length; i += 1) {
            if (hit(text, terms[i])) sum += Math.max(1, norm(terms[i]).split(' ').length);
        }
        return sum;
    }

    function stepCount(text) {
        var byLine = String(text || '').split(/\n+/).filter(function (line) { return line.trim().length > 3; });
        if (byLine.length >= 2) return byLine.length;
        return String(text || '').split(/(?:^|\s)\d+\s*[).\-]\s*/).filter(function (part) { return part.trim().length > 3; }).length;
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
        var found = foundBugs().length;
        var final = store.exams['final'];
        var level = store.exams['level-1'];
        var pct = Math.round(((found / BUGS.length) * 0.6 + (level && level.passed ? 0.2 : 0) + (final && final.passed ? 0.2 : 0)) * 100);
        var ring = document.getElementById('ring');
        if (!ring) return;
        var c = 2 * Math.PI * 14;
        ring.querySelector('.val').setAttribute('stroke-dasharray', c.toFixed(1));
        ring.querySelector('.val').setAttribute('stroke-dashoffset', (c * (1 - pct / 100)).toFixed(1));
        ring.querySelector('text').textContent = ar(pct) + '٪';
    }

    /* ================= الرئيسية ================= */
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

        return '<div class="coach" id="coach">' + COACH +
            '<div class="bubble" id="bubble">أهلاً يا بطل! أنا سامي مدرّبك. هنبدأ من الصفر، وكل درس هتطبّقه على طول.</div></div>' +
            '<div class="prog"><div class="row"><span>عيوب «دفتر» اللي لقيتها</span><span>' + ar(found) + ' من ' + ar(BUGS.length) + ' عيوب</span></div>' +
            '<div class="dots">' + dots + '</div></div>' +
            '<button class="btn" data-go="/level/' + currentLevel + '">كمّل من حيث ما وقفت</button>' +
            '<div class="sm" style="text-align:center;margin-top:8px">المستوى ' + ar(currentLevel) + ' · ' + esc(current.lessons[0].t) + '</div>' +
            '<div class="card lvl"><div class="top"><div><div class="sm">المستوى ' + ar(currentLevel) + ' من ' + ar(10) + '</div><h2>' + esc(current.title) + '</h2></div>' +
            '<span class="tag">' + ar(lessonsDone) + ' من ' + ar(current.lessons.length) + ' خلصت</span></div>' +
            '<div class="dots">' + lessonDots + '</div>' +
            '<div class="chips"><span>' + ar(explainCount(currentLevel)) + ' دروس شرح</span><span>' + (PRACTICES[currentLevel].type === 'app' ? 'تمرين على «دفتر»' : 'تمرين كتابة') + '</span><span>امتحان</span></div></div>' +
            '<h2 class="sec">طريقك لحد الشغل</h2>' +
            '<ul class="road">' + road + '</ul>';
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
            return '<li class="' + cls + '" style="--i:' + (item.n - 1) + '" data-go="/level/' + item.n + '">' +
                '<span class="n"' + (item.n > 9 ? ' style="font-size:11px"' : '') + '>' + ar(item.n) + '</span>' + esc(item.title) +
                (item.n === cur ? '<span class="here">إنت هنا</span>' : '') + '</li>';
        }).join('') + '<li class="certstep" style="--i:10" data-go="/certificate"><span class="n">★</span><b>الشهادة والبورتفوليو</b></li>';

        return '<button class="back" data-go="/">‹ الرئيسية</button>' +
            '<h2 class="sec" style="margin-top:0">طريقك لحد الشغل</h2>' +
            '<p class="sm">عشرة مستويات. كل مستوى فيه دروس شرح قصيرة، وتمرين على تطبيق فيه عيوب، وامتحان.</p>' +
            '<ul class="road" style="margin-top:14px">' + items + '</ul>' +
            '<div class="card" style="margin-top:18px"><div class="sm">الشغل الجاهز دلوقتي</div><b style="font-size:15px">' + ar(LEVELS.length) + ' مستويات كاملة: ' + ar(totalLessons()) + ' درس شرح، وتمرين بعد كل مستوى، وامتحان لكل مستوى وامتحان نهائي</b></div>';
    }

    /* ================= المستوى الأول ================= */
    function levelUnlocked(n) {
        if (n === 1) return true;
        var prev = store.exams['level-' + (n - 1)];
        return Boolean(prev && prev.passed);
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
        var level = LEVELS[n - 1];
        var practice = PRACTICES[n];
        var exam = EXAMS[n];
        var examOpen = allReadFor(n) && practiceDone(n);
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
                '<div class="toast" id="t">اختار حقل وشوف التطبيق بيعمل إيه</div>' +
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
            return '<div><div class="lab">' + esc(label) + '</div>' +
                '<input class="inp" id="f-' + key + '" type="' + type + '" dir="auto" autocomplete="off">' +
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

        var cards = LEVELS.map(function (level) {
            var result = store.exams['level-' + level.n];
            var open = levelUnlocked(level.n);
            var exam = EXAMS[level.n];
            var count = exam ? exam.mcq.length : 0;
            var note = level.n === 1 ? 'عيوب لقطتها: ' + ar(found) + ' من ' + ar(5) + '.' : 'النجاح يفتح المستوى اللي بعده.';
            return '<div class="card" style="margin-top:12px' + (open ? '' : ';opacity:.62') + '">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:15px">المستوى ' + ar(level.n) + ' · ' + esc(level.title) + '</b>' +
                '<span class="tag">' + (result ? ar(result.best) + ' من ' + ar(100) : open ? 'متاح' : 'مقفول') + '</span></div>' +
                '<p class="sm" style="margin-top:6px">' + ar(count) + ' أسئلة اختيار من متعدد وسؤال كتابي. ' + note + '</p>' +
                '<div class="btn-row"><button class="btn' + (result ? ' secondary' : '') + '" data-go="/exam/level-' + level.n + '" data-tap>' +
                (open ? (result ? 'حاول تاني' : 'ابدأ الامتحان') : 'يتفتح بعد المستوى ' + ar(level.n - 1)) + '</button></div></div>';
        }).join('');

        return '<h2 class="sec" style="margin-top:0">الامتحانات</h2>' +
            '<p class="sm">امتحان قصير بعد كل مستوى، وامتحان نهائي شامل شرط قبل الشهادة. النجاح من ' + ar(70) + '٪، وإعادة المحاولة مفتوحة.</p>' +
            cards +
            '<div class="card" style="margin-top:18px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:16px">الامتحان النهائي</b>' +
            '<span class="tag">' + (final ? ar(final.best) + ' من ' + ar(100) : 'لسه') + '</span></div>' +
            '<p class="sm" style="margin-top:6px">' + ar(FINAL_EXAM.mcq.length) + ' أسئلة وسؤالين كتابيين، بيغطي المستويات العشرة.</p>' +
            '<div class="btn-row"><button class="btn secondary" data-go="/exam/final" data-tap>' + (final ? 'حاول تاني' : 'ابدأ الامتحان النهائي') + '</button></div></div>';
    }

    var examState = {};
    function examStore(exam) {
        if (!examState[exam.id]) examState[exam.id] = { answers: {}, written: {}, result: null };
        return examState[exam.id];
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
            var options = q.options.map(function (option, oi) {
                var cls = 'opt';
                if (state.result) { if (oi === q.answer) cls += ' correct'; else if (chosen === oi) cls += ' wrong'; }
                else if (chosen === oi) cls += ' on';
                return '<button type="button" class="' + cls + '" data-q="' + q.id + '" data-i="' + oi + '" data-tap' + (state.result ? ' disabled' : '') + '>' +
                    '<span class="bullet"></span><span>' + esc(option) + '</span></button>';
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
                    (grade.feedback ? '<p><b>ملاحظة:</b> ' + esc(grade.feedback) + '</p>' : '') +
                    '<p><b>إجابة نموذجية:</b></p><p>' + esc(q.model) + '</p></div>' : '') + '</div>';
        }).join('');

        var result = '';
        if (state.result) {
            result = '<h2 class="sec">' + (state.result.passed ? 'عدّيت الامتحان 🎉' : 'الدرجة أقل من الحد') + '</h2>' +
                '<div class="card"><div class="grade-score" style="font-size:24px">' + ar(state.result.score) + ' من ' + ar(100) + '</div>' +
                '<ul class="score-lines" style="margin-top:8px"><li>اختيار من متعدد: ' + ar(state.result.mcq) + ' من ' + ar(80) + '</li>' +
                '<li>السؤال الكتابي: ' + ar(state.result.writtenScore) + ' من ' + ar(20) + '</li></ul>' +
                '<p class="sm">' + (state.result.passed ? 'الدرجة اتسجلت في تقدمك.' : 'راجع الأسئلة وجرب تاني، المحاولة مفتوحة.') + '</p>' +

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

    function submitExam(exam, state) {
        var mcqPoints = 80 / exam.mcq.length;
        var writtenPoints = 20 / exam.written.length;
        var correct = exam.mcq.filter(function (q) { return state.answers[q.id] === q.answer; }).length;
        var mcq = correct * mcqPoints;
        var writtenGrades = {};
        var writtenScore = 0;

        exam.written.forEach(function (q) {
            var answer = state.written[q.id] || '';
            var matched = [], missed = [];
            q.rubric.forEach(function (item) {
                if (conceptMatch(answer, item.any)) matched.push(item.label);
                else missed.push(item.label);
            });
            writtenGrades[q.id] = { matched: matched, missed: missed };
            writtenScore += matched.length >= q.need ? writtenPoints : (matched.length / q.need) * writtenPoints;
        });

        var score = Math.round(mcq + writtenScore);
        state.result = { score: score, passed: score >= 70, mcq: Math.round(mcq), writtenScore: Math.round(writtenScore), writtenGrades: writtenGrades };
        saveExamResult(exam, state.result);
        saveStore();
        render();
    }

    function saveExamResult(exam, result) {
        var previous = store.exams[exam.id];
        store.exams[exam.id] = {
            best: Math.max(result.score, previous ? previous.best : 0),
            last: result.score,
            attempts: (previous ? previous.attempts : 1) + 1,
            passed: result.score >= 70 || Boolean(previous && previous.passed)
        };
    }

    /* ================= الشهادة ================= */
    function viewCertificate() {
        var final = store.exams['final'];
        var passed = Boolean(final && final.passed);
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
            '<div class="cert ' + (passed ? 'unlocked' : 'locked') + '"><div class="in">' +
            '<div class="small">تدريب التستنج: من الصفر لشغل</div>' +
            '<div class="t">شهادة إتمام</div>' +
            '<div class="small">بتشهد المنصة إن</div>' +
            '<div class="nm">' + esc(studentName || 'اسم المتدرب') + '</div>' +
            '<div class="small">أتمّ بنجاح ' + ar(10) + ' مستويات في اختبار البرمجيات</div>' +
            '<div class="foot"><div><div class="grade-big">' + (final ? ar(final.best) + ' من ' + ar(100) : '—') + '</div>الدرجة</div>' +
            seal +
            '<div><div class="grade-big" style="font-size:15px">' + (passed ? '٢٠٢٦/١٢/١٩' : '—') + '</div>التاريخ</div></div>' +
            '</div></div>' +
            (passed ? '<div class="confetti">' + confetti + '</div>' : '<div class="lockpill">' + ICONS.lock + ' مقفولة</div>') +
            '</div>';

        var portfolio = '<h2 class="sec">البورتفوليو بتاعك</h2>' +
            '<p class="sm">شغلك الحقيقي اللي هتوريه للشركات، بيتجمّع لوحده وإنت بتتعلّم.</p>' +
            '<div class="pf">' +
            '<div class="card"><span class="ico">' + ICONS.search + '</span><div><b>تقرير عيوب «دفتر»</b><span>' + ar(found) + ' من ' + ar(5) + ' عيوب · ' + (found ? 'اتجمع' : 'بيتفتح بعد التمرين') + '</span></div></div>' +
            '<div class="card empty"><span class="ico">' + ICONS.doc + '</span><div><b>حالات اختبار تسجيل الدخول</b><span>المستوى ' + ar(2) + '</span></div></div>' +
            '<div class="card empty"><span class="ico">' + ICONS.chart + '</span><div><b>مشروع التخرج</b><span>المستوى ' + ar(10) + '</span></div></div>' +
            '</div>';

        return '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">' + (passed ? 'مبروك، شهادتك جاهزة' : 'شهادتك في الانتظار') + '</h1>' +
            '<p class="sm">' + (passed ? 'تقدر تعرضها مع البورتفوليو في التقديم.' : 'بتتفتح لما تعدّي الامتحان النهائي بدرجة ' + ar(70) + '٪ أو أكتر.') + '</p>' +
            cert +
            '<div class="card" style="margin-top:14px"><div class="field" style="margin:0"><label for="cert-name">الاسم على الشهادة</label>' +
            '<input class="inp" id="cert-name" dir="auto" value="' + esc(studentName) + '" placeholder="اكتب اسمك"></div>' +
            '<div class="btn-row"><button class="btn secondary" id="cert-save" data-tap>احفظ الاسم</button></div></div>' +
            portfolio +
            '<div class="btn-row"><button class="btn" ' + (passed ? 'data-go="/portfolio"' : 'disabled') + ' data-tap>شارك البورتفوليو</button></div>';
    }

    /* ================= البورتفوليو ================= */
    function viewPortfolio() {
        var saved = BUGS.filter(function (bug) { return store.reports[bug.id]; });
        var final = store.exams['final'];
        var passed = Boolean(final && final.passed);

        var items = saved.length ? saved.map(function (bug, index) {
            var report = store.reports[bug.id];
            return '<div class="card" style="margin-bottom:10px;display:flex;gap:12px;align-items:center">' +
                '<span class="ico" style="background:#E1F3E8">' + ICONS.check + '</span>' +
                '<div><b style="font-size:14px">' + esc(report.title || bug.titleExample) + '</b>' +
                '<span class="sm" style="display:block">الشدة: ' + esc(report.severity || '—') + ' · الدرجة ' + ar(report.score) + ' من ' + ar(100) + '</span></div></div>';
        }).join('') : '<p class="sm">لسه مفيش تقارير. أول تقرير مقبول من تمرين «دفتر» بيظهر هنا.</p>';

        return '<button class="back" data-go="/certificate">‹ الشهادة</button>' +
            '<h1 style="font-size:22px;font-weight:900;margin-bottom:4px">البورتفوليو</h1>' +
            '<p class="sm">' + (passed ? 'البورتفوليو مفتوح.' : 'مقفول لحد الامتحان النهائي، لكن شغلك بيتجمع من دلوقتي.') + '</p>' +
            '<h2 class="sec">تقارير العيوب</h2>' + items;
    }

    /* ================= التشغيل ================= */
    var ROUTES = { '/': viewHome, '/map': viewMap, '/exams': viewExams, '/certificate': viewCertificate, '/portfolio': viewPortfolio };

    function viewLesson(levelNumber, index) {
        var level = LEVELS[levelNumber - 1];
        var lesson = level.lessons[index];
        var content = LESSON_CONTENT[levelNumber + '-' + index];
        if (!content) {
            return '<button class="back" data-go="/map">‹ المستوى</button><p class="sm">الدرس ده لسه بيتكتب.</p>';
        }
        var explain = level.lessons.filter(function (item) { return item.kind === 'lesson'; });
        var position = explain.findIndex(function (item) { return item.t === lesson.t; }) + 1;

        var sections = content.sections.map(function (section) {
            if (section.code) {
                return '<h3 class="lh">' + esc(section.h) + '</h3><pre class="code" dir="ltr">' + esc(section.p) + '</pre>';
            }
            return '<h3 class="lh">' + esc(section.h) + '</h3><p class="lp">' + esc(section.p) + '</p>';
        }).join('');

        var quiz = '<div class="quiz" id="quiz"><div class="qz">سؤال سريع: ' + esc(content.quiz.q) + '</div>' +
            content.quiz.options.map(function (option, i) {
                return '<button type="button" class="opt" data-qa="' + i + '" data-tap><span class="bullet"></span><span>' + esc(option) + '</span></button>';
            }).join('') + '<div id="qres"></div></div>';

        var isLast = index >= level.lessons.length - 1;

        return '<button class="back" data-go="/level/' + levelNumber + '">‹ المستوى ' + ar(levelNumber) + ' · ' + esc(level.title) + '</button>' +
            '<div class="lessonhead"><span class="pill">الدرس ' + ar(position) + ' من ' + ar(explain.length) + '</span>' +
            '<div class="dots">' + explain.map(function (item, i) { return '<i class="' + (i < position ? 'on' : '') + '"></i>'; }).join('') + '</div></div>' +
            '<h1 class="ltitle">' + esc(content.title) + '</h1>' +
            '<p class="lead">' + esc(content.intro) + '</p>' +
            sections +
            '<div class="example"><b>' + esc(content.example.title) + '</b><p>' + esc(content.example.text) + '</p></div>' +
            quiz +
            '<div class="summary"><b>الخلاصة:</b> ' + esc(content.summary) + '</div>' +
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

    function render() {
        var path = currentPath();
        var view;
        if (path === '/exam/final') view = viewExam(FINAL_EXAM);
        else if (path.indexOf('/exam/level-') === 0) view = viewExam(EXAMS[Number(path.replace('/exam/level-', ''))]);
        else if (path.indexOf('/level/') === 0) view = viewLevel(Number(path.split('/')[2]));
        else if (path.indexOf('/lesson/') === 0) {
            var parts = path.split('/');
            view = viewLesson(Number(parts[2]), Number(parts[3]));
        } else view = ROUTES[path] ? ROUTES[path]() : viewHome();

        var html = typeof view === 'string' ? view : view.html;
        var viewEl = document.getElementById('view');
        viewEl.innerHTML = '<div class="screen">' + html + '</div>';
        if (view && view.bind) view.bind();

        renderTabs(path);
        updateRing();
        bindCommon();
        window.scrollTo(0, 0);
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
            goers[j].addEventListener('click', function (event) {
                go(event.currentTarget.getAttribute('data-go'));
            });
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
                    if (allReadFor(levelNumber) && practiceDone(levelNumber)) go('/exam/level-' + levelNumber);
                    else toast('الامتحان بيفتح بعد الدروس والتمرين');
                    return;
                }
                toast(practiceDone(levelNumber) ? 'خلصت التمرين' : 'التمرين تحت، ابدأ فيه');
            });
        }
        var certSave = document.getElementById('cert-save');
        if (certSave) certSave.addEventListener('click', function () {
            store.name = document.getElementById('cert-name').value.trim();
            saveStore();
            render();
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
            state.answers = {}; state.written = {}; state.result = null;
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
            var matched = [], missed = [];
            practice.rubric.forEach(function (item) {
                if (conceptMatch(text, item.any)) matched.push(item.label);
                else missed.push(item.label);
            });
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

    function bindLesson() {
        var path = currentPath();
        if (path.indexOf('/lesson/') !== 0) return;
        var parts = path.split('/');
        var levelNumber = Number(parts[2]);
        var index = Number(parts[3]);
        var content = LESSON_CONTENT[levelNumber + '-' + index];
        if (!content) return;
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
