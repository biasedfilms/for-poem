import { expect, test } from '@playwright/test';

const arcade = page => page.locator('.app-window[data-app="arcade"]');
const control = (scope, id) => scope.locator(`[data-game-control="${id}"]`);

async function openArcade(page) {
  await page.locator('.dock-app[data-launch="arcade"]').click();
  const app = arcade(page);
  await expect(app.getByRole('heading', { name: 'The Arcade' })).toBeVisible();
  return app;
}

async function start(page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await page.getByRole('button', { name: 'Open desktop' }).click();
  await page.locator('.app-window[data-app="music-box"]').getByRole('button', { name: 'Close', exact: true }).click();
  return openArcade(page);
}

async function openGame(app, id) {
  await control(app, `open-${id}`).click();
  const game = app.locator(`.game-${id}`);
  await expect(game).toBeVisible();
  return game;
}

async function walk(game, squares) {
  for (const cell of squares) await control(game, `map-${cell}`).click();
}

async function saveOf(page, id) {
  return page.evaluate(game => new Promise((resolve, reject) => {
    const database = indexedDB.open('for-poem');
    database.onerror = () => reject(database.error);
    database.onsuccess = () => {
      const db = database.result;
      const read = db.transaction('gameSaves', 'readonly').objectStore('gameSaves').get(`${game}:main`);
      read.onsuccess = () => { db.close(); resolve(read.result); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  }), id);
}

async function closeArcade(app) {
  await app.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(app).toHaveCount(0);
}

test('all Adventure maps finish and a repaired map resumes through a hard reload', async ({ page }) => {
  const app = await start(page);
  const map = await openGame(app, 'adventure');
  const checkpoints = map.locator('.game-checklist [data-ready="true"]');

  await walk(map, [11]);
  await expect(map.getByRole('status')).toHaveText('That way is covered. Find another path.');
  await walk(map, [13, 13, 7, 8, 9, 9, 10, 11, 11]);
  await expect(checkpoints).toHaveCount(3);

  await control(map, 'next-map').click();
  await expect(map.getByRole('heading', { name: 'Orchard lane' })).toBeVisible();
  await walk(map, [17, 16, 16]);
  await expect(checkpoints).toHaveCount(1);
  await closeArcade(app);
  await expect.poll(async () => (await saveOf(page, 'adventure'))?.state).toMatchObject({
    level: 1, position: 16, fixed: true, opened: false, completed: [0]
  });

  await page.reload();
  await openGame(await openArcade(page), 'adventure');
  await expect(control(map, 'map-16')).toHaveAttribute('aria-current', 'location');
  await expect(checkpoints).toHaveCount(1);
  await walk(map, [10, 9, 8, 8, 7, 6, 6]);
  await expect(checkpoints).toHaveCount(3);

  await control(map, 'next-map').click();
  await expect(map.getByRole('heading', { name: 'Blue-hour station' })).toBeVisible();
  await walk(map, [1, 7, 7, 8, 14, 15, 15, 16, 17, 23, 23]);
  await expect(checkpoints).toHaveCount(3);
  await expect(map.locator('.game-record')).toHaveText('Best 3');
  await control(map, 'reset-level').click();
  await expect(control(map, 'map-0')).toHaveAttribute('aria-current', 'location');
  await expect(checkpoints).toHaveCount(0);
  await expect(map.locator('.game-record')).toHaveText('Best 3');
  await control(app, 'back').click();
  await control(app, 'arcade-collection').click();
  await expect(app.locator('.arcade-collection li').filter({ hasText: 'Trail cap' })).toContainText('Unlocked');
});

function solveRenderedBoard(game, count) {
  return game.evaluate((root, count) => {
    for (let piece = 0; piece < count; piece++) {
      root.querySelector('[data-game-control="jigsaw-hint"]').click();
      const target = root.querySelector('[data-hint="true"]');
      if (!target) throw new Error(`Fit hint disappeared after ${piece} of ${count} pieces`);
      target.click();
    }
    return [...root.querySelectorAll('[data-filled="true"] svg')].map(piece => {
      const { x, y, width, height } = piece.viewBox.baseVal;
      return [x, y, width, height];
    });
  }, count);
}

const sizes = [
  { count: 12, columns: 4, rows: 3 },
  { count: 24, columns: 6, rows: 4 },
  { count: 48, columns: 8, rows: 6 }
];

async function selectBoard(game, scene, count) {
  await control(game, 'picture').selectOption(String(scene));
  await control(game, 'pieces').selectOption(String(count));
}

test('all 18 Jigsaw boards render distinct crops, solve and restore independently', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 830 });
  const app = await start(page);
  const game = await openGame(app, 'jigsaw');
  const names = await control(game, 'picture').locator('option').allTextContents();
  const reference = game.locator('.jigsaw-reference svg');
  const distinctArt = new Set();
  expect(names).toEqual(['Paper boats', 'A late café', 'Violet windows', 'The orchard trail', 'Letters at dusk', 'Steam and citrus']);
  await control(game, 'reference').click();

  for (const [scene, name] of names.entries()) {
    await control(game, 'picture').selectOption(String(scene));
    await expect(game.locator('.jigsaw-reference figcaption')).toHaveText(name);
    distinctArt.add(await reference.innerHTML());
    for (const { count, columns, rows } of sizes) {
      await control(game, 'pieces').selectOption(String(count));
      await expect(game.getByText(`0/${count} pieces placed`)).toBeVisible();
      const cells = await solveRenderedBoard(game, count);
      expect(cells, `${name}, ${count} pieces`).toHaveLength(count);
      for (const [index, [x, y, width, height]] of cells.entries()) {
        expect(x).toBeCloseTo(index % columns * 480 / columns, 3);
        expect(y).toBeCloseTo(Math.floor(index / columns) * 320 / rows, 3);
        expect(width).toBeCloseTo(480 / columns, 3);
        expect(height).toBeCloseTo(320 / rows, 3);
      }
      await expect(game.getByRole('status')).toHaveText('The picture is complete.');
      await expect(game.locator('.jigsaw-tray button')).toHaveCount(0);
    }
  }
  expect(distinctArt.size).toBe(6);

  await closeArcade(app);
  await expect.poll(async () => (await saveOf(page, 'jigsaw'))?.state.completed.length).toBe(18);
  await page.reload();
  await openGame(await openArcade(page), 'jigsaw');

  for (let scene = 0; scene < names.length; scene++) {
    for (const { count } of sizes) {
      await selectBoard(game, scene, count);
      await expect(game.getByText(`${count}/${count} pieces placed`)).toBeVisible();
    }
  }

  page.once('dialog', dialog => dialog.accept());
  await control(game, 'restart').click();
  await expect(game.getByText('0/48 pieces placed')).toBeVisible();
  await selectBoard(game, 5, 24);
  await expect(game.getByText('24/24 pieces placed')).toBeVisible();
  await selectBoard(game, 0, 48);
  await expect(game.getByText('48/48 pieces placed')).toBeVisible();
});
