import { expect, test } from '@playwright/test';

const ids = ['fishing', 'dress-up', 'cafe', 'garden', 'rhythm', 'runner', 'adventure', 'merge', 'room', 'jigsaw', 'post-office', 'hot-springs', 'flower-shop'];
const arcade = page => page.locator('.app-window[data-app="arcade"]');
const key = (scope, id) => scope.locator(`[data-game-control="${id}"]`);

async function start(page, mobile = false) {
  await page.goto('/');
  const skip = page.getByRole('button',{name:'Skip opening',exact:true});
  const openDesktop = page.getByRole('button', { name: 'Open desktop', exact: true });
  await expect.poll(async () => await skip.isVisible() || await openDesktop.isVisible()).toBe(true);
  if (await skip.isVisible()) await skip.click();
  await openDesktop.click();
  const gift = page.locator('.app-window[data-app="music-box"]');
  await gift.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('.app-grid [data-launch="arcade"]').click();
  const app = arcade(page);
  await expect(app.getByRole('heading', { name: 'The Arcade' })).toBeVisible();
  if (!mobile) await app.getByRole('button', { name: 'Maximize or restore' }).click();
  return app;
}

async function enter(app, id) {
  await key(app, `open-${id}`).click();
  const game = app.locator(`.arc-game.game-${id}`);
  await expect(game).toBeVisible();
  return game;
}

async function exit(app) {
  await key(app, 'back').click();
  await expect(app.getByRole('heading', { name: 'The Arcade' })).toBeVisible();
}

