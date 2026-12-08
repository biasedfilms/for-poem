import test from 'node:test';
import assert from 'node:assert/strict';
import { createGarden, tendGarden, createRoom, editRoom, outfitChange } from '../src/games/shared-model.js';
import { createCafe, cafeAction } from '../src/games/cafe.js';
import { createPost, postAction } from '../src/games/post.js';
import { createSprings, springsAction } from '../src/games/springs.js';
import { createBouquet, bouquetAction } from '../src/games/flowers.js';
import { createAdventure, adventureAction } from '../src/games/adventure.js';
import { createJigsaw, jigsawAction } from '../src/games/jigsaw.js';
import { createFishing, fishingAction, fishingTick } from '../src/games/fishing.js';
import { createRunner, runnerAction, runnerTick, runnerObstacle } from '../src/games/runner.js';
import { createRhythm, rhythmAction, rhythmTick } from '../src/games/rhythm.js';
import { createMerge, mergeAction, mergeTick } from '../src/games/merge.js';

test('a garden cutting is harvested once and clock rollback cannot kill it', () => {
  let state = createGarden();
  state = tendGarden(state, 'plant', { flower: 'cosmos', cell: 0, now: 5000 });
  state = tendGarden(state, 'water', { cell: 0, now: 4000 });
  assert.equal(tendGarden(state, 'harvest', { cell: 0, now: 4000 }), state);
  state = tendGarden(state, 'harvest', { cell: 0, now: 50000 });
  assert.deepEqual(state.cuttings, { cosmos: 1 });
  assert.equal(tendGarden(state, 'harvest', { cell: 0, now: 50000 }), state);
});

test('wardrobe respects the item slot and locked cosmetics', () => {
  assert.deepEqual(outfitChange({}, 'hat', 'cap-paper', []), { hat: 'cap-paper' });
  assert.deepEqual(outfitChange({}, 'bow', 'cap-paper', []), {});
  assert.deepEqual(outfitChange({}, 'hat', 'cap-pond', []), {});
  assert.deepEqual(outfitChange({}, 'hat', 'cap-pond', ['cap-pond']), { hat: 'cap-pond' });
});

test('room rejects occupied cells and restores the previous arrangement with undo', () => {
  let state = createRoom();
  state = editRoom(state, 'place', { cell: 0, item: 'low-table' });
  assert.equal(editRoom(state, 'place', { cell: 0, item: 'lamp' }), state);
  state = editRoom(state, 'move', { from: 0, cell: 5 });
  assert.equal(state.layouts[0][5].id, 'low-table');
  state = editRoom(state, 'undo');
  assert.equal(state.layouts[0][0].id, 'low-table');
  assert.equal(state.layouts[0][5], undefined);
});

test('café corrects a mistaken cup before serving a valid order', () => {
  let state = createCafe(3);
  state = cafeAction(state, 'ingredient', 'cocoa');
  assert.equal(cafeAction(state, 'serve').served, 0);
  state = cafeAction(state, 'clear');
  state = cafeAction(cafeAction(state, 'ingredient', 'tea'), 'ingredient', 'lime');
  state = cafeAction(state, 'serve');
  assert.equal(state.served, 1);
  assert.deepEqual(state.book, ['lime-tea']);
});

test('post office accepts the matching address only after sorting', () => {
  let state = createPost();
  assert.equal(postAction(state, 'deliver', 'baker').delivered.length, 0);
  state = postAction(state, 'sort', 'pantry');
  assert.equal(postAction(state, 'deliver', 'gardener').delivered.length, 0);
  assert.equal(postAction(state, 'deliver', 'baker').delivered.length, 1);
});

test('spring setup is reversible and comfort responds to placed towels', () => {
  let state = createSprings();
  state = springsAction(state, 'place', { cell: 0, item: 'towels' });
  assert.equal(state.cells[0][0], 'towels');
  assert.equal(springsAction(state, 'undo').cells[0][0], undefined);
  assert.equal(springsAction(state, 'temperature', 15), state);
});

test('a bouquet order considers wrapping, ribbon and bloom counts', () => {
  let state = createBouquet();
  state = bouquetAction(bouquetAction(state, 'add', 'cosmos'), 'add', 'cosmos');
  state = bouquetAction(state, 'add', 'poppy');
  state = bouquetAction(state, 'check');
  assert.equal(state.completed.length, 0);
  state = bouquetAction(state, 'wrap', 'vellum');
  state = bouquetAction(state, 'ribbon', 'rose');
  state = bouquetAction(state, 'check');
  assert.deepEqual(state.completed, [0]);
});

