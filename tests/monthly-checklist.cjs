const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const checklist = require('../js/monthly-checklist.js');

for (const Course of ['IELTS', 'IELTS Academic', 'IELTS UKVI', 'ielts-general']) {
  assert.equal(checklist.checklistType({ Course }), 'ielts');
}
for (const Course of ['Diploma in English Part 1', 'Diploma in English Part 2', 'DIPLOMA IN ENGLISH', 'Diploma_English']) {
  assert.equal(checklist.checklistType({ Course }), 'diploma');
}
for (const Course of ['Spoken English', 'Business English', 'Kids English', 'PTE', 'IT Diploma']) {
  assert.equal(checklist.checklistType({ Course, BatchName: 'IELTS preparation room' }), null);
}
assert.equal(checklist.checklistType({ BatchName: 'IELTS - Sunday' }), 'ielts');
assert.equal(checklist.currentMonth(new Date('2026-11-30T19:00:00Z')), '2026-12');
assert.equal(checklist.currentMonth(new Date('2026-12-31T19:00:00Z')), '2027-01');
assert.equal(checklist.monthLabel('2026-12'), 'December 2026');
for (const month of ['', '2026-13', '2026-00', '2026-1', '<img>']) {
  assert.throws(() => checklist.monthLabel(month), /valid checklist month/);
}

const info = { Course: 'IELTS', BatchName: 'Sunday & Evening', GroupClassID: 'G1', BranchName: 'Jaffna', TeacherName: 'Teacher', Days: 'Sunday', StartDate: '2026-10-01' };
const students = Array.from({ length: 41 }, (_, i) => ({
  StudentID: 'S' + i, StudentName: i === 0 ? '<script>alert("name")</script>' : 'Student ' + i,
  RegistrationNumber: 'R' + i, BatchStatus: i === 1 ? 'Dropped' : 'Active',
  attendance: i === 2 ? { '2026-12-01': 'Present' } : {}
}));
const before = JSON.stringify(students);
const html = checklist.buildDocument({ info, students, month: '2026-12', time: '09:00 - 10:30' });
assert.equal(JSON.stringify(students), before, 'printing cannot change attendance or task data');
assert.equal((html.match(/<section class="sheet">/g) || []).length, 3);
assert.match(html, /Page 3 of 3/);
assert.match(html, /All 41 students/);
assert.match(html, /<td>41<\/td>/);
assert.match(html, /R1<\/td>/, 'all batch members are included, including those without attendance');
assert.doesNotMatch(html, /<script>/);
assert.match(html, /&lt;script&gt;alert\(&quot;name&quot;\)&lt;\/script&gt;/);
assert.match(html, /Sunday &amp; Evening/);
assert.match(html, /Month: December 2026/);
assert.match(html, /01 Oct 2026/);
assert.match(html, /size: A4 landscape/);
assert.match(html, /Mock Test \(DMI lab, band\)/);
assert.match(html, /Knowledge Check/);
assert.equal((html.match(/<td class="(?:split |marks )?task"><\/td>/g) || []).length, 60 * 32, 'all IELTS task boxes are blank');
const diploma = checklist.buildDocument({ info: { ...info, Course: 'Diploma in English Part 2' }, students: students.slice(0, 20), month: '2027-01' });
assert.equal((diploma.match(/<section class="sheet">/g) || []).length, 1);
assert.match(diploma, /Part 1 Book Full/);
assert.match(diploma, /Part 2 Book Full/);
assert.match(diploma, /AI Speaking/);
assert.match(diploma, /Unit Exam/);
assert.equal((diploma.match(/<td class="(?:split |marks )?task"><\/td>/g) || []).length, 20 * 29, 'all diploma task boxes are blank');
assert.throws(() => checklist.buildDocument({ info, students: [], month: '2026-12' }), /no students/);
assert.throws(() => checklist.buildDocument({ info: { Course: 'PTE' }, students, month: '2026-12' }), /only for IELTS/);

// Exercise the actual page handlers with a browser-like context, without live student data.
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, { value: '', style: {}, classList: { add() {}, remove() {} }, options: [], replaceChildren() {} });
  return elements.get(id);
};
const toasts = [], previews = [];
const context = {
  console, Date, Intl, Set, Map, URLSearchParams, DMIMonthlyChecklist: checklist,
  requireAuth: () => ({ role: 'teacher' }),
  document: { getElementById: element },
  showToast: message => toasts.push(message),
  location: { search: '' },
  apiCall: () => { throw new Error('Printing must not call the backend'); },
  open: () => ({ document: { open() {}, write: value => previews.push(value), close() {} } })
};
context.window = context;
vm.createContext(context);
const page = fs.readFileSync(__dirname + '/../class-book.html', 'utf8');
const script = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const user = requireAuth'));
vm.runInContext(script.replace('    loadClasses();', ''), context);
context.testInfo = info;
context.testStudents = students;
vm.runInContext('currentClass=testInfo;currentBook={students:testStudents};', context);
element('class-select').value = 'G1';
element('checklist-month').value = '2026-12';
assert.match(context.renderMonthlyChecklist(), /all 41 students/);
context.printMonthlyChecklist();
assert.equal(previews.length, 1);
vm.runInContext('bulkSaving=true;', context);
context.printMonthlyChecklist();
assert.equal(previews.length, 1, 'printing is blocked while saving attendance');
vm.runInContext('bulkSaving=false;classBookLoading=true;', context);
context.printMonthlyChecklist();
assert.equal(previews.length, 1, 'printing is blocked while reloading attendance');
vm.runInContext('classBookLoading=false;', context);
element('class-select').value = 'G2';
context.printMonthlyChecklist();
assert.equal(previews.length, 1, 'an old batch cannot print during a class switch');
element('class-select').value = 'G1';
context.open = () => null;
context.printMonthlyChecklist();
assert.match(toasts.at(-1), /Allow pop-ups/);
vm.runInContext('currentClass={Course:"Spoken English"};', context);
assert.equal(context.renderMonthlyChecklist(), '');
console.log('PASS monthly templates, course scope, all-student roster, blank tasks, pagination, escaping, month handling, and Class Book print integration');
