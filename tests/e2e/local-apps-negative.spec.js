import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAioAAAAASUVORK5CYII=', 'base64');
const imageFile = (name) => ({ name, mimeType: 'image/png', buffer: tinyPng });
const action = (root, name) => root.getByRole('button', { name, exact: true });

async function openDesktop(page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await action(page, 'Open desktop').click();
  await action(page.locator('[data-app="music-box"]'), 'Close').click();
}

async function launch(page, id) {
  await page.locator(`.app-grid [data-launch="${id}"]`).click();
  const window = page.locator(`.app-window[data-app="${id}"]`);
  await expect(window.locator('.local-app')).toBeVisible();
  return window;
}

async function fillFolderName(app, name) {
  await action(app, 'New folder').click();
  const dialog = app.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await action(dialog, 'Save').click();
  return dialog;
}

async function createFolder(app, name) {
  const dialog = await fillFolderName(app, name);
  await expect(dialog).toHaveCount(0);
  await expect(action(app, name)).toBeVisible();
}

test('Gallery keeps batch imports on reload and rejects malformed images', async ({ page }, testInfo) => {
  await openDesktop(page);
  let gallery = await launch(page, 'gallery');
  await action(gallery, 'New album').click();
  let dialog = gallery.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Album name' }).fill('Harbor fixtures');
  await action(dialog, 'Save album').click();
  const album = () => gallery.getByRole('combobox', { name: 'Album', exact: true });
  await expect(album().locator('option:checked')).toHaveText('Harbor fixtures');

  const badImage = { name: 'bad-photo.png', mimeType: 'image/png', buffer: Buffer.from('safe invalid fixture') };
  const badType = { name: 'wrong-type.txt', mimeType: 'text/plain', buffer: Buffer.from('safe text fixture') };
  const fixtures=[imageFile('one.png'),imageFile('two.png'),badImage,badType];
  const fixturePaths=fixtures.map(file=>{const path=testInfo.outputPath(file.name);writeFileSync(path,file.buffer);return path;});
  await gallery.locator('input[type=file]').setInputFiles(fixturePaths);
  await expect(gallery.getByText('Some images could not be imported.', { exact: false })).toBeVisible();
  await expect(action(gallery, 'one.png')).toBeVisible();
  await expect(action(gallery, 'two.png')).toBeVisible();
  await expect(action(gallery, badImage.name)).toHaveCount(0);
  await expect(action(gallery, badType.name)).toHaveCount(0);

  await action(gallery, 'Rename album').click();
  dialog = gallery.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Album name' }).fill('Local imports');
  await action(dialog, 'Save album').click();
  await expect(dialog.getByText('Choose a name that is not already used.')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Album name' }).fill('Renamed harbor fixtures');
  await action(dialog, 'Save album').click();
  await expect(album().locator('option:checked')).toHaveText('Renamed harbor fixtures');

  await page.reload();
  gallery = await launch(page, 'gallery');
  await album().selectOption({ label: 'Renamed harbor fixtures' });
  await expect(action(gallery, 'one.png')).toBeVisible();
  await expect(action(gallery, 'two.png')).toBeVisible();
  await action(gallery, 'Delete album').click();
  await action(gallery.getByRole('dialog'), 'Delete').click();
  await expect(album().locator('option:checked')).toHaveText('Local imports');
  await expect(album().locator('option', { hasText: 'Renamed harbor fixtures' })).toHaveCount(0);
  await expect(action(gallery, 'two.png')).toBeVisible();

  await action(gallery, 'one.png').click();
  await action(gallery.getByRole('dialog'), 'Delete image').click();
  await action(gallery.getByRole('dialog'), 'Delete').click();
  await expect(action(gallery, 'one.png')).toHaveCount(0);
  await expect(action(gallery, 'two.png')).toBeVisible();
});

test('Journal reloads its entry and requires confirmation to delete it', async ({ page }) => {
  await openDesktop(page);
  let journal = await launch(page, 'journal');
  await action(journal, 'New entry').click();
  await journal.getByRole('textbox', { name: 'Title', exact: true }).fill('Private fixture entry');
  await journal.getByRole('textbox', { name: 'Entry', exact: true }).fill('Local text from a safe test fixture.');
  await journal.getByRole('combobox', { name: 'Mood', exact: true }).selectOption('quiet');
  await action(journal, 'Save now').click();
  await expect(journal.getByText('Saved on this device.')).toBeVisible();

  await page.reload();
  journal = await launch(page, 'journal');
  await action(journal, 'Private fixture entry').click();
  await expect(journal.getByRole('textbox', { name: 'Entry', exact: true })).toHaveValue('Local text from a safe test fixture.');
  await expect(journal.getByRole('combobox', { name: 'Mood', exact: true })).toHaveValue('quiet');
  await expect(journal.locator('time')).toBeVisible();
  await action(journal, 'Delete').click();
  await action(journal.getByRole('dialog'), 'Cancel').click();
  await expect(journal.getByRole('textbox', { name: 'Entry', exact: true })).toHaveValue('Local text from a safe test fixture.');

  await action(journal, 'Delete').click();
  await action(journal.getByRole('dialog'), 'Delete').click();
  await expect(action(journal, 'Private fixture entry')).toHaveCount(0);
  await page.reload();
  journal = await launch(page, 'journal');
  await expect(journal.getByText('Nothing written yet.')).toBeVisible();
});

test('Calendar crosses the year boundary and keeps the chosen date in day and list views', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2025-12-31T08:00:00Z'));
  await openDesktop(page);
  const calendar = await launch(page, 'calendar');
  await expect(calendar.getByText('December 2025', { exact: true })).toBeVisible();
  await calendar.getByRole('button', { name: /Wednesday, December 31, 2025/ }).press('ArrowRight');
  await expect(calendar.getByText('January 2026', { exact: true })).toBeVisible();
  await action(calendar, 'New event').click();
  const form = calendar.getByRole('dialog');
  await expect(form.getByLabel('Date', { exact: true })).toHaveValue('2026-01-01');
  await form.getByRole('textbox', { name: 'Title', exact: true }).fill('Year boundary fixture');
  await action(form, 'Save event').click();
  const view = calendar.getByRole('combobox', { name: 'View', exact: true });
  await view.selectOption('day');
  await expect(action(calendar, 'Year boundary fixture')).toBeVisible();
  await view.selectOption('list');
  await expect(action(calendar, 'Year boundary fixture')).toBeVisible();
  await action(calendar, 'Previous month').click();
  await expect(calendar.getByText('December 2025', { exact: true })).toBeVisible();
  await expect(action(calendar, 'Year boundary fixture')).toHaveCount(0);
});

