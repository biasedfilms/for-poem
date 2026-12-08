import { available, flowers, furniture, itemById } from './catalog.js';
import { choice, entries, integer, number } from './util.js';

export const slots = ['hat', 'bow', 'clothing', 'toy'];
export const gardenLayouts = [
  { columns: 4, count: 8, title: ['Kitchen beds', 'Bedeng dapur'] },
  { columns: 5, count: 15, title: ['Courtyard', 'Halaman dalam'] }
];
export const roomLayouts = [
  { columns: 5, count: 15, title: ['Reading nook', 'Sudut baca'] },
  { columns: 6, count: 24, title: ['Sunroom', 'Ruang kaca'] }
];
export const gardenDecor = [
  { id: 'gravel', label: ['Gravel', 'Kerikil'], ink: '#bba68a' },
  { id: 'garden-stone', label: ['Pebble', 'Batu bulat'], ink: '#9c9a8f' },
  { id: 'water-dish', label: ['Water dish', 'Mangkuk air'], ink: '#73a6ad' },
  { id: 'garden-lantern', label: ['Lantern', 'Lentera'], ink: '#d7a55b' }
];
export const walls = [['plaster', ['Warm plaster', 'Plester hangat']], ['rose', ['Rose paper', 'Kertas dinding mawar']], ['mint', ['Mint panel', 'Panel mint']], ['night', ['Blue hour', 'Biru senja']]];
export const floors = [['oak', ['Oak', 'Ek']], ['tile', ['Cream tile', 'Ubin krem']], ['woven', ['Woven mat', 'Tikar anyam']]];
const flowerIds = flowers.map(item => item.id);
const furnitureIds = furniture.map(item => item.id);
const decorIds = gardenDecor.map(item => item.id);
const maxTime = 9e12;
const growTime = 24_000;

export function normalizeOutfit(source) {
  return Object.fromEntries(entries(source).filter(([slot, id]) => slots.includes(slot) && itemById.get(id)?.category === slot));
}

export function outfitChange(source, slot, id, unlocked, sandbox) {
  const outfit = normalizeOutfit(source);
  if (!slots.includes(slot)) return outfit;
  if (id === null) { delete outfit[slot]; return outfit; }
  const item = itemById.get(id);
  if (item?.category === slot && available(item, unlocked, sandbox)) outfit[slot] = id;
  return outfit;
}

export function createGarden(source) {
  const beds = gardenLayouts.map((layout, index) => {
    const record = entries(source?.beds?.[index]).flatMap(([key, cell]) => {
      if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= layout.count) return [];
      if (decorIds.includes(cell?.decor)) return [[key, { decor: cell.decor }]];
      if (!flowerIds.includes(cell?.flower)) return [];
      const plantedAt = number(cell.plantedAt, 0, maxTime);
      return [[key, { flower: cell.flower, plantedAt, watered: Boolean(cell.watered) }]];
    });
    return Object.fromEntries(record);
  });
  const cuttings = Object.fromEntries(entries(source?.cuttings).filter(([id, count]) => flowerIds.includes(id) && Number.isInteger(count) && count > 0).map(([id, count]) => [id, integer(count, 1, 999)]));
  const arrangement = Array.isArray(source?.arrangement) ? source.arrangement.slice(0, 6).filter(id => flowerIds.includes(id) && cuttings[id] > 0) : [];
  return { layout: integer(source?.layout, 0, 1), beds, cuttings, arrangement };
}

export function growth(cell, now) {
  if (!cell?.flower) return 0;
  const elapsed = number(now, 0, maxTime) - cell.plantedAt;
  return number(Math.max(0, elapsed) / growTime + (cell.watered ? 0.4 : 0), 0, 1);
}

