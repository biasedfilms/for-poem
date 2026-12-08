import { el } from '../core/dom.js';
import { gameDefinition } from './session.js';
import { bound, choice, control, idsOnly, integer, label, live, number, select, side, split, toolbar } from './util.js';

const charts = [
  {
    id: 'window', title: ['Window light', 'Cahaya jendela'], beat: 0.54, base: [60, 64, 67, 72],
    tune: [0, 1, 2, 1, 0, 1, 2, 3, 2, 3, 1, 2, 0, 1, 1, 0], bass: [48, 53, 55, 48]
  },
  {
    id: 'pocket', title: ['A tune for your pocket', 'Lagu untuk sakumu'], beat: 0.46, base: [62, 65, 69, 72],
    tune: [0, 0, 1, 2, 2, 1, 0, 1, 3, 2, 3, 1, 0, 2, 1, 0, 1, 2, 3, 0], bass: [50, 46, 53, 45]
  },
  {
    id: 'quiet', title: ['The quiet crossing', 'Titian sunyi'], beat: 0.62, base: [57, 60, 64, 67],
    tune: [0, 2, 1, 3, 2, 1, 0, 2, 2, 3, 0, 1, 3, 2, 1, 0, 1, 0], bass: [45, 41, 43, 45]
  }
];
const lanes = ['D', 'F', 'J', 'K'];
const modes = [['gentle', ['Gentle', 'Pelan']], ['bright', ['Bright', 'Lincah']]];
const beats = [1, 1.68, 2.36, 3.04];
const phases = ['ready', 'play', 'done', 'calibrate'];

export function rhythmNotes(chartId, difficulty) {
  const chart = charts.find(item => item.id === chartId) ?? charts[0];
  const song = [];
  for (const [index, lane] of chart.tune.entries()) {
    const at = 1 + chart.beat * index;
    song.push({ at, lane, pitch: chart.base[lane], bass: index % 4 === 0 ? chart.bass[Math.floor(index / 4) % chart.bass.length] : null });
    if (difficulty === 'bright' && index % 3 === 1) {
      const accent = (lane + 1) % 4;
      song.push({ at: at + chart.beat / 2, lane: accent, pitch: chart.base[accent], bass: null });
    }
  }
  return song;
}

export function createRhythm(raw) {
  const chart = choice(raw?.chart, charts.map(item => item.id));
  const difficulty = choice(raw?.difficulty, modes.map(([id]) => id));
  const notes = rhythmNotes(chart, difficulty);
  const marked = Array.isArray(raw?.marked) ? Object.fromEntries(raw.marked.slice(0, notes.length).filter(index => Number.isInteger(index) && notes[index]).map(index => [index, true]))
    : Object.fromEntries(Object.keys(raw?.marked ?? {}).slice(0, notes.length).flatMap(key => /^(0|[1-9]\d*)$/.test(key) && notes[Number(key)] ? [[key, true]] : []));
  const phase = choice(raw?.phase, phases);
  return {
    chart, difficulty, phase: phase === 'calibrate' ? 'ready' : phase, practice: raw?.practice === true,
    latency: number(raw?.latency, -0.28, 0.28, 0), elapsed: number(raw?.elapsed, 0, 26),
    marked, hits: Object.keys(marked).length, misses: integer(raw?.misses, 0, notes.length),
    completed: idsOnly(raw?.completed, charts.map(chart => chart.id)),
    samples: [], notice: choice(raw?.notice, ['ready', 'hit', 'miss', 'complete', 'calibrating', 'calibrated'])
  };
}

export function rhythmAction(state, action, value) {
  if (action === 'chart' && charts.some(chart => chart.id === value)) return createRhythm({ ...state, chart: value, phase: 'ready', marked: {}, elapsed: 0, misses: 0, notice: 'ready' });
  if (action === 'difficulty' && modes.some(mode => mode[0] === value)) return createRhythm({ ...state, difficulty: value, phase: 'ready', marked: {}, elapsed: 0, misses: 0, notice: 'ready' });
  if (action === 'offset') return { ...state, latency: number(value, -0.28, 0.28), notice: 'calibrated' };
  if (action === 'practice') return { ...state, practice: value === true };
  if (action === 'start') return { ...state, phase: 'play', marked: {}, hits: 0, misses: 0, elapsed: 0, notice: 'ready' };
  if (action === 'calibrate') return { ...state, phase: 'calibrate', elapsed: 0, samples: [], notice: 'calibrating' };
  if (action !== 'lane' || !Number.isInteger(value) || !lanes[value]) return state;
  if (state.phase === 'calibrate') {
    const closest = beats.reduce((near, beat) => Math.abs(state.elapsed - beat) < Math.abs(state.elapsed - near) ? beat : near);
    const error = state.elapsed - closest;
    if (Math.abs(error) > 0.31 || state.samples.some(sample => sample.at === closest)) return state;
    return { ...state, samples: [...state.samples, { at: closest, error }] };
  }
  if (state.phase !== 'play') return state;
  const window = state.difficulty === 'gentle' ? 0.23 : 0.14;
  const time = state.elapsed - state.latency;
  const notes = rhythmNotes(state.chart, state.difficulty);
  let candidate = -1;
  let nearest = window;
  for (const [index, note] of notes.entries()) {
    const offset = Math.abs(time - note.at);
    if (note.lane !== value || state.marked[index] || offset > nearest) continue;
    candidate = index;
    nearest = offset;
  }
  if (candidate === -1) return { ...state, notice: 'miss' };
  return { ...state, notice: 'hit', hits: state.hits + 1, marked: { ...state.marked, [candidate]: true } };
}

