import { el } from '../core/dom.js';
import { circle, illustration, path, rect, scenicArt } from './art.js';
import { gameDefinition } from './session.js';
import { choice, control, heading, idsOnly, integer, label, live, select, side, split, toolbar } from './util.js';

const people = {
  baker: ['Mara, the baker', 'Mara, pembuat roti'],
  gardener: ['Sari, the gardener', 'Sari, perawat kebun'],
  musician: ['Nuri, the pianist', 'Nuri, pianis'],
  fisher: ['Rowan, the pond keeper', 'Rowan, penjaga kolam'],
  potter: ['Tara, the potter', 'Tara, perajin keramik'],
  reader: ['Bimo, the librarian', 'Bimo, pustakawan']
};
const sorts = {
  pantry: ['Pantry', 'Dapur'], garden: ['Garden', 'Kebun'], music: ['Music room', 'Ruang musik'],
  pond: ['Pond', 'Kolam'], workshop: ['Workshop', 'Bengkel'], library: ['Library', 'Perpustakaan']
};
const stops = {
  baker: ['Oven chimney', 'Cerobong oven'], gardener: ['Seed beds', 'Petak benih'],
  musician: ['Piano window', 'Jendela piano'], fisher: ['Willow pier', 'Dermaga dedalu'],
  potter: ['Kiln yard', 'Halaman tungku'], reader: ['Reading porch', 'Beranda baca']
};
const levels = [
  { id: 'bread', to: 'baker', sort: 'pantry', via: null, clue: ['The recipient starts before dawn. Their windows smell like warm bread.', 'Penerimanya mulai bekerja sebelum fajar. Dari jendelanya tercium harum roti hangat.'] },
  { id: 'seeds', to: 'gardener', sort: 'garden', via: 'baker', clue: ['This envelope has a pressed leaf. Cross the oven courtyard to reach the seed beds.', 'Ada daun kering dalam amplop ini. Lewati halaman oven untuk sampai ke petak benih.'] },
  { id: 'score', to: 'musician', sort: 'music', via: 'reader', clue: ['There are five lines to each measure. Pass the reading porch and follow the sound of keys.', 'Ada lima garis dalam setiap baris partitur. Lewati beranda baca dan ikuti suara tuts.'] },
  { id: 'float', to: 'fisher', sort: 'pond', via: 'gardener', clue: ['There is a cork float on the envelope. Go through the garden to the willow pier.', 'Ada pelampung gabus di amplop. Susuri kebun menuju dermaga dedalu.'] },
  { id: 'glaze', to: 'potter', sort: 'workshop', via: 'fisher', clue: ['The label reads “glaze samples.” Pass by the pier on the way to the kiln.', 'Labelnya bertuliskan “contoh glasir”. Lewati dermaga dalam perjalanan menuju tungku.'] },
  { id: 'bookmark', to: 'reader', sort: 'library', via: 'musician', clue: ['A bookmark slipped out of the flap. Pass the piano window on the way to the shelves.', 'Sebuah pembatas buku terlepas dari lipatan. Lewati jendela piano menuju rak buku.'] }
];
const levelIds = levels.map(level => level.id);
const messages = {
  read: ['Read the envelope and sort it into a mailbag.', 'Baca amplopnya lalu masukkan ke kantong surat.'],
  misfiled: ['Try a different bag. The clue says where this letter belongs.', 'Coba kantong lain. Petunjuknya menunjukkan tujuan surat ini.'],
  sorted: ['Sorted. Follow the route on the envelope.', 'Sudah disortir. Ikuti rute yang tertulis di amplop.'],
  visit: ['Stop noted. The next square is yours to choose.', 'Pos dicatat. Silakan pilih pemberhentian berikutnya.'],
  unsorted: ['Choose the right mailbag first.', 'Pilih kantong surat yang sesuai terlebih dahulu.'],
  wrong: ['This letter belongs at a different address.', 'Surat ini untuk alamat yang berbeda.'],
  route: ['There’s a stop to make on the way. Check the clue.', 'Ada tempat yang perlu disinggahi. Cek petunjuknya.'],
  delivered: ['Safely delivered. Pick up the next envelope.', 'Terkirim dengan selamat. Ambil amplop berikutnya.']
};

export function createPost(raw) {
  return { level: integer(raw?.level, 0, levels.length - 1), delivered: idsOnly(raw?.delivered, levelIds),
    sorted: raw?.sorted === true, visited: idsOnly(raw?.visited, Object.keys(people)), status: choice(raw?.status, Object.keys(messages)) };
}

