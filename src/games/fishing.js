import { el } from '../core/dom.js';
import { circle, fishArt, illustration, oval, path, rect } from './art.js';
import { gameDefinition } from './session.js';
import { choice, control, idsOnly, integer, label, live, number, seeded, select, shuffled, side, split, toolbar } from './util.js';

const ponds = [
  ['willow', ['Willow pond', 'Kolam dedalu'], '#a7c1ad', '#77a39f'],
  ['peach', ['Peach shallows', 'Kolam dangkal persik'], '#dec0a5', '#9cabb1'],
  ['moon', ['Moon bend', 'Kelokan bulan'], '#c7bad6', '#8395af']
];
const rods = [
  ['bamboo', ['Bamboo', 'Bambu'], 0.86, '#a47c55'],
  ['rose', ['Rosewood', 'Kayu sonokeling'], 0.69, '#ad656e'],
  ['cork', ['Cork grip', 'Gagang gabus'], 1.1, '#a38673']
];
const fish = [
  ['mudminnow', ['Mudminnow', 'Ikan kecil lumpur'], '#9c976b'],
  ['quill', ['Willow quill', 'Ikan bulu dedalu'], '#c39a63'],
  ['silver-finch', ['Silverfin', 'Ikan sirip perak'], '#9cafb6'],
  ['tansy-perch', ['Tansy perch', 'Ikan tengger tansy'], '#d2ad6e'],
  ['plum-loach', ['Plum loach', 'Ikan loach prem'], '#a78aa6'],
  ['peach-carp', ['Peach carp', 'Ikan mas persik'], '#d99079'],
  ['sorrel', ['Sorrel darter', 'Ikan sorrel'], '#8fa16e'],
  ['lace-goby', ['Lace goby', 'Ikan gobi renda'], '#c79d91'],
  ['moon-trout', ['Moon trout', 'Ikan trout bulan'], '#8e9ac2'],
  ['ink-eel', ['Ink eel', 'Belut tinta'], '#897b9d'],
  ['mist-smelt', ['Mist smelt', 'Ikan smelt kabut'], '#81a5ac'],
  ['lapis', ['Lapis shiner', 'Ikan kilau lapis'], '#83a1c2']
];
const phases = {
  ready: ['Cast a line.', 'Lempar tali pancing.'],
  wait: ['Watch the float.', 'Perhatikan pelampungnya.'],
  bite: ['Bite! Reel now.', 'Dimakan! Gulung sekarang.'],
  early: ['A little early. Cast again.', 'Sedikit terlalu cepat. Lempar lagi.'],
  late: ['It slipped away. Cast again.', 'Ikannya lepas. Lempar lagi.'],
  caught: ['Catch landed.', 'Ikan berhasil ditangkap.']
};
const fishIds = fish.map(item => item[0]);

export function createFishing(seed = 1, raw) {
  return {
    seed, pond: integer(raw?.pond, 0, ponds.length - 1), rod: integer(raw?.rod, 0, rods.length - 1),
    cast: integer(raw?.cast, 0, 1000000),
    caught: idsOnly(raw?.caught, fishIds), phase: choice(raw?.phase, Object.keys(phases)),
    elapsed: number(raw?.elapsed, 0, 8), biteAt: number(raw?.biteAt, 0, 7),
    latest: choice(raw?.latest, [null, ...fishIds]), candidate: choice(raw?.candidate, [null, ...fishIds])
  };
}

export function fishingAction(state, action, value) {
  if (action === 'pond' && Number.isInteger(value) && ponds[value]) return { ...state, pond: value, phase: 'ready', latest: null };
  if (action === 'rod' && Number.isInteger(value) && rods[value]) return { ...state, rod: value, phase: 'ready', latest: null };
  if (action !== 'reel') return state;
  if (state.phase === 'wait') return { ...state, phase: 'early' };
  if (state.phase === 'bite' && fishIds.includes(state.candidate)) return {
    ...state, phase: 'caught', latest: state.candidate, caught: [...new Set([...state.caught, state.candidate])]
  };
  const ordered = shuffled(fishIds.slice(state.pond * 4, state.pond * 4 + 4), state.seed + state.cast);
  const candidate = ordered.find(id => !state.caught.includes(id)) ?? ordered[0];
  return {
    ...state, phase: 'wait', elapsed: 0, cast: (state.cast + 1) % 1000000, latest: null,
    biteAt: 1.45 + seeded(state.seed, state.cast) * 2.45, candidate
  };
}

export function fishingTick(state, dt) {
  if (state.phase !== 'wait' && state.phase !== 'bite') return state;
  const elapsed = state.elapsed + dt;
  if (elapsed > state.biteAt + rods[state.rod][2]) return { ...state, phase: 'late', elapsed };
  return { ...state, phase: elapsed >= state.biteAt ? 'bite' : 'wait', elapsed };
}

