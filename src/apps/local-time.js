import { forecastCity } from '../services/weather.js';
import { remainingTime } from './local-model.js';
import { action, choice, confirmAction, dateLocale, field, hint, info, message, node, record, reportError, row, timestamp, uid } from './local-ui.js';

const FOCUS_STORE = 'focusSessions';
const timerLimit = 180 * 60_000;
const initialTimer = (minutes, mode = 'focus') => ({ mode, duration: minutes * 60_000, remaining: minutes * 60_000, startedAt: null, endsAt: null });
const isTimer = (item) => item && ['focus', 'break'].includes(item.mode) && Number.isFinite(item.duration) && item.duration > 0
  && item.duration <= timerLimit && Number.isFinite(item.remaining) && item.remaining >= 0 && item.remaining <= item.duration
  && (item.endsAt === null || (Number.isFinite(item.endsAt) && Number.isFinite(item.startedAt)));
const usableDuration = (number, max, fallback) => Number.isInteger(number) && number >= 1 && number <= max ? number : fallback;

export async function mountFocus(ctx) {
  const { root, db, t, audio } = ctx;
  const prefs = await db.get(FOCUS_STORE, 'active');
  const history = new Map((await db.entries(FOCUS_STORE)).filter(([id, entry]) => id !== 'active' && isTimer(entry) && typeof entry.completedAt === 'string'));
  let timer = isTimer(prefs?.timer) ? prefs.timer : initialTimer(usableDuration(prefs?.focus, 180, 25));
  let interval;
  let saving = Promise.resolve();
  let interrupted = false;
  let finishInFlight = false;
  let permittedChime = false;
  const digits = node('output', { class: 'local-focus-digits', 'aria-live': 'off' });
  const mode = node('p', { class: 'local-focus-mode' });
  const status = message();
  const list = node('ol', { class: 'local-focus-history' });
  const focusDuration = node('input', { type: 'number', min: 1, max: 180, step: 1, value: usableDuration(prefs?.focus, 180, 25) });
  const breakDuration = node('input', { type: 'number', min: 1, max: 90, step: 1, value: usableDuration(prefs?.break, 90, 5) });
  const quiet = node('input', { type: 'checkbox', checked: prefs?.quiet === true });
  const audible = node('input', { type: 'checkbox', checked: prefs?.audible === true });
  const collect = node('input', { type: 'checkbox', checked: prefs?.collect === true });
  const startButton = action(t('Start', 'Mulai'), toggle, { class: 'local-primary' });
  const resetButton = action(t('Reset', 'Atur ulang'), () => reset(timer.mode));
  const modeButton = action(t('Switch to break', 'Ganti ke istirahat'), () => reset(timer.mode === 'focus' ? 'break' : 'focus'));

  function save(extra = []) {
    const snapshot = record({
      focus: focusDuration.valueAsNumber, break: breakDuration.valueAsNumber, quiet: quiet.checked,
      audible: audible.checked, collect: collect.checked, timer: { ...timer },
    });
    saving = saving.then(() => db.commit([{ store: FOCUS_STORE, key: 'active', value: snapshot }, ...extra])).catch(() => reportError(ctx, status));
    return saving;
  }

  function durationFor(which) {
    const input = which === 'focus' ? focusDuration : breakDuration;
    if (!input.checkValidity() || !Number.isInteger(input.valueAsNumber)) {
      status.textContent = t('Choose a valid whole number of minutes.', 'Isi jumlah menit dengan bilangan bulat yang valid.');
      input.reportValidity();
      return null;
    }
    return input.valueAsNumber;
  }

  function reportComplete() {
    if (finishInFlight) return;
    finishInFlight = true;
    const completed = record({ ...timer, remaining: 0, endsAt: null, completedAt: timestamp() });
    const changes = [];
    if (collect.checked) {
      const id = uid();
      history.set(id, completed);
      changes.push({ store: FOCUS_STORE, key: id, value: completed });
      if (history.size > 100) {
        const first = [...history].sort(([, a], [, b]) => a.completedAt.localeCompare(b.completedAt))[0][0];
        history.delete(first);
        changes.push({ store: FOCUS_STORE, key: first, remove: true });
      }
    }
    timer = { ...timer, remaining: 0, endsAt: null };
    root.dataset.quiet = String(quiet.checked);
    status.textContent = timer.mode === 'focus' ? t('Focus time is done.', 'Waktu fokus selesai.') : t('Break time is done.', 'Waktu istirahat selesai.');
    if (audible.checked && permittedChime && !quiet.checked && !document.hidden && !interrupted) {
      audio.note(69, { duration: 0.18, volume: 0.12, timbre: 'wood' });
      audio.note(76, { duration: 0.28, delay: 0.14, volume: 0.1, timbre: 'wood' });
    }
    save(changes).finally(() => { finishInFlight = false; });
    drawHistory();
  }

  function refresh() {
    const left = remainingTime(timer);
    if (left <= 0 && timer.endsAt !== null) reportComplete();
    const seconds = Math.ceil(left / 1000);
    const value = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    if (digits.textContent !== value) digits.textContent = value;
    mode.textContent = timer.mode === 'focus' ? t('Focus', 'Fokus') : t('Break', 'Istirahat');
    startButton.textContent = timer.endsAt !== null ? t('Pause', 'Jeda') : timer.remaining > 0 && timer.remaining < timer.duration
      ? t('Resume', 'Lanjutkan') : t('Start', 'Mulai');
    modeButton.textContent = timer.mode === 'focus' ? t('Switch to break', 'Ganti ke istirahat') : t('Switch to focus', 'Ganti ke fokus');
    modeButton.disabled = timer.endsAt !== null;
    focusDuration.disabled = timer.endsAt !== null;
    breakDuration.disabled = timer.endsAt !== null;
  }

  function reset(which, clearStatus = true) {
    const minutes = durationFor(which);
    if (minutes === null) return false;
    timer = initialTimer(minutes, which);
    if (clearStatus) status.textContent = '';
    refresh();
    save();
    return true;
  }

  function toggle() {
    if (timer.endsAt !== null) {
      timer = { ...timer, remaining: remainingTime(timer), startedAt: null, endsAt: null };
      status.textContent = t('Paused.', 'Dijeda.');
    } else {
      if (timer.remaining <= 0 && !reset(timer.mode)) return;
      const minutes = durationFor(timer.mode);
      if (minutes === null) return;
      if (timer.remaining === timer.duration && timer.duration !== minutes * 60_000) timer = initialTimer(minutes, timer.mode);
      if (audible.checked && !quiet.checked) audio.start().then((ok) => { permittedChime = ok; }).catch(() => {});
      const now = Date.now();
      timer = { ...timer, startedAt: now, endsAt: now + timer.remaining };
      status.textContent = '';
    }
    refresh();
    save();
  }

  function drawHistory() {
    list.replaceChildren(...[...history.values()].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).map((item) =>
      node('li', {}, `${item.mode === 'focus' ? t('Focus', 'Fokus') : t('Break', 'Istirahat')} · ${Math.round(item.duration / 60_000)} ${t('min', 'mnt')} · ${new Date(item.completedAt).toLocaleString(dateLocale(ctx.locale), { dateStyle: 'medium', timeStyle: 'short' })}`)));
    if (!history.size) list.append(node('li', {}, t('No sessions saved.', 'Belum ada sesi tersimpan.')));
  }

  for (const input of [focusDuration, breakDuration]) input.addEventListener('change', () => {
    if (timer.endsAt === null && timer.remaining === timer.duration) reset(timer.mode);
    else if (input.checkValidity()) save();
  });
  quiet.addEventListener('change', () => {
    root.dataset.quiet = String(quiet.checked);
    audible.disabled = quiet.checked;
    save();
  });
  audible.addEventListener('change', () => {
    if (audible.checked) audio.start().then((ok) => { permittedChime = ok; }).catch(() => {});
    save();
  });
  collect.addEventListener('change', () => save());

  function suspend() {
    interrupted = true;
    clearInterval(interval);
  }
  function resume() {
    clearInterval(interval);
    refresh();
    interrupted = false;
    interval = setInterval(refresh, 250);
  }
  root.dataset.quiet = String(quiet.checked);
  audible.disabled = quiet.checked;
  root.append(info(t('Focus', 'Fokus'), t('A timer for one thing at a time. Chimes play only while For Poem is open and active.', 'Pengatur waktu untuk mengerjakan satu hal. Bunyi hanya diputar saat For Poem terbuka dan aktif.')),
    node('div', { class: 'local-focus-clock' }, mode, digits),
    row(startButton, resetButton, modeButton),
    row(field(t('Focus minutes', 'Menit fokus'), focusDuration), field(t('Break minutes', 'Menit istirahat'), breakDuration)),
    row(node('label', {}, quiet, t(' Quiet mode', ' Mode tenang')), node('label', {}, audible, t(' End chime', ' Bunyi penanda selesai')),
      node('label', {}, collect, t(' Keep session history', ' Simpan riwayat sesi'))),
    status,
    node('details', {}, node('summary', {}, t('Local session history', 'Riwayat sesi lokal')), list,
      action(t('Clear history', 'Hapus riwayat'), () => {
        if (!history.size) return;
        confirmAction(ctx, t('Remove the session history on this device?', 'Hapus riwayat sesi di perangkat ini?'), t('Clear history', 'Hapus riwayat'), async () => {
          try {
            await saving;
            await db.commit([...history.keys()].map((key) => ({ store: FOCUS_STORE, key, remove: true })));
            history.clear();
            drawHistory();
          } catch {
            reportError(ctx, status);
          }
        });
      })),
  );
  drawHistory();
  resume();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    else if (!ctx.isActive || ctx.isActive()) resume();
  }, { signal: ctx.signal });
  return { suspend, resume, dispose: suspend };
}

