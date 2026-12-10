/* Monthly paper task checklists. Attendance and task completion stay separate. */
(function (root) {
  'use strict';

  const ROWS_PER_PAGE = 20;
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  function checklistType(info) {
    const course = String(info?.Course || '').normalize('NFKC').toLowerCase().replace(/[_-]+/g, ' ');
    // Prefer the actual course; a batch label may mention unrelated courses.
    const name = course.trim() || String(info?.BatchName || '').normalize('NFKC').toLowerCase().replace(/[_-]+/g, ' ');
    if (/\bielts\b/.test(name)) return 'ielts';
    if (/\bdiploma\s+(?:in\s+)?english\b/.test(name)) return 'diploma';
    return null;
  }

  function currentMonth(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit'
    }).formatToParts(date);
    return parts.find(p => p.type === 'year').value + '-' + parts.find(p => p.type === 'month').value;
  }

  function monthLabel(month) {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Choose a valid checklist month.');
    return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(month + '-01T12:00:00Z'));
  }

  function dateLabel(value) {
    if (!value) return '________________';
    // Date-only values must not shift to the previous day in another time zone.
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? value + 'T12:00:00Z' : value);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo'
    }).format(date);
  }

  const levels = ['A1', 'A2', 'B1', 'B2'];
  const templates = {
    diploma: {
      title: 'Diploma in English (Part 1 & Part 2) - Student Task Checklist',
      groups: [
        { label: 'Login', tone: 'purple', fields: ['LMS Login'] },
        { label: 'Vocabulary Test (Tick | Marks)', tone: 'blue', vocabulary: 4 },
        { label: 'Listening', tone: 'green', fields: levels },
        { label: 'Reading', tone: 'teal', fields: levels },
        { label: 'Writing', tone: 'peach', fields: levels },
        { label: 'Unit Exam', tone: 'peach', fields: ['Set 1', 'Set 2', 'Set 3'] },
        { label: 'Books', tone: 'grey', fields: ['DIY Done', 'Part 1 Book Full', 'Part 2 Book Full'] },
        { label: 'AI', tone: 'purple', fields: ['AI Speaking'] }
      ],
      last: 'Total'
    },
    ielts: {
      title: 'IELTS - Student Task Checklist',
      groups: [
        { label: 'Learning Hub', tone: 'purple', fields: ['Hub Login', 'Level Test (band)', 'Knowledge Check'] },
        { label: 'Vocabulary Test (Tick | Marks)', tone: 'blue', vocabulary: 5 },
        { label: 'Hub Practice (write no. done)', tone: 'green', fields: ['Video Lessons', 'Read. /12', 'Listen. /10', 'Writ. /12', 'Speak. /5'] },
        { label: 'Speaking Qs', tone: 'teal', fields: ['Part 1', 'Part 2', 'Part 3'] },
        { label: 'Tests', tone: 'peach', fields: ['Practice Test', 'AI Speak Test'] },
        { label: 'Mock Test (DMI lab, band)', tone: 'peach', fields: ['L', 'R', 'W', 'S', 'Overall'] },
        { label: "Instructor's Tasks", tone: 'grey', fields: ['', '', ''] }
      ],
      last: 'Remarks'
    }
  };

  function columns(template) {
    return template.groups.flatMap(group => group.vocabulary
      ? Array.from({ length: group.vocabulary }, () => [0.5, 0.5]).flat()
      : group.fields.map(() => 1));
  }

  function header(template) {
    let first = '<tr><th rowspan="3">No</th><th rowspan="3">Reg. No</th><th rowspan="3">Student Name</th>';
    let second = '<tr>', third = '<tr>';
    for (const group of template.groups) {
      first += `<th class="${group.tone}" colspan="${group.vocabulary ? group.vocabulary * 2 : group.fields.length}">${escapeHTML(group.label)}</th>`;
      if (group.vocabulary) {
        for (let i = 1; i <= group.vocabulary; i++) {
          second += `<th class="${group.tone}" colspan="2">${i}</th>`;
          third += `<th class="${group.tone} split">Tick</th><th class="${group.tone} marks">Mark</th>`;
        }
      } else {
        second += group.fields.map(label => `<th class="${group.tone}" rowspan="2">${escapeHTML(label)}</th>`).join('');
      }
    }
    first += `<th class="yellow" rowspan="3">${template.last}</th></tr>`;
    return first + second + '</tr>' + third + '</tr>';
  }

  function buildDocument({ info, students, month, time = '' }) {
    const type = checklistType(info);
    if (!type) throw new Error('Monthly checklists are available only for IELTS and Diploma in English.');
    const label = monthLabel(month);
    if (!Array.isArray(students) || !students.length) throw new Error('There are no students in this batch to print.');
    const template = templates[type];
    const widths = columns(template);
    const fieldWidth = 76.5 / (widths.reduce((sum, width) => sum + width, 0) + 1.4);
    const colgroup = '<colgroup><col style="width:2%"><col style="width:5.5%"><col style="width:16%">' +
      widths.map(width => `<col style="width:${fieldWidth * width}%">`).join('') +
      `<col style="width:${fieldWidth * 1.4}%"></colgroup>`;
    const pages = Math.ceil(students.length / ROWS_PER_PAGE);
    const sheets = [];
    for (let page = 0; page < pages; page++) {
      const pageStudents = students.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
      const rows = Array.from({ length: ROWS_PER_PAGE }, (_, index) => {
        const student = pageStudents[index];
        let cells = `<td>${student ? page * ROWS_PER_PAGE + index + 1 : ''}</td><td class="reg">${escapeHTML(student?.RegistrationNumber)}</td><td class="name">${escapeHTML(student?.StudentName)}</td>`;
        for (const group of template.groups) {
          cells += group.vocabulary ? '<td class="split task"></td><td class="marks task"></td>'.repeat(group.vocabulary)
            : '<td class="task"></td>'.repeat(group.fields.length);
        }
        return '<tr>' + cells + '<td class="task"></td></tr>';
      }).join('');
      sheets.push(`<section class="sheet">
        <header><div class="brand"><strong>DMI Computer Education</strong><small>SINCE 2008 · Quality education creates bright future.</small></div>
        <div class="details"><h1>${template.title}</h1>
        <p>Batch: ${escapeHTML(info.BatchName)} · ${escapeHTML(info.GroupClassID)}</p>
        <p>Days &amp; Time: ${escapeHTML(info.Days || '________________')} ${escapeHTML(time)}</p>
        <p>Branch: ${escapeHTML(info.BranchName || '________________')} · Lecturer: ${escapeHTML(info.TeacherName || '________________')}</p>
        <p><b>Month: ${label}</b> · Start Date: ${escapeHTML(dateLabel(info.StartDate))}</p></div></header>
        <table aria-label="${type === 'ielts' ? 'IELTS' : 'Diploma in English'} monthly student checklist">${colgroup}<thead>${header(template)}</thead><tbody>${rows}</tbody></table>
        <p class="key">Key: Tick = completed &nbsp; X = not done &nbsp; A = absent &nbsp; Split boxes: tick on the left, marks on the right.</p>
        <footer><span>All ${students.length} students · ${label}<br>Page ${page + 1} of ${pages}</span>
        <span class="signature">Instructor / Lecturer's signature<br>Date: ______________</span>
        <span class="signature">Center Manager's signature<br>Date: ______________</span></footer>
      </section>`);
    }
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>${escapeHTML(info.BatchName)} - ${label} - Task Checklist</title>
      <style>
        @page { size: A4 landscape; margin: 8mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #111; background: #e8edf3; font-family: Arial, sans-serif; }
        .toolbar { padding: 14px; display: flex; gap: 16px; align-items: center; flex-wrap: wrap; font-size: 14px; }
        button { cursor: pointer; padding: 10px 18px; border: 0; border-radius: 5px; color: white; background: #163d87; font-size: 14px; }
        .sheet { width: 281mm; height: 193mm; padding: 0; margin: 10mm auto; background: white; break-after: page; page-break-after: always; }
        .sheet:last-child { break-after: auto; page-break-after: auto; }
        header { min-height: 21mm; display: flex; gap: 4mm; justify-content: space-between; align-items: flex-start; padding-bottom: 2mm; border-bottom: 0.5mm solid #163d87; }
        .brand { flex: 0 0 33%; padding-top: 1mm; }
        .brand strong { display: block; color: #163d87; font-size: 13pt; }
        small { display: block; font-size: 5.8pt; margin-top: 1.5mm; }
        .details { text-align: right; flex: 1; min-width: 0; }
        h1 { margin: 0 0 1mm; font-size: 10pt; }
        .details p { margin: 0.7mm 0; font-size: 6.3pt; overflow-wrap: anywhere; }
        table { border-collapse: collapse; table-layout: fixed; width: 100%; margin-top: 2mm; font-size: 5.8pt; }
        th, td { border: 0.18mm solid #111; text-align: center; padding: 0.5mm; overflow-wrap: anywhere; }
        th { background: #e8eef8; line-height: 1.15; }
        thead tr:first-child { height: 6mm; }
        thead tr:nth-child(2) { height: 11mm; }
        thead tr:nth-child(3) { height: 4mm; font-size: 4.3pt; }
        tbody tr { height: 5.7mm; }
        .name { text-align: left; font-size: 6.5pt; }
        .reg { font-size: 5.8pt; }
        thead .split, thead .marks { padding: 0.1mm; white-space: nowrap; }
        .split { border-right: 0.18mm dashed #888; }
        .marks { border-left: 0.18mm dashed #888; }
        .purple { background: #ece3f7; } .blue { background: #dcebf9; }
        .green { background: #e2f2e5; } .teal { background: #e3f3f0; }
        .peach { background: #fff0df; } .grey { background: #f1f1f1; } .yellow { background: #fff4bd; }
        .key { margin: 2mm 0; font-size: 6.2pt; }
        footer { display: flex; gap: 12mm; justify-content: space-between; align-items: flex-end; margin-top: 4mm; font-size: 6.2pt; }
        .signature { width: 68mm; padding-top: 1.5mm; border-top: 0.18mm solid #111; line-height: 1.6; }
        @media print {
          body { background: white; }
          .toolbar { display: none; }
          .sheet { margin: 0; }
          th { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      </style></head><body>
      <div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button>
      <span>A4 landscape · All students in this batch · Fill the task boxes by hand.</span></div>
      ${sheets.join('')}</body></html>`;
  }

  const api = { checklistType, currentMonth, monthLabel, buildDocument, ROWS_PER_PAGE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DMIMonthlyChecklist = api;
})(typeof window !== 'undefined' ? window : globalThis);
