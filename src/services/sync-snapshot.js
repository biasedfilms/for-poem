import { appIds, decodePreferences } from '../core/model.js';
import { catalogItems, itemById } from '../games/catalog.js';
import { createGarden, createRoom, normalizeOutfit } from '../games/shared-model.js';
import { petRecord } from '../systems/pet-model.js';
import { checkpointGameIds, projectCheckpoint } from './sync-checkpoints.js';
const curatedGift = 'music-box-gift';
const preferenceKeys = ['locale', 'theme', 'wallpaper', 'phase', 'motion', 'quality', 'cursor', 'startup', 'soundPack', 'widget', 'decor', 'palette', 'volume', 'muted', 'systemSound', 'companion', 'dock', 'order'];

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}

export const sameSnapshotValue = (first, second) => JSON.stringify(canonical(first)) === JSON.stringify(canonical(second));

const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);
const range = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const natural = (value, max) => Number.isInteger(value) && range(value, 0, max);

function preferences(source) {
  const decoded = decodePreferences(source);
  return Object.fromEntries(preferenceKeys.flatMap((key) => {
    if (!Object.hasOwn(source ?? {}, key) || (key === 'wallpaper' && decoded.wallpaper === 'local')) return [];
    return [[key, decoded[key]]];
  }));
}

function layout(source) {
  return Object.fromEntries(appIds.flatMap((id) => {
    const bounds = source?.[id];
    const keys = ['x', 'y', 'w', 'h'];
    if (!isRecord(bounds) || !keys.every((key) => range(bounds[key], key === 'w' || key === 'h' ? 0.01 : 0, 1))) return [];
    return [[id, Object.fromEntries(keys.map((key) => [key, Math.round(bounds[key] * 10000) / 10000]))]];
  }));
}

function unlocks(source) {
  return [...catalogItems.map((item) => item.id), curatedGift].filter((id) => source?.includes?.(id)).sort();
}

function pet(source) {
  const { trait, interactions } = petRecord(source);
  return { trait, interactions, outfitIds: normalizeOutfit(source?.outfitIds) };
}

function gameSaves(source) {
  return Object.fromEntries(checkpointGameIds.flatMap((id) => {
    const save = source?.[id];
    if (save?.schemaVersion !== 1 || !natural(save.score, 1000000)) return [];
    const checkpoint = projectCheckpoint(id, save.checkpoint ?? save);
    return [[id, { schemaVersion: 1, score: save.score, ...(checkpoint ? { checkpoint } : {}) }]];
  }));
}

function normalize(value) {
  const snapshot = { schemaVersion: 1 };
  if (value?.preferences !== undefined) snapshot.preferences = preferences(value.preferences);
  if (value?.layout !== undefined) snapshot.layout = layout(value.layout);
  if (Array.isArray(value?.unlocks)) snapshot.unlocks = unlocks(value.unlocks);
  if (value?.pet !== undefined) snapshot.pet = pet(value.pet);
  if (value?.garden !== undefined) snapshot.garden = createGarden(value.garden);
  if (value?.room !== undefined) {
    const { undo: _undo, ...room } = createRoom(value.room);
    snapshot.room = room;
  }
  if (value?.gameSaves !== undefined) snapshot.gameSaves = gameSaves(value.gameSaves);
  return canonical(snapshot);
}

export function validateSnapshot(value) {
  if (!isRecord(value) || value.schemaVersion !== 1) throw new Error('invalid_snapshot');
  const snapshot = normalize(value);
  if (!sameSnapshotValue(value, snapshot)) throw new Error('invalid_snapshot');
  return snapshot;
}