const WEATHER_STORE = 'publicContent';
const WEATHER_PREFS = 'weather-local-preferences';
const cities = new Map([
  ['jakarta', ['Jakarta, Indonesia', -6.2, 106.8]], ['makassar', ['Makassar, Indonesia', -5.1, 119.4]],
  ['bandung', ['Bandung, Indonesia', -6.9, 107.6]], ['surabaya', ['Surabaya, Indonesia', -7.3, 112.7]],
  ['denpasar', ['Denpasar, Indonesia', -8.7, 115.2]], ['yogyakarta', ['Yogyakarta, Indonesia', -7.8, 110.4]],
  ['singapore', ['Singapore', 1.3, 103.8]], ['tokyo', ['Tokyo, Japan', 35.7, 139.7]], ['seoul', ['Seoul, South Korea', 37.6, 127]],
  ['sydney', ['Sydney, Australia', -33.9, 151.2]], ['london', ['London, United Kingdom', 51.5, -0.1]],
  ['paris', ['Paris, France', 48.9, 2.3]], ['amsterdam', ['Amsterdam, Netherlands', 52.4, 4.9]],
  ['new-york', ['New York, USA', 40.7, -74]], ['toronto', ['Toronto, Canada', 43.7, -79.4]],
  ['los-angeles', ['Los Angeles, USA', 34.1, -118.2]],
]);
const weatherFreshness = 30 * 60_000;

