import { el } from '../core/dom.js';
import { scenes, scenicArt } from './art.js';
import { gameDefinition } from './session.js';
import { board, choice, control, heading, idsOnly, integer, label, live, numericKeys, select, shuffled, side, split, toolbar } from './util.js';

const sizes = [{ id: '12', columns: 4, rows: 3 }, { id: '24', columns: 6, rows: 4 }, { id: '48', columns: 8, rows: 6 }];
const keys = scenes.flatMap((_, index) => sizes.map(size => `${index}-${size.id}`));
const notices = {
  pick: ['Pick a piece, then choose its square.', 'Pilih keping, lalu pilih petaknya.'],
  wrong: ['That piece fits somewhere else.', 'Keping itu cocok di tempat lain.'],
  snap: ['Piece in place.', 'Keping sudah pas.'],
  solved: ['The picture is complete.', 'Gambarnya sudah utuh.']
};

function sizeFor(id) {
  return sizes.find(size => size.id === id) ?? sizes[0];
}

export function createJigsaw(seed = 1, raw) {
  const scene = integer(raw?.scene, 0, scenes.length - 1);
  const pieces = Object.fromEntries(keys.flatMap(key => {
    const size = sizeFor(key.split('-')[1]);
    const validated = idsOnly(raw?.boards?.[key], numericKeys(size.columns * size.rows));
    return validated.length ? [[key, validated]] : [];
  }));
  const size = sizeFor(raw?.size);
  const placed = pieces[`${scene}-${size.id}`] ?? [];
  return {
    scene, size: size.id, seed, boards: pieces, placed,
    completed: idsOnly(raw?.completed, keys), status: placed.length === size.columns * size.rows ? 'solved' : 'pick'
  };
}

export function jigsawAction(state, action, payload) {
  if (action === 'scene' && Number.isInteger(payload) && scenes[payload]) return createJigsaw(state.seed, { ...state, scene: payload });
  if (action === 'size' && sizes.some(size => size.id === payload)) return createJigsaw(state.seed, { ...state, size: payload });
  const key = `${state.scene}-${state.size}`;
  if (action === 'clear') return createJigsaw(state.seed, { ...state, boards: { ...state.boards, [key]: [] } });
  if (action !== 'place' || !Number.isInteger(payload?.piece) || !Number.isInteger(payload?.cell)) return state;
  const size = sizeFor(state.size);
  const max = size.columns * size.rows;
  if (payload.piece < 0 || payload.piece >= max || state.placed.includes(payload.piece)) return state;
  if (payload.piece !== payload.cell) return { ...state, status: 'wrong' };
  const placed = [...state.placed, payload.piece];
  const solved = placed.length === max;
  return {
    ...state, placed, status: solved ? 'solved' : 'snap', boards: { ...state.boards, [key]: placed },
    completed: solved ? [...new Set([...state.completed, key])] : state.completed
  };
}

function cut(scene, index, columns, rows) {
  const width = 480 / columns;
  const height = 320 / rows;
  return scenicArt(scene, `${(index % columns) * width} ${Math.floor(index / columns) * height} ${width} ${height}`);
}

