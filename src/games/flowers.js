import { el } from '../core/dom.js';
import { circle, flowerMark, illustration, path, rect, svg } from './art.js';
import { flowers, itemById } from './catalog.js';
import { gameDefinition } from './session.js';
import { choice, control, downloadCanvas, heading, idsOnly, label, live, numericKeys, select, side, split, toolbar } from './util.js';

const wraps = [
  ['kraft', ['Kraft paper', 'Kertas kraft'], '#c8a67c'], ['vellum', ['Vellum', 'Kertas kalkir'], '#e8d2ba'],
  ['newsprint', ['Print paper', 'Kertas cetak'], '#dbd0b9'], ['mint', ['Mint paper', 'Kertas mint'], '#a6b99c']
];
const ribbons = [
  ['ivory', ['Ivory', 'Gading'], '#e9d5ad'], ['rose', ['Rose', 'Mawar'], '#c78090'], ['plum', ['Plum', 'Prem'], '#956f9f'],
  ['sage', ['Sage', 'Hijau sage'], '#7e9c7c'], ['blue', ['Blue', 'Biru'], '#7e94ad'], ['gold', ['Gold', 'Emas'], '#d6a65e']
];
const orders = [
  { name: ['Small thank-you', 'Ucapan terima kasih'], flowers: ['cosmos', 'cosmos', 'poppy'], wrap: 'vellum', ribbon: 'rose' },
  { name: ['A spot of sun', 'Secercah matahari'], flowers: ['marigold', 'daisy', 'daisy'], wrap: 'kraft', ribbon: 'gold' },
  { name: ['After the rain', 'Sehabis hujan'], flowers: ['iris', 'violet', 'aster', 'tulip'], wrap: 'mint', ribbon: 'blue' },
  { name: ['Flowers for tea', 'Bunga untuk jam teh'], flowers: ['daisy', 'poppy', 'tulip', 'cosmos'], wrap: 'newsprint', ribbon: 'sage' }
];
const flowerIds = flowers.map(item => item.id);
const statuses = {
  making: ['Arrange a bouquet your way or take an order.', 'Rangkai buket sesukamu atau ambil pesanan.'],
  mismatch: ['Check the flower counts, paper and ribbon on the order.', 'Periksa jumlah bunga, kertas, dan pita pada pesanan.'],
  complete: ['The bouquet is ready to hand over.', 'Buket siap diserahkan.']
};

export function createBouquet(raw) {
  return {
    flowers: Array.isArray(raw?.flowers) ? raw.flowers.slice(0, 8).filter(id => flowerIds.includes(id)) : [],
    paper: choice(raw?.paper, wraps.map(x => x[0])), ribbon: choice(raw?.ribbon, ribbons.map(x => x[0])),
    order: choice(raw?.order, [-1, ...numericKeys(orders.length)]),
    completed: idsOnly(raw?.completed, numericKeys(orders.length)), status: choice(raw?.status, Object.keys(statuses))
  };
}

export function bouquetAction(state, action, value) {
  if (action === 'add' && flowerIds.includes(value) && state.flowers.length < 8) return { ...state, flowers: [...state.flowers, value], status: 'making' };
  if (action === 'order' && [-1, ...numericKeys(orders.length)].includes(value)) return { ...state, order: value, status: 'making' };
  if (action === 'wrap' && wraps.some(([id]) => id === value)) return { ...state, paper: value, status: 'making' };
  if (action === 'ribbon' && ribbons.some(([id]) => id === value)) return { ...state, ribbon: value, status: 'making' };
  if (action === 'clear') return { ...state, flowers: [], status: 'making' };
  if (action === 'remove' && Number.isInteger(value) && state.flowers[value]) return { ...state, flowers: state.flowers.filter((_, i) => i !== value), status: 'making' };
  if (action === 'move' && Number.isInteger(value?.from) && Number.isInteger(value?.to) && state.flowers[value.from] && state.flowers[value.to]) {
    const arranged = [...state.flowers];
    arranged.splice(value.to, 0, arranged.splice(value.from, 1)[0]);
    return { ...state, flowers: arranged };
  }
  if (action !== 'check' || !orders[state.order < 0 ? 0 : state.order]) return state;
  const index = state.order < 0 ? 0 : state.order;
  const order = orders[index];
  const matches = state.paper === order.wrap && state.ribbon === order.ribbon
    && [...state.flowers].sort().join() === [...order.flowers].sort().join();
  return matches ? { ...state, status: 'complete', completed: [...new Set([...state.completed, index])] } : { ...state, status: 'mismatch' };
}

function bouquetArt(state) {
  const ink = wraps.find(([id]) => id === state.paper)[2];
  const ribbon = ribbons.find(([id]) => id === state.ribbon)[2];
  const arrangement = state.flowers.map((id, index) => {
    const x = 160 + (index - (state.flowers.length - 1) / 2) * 23;
    const y = 120 - index % 3 * 18;
    const bud = flowerMark(id, 70);
    return svg('g', { transform: `translate(${x} ${y})` }, path(`M0 33Q0 53 ${160 - x} ${155 - y}`, 'none', '#5d7752', 2),
      svg('g', { transform: 'translate(-35 -28)' }, bud));
  });
  return illustration('0 0 320 320', rect(0, 0, 320, 320, '#faf1df'),
    circle(160, 155, 105, '#f2dfca'), path('M74 132Q153 96 245 135L174 284H145Z', ink, '#956c5f', 1.5),
    arrangement, path('M74 132Q130 169 185 160L159 286H146ZM244 134Q196 169 152 156L164 286H174Z', ink, '#956c5f', 1.8),
    state.paper === 'newsprint' ? path('M110 172L124 217M119 173L136 233M206 174L193 215M196 181L180 233', 'none', '#a88974', 1.4) : null,
    path('M164 237Q129 215 119 233Q124 249 163 244Q196 255 201 238Q196 222 164 237ZM163 240Q144 253 137 266M165 242Q178 255 184 264', ribbon, '#79574e', 1.5),
    circle(163, 241, 5, ribbon, '#79574e'));
}