export function rhythmTick(state, dt, api) {
  if (state.phase !== 'play' && state.phase !== 'calibrate') return state;
  const clock = api?.audioTime ?? 0;
  if (clock && api.viewState.epoch === undefined) api.viewState.epoch = clock - state.elapsed;
  const elapsed = clock ? Math.max(state.elapsed, clock - api.viewState.epoch) : state.elapsed + dt;
  if (state.phase === 'calibrate') {
    if (elapsed < 3.65) return { ...state, elapsed };
    const { samples } = state;
    const mean = samples.reduce((sum, sample) => sum + sample.error, 0) / Math.max(1, samples.length);
    return { ...state, phase: 'ready', elapsed: 0, latency: samples.length ? bound(mean, -0.28, 0.28) : state.latency, notice: samples.length ? 'calibrated' : 'ready' };
  }
  const notes = rhythmNotes(state.chart, state.difficulty);
  const window = state.difficulty === 'gentle' ? 0.23 : 0.14;
  const misses = notes.filter((note, index) => !state.marked[index] && note.at + window + Math.max(0, state.latency) < elapsed).length;
  if (elapsed <= notes.at(-1).at + 0.96) return { ...state, elapsed, misses };
  const scored = state.hits >= Math.ceil(notes.length * 0.5) && !state.practice;
  return { ...state, elapsed, misses, phase: 'done', notice: 'complete', completed: scored ? [...new Set([...state.completed, state.chart])] : state.completed };
}

function initClock(api, state) {
  delete api.viewState.epoch;
  const time = api.audioTime;
  if (time) api.viewState.epoch = time - state.elapsed;
  api.viewState.scheduled = new Set();
}

function schedule(api, state, notes) {
  if (!api.audioTime || !['play', 'calibrate'].includes(state.phase)) return;
  const voices = state.phase === 'calibrate' ? beats.map(at => ({ at, pitch: 76 })) : notes;
  const played = api.viewState.scheduled ??= new Set();
  const lookahead = 0.14;
  for (const [index, note] of voices.entries()) {
    const ahead = note.at - state.elapsed;
    if (ahead < -0.045 || ahead > lookahead || played.has(index)) continue;
    played.add(index);
    api.note(note.pitch, { delay: Math.max(0, ahead), duration: 0.21, volume: 0.18 });
    if (note.bass) api.note(note.bass, { delay: Math.max(0, ahead), duration: 0.34, volume: 0.1 });
  }
}

const notices = {
  ready: ['Listen for the tune and watch the lane markers.', 'Dengarkan lagu dan amati penanda lajur.'],
  hit: ['On the beat.', 'Pas dengan ketukan.'],
  miss: ['Keep going with the next note.', 'Teruskan ke nada berikutnya.'],
  complete: ['Tune finished.', 'Lagu selesai.'],
  calibrating: ['Tap a lane with each of the four pulses.', 'Ketuk lajur mengikuti empat denyut.'],
  calibrated: ['Timing adjustment saved.', 'Penyesuaian waktu disimpan.']
};

