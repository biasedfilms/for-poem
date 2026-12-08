import { el } from '../core/dom.js';
import { capyArt, circle, illustration, oval, path, rect, svg } from './art.js';
import { gameDefinition } from './session.js';
import { choice, control, idsOnly, integer, label, live, number, seeded, select, side, split, toolbar } from './util.js';

const themes = [
  ['orchard', ['Orchard', 'Kebun buah'], '#ebd0a6', '#8eaa7d', '#b58d62'],
  ['path', ['Rose path', 'Jalur mawar'], '#e7b9bb', '#b39ba0', '#a77777'],
  ['dusk', ['Evening ridge', 'Punggung bukit senja'], '#b9b5d0', '#8689a8', '#756b8a']
];
const notices = {
  ready: ['Choose a trail and start when ready.', 'Pilih jalur dan mulai saat siap.'],
  run: ['Jump the stumps. Duck before a low branch.', 'Lompati tunggul. Merunduk saat ada dahan rendah.'],
  over: ['That’s the end of this run. Start again whenever you like.', 'Lari kali ini selesai. Mulai lagi kapan saja.']
};
const hero = 62;
const floorY = 118;
const jumpSpeed = 265;
const gravity = 602;
const segmentLength = 90000;
const maxLaps = 100000;
const slotCount = 600;
const treatSlots = Array.from({ length: slotCount }, (_, index) => index);
const trackPosition = state => state.laps * segmentLength + state.distance;
const slot = obstacle => obstacle.id % slotCount;
const firstDistance = 210;
const slotDistance = 178;
const seedRange = 25;

export function runnerObstacle(seed, index) {
  return {
    id: index, at: firstDistance + slotDistance * index + Math.floor(seeded(seed, index * 2) * seedRange),
    type: seeded(seed, index * 2 + 1) < 0.52 ? 'stump' : 'branch'
  };
}

export function createRunner(seed = 1, raw) {
  return {
    seed, trail: integer(raw?.trail, 0, themes.length - 1), practice: raw?.practice === true,
    phase: choice(raw?.phase, Object.keys(notices)), distance: number(raw?.distance, 0, segmentLength),
    laps: integer(raw?.laps, 0, maxLaps),
    jump: number(raw?.jump, 0, 72), velocity: number(raw?.velocity, -450, jumpSpeed), duck: number(raw?.duck, 0, 0.84),
    treats: integer(raw?.treats, 0, slotCount), taken: idsOnly(raw?.taken, treatSlots).slice(-4),
    bumped: integer(raw?.bumped, -1, slotCount - 1, -1)
  };
}

export function runnerAction(state, action, value) {
  if (action === 'theme' && Number.isInteger(value) && themes[value]) return createRunner(state.seed, { practice: state.practice, trail: value });
  if (action === 'practice') return createRunner(state.seed, { practice: value === true, trail: state.trail });
  if (action === 'start') return { ...createRunner(state.seed, { practice: state.practice, trail: state.trail }), phase: 'run' };
  if (state.phase !== 'run') return state;
  if (action === 'jump' && state.jump === 0 && state.velocity <= 0) return { ...state, velocity: jumpSpeed, duck: 0 };
  if (action === 'duck' && state.jump === 0 && state.velocity <= 0) return { ...state, duck: 0.84 };
  return state;
}

