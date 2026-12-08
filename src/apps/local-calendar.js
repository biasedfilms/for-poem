import { calculate, calendarCells, localDate } from './local-model.js';
import { action, choice, confirmAction, dateLocale, field, hint, info, message, node, record, reportError, row, uid } from './local-ui.js';

export function mountCalculator(ctx) {
  const { root, t } = ctx;
  const status = message();
  const input = node('input', {
    class: 'local-calculator-display', type: 'text', inputMode: 'decimal', maxlength: 160,
    value: '', placeholder: '0', autocomplete: 'off', spellcheck: false,
  });
  const history = node('ol', { class: 'local-calculator-history' });
  const separator = ctx.locale === 'id' ? ',' : '.';
  function insert(value) {
    const start = document.activeElement === input ? input.selectionStart : input.value.length;
    const end = document.activeElement === input ? input.selectionEnd : start;
    if (input.value.length + value.length - (end - start) > 160) return;
    input.setRangeText(value, start, end, 'end');
    status.textContent = '';
  }
  function solve() {
    if (!input.value.trim()) return;
    try {
      const expression = input.value;
      const result = calculate(expression).replace('.', separator);
      const entry = node('li', {}, action(`${expression} = ${result}`, () => {
        input.value = result;
        input.focus();
      }));
      history.prepend(entry);
      if (history.childElementCount > 8) history.lastElementChild.remove();
      input.value = result;
      status.textContent = result;
    } catch (error) {
      status.textContent = error instanceof RangeError
        ? t('Cannot divide by zero or display a result this large.', 'Tidak bisa membagi dengan nol atau menampilkan angka sebesar ini.')
        : t('Check the expression.', 'Periksa ekspresinya.');
    }
  }
  function backspace() {
    const start = document.activeElement === input ? input.selectionStart : input.value.length;
    const end = document.activeElement === input ? input.selectionEnd : start;
    input.setRangeText('', start === end ? Math.max(0, start - 1) : start, end, 'end');
    status.textContent = '';
  }
  const keys = ['AC', '(', ')', '⌫', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '+/−', '0', separator, '+', '%', '='];
  const handlers = {
    AC: () => { input.value = ''; status.textContent = ''; },
    '⌫': backspace,
    '+/−': () => {
      if (!input.value.trim()) insert('−');
      else if (/^−\(.+\)$/.test(input.value)) input.value = input.value.slice(2, -1);
      else input.value = `−(${input.value.slice(0, 157)})`;
    },
    '=': solve,
  };
  const descriptions = {
    AC: t('Clear', 'Hapus semua'), '⌫': t('Backspace', 'Hapus karakter'), '−': t('Minus', 'Kurang'),
    '÷': t('Divide', 'Bagi'), '×': t('Multiply', 'Kali'), '+/−': t('Change sign', 'Ubah tanda'), '=': t('Calculate', 'Hitung'),
  };
  root.addEventListener('keydown', (event) => {
    if (event.target === input && ['Enter', '='].includes(event.key)) {
      event.preventDefault();
      solve();
    }
    if (event.key === 'Escape' && event.target === input) {
      event.stopPropagation();
      handlers.AC();
    }
  }, { signal: ctx.signal });
  root.append(
    field(t('Expression', 'Ekspresi'), input),
    node('div', { class: 'local-calculator-keys' }, keys.map((key) => action(key, handlers[key] ?? (() => insert(key)), {
      'aria-label': descriptions[key] ?? key,
      class: key === '=' ? 'local-primary' : '',
      'data-key': key,
    }))),
    status,
    hint(t('Parentheses take priority. A percent sign divides by 100. Results show up to 12 significant digits.', 'Tanda kurung didahulukan. Tanda persen membagi angka dengan 100. Hasil ditampilkan hingga 12 angka penting.')),
    node('details', {}, node('summary', {}, t('Recent calculations', 'Hitungan terbaru')), history),
  );
}