export function tendGarden(state, action, payload = {}) {
  if (action === 'layout' && Number.isInteger(payload.layout) && gardenLayouts[payload.layout]) {
    return { ...state, layout: payload.layout };
  }
  if (action === 'arrange') {
    if (!flowerIds.includes(payload.flower) || state.arrangement.length >= 6) return state;
    if ((state.cuttings[payload.flower] ?? 0) <= state.arrangement.filter(id => id === payload.flower).length) return state;
    return { ...state, arrangement: [...state.arrangement, payload.flower] };
  }
  if (action === 'clear-vase') return { ...state, arrangement: [] };
  if (action === 'clear-beds') return { ...state, beds: state.beds.map((bed, index) => index === state.layout ? {} : bed) };
  const { cell, flower, decor, from } = payload;
  if (!Number.isInteger(cell) || cell < 0 || cell >= gardenLayouts[state.layout].count) return state;
  const bed = { ...state.beds[state.layout] };
  const current = bed[cell];
  let cuttings = state.cuttings;
  if (action === 'plant' && !current && flowerIds.includes(flower)) {
    bed[cell] = { flower, plantedAt: number(payload.now, 0, maxTime), watered: false };
  } else if (action === 'water' && current?.flower && !current.watered) {
    bed[cell] = { ...current, watered: true };
  } else if (action === 'harvest' && current?.flower && growth(current, payload.now) >= 1) {
    cuttings = { ...cuttings, [current.flower]: integer((cuttings[current.flower] ?? 0) + 1, 1, 999) };
    delete bed[cell];
  } else if (action === 'decorate' && !current && decorIds.includes(decor)) {
    bed[cell] = { decor };
  } else if (action === 'move' && !current && Number.isInteger(from) && bed[from]?.decor) {
    bed[cell] = bed[from];
    delete bed[from];
  } else if (action === 'remove' && current) {
    delete bed[cell];
  } else {
    return state;
  }
  return { ...state, cuttings, beds: state.beds.map((record, index) => index === state.layout ? bed : record) };
}

function roomItems(source, count) {
  return Object.fromEntries(entries(source).flatMap(([key, cell]) =>
    /^(0|[1-9]\d*)$/.test(key) && Number(key) < count && furnitureIds.includes(cell?.id)
      ? [[key, { id: cell.id, rotation: integer(cell.rotation, 0, 3) }]]
      : []));
}

export function createRoom(source) {
  return {
    layout: integer(source?.layout, 0, 1),
    layouts: roomLayouts.map((layout, index) => roomItems(source?.layouts?.[index], layout.count)),
    walls: roomLayouts.map((_, index) => choice(source?.walls?.[index], walls.map(wall => wall[0]))),
    floors: roomLayouts.map((_, index) => choice(source?.floors?.[index], floors.map(floor => floor[0]))),
    undo: null
  };
}

export function editRoom(state, action, payload = {}) {
  const { cell, from, item } = payload;
  if (action === 'layout' && Number.isInteger(payload.layout) && roomLayouts[payload.layout]) {
    return { ...state, layout: payload.layout };
  }
  if (action === 'undo' && state.undo) return { ...state.undo, undo: null };
  const previous = { ...state, undo: null };
  const update = (key, value) => ({ ...state, undo: previous, [key]: state[key].map((entry, index) => index === state.layout ? value : entry) });
  if (action === 'wall' && walls.some(wall => wall[0] === item)) return update('walls', item);
  if (action === 'floor' && floors.some(floor => floor[0] === item)) return update('floors', item);
  if (action === 'reset') return update('layouts', {});
  if (!Number.isInteger(cell) || cell < 0 || cell >= roomLayouts[state.layout].count) return state;
  const cells = { ...state.layouts[state.layout] };
  if (action === 'place' && !cells[cell] && furnitureIds.includes(item)) {
    cells[cell] = { id: item, rotation: 0 };
  } else if (action === 'move' && !cells[cell] && Number.isInteger(from) && cells[from]) {
    cells[cell] = cells[from];
    delete cells[from];
  } else if (action === 'rotate' && cells[cell]) {
    cells[cell] = { ...cells[cell], rotation: (cells[cell].rotation + 1) % 4 };
  } else if (action === 'remove' && cells[cell]) {
    delete cells[cell];
  } else {
    return state;
  }
  return update('layouts', cells);
}
