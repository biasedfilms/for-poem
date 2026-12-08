import { el } from '../core/dom.js';
import { circle, illustration, oval, path, rect, svg } from './art.js';
import { gameDefinition } from './session.js';
import { bound, choice, control, integer, label, live, number, seeded, select, side, split, toolbar } from './util.js';

const tiers = [
  [['Gooseberry', 'Gooseberry'], '#a7aa6d', 9], [['Plum', 'Prem'], '#a686a1', 13], [['Lime', 'Jeruk nipis'], '#87a36d', 17],
  [['Peach', 'Persik'], '#dc9a83', 21], [['Pomegranate', 'Delima'], '#bf7886', 25], [['Pear', 'Pir'], '#c5b973', 29],
  [['Pomelo', 'Jeruk bali'], '#a4ae7d', 34], [['Melon', 'Melon'], '#c9956f', 39]
];
const width = 300;
const floor = 228;
const maxObjects = 28;
const gravity = 460;
const spawn = 24;
const areaLeft = 16;
const areaRight = width - areaLeft;

const radius = tier => tiers[tier][2];

function nextTier(seed, index) {
  return index < 2 ? 0 : Math.floor(seeded(seed, index) * 3);
}

function parseFruit(raw, index) {
  const tier = integer(raw?.tier, 0, tiers.length - 1);
  const r = radius(tier);
  return { id: integer(raw?.id, 1, 2000000, index + 1), tier, x: number(raw?.x, areaLeft + r, areaRight - r, width / 2),
    y: number(raw?.y, -45, floor - r, floor - r), vy: number(raw?.vy, 0, 360) };
}

export function createMerge(seed = 1, raw) {
  const objects = Array.isArray(raw?.objects) ? raw.objects.slice(0, maxObjects).map(parseFruit) : [];
  const unique = [...new Map(objects.map(item => [item.id, item])).values()];
  const drops = integer(raw?.drops, 0, 1000000);
  return {
    seed, drops, x: number(raw?.x, areaLeft, areaRight, width / 2), objects: unique,
    falling: raw?.falling && typeof raw.falling === 'object' && unique.length < maxObjects ? parseFruit(raw.falling, drops) : null,
    points: integer(raw?.points, 0, 1000000), maxTier: integer(raw?.maxTier, 0, tiers.length - 1),
    practice: raw?.practice === true, phase: choice(raw?.phase, ['ready', 'over', 'won'])
  };
}

export function mergeAction(state, action, value) {
  if (action === 'practice') return createMerge(state.seed, { practice: value === true });
  if (action === 'restart') return createMerge(state.seed, { practice: state.practice });
  const next = nextTier(state.seed, state.drops);
  if (action === 'aim' && typeof value === 'number' && Number.isFinite(value)) return {
    ...state, x: bound(value, areaLeft + radius(next), areaRight - radius(next))
  };
  if (action !== 'drop' || state.falling || state.phase !== 'ready') return state;
  const r = radius(next);
  const falling = {
    id: state.drops + 1, x: bound(state.x, areaLeft + r, areaRight - r), y: spawn, tier: next, vy: 0
  };
  return { ...state, falling, drops: Math.min(1000000, state.drops + 1) };
}

function surface(placed, dropping) {
  const cell = 40;
  const r = radius(dropping.tier);
  const buckets = new Map();
  for (const item of placed) {
    const index = Math.floor(item.x / cell);
    const objects = buckets.get(index) ?? [];
    objects.push(item);
    buckets.set(index, objects);
  }
  const first = Math.floor((dropping.x - r - radius(7)) / cell);
  const last = Math.floor((dropping.x + r + radius(7)) / cell);
  let stop = floor - r;
  let target = null;
  for (let index = first; index <= last; index++) {
    for (const item of buckets.get(index) ?? []) {
      const dx = item.x - dropping.x;
      const range = r + radius(item.tier);
      if (Math.abs(dx) >= range) continue;
      const top = item.y - Math.sqrt(range ** 2 - dx ** 2);
      if (top < stop) { stop = top; target = item; }
    }
  }
  return { stop, target };
}

export function mergeTick(state, dt) {
  if (!state.falling) return state;
  const { falling } = state;
  const vy = Math.min(360, falling.vy + gravity * dt);
  const y = falling.y + vy * dt;
  const { stop, target } = surface(state.objects, falling);
  if (y < stop) return { ...state, falling: { ...falling, y, vy } };
  if (target?.tier === falling.tier && falling.tier < tiers.length - 1) {
    const tier = falling.tier + 1;
    const r = radius(tier);
    const maxTier = Math.max(state.maxTier, tier);
    return {
      ...state, objects: state.objects.filter(item => item.id !== target.id),
      falling: { ...falling, tier, x: bound((target.x + falling.x) / 2, areaLeft + r, areaRight - r), y: Math.max(-40, stop - 1), vy: 0 },
      maxTier, points: Math.min(1000000, state.points + tier * 10)
    };
  }
  const full = stop - radius(falling.tier) < spawn || state.objects.length + 1 >= maxObjects;
  const objects = state.practice && full ? [...state.objects.slice(1), { ...falling, y: stop, vy: 0 }].filter(item => item.y > spawn) :
    [...state.objects, { ...falling, y: stop, vy: 0 }];
  const phase = state.practice ? 'ready' : state.maxTier === tiers.length - 1 ? 'won' : full ? 'over' : 'ready';
  return { ...state, phase, falling: null, objects };
}

function fruitBoard() {
  return illustration('0 0 300 244', rect(0, 0, 300, 244, '#f0deca'), rect(areaLeft, 38, width - 2 * areaLeft, 192, '#f5e8d5', 12, '#a9806a'),
    path('M15 43H285M20 227H281', 'none', '#a9806a', 2), path('M33 64H266', 'none', '#d5b59b', 1));
}