export async function collectSnapshot(db) {
  const fields = await Promise.all([
    db.get('preferences', 'main'),
    db.get('layout', 'windows'),
    db.entries('catalog'),
    db.get('pet', 'main'),
    db.get('garden', 'main'),
    db.get('room', 'main'),
    Promise.all(checkpointGameIds.map(async (id) => [id, await db.get('gameSaves', `${id}:main`)])),
  ]);
  const [prefs, windows, catalog, companion, garden, room, games] = fields;
  return normalize({
    preferences: prefs,
    layout: windows?.bounds,
    unlocks: catalog.filter(([id, item]) => id === curatedGift ? item === 'kept' : item?.unlocked === true).map(([id]) => id),
    pet: companion,
    garden,
    room,
    gameSaves: Object.fromEntries(games),
  });
}

export function mergeSnapshots(device, cloud, base, prefer) {
  const conflicts = [];
  function merge(path, local, remote, previous) {
    if (sameSnapshotValue(local, remote)) return local;
    if (path === 'preferences.wallpaper' && (local === undefined || remote === undefined)) return local ?? remote ?? previous;
    if (path === 'unlocks') return [...new Set([...(previous ?? []), ...(local ?? []), ...(remote ?? [])])].sort();
    if (path === 'pet.interactions' || /^gameSaves\.[^.]+\.score$/u.test(path)) return Math.max(previous ?? 0, local ?? 0, remote ?? 0);
    if (sameSnapshotValue(local, previous)) return remote;
    if (sameSnapshotValue(remote, previous)) return local;
    const combineScores = /^gameSaves\.[^.]+$/u.test(path);
    if (isRecord(local) && isRecord(remote) && (path === '' || path === 'preferences' || path === 'layout' || path === 'pet' || path === 'gameSaves' || combineScores)) {
      const keys = new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(previous ?? {})]);
      return Object.fromEntries([...keys].sort().flatMap((key) => {
        const value = merge(path ? `${path}.${key}` : key, local[key], remote[key], previous?.[key]);
        return value === undefined ? [] : [[key, value]];
      }));
    }
    conflicts.push(path);
    return prefer === 'cloud' ? remote : local;
  }
  const snapshot = canonical(merge('', device, cloud, base));
  return { snapshot, conflicts };
}

export async function changesForSnapshot(db, current, next) {
  const changes = [];
  async function changed(store, key, relevantBefore, relevantAfter, update) {
    if (sameSnapshotValue(relevantBefore, relevantAfter) || relevantAfter === undefined) return;
    const current = await db.get(store, key);
    changes.push({ store, key, value: update(current, relevantAfter), expected: current });
  }
  await changed('preferences', 'main', current.preferences, next.preferences, (record, incoming) => {
    const preferences = { ...incoming };
    if (record?.wallpaper === 'local') delete preferences.wallpaper;
    return { ...record, ...preferences };
  });
  await changed('layout', 'windows', current.layout, next.layout, (record, bounds) => ({ ...record, bounds }));
  await changed('pet', 'main', current.pet, next.pet, (record, state) => ({ ...record, trait: state.trait, interactions: state.interactions, outfitIds: state.outfitIds }));
  await changed('garden', 'main', current.garden, next.garden, (record, state) => ({ ...record, ...state }));
  await changed('room', 'main', current.room, next.room, (record, state) => ({ ...record, ...state, undo: null }));
  for (const id of next.unlocks ?? []) {
    if (current.unlocks?.includes(id)) continue;
    const expected = await db.get('catalog', id);
    const item = itemById.get(id);
    if (id === curatedGift) changes.push({ store: 'catalog', key: id, value: 'kept', expected });
    else if (item) changes.push({ store: 'catalog', key: id, value: { unlocked: true, unlockVersion: item.version, sourceEventId: `arcade:${item.unlock}:first-loop` }, expected });
  }
  for (const id of checkpointGameIds) {
    const key = `${id}:main`;
    await changed('gameSaves', key, current.gameSaves?.[id], next.gameSaves?.[id], (record, incoming) => ({
      ...record, schemaVersion: 1, score: Math.max(record?.score ?? 0, incoming.score),
      ...(incoming.checkpoint ? { seed: incoming.checkpoint.seed, state: { ...record?.state, ...incoming.checkpoint.state } } : {}),
    }));
  }
  return changes;
}
