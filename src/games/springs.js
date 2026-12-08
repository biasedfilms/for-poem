import { el } from '../core/dom.js';
import { objectArt, scenicArt } from './art.js';
import { gameDefinition } from './session.js';
import { board, choice, control, entries, heading, integer, label, live, select, side, split, toolbar } from './util.js';

const layouts = [
  { copy: ['Cedar bath', 'Pemandian aras'], columns: 4, cells: 12, water: [4, 5, 6, 8, 9, 10] },
  { copy: ['Stone pool', 'Kolam batu'], columns: 5, cells: 15, water: [1, 2, 3, 6, 7, 8, 11, 12, 13] },
  { copy: ['Open-air spring', 'Mata air terbuka'], columns: 6, cells: 18, water: [2, 3, 7, 8, 9, 10, 14, 15] }
];
const items = {
  towels: [['Folded towels', 'Handuk lipat'], '#e5c4b9', false],
  oranges: [['Floating oranges', 'Jeruk mengapung'], '#b99863', true],
  stool: [['Wooden stool', 'Bangku kayu'], '#ad8d6e', false],
  lantern: [['Lantern', 'Lentera'], '#e4b770', false],
  fern: [['Fern', 'Pakis'], '#8f9c80', false],
  basket: [['Basket', 'Keranjang'], '#ae8e67', false],
  mat: [['Woven mat', 'Tikar anyam'], '#a88d94', false],
  robe: [['Bathrobe', 'Jubah mandi'], '#bb9bab', false],
  duck: [['Floating bird', 'Mainan burung apung'], '#d9b983', true],
  petals: [['Floating petals', 'Kelopak mengapung'], '#d4969f', true],
  scoop: [['Bath scoop', 'Gayung'], '#ba8e69', false],
  screen: [['Privacy screen', 'Sekat'], '#b39c81', false]
};
const temperatures = [
  ['cool', ['Cool', 'Sejuk']], ['warm', ['Warm', 'Hangat']], ['toasty', ['Toasty', 'Lebih hangat']]
];

function validCell(layout, key) {
  return Number.isInteger(key) && key >= 0 && key < layouts[layout].cells;
}

export function createSprings(raw) {
  return {
    layout: integer(raw?.layout, 0, 2),
    cells: layouts.map((layout, index) => Object.fromEntries(entries(raw?.cells?.[index]).filter(([cell, id]) =>
      /^\d+$/.test(cell) && validCell(index, Number(cell)) && Object.hasOwn(items, id) && layout.water.includes(Number(cell)) === items[id][2]))),
    temperatures: layouts.map((_, id) => choice(raw?.temperatures?.[id], temperatures.map(([key]) => key), 'warm')),
    undo: null,
    notice: 'idle'
  };
}

export function springComfort(state) {
  const objects = Object.values(state.cells[state.layout]);
  return {
    towels: objects.includes('towels'),
    float: objects.some(id => items[id][2]),
    warmth: state.temperatures[state.layout] === 'warm'
  };
}

export function springsAction(state, action, payload = {}) {
  if (action === 'layout' && Number.isInteger(payload) && layouts[payload]) return { ...state, layout: payload, notice: 'idle' };
  if (action === 'undo') return state.undo ? { ...state.undo, undo: null } : state;
  const last = { ...state, undo: null };
  const replace = (key, value) => ({ ...state, [key]: state[key].map((entry, index) => index === state.layout ? value : entry), undo: last, notice: 'saved' });
  if (action === 'temperature' && temperatures.some(([id]) => id === payload)) return replace('temperatures', payload);
  if (action === 'clear') return replace('cells', {});
  const { cell, item, from } = payload;
  if (!validCell(state.layout, cell)) return state;
  const cells = { ...state.cells[state.layout] };
  const water = layouts[state.layout].water.includes(cell);
  if (action === 'remove' && cells[cell]) {
    delete cells[cell];
  } else if (['move', 'place'].includes(action)) {
    const id = action === 'move' ? cells[from] : item;
    if (!Object.hasOwn(items, id)) return state;
    if (cells[cell] || water !== items[id][2]) return { ...state, notice: water ? 'water' : 'deck' };
    if (action === 'move') delete cells[from];
    cells[cell] = id;
  } else {
    return state;
  }
  return replace('cells', cells);
}

const notices = {
  idle: ['Take your time arranging the bath.', 'Tata pemandian sesukamu.'],
  saved: ['Bath arrangement saved.', 'Tata letak pemandian disimpan.'],
  water: ['This square is water. Choose a floating object or another square.', 'Petak ini berisi air. Pilih benda apung atau petak lain.'],
  deck: ['This square is dry. Floating items go in the water.', 'Petak ini kering. Benda apung diletakkan di air.']
};

