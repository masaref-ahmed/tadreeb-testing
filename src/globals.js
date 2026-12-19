/* فتح كل حاجة: كل المستويات والامتحانات والشهادة متاحة للمراجعة من غير قفل */
var OPEN_ALL = true;

/* حاويات المحتوى */
var LESSON_CONTENT = {};
var PRACTICES = {};
var EXAMS = {};

/* المستوى الأول: تمرينه تطبيق «دفتر» اللي فيه العيوب، وامتحانه في data.js */
EXAMS[1] = LEVEL1_EXAM;
PRACTICES[1] = { type: 'app' };