test('every Arcade board opens on the desktop and narrow mobile', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const app = await start(page);
  await expect(app.locator('[data-game-control^="open-"]')).toHaveCount(13);
  if (testInfo.project.name === 'Chromium') await testInfo.attach('arcade-desktop', { body: await app.screenshot(), contentType: 'image/png' });
  for (const id of ids) {
    const game = await enter(app, id);
    await expect(game.locator('.game-body > *').first()).toBeVisible();
    await exit(app);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  for (const id of ids) {
    const game = await enter(app, id);
    expect(await game.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    if (id === 'runner' && testInfo.project.name === 'Chromium') {
      await testInfo.attach('runner-mobile', { body: await app.screenshot(), contentType: 'image/png' });
    }
    await exit(app);
  }
  expect(errors).toEqual([]);
});

test('wardrobe and room persist, and one harvest is shared by both garden entry points', async ({ page }) => {
  const app = await start(page);
  const dress = await enter(app, 'dress-up');
  await key(dress, 'wardrobe-cap-paper').click();
  await key(dress, 'discard').click();
  await expect(key(dress, 'equip')).toBeDisabled();
  await key(dress, 'wardrobe-cap-paper').press('Enter');
  await key(dress, 'equip').click();
  await expect(dress.getByRole('status')).toHaveText('Outfit saved.');
  await exit(app);
  const room = await enter(app, 'room');
  await key(room, 'place').click();
  await expect(key(room, 'room-0')).toHaveAttribute('aria-label', '1. Low table');
  await key(room, 'move').click();
  await key(room, 'room-5').click();
  await expect(key(room, 'room-5')).toHaveAttribute('aria-label', '6. Low table');
  await key(room, 'undo').click();
  await expect(key(room, 'room-0')).toHaveAttribute('aria-label', '1. Low table');
  await exit(app);
  const garden = await enter(app, 'garden');
  await page.clock.install();
  await key(garden, 'plant').click();
  await key(garden, 'water').click();
  await expect(key(garden, 'water')).toBeDisabled();
  await page.clock.fastForward(26000);
  await expect(key(garden, 'harvest')).toBeEnabled();
  await key(garden, 'harvest').click();
  await expect(key(garden, 'vase-cosmos')).toHaveText('Cosmos · 1');
  await exit(app);
  await app.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('.app-grid [data-launch="garden"]').click();
  await expect(page.locator('.app-window[data-app="garden"] [data-game-control="vase-cosmos"]')).toHaveText('Cosmos · 1');
});

test('the café serves all eight recipes and the post office delivers all six letters', async ({ page }) => {
  const app = await start(page);
  const cafe = await enter(app, 'cafe');
  await key(cafe, 'ingredient-cocoa').click();
  await key(cafe, 'serve').click();
  await expect(cafe.getByRole('status')).toHaveText('The ingredients don’t match the ticket yet.');
  await key(cafe, 'cafe-clear').click();
  for (let order = 0; order < 8; order++) {
    const ingredients = (await cafe.locator('.game-ticket p').last().innerText()).split(' · ');
    for (const name of ingredients) await cafe.getByRole('button', { name, exact: true }).click();
    await key(cafe, 'serve').click();
  }
  await expect(cafe.getByRole('status')).toHaveText('All eight orders served. The recipe book is yours to keep.');
  await exit(app);
  const post = await enter(app, 'post-office');
  const addresses = [
    ['pantry', null, 'baker'], ['garden', 'baker', 'gardener'], ['music', 'reader', 'musician'],
    ['pond', 'gardener', 'fisher'], ['workshop', 'fisher', 'potter'], ['library', 'musician', 'reader']
  ];
  for (const [index, [bag, stop, recipient]] of addresses.entries()) {
    await key(post, `sort-${bag}`).click();
    if (stop) await key(post, `visit-${stop}`).click();
    await key(post, `deliver-${recipient}`).click();
    await expect(post.getByText(`${index + 1}/6 delivered`)).toBeVisible();
    if (index < 5) await key(post, 'next-letter').click();
  }
  await exit(app);
  await key(app, 'arcade-collection').click();
  await expect(app.locator('.arcade-collection li').filter({ hasText: 'Post satchel' })).toContainText('Unlocked');
});

test('jigsaw snaps pieces and resumes after resize; an adventure uses keyboard controls', async ({ page }) => {
  const app = await start(page);
  const puzzle = await enter(app, 'jigsaw');
  await key(puzzle, 'jigsaw-hint').click();
  await puzzle.locator('[data-hint="true"]').click();
  await expect(puzzle.getByText('1/12 pieces placed')).toBeVisible();
  await exit(app);
  await page.setViewportSize({ width: 390, height: 830 });
  await enter(app, 'jigsaw');
  await expect(puzzle.getByText('1/12 pieces placed')).toBeVisible();
  for (let piece = 1; piece < 12; piece++) {
    await key(puzzle, 'jigsaw-hint').click();
    await puzzle.locator('[data-hint="true"]').click();
  }
  await expect(puzzle.getByRole('status')).toHaveText('The picture is complete.');
  await exit(app);
  const adventure = await enter(app, 'adventure');
  for (const action of ['ArrowRight', 'e', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'e', 'ArrowRight', 'ArrowRight', 'e']) await page.keyboard.press(action);
  await expect(adventure.getByRole('status')).toHaveText('You found the way through.');
});

test('a bath is completed and a bouquet order exports a local PNG', async ({ page }) => {
  const app = await start(page);
  const baths = await enter(app, 'hot-springs');
  await key(baths, 'place').click();
  await key(baths, 'spring-4').click();
  await key(baths, 'bath-item').selectOption('oranges');
  await key(baths, 'place').click();
  await expect(baths.getByRole('status')).toHaveText('The spring is ready for a quiet soak.');
  await key(baths, 'undo').click();
  await expect(baths.locator('.game-checklist li[data-ready="true"]')).toHaveCount(2);
  await exit(app);
  const shop = await enter(app, 'flower-shop');
  await key(shop, 'bouquet-order').selectOption('0');
  await key(shop, 'flower-cosmos').click();
  await key(shop, 'flower-cosmos').click();
  await key(shop, 'flower-poppy').click();
  await key(shop, 'bouquet-wrap').selectOption('vellum');
  await key(shop, 'bouquet-ribbon').selectOption('rose');
  await key(shop, 'bouquet-check').click();
  await expect(shop.getByRole('status')).toHaveText('The bouquet is ready to hand over.');
  const downloadPromise = page.waitForEvent('download');
  await key(shop, 'bouquet-export').click();
  expect((await downloadPromise).suggestedFilename()).toBe('for-poem-bouquet.png');
});

test('fishing pauses mid-cast and completes; a runner hit and physics merge settle', async ({ page }) => {
  const app = await start(page);
  const fishing = await enter(app, 'fishing');
  await page.clock.install();
  await key(fishing, 'rod').selectOption('2');
  await key(fishing, 'cast-reel').click();
  await key(fishing, 'pause').click();
  await page.clock.fastForward(7000);
  await expect(fishing.getByText('Paused. Continue when you’re ready.')).toBeVisible();
  await key(fishing, 'pause').click();
  let bite = false;
  for (let i = 0; i < 30 && !bite; i++) {
    await page.clock.runFor(160);
    bite = (await fishing.locator('.fishing-pond [role="status"]').innerText()) === 'Bite! Reel now.';
  }
  expect(bite).toBe(true);
  await key(fishing, 'cast-reel').click();
  await expect(fishing.getByRole('heading', { name: 'Fish book · 1/12' })).toBeVisible();
  await exit(app);
  const runner = await enter(app, 'runner');
  await key(runner, 'start-run').click();
  await page.clock.runFor(6500);
  await expect(runner.getByRole('status')).toContainText('That’s the end of this run.');
  await exit(app);
  const merge = await enter(app, 'merge');
  await key(merge, 'drop').click();
  await page.clock.runFor(1500);
  await expect(key(merge, 'drop')).toBeEnabled();
  await key(merge, 'drop').click();
  await page.clock.runFor(1500);
  await expect(merge.getByText('Points 10')).toBeVisible();
});

test('a rhythm run takes keyboard hits, can close, and preserves its result', async ({ page }) => {
  const app = await start(page);
  const rhythm = await enter(app, 'rhythm');
  const time = new Date('2026-01-02T12:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await key(rhythm, 'rhythm-start').dispatchEvent('click');
  const laneKeys = ['d', 'f', 'j', 'k'];
  const tune = [0, 1, 2, 1, 0, 1, 2, 3, 2, 3, 1, 2, 0, 1, 1, 0];
  await page.clock.runFor(1000);
  for (const [index, lane] of tune.entries()) {
    if (index > 0) await page.clock.runFor(540);
    await page.keyboard.press(laneKeys[lane]);
  }
  await page.clock.runFor(1450);
  await expect(rhythm.getByRole('status')).toHaveText('Tune finished.');
  await expect(rhythm.locator('.game-record')).toHaveText('Best 16');
  await page.clock.resume();
  await exit(app);
  await enter(app, 'rhythm');
  await expect(rhythm.getByText('Tune finished.')).toBeVisible();
});

test('the mobile Arcade switches to Bahasa Indonesia and honors reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = await start(page, true);
  await app.locator('.control-close').click();
  await expect(app).toHaveCount(0);
  await expect(page.locator('.desktop-home')).not.toHaveAttribute('inert', '');
  await page.locator('.app-grid [data-launch="settings"]').click();
  const settings = page.locator('.app-window[data-app="settings"]');
  await settings.getByRole('combobox', { name: 'Language', exact: true }).selectOption('id');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await settings.locator('.control-close').click();
  await expect(settings).toHaveCount(0);
  await expect(page.locator('.desktop-home')).not.toHaveAttribute('inert', '');
  await page.locator('.app-grid [data-launch="arcade"]').click();
  await expect(app.getByRole('heading', { name: 'Arkade', exact: true }).last()).toBeVisible();
  await page.setViewportSize({ width: 320, height: 740 });
  const game = await enter(app, 'runner');
  await expect(game.getByRole('button', { name: 'Mulai', exact: true })).toBeVisible();
  await game.getByRole('button', { name: 'Mulai', exact: true }).click();
  await expect(game.locator('.runner-cue')).toHaveText('Jalur lapang');
  await key(game, 'pause').click();
  await expect(game.getByText('Dijeda. Lanjutkan saat siap.')).toBeVisible();
});

test('a shared game can pause and a confirmed reset keeps the earned cosmetic', async ({ page }) => {
  const app = await start(page);
  const room = await enter(app, 'room');
  await key(room, 'pause').click();
  await expect(room.locator('.game-body')).toHaveAttribute('inert', '');
  await key(room, 'pause').click();
  await expect(room.locator('.game-body')).not.toHaveAttribute('inert', '');
  await expect(key(room, 'sound')).toHaveAttribute('aria-pressed', 'false');
  await key(room, 'sound').click();
  await expect(key(room, 'sound')).toHaveAttribute('aria-pressed', 'true');
  await key(room, 'sound').click();
  await exit(app);
  const fishing = await enter(app, 'fishing');
  await page.clock.install();
  await key(fishing, 'rod').selectOption('2');
  async function catchFish() {
    await key(fishing, 'cast-reel').click();
    let bite = false;
    for (let i = 0; i < 30 && !bite; i++) {
      await page.clock.runFor(160);
      bite = (await fishing.locator('.fishing-pond [role="status"]').innerText()) === 'Bite! Reel now.';
    }
    expect(bite).toBe(true);
    await key(fishing, 'cast-reel').click();
    await expect(fishing.getByRole('heading', { name: 'Fish book · 1/12' })).toBeVisible();
    await page.clock.runFor(225);
  }
  await catchFish();
  await expect(page.getByText('Added to your collection: Pond keeper’s hat')).toBeVisible();
  await key(fishing, 'clear-progress').locator('..').locator('summary').click();
  page.once('dialog', dialog => dialog.accept());
  await key(fishing, 'clear-progress').click();
  await expect(fishing.getByRole('heading', { name: 'Fish book · 0/12' })).toBeVisible();
  await expect(fishing.locator('.game-record')).toHaveText('Best 0');
  await page.clock.runFor(4000);
  await key(fishing, 'rod').selectOption('2');
  await catchFish();
  await expect(page.getByText('Added to your collection: Pond keeper’s hat')).toBeHidden();
  await exit(app);
  await key(app, 'arcade-collection').click();
  await expect(app.locator('.arcade-collection li').filter({ hasText: 'Pond keeper’s hat' })).toContainText('Unlocked');
});
