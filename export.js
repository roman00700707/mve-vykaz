function csvEscape(value) {
  const v = String(value ?? '');
  if (v.includes(';') || v.includes('"') || v.includes('\n')) {
    return `"${v.replaceAll('"', '""')}"`;
  }
  return v;
}

export function exportMonthCsv(records, summary, monthLabel) {
  const header = [
    'Datum','Den','Typ dne','Je svátek','Název svátku','Popis činnosti',
    'Hodiny práce','Práce Po–Pá','Práce sobota','Práce neděle','Práce svátek',
    'Služba','Výjezd','Poznámka'
  ];

  const rows = [header.join(';')];

  records.forEach(r => {
    rows.push([
      r.date,
      r.dayLabel,
      r.dayType,
      r.isHoliday ? 'ANO' : 'NE',
      r.holidayName || '',
      r.workDescription || '',
      r.workHours || 0,
      r.workWeekdayHours || 0,
      r.workSaturdayHours || 0,
      r.workSundayHours || 0,
      r.workHolidayHours || 0,
      r.serviceHours || 0,
      r.isTrip ? 'V' : '',
      r.note || ''
    ].map(csvEscape).join(';'));
  });

  rows.push('');
  rows.push(`Souhrn měsíce;${monthLabel}`);
  rows.push(`Celkem práce Po–Pá;${summary.weekdayHours}`);
  rows.push(`Celkem práce sobota;${summary.saturdayHours}`);
  rows.push(`Celkem práce neděle;${summary.sundayHours}`);
  rows.push(`Celkem práce svátek;${summary.holidayHours}`);
  rows.push(`Celkem služby;${summary.serviceHours}`);
  rows.push(`Celkem výjezdů;${summary.tripCount}`);

  const blob = new Blob(["\ufeff" + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${monthLabel.replaceAll(' ', '_')}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function openPrintView(records, summary, monthLabel) {
  const rows = records.map(r => `
    <tr>
      <td>${r.date}</td>
      <td>${r.dayLabel}</td>
      <td>${r.dayType}</td>
      <td>${escapeHtml(r.workDescription || '')}</td>
      <td>${r.workWeekdayHours || 0}</td>
      <td>${r.workSaturdayHours || 0}</td>
      <td>${r.workSundayHours || 0}</td>
      <td>${r.workHolidayHours || 0}</td>
      <td>${r.serviceHours || 0}</td>
      <td>${r.isTrip ? 'V' : ''}</td>
      <td>${escapeHtml(r.note || '')}</td>
    </tr>
  `).join('');

  const html = `<!DOCTYPE html>
  <html lang="cs">
  <head>
    <meta charset="utf-8" />
    <title>${monthLabel}</title>
    <style>
      body { font-family: Arial, Helvetica, sans-serif; margin: 20px; }
      h1 { margin: 0 0 12px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; }
      th, td { border: 1px solid #999; padding: 4px; vertical-align: top; }
      th { background: #e9eef6; }
      .summary { margin-top: 16px; }
      .summary div { margin: 4px 0; }
    </style>
  </head>
  <body>
    <h1>MVE výkaz – ${monthLabel}</h1>
    <table>
      <thead>
        <tr>
          <th>Datum</th><th>Den</th><th>Typ dne</th><th>Popis</th>
          <th>Po–Pá</th><th>So</th><th>Ne</th><th>Svátek</th>
          <th>Služba</th><th>Výjezd</th><th>Poznámka</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="summary">
      <div>Celkem práce Po–Pá: ${summary.weekdayHours}</div>
      <div>Celkem práce sobota: ${summary.saturdayHours}</div>
      <div>Celkem práce neděle: ${summary.sundayHours}</div>
      <div>Celkem práce svátek: ${summary.holidayHours}</div>
      <div>Celkem služby: ${summary.serviceHours}</div>
      <div>Celkem výjezdů: ${summary.tripCount}</div>
    </div>
    <script>window.print();</script>
  </body>
  </html>`;

  const w = window.open('', '_blank');
  w.document.write(html);
  w.document.close();
}

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
