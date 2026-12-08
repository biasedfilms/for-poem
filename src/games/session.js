import { el } from '../core/dom.js';
import { available, rewardByGame, sandboxEnabled } from './catalog.js';
import { control, integer, label, toolbar } from './util.js';

const gameSaveVersion = 1;
const fixedStep = 1 / 60;
let rewardQueue = Promise.resolve();

export function rewardRecord(gameId) {
  const item = rewardByGame.get(gameId);
  if (!item) return null;
  return {
    key: item.id,
    value: { unlocked: true, unlockVersion: item.version, sourceEventId: `arcade:${gameId}:first-loop` }
  };
}

export async function unlockedItems(db) {
  return (await db.entries('catalog')).filter(([, value]) => value?.unlocked === true).map(([id]) => id);
}

export function isItemAvailable(ctx, item, unlocked) {
  return available(item, unlocked, sandboxEnabled(ctx));
}

export function commitWithReward(ctx, gameId, changes = [], earned = false) {
  const apply = async () => {
    const reward = earned ? rewardRecord(gameId) : null;
    const item = reward && rewardByGame.get(gameId);
    const newlyEarned = reward && (await ctx.db.get('catalog', reward.key))?.unlocked !== true;
    const writes = [...changes];
    if (newlyEarned) writes.push({ store: 'catalog', ...reward });
    if (writes.length && ctx.db.commit) await ctx.db.commit(writes);
    else for (const { store, key, value } of writes) await ctx.db.set(store, key, value);
    if (newlyEarned) {
      document.dispatchEvent(new CustomEvent('for-poem:catalog', { detail: { id: item.id } }));
      if (!ctx.signal.aborted && (ctx.getPrefs?.() ?? ctx.prefs)?.rewardToasts !== false) {
        ctx.toast(ctx.t(`Added to your collection: ${item.label[0]}`, `Ditambahkan ke koleksimu: ${item.label[1]}`));
      }
    }
  };
  const next = rewardQueue.then(apply, apply);
  rewardQueue = next.catch(() => {});
  return next;
}

export function displayError(ctx) {
  if (!ctx.signal.aborted) ctx.toast(ctx.t('The change could not be saved on this device.', 'Perubahan belum bisa disimpan di perangkat ini.'));
}

export function gameDefinition(definition) {
  return Object.freeze({ version: gameSaveVersion, inputModes: Object.freeze(['keyboard', 'touch', 'pointer']), ...definition });
}

export function restoreGame(definition, record) {
  const seed = integer(record?.seed, 1, 4294967295, 1);
  const source = record?.schemaVersion === gameSaveVersion ? record.state : undefined;
  const state = source ? definition.restore?.(source, seed) ?? definition.init(seed) : definition.init(seed);
  return { state, seed, schemaVersion: gameSaveVersion, score: integer(record?.score, 0, 1000000) };
}

