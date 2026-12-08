import { appIds, defaultPrefs } from './model.js';
import { cleanFileName } from '../apps/local-model.js';
import { flowers, furniture } from '../games/catalog.js';
import { floors, gardenDecor, normalizeOutfit, walls } from '../games/shared-model.js';

export const plainRecord = value => value !== null && typeof value === 'object'
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
export const recordKey = value => typeof value === 'string' && value.length > 0 && value.length <= 160
  && !['__proto__', 'constructor', 'prototype'].includes(value);

const text = limit => value => typeof value === 'string' && value.length <= limit;
const number = (minimum, maximum) => value => Number.isFinite(value) && value >= minimum && value <= maximum;
const integer = (minimum, maximum) => value => Number.isInteger(value) && number(minimum, maximum)(value);
const choice = values => value => values.includes(value);
const bool = value => typeof value === 'boolean';
const blob = value => value instanceof Blob;
const nullable = validate => value => value === null || validate(value);
const list = (validate, limit) => value => Array.isArray(value) && value.length <= limit && value.every(validate);
const keyed = (validate, keyRule = recordKey, limit = 300) => value => plainRecord(value)
  && Object.keys(value).length <= limit && Object.entries(value).every(([key, item]) => keyRule(key) && validate(item));
const fields = rules => value => plainRecord(value)
  && Object.entries(rules).every(([key, validate]) => !Object.hasOwn(value, key) || validate(value[key]));
const timestamp = value => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
const clock = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value);
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const time = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(time.getTime()) && time.toISOString().startsWith(value);
};
const versioned = value => plainRecord(value) && (!Object.hasOwn(value, 'schemaVersion') || value.schemaVersion === 1);
const preferenceFields = Object.fromEntries(Object.entries(defaultPrefs).map(([key, initial]) => [
  key, typeof initial === 'boolean' ? bool : typeof initial === 'number' ? Number.isFinite : Array.isArray(initial) ? list(choice(appIds), appIds.length) : text(160),
]));
const layoutBounds = value => plainRecord(value) && ['x', 'y', 'w', 'h'].every(key => number(0, 1)(value[key]));
const windowEntry = value => plainRecord(value) && appIds.includes(value.id) && fields({ minimized: bool })(value);
const curatedFlower = choice(flowers.map(item => item.id));
const gardenCell = value => plainRecord(value) && (Object.hasOwn(value, 'decor')
  ? gardenDecor.some(item => item.id === value.decor)
  : curatedFlower(value.flower) && fields({ plantedAt: number(0, 9e12), watered: bool })(value));
const roomCell = value => plainRecord(value) && furniture.some(item => item.id === value.id)
  && fields({ rotation: integer(0, 3) })(value);
const gardenGrid = value => Array.isArray(value) && value.length <= 2
  && value.every((bed, index) => keyed(gardenCell, key => /^(0|[1-9]\d*)$/u.test(key) && Number(key) < [8, 15][index])(bed));
const roomGrid = value => Array.isArray(value) && value.length <= 2
  && value.every((room, index) => keyed(roomCell, key => /^(0|[1-9]\d*)$/u.test(key) && Number(key) < [15, 24][index])(room));
const roomFields = { layout: integer(0, 1), layouts: roomGrid, walls: list(choice(walls.map(([id]) => id)), 2), floors: list(choice(floors.map(([id]) => id)), 2) };
const timer = value => plainRecord(value) && ['focus', 'break'].includes(value.mode) && number(1, 10800000)(value.duration)
  && number(0, value.duration)(value.remaining) && (value.endsAt === null || (Number.isFinite(value.endsAt) && Number.isFinite(value.startedAt)))
  && fields({ startedAt: nullable(Number.isFinite) })(value);

function drawing(value) {
  if (!text(100)(value.name) || !Array.isArray(value.strokes) || value.strokes.length > 600
    || !fields({ drawingId: nullable(recordKey), updatedAt: timestamp })(value)) return false;
  let total = 0;
  return value.strokes.every(stroke => {
    if (!plainRecord(stroke) || !['pencil', 'marker', 'eraser'].includes(stroke.tool)
      || typeof stroke.color !== 'string' || !/^#[a-f0-9]{6}$/iu.test(stroke.color)
      || !number(1, 48)(stroke.width) || !Array.isArray(stroke.points)) return false;
    total += stroke.points.length;
    return total <= 100000 && stroke.points.every(point => Array.isArray(point) && point.length === 3
      && number(0, 1000)(point[0]) && number(0, 640)(point[1]) && number(0, 1)(point[2]));
  });
}