function view(api, state) {
  const { columns, rows } = sizeFor(state.size);
  const count = columns * rows;
  const placed = new Set(state.placed);
  const pieces = shuffled(numericKeys(count), state.seed + 701 * state.scene + count).filter(index => !placed.has(index));
  const picked = api.viewState.piece;
  const hint = api.viewState.hint && pieces.includes(picked);
  const scene = state.scene;
  const status = state.placed.length === count ? 'solved' : state.status;
  function place(cell, piece) {
    if (!Number.isInteger(piece)) return;
    if (cell === piece) {
      api.viewState.hint = false;
      api.viewState.piece = undefined;
    }
    api.do('place', { cell, piece });
  }
  return [
    toolbar(select(api, 'picture', ['Picture', 'Gambar'], scenes.map((scene, index) => [index, scene.title]), state.scene, value => {
      api.viewState.piece = undefined; api.viewState.hint = false; api.do('scene', Number(value));
    }), select(api, 'pieces', ['Pieces', 'Keping'], sizes.map(size => [size.id, size.id]), state.size, value => {
      api.viewState.piece = undefined; api.viewState.hint = false; api.do('size', value);
    }), control(api, 'jigsaw-hint', ['Show fit', 'Tunjukkan posisi'], () => {
      if (!pieces.includes(picked)) api.viewState.piece = pieces[0];
      api.viewState.hint = !api.viewState.hint;
      api.redraw();
    }, { disabled: !pieces.length, 'aria-pressed': String(Boolean(hint)) }),
    control(api, 'reference', ['Reference', 'Acuan'], () => { api.viewState.reference = !api.viewState.reference; api.redraw(); },
      { 'aria-pressed': String(Boolean(api.viewState.reference)) })),
    split(
      el('div', { className: 'jigsaw-table' },
        board(api, { count, columns, prefix: 'puzzle', label: ['Puzzle board', 'Papan teka-teki'], className: 'jigsaw-grid',
          cells(index, attrs) {
            const filled = placed.has(index);
            return control(api, `puzzle-${index}`, filled ? cut(scene, index, columns, rows) : el('span', { className: 'game-cell-index' }, String(index + 1)),
              () => place(index, picked), { ...attrs, 'data-filled': String(filled), 'data-hint': String(hint && picked === index),
                'aria-label': api.t(`Square ${index + 1}${filled ? ', filled' : ''}${hint && picked === index ? ', correct fit' : ''}`,
                  `Petak ${index + 1}${filled ? ', terisi' : ''}${hint && picked === index ? ', posisi yang pas' : ''}`),
                ondragover: event => { if (event.dataTransfer.types.includes('text/puzzle-piece')) event.preventDefault(); },
                ondrop(event) {
                  const piece = event.dataTransfer.getData('text/puzzle-piece');
                  if (!piece) return;
                  event.preventDefault();
                  place(index, Number(piece));
                }
              });
          } }),
        api.viewState.reference ? el('figure', { className: 'jigsaw-reference' }, scenicArt(scene), el('figcaption', {}, label(api, scenes[scene].title))) : null),
      side(heading(api, ['Piece tray', 'Nampan keping']),
        el('div', { className: 'jigsaw-tray' }, pieces.map((piece, index) => control(api, `piece-${piece}`, cut(scene, piece, columns, rows), () => {
          api.viewState.piece = piece;
          api.viewState.hint = false;
          api.redraw();
        }, { draggable: 'true', 'aria-pressed': String(picked === piece), 'aria-label': api.t(`Loose piece ${index + 1}`, `Keping lepas ${index + 1}`),
          ondragstart(event) { event.dataTransfer.setData('text/puzzle-piece', String(piece)); }
        }))),
        el('p', {}, api.t(`${state.placed.length}/${count} pieces placed`, `${state.placed.length}/${count} keping terpasang`)),
        status === 'solved' ? control(api, 'next-picture', ['Next picture', 'Gambar berikutnya'], () => api.do('scene', (scene + 1) % scenes.length)) : null)),
    live(label(api, notices[status]))
  ];
}

export const jigsaw = gameDefinition({
  id: 'jigsaw', titleKey: ['Jigsaw', 'Teka-teki Gambar'], blurb: ['Fit illustrated pieces back together.', 'Satukan kembali keping ilustrasi.'], scene: 2,
  instructions: ['Pick a piece and its square, or drag the piece onto the board. Use the reference or Show fit whenever you like.', 'Pilih keping lalu petaknya, atau seret keping ke papan. Gunakan acuan atau Tunjukkan posisi kapan saja.'],
  init: createJigsaw, restore: (raw, seed) => createJigsaw(seed, raw), act: jigsawAction, view,
  reset: state => jigsawAction(state, 'clear'), earned: state => state.completed.length > 0, score: state => state.completed.length,
  changed(api, next, previous) { if (next.placed.length > previous.placed.length) api.note(next.status === 'solved' ? 79 : 67, { duration: 0.15 }); }
});
