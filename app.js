import { openDb, putRecord, getRecord, getMonthRecords, countAll } from './db.js';
import { exportMonthCsv, openPrintView } from './export.js';

const HOLIDAYS = {
  '2026-04-03': 'Velký pátek',
  '2026-04-06': 'Velikonoční pondělí',
  '2026-05-01': 'Svátek práce',
  '2026-05-08': 'Den vítězství',
  '2026-07-05': 'Den slovanských věrozvěstů Cyrila a Metoděje',
  '2026-07-06': 'Den upálení mistra Jana Husa',
  '2026-09-28': 'Den české státnosti',
  '2026-10-28': 'Den vzniku samostatného československého státu',
  '2026-11-17': 'Den boje za svobodu a demokracii',
  '2026-12-24': 'Štědrý den',
  '2026-12-25': '1. svátek vánoční',
  '2026-12-26': '2. svátek vánoční'
};

const DAY_LABELS = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
const MONTH_LABELS = {
  3: 'Březen 2026', 4: 'Duben 2026', 5: 'Květen 2026', 6: 'Červen 2026',
  7: 'Červenec 2026', 8: 'Srpen 2026', 9: 'Září 2026', 10: 'Říjen 2026',
  11: 'Listopad 2026', 12: 'Prosinec 2026'
};

const state = {
  selectedYear: 2026,
  selectedMonth: 3,
  selectedDate: null,
  currentScreen: 'MONTH'
};

document.getElementById('showMonthBtn').addEventListener('click', () => renderMonthScreen());
document.getElementById('showSummaryBtn').addEventListener('click', () => renderSummaryScreen());
document.getElementById('showExportBtn').addEventListener('click', () => renderExportScreen());
document.getElementById('prevMonthBtn').addEventListener('click', () => changeMonth(-1));
document.getElementById('nextMonthBtn').addEventListener('click', () => changeMonth(1));

async function init() {
  await openDb();
  await seedCalendarIfEmpty();
  updateMonthLabel();
  renderMonthScreen();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }
}

function changeMonth(delta) {
  const next = state.selectedMonth + delta;
  if (next < 3 || next > 12) return;
  state.selectedMonth = next;
  updateMonthLabel();
  renderMonthScreen();
}

function updateMonthLabel() {
  document.getElementById('monthLabel').textContent = MONTH_LABELS[state.selectedMonth];
}

function buildDateString(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function splitWorkHours(workHours, isHoliday, jsDay) {
  const result = {
    workWeekdayHours: 0,
    workSaturdayHours: 0,
    workSundayHours: 0,
    workHolidayHours: 0,
    categoryLabel: 'Bez práce'
  };

  if (!workHours || workHours <= 0) return result;

  if (isHoliday) {
    result.workHolidayHours = workHours;
    result.categoryLabel = 'Svátek';
    return result;
  }

  if (jsDay === 0) {
    result.workSundayHours = workHours;
    result.categoryLabel = 'Neděle';
    return result;
  }

  if (jsDay === 6) {
    result.workSaturdayHours = workHours;
    result.categoryLabel = 'Sobota';
    return result;
  }

  result.workWeekdayHours = workHours;
  result.categoryLabel = 'Po–Pá';
  return result;
}

async function seedCalendarIfEmpty() {
  const count = await countAll();
  if (count > 0) return;

  const start = new Date('2026-03-01');
  const end = new Date('2026-12-31');

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const dayOfMonth = d.getDate();
    const date = buildDateString(year, month, dayOfMonth);
    const jsDay = d.getDay();
    const holidayName = HOLIDAYS[date] || '';

    await putRecord({
      date,
      year,
      month,
      dayOfMonth,
      dayOfWeek: jsDay,
      dayLabel: DAY_LABELS[jsDay],
      isHoliday: Boolean(holidayName),
      holidayName,
      dayType: 'BEZNY',
      workDescription: '',
      workHours: 0,
      workWeekdayHours: 0,
      workSaturdayHours: 0,
      workSundayHours: 0,
      workHolidayHours: 0,
      serviceHours: 0,
      isTrip: false,
      note: '',
      updatedAt: Date.now()
    });
  }
}

function root() {
  return document.getElementById('screenRoot');
}