function view(api, state) {
  const pond = ponds[state.pond];
  const reduced = (api.getPrefs?.() ?? api.prefs)?.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const river = illustration('0 0 420 210',
    rect(0, 0, 420, 210, pond[2]),
    circle(278, 49, 26, '#f1dcaa'),
    path('M0 96Q76 69 158 103Q235 79 309 92Q371 82 420 100V210H0Z', pond[3], 'none'),
    path('M7 116H109M309 135H403M172 153H267M45 182H154M300 182H354', 'none', '#e6e7c7', 2),
    path('M9 134Q19 92 38 70M22 120Q28 96 54 92M13 133Q12 106 3 97', 'none', '#6c8b6e', 3),
    path('M369 105Q384 69 400 47M381 94Q402 78 416 74', 'none', '#6c8b6e', 3),
    oval(359, 157, 27, 8, '#758c74'),
    path('M0 186L41 132Q51 114 87 111Q95 109 97 107', 'none', rods[state.rod][3], 4));
  const ripple = oval(219, 124, 9, 3.5, 'none', '#f2e5bb');
  const line = path('M98 107Q162 71 219 119', 'none', '#705b55', 1);
  const float = circle(219, 118, 5, '#bd6c73', '#694d49');
  river.append(line, ripple, float);
  let currentMessage = '';
  const status = live('');
  const currentCatch = fish.find(item => item[0] === state.latest);
  const playButton = control(api, 'cast-reel', ['Cast', 'Lempar'], () => { void api.unlockAudio(); api.do('reel'); });
  return {
    node: [
      toolbar(select(api, 'pond', ['Pond', 'Kolam'], ponds.map((pond, index) => [index, pond[1]]), state.pond, value => api.do('pond', Number(value))),
        select(api, 'rod', ['Rod', 'Joran'], rods.map((rod, index) => [index, rod[1]]), state.rod, value => api.do('rod', Number(value)))),
      split(el('div', { className: 'fishing-pond' }, river, toolbar(playButton), status),
        side(el('h3', {}, api.t(`Fish book · ${state.caught.length}/12`, `Buku ikan · ${state.caught.length}/12`)),
          currentCatch ? el('figure', { className: 'fish-catch' }, fishArt(currentCatch[2], fish.indexOf(currentCatch)), el('figcaption', {}, label(api, currentCatch[1]))) : null,
          el('ul', { className: 'fish-log' }, fish.map(([id, title, ink], index) => el('li', {}, state.caught.includes(id) ? fishArt(ink, index) : null,
            state.caught.includes(id) ? label(api, title) : api.t(`Unknown · ${ponds[Math.floor(index / 4)][1][0]}`, `Belum dikenal · ${ponds[Math.floor(index / 4)][1][1]}`))))))
    ],
    paint(current) {
      const isWaiting = current.phase === 'wait' || current.phase === 'bite';
      const bite = current.phase === 'bite';
      const text = label(api, phases[current.phase]);
      if (text !== currentMessage) {
        currentMessage = text;
        status.textContent = text;
        status.classList.toggle('bite', bite);
        playButton.textContent = isWaiting ? api.t('Reel', 'Gulung') : api.t('Cast', 'Lempar');
      }
      const bob = reduced ? 0 : Math.sin(current.elapsed * (bite ? 32 : 6)) * (bite ? 4 : 1.6);
      float.setAttribute('cy', String(118 + bob));
      float.setAttribute('visibility', isWaiting ? 'visible' : 'hidden');
      line.setAttribute('visibility', isWaiting ? 'visible' : 'hidden');
      ripple.setAttribute('visibility', isWaiting ? 'visible' : 'hidden');
      ripple.setAttribute('rx', String(bite ? 16 : 9));
    }
  };
}

export const fishing = gameDefinition({
  id: 'fishing', titleKey: ['Pond Fishing', 'Memancing di Kolam'], blurb: ['Wait for the float to dip.', 'Tunggu pelampungnya tenggelam.'], scene: 0,
  instructions: ['Cast with the button or F. Watch for the Bite cue, then reel. Try the cork rod for a longer reel window.', 'Lempar dengan tombol di layar atau F. Saat muncul tanda Dimakan, gulung talinya. Gunakan joran gabus untuk waktu menggulung yang lebih lama.'],
  init: createFishing, restore: (raw, seed) => createFishing(seed, raw), act: fishingAction, tick: fishingTick,
  running: state => state.phase === 'wait' || state.phase === 'bite', view,
  reset: (state, seed) => createFishing(seed, { caught: state.caught, pond: state.pond, rod: state.rod }),
  earned: state => state.caught.length > 0, score: state => state.caught.length,
  redraw: (_old, _state, action) => action !== 'tick',
  changed(api, next, previous) {
    if (next.phase === 'bite' && previous.phase !== 'bite') api.note(81, { duration: 0.11, timbre: 'wood' });
    if (next.phase === 'caught' && previous.phase !== 'caught') api.note(74, { duration: 0.27 });
  },
  key(event, api) {
    if (!['Space', 'KeyF'].includes(event.code)) return false;
    if (event.type === 'keydown') { void api.unlockAudio(); api.do('reel'); }
    return true;
  }
});