export function postAction(state, action, id) {
  const letter = levels[state.level];
  if (action === 'level' && Number.isInteger(id) && levels[id]) return { ...state, level: id, sorted: false, visited: [], status: 'read' };
  if (action === 'reset-letter') return { ...state, sorted: false, visited: [], status: 'read' };
  if (state.status === 'delivered') return state;
  if (action === 'sort' && Object.hasOwn(sorts, id)) {
    const correct = id === letter.sort;
    return { ...state, sorted: correct, status: correct ? 'sorted' : 'misfiled' };
  }
  if (action === 'visit' && Object.hasOwn(stops, id)) return { ...state, visited: [...new Set([...state.visited, id])], status: 'visit' };
  if (action !== 'deliver' || !Object.hasOwn(people, id)) return state;
  if (!state.sorted) return { ...state, status: 'unsorted' };
  if (letter.to !== id) return { ...state, status: 'wrong' };
  if (letter.via && !state.visited.includes(letter.via)) return { ...state, status: 'route' };
  return { ...state, status: 'delivered', delivered: [...new Set([...state.delivered, letter.id])] };
}

function envelopeArt() {
  return illustration('0 0 108 72',
    rect(5, 9, 98, 54, '#f1dab4', 3, '#92645d'),
    path('M7 11L53 44L101 11M7 62L42 38M101 62L66 38', 'none', '#92645d', 1),
    circle(53, 44, 7, '#b97883', '#92645d'),
    rect(83, 17, 14, 13, '#c9858a', 1, '#92645d'));
}

function postView(api, state) {
  const letter = levels[state.level];
  const delivered = state.status === 'delivered';
  return [
    toolbar(select(api, 'post-level', ['Envelope', 'Amplop'], levels.map((item, index) => [index, api.t(`Letter ${index + 1}`, `Surat ${index + 1}`)]), state.level, value => api.do('level', Number(value)))),
    split(
      el('div', { className: 'post-map' }, scenicArt(4), el('div', { className: 'post-stops' },
        Object.entries(stops).map(([id, title]) => control(api, `visit-${id}`, title, () => api.do('visit', id),
          { disabled: delivered, 'aria-pressed': String(state.visited.includes(id)) })))),
      side(el('div', { className: 'game-ticket post-envelope' }, envelopeArt(),
        heading(api, ['Envelope clue', 'Petunjuk di amplop']), el('p', {}, label(api, letter.clue)),
        control(api, 'hint', ['Hint', 'Petunjuk tambahan'], () => {
          api.viewState.hint = letter.id;
          api.redraw();
        }),
        api.viewState.hint === letter.id ? el('p', {}, api.t(
          `Sort to ${sorts[letter.sort][0]}, ${letter.via ? `visit ${stops[letter.via][0]} and ` : ''}deliver to ${people[letter.to][0]}.`,
          `Sortir ke ${sorts[letter.sort][1]}, ${letter.via ? `singgah di ${stops[letter.via][1]} lalu ` : ''}antar ke ${people[letter.to][1]}.`)) : null),
      heading(api, ['Sort into a bag', 'Pilih kantong surat']), toolbar(Object.entries(sorts).map(([id, title]) => control(api, `sort-${id}`, title, () => api.do('sort', id), { disabled: delivered }))),
      heading(api, ['Hand over the letter', 'Serahkan surat']), toolbar(Object.entries(people).map(([id, title]) => control(api, `deliver-${id}`, title, () => api.do('deliver', id), { disabled: delivered }))))),
    live(label(api, messages[state.status])),
    toolbar(delivered && state.level < levels.length - 1 ? control(api, 'next-letter', ['Next envelope', 'Amplop berikutnya'], () => api.do('level', state.level + 1)) : null,
      el('span', {}, api.t(`${state.delivered.length}/6 delivered`, `${state.delivered.length}/6 terkirim`)))
  ];
}

export const post = gameDefinition({
  id: 'post-office', titleKey: ['Post Office', 'Kantor Pos'], blurb: ['Sort envelopes and follow the village route.', 'Sortir amplop dan ikuti rute desa.'], scene: 4,
  instructions: ['Read the envelope, pick its mailbag, visit any stop mentioned in the clue, then hand it to the recipient.', 'Baca amplop, pilih kantong surat, singgahi tempat yang disebut dalam petunjuk, lalu serahkan surat kepada penerimanya.'],
  init: () => createPost(), restore: createPost, act: postAction, view: postView,
  reset: state => createPost({ delivered: state.delivered, level: state.level }),
  earned: state => state.delivered.length === levels.length, score: state => state.delivered.length,
  changed(api, next, previous) { if (next.delivered.length > previous.delivered.length) api.note(79, { duration: 0.26 }); }
});