export async function mountGame(ctx, definition) {
  const key = `${definition.id}:main`;
  const loaded = await ctx.db.get('gameSaves', key).catch(() => undefined);
  const random = new Uint32Array(1);
  globalThis.crypto.getRandomValues(random);
  const startRecord = loaded ?? { seed: random[0] || 1 };
  let { state, seed, score } = restoreGame(definition, startRecord);
  let earned = Boolean(definition.earned?.(state));
  let paused = false;
  let suspended = false;
  let disposed = false;
  let dirty = null;
  let silenced = (ctx.getPrefs?.() ?? ctx.prefs)?.arcadeSound !== true;
  let frame = 0;
  let previousTime = null;
  let lag = 0;
  let pressed = new Set();
  let paint = null;
  let viewState = {};
  const soundStops = [];
  const listeners = new AbortController();
  const section = el('section', { className: `arc-game game-${definition.id}`, tabIndex: -1 });
  const controls = toolbar();
  controls.classList.add('game-system-controls');
  const body = el('div', { className: 'game-body' });
  const pauseNote = el('p', { role: 'status', className: 'game-paused', hidden: true });
  const recordLabel = el('span', { className: 'game-record' });
  const restart = control(ctx, 'restart', ['Restart', 'Ulangi'], reset);
  const pause = control(ctx, 'pause', ['Pause', 'Jeda'], () => setPaused(!paused));
  const sound = control(ctx, 'sound', '', toggleSound, { 'aria-pressed': String(!silenced) });
  const options = el('details', { className: 'game-options' }, el('summary', {}, ctx.t('Progress', 'Kemajuan')),
    control(ctx, 'clear-progress', ['Clear this game’s save', 'Hapus simpanan permainan ini'], clearProgress));
  controls.append(pause, restart, sound, options, recordLabel);
  section.append(el('p', { className: 'game-instructions' }, label(ctx, definition.instructions)), controls, pauseNote, body);
  ctx.root.replaceChildren(section);

  const api = {
    ...ctx,
    do: act,
    viewState,
    redraw,
    get state() { return state; },
    get audioTime() { return silenced ? 0 : ctx.audio?.currentTime ?? 0; },
    note(midi, options) {
      if (silenced) return;
      const stop = ctx.audio?.note(midi, options);
      if (typeof stop === 'function') {
        soundStops.push(stop);
        if (soundStops.length > 32) soundStops.shift()?.();
      }
    },
    unlockAudio() {
      if (!silenced) return ctx.audio?.start();
      return undefined;
    }
  };

  function renderRecord() {
    if (!definition.score) return;
    recordLabel.textContent = ctx.t(`Best ${score}`, `Terbaik ${score}`);
  }

  function save(includeProgress = true) {
    clearTimeout(dirty);
    dirty = null;
    const before = score;
    if (definition.score) score = Math.max(score, integer(definition.score(state), 0, 1000000));
    if (before !== score) renderRecord();
    const nowEarned = Boolean(definition.earned?.(state));
    const reward = nowEarned && !earned;
    earned ||= nowEarned;
    const value = { schemaVersion: gameSaveVersion, seed, score, state: definition.snapshot?.(state) ?? state };
    return commitWithReward(ctx, definition.id, includeProgress ? [{ store: 'gameSaves', key, value }] : [], reward)
      .catch(() => { if (reward) earned = false; displayError(ctx); });
  }

  function redraw() {
    if (disposed) return;
    const focus = section.contains(document.activeElement) ? document.activeElement.dataset.gameControl : null;
    const rendered = definition.view(api, state);
    const element = rendered.node ?? rendered;
    paint = rendered.paint ?? null;
    body.replaceChildren(...(Array.isArray(element) ? element : [element]).flat(Infinity).filter(Boolean));
    paint?.(state);
    if (focus) {
      const target = [...body.querySelectorAll('[data-game-control]')].find(node => node.dataset.gameControl === focus && !node.disabled);
      (target ?? section).focus({ preventScroll: true });
    }
  }

  function ensureFrame() {
    if (!frame && definition.tick && !paused && !suspended && !disposed && !document.hidden && definition.running(state)) {
      frame = requestAnimationFrame(update);
    }
  }

  function act(action, value) {
    if (suspended || disposed || paused) return;
    const next = definition.act(state, action, value, api);
    if (next && next !== state) {
      const old = state;
      state = next;
      definition.changed?.(api, state, old, action);
      if (definition.redraw?.(old, state, action) !== false) redraw();
      else paint?.(state);
      clearTimeout(dirty);
      dirty = setTimeout(save, 160);
    }
    ensureFrame();
  }

  function update(time) {
    frame = 0;
    if (paused || suspended || disposed || document.hidden) return;
    if (previousTime === null) previousTime = time;
    lag += Math.min(0.1, (time - previousTime) / 1000);
    previousTime = time;
    const old = state;
    while (lag >= fixedStep && definition.running(state)) {
      state = definition.tick(state, fixedStep, api);
      lag -= fixedStep;
    }
    if (state !== old) definition.changed?.(api, state, old, 'tick');
    if (definition.redraw?.(old, state, 'tick') === true) redraw();
    else paint?.(state);
    if (definition.running(state)) ensureFrame();
    else {
      previousTime = null;
      lag = 0;
      void save();
    }
  }

  function quiet() {
    for (const stop of soundStops.splice(0)) stop();
  }

  function showSound() {
    sound.textContent = silenced ? ctx.t('Sound off', 'Suara mati') : ctx.t('Sound on', 'Suara aktif');
    sound.setAttribute('aria-pressed', String(!silenced));
  }

  async function toggleSound() {
    silenced = !silenced;
    if (silenced) quiet();
    showSound();
    if (!silenced) await ctx.audio?.start();
    definition.soundChanged?.(api, state);
    await ctx.savePrefs?.({ arcadeSound: !silenced });
  }

  function clearActive() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = null;
    lag = 0;
    pressed.clear();
    quiet();
    definition.interrupt?.(api, state);
  }

  function setPaused(next) {
    paused = next;
    body.inert = paused;
    pause.textContent = paused ? ctx.t('Resume', 'Lanjutkan') : ctx.t('Pause', 'Jeda');
    pauseNote.hidden = !paused;
    pauseNote.textContent = ctx.t('Paused. Continue when you’re ready.', 'Dijeda. Lanjutkan saat siap.');
    if (paused) {
      clearActive();
      void save();
    } else {
      definition.continue?.(api, state);
      ensureFrame();
    }
  }

  function reset() {
    if (!globalThis.confirm(ctx.t('Restart this game? Your collection and best score stay saved.', 'Ulangi permainan ini? Koleksi dan skor terbaik tetap tersimpan.'))) return;
    clearActive();
    state = definition.reset?.(state, seed) ?? definition.init(seed);
    for (const key of Object.keys(viewState)) delete viewState[key];
    setPaused(false);
    redraw();
    void save();
  }

  function clearProgress() {
    const accepted = globalThis.confirm(ctx.t(
      'Clear this game’s progress and best score? Collected cosmetics stay available.',
      'Hapus kemajuan dan skor tertinggi permainan ini? Aksesori yang sudah didapat tetap tersedia.'));
    if (!accepted) return;
    clearActive();
    score = 0;
    state = definition.init(seed);
    earned = false;
    for (const key of Object.keys(viewState)) delete viewState[key];
    options.open = false;
    setPaused(false);
    renderRecord();
    redraw();
    void save();
  }

  function onKey(event) {
    if (paused || suspended || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.matches?.('input, select, textarea, [contenteditable]')) return;
    if (event.target.closest?.('button') && (event.key === ' ' || event.key === 'Enter')) return;
    if (event.type === 'keyup') pressed.delete(event.code);
    if (event.type === 'keydown' && pressed.has(event.code)) return;
    if (!definition.key?.(event, api, state)) return;
    if (event.type === 'keydown') pressed.add(event.code);
    event.preventDefault();
    event.stopPropagation();
  }

  function suspend() {
    if (disposed || suspended) return;
    suspended = true;
    if (definition.running?.(state)) setPaused(true);
    else clearActive();
    void save();
  }

  function resume() {
    if (disposed) return;
    suspended = false;
    ensureFrame();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearActive();
    listeners.abort();
    void save();
  }

  section.addEventListener('keydown', onKey, { signal: listeners.signal });
  section.addEventListener('keyup', onKey, { signal: listeners.signal });
  section.addEventListener('focusout', event => {
    if (!section.contains(event.relatedTarget)) pressed = new Set();
  }, { signal: listeners.signal });
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resume(), { signal: listeners.signal });
  ctx.signal.addEventListener('abort', dispose, { once: true, signal: listeners.signal });
  renderRecord();
  showSound();
  redraw();
  if (definition.running?.(state)) setPaused(true);
  if (ctx.signal.aborted) dispose();
  else section.focus({ preventScroll: true });
  return { suspend, resume, dispose, serialize: () => state };
}