export function runnerTick(state, dt) {
  if (state.phase !== 'run') return state;
  const speed = 66 + Math.min(42, trackPosition(state) / 36);
  const advanced = state.distance + speed * dt;
  const laps = Math.min(maxLaps, state.laps + Math.floor(advanced / segmentLength));
  const distance = laps === maxLaps ? Math.min(segmentLength, advanced) : advanced % segmentLength;
  const position = trackPosition({ distance, laps });
  const jump = Math.max(0, state.jump + state.velocity * dt);
  const velocity = jump > 0 ? state.velocity - gravity * dt : 0;
  const duck = Math.max(0, state.duck - dt);
  const index = Math.max(0, Math.floor((position - firstDistance - 26) / slotDistance));
  const active = [runnerObstacle(state.seed, index), runnerObstacle(state.seed, index + 1)];
  let { treats } = state;
  const activeSlots = active.map(slot);
  let bumped = activeSlots.includes(state.bumped) ? state.bumped : -1;
  let taken = state.taken.filter(id => activeSlots.includes(id));
  const bodyHeight = duck > 0 ? 15 : 32;
  for (const obstacle of active) {
    const relative = obstacle.at - position;
    const marker = slot(obstacle);
    const over = Math.abs(relative) < 15 && (obstacle.type === 'stump' ? jump < 22 : jump + bodyHeight > 29 && jump < 54);
    if (over && bumped !== marker) {
      bumped = marker;
      if (!state.practice) return { ...state, phase: 'over', distance, laps, jump, velocity, duck, bumped };
    }
    const treatNear = Math.abs(relative + 56) < 18;
    const treatHeight = obstacle.id % 2 === 0 ? 24 : 6;
    if (treatNear && jump + bodyHeight >= treatHeight && jump < treatHeight + 12 && !taken.includes(marker)) {
      taken = [...taken, marker];
      treats = Math.min(slotCount, treats + 1);
    }
  }
  return { ...state, distance, laps, jump, velocity, duck, treats, taken, bumped };
}

function view(api, state) {
  const [, , sky, hills, earth] = themes[state.trail];
  const reduced = (api.getPrefs?.() ?? api.prefs)?.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ridges = path('M0 91Q42 40 91 85Q137 49 178 81Q222 48 270 84Q315 52 360 78V119H0Z', hills, 'none');
  const field = illustration('0 0 360 151', rect(0, 0, 360, 151, sky),
    circle(265, 37, 21, '#fff0bf'), ridges, rect(0, 119, 360, 32, earth),
    path('M0 120H360M0 142H360', 'none', '#f5d6aa', 1.5));
  const paw = svg('g');
  const companion = capyArt();
  companion.setAttribute('width', '46');
  companion.setAttribute('height', '40');
  companion.setAttribute('transform', 'translate(47 0) scale(-1 1)');
  paw.append(companion);
  const timeline = [];
  for (let i = 0; i < 4; i++) {
    const stump = path('M-10 3L-8 -18L-13 -25L-9 -27L-3 -20L7 -24L10 -18L11 3Z', '#9c6f51');
    const branch = path('M-23 -52Q-16 -54 -7 -47L12 -52Q22 -52 26 -44Q17 -42 13 -35L-19 -34Q-27 -40 -23 -52Z', '#6f8d69');
    const treat = oval(-56, -12, 6, 5, '#e2af68', '#8e624a');
    const group = svg('g', {}, stump, branch, treat);
    timeline.push({ group, stump, branch, treat });
    field.append(group);
  }
  field.append(paw);
  const distance = el('span', { className: 'runner-distance' });
  const status = live(label(api, notices[state.phase]));
  const cue = el('p', { className: 'runner-cue' });
  return {
    node: [
      toolbar(select(api, 'trail', ['Trail', 'Jalur'], themes.map((entry, index) => [index, entry[1]]), state.trail, value => api.do('theme', Number(value))),
        select(api, 'runner-mode', ['Mode', 'Mode'], [[false, ['Endless', 'Tanpa akhir']], [true, ['Practice', 'Latihan']]], state.practice, value => api.do('practice', value === 'true'))),
      split(el('div', { className: 'runner-landscape' }, field, distance, reduced ? cue : null),
        side(toolbar(control(api, 'start-run', state.phase === 'over' ? ['Try again', 'Coba lagi'] : ['Start', 'Mulai'], () => { void api.unlockAudio(); api.do('start'); }, { disabled: state.phase === 'run' }),
          control(api, 'jump', ['Jump', 'Lompat'], () => api.do('jump'), { disabled: state.phase !== 'run' }),
          control(api, 'duck', ['Duck', 'Merunduk'], () => api.do('duck'), { disabled: state.phase !== 'run' })), status))
    ],
    paint(current) {
      const x = trackPosition(current);
      const index = Math.max(0, Math.floor((x - firstDistance - 35) / slotDistance));
      const y = floorY - 35 - (reduced ? 0 : current.jump) + (current.duck > 0 ? 17 : 0);
      paw.setAttribute('transform', `translate(${hero - 23} ${y}) scale(1 ${current.duck > 0 ? 0.55 : 1})`);
      const approaching = runnerObstacle(current.seed, runnerObstacle(current.seed, index).at < x - 15 ? index + 1 : index);
      if (reduced) {
        const gap = approaching.at - x;
        const actionCue = current.phase !== 'run' ? '' : gap > 82 ? api.t('Clear trail', 'Jalur lapang')
          : gap > 25 ? approaching.type === 'stump' ? api.t('Stump ahead', 'Tunggul di depan') : api.t('Branch ahead', 'Dahan di depan')
            : approaching.type === 'stump' ? api.t('Jump now', 'Lompat sekarang') : api.t('Duck now', 'Merunduk sekarang');
        if (cue.textContent !== actionCue) cue.textContent = actionCue;
      }
      for (const [offset, art] of timeline.entries()) {
        const obstacle = runnerObstacle(current.seed, index + offset);
        if (reduced) art.group.setAttribute('visibility', current.phase === 'run' && obstacle.id === approaching.id && obstacle.at - x <= 82 ? 'visible' : 'hidden');
        const horizontal = reduced ? 245 : hero + obstacle.at - x;
        art.group.setAttribute('transform', `translate(${horizontal} ${floorY})`);
        art.stump.setAttribute('visibility', obstacle.type === 'stump' ? 'visible' : 'hidden');
        art.branch.setAttribute('visibility', obstacle.type === 'branch' ? 'visible' : 'hidden');
        art.treat.setAttribute('visibility', current.taken.includes(slot(obstacle)) ? 'hidden' : 'visible');
        art.treat.setAttribute('cy', String(obstacle.id % 2 === 0 ? -28 : -10));
      }
      const copy = api.t(`${Math.floor(x / 8)} m · ${current.treats} treats`, `${Math.floor(x / 8)} m · ${current.treats} camilan`);
      if (distance.textContent !== copy) distance.textContent = copy;
    }
  };
}