function dayTypeLabel(type) {
  return {
    BEZNY: 'Běžný den',
    DOVOLENA: 'Dovolená',
    NEMOC: 'Nemoc',
    PREKAZKA: 'Překážka'
  }[type] || type;
}

function resolveCardClasses(record) {
  const classes = ['day-card'];
  if (record.isHoliday) classes.push('holiday');
  else if (record.dayOfWeek === 0) classes.push('sunday');
  else if (record.dayOfWeek === 6) classes.push('saturday');

  if (record.dayType === 'DOVOLENA') classes.push('vacation');
  if (record.dayType === 'NEMOC') classes.push('sick');
  if (record.dayType === 'PREKAZKA') classes.push('obstacle');
  if (record.isTrip) classes.push('trip');
  return classes.join(' ');
}

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

async function renderMonthScreen() {
  state.currentScreen = 'MONTH';
  const tpl = document.getElementById('monthScreenTemplate');
  root().innerHTML = '';
  root().appendChild(tpl.content.cloneNode(true));

  const records = await getMonthRecords(state.selectedYear, state.selectedMonth);
  const container = document.getElementById('monthCards');

  records.forEach(record => {
    const div = document.createElement('div');
    div.className = resolveCardClasses(record);

    const badges = [];
    if (record.isHoliday) badges.push(`<span class="badge">Svátek</span>`);
    if (record.dayType !== 'BEZNY') badges.push(`<span class="badge">${dayTypeLabel(record.dayType)}</span>`);
    if (record.isTrip) badges.push(`<span class="badge">V</span>`);

    div.innerHTML = `
      <div class="day-head">
        <div>
          <div class="day-title">${record.dayOfMonth}.${record.month}.${record.year} • ${record.dayLabel}</div>
          <div class="badges">${badges.join('')}</div>
        </div>
      </div>
      <div class="day-meta">
        <div><strong>Popis:</strong> ${escapeHtml(record.workDescription || '-')}</div>
        <div><strong>Práce:</strong> ${record.workHours || 0} h</div>
        <div><strong>Služba:</strong> ${record.serviceHours || 0} h</div>
        <div><strong>Poznámka:</strong> ${escapeHtml(record.note || '-')}</div>
      </div>
    `;
    div.addEventListener('click', () => renderDayDetail(record.date));
    container.appendChild(div);
  });
}

async function renderDayDetail(date) {
  state.currentScreen = 'DAY_DETAIL';
  state.selectedDate = date;

  const record = await getRecord(date);
  const tpl = document.getElementById('dayDetailTemplate');
  root().innerHTML = '';
  root().appendChild(tpl.content.cloneNode(true));

  document.getElementById('detailDate').textContent = `${record.dayOfMonth}.${record.month}.${record.year} • ${record.dayLabel}`;
  document.getElementById('detailHoliday').textContent = record.isHoliday ? record.holidayName : '';
  document.getElementById('dayTypeInput').value = record.dayType;
  document.getElementById('workDescriptionInput').value = record.workDescription || '';
  document.getElementById('workHoursInput').value = record.workHours || '';
  document.getElementById('serviceHoursInput').value = record.serviceHours || '';
  document.getElementById('noteInput').value = record.note || '';

  const tripBtn = document.getElementById('tripToggleBtn');
  setTripButton(tripBtn, record.isTrip);

  const updateComputed = () => {
    const val = parseFloat(document.getElementById('workHoursInput').value || '0');
    const split = splitWorkHours(val, record.isHoliday, record.dayOfWeek);
    document.getElementById('computedCategoryLabel').textContent = split.categoryLabel;
  };
  updateComputed();

  document.getElementById('workHoursInput').addEventListener('input', updateComputed);
  tripBtn.addEventListener('click', () => {
    const next = !tripBtn.classList.contains('active');
    setTripButton(tripBtn, next);
  });

  document.getElementById('saveDayBtn').addEventListener('click', async () => {
    const workHours = parseFloat(document.getElementById('workHoursInput').value || '0');
    const serviceHours = parseFloat(document.getElementById('serviceHoursInput').value || '0');

    if (workHours < 0 || serviceHours < 0) {
      alert('Hodiny nesmí být záporné.');
      return;
    }

    const split = splitWorkHours(workHours, record.isHoliday, record.dayOfWeek);

    const updated = {
      ...record,
      dayType: document.getElementById('dayTypeInput').value,
      workDescription: document.getElementById('workDescriptionInput').value.trim(),
      workHours: Number.isFinite(workHours) ? workHours : 0,
      workWeekdayHours: split.workWeekdayHours,
      workSaturdayHours: split.workSaturdayHours,
      workSundayHours: split.workSundayHours,
      workHolidayHours: split.workHolidayHours,
      serviceHours: Number.isFinite(serviceHours) ? serviceHours : 0,
      isTrip: tripBtn.classList.contains('active'),
      note: document.getElementById('noteInput').value.trim(),
      updatedAt: Date.now()
    };

    await putRecord(updated);
    renderMonthScreen();
  });

  document.getElementById('backToMonthBtn').addEventListener('click', () => renderMonthScreen());
}

