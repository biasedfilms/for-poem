import { el } from '../core/dom.js';
import { capyArt, fishArt, flowerMark, objectArt, scenicArt } from '../games/art.js';
import { catalogItems, sandboxEnabled } from '../games/catalog.js';
import { games } from '../games/registry.js';
import { displayError, mountGame, unlockedItems } from '../games/session.js';
import { control, label, live, toolbar } from '../games/util.js';
import '../styles/arcade.css';

const categories = [
  { title: ['At your own pace', 'Sesuka waktumu'], ids: ['fishing', 'dress-up', 'garden', 'room', 'hot-springs', 'flower-shop'] },
  { title: ['A little challenge', 'Sedikit tantangan'], ids: ['cafe', 'rhythm', 'runner', 'adventure', 'merge', 'jigsaw', 'post-office'] }
];

function gameMark(game) {
  if (['dress-up', 'runner'].includes(game.id)) return capyArt(game.id === 'dress-up' ? { hat: 'cap-paper', bow: 'bow-pink' } : {});
  if (game.id === 'fishing') return fishArt('#ca927c', 1);
  if (['flower-shop', 'garden'].includes(game.id)) return flowerMark(game.id === 'garden' ? 'marigold' : 'cosmos');
  if (game.id === 'merge') return objectArt('fruit-bowl');
  if (game.id === 'room') return objectArt('loveseat');
  if (game.id === 'rhythm') return objectArt('gramophone');
  if (game.id === 'hot-springs') return objectArt('oranges', '#b99863');
  return scenicArt(game.scene, '146 77 208 175');
}

export async function mount(ctx) {
  const root = el('div', { className: 'arcade-app' });
  const view = el('div', { className: 'arcade-view' });
  root.append(view);
  ctx.root.replaceChildren(root);
  let current = null;
  let pending = null;
  let suspended = false;
  let disposed = false;
  let generation = 0;
  let returnKey = '';
  const controller = new AbortController();

  function disposeGame() {
    pending?.abort();
    pending = null;
    current?.dispose?.();
    current = null;
  }

  function presets() {
    const storage = ctx.getPrefs?.() ?? ctx.prefs;
    return el('section', { className: 'arcade-preferences' },
      el('h3', {}, ctx.t('Collect at your own pace', 'Koleksi sesuka waktumu')),
      el('label', {}, el('input', { type: 'checkbox', checked: storage?.rewardToasts !== false, onchange: event => ctx.savePrefs?.({ rewardToasts: event.target.checked }) }),
        ctx.t('Show a message when an item unlocks', 'Tampilkan pesan saat aksesori terbuka')),
      el('label', {}, el('input', { type: 'checkbox', checked: sandboxEnabled(ctx), onchange: event => ctx.savePrefs?.({ gameUnlockAll: event.target.checked }) }),
        ctx.t('Try every cosmetic in sandbox', 'Coba semua aksesori dalam sandbox')));
  }

  function lobby(focus = true) {
    generation++;
    disposeGame();
    const front = el('header', { className: 'arcade-front' },
      el('div', {}, el('h2', { tabIndex: -1, id: 'arcade-heading' }, ctx.t('The Arcade', 'Arkade')),
        el('p', {}, ctx.t('A place to play for a while.', 'Tempat bermain sebentar.'))),
      control(ctx, 'arcade-collection', ['Collection', 'Koleksi'], () => { void collection(); }));
    view.replaceChildren(front, el('div', { className: 'arcade-library' }, categories.map(category =>
      el('section', {}, el('h3', {}, label(ctx, category.title)),
        el('ul', {}, category.ids.map(id => {
          const game = games.find(entry => entry.id === id);
          return el('li', {}, control(ctx, `open-${id}`, el('span', { className: 'arcade-game-label' },
            el('span', { className: `arcade-mark arcade-mark-${id}` }, gameMark(game)),
            el('span', { className: 'arcade-card-copy' },
              el('strong', {}, label(ctx, game.titleKey)), el('span', {}, label(ctx, game.blurb)))),
          () => { void launch(game); }));
        }))))));
    if (focus) {
      const target = [...view.querySelectorAll('[data-game-control]')].find(node => node.dataset.gameControl === returnKey);
      (target ?? front.querySelector('h2')).focus({ preventScroll: true });
    }
  }

  async function collection() {
    const ticket = ++generation;
    disposeGame();
    returnKey = 'arcade-collection';
    const unlocked = await unlockedItems(ctx.db).catch(() => []);
    if (disposed || ticket !== generation) return;
    const earned = catalogItems.filter(item => !item.starter);
    view.replaceChildren(el('header', { className: 'arcade-front' },
      el('div', {}, el('h2', { tabIndex: -1 }, ctx.t('Collection', 'Koleksi'))),
      control(ctx, 'back', ['Back to Arcade', 'Kembali ke Arkade'], () => lobby())),
    presets(),
    el('ul', { className: 'arcade-collection' }, earned.map(item => {
      const game = games.find(entry => entry.id === item.unlock);
      const won = unlocked.includes(item.id);
      return el('li', {}, el('span', { className: 'arcade-mark' }, item.category === 'furniture' ? objectArt(item.id) : capyArt({ [item.category]: item.id })),
        el('div', {}, el('strong', {}, label(ctx, item.label)), el('span', {}, won ? ctx.t('Unlocked', 'Terbuka') : label(ctx, game.titleKey))));
    })));
    view.querySelector('h2').focus();
  }

  async function launch(game) {
    const ticket = ++generation;
    disposeGame();
    pending = new AbortController();
    const signal = pending.signal;
    returnKey = `open-${game.id}`;
    const bar = el('header', { className: 'arcade-game-bar' },
      control(ctx, 'back', ['Arcade', 'Arkade'], () => lobby()),
      el('h2', { tabIndex: -1 }, label(ctx, game.titleKey)));
    const gameRoot = el('div', { className: 'arcade-game-root' }, live(ctx.t('Opening…', 'Membuka…')));
    const instructions = game.mount ? [el('p', { className: 'game-instructions' }, label(ctx, game.instructions))] : [];
    view.replaceChildren(bar, ...instructions, gameRoot);
    try {
      const context = { ...ctx, root: gameRoot, signal };
      const mounted = await (game.mount ? game.mount(context) : mountGame(context, game));
      if (signal.aborted || disposed || ticket !== generation) { mounted?.dispose?.(); return; }
      current = mounted;
      if (suspended) current?.suspend?.();
      if (game.mount) bar.querySelector('h2').focus();

    } catch {
      if (signal.aborted || disposed || ticket !== generation) return;
      gameRoot.replaceChildren(live(ctx.t('This game could not open.', 'Permainan ini belum bisa dibuka.')),
        toolbar(control(ctx, 'retry', ['Try again', 'Coba lagi'], () => { void launch(game); })));
      displayError(ctx);
    }
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    generation++;
    disposeGame();
    controller.abort();
  };
  ctx.signal.addEventListener('abort', dispose, { once: true, signal: controller.signal });
  if (ctx.signal.aborted) dispose();
  else lobby(false);
  return {
    suspend() { suspended = true; current?.suspend?.(); },
    resume() { suspended = false; current?.resume?.(); },
    dispose
  };
}
