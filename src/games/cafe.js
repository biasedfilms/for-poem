import { el } from '../core/dom.js';
import { circle, illustration, path, scenicArt } from './art.js';
import { gameDefinition } from './session.js';
import { choice, control, heading, idsOnly, integer, label, live, number, select, shuffled, side, split, toolbar } from './util.js';

const pantry = [
  ['tea', ['Tea', 'Teh'], '#ae7c63'], ['lime', ['Lime', 'Jeruk nipis'], '#849966'],
  ['cocoa', ['Cocoa', 'Kakao'], '#8d634e'], ['milk', ['Milk', 'Susu'], '#e3c693'],
  ['honey', ['Honey', 'Madu'], '#d5965a'], ['berry', ['Berries', 'Buah beri'], '#b57893'],
  ['oats', ['Oats', 'Oat'], '#bd9c72'], ['vanilla', ['Vanilla', 'Vanila'], '#c7a780'],
  ['apple', ['Apple', 'Apel'], '#cd8273'], ['cream', ['Cream', 'Krim'], '#cbb68f']
];
const recipes = [
  ['lime-tea', ['Lime tea', 'Teh jeruk nipis'], ['tea', 'lime']],
  ['rose-cocoa', ['Berry cocoa', 'Kakao beri'], ['cocoa', 'milk', 'berry']],
  ['honey-milk', ['Honey milk', 'Susu madu'], ['milk', 'honey']],
  ['vanilla-cream', ['Vanilla cream', 'Krim vanila'], ['vanilla', 'cream', 'milk']],
  ['oat-biscuit', ['Honey oat biscuit', 'Biskuit oat madu'], ['oats', 'honey', 'vanilla']],
  ['apple-crumble', ['Apple crumble', 'Apel crumble'], ['apple', 'oats', 'honey']],
  ['berry-tart', ['Berry tart', 'Tar beri'], ['berry', 'cream', 'oats']],
  ['apple-tea', ['Apple tea', 'Teh apel'], ['apple', 'tea', 'honey']]
];
const pantryIds = pantry.map(item => item[0]);
const recipeIds = recipes.map(item => item[0]);
const guests = [
  ['Mara the rabbit', 'Mara si kelinci'],
  ['Nuri the finch', 'Nuri si burung pipit'],
  ['Bimo the capybara', 'Bimo si kapibara']
];
const serviceModes = [['relaxed', ['Relaxed', 'Santai']], ['timed', ['Timed · 35 seconds', 'Berwaktu · 35 detik']]];
const statuses = {
  ordering: ['The next order is on the ticket.', 'Pesanan berikutnya ada di nota.'],
  wrong: ['The ingredients don’t match the ticket yet.', 'Bahannya belum sesuai nota.'],
  served: ['Order served. Here’s the next ticket.', 'Pesanan tersaji. Ini nota berikutnya.'],
  done: ['All eight orders served. The recipe book is yours to keep.', 'Delapan pesanan tersaji. Buku resep sudah jadi milikmu.'],
  expired: ['Time’s up. Try the order again or switch to Relaxed.', 'Waktunya habis. Coba lagi atau pilih mode Santai.']
};

export function createCafe(seed = 1, raw) {
  const tray = Array.isArray(raw?.tray) ? raw.tray.slice(0, 5).filter(id => pantryIds.includes(id)) : [];
  return {
    seed, order: ['lime-tea', ...shuffled(recipeIds.slice(1), seed)],
    served: integer(raw?.served, 0, recipes.length), tray, book: idsOnly(raw?.book, recipeIds),
    mode: choice(raw?.mode, serviceModes.map(([id]) => id)), timer: number(raw?.timer, 0, 35, 35),
    status: choice(raw?.status, Object.keys(statuses)), active: raw?.active === true
  };
}

export function cafeAction(state, action, value) {
  if (action === 'mode' && serviceModes.some(([id]) => id === value)) return { ...state, mode: value, timer: 35, active: value === 'timed' && state.served < recipes.length, status: 'ordering' };
  if (state.served === recipes.length) return state;
  if (action === 'retry') return { ...state, timer: 35, active: state.mode === 'timed', status: 'ordering' };
  if (state.status === 'expired') return state;
  if (action === 'ingredient' && pantryIds.includes(value) && state.tray.length < 5) {
    return { ...state, tray: [...state.tray, value], status: 'ordering' };
  }
  if (action === 'undo') return { ...state, tray: state.tray.slice(0, -1), status: 'ordering' };
  if (action === 'clear') return { ...state, tray: [], status: 'ordering' };
  if (action !== 'serve') return state;
  const id = state.order[state.served];
  const ingredients = recipes.find(item => item[0] === id)[2];
  if ([...ingredients].sort().join() !== [...state.tray].sort().join()) return { ...state, status: 'wrong' };
  const served = state.served + 1;
  const done = served === recipes.length;
  return { ...state, served, tray: [], book: [...new Set([...state.book, id])], timer: 35, status: done ? 'done' : 'served', active: state.mode === 'timed' && !done };
}