function token(tier) {
  const r = radius(tier);
  return svg('g', {}, circle(0, 0, r, tiers[tier][1], '#785b4c'),
    oval(-r * 0.32, -r * 0.22, r * 0.16, r * 0.24, '#fff2ca'),
    path(`M0 ${-r + 2}Q7 ${-r - 7} 10 ${-r + 1}Q6 ${-r + 4} 0 ${-r + 2}Z`, '#7a936a', '#5d7154', 1));
}

function view(api, state) {
  const field = fruitBoard();
  const solids = svg('g');
  const moving = svg('g');
  field.append(solids, moving);
  const aim = el('input', { type: 'range', min: areaLeft + 9, max: areaRight - 9, step: 1, value: state.x,
    'data-game-control': 'aim', oninput: event => api.do('aim', Number(event.target.value)) });
  field.addEventListener('pointerdown', event => {
    const rect = field.getBoundingClientRect();
    api.do('aim', (event.clientX - rect.left) / rect.width * width);
  });
  const phase = state.phase;
  const drop = control(api, 'drop', ['Drop', 'Lepaskan'], () => api.do('drop'), { disabled: phase !== 'ready' || Boolean(state.falling) });
  const status = live('');
  let displayed = null;
  let lastTier = null;
  let graphic = null;
  return {
    node: [
      toolbar(select(api, 'merge-mode', ['Mode', 'Mode'], [[false, ['Tray', 'Nampan']], [true, ['Practice', 'Latihan']]], state.practice, value => api.do('practice', value === 'true'))),
      split(el('div', { className: 'merge-board' }, field, el('label', { className: 'game-field' }, api.t('Aim', 'Arah'), aim)),
        side(toolbar(control(api, 'aim-left', ['Left', 'Kiri'], () => api.do('aim', api.state.x - 15)),
          control(api, 'aim-right', ['Right', 'Kanan'], () => api.do('aim', api.state.x + 15)), drop),
        el('p', {}, api.t(`Points ${state.points}`, `Poin ${state.points}`)),
        el('p', {}, api.t(`Next: ${tiers[nextTier(state.seed, state.drops)][0][0]}`, `Berikutnya: ${tiers[nextTier(state.seed, state.drops)][0][1]}`)),
        phase !== 'ready' ? control(api, 'tray-restart', ['Empty tray and play', 'Kosongkan nampan dan main lagi'], () => api.do('restart')) : null,
        status,
        el('ol', { className: 'merge-tiers' }, tiers.map(([copy], tier) => el('li', { 'data-ready': String(tier <= state.maxTier) }, label(api, copy))))))
    ],
    paint(current) {
      if (displayed !== current.objects) {
        displayed = current.objects;
        solids.replaceChildren(...current.objects.map(item => {
          const shape = token(item.tier);
          shape.setAttribute('transform', `translate(${item.x} ${item.y})`);
          return shape;
        }));
      }
      const falling = current.falling;
      const ghostTier = phase !== 'ready' ? null : falling?.tier ?? nextTier(current.seed, current.drops);
      if (ghostTier !== lastTier) {
        lastTier = ghostTier;
        graphic = ghostTier === null ? null : token(ghostTier);
        moving.replaceChildren(...(graphic ? [graphic] : []));
      }
      graphic?.setAttribute('transform', `translate(${falling?.x ?? current.x} ${falling?.y ?? spawn})`);
      graphic?.setAttribute('opacity', falling ? '1' : '.62');
      aim.value = String(Math.round(current.x));
      drop.disabled = current.phase !== 'ready' || Boolean(falling);
      const message = current.phase === 'won' ? api.t('You made a melon.', 'Kamu berhasil membuat melon.') :
        current.phase === 'over' ? api.t('The tray is full.', 'Nampannya penuh.') : api.t('Bring equal fruits together.', 'Satukan buah yang sama.');
      if (status.textContent !== message) status.textContent = message;
    }
  };
}

export const merge = gameDefinition({
  id: 'merge', titleKey: ['Orchard Tray', 'Nampan Buah'], blurb: ['Drop matching fruit and watch it grow.', 'Jatuhkan buah yang sama dan lihat ukurannya bertambah.'], scene: 3,
  instructions: ['Aim with the slider or the left and right arrows. Press Space or Drop. Equal fruit becomes one larger fruit. Practice keeps the tray playable when it fills.', 'Atur arah dengan penggeser atau panah kiri dan kanan. Tekan Spasi atau Lepaskan. Buah yang sama bergabung menjadi buah lebih besar. Mode Latihan tetap berjalan saat nampan penuh.'],
  init: createMerge, restore: (raw, seed) => createMerge(seed, raw), act: mergeAction, tick: mergeTick, running: state => Boolean(state.falling), view,
  reset: (state, seed) => createMerge(seed, { practice: state.practice }),
  earned: state => state.maxTier > 1 && !state.practice, score: state => state.practice ? 0 : state.points,
  redraw: (old, state, action) => action === 'tick' ? old.points !== state.points || old.phase !== state.phase : action !== 'aim',
  changed(api, next, previous) { if (next.points > previous.points) api.note(65 + next.maxTier * 2, { duration: 0.24 }); },
  key(event, api) {
    const action = { ArrowLeft: -10, ArrowRight: 10, Space: 'drop' }[event.code];
    if (!action) return false;
    if (event.type === 'keydown') action === 'drop' ? api.do('drop') : api.do('aim', api.state.x + action);
    return true;
  }
});