function setTripButton(btn, active) {
  btn.classList.toggle('active', active);
  btn.textContent = active ? 'V ANO' : 'V';
}

function calculateMonthSummary(records) {
  const summary = {
    weekdayHours: 0,
    saturdayHours: 0,
    sundayHours: 0,
    holidayHours: 0,
    serviceHours: 0,
    tripCount: 0,
    vacationDays: 0,
    sickDays: 0,
    obstacleDays: 0,
    vacationTripCount: 0
  };

  records.forEach(r => {
    summary.weekdayHours += r.workWeekdayHours || 0;
    summary.saturdayHours += r.workSaturdayHours || 0;
    summary.sundayHours += r.workSundayHours || 0;
    summary.holidayHours += r.workHolidayHours || 0;
    summary.serviceHours += r.serviceHours || 0;
    if (r.isTrip) summary.tripCount += 1;
    if (r.dayType === 'DOVOLENA') {
      summary.vacationDays += 1;
      if (r.isTrip) summary.vacationTripCount += 1;
    }
    if (r.dayType === 'NEMOC') summary.sickDays += 1;
    if (r.dayType === 'PREKAZKA') summary.obstacleDays += 1;
  });

  return summary;
}

async function renderSummaryScreen() {
  state.currentScreen = 'SUMMARY';
  const tpl = document.getElementById('summaryScreenTemplate');
  root().innerHTML = '';
  root().appendChild(tpl.content.cloneNode(true));

  const records = await getMonthRecords(state.selectedYear, state.selectedMonth);
  const summary = calculateMonthSummary(records);

  const items = [
    ['Celkem práce Po–Pá', summary.weekdayHours],
    ['Celkem práce sobota', summary.saturdayHours],
    ['Celkem práce neděle', summary.sundayHours],
    ['Celkem práce svátek', summary.holidayHours],
    ['Celkem služby', summary.serviceHours],
    ['Celkem výjezdů', summary.tripCount],
    ['Dny dovolené', summary.vacationDays],
    ['Dny nemoci', summary.sickDays],
    ['Dny překážky', summary.obstacleDays],
    ['Výjezdy během dovolené', summary.vacationTripCount]
  ];

  const grid = document.getElementById('summaryGrid');
  items.forEach(([label, value]) => {
    const div = document.createElement('div');
    div.className = 'summary-item';
    div.innerHTML = `<strong>${label}</strong><span>${value}</span>`;
    grid.appendChild(div);
  });

  document.getElementById('backFromSummaryBtn').addEventListener('click', () => renderMonthScreen());
}

async function renderExportScreen() {
  state.currentScreen = 'EXPORT';
  const tpl = document.getElementById('exportScreenTemplate');
  root().innerHTML = '';
  root().appendChild(tpl.content.cloneNode(true));

  const records = await getMonthRecords(state.selectedYear, state.selectedMonth);
  const summary = calculateMonthSummary(records);
  const monthLabel = MONTH_LABELS[state.selectedMonth];

  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    exportMonthCsv(records, summary, monthLabel);
  });

  document.getElementById('exportPdfBtn').addEventListener('click', () => {
    openPrintView(records, summary, monthLabel);
  });

  document.getElementById('backFromExportBtn').addEventListener('click', () => renderMonthScreen());
}

init();