export async function mountCalendar(ctx) {
  const { root, db, t } = ctx;
  const store = 'privateCalendar';
  const events = new Map((await db.entries(store)).filter(([, item]) => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && typeof item.title === 'string'));
  const locale = dateLocale(ctx.locale);
  const today = () => localDate(new Date());
  let selected = today();
  let month = new Date(`${selected}T12:00:00`);
  let mode = 'month';
  let interval;
  let lastReminderCheck = Date.now();
  const announced = new Set();
  const body = node('div', { class: 'local-calendar-body' });
  const monthTitle = node('strong', { 'aria-live': 'polite' });
  const status = message();
  const panel = node('section', { class: 'local-calendar-agenda' });
  const amount = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const fullDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  function chooseDate(date, restoreFocus = false) {
    selected = date;
    month = new Date(`${date}T12:00:00`);
    render();
    if (restoreFocus) body.querySelector(`[data-date="${date}"]`)?.focus();
  }

  function changeMonth(step) {
    chooseDate(localDate(new Date(month.getFullYear(), month.getMonth() + step, 1, 12)));
  }

  function edit(id) {
    const previous = events.get(id);
    const dialog = node('dialog', { class: 'local-dialog', 'aria-label': t('Calendar event', 'Acara kalender') });
    const title = node('input', { type: 'text', required: true, maxlength: 120, value: previous?.title ?? '', autofocus: true });
    const date = node('input', { type: 'date', required: true, value: previous?.date ?? selected, min: '1900-01-01', max: '2200-12-31' });
    const time = node('input', { type: 'time', value: previous?.time || '09:00' });
    const duration = node('input', { type: 'number', min: 1, max: 1440, step: 1, value: previous?.duration ?? 60 });
    const allDay = node('input', { type: 'checkbox', checked: previous?.allDay ?? true });
    const special = node('input', { type: 'checkbox', checked: previous?.special ?? false });
    const reminder = node('input', { type: 'checkbox', checked: previous?.reminder ?? false });
    const toggleTime = () => {
      time.disabled = allDay.checked;
      time.required = !allDay.checked;
      duration.disabled = allDay.checked;
      duration.required = !allDay.checked;
      reminder.disabled = allDay.checked;
    };
    toggleTime();
    allDay.addEventListener('change', toggleTime);
    const error = message();
    const controls = row(action(t('Cancel', 'Batal'), () => dialog.close()), node('button', { type: 'submit', class: 'local-primary' }, t('Save event', 'Simpan acara')));
    if (id) controls.append(action(t('Delete', 'Hapus'), () => {
      dialog.close();
      confirmAction(ctx, t('Remove this event?', 'Hapus acara ini?'), t('Delete', 'Hapus'), async () => {
        try {
          await db.remove(store, id);
          events.delete(id);
          render();
        } catch {
          reportError(ctx, status);
        }
      });
    }));
    const form = node('form', { class: 'local-form' },
      field(t('Title', 'Judul'), title), field(t('Date', 'Tanggal'), date),
      row(node('label', {}, allDay, t(' All day', ' Sepanjang hari')), node('label', {}, special, t(' Special date', ' Tanggal spesial'))),
      row(field(t('Time', 'Waktu'), time), field(t('Minutes', 'Menit'), duration)),
      node('label', {}, reminder, t(' Remind me while Calendar is open', ' Ingatkan saat Kalender terbuka')),
      controls, error,
    );
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!title.value.trim()) {
        title.setCustomValidity(t('Enter a title.', 'Isi judul.'));
        title.reportValidity();
        title.setCustomValidity('');
        return;
      }
      if (!id && events.size >= 1000) {
        error.textContent = t('The calendar is full.', 'Kalender penuh.');
        return;
      }
      const key = id ?? uid();
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const reusedDate = previous?.date === date.value && previous?.time === time.value;
      const candidate = new Date(`${date.value}T${time.value}`);
      if (!allDay.checked && !reusedDate && (Number.isNaN(candidate.getTime()) || candidate.toTimeString().slice(0, 5) !== time.value)) {
        error.textContent = t('That time is unavailable on this date in your time zone.', 'Waktu itu tidak tersedia pada tanggal ini di zona waktumu.');
        return;
      }
      const startsAt = reusedDate && Number.isFinite(previous?.startsAt) ? previous.startsAt : candidate.getTime();
      const item = record({
        title: title.value.trim(), date: date.value, allDay: allDay.checked,
        time: allDay.checked ? null : time.value, duration: allDay.checked ? null : duration.valueAsNumber,
        zone: reusedDate ? previous.zone || zone : zone, startsAt: allDay.checked ? null : startsAt, special: special.checked,
        reminder: !allDay.checked && reminder.checked,
      });
      try {
        await db.set(store, key, item);
        events.set(key, item);
        dialog.close();
        chooseDate(item.date);
      } catch {
        reportError(ctx, error);
      }
    });
    dialog.append(form);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    root.append(dialog);
    dialog.showModal();
  }

  function render() {
    monthTitle.textContent = amount.format(month);
    const monthPrefix = localDate(month).slice(0, 7);
    const grouped = new Map();
    for (const [id, item] of events) {
      if (!grouped.has(item.date)) grouped.set(item.date, []);
      grouped.get(item.date).push([id, item]);
    }
    body.replaceChildren();
    if (mode === 'month') {
      const week = new Intl.DateTimeFormat(locale, { weekday: 'short' });
      const days = calendarCells(month.getFullYear(), month.getMonth());
      const headers = days.slice(0, 7).map((day) => node('span', { class: 'local-weekday' }, week.format(new Date(`${day}T12:00:00`))));
      const cells = days.map((date) => {
        const count = grouped.get(date)?.length ?? 0;
        const label = fullDate.format(new Date(`${date}T12:00:00`));
        return action(date.slice(-2).replace(/^0/, ''), () => chooseDate(date, true), {
          class: 'local-day',
          'data-date': date,
          'data-current-month': String(date.startsWith(monthPrefix)),
          'data-has-events': String(count > 0),
          'aria-label': count ? `${label}, ${count} ${t(count === 1 ? 'event' : 'events', 'acara')}` : label,
          'aria-current': date === today() ? 'date' : undefined,
          'aria-pressed': String(date === selected),
          tabIndex: date === selected ? 0 : -1,
        });
      });
      body.append(node('div', { class: 'local-calendar-grid' }, headers, cells));
    }
    panel.replaceChildren(node('h3', {}, mode === 'list' ? t('This month', 'Bulan ini') : fullDate.format(new Date(`${selected}T12:00:00`))));
    const visible = [...events].filter(([, item]) => mode === 'list' ? item.date.startsWith(monthPrefix) : item.date === selected)
      .sort(([, first], [, second]) => `${first.date}${first.time ?? ''}`.localeCompare(`${second.date}${second.time ?? ''}`));
    for (const [id, item] of visible) {
      const time = item.allDay ? t('All day', 'Sepanjang hari') : `${item.time} · ${item.duration} ${t('min', 'mnt')} · ${item.zone}`;
      panel.append(node('div', { class: 'local-agenda-entry' }, action(item.title, () => edit(id), { class: 'local-list-item' }),
        hint(`${mode === 'list' ? `${item.date} · ` : ''}${time}${item.special ? ` · ${t('Special date', 'Tanggal spesial')}` : ''}`)));
    }
    if (!visible.length) panel.append(hint(t('No events here yet.', 'Belum ada acara di sini.')));
  }

  function checkReminders() {
    const now = Date.now();
    for (const [id, event] of events) {
      const time = Number.isFinite(event.startsAt) ? event.startsAt : Date.parse(`${event.date}T${event.time}`);
      if (event.reminder && time >= lastReminderCheck && time <= now && !announced.has(id)) {
        announced.add(id);
        status.textContent = t('A calendar event is starting.', 'Ada acara kalender yang dimulai.');
      }
    }
    lastReminderCheck = now;
  }

  body.addEventListener('keydown', (event) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!offset || !event.target.dataset.date) return;
    event.preventDefault();
    const date = new Date(`${event.target.dataset.date}T12:00:00`);
    date.setDate(date.getDate() + offset);
    chooseDate(localDate(date), true);
  });
  root.append(
    info(t('Calendar', 'Kalender'), t('A private calendar for this browser.', 'Kalender pribadi di browser ini.')),
    row(action('‹', () => changeMonth(-1), { 'aria-label': t('Previous month', 'Bulan sebelumnya') }), monthTitle,
      action('›', () => changeMonth(1), { 'aria-label': t('Next month', 'Bulan berikutnya') }),
      action(t('Today', 'Hari ini'), () => chooseDate(today())),
      field(t('View', 'Tampilan'), choice([['month', t('Month', 'Bulan')], ['day', t('Day', 'Hari')], ['list', t('List', 'Daftar')]], mode, (event) => {
        mode = event.target.value;
        render();
      })),
      action(t('New event', 'Acara baru'), () => edit(), { class: 'local-primary' })),
    body, panel, status,
  );
  const start = () => {
    checkReminders();
    clearInterval(interval);
    interval = setInterval(checkReminders, 15_000);
  };
  const stop = () => clearInterval(interval);
  start();
  render();
  return { suspend: stop, resume: start, dispose: stop };
}
