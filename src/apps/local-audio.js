import { readMusicMetadata } from './local-music-metadata.js';
import { action, choice, field, filePicker, hint, info, message, node, record, reportError, row, uid } from './local-ui.js';

const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B', 'C'];
const keyNames = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K', 'I', 'L', 'O', ';', "'", 'P', 'Z', '[', 'X', ']', 'C', 'V'];
const punctuation = { ';': 'Semicolon', "'": 'Quote', '[': 'BracketLeft', ']': 'BracketRight' };
const keyCodes = keyNames.map((key) => punctuation[key] ?? `Key${key}`);
const blackAt = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };

export function mountPiano(ctx) {
  const { root, t, audio, signal } = ctx;
  let octave = 4;
  let pedal = false;
  let toggleSustain = false;
  let showLabels = true;
  let wide = false;
  let generation = 0;
  const sounding = new Map();
  const held = new Map();
  const released = new Set();
  const status = message();
  const keys = node('div', { class: 'local-piano-keys', 'aria-label': t('Piano keyboard', 'Papan tuts piano') });
  const octaveSelect = choice([2, 3, 4, 5, 6].map((number) => [number, `C${number} – C${number + 1}`]), octave, (event) => {
    stopAll();
    octave = Number(event.target.value);
    renderKeys();
  });
  const volume = node('input', { type: 'range', min: 0, max: 1, step: 0.05, value: 0.65 });
  const labels = node('input', { type: 'checkbox', checked: true, onchange: (event) => {
    showLabels = event.target.checked;
    keys.dataset.labels = String(showLabels);
  } });
  const layout = node('input', { type: 'checkbox', onchange: (event) => {
    stopAll();
    wide = event.target.checked;
    renderKeys();
  } });
  const sustain = action(t('Sustain', 'Sustain'), () => {
    toggleSustain = !toggleSustain;
    pedalChanged();
  }, { 'aria-pressed': 'false' });

  function midi(index) {
    return 12 * (octave + 1) + index;
  }
  function keyElement(index) {
    return keys.querySelector(`[data-midi="${midi(index)}"]`);
  }
  function pedalChanged() {
    sustain.setAttribute('aria-pressed', String(toggleSustain || pedal));
    if (pedal || toggleSustain) return;
    for (const index of released) {
      sounding.get(index)?.();
      sounding.delete(index);
    }
    released.clear();
  }
  async function press(index, source) {
    if (held.has(source)) return;
    held.set(source, index);
    keyElement(index)?.setAttribute('aria-pressed', 'true');
    const current = generation;
    const oldVoice = sounding.get(index);
    oldVoice?.();
    sounding.delete(index);
    released.delete(index);
    try {
      if (!(await audio.start())) {
        status.textContent = t('Audio is unavailable. Tap a key to try again.', 'Audio belum tersedia. Ketuk tuts untuk mencoba lagi.');
        return;
      }
      if (current !== generation || signal.aborted || held.get(source) !== index) return;
      sounding.get(index)?.();
      sounding.set(index, audio.note(midi(index), { volume: volume.valueAsNumber * 0.45 }));
      status.textContent = '';
      root.dispatchEvent(new CustomEvent('piano.noteOn', { bubbles: true, detail: midi(index) }));
      if (new Set(held.values()).size >= 3) {
        root.dispatchEvent(new CustomEvent('for-poem:pet-pose', { bubbles: true, detail: { pose: 'dance', duration: 700 } }));
      }
    } catch {
      status.textContent = t('Audio did not start.', 'Audio belum berhasil diputar.');
    }
  }
  function release(source) {
    const index = held.get(source);
    if (index === undefined) return;
    held.delete(source);
    if ([...held.values()].includes(index)) return;
    keyElement(index)?.setAttribute('aria-pressed', 'false');
    if (pedal || toggleSustain) {
      released.add(index);
      return;
    }
    sounding.get(index)?.();
    sounding.delete(index);
  }
  function stopAll() {
    generation++;
    for (const stop of sounding.values()) stop();
    for (const index of held.values()) keyElement(index)?.setAttribute('aria-pressed', 'false');
    sounding.clear();
    held.clear();
    released.clear();
    pedal = false;
    pedalChanged();
  }
  function renderKeys() {
    keys.dataset.labels = String(showLabels);
    keys.dataset.wide = String(wide);
    keys.style.setProperty('--white-count', wide ? '15' : '8');
    keys.replaceChildren(...Array.from({ length: wide ? 25 : 13 }, (_, index) => {
      const noteIndex = index % 12;
      const noteOctave = Math.floor(index / 12);
      const name = `${notes[noteIndex]}${octave + noteOctave}`;
      const black = blackAt[noteIndex];
      const key = node('button', {
        type: 'button', 'data-midi': midi(index), 'aria-label': `${name}, ${keyNames[index]}`,
        'aria-pressed': 'false', class: black ? 'local-black-key' : 'local-white-key',
      }, node('span', {}, name), node('kbd', {}, keyNames[index]));
      if (black) key.style.setProperty('--key-position', String(black + noteOctave * 7));
      key.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        key.setPointerCapture(event.pointerId);
        press(index, event.pointerId);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        key.addEventListener(type, (event) => release(event.pointerId));
      }
      key.addEventListener('keydown', (event) => {
        if (![' ', 'Enter'].includes(event.key)) return;
        event.preventDefault();
        press(index, `accessible-${event.code}`);
      });
      key.addEventListener('keyup', (event) => release(`accessible-${event.code}`));
      key.addEventListener('click', async (event) => {
        if (event.detail !== 0 || held.size) return;
        const current = generation;
        if (await audio.start() && !signal.aborted && current === generation) {
          audio.note(midi(index), { duration: 0.35, volume: volume.valueAsNumber * 0.45 });
        }
      });
      return key;
    }));
  }
  root.addEventListener('keydown', (event) => {
    if (event.target.closest('input, textarea, select, [contenteditable]') || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    if (event.code === 'Space' && !event.target.closest('button')) {
      event.preventDefault();
      pedal = true;
      pedalChanged();
      return;
    }
    const index = keyCodes.indexOf(event.code);
    if (index === -1 || (!wide && index > 12)) return;
    event.preventDefault();
    press(index, event.code);
  }, { signal });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space' && pedal) {
      pedal = false;
      pedalChanged();
    }
    release(event.code);
  }, { signal });
  window.addEventListener('blur', stopAll, { signal });
  root.append(
    info(t('Piano', 'Piano'), t('Play the keys or use your keyboard. Hold Space on the instrument for the sustain pedal.', 'Mainkan tuts atau gunakan keyboard. Tahan Spasi saat fokus di piano untuk menahan nada.')),
    row(field(t('Octave', 'Oktaf'), octaveSelect), field(t('Volume', 'Volume'), volume), sustain,
      node('label', {}, labels, t(' Note labels', ' Nama nada')), node('label', {}, layout, t(' Two octaves', ' Dua oktaf'))),
    node('div', { class: 'local-piano-viewport' }, keys), status,
    node('details', {}, node('summary', {}, t('Practice a chord', 'Latihan akor')), hint(t('Play C, E and G together. On a keyboard, press A, D and G.', 'Mainkan C, E, dan G bersamaan. Di keyboard, tekan A, D, dan G.'))),
  );
  renderKeys();
  return { suspend: stopAll, dispose: stopAll };
}

