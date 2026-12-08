import { flowers } from '../games/catalog.js';

const integer = (min, max) => (value) => Number.isInteger(value) && value >= min && value <= max ? value : undefined;
const number = (min, max) => (value) => Number.isFinite(value) && value >= min && value <= max ? value : undefined;
const oneOf = (...values) => (value) => values.includes(value) ? value : undefined;
const boolean = oneOf(true, false);
const array = (check, maximum) => (value) => Array.isArray(value) ? value.slice(0, maximum).flatMap((item) => {
  const accepted = check(item);
  return accepted === undefined ? [] : [accepted];
}) : undefined;
const mapped = (length, valueAt) => (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value).slice(0, length).flatMap(([key, item]) => {
    const accepted = valueAt(key, item);
    return accepted === undefined ? [] : [[key, accepted]];
  }));
};
const fields = (shape) => (source) => {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined;
  return Object.fromEntries(Object.entries(shape).flatMap(([name, check]) => {
    const value = check(source[name]);
    return value === undefined ? [] : [[name, value]];
  }));
};

const fish = ['mudminnow', 'quill', 'silver-finch', 'tansy-perch', 'plum-loach', 'peach-carp', 'sorrel', 'lace-goby', 'moon-trout', 'ink-eel', 'mist-smelt', 'lapis'];
const ingredients = ['tea', 'lime', 'cocoa', 'milk', 'honey', 'berry', 'oats', 'vanilla', 'apple', 'cream'];
const recipes = ['lime-tea', 'rose-cocoa', 'honey-milk', 'vanilla-cream', 'oat-biscuit', 'apple-crumble', 'berry-tart', 'apple-tea'];
const charts = ['window', 'pocket', 'quiet'];
const recipients = ['baker', 'gardener', 'musician', 'fisher', 'potter', 'reader'];
const envelopes = ['bread', 'seeds', 'score', 'float', 'glaze', 'bookmark'];
const jigsawSizes = ['12', '24', '48'];
const jigsawBoards = Array.from({ length: 6 }, (_, scene) => jigsawSizes.map((size) => `${scene}-${size}`)).flat();
const fruit = fields({ id: integer(1, 2000000), tier: integer(0, 7), x: number(16, 284), y: number(-45, 228), vy: number(0, 360) });
const bathProps = oneOf('towels', 'oranges', 'stool', 'lantern', 'fern', 'basket', 'mat', 'robe', 'duck', 'petals', 'scoop', 'screen');
const bathMap = (size) => mapped(size, (key, value) => /^(0|[1-9]\d*)$/u.test(key) && Number(key) < size ? bathProps(value) : undefined);
const bathLayouts = [bathMap(12), bathMap(15), bathMap(18)];
const bathPlacement = (value) => Array.isArray(value) ? bathLayouts.map((check, index) => check(value[index]) ?? {}) : undefined;

const checkpointShapes = {
  fishing: {
    pond: integer(0, 2), rod: integer(0, 2), cast: integer(0, 1000000), caught: array(oneOf(...fish), 12),
    phase: oneOf('ready', 'wait', 'bite', 'early', 'late', 'caught'), elapsed: number(0, 8), biteAt: number(0, 7),
    latest: oneOf(null, ...fish), candidate: oneOf(null, ...fish),
  },
  cafe: {
    served: integer(0, 8), tray: array(oneOf(...ingredients), 5), book: array(oneOf(...recipes), 8),
    mode: oneOf('relaxed', 'timed'), timer: number(0, 35), active: boolean, status: oneOf('ordering', 'wrong', 'served', 'done', 'expired'),
  },
  rhythm: {
    chart: oneOf(...charts), difficulty: oneOf('gentle', 'bright'), phase: oneOf('ready', 'play', 'done'),
    practice: boolean, elapsed: number(0, 26), misses: integer(0, 30), completed: array(oneOf(...charts), 3),
    marked: mapped(30, (key, value) => /^(0|[1-9]\d*)$/u.test(key) && Number(key) < 30 && value === true ? true : undefined),
  },
  runner: {
    trail: integer(0, 2), practice: boolean, phase: oneOf('ready', 'run', 'over'), distance: number(0, 90000), laps: integer(0, 100000), jump: number(0, 72),
    velocity: number(-450, 265), duck: number(0, 0.84), treats: integer(0, 600), taken: array(integer(0, 599), 600), bumped: integer(-1, 600),
  },
  adventure: {
    level: integer(0, 2), position: integer(0, 23), fixed: boolean, opened: boolean, done: boolean, completed: array(integer(0, 2), 3),
  },
  merge: {
    drops: integer(0, 1000000), x: number(16, 284), objects: array(fruit, 28),
    falling: (value) => value === null ? null : fruit(value), points: integer(0, 1000000), maxTier: integer(0, 7),
    practice: boolean, phase: oneOf('ready', 'over', 'won'),
  },
  jigsaw: {
    scene: integer(0, 5), size: oneOf(...jigsawSizes), completed: array(oneOf(...jigsawBoards), jigsawBoards.length),
    boards: mapped(jigsawBoards.length, (key, value) => {
      if (!jigsawBoards.includes(key)) return undefined;
      const capacity = Number(key.split('-')[1]);
      return array(integer(0, capacity - 1), capacity)(value);
    }),
  },
  'post-office': {
    level: integer(0, 5), delivered: array(oneOf(...envelopes), 6), sorted: boolean,
    visited: array(oneOf(...recipients), 6), status: oneOf('read', 'misfiled', 'sorted', 'visit', 'unsorted', 'wrong', 'route', 'delivered'),
  },
  'hot-springs': {
    layout: integer(0, 2), cells: bathPlacement, temperatures: array(oneOf('cool', 'warm', 'toasty'), 3),
  },
  'flower-shop': {
    flowers: array(oneOf(...flowers.map((item) => item.id)), 8),
    paper: oneOf('kraft', 'vellum', 'newsprint', 'mint'), ribbon: oneOf('ivory', 'rose', 'plum', 'sage', 'blue', 'gold'),
    order: integer(-1, 3), completed: array(integer(0, 3), 4),
  },
};

export const checkpointGameIds = Object.freeze(Object.keys(checkpointShapes));

export function projectCheckpoint(id, source) {
  const checkpoint = fields(checkpointShapes[id])(source?.state);
  const seed = integer(1, 4294967295)(source?.seed);
  if (!checkpoint || !Object.keys(checkpoint).length || seed === undefined) return undefined;
  return { seed, state: checkpoint };
}
