import { el } from '../core/dom.js';
import { capyArt, flowerMark, objectArt } from './art.js';
import { gameDefinition } from './session.js';
import { board, choice, control, heading, idsOnly, integer, label, live, numericKeys, select, side, split, toolbar } from './util.js';

const columns = 6;
const rows = 4;
const scenes = [
  { name: ['Willow bend', 'Kelokan dedalu'], scene: 0, start: 12, exit: 11, tool: 13, decoy: 18, gate: 9,
    rocks: [0, 5, 15, 16, 17, 21, 22, 23],
    clue: ['Put the loose plank back in the crossing, then light the lantern by the bridge.', 'Pasang papan yang lepas kembali ke titian, lalu nyalakan lentera di dekat jembatan.'],
    first: ['Loose plank', 'Papan lepas'], wrong: ['Wet leaf', 'Daun basah'], second: ['Bridge lantern', 'Lentera jembatan'], finish: ['North gate', 'Gerbang utara'], icon: 'low-table', wrongIcon: 'fern', gateIcon: 'lantern' },
  { name: ['Orchard lane', 'Jalur kebun buah'], scene: 3, start: 23, exit: 6, tool: 16, decoy: 20, gate: 8,
    rocks: [0, 1, 2, 11, 12, 13, 14, 18, 19],
    clue: ['Make a step by the apple crate. Set the serving basket under the orchard bell.', 'Buat pijakan di dekat peti apel. Taruh keranjang saji di bawah lonceng kebun.'],
    first: ['Apple crate', 'Peti apel'], wrong: ['Stone pot', 'Pot batu'], second: ['Orchard bell', 'Lonceng kebun'], finish: ['Orchard wicket', 'Pintu kebun'], icon: 'chest', wrongIcon: 'vase', gateIcon: 'basket' },
  { name: ['Blue-hour station', 'Stasiun senja'], scene: 2, start: 0, exit: 23, tool: 7, decoy: 4, gate: 15,
    rocks: [5, 9, 10, 11, 12, 18, 19, 20],
    clue: ['Open the shutter beside the platform. Turn the station clock to its marked hour.', 'Buka penutup jendela di dekat peron. Putar jam stasiun ke jam yang ditandai.'],
    first: ['Platform shutter', 'Penutup jendela peron'], wrong: ['Floor mat', 'Keset'], second: ['Station clock', 'Jam stasiun'], finish: ['Last station gate', 'Gerbang stasiun terakhir'], icon: 'screen', wrongIcon: 'rug', gateIcon: 'clock' }
];
const cells = numericKeys(columns * rows);
const directions = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const notices = {
  explore: ['Walk to an object, then use it.', 'Dekati benda, lalu gunakan.'],
  blocked: ['That way is covered. Find another path.', 'Jalur itu tertutup. Cari jalan lain.'],
  first: ['One repair done. Look for the next marked spot.', 'Satu perbaikan selesai. Cari tempat bertanda berikutnya.'],
  second: ['The way out is open.', 'Jalan keluar sudah terbuka.'],
  wrong: ['That stays where it is. Read the clue for a lead.', 'Biarkan benda itu di tempatnya. Baca petunjuk untuk mencari arah.'],
  needFirst: ['Check the first clue before using this.', 'Cek petunjuk pertama sebelum menggunakan ini.'],
  needSecond: ['There’s still something to put right nearby.', 'Masih ada yang perlu dibereskan di dekat sini.'],
  done: ['You found the way through.', 'Kamu menemukan jalan keluar.']
};

export function createAdventure(raw) {
  const level = integer(raw?.level, 0, scenes.length - 1);
  const scene = scenes[level];
  const position = choice(raw?.position, cells.filter(cell => !scene.rocks.includes(cell)), scene.start);
  return {
    level, position,
    fixed: raw?.fixed === true,
    opened: raw?.fixed === true && raw?.opened === true,
    done: raw?.fixed === true && raw?.opened === true && raw?.done === true && position === scene.exit,
    completed: idsOnly(raw?.completed, numericKeys(scenes.length)), status: choice(raw?.status, Object.keys(notices))
  };
}

export function adventureAction(state, action, value) {
  if (action === 'level' && Number.isInteger(value) && scenes[value]) return createAdventure({ level: value, completed: state.completed });
  if (action === 'reset-level') return createAdventure({ level: state.level, completed: state.completed });
  if (state.done) return state;
  const scene = scenes[state.level];
  if (Object.hasOwn(directions, action) || action === 'walk') {
    let x = state.position % columns;
    let y = Math.floor(state.position / columns);
    if (action === 'walk') {
      if (!cells.includes(value)) return state;
      const targetX = value % columns;
      const targetY = Math.floor(value / columns);
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 1) return { ...state, status: 'blocked' };
      x = targetX; y = targetY;
    } else {
      const [dx, dy] = directions[action];
      x += dx; y += dy;
    }
    if (x < 0 || x >= columns || y < 0 || y >= rows) return { ...state, status: 'blocked' };
    const position = y * columns + x;
    if (scene.rocks.includes(position)) return { ...state, status: 'blocked' };
    return { ...state, position, status: 'explore' };
  }
  if (action !== 'use') return state;
  if (state.position === scene.tool) return { ...state, fixed: true, status: 'first' };
  if (state.position === scene.gate) return state.fixed ? { ...state, opened: true, status: 'second' } : { ...state, status: 'needFirst' };
  if (state.position === scene.exit) return state.opened ? { ...state, done: true, completed: [...new Set([...state.completed, state.level])], status: 'done' } : { ...state, status: 'needSecond' };
  if (state.position === scene.decoy) return { ...state, status: 'wrong' };
  return { ...state, status: 'explore' };
}