test.describe('Calendar daylight-saving time', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('rejects a skipped local time and saves a valid time on the same date', async ({ page }) => {
    await openDesktop(page);
    const calendar = await launch(page, 'calendar');
    await action(calendar, 'New event').click();
    const form = calendar.getByRole('dialog');
    await form.getByRole('textbox', { name: 'Title', exact: true }).fill('DST test appointment');
    await form.getByLabel('Date', { exact: true }).fill('2026-03-08');
    await form.getByRole('checkbox', { name: 'All day', exact: true }).uncheck();
    await form.getByLabel('Time', { exact: true }).fill('02:30');
    await action(form, 'Save event').click();
    await expect(form.getByText('That time is unavailable on this date in your time zone.')).toBeVisible();
    await form.getByLabel('Time', { exact: true }).fill('03:30');
    await action(form, 'Save event').click();
    await expect(action(calendar, 'DST test appointment')).toBeVisible();
    await expect(calendar.getByText('03:30 · 60 min · America/New_York')).toBeVisible();
  });
});

test('Files moves an entire subtree and rejects a cycle and duplicate sibling names', async ({ page }, testInfo) => {
  await openDesktop(page);
  let files = await launch(page, 'files');
  await createFolder(files, 'Fixture source');
  await createFolder(files, 'Fixture destination');
  const duplicate = await fillFolderName(files, 'fixture SOURCE');
  await expect(duplicate.getByText('Choose a valid name that is available in this folder.')).toBeVisible();
  await action(duplicate, 'Cancel').click();
  const sourceId = await action(files, 'Fixture source').getAttribute('data-file-id');
  await action(files, 'Open folder Fixture source').click();
  await createFolder(files, 'Fixture child');
  const childId = await action(files, 'Fixture child').getAttribute('data-file-id');
  await action(files, 'Open folder Fixture child').click();
  const leaf = { name: 'fixture-leaf.txt', mimeType: 'text/plain', buffer: Buffer.from('safe subtree fixture') };
  const leafPath=testInfo.outputPath(leaf.name);writeFileSync(leafPath,leaf.buffer);
  await files.locator('input[type=file]').setInputFiles(leafPath);
  await expect(action(files, leaf.name)).toBeVisible();
  const leafId = await action(files, leaf.name).getAttribute('data-file-id');

  await action(files, 'All files').click();
  await action(files, 'Fixture source').click();
  await action(files, 'Move').click();
  await action(files, 'Open folder Fixture source').click();
  await action(files, 'Open folder Fixture child').click();
  await action(files, 'Move here').click();
  await expect(files.getByText('Choose a destination outside that folder.')).toBeVisible();
  await action(files, 'All files').click();
  await action(files, 'Open folder Fixture destination').click();
  await createFolder(files, 'Fixture source');
  await action(files, 'Move here').click();
  await expect(files.getByText('An item already has that name here.')).toBeVisible();
  await action(files, 'Fixture source').click();
  await action(files, 'Rename').click();
  const rename = files.getByRole('dialog');
  await rename.getByRole('textbox', { name: 'Name', exact: true }).fill('Fixture placeholder');
  await action(rename, 'Save').click();
  await expect(action(files, 'Fixture placeholder')).toBeVisible();
  await action(files, 'Move here').click();
  await expect(action(files, 'Fixture source')).toHaveAttribute('data-file-id', sourceId);

  await page.reload();
  files = await launch(page, 'files');
  await expect(action(files, 'Open folder Fixture source')).toHaveCount(0);
  await action(files, 'Open folder Fixture destination').click();
  await expect(action(files, 'Fixture source')).toHaveAttribute('data-file-id', sourceId);
  await action(files, 'Open folder Fixture source').click();
  await expect(action(files, 'Fixture child')).toHaveAttribute('data-file-id', childId);
  await action(files, 'Open folder Fixture child').click();
  await expect(action(files, leaf.name)).toHaveAttribute('data-file-id', leafId);
});