test('adventure first level requires both environmental puzzles and the exit', () => {
  let state = createAdventure();
  for (const key of ['right', 'use', 'up', 'right', 'right', 'use', 'right', 'right', 'use']) {
    state = adventureAction(state, key);
  }
  assert.equal(state.done, true);
  assert.equal(state.completed.length, 1);
});

test('jigsaw rejects the wrong slot and can snap all 12 pieces', () => {
  let state = createJigsaw(11);
  assert.equal(jigsawAction(state, 'place', { piece: 0, cell: 1 }).placed.length, 0);
  for (let piece = 0; piece < 12; piece++) state = jigsawAction(state, 'place', { piece, cell: piece });
  assert.equal(state.placed.length, 12);
});

test('fish can escape an early reel and a cue-window reel fills the collection once', () => {
  let state = createFishing(17);
  state = fishingAction(state, 'reel');
  state = fishingAction(state, 'reel');
  assert.equal(state.phase, 'early');
  state = fishingAction(state, 'reel');
  state = fishingTick(state, state.biteAt + 0.01);
  assert.equal(state.phase, 'bite');
  state = fishingAction(state, 'reel');
  assert.equal(state.phase, 'caught');
  assert.equal(state.caught.length, 1);
});

test('runner seeds produce predictable, separated obstacles and collision ends a run', () => {
  assert.deepEqual(runnerObstacle(17, 5), runnerObstacle(17, 5));
  assert.ok(runnerObstacle(17, 6).at - runnerObstacle(17, 5).at >= 145);
  let state = runnerAction(createRunner(17), 'start');
  for (let step = 0; step < 700; step++) state = runnerTick(state, 1 / 60);
  assert.equal(state.phase, 'over');
});

test('rhythm scores one lane tap once and finishes after all notes', () => {
  let state = rhythmAction(createRhythm(), 'start');
  state = rhythmTick(state, 1);
  state = rhythmAction(state, 'lane', 0);
  assert.equal(state.hits, 1);
  assert.equal(rhythmAction(state, 'lane', 0).hits, 1);
  assert.equal(rhythmTick(state, 30).phase, 'done');
});

test('merge drops matching fruit into a higher tier with a bounded tray', () => {
  let state = createMerge(17);
  state = mergeAction(state, 'drop');
  for (let step = 0; step < 200; step++) state = mergeTick(state, 1 / 60);
  state = mergeAction(state, 'drop');
  for (let step = 0; step < 200; step++) state = mergeTick(state, 1 / 60);
  assert.equal(state.objects.length, 1);
  assert.equal(state.objects[0].tier, 1);
});

test('all three ponds offer four collectible fish without a rarity grind', () => {
  let state = createFishing(82);
  const got = new Set();
  for (let pond = 0; pond < 3; pond++) {
    state = fishingAction(state, 'pond', pond);
    for (let trip = 0; trip < 4; trip++) {
      state = fishingAction(state, 'reel');
      state = fishingTick(state, state.biteAt + 0.02);
      state = fishingAction(state, 'reel');
      got.add(state.latest);
    }
  }
  assert.equal(got.size, 12);
  assert.equal(state.caught.length, 12);
});

test('adventure later levels remain solvable and keep earlier completions', () => {
  let state = createAdventure({ completed: [0] });
  const routes = [
    ['up', 'left', 'use', 'up', 'left', 'left', 'use', 'left', 'left', 'use'],
    ['right', 'down', 'use', 'right', 'down', 'right', 'use', 'right', 'right', 'down', 'use']
  ];
  for (const [index, route] of routes.entries()) {
    state = adventureAction(state, 'level', index + 1);
    for (const action of route) state = adventureAction(state, action);
    assert.equal(state.done, true);
  }
  assert.deepEqual(state.completed, [0, 1, 2]);
});

test('jigsaw keeps independent 24- and 48-piece progress when changing pictures and restoring', () => {
  let state = createJigsaw(87);
  state = jigsawAction(state, 'scene', 2);
  state = jigsawAction(state, 'size', '24');
  state = jigsawAction(state, 'place', { piece: 23, cell: 23 });
  state = jigsawAction(state, 'size', '48');
  state = jigsawAction(state, 'place', { piece: 47, cell: 47 });
  state = createJigsaw(87, state);
  assert.deepEqual(state.placed, [47]);
  state = jigsawAction(state, 'size', '24');
  assert.deepEqual(state.placed, [23]);
});

test('an uninterrupted runner continues through the save-coordinate boundary', () => {
  const before = createRunner(17, { phase: 'run', practice: true, distance: 89999.5 });
  const after = runnerTick(before, 1 / 60);
  assert.equal(after.phase, 'run');
  assert.equal(after.laps, 1);
  assert.ok(after.distance > 0 && after.distance < 2);
  assert.deepEqual(createRunner(17, after), after);
});