function view(api, state) {
  const scene = scenes[state.level];
  const current = position => position === state.position;
  const directionControls = [['up', '↑', ['Walk up', 'Jalan ke atas']], ['left', '←', ['Walk left', 'Jalan ke kiri']], ['down', '↓', ['Walk down', 'Jalan ke bawah']], ['right', '→', ['Walk right', 'Jalan ke kanan']]];
  return [
    toolbar(select(api, 'adventure-level', ['Map', 'Peta'], scenes.map((scene, index) => [index, scene.name]), state.level, value => {
      api.viewState.hint = false;
      api.do('level', Number(value));
    })),
    split(
      board(api, { count: cells.length, columns, prefix: 'map', label: scene.name,
        arrowNavigation: false, className: `adventure-map adventure-${scene.scene}`,
        cells(position, attrs) {
          const rock = scene.rocks.includes(position);
          const object = position === scene.tool ? [scene.first, scene.icon] : position === scene.decoy ? [scene.wrong, scene.wrongIcon] : position === scene.gate ? [scene.second, scene.gateIcon] : position === scene.exit ? [scene.finish, 'screen'] : null;
          const art = current(position) ? capyArt() : rock ? flowerMark('marigold', 32) : object ? objectArt(object[1]) : null;
          const location = api.t(`Row ${Math.floor(position / columns) + 1}, column ${position % columns + 1}`, `Baris ${Math.floor(position / columns) + 1}, kolom ${position % columns + 1}`);
          const nick = object ? label(api, object[0]) : rock ? api.t('Brush', 'Semak') : api.t('Path', 'Jalan');
          return control(api, `map-${position}`, art ?? el('span', { className: 'game-cell-index' }, '·'), () =>
            api.do(current(position) ? 'use' : 'walk', position), { ...attrs, 'aria-current': current(position) ? 'location' : null,
            'data-rock': String(rock), 'data-site': object ? String(object[1]) : null,
            'aria-label': `${location}. ${nick}${current(position) ? api.t('. You are here.', '. Kamu di sini.') : ''}` });
        } }),
      side(
        heading(api, scene.name),
        toolbar(directionControls.map(([id, symbol, copy]) => control(api, `dir-${id}`, symbol, () => api.do(id), { 'aria-label': label(api, copy), disabled: state.done })),
          control(api, 'use', ['Use', 'Gunakan'], () => api.do('use'), { disabled: state.done })),
        el('ul', { className: 'game-checklist' },
          el('li', { 'data-ready': String(state.fixed) }, label(api, scene.first)),
          el('li', { 'data-ready': String(state.opened) }, label(api, scene.second)),
          el('li', { 'data-ready': String(state.done) }, label(api, scene.finish))),
        toolbar(control(api, 'adventure-hint', ['Hint', 'Petunjuk'], () => {
          api.viewState.hint = !api.viewState.hint;
          api.redraw();
        }, { 'aria-expanded': String(Boolean(api.viewState.hint)) }),
        control(api, 'reset-level', ['Back to the start', 'Kembali ke awal'], () => api.do('reset-level'))),
        api.viewState.hint ? el('p', {}, label(api, scene.clue)) : null,
        state.done && state.level < scenes.length - 1 ? control(api, 'next-map', ['Next map', 'Peta berikutnya'], () => api.do('level', state.level + 1)) : null)),
    live(label(api, notices[state.status]))
  ];
}

export const adventure = gameDefinition({
  id: 'adventure', titleKey: ['Pocket Adventure', 'Petualangan Saku'], blurb: ['Follow small trails and put things right.', 'Susuri jalur kecil dan benahi yang terlewat.'], scene: 3,
  instructions: ['Walk with arrow keys or the direction buttons. At a marked square, press E or Use. Read a hint if you lose the trail.', 'Jalan dengan tombol panah. Di petak bertanda, tekan E atau Gunakan. Baca petunjuk jika kehilangan arah.'],
  init: () => createAdventure(), restore: createAdventure, act: adventureAction, view,
  reset: state => createAdventure({ level: state.level, completed: state.completed }),
  earned: state => state.completed.length === scenes.length, score: state => state.completed.length,
  changed(api, next, previous) { if (next.done && !previous.done) api.note(79, { duration: 0.32 }); },
  key(event, api) {
    const action = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyE: 'use' }[event.code];
    if (!action) return false;
    if (event.type === 'keydown') api.do(action);
    return true;
  }
});