function view(api, state) {
  const layout = layouts[state.layout];
  const cells = state.cells[state.layout];
  const cell = Math.min(api.viewState.cell ?? 0, layout.cells - 1);
  const chosen = api.viewState.item ?? 'towels';
  const comfort = springComfort(state);
  const allReady = Object.values(comfort).every(Boolean);
  return [
    toolbar(select(api, 'spring-layout', ['Bath', 'Pemandian'], layouts.map((layout, index) => [index, layout.copy]), state.layout, value => {
      api.viewState.cell = 0;
      api.viewState.from = null;
      api.do('layout', Number(value));
    }), select(api, 'temperature', ['Water feel', 'Rasa air'], temperatures, state.temperatures[state.layout], value => api.do('temperature', value))),
    split(el('div', { className: 'springs-map' }, scenicArt(5), board(api, {
      count: layout.cells, columns: layout.columns, prefix: 'spring', label: ['Bath layout', 'Tata letak pemandian'], className: 'spring-grid',
      cells(index, attrs) {
        const inWater = layout.water.includes(index);
        const id = cells[index];
        return control(api, `spring-${index}`, id ? objectArt(id, items[id][1]) : el('span', { className: 'game-cell-index' }, String(index + 1)), () => {
          api.viewState.cell = index;
          if (Number.isInteger(api.viewState.from)) {
            const from = api.viewState.from;
            api.viewState.from = null;
            api.do('move', { from, cell: index });
          } else api.redraw();
        }, { ...attrs, 'data-water': String(inWater), 'aria-pressed': String(cell === index),
          'aria-label': `${index + 1}. ${inWater ? api.t('Water', 'Air') : api.t('Deck', 'Pelataran')}. ${id ? label(api, items[id][0]) : ''}`,
          draggable: id ? 'true' : null,
          ondragstart(event) { event.dataTransfer.setData('text/bath-square', String(index)); },
          ondragover(event) { if (event.dataTransfer.types.includes('text/bath-square')) event.preventDefault(); },
          ondrop(event) {
            const source = event.dataTransfer.getData('text/bath-square');
            if (!source) return;
            event.preventDefault();
            api.viewState.cell = index;
            api.do('move', { from: Number(source), cell: index });
          }
        });
      } })),
    side(
      heading(api, ['Bath comforts', 'Kenyamanan pemandian']),
      el('ul', { className: 'game-checklist' },
        el('li', { 'data-ready': String(comfort.towels) }, api.t('Towels within reach', 'Handuk mudah dijangkau')),
        el('li', { 'data-ready': String(comfort.float) }, api.t('Something floating', 'Benda apung')),
        el('li', { 'data-ready': String(comfort.warmth) }, api.t('Comfortably warm water', 'Air hangat yang nyaman'))),
      select(api, 'bath-item', ['Object', 'Benda'], Object.entries(items).map(([id, item]) => [id, item[0]]), chosen, value => { api.viewState.item = value; }),
      toolbar(control(api, 'place', ['Place', 'Taruh'], () => api.do('place', { item: api.viewState.item ?? 'towels', cell })),
        control(api, 'move', ['Move', 'Pindahkan'], () => { api.viewState.from = cell; api.redraw(); }, { disabled: !cells[cell] }),
        control(api, 'remove', ['Remove', 'Singkirkan'], () => api.do('remove', { cell }), { disabled: !cells[cell] }),
        control(api, 'undo', ['Undo', 'Urung'], () => api.do('undo'), { disabled: !state.undo }),
        control(api, 'clear', ['Clear bath', 'Kosongkan pemandian'], () => {
          if (globalThis.confirm(api.t('Clear the objects from this bath?', 'Singkirkan benda dari pemandian ini?'))) api.do('clear');
        })),
      live(Number.isInteger(api.viewState.from) ? api.t('Choose a destination square.', 'Pilih petak tujuan.')
        : allReady ? api.t('The spring is ready for a quiet soak.', 'Pemandian siap untuk berendam.') : label(api, notices[state.notice]))))
  ];
}

export const springs = gameDefinition({
  id: 'hot-springs', titleKey: ['Hot Springs', 'Pemandian Air Hangat'], blurb: ['Make room for a quiet soak.', 'Siapkan tempat untuk berendam.'], scene: 5,
  instructions: ['Choose a bath, set the water feel, and arrange towels and floating objects. There is no timer.', 'Pilih pemandian, atur rasa air, lalu tata handuk dan benda apung. Tanpa batas waktu.'],
  init: () => createSprings(), restore: createSprings, act: springsAction, view,
  snapshot(state) { const { undo, ...save } = state; void undo; return save; },
  earned: state => Object.values(springComfort(state)).every(Boolean)
});