function wavFixture() {
  const buffer = Buffer.alloc(44 + 352800);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(44100, 24);
  buffer.writeUInt32LE(88200, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  return buffer;
}

test('Music recovers from a bad codec and replays the saved queue on an offline reload', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'This case exercises Chromium audio playback and the installed worker offline.');
  await openDesktop(page);
  let music = await launch(page, 'music');
  await music.getByRole('checkbox', { name: 'Keep new imports on this device' }).check();
  await music.locator('input[type=file]').setInputFiles([
    { name: 'fixture-bad.wav', mimeType: 'audio/wav', buffer: Buffer.from('bad codec fixture') },
    { name: 'fixture-good.wav', mimeType: 'audio/wav', buffer: wavFixture() },
  ]);
  await action(music, 'fixture-bad').click();
  await expect(music.getByText('This device can’t decode that audio file.')).toBeVisible();
  await action(music, 'fixture-good').click();
  await expect(action(music, 'Pause')).toBeVisible();
  await action(music, 'Pause').click();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  try {
    await context.setOffline(true);
    await page.reload();
    music = await launch(page, 'music');
    await expect(music.locator('.local-track .local-list-item')).toHaveText(['fixture-bad', 'fixture-good']);
    await action(music, 'Play').click();
    await expect(action(music, 'Pause')).toBeVisible();
    await expect.poll(() => music.locator('audio').evaluate((audio) => audio.currentTime)).toBeGreaterThan(0);
  } finally {
    await context.setOffline(false);
  }
});
