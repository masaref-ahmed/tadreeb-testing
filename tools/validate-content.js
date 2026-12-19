#!/usr/bin/env node
/* فحص محتوى «تدريب التستنج»: تحميل ملفات المحتوى في vm وطباعة إحصائيات + فشل لو في تناقض.
   تشغيل: node tools/validate-content.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');

const levelFiles = fs.readdirSync(src).filter((f) => /^level\d+\.js$/.test(f)).sort((a, b) => {
    return Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]);
});

const files = ['data.js', 'globals.js', 'lessons.js', ...levelFiles, 'grader.js'];
const code = files.map((f) => '/* ==== ' + f + ' ==== */\n' + fs.readFileSync(path.join(src, f), 'utf8')).join('\n');

const sandbox = { window: {}, localStorage: { getItem: () => null, setItem: () => {} }, console };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const collector = `
;__collect({
    LEVELS: typeof LEVELS !== 'undefined' ? LEVELS : null,
    BUGS: typeof BUGS !== 'undefined' ? BUGS : null,
    FINAL_EXAM: typeof FINAL_EXAM !== 'undefined' ? FINAL_EXAM : null,
    LESSON_CONTENT: typeof LESSON_CONTENT !== 'undefined' ? LESSON_CONTENT : null,
    PRACTICES: typeof PRACTICES !== 'undefined' ? PRACTICES : null,
    EXAMS: typeof EXAMS !== 'undefined' ? EXAMS : null,
    LEVEL1_EXAM: typeof LEVEL1_EXAM !== 'undefined' ? LEVEL1_EXAM : null,
    Grader: (window && window.Grader) || null
});
`;

let data = null;
sandbox.__collect = (value) => { data = value; };

try {
    vm.runInContext(code + collector, sandbox, { filename: 'content-bundle.js' });
} catch (error) {
    console.error('FAIL: المحتوى مش بيتحمّل:', error.message);
    process.exit(1);
}

const problems = [];
const warnings = [];
const { LEVELS, BUGS, FINAL_EXAM, LESSON_CONTENT, PRACTICES, EXAMS, LEVEL1_EXAM, Grader } = data;

if (!LEVELS || !Array.isArray(LEVELS)) problems.push('LEVELS مش موجودة أو مش مصفوفة');
if (!LESSON_CONTENT) problems.push('LESSON_CONTENT مش موجودة');

const exams = Object.assign({}, EXAMS);
if (LEVEL1_EXAM && !exams[1]) exams[1] = LEVEL1_EXAM;

function optionStats(label, questions) {
    const total = questions.length;
    const indexCount = [0, 0, 0, 0];
    let longestCorrect = 0;
    let correctIsFirst = 0;
    questions.forEach((q) => {
        if (!Array.isArray(q.options)) return;
        indexCount[q.answer] = (indexCount[q.answer] || 0) + 1;
        if (q.answer === 0 || q.answer === 1) correctIsFirst += 1;
        const lengths = q.options.map((o) => String(o).length);
        const correctLength = lengths[q.answer] || 0;
        const maxOther = Math.max.apply(null, lengths.filter((_, i) => i !== q.answer).concat([0]));
        if (correctLength > maxOther) longestCorrect += 1;
    });
    return {
        label,
        total,
        index: indexCount,
        pctFirstTwo: total ? Math.round((correctIsFirst / total) * 100) : 0,
        pctLongest: total ? Math.round((longestCorrect / total) * 100) : 0
    };
}