const validators = {
  preferences: (key, value) => key === 'main' && fields(preferenceFields)(value),
  layout: (key, value) => key === 'windows'
    && fields({ bounds: keyed(layoutBounds, choice(appIds)), open: list(windowEntry, appIds.length) })(value),
  pet: (key, value) => key === 'main' && fields({
    trait: choice(['curious', 'calm', 'playful']), interactions: integer(0, 99999), name: text(24),
    outfitIds: ids => plainRecord(ids) && Object.keys(ids).length === Object.keys(normalizeOutfit(ids)).length,
  })(value),
  catalog: (key, value) => key === 'music-box-gift' ? ['wrapped', 'open', 'playing', 'letter', 'kept'].includes(value)
    : versioned(value) && typeof value.unlocked === 'boolean' && fields({ unlockVersion: integer(1, 1000), sourceEventId: text(160) })(value),
  gameSaves: (key, value) => /^[a-z0-9-]+:[a-z0-9-]+$/u.test(key) && integer(0, 1000000)(value.score)
    && fields({ seed: integer(1, 4294967295), state: plainRecord })(value),
  garden: (key, value) => key === 'main' && fields({
    layout: integer(0, 1), beds: gardenGrid, cuttings: keyed(integer(1, 999), curatedFlower, flowers.length), arrangement: list(curatedFlower, 6),
  })(value),
  room: (key, value) => key === 'main' && fields({ ...roomFields, undo: nullable(fields(roomFields)) })(value),
  privateNotes: (_, value) => text(12000)(value.text) && fields({
    title: text(120), color: choice(['rose', 'cream', 'moss', 'lilac']), pinned: bool, position: Number.isFinite, createdAt: timestamp, updatedAt: timestamp,
  })(value),
  privateJournal: (_, value) => text(12000)(value.body) && fields({
    title: text(120), mood: choice(['', 'quiet', 'bright', 'tired', 'tender']), date: timestamp, updatedAt: timestamp,
  })(value),
  privateCalendar: (_, value) => text(120)(value.title) && date(value.date) && fields({
    allDay: bool, time: nullable(clock), duration: nullable(integer(1, 1440)), zone: text(80), startsAt: nullable(Number.isFinite), special: bool, reminder: bool,
  })(value),
  virtualFiles: (key, value) => key !== 'root' && cleanFileName(value.name) && recordKey(value.parentId)
    && (value.type === 'folder' || (value.type === 'file' && blob(value.blob)))
    && fields({ updatedAt: timestamp, deletedAt: nullable(timestamp) })(value),
  privateBlobs: (_, value) => blob(value),
  gallery: (_, value) => value.type === 'album' ? typeof value.name === 'string' && value.name.trim() && value.name.length <= 80
    : value.type === 'image' && text(120)(value.name) && recordKey(value.albumId) && blob(value.original)
      && blob(value.preview) && blob(value.thumbnail) && fields({ description: text(240) })(value),
  drawings: (_, value) => drawing(value),
  music: (key, value) => key === 'preferences' ? fields({
    selected: nullable(recordKey), queueOrder: list(recordKey, 60), shuffle: bool, repeat: bool, background: bool, volume: number(0, 1),
  })(value) : text(180)(value.name) && blob(value.blob) && fields({ title: text(140), artist: text(140), saved: bool })(value),
  focusSessions: (key, value) => key === 'active' ? fields({
    focus: integer(1, 180), break: integer(1, 90), quiet: bool, audible: bool, collect: bool, timer,
  })(value) : timer(value) && timestamp(value.completedAt),
};

export function validateBackupRecords(store, entries) {
  const validate = validators[store];
  for (const [key, value] of entries) {
    if ((store !== 'privateBlobs' && store !== 'catalog' && !versioned(value)) || !validate(key, value)) {
      throw new Error('Invalid backup record');
    }
  }
  if (store === 'virtualFiles') {
    const tree = new Map(entries);
    const resolved = new Set(['root']);
    for (const [id, entry] of tree) {
      const path = new Set([id]);
      for (let parent = entry.parentId; !resolved.has(parent); parent = tree.get(parent).parentId) {
        if (path.has(parent) || tree.get(parent)?.type !== 'folder') throw new Error('Invalid backup file hierarchy');
        path.add(parent);
      }
      for (const item of path) if (tree.get(item).type === 'folder') resolved.add(item);
    }
  }
}