function view(api, state) {
  const notes = rhythmNotes(state.chart, state.difficulty);
  const pulseGrid = [];
  const tags = [];
  const calibrating = state.phase === 'calibrate';
  const active = state.phase === 'play' || calibrating;
  const reduce = (api.getPrefs?.() ?? api.prefs)?.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const [index, lane] of lanes.entries()) {
    const track = el('div', { className: 'rhythm-track' });
    const marks = notes.flatMap((note, noteIndex) => note.lane === index ? [[note, noteIndex, el('span', { className: 'rhythm-note', hidden: true })]] : []);
    track.append(...marks.map(mark => mark[2]), el('span', { className: 'rhythm-target' }));
    tags.push({ track, marks });
    pulseGrid.push(el('div', { className: 'rhythm-lane' },
      track, control(api, `lane-${index}`, lane, () => api.do('lane', index), { 'aria-label': api.t(`Lane ${index + 1}, ${lane}`, `Lajur ${index + 1}, ${lane}`) })));
  }
  const score = el('p', {});
  const feedback = live('');
  return {
    node: [
      toolbar(select(api, 'chart', ['Tune', 'Lagu'], charts.map(chart => [chart.id, chart.title]), state.chart, id => api.do('chart', id)),
        select(api, 'difficulty', ['Difficulty', 'Tingkat kesulitan'], modes, state.difficulty, id => api.do('difficulty', id)),
        select(api, 'rhythm-mode', ['Mode', 'Mode'], [[false, ['Play', 'Main']], [true, ['Practice', 'Latihan']]], state.practice, value => api.do('practice', value === 'true'))),
      split(el('div', { className: 'rhythm-board' }, pulseGrid),
        side(toolbar(
          control(api, 'rhythm-start', state.phase === 'done' ? ['Play again', 'Main lagi'] : ['Start tune', 'Mulai lagu'], () => { void api.unlockAudio(); api.do('start'); }, { disabled: active }),
          control(api, 'calibrate', ['Calibrate', 'Kalibrasi'], () => { void api.unlockAudio(); api.do('calibrate'); }, { disabled: active })),
          el('label', { className: 'game-field' }, api.t(`Offset ${Math.round(state.latency * 1000)} ms`, `Selisih ${Math.round(state.latency * 1000)} md`),
            el('input', { 'data-game-control': 'latency', type: 'range', min: -280, max: 280, step: 10, value: Math.round(state.latency * 1000),
              onchange: event => api.do('offset', Number(event.target.value) / 1000) })), score, feedback))
    ],
    paint(current) {
      schedule(api, current, notes);
      const text = current.phase === 'calibrate' ? api.t(`${current.samples.length}/4 taps`, `${current.samples.length}/4 ketukan`) :
        api.t(`${current.hits}/${notes.length} hits · ${current.misses} missed`, `${current.hits}/${notes.length} tepat · ${current.misses} terlewat`);
      if (text !== score.textContent) score.textContent = text;
      const notice = label(api, notices[current.notice]);
      if (feedback.textContent !== notice) feedback.textContent = notice;
      for (const { track, marks } of tags) {
        const time = state.phase === 'calibrate' ? current.elapsed : current.elapsed - current.latency;
        const pulse = current.phase === 'calibrate' && beats.some(beat => Math.abs(beat - time) < 0.14);
        track.classList.toggle('pulse', pulse);
        for (const [note, index, node] of marks) {
          const gap = note.at - time;
          const close = reduce ? Math.abs(gap) <= 0.33 : gap > -0.28 && gap < 1.55;
          node.hidden = current.phase !== 'play' || current.marked[index] || !close;
          if (!node.hidden) node.style.top = reduce ? '84%' : `${84 - gap * 53}%`;
        }
      }
    }
  };
}

export const rhythm = gameDefinition({
  id: 'rhythm', titleKey: ['Rhythm Room', 'Ruang Irama'], blurb: ['Play along with three small piano tunes.', 'Ikuti tiga lagu piano pendek.'], scene: 2,
  instructions: ['Tap the lanes with D, F, J and K or the buttons below the tracks. Calibrate by tapping with the four pulses. Practice skips scoring.', 'Ketuk lajur dengan D, F, J, K atau tombol di bawahnya. Untuk kalibrasi, ketuk mengikuti empat denyut. Skor tidak dicatat dalam latihan.'],
  init: () => createRhythm(), restore: createRhythm, act: rhythmAction, tick: rhythmTick, running: state => state.phase === 'play' || state.phase === 'calibrate', view,
  reset: state => createRhythm({ chart: state.chart, difficulty: state.difficulty, latency: state.latency, completed: state.completed }),
  redraw: (old, state, action) => old.phase !== state.phase || !['tick', 'lane'].includes(action),
  earned: state => state.completed.length > 0, score: state => state.practice ? 0 : state.hits,
  changed(api, state, old, action) { if (old.phase !== state.phase || ['start', 'calibrate'].includes(action)) initClock(api, state); },
  interrupt(api) { delete api.viewState.epoch; },
  continue: initClock, soundChanged: initClock,
  key(event, api) {
    const lane = lanes.indexOf(event.key.toUpperCase());
    if (lane < 0) return false;
    if (event.type === 'keydown') api.do('lane', lane);
    return true;
  }
});