export const runner = gameDefinition({
  id: 'runner', titleKey: ['Orchard Run', 'Lari di Kebun'], blurb: ['Hop over stumps and collect biscuits.', 'Lompati tunggul dan kumpulkan biskuit.'], scene: 3,
  instructions: ['Press Space or Jump to clear stumps. Press Down or Duck under branches. Practice lets you run through a bump.', 'Tekan Spasi atau Lompat untuk melewati tunggul. Tekan panah bawah atau Merunduk untuk lewat di bawah dahan. Di mode Latihan, kamu bisa terus berlari setelah terbentur.'],
  init: createRunner, restore: (raw, seed) => createRunner(seed, raw), act: runnerAction, tick: runnerTick, running: state => state.phase === 'run', view,
  reset: (state, seed) => createRunner(seed, { trail: state.trail, practice: state.practice }),
  redraw: (old, state, action) => old.phase !== state.phase || (action !== 'tick' && action !== 'jump' && action !== 'duck'),
  earned: state => trackPosition(state) >= 350 && !state.practice,
  score: state => state.practice ? 0 : Math.floor(trackPosition(state) / 8) + state.treats * 5,
  changed(api, next, previous, action) {
    if (next.treats > previous.treats) api.note(81, { duration: 0.15, timbre: 'wood' });
    if (action === 'jump' && next.velocity > previous.velocity) api.note(67, { duration: 0.13 });
  },
  key(event, api) {
    const action = { Space: 'jump', ArrowUp: 'jump', ArrowDown: 'duck' }[event.code];
    if (!action) return false;
    if (event.type === 'keydown') api.do(action);
    return true;
  }
});