const musicFormats = /\.(wav|mp3|m4a|aac|ogg|oga|flac|opus|webm)$/i;

export async function mountMusic(ctx) {
  const { root, db, t } = ctx;
  const config = await db.get('music', 'preferences');
  const savedTracks = new Map((await db.entries('music')).filter(([id, item]) =>
    id !== 'preferences' && item?.blob instanceof Blob && typeof item.name === 'string'));
  const storedOrder = Array.isArray(config?.queueOrder) ? config.queueOrder.filter((id) => savedTracks.has(id)).slice(0, 60) : [];
  const tracks = new Map([...new Set([...storedOrder, ...savedTracks.keys()])].map((id) => [id, savedTracks.get(id)]));
  const player = node('audio', { preload: 'metadata' });
  let track = tracks.has(config?.selected) ? config.selected : tracks.keys().next().value;
  let objectUrl;
  let background = config?.background === true;
  let shuffle = config?.shuffle === true;
  let repeat = config?.repeat === true;
  let localVolume = Number.isFinite(config?.volume) ? Math.max(0, Math.min(1, config.volume)) : 0.65;
  const status = message();
  const queue = node('div', { class: 'local-list' });
  const trackTitle = node('h3');
  const album = node('div', { class: 'local-record-sleeve', 'aria-hidden': 'true' }, node('span'));
  const seek = node('input', { type: 'range', min: 0, max: 1, step: 0.05, value: 0, disabled: true });
  const elapsed = node('span', { class: 'local-audio-time' }, '0:00 / 0:00');
  const keepFiles = node('input', { type: 'checkbox' });
  const play = action(t('Play', 'Putar'), () => player.paused ? start() : player.pause(), { class: 'local-primary' });
  const next = action(t('Next', 'Berikutnya'), () => step(1, !player.paused));
  const previous = action(t('Previous', 'Sebelumnya'), () => step(-1, !player.paused));
  const volume = node('input', { type: 'range', min: 0, max: 1, step: 0.05, value: localVolume });
  const shuffleButton = action(t('Shuffle', 'Acak'), () => {
    shuffle = !shuffle;
    shuffleButton.setAttribute('aria-pressed', String(shuffle));
    saveConfig();
  }, { 'aria-pressed': String(shuffle) });
  const repeatButton = action(t('Repeat', 'Ulang'), () => {
    repeat = !repeat;
    repeatButton.setAttribute('aria-pressed', String(repeat));
    saveConfig();
  }, { 'aria-pressed': String(repeat) });
  const backgroundBox = node('input', { type: 'checkbox', checked: background, onchange: () => {
    background = backgroundBox.checked;
    saveConfig();
  } });
  function saveConfig() {
    const queueOrder = [...tracks].filter(([, item]) => item.saved).map(([id]) => id);
    db.set('music', 'preferences', record({ selected: tracks.get(track)?.saved ? track : null, queueOrder, shuffle, repeat, background, volume: localVolume }))
      .catch(() => reportError(ctx, status));
  }
  function updateVolume() {
    const prefs = ctx.getPrefs?.() ?? ctx.prefs;
    player.muted = Boolean(prefs?.muted);
    player.volume = localVolume * (prefs?.volume ?? 1) * (prefs?.musicVolume ?? 1);
  }
  volume.addEventListener('input', () => { localVolume = volume.valueAsNumber; updateVolume(); saveConfig(); });
  const fmtTime = (seconds) => Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00';

  function updateSeek() {
    const duration = player.duration;
    seek.disabled = !Number.isFinite(duration) || duration <= 0;
    seek.max = seek.disabled ? 1 : duration;
    seek.value = seek.disabled ? 0 : player.currentTime;
    elapsed.textContent = `${fmtTime(player.currentTime)} / ${fmtTime(duration)}`;
  }

  function cleanup() {
    player.pause();
    player.removeAttribute('src');
    player.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = undefined;
  }

  function select(id, autoplay = false) {
    if (id === track && objectUrl) {
      if (autoplay) start();
      return;
    }
    cleanup();
    track = id;
    const item = tracks.get(id);
    if (item) {
      objectUrl = URL.createObjectURL(item.blob);
      player.src = objectUrl;
    }
    status.textContent = '';
    render();
    saveConfig();
    if (autoplay) start();
  }

  async function start() {
    if (!track || !player.src) return;
    try {
      updateVolume();
      await player.play();
    } catch {
      if (player.error || !player.paused) return;
      status.textContent = t('This track could not play. Try another file or press Play again.', 'Lagu ini belum bisa diputar. Coba berkas lain atau tekan Putar lagi.');
    }
  }

  function step(amount, autoplay) {
    if (!tracks.size) return;
    const ids = [...tracks.keys()];
    const index = ids.indexOf(track);
    if (shuffle && amount > 0 && ids.length > 1) {
      const others = ids.filter((id) => id !== track);
      select(others[Math.floor(Math.random() * others.length)], autoplay);
      return;
    }
    select(ids[(index + amount + ids.length) % ids.length], autoplay);
  }

  async function remove(id) {
    const item = tracks.get(id);
    try {
      if (item.saved) await db.remove('music', id);
      tracks.delete(id);
      if (id === track) select(tracks.keys().next().value);
      else {
        render();
        saveConfig();
      }
    } catch {
      reportError(ctx, status);
    }
  }

  async function importFiles(files) {
    let skipped = 0;
    let first;
    const save = keepFiles.checked;
    for (const file of files) {
      if (!(file.type.startsWith('audio/') || musicFormats.test(file.name))
        || file.size > 40 * 1024 * 1024 || !file.size || tracks.size >= 60
        || [...tracks.values()].some((item) => item.name === file.name && item.blob.size === file.size)) {
        skipped++;
        continue;
      }
      const id = uid();
      const metadata = await readMusicMetadata(file).catch(() => ({}));
      const item = record({
        name: file.name.slice(0, 180), title: metadata.title || (file.name.replace(/\.[^.]+$/, '') || file.name).slice(0, 140),
        artist: metadata.artist ?? '', blob: file, saved: save,
      });
      try {
        if (save) await db.set('music', id, item);
        tracks.set(id, item);
        first ??= id;
      } catch {
        skipped++;
      }
      if (ctx.signal.aborted) return;
    }
    if (!track && first) select(first);
    else {
      render();
      if (first && save) saveConfig();
    }
    if (skipped) status.textContent = t('Some tracks were duplicates, too large, or could not be imported.', 'Sebagian lagu duplikat, terlalu besar, atau tidak bisa diimpor.');
  }

  function editMetadata(id) {
    const item = tracks.get(id);
    const dialog = node('dialog', { class: 'local-dialog', 'aria-label': t('Track details', 'Detail lagu') });
    const title = node('input', { value: item.title, maxlength: 140, autofocus: true });
    const artist = node('input', { value: item.artist, maxlength: 140 });
    const form = node('form', { class: 'local-form' }, field(t('Title', 'Judul'), title), field(t('Artist', 'Artis'), artist),
      row(action(t('Cancel', 'Batal'), () => dialog.close()), node('button', { type: 'submit' }, t('Save', 'Simpan'))));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const changed = { ...item, title: title.value.trim() || item.name, artist: artist.value.trim() };
      try {
        if (changed.saved) await db.set('music', id, changed);
        tracks.set(id, changed);
        dialog.close();
        render();
      } catch {
        reportError(ctx, status);
      }
    });
    dialog.append(form);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    root.append(dialog);
    dialog.showModal();
  }

  function render() {
    const current = tracks.get(track);
    trackTitle.textContent = current ? [current.title, current.artist].filter(Boolean).join(' · ') : t('Nothing queued yet', 'Antrean masih kosong');
    play.disabled = !current;
    next.disabled = tracks.size < 2;
    previous.disabled = tracks.size < 2;
    queue.replaceChildren(...[...tracks].map(([id, item]) => node('div', { class: 'local-track' },
      action([item.title, item.artist].filter(Boolean).join(' · '), () => select(id, true), { class: 'local-list-item', 'aria-pressed': String(track === id) }),
      action(t('Details', 'Detail'), () => editMetadata(id)),
      action(t('Remove', 'Hapus'), () => remove(id), { 'aria-label': `${t('Remove track', 'Hapus lagu')} ${item.title}` }))));
    if (!tracks.size) queue.append(hint(t('Choose files or drop them here. Each track can be up to 40 MB.', 'Pilih atau seret berkas ke sini. Ukuran tiap lagu sampai 40 MB.')));
    updateSeek();
  }

  const playbackChanged = () => {
    play.textContent = player.paused ? t('Play', 'Putar') : t('Pause', 'Jeda');
    album.dataset.playing = String(!player.paused);
  };
  for (const type of ['play', 'pause']) player.addEventListener(type, playbackChanged);
  for (const type of ['timeupdate', 'durationchange', 'loadedmetadata']) player.addEventListener(type, updateSeek);
  player.addEventListener('timeupdate', updateVolume);
  seek.addEventListener('input', () => {
    if (!seek.disabled) player.currentTime = seek.valueAsNumber;
  });
  player.addEventListener('ended', () => {
    if (repeat) {
      player.currentTime = 0;
      start();
    } else if (tracks.size > 1 && (shuffle || [...tracks.keys()].at(-1) !== track)) step(1, true);
  });
  player.addEventListener('error', () => {
    if (player.getAttribute('src')) status.textContent = t('This device can’t decode that audio file.', 'Perangkat ini tidak bisa membaca berkas audio tersebut.');
  });
  root.addEventListener('dragover', (event) => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  }, { signal: ctx.signal });
  root.addEventListener('drop', (event) => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    importFiles([...event.dataTransfer.files]);
  }, { signal: ctx.signal });

  root.append(
    info(t('Music', 'Musik'), t('Play your own files in this browser.', 'Putar berkas lagumu sendiri di browser ini.')),
    row(filePicker(ctx, { accept: 'audio/*,.flac,.m4a,.opus', multiple: true, onFiles: importFiles, label: t('Choose audio', 'Pilih audio') }),
      node('label', {}, keepFiles, t(' Keep new imports on this device', ' Simpan impor baru di perangkat ini'))),
    node('div', { class: 'local-music-player' }, album, node('div', {}, trackTitle,
      row(previous, play, next, shuffleButton, repeatButton), field(t('Seek', 'Posisi lagu'), seek), elapsed)),
    row(field(t('Volume', 'Volume'), volume), node('label', {}, backgroundBox, t(' Keep playing while this window is in the background', ' Tetap putar saat jendela di latar belakang'))),
    queue, status, player,
    node('details', {}, node('summary', {}, t('Playlists on Spotify', 'Daftar putar di Spotify')),
      hint(t('The links open Spotify in a new tab and use the internet.', 'Tautan membuka Spotify di tab baru dan menggunakan internet.')),
      row(node('a', { href: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO', target: '_blank', rel: 'noopener noreferrer' }, 'Peaceful Piano ↗'),
        node('a', { href: 'https://open.spotify.com/playlist/37i9dQZF1DWVFeEut75IAL', target: '_blank', rel: 'noopener noreferrer' }, 'Calming Classical ↗'))),
  );
  if (track) select(track);
  else render();
  return {
    get background() { return background; },
    suspend() { if (!background) player.pause(); },
    resume() { updateVolume(); },
    dispose: cleanup,
  };
}