function condition(code, t) {
  if (code === 0) return t('Clear', 'Cerah');
  if ([1, 2, 3].includes(code)) return t('Cloudy', 'Berawan');
  if ([45, 48].includes(code)) return t('Fog', 'Berkabut');
  if (code >= 51 && code <= 57) return t('Drizzle', 'Gerimis');
  if ((code >= 61 && code <= 67) || [80, 81, 82].includes(code)) return t('Rain', 'Hujan');
  if ((code >= 71 && code <= 77) || [85, 86].includes(code)) return t('Snow', 'Salju');
  if (code >= 95) return t('Thunderstorms', 'Hujan petir');
  return t('Conditions unavailable', 'Kondisi tidak tersedia');
}

export async function mountWeather(ctx) {
  const { root, db, t, signal } = ctx;
  const prefs = await db.get(WEATHER_STORE, WEATHER_PREFS);
  let city = cities.has(prefs?.city) ? prefs.city : '';
  let enabled = prefs?.enabled === true;
  let unit = prefs?.unit === 'f' ? 'f' : 'c';
  let request;
  let lastAttempt = 0;
  let generation = 0;
  const status = message();
  const view = node('div', { class: 'local-weather-view' });
  const enable = node('input', { type: 'checkbox', checked: enabled });
  const select = choice([['', t('Choose a city', 'Pilih kota')], ...[...cities].map(([id, [name]]) => [id, name])], city, async (event) => {
    stopRequest();
    city = event.target.value;
    savePreferences();
    await readCache();
  });
  const units = choice([['c', '°C'], ['f', '°F']], unit, async (event) => {
    unit = event.target.value;
    savePreferences();
    await readCache();
  });
  const button = action(t('Update forecast', 'Perbarui prakiraan'), fetchForecast, { class: 'local-primary' });
  const attribution = node('footer', {}, t('Weather data by ', 'Data cuaca oleh '),
    node('a', { href: 'https://open-meteo.com/', rel: 'noopener noreferrer', target: '_blank' }, 'Open-Meteo ↗'), ' · ',
    node('a', { href: 'https://creativecommons.org/licenses/by/4.0/', rel: 'noopener noreferrer', target: '_blank' }, 'CC BY 4.0'));
  const settings = row(field(t('City', 'Kota'), select), field(t('Units', 'Satuan'), units), button);

  function savePreferences() {
    db.set(WEATHER_STORE, WEATHER_PREFS, record({ city, enabled, unit })).catch(() => reportError(ctx, status));
  }
  function stopRequest() {
    generation++;
    request?.abort();
    request = undefined;
  }
  function controls() {
    settings.hidden = !enabled;
    attribution.hidden = !enabled;
    button.disabled = Boolean(request) || !city || !enabled;
  }

  async function readCache() {
    controls();
    if (!enabled || !city) {
      view.replaceChildren(hint(enabled ? t('Choose a city to see its weather.', 'Pilih kota untuk melihat cuacanya.')
        : t('Weather is off.', 'Cuaca sedang dimatikan.')));
      return null;
    }
    const key = city;
    const found = await db.get(WEATHER_STORE, `weather:${key}`);
    if (key !== city || !enabled || signal.aborted) return null;
    const valid = Number.isFinite(found?.fetchedAt) && Number.isFinite(found?.current?.temperature) && Number.isInteger(found.current.code)
      && Array.isArray(found.days) && found.days.length <= 5 && found.days.every((day) => day && Number.isFinite(day.max) && Number.isFinite(day.min)
        && Number.isInteger(day.code) && !Number.isNaN(Date.parse(day.date)));
    if (valid) draw(found);
    else view.replaceChildren(hint(t('This city has no saved forecast yet.', 'Belum ada prakiraan tersimpan untuk kota ini.')));
    return valid ? found : null;
  }

  function draw(data) {
    const elapsed = Math.max(0, Date.now() - data.fetchedAt);
    const degrees = (celsius) => `${Math.round(unit === 'f' ? celsius * 9 / 5 + 32 : celsius)}°`;
    const current = node('div', { class: 'local-weather-current' }, node('h3', {}, cities.get(city)[0]),
      node('strong', {}, `${degrees(data.current.temperature)}${unit.toUpperCase()}`),
      node('p', {}, condition(data.current.code, t)));
    const days = node('ul', { class: 'local-weather-days' }, data.days.map((day) =>
      node('li', {}, node('strong', {}, new Date(`${day.date}T12:00:00`).toLocaleDateString(dateLocale(ctx.locale), { weekday: 'short', day: 'numeric', month: 'short' })),
        node('span', {}, condition(day.code, t)), node('span', {}, `${degrees(day.min)} / ${degrees(day.max)}`))));
    const updated = new Date(data.fetchedAt).toLocaleString(dateLocale(ctx.locale), { dateStyle: 'medium', timeStyle: 'short' });
    view.replaceChildren(current, days,
      hint(`${elapsed >= weatherFreshness ? t('Saved forecast', 'Prakiraan tersimpan') : t('Last updated', 'Terakhir diperbarui')} · ${updated}`));
  }

  async function fetchForecast() {
    if (!enabled || !city || request) return;
    const key = city;
    const attempt = generation;
    const cached = await readCache();
    if (!enabled || key !== city || request || attempt !== generation || signal.aborted) return;
    if (cached && Math.max(0, Date.now() - cached.fetchedAt) < weatherFreshness) {
      status.textContent = t('Already up to date. Forecasts refresh at most every 30 minutes per city.', 'Prakiraan sudah terbaru. Pembaruan tiap kota paling sering 30 menit sekali.');
      return;
    }
    if (!navigator.onLine) {
      status.textContent = t('You’re offline. Any saved forecast is shown below.', 'Kamu sedang luring. Prakiraan tersimpan ditampilkan di bawah jika ada.');
      return;
    }
    if (Date.now() - lastAttempt < 15_000) {
      status.textContent = t('Wait a few seconds before requesting another forecast.', 'Tunggu beberapa detik sebelum meminta prakiraan lagi.');
      return;
    }
    const [, latitude, longitude] = cities.get(city);
    request = new AbortController();
    const own = request;
    const timeout = setTimeout(() => own.abort(), 9000);
    lastAttempt = Date.now();
    status.textContent = t('Fetching weather…', 'Mengambil data cuaca…');
    controls();
    try {
      const weather = await forecastCity({ latitude, longitude, signal: own.signal });
      if (own !== request || !enabled || key !== city || signal.aborted) return;
      const packed = record({ ...weather, fetchedAt: Date.now() });
      try {
        await db.set(WEATHER_STORE, `weather:${key}`, packed);
      } catch {
        if (own === request) status.textContent = t('Forecast loaded. This device could not save a copy.', 'Prakiraan tersedia. Perangkat ini belum bisa menyimpan salinannya.');
      }
      if (own !== request || key !== city) return;
      draw(packed);
      if (status.textContent === t('Fetching weather…', 'Mengambil data cuaca…')) status.textContent = '';
    } catch {
      if (own === request) status.textContent = t('The weather service is unavailable. Try again or use the saved forecast.', 'Layanan cuaca sedang tidak tersedia. Coba lagi atau gunakan prakiraan tersimpan.');
    } finally {
      clearTimeout(timeout);
      if (own === request) request = undefined;
      controls();
    }
  }

  enable.addEventListener('change', () => {
    enabled = enable.checked;
    status.textContent = '';
    if (!enabled) stopRequest();
    savePreferences();
    readCache();
  });
  signal.addEventListener('abort', stopRequest, { once: true });
  root.append(info(t('Weather', 'Cuaca'), t('Choose a city and request a forecast. Open-Meteo receives that city’s approximate coordinates.', 'Pilih kota lalu minta prakiraan. Open-Meteo menerima perkiraan koordinat kota itu.')),
    node('label', {}, enable, t(' Enable online forecasts', ' Aktifkan prakiraan daring')), settings, status, view, attribution);
  await readCache();
  return { dispose: stopRequest };
}