function cafeTick(state, elapsed) {
  if (!state.active) return state;
  if (state.timer > elapsed) return { ...state, timer: state.timer - elapsed };
  return { ...state, status: 'expired', active: false, timer: 0 };
}

function trayArt(tray) {
  const art = illustration('0 0 160 90', path('M10 74Q83 50 150 74Q149 89 18 84Z', '#b78268'),
    path('M56 34H112Q129 36 121 56Q115 63 107 62M54 35L60 66Q63 74 81 76Q100 75 105 67L112 34Z', '#f4dcb6'),
    tray.map((id, index) => circle(64 + index * 9, 34 - index % 2 * 5, 9, pantry.find(item => item[0] === id)[2], '#6e5144')));
  return art;
}

const view = (api, state) => {
  const ready = state.served < recipes.length && state.status !== 'expired';
  const recipe = recipes.find(item => item[0] === state.order[state.served]);
  const timer = el('span', { className: 'cafe-timer' });
  return {
    node: [
      toolbar(select(api, 'cafe-mode', ['Service', 'Layanan'], serviceModes, state.mode, id => api.do('mode', id)), timer),
      split(el('div', { className: 'cafe-counter' }, scenicArt(1),
        el('div', { className: 'cafe-cup' }, trayArt(state.tray)),
        state.tray.length ? el('p', {}, state.tray.map(id => label(api, pantry.find(item => item[0] === id)[1])).join(' · ')) :
          el('p', {}, api.t('The tray is empty.', 'Nampannya kosong.')),
        toolbar(control(api, 'serve', ['Serve', 'Sajikan'], () => api.do('serve'), { disabled: !ready }),
          control(api, 'undo', ['Remove last', 'Buang bahan terakhir'], () => api.do('undo'), { disabled: !ready || !state.tray.length }),
          control(api, 'cafe-clear', ['Clear tray', 'Kosongkan nampan'], () => api.do('clear'), { disabled: !ready || !state.tray.length }))),
      side(el('div', { className: 'game-ticket' }, heading(api, ['Order ticket', 'Nota pesanan']),
        recipe ? el('div', {}, el('p', {}, label(api, guests[state.served % guests.length])), el('strong', {}, label(api, recipe[1])),
          el('p', {}, recipe[2].map(id => label(api, pantry.find(item => item[0] === id)[1])).join(' · '))) : el('p', {}, api.t('Service complete', 'Layanan selesai'))),
        heading(api, ['Pantry', 'Persediaan']),
        toolbar(pantry.map(([id, title]) => control(api, `ingredient-${id}`, title, () => api.do('ingredient', id), { disabled: !ready }))),
        state.status === 'expired' ? control(api, 'retry', ['Retry this order', 'Ulangi pesanan ini'], () => api.do('retry')) : null)),
      live(label(api, statuses[state.status])),
      el('details', { open: state.served === recipes.length }, el('summary', {}, api.t(`Recipe book · ${state.book.length}/8`, `Buku resep · ${state.book.length}/8`)),
        state.book.length ? el('ul', {}, state.book.map(id => {
          const item = recipes.find(recipe => recipe[0] === id);
          return el('li', {}, label(api, item[1]));
        })) : el('p', {}, api.t('A served dish is added here.', 'Hidangan yang tersaji dicatat di sini.')))
    ],
    paint(current) { timer.textContent = current.mode === 'timed' && current.served < 8 ? api.t(`${Math.ceil(current.timer)} seconds`, `${Math.ceil(current.timer)} detik`) : ''; }
  };
};

export const cafe = gameDefinition({
  id: 'cafe', titleKey: ['Café', 'Kafe'], blurb: ['Take an order at the counter.', 'Terima pesanan di meja saji.'], scene: 1,
  instructions: ['Read the ticket, add its ingredients and serve. Clear the tray to correct a mistake. Relaxed service has no timer.', 'Baca nota, masukkan bahannya, lalu sajikan. Kosongkan nampan jika ada kesalahan. Layanan Santai tanpa batas waktu.'],
  init: createCafe, restore: (raw, seed) => createCafe(seed, raw), act: cafeAction, tick: cafeTick, running: state => state.active,
  reset: (state, seed) => createCafe(seed, { book: state.book }),
  earned: state => state.book.length >= recipes.length, score: state => state.book.length, view,
  redraw: (old, state, action) => action !== 'tick' || old.status !== state.status,
  changed(api, state, old) { if (state.served > old.served) api.note(76, { duration: 0.28, volume: 0.17 }); }
});