console.log('== عدد العناصر لكل مستوى ==');
const allStats = [];
LEVELS.forEach((level) => {
    const n = level.n;
    const lessons = Array.isArray(level.lessons) ? level.lessons : [];
    const explain = lessons.filter((l) => l.kind === 'lesson');
    const practiceItems = lessons.filter((l) => l.kind === 'practice');
    const examItems = lessons.filter((l) => l.kind === 'exam');
    const contentKeys = explain.map((_, i) => n + '-' + i).filter((key) => LESSON_CONTENT && LESSON_CONTENT[key]);
    const practice = PRACTICES && PRACTICES[n];
    const exam = exams[n];

    console.log(
        `المستوى ${n}: دروس=${explain.length} (محتوى=${contentKeys.length})، ` +
        `عناصر تمرين=${practiceItems.length}، عناصر امتحان=${examItems.length}، ` +
        `تمرين=${practice ? (practice.type || '—') : 'ناقص'}، امتحان=${exam ? exam.mcq.length + '+' + exam.written.length : 'ناقص'}`
    );

    if (contentKeys.length !== explain.length) problems.push(`المستوى ${n}: ${explain.length} درس شرح بس ${contentKeys.length} محتوى مكتوب`);
    if (!practice) problems.push(`المستوى ${n}: مفيش تمرين (PRACTICES[${n}])`);
    if (!exam) problems.push(`المستوى ${n}: مفيش امتحان (EXAMS[${n}])`);
    if (practiceItems.length !== 1) problems.push(`المستوى ${n}: عدد عناصر التمرين في القائمة = ${practiceItems.length} (لازم ١)`);
    if (examItems.length !== 1) problems.push(`المستوى ${n}: عدد عناصر الامتحان في القائمة = ${examItems.length} (لازم ١)`);

    if (practice && Array.isArray(practice.rubric)) {
        if (typeof practice.need === 'number' && practice.need > practice.rubric.length) {
            problems.push(`المستوى ${n}: need=${practice.need} أكبر من عدد نقاط التمرين ${practice.rubric.length}`);
        }
    }

    if (exam) {
        const ids = [];
        exam.mcq.forEach((q) => {
            ids.push(q.id);
            if (!Array.isArray(q.options) || q.answer === undefined) problems.push(`سؤال ${q.id}: اختيارات ناقصة`);
            else if (q.answer < 0 || q.answer >= q.options.length) problems.push(`سؤال ${q.id}: answer=${q.answer} خارج المدى (${q.options.length} اختيارات)`);
        });
        exam.written.forEach((q) => {
            ids.push(q.id);
            if (!Array.isArray(q.rubric) || !q.rubric.length) problems.push(`سؤال ${q.id}: مفيش نقاط تصحيح`);
            else if (typeof q.need === 'number' && q.need > q.rubric.length) problems.push(`سؤال ${q.id}: need=${q.need} أكبر من ${q.rubric.length} نقاط`);
        });
        const seen = {};
        ids.forEach((id) => {
            if (seen[id]) problems.push(`id متكرر في امتحان المستوى ${n}: ${id}`);
            seen[id] = true;
        });
        allStats.push(optionStats('امتحان المستوى ' + n, exam.mcq));
    }
});

if (FINAL_EXAM) {
    allStats.push(optionStats('الامتحان النهائي', FINAL_EXAM.mcq));
    const ids = FINAL_EXAM.mcq.map((q) => q.id).concat(FINAL_EXAM.written.map((q) => q.id));
    const seen = {};
    ids.forEach((id) => { if (seen[id]) problems.push('id متكرر في الامتحان النهائي: ' + id); seen[id] = true; });
} else {
    problems.push('FINAL_EXAM مش موجود');
}

console.log('\n== توزيع الإجابة الصح في الاختيارات ==');
allStats.forEach((s) => {
    console.log(`${s.label}: ${s.total} سؤال · index=${JSON.stringify(s.index)} · الإجابة الصح في أول اختيارين ${s.pctFirstTwo}% · الأطول ${s.pctLongest}%`);
});

const everyMcq = [];
LEVELS.forEach((level) => {
    const exam = exams[level.n];
    if (exam) exam.mcq.forEach((q) => everyMcq.push(q));
});
if (FINAL_EXAM) FINAL_EXAM.mcq.forEach((q) => everyMcq.push(q));

const total = everyMcq.length;
const indexTotals = [0, 0, 0, 0];
let longest = 0;
everyMcq.forEach((q) => {
    indexTotals[q.answer] = (indexTotals[q.answer] || 0) + 1;
    const lengths = q.options.map((o) => String(o).length);
    if ((lengths[q.answer] || 0) > Math.max.apply(null, lengths.filter((_, i) => i !== q.answer).concat([0]))) longest += 1;
});
const pctFirstTwo = total ? Math.round(((indexTotals[0] + indexTotals[1]) / total) * 100) : 0;
const pctLongest = total ? Math.round((longest / total) * 100) : 0;
console.log(`\nالإجمالي: ${total} سؤال · index=${JSON.stringify(indexTotals)} · أول اختيارين ${pctFirstTwo}% · الأطول ${pctLongest}%`);