function exportBouquet(api, state) {
  const artwork = bouquetArt(state);
  artwork.setAttribute('width', '960');
  artwork.setAttribute('height', '960');
  const blob = new Blob([new XMLSerializer().serializeToString(artwork)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const image = new Image();
  const error = () => api.toast(api.t('The bouquet image could not be saved.', 'Gambar buket belum bisa disimpan.'));
  const release = () => URL.revokeObjectURL(url);
  image.onload = () => {
    release();
    if (api.signal.aborted) return;
    const canvas = el('canvas', { width: 960, height: 960 });
    const context = canvas.getContext('2d');
    if (!context) { error(); return; }
    context.drawImage(image, 0, 0, 960, 960);
    downloadCanvas(canvas, 'for-poem-bouquet.png', error);
  };
  image.onerror = () => { release(); if (!api.signal.aborted) error(); };
  image.src = url;
}

function view(api, state) {
  const order = orders[state.order];
  return [
    toolbar(select(api, 'bouquet-order', ['Mode', 'Mode'], [[-1, ['Free arrangement', 'Rangkaian bebas']], ...orders.map((order, index) => [index, order.name])], state.order, value => api.do('order', Number(value)))),
    split(el('div', { className: 'bouquet-paper' }, bouquetArt(state),
      toolbar(control(api, 'bouquet-export', ['Save PNG', 'Simpan PNG'], () => exportBouquet(api, state)),
        control(api, 'bouquet-clear', ['Clear flowers', 'Kosongkan bunga'], () => {
          if (globalThis.confirm(api.t('Remove all flowers from this bouquet?', 'Keluarkan semua bunga dari buket ini?'))) api.do('clear');
        }, { disabled: !state.flowers.length }))),
    side(order ? el('div', { className: 'game-ticket' }, heading(api, order.name),
      el('p', {}, order.flowers.map(id => label(api, itemById.get(id).label)).join(' · ')),
      el('p', {}, `${label(api, wraps.find(([id]) => id === order.wrap)[1])} · ${label(api, ribbons.find(([id]) => id === order.ribbon)[1])}`),
      control(api, 'bouquet-check', ['Finish order', 'Selesaikan pesanan'], () => api.do('check'))) : null,
    heading(api, ['Flower stems', 'Tangkai bunga']),
    el('div', { className: 'bouquet-flowers' }, flowers.map(item => control(api, `flower-${item.id}`, el('span', {}, flowerMark(item.id, 34), label(api, item.label)), () => api.do('add', item.id), { disabled: state.flowers.length >= 8 }))),
    toolbar(select(api, 'bouquet-wrap', ['Paper', 'Kertas'], wraps.map(([id, copy]) => [id, copy]), state.paper, id => api.do('wrap', id)),
      select(api, 'bouquet-ribbon', ['Ribbon', 'Pita'], ribbons.map(([id, copy]) => [id, copy]), state.ribbon, id => api.do('ribbon', id))),
    state.flowers.length ? el('ol', { className: 'game-edit-list' }, state.flowers.map((id, index) => el('li', {
      draggable: 'true',
      ondragstart: event => event.dataTransfer.setData('text/bouquet-index', String(index)),
      ondragover: event => { if (event.dataTransfer.types.includes('text/bouquet-index')) event.preventDefault(); },
      ondrop: event => {
        const origin = event.dataTransfer.getData('text/bouquet-index');
        if (!origin) return;
        event.preventDefault();
        api.do('move', { from: Number(origin), to: index });
      }
    }, el('span', {}, label(api, itemById.get(id).label)),
    control(api, `up-${index}`, '↑', () => api.do('move', { from: index, to: index - 1 }), { disabled: index === 0, 'aria-label': api.t('Move forward', 'Geser ke depan') }),
    control(api, `down-${index}`, '↓', () => api.do('move', { from: index, to: index + 1 }), { disabled: index === state.flowers.length - 1, 'aria-label': api.t('Move back', 'Geser ke belakang') }),
    control(api, `remove-${index}`, ['Remove', 'Singkirkan'], () => api.do('remove', index))))) : null)),
    live(label(api, statuses[state.status]))
  ];
}

export const flowerShop = gameDefinition({
  id: 'flower-shop', titleKey: ['Flower Shop', 'Toko Bunga'], blurb: ['Wrap a bouquet to keep or give.', 'Bungkus buket untuk disimpan atau diberikan.'], scene: 0,
  instructions: ['Pick flowers, arrange their order, and add paper and ribbon. Finish a sample order or save your own bouquet as a PNG.', 'Pilih bunga, atur urutannya, lalu tambahkan kertas dan pita. Selesaikan pesanan contoh atau simpan buketmu sebagai PNG.'],
  init: () => createBouquet(), restore: createBouquet, act: bouquetAction, view,
  reset: state => createBouquet({ completed: state.completed }),
  earned: state => state.completed.length > 0, score: state => state.completed.length,
  changed(api, next, previous) { if (next.completed.length > previous.completed.length) api.note(74, { duration: 0.27 }); }
});