if (pctLongest > 25) problems.push(`الإجابة الصح هي الأطول في ${pctLongest}% من أسئلة الامتحانات (الحد ٢٥%)`);

/* نفس الفحص للكويزات */
const quizList = [];
Object.keys(LESSON_CONTENT || {}).forEach((key) => {
    const quiz = LESSON_CONTENT[key] && LESSON_CONTENT[key].quiz;
    if (quiz && Array.isArray(quiz.options)) quizList.push({ key, quiz });
});
let quizLongest = 0;
let quizShortest = 0;
let quizBigGap = 0;
quizList.forEach(({ quiz }) => {
    const lengths = quiz.options.map((o) => String(o).length);
    const correct = lengths[quiz.answer] || 0;
    const others = lengths.filter((_, i) => i !== quiz.answer);
    const maxOther = Math.max.apply(null, others.concat([0]));
    const minOther = Math.min.apply(null, others.concat([correct]));
    if (correct > maxOther) {
        quizLongest += 1;
        if (correct - maxOther > 6) quizBigGap += 1;
    }
    if (correct < minOther) quizShortest += 1;
});
const quizPct = quizList.length ? Math.round((quizLongest / quizList.length) * 100) : 0;
console.log(`\nكويزات: ${quizList.length} · الإجابة الصح هي الأطول ${quizLongest} (${quizPct}%) · الأقصر ${quizShortest}`);
if (quizBigGap > 0) problems.push(`كويزات: ${quizBigGap} سؤال الإجابة الصح فيه أطول من كل الاختيارات بفرق أكتر من ٦ حروف`);
if (quizPct > 25) problems.push(`كويزات: الإجابة الصح هي الأطول في ${quizPct}% (الحد ٢٥%)`);

/* فرق كبير في الطول في الامتحانات */
let examBigGap = 0;
everyMcq.forEach((q) => {
    const lengths = q.options.map((o) => String(o).length);
    const correct = lengths[q.answer] || 0;
    const others = lengths.filter((_, i) => i !== q.answer);
    if (correct > Math.max.apply(null, others.concat([0])) + 6) examBigGap += 1;
});
if (examBigGap > 0) problems.push(`امتحانات: ${examBigGap} سؤال الإجابة الصح فيه أطول من كل الاختيارات بفرق أكتر من ٦ حروف`);
if (indexTotals[3] === 0 && total > 20) warnings.push('مفيش ولا سؤال إجابته index ٣ في المصدر (التخليط وقت العرض بيغطي ده)');

let quizTotal = 0;
Object.keys(LESSON_CONTENT || {}).forEach((key) => {
    const lesson = LESSON_CONTENT[key];
    if (lesson && lesson.quiz) {
        quizTotal += 1;
        const options = lesson.quiz.options || [];
        if (typeof lesson.quiz.answer !== 'number' || lesson.quiz.answer < 0 || lesson.quiz.answer >= options.length) {
            problems.push('كويز ' + key + ': answer خارج المدى');
        }
    }
});
console.log(`كويزات الدروس: ${quizTotal}`);

if (!Grader) problems.push('Grader مش موجود (grader.js)');
else {
    const checks = [
        ['مخاطططر', ['مخاطر', 'خطر'], true],
        ['هختار datatestid', ['data-testid'], true],
        ['كلام مالوش علاقة', ['مخاطر', 'خطر'], false]
    ];
    checks.forEach(([text, terms, expected]) => {
        const got = Grader.match(text, terms);
        if (got !== expected) problems.push('Grader.match فشل في: ' + text + ' (النتيجة ' + got + ')');
    });
}

if (warnings.length) {
    console.log('\n== تحذيرات ==');
    warnings.forEach((w) => console.log('• ' + w));
}

if (problems.length) {
    console.log('\n== مشاكل ==');
    problems.forEach((p) => console.log('✗ ' + p));
    process.exit(1);
}
console.log('\nالفحص نجح: مفيش تناقضات.');
