import assert from 'node:assert/strict';
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function openDesktop(page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Skip opening',exact:true}).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.locator('[data-app="music-box"] .control-close').click();
}

test('local apps complete the browser workflows without sending private content', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'This smoke covers the Chromium AudioContext and simulated camera');
  test.setTimeout(50_000);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (constraints.audio !== false || !constraints.video) throw new Error('Unexpected media request');
      const source = document.createElement('canvas');
      source.width = 640;
      source.height = 480;
      const context = source.getContext('2d');
      const stream = source.captureStream(30);
      window.testCameraTrack = stream.getVideoTracks()[0];
      context.fillStyle = '#94676e';
      context.fillRect(0, 0, source.width, source.height);
      const timer = setInterval(() => {
        if (stream.getVideoTracks()[0].readyState === 'ended') {
          clearInterval(timer);
          return;
        }
        context.fillRect(0, 0, source.width, source.height);
      }, 35);
      return stream;
    };
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let outgoing = [];
  const escaped = [];
  page.on('request', (request) => {
    const url = request.url();
    outgoing.push(url);
    if (['Local test journal body', 'Local test note', 'safe-fixture.wav'].some((value) =>
      url.includes(value) || request.postData()?.includes(value))) escaped.push(url);
  });
  await openDesktop(page);
  const b = (inApp, name) => inApp.getByRole('button', {name,exact:true});
  async function open(id) {
    await page.locator(`.app-grid [data-launch="${id}"]`).click();
    const app = page.locator(`[data-app="${id}"]`);
    await app.locator('.local-app').waitFor();
    return app;
  }
  async function close(app) { await app.locator('.control-close').click(); }
  async function fillAlreadyVisible(form, title) { await form.getByLabel('Title', {exact:true}).fill(title); }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAioAAAAASUVORK5CYII=', 'base64');
  const audio = Buffer.alloc(44 + 88200);
  audio.write('RIFF',0); audio.writeUInt32LE(audio.length - 8,4); audio.write('WAVEfmt ',8); audio.writeUInt32LE(16,16);
  audio.writeUInt16LE(1,20); audio.writeUInt16LE(1,22); audio.writeUInt32LE(44100,24); audio.writeUInt32LE(88200,28);
  audio.writeUInt16LE(2,32); audio.writeUInt16LE(16,34); audio.write('data',36); audio.writeUInt32LE(88200,40);
  let app = await open('letters');
  await app.getByRole('button', {name:/Make yourself at home/}).click();
  await b(app,'Unfold letter').click();
  await app.getByText('A little space to play, make something, or do nothing for a while. Hope you enjoy it.', {exact:true}).waitFor();
  await b(app,'Archive letter').click();
  await b(app,'Archive').click();
  await app.getByRole('button', {name:/Make yourself at home/}).waitFor();
  await close(app); console.log('PASS Letters public unfold and archive');

  app = await open('notes');
  await b(app,'New note').click();
  await app.getByLabel('Note',{exact:true}).fill('Local test note <b>plain</b>');
  await b(app,'Save now').click();
  await app.getByText('Saved on this device.').waitFor();
  await close(app);
  app = await open('notes');
  await b(app,'Local test note <b>plain</b>').click();
  assert.equal(await app.getByLabel('Note',{exact:true}).inputValue(), 'Local test note <b>plain</b>');
  await b(app,'Delete').click();
  await b(app.getByRole('dialog'),'Delete').click();
  await b(app,'Undo delete').click();
  assert.equal(await app.getByLabel('Note',{exact:true}).inputValue(), 'Local test note <b>plain</b>');
  await close(app); console.log('PASS Notes persistence, safe text, delete and undo');

  app = await open('journal');
  await b(app,'New entry').click();
  await fillAlreadyVisible(app,'Local test journal');
  await app.getByLabel('Entry',{exact:true}).fill('Local test journal body');
  await b(app,'Save now').click();
  await app.getByText('Saved on this device.').waitFor();
  let download = page.waitForEvent('download');
  await b(app,'Export text').click();
  assert.equal((await download).suggestedFilename(), 'journal.txt');
  await close(app); console.log('PASS Journal save/export');

  app = await open('calendar');
  await b(app,'New event').click();
  await fillAlreadyVisible(app,'Local calendar test');
  await app.getByLabel('Date',{exact:true}).fill('2028-02-29');
  await b(app,'Save event').click();
  await b(app,'Local calendar test').waitFor();
  await b(app,'Local calendar test').click();
  assert.equal(await app.getByLabel('Date',{exact:true}).inputValue(),'2028-02-29');
  await b(app,'Cancel').click();
  await close(app); console.log('PASS Calendar leap-date save and reopen');

  app = await open('calculator');
  await app.getByLabel('Expression').fill('2 × (3 + 4) - 10%');
  await app.getByLabel('Expression').press('Enter');
  assert.equal(await app.getByLabel('Expression').inputValue(), '13.9');
  await close(app); console.log('PASS Calculator precedence, percent and Enter');

  app = await open('files');
  await b(app,'New folder').click();
  await app.getByLabel('Name',{exact:true}).fill('Safe local folder');
  await b(app,'Save').click();
  await b(app,'Open folder Safe local folder').click();
  await app.locator('input[type=file]').setInputFiles({name:'safe-test.txt',mimeType:'text/plain',buffer:Buffer.from('test')});
  await b(app,'safe-test.txt').click();
  await b(app,'Copy').click();
  await b(app,'All files').click();
  await b(app,'Paste copy').click();
  await b(app,'safe-test.txt').click();
  await b(app,'Move to Trash').click();
  await b(app,'Trash').click();
  await b(app,'safe-test.txt').click();
  await b(app,'Restore').click();
  await b(app,'All files').click();
  await b(app,'safe-test.txt').waitFor();
  await close(app); console.log('PASS Files folder, import, copy, trash and restore');

  app = await open('gallery');
  await app.locator('input[type=file]').setInputFiles({name:'local-color.png',mimeType:'image/png',buffer:png});
  await b(app,'local-color.png').click();
  const imageDialog = app.getByRole('dialog');
  await b(imageDialog, 'Full screen').click();
  assert.equal(Math.round((await imageDialog.boundingBox()).width), page.viewportSize().width);
  await b(imageDialog, 'Exit full screen').click();
  await imageDialog.getByLabel('Image description').fill('Local image');
  await b(imageDialog,'Save description').click();
  download = page.waitForEvent('download');
  await b(imageDialog,'Download PNG').click();
  assert.equal((await download).suggestedFilename(), 'local-color.png');
  await b(imageDialog,'Close').click();
  await close(app); console.log('PASS Gallery import, viewer, alt and rendered PNG export');

  app = await open('piano');
  await app.locator('.local-app').focus();
  await page.keyboard.down('a');
  await page.keyboard.down('d');
  await page.keyboard.down('g');
  assert.equal(await app.locator('.local-piano-keys [aria-pressed="true"]').count(), 3);
  await page.keyboard.up('a');
  await page.keyboard.up('d');
  await page.keyboard.up('g');
  assert.equal(await app.locator('.local-piano-keys [aria-pressed="true"]').count(), 0);
  await app.getByRole('combobox', { name: 'Octave', exact: true }).selectOption('5');
  await app.getByRole('button',{name:'C5, A',exact:true}).waitFor();
  await b(app,'Sustain').click();
  assert.equal(await b(app,'Sustain').getAttribute('aria-pressed'),'true');
  await app.getByLabel('Two octaves').check();
  await expect(app.locator('.local-piano-keys button')).toHaveCount(25);
  await app.locator('.local-app').focus();
  const chord = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k', 'i', 'l', 'o'];
  for (const key of chord) await page.keyboard.down(key);
  await expect(app.locator('.local-piano-keys [aria-pressed="true"]')).toHaveCount(16);
  for (const key of chord) await page.keyboard.up(key);
  await expect(app.locator('.local-piano-keys [aria-pressed="true"]')).toHaveCount(0);
  await close(app); console.log('PASS Piano chord events, release, octave and sustain control');

  app = await open('music');
  await app.getByLabel('Keep new imports on this device').check();
  const testWav = (name) => ({ name, mimeType: 'audio/wav', buffer: audio });
  await app.locator('input[type=file]').setInputFiles([testWav('safe-fixture.wav'), testWav('safe-second.wav')]);
  await b(app,'Play').click();
  await b(app,'Pause').waitFor();
  await b(app,'Pause').click();
  await close(app);
  app = await open('music');
  await expect(app.locator('.local-track .local-list-item')).toHaveText(['safe-fixture', 'safe-second']);
  await close(app); console.log('PASS Music local WAV playback, pause and persisted queue order');

  app = await open('drawing');
  const canvas = app.locator('canvas');
  const size = await canvas.boundingBox();
  await page.mouse.move(size.x+50,size.y+50);
  await page.mouse.down();
  await page.mouse.move(size.x+120,size.y+90,{steps:6});
  await page.mouse.up();
  await b(app,'Undo').click();
  await b(app,'Redo').click();
  await app.getByLabel('Drawing title').fill('Local drawing');
  await b(app,'Save drawing').click();
  await app.getByText('Drawing saved on this device.').waitFor();
  download = page.waitForEvent('download');
  await b(app,'Export PNG').click();
  assert.equal((await download).suggestedFilename(),'Local drawing.png');
  await app.getByLabel('Drawing title').fill('Drawing draft');
  await close(app);
  app = await open('drawing');
  await expect(app.getByLabel('Drawing title')).toHaveValue('Drawing draft');
  await close(app); console.log('PASS Drawing undo/redo, save, PNG export and draft after reopening');

  app = await open('photo-booth');
  assert.equal(await app.locator('video').evaluate((v) => v.srcObject), null);
  await b(app,'Enable camera').click();
  await expect(b(app, 'Take picture')).toBeEnabled();
  await b(app,'Take picture').click();
  await app.locator('.local-film-frame').waitFor();
  await b(app,'Turn off camera').click();
  assert.equal(await page.evaluate(() => window.testCameraTrack.readyState), 'ended');
  assert.equal(await app.locator('video').evaluate((v) => v.srcObject), null);
  const localImage = (name) => ({name,mimeType:'image/png',buffer:png});
  await app.locator('input[type=file]').setInputFiles([localImage('one.png'),localImage('two.png')]);
  download = page.waitForEvent('download');
  await b(app,'Download strip').click();
  assert.equal((await download).suggestedFilename(),'for-poem-strip.png');
  await close(app); console.log('PASS Photo Booth fake camera consent, stop, import and strip download');

  app = await open('focus');
  await app.getByLabel('Focus minutes').fill('1');
  await b(app,'Start').click();
  await b(app,'Pause').waitFor();
  await b(app,'Pause').click();
  await b(app,'Switch to break').click();
  assert.equal((await app.locator('output').textContent()).trim(),'05:00');
  await close(app); console.log('PASS Focus custom duration and pause, break switching');

  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({json:{
      current:{temperature_2m:24,weather_code:2},
      daily:{time:['2026-12-06'],temperature_2m_max:[27],temperature_2m_min:[19],weather_code:[1]},
  }}));
  app = await open('weather');
  outgoing = [];
  await app.getByLabel('Enable online forecasts').check();
  await app.getByLabel('City').selectOption('jakarta');
  assert.equal(outgoing.filter((url)=>url.includes('open-meteo.com')).length,0);
  await b(app,'Update forecast').click();
  await app.getByText('24°C',{exact:true}).waitFor();
  await app.getByLabel('Units').selectOption('f');
  await app.getByText('75°F',{exact:true}).waitFor();
  await b(app,'Update forecast').click();
  assert.equal(outgoing.filter((url)=>url.includes('open-meteo.com')).length,1);
  await close(app); console.log('PASS Weather mocked provider consent, units and throttled cache');

  assert.deepEqual(errors,[]);
  await page.setViewportSize({width:320,height:568});
  app = await open('piano');
  const overflow = await app.locator('.local-app').evaluate((root) =>
    Math.max(root.scrollWidth - root.clientWidth, root.getBoundingClientRect().right - innerWidth));
  assert.ok(overflow < 2, `overflow ${overflow}`);
  await close(app);
  console.log('PASS 320px piano layout no horizontal overflow');
  assert.deepEqual(escaped, []);
});

test('an unsaved note stays open while switching to Bahasa Indonesia', async ({ page }) => {
  await openDesktop(page);
  await page.locator('.app-grid [data-launch="notes"]').click();
  const openNote = page.locator('[data-app="notes"]');
  await openNote.getByRole('button', { name: 'New note' }).click();
  await openNote.getByLabel('Note', { exact: true }).fill('Draft between languages');
  await page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' }).click();
  await expect(openNote.getByRole('textbox', { name: 'Catatan', exact: true })).toHaveValue('Draft between languages');
});

test('a saved note stays selected through repeated locale changes and reopening', async ({ page }) => {
  await openDesktop(page);
  await page.locator('.app-grid [data-launch="notes"]').click();
  let notes = page.locator('.app-window[data-app="notes"]');
  await notes.getByRole('button', { name: 'New note' }).click();
  await notes.getByLabel('Title', { exact: true }).fill('A saved note');
  await notes.getByLabel('Note', { exact: true }).fill('The exact body remains on this device.');
  await notes.getByRole('button', { name: 'Save now' }).click();

  await page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(notes.getByLabel('Judul', { exact: true })).toHaveValue('A saved note');
  await expect(notes.getByRole('textbox', { name: 'Catatan', exact: true })).toHaveValue('The exact body remains on this device.');
  await expect(notes.getByRole('button', { name: 'A saved note' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: /Switch to English/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(notes.getByLabel('Title', { exact: true })).toHaveValue('A saved note');
  await expect(notes.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue('The exact body remains on this device.');

  await notes.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(notes).toHaveCount(0);
  await page.locator('.app-grid [data-launch="notes"]').click();
  notes = page.locator('.app-window[data-app="notes"]');
  await expect(notes.getByLabel('Title', { exact: true })).toHaveValue('A saved note');
  await expect(notes.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue('The exact body remains on this device.');
});

test('Notes locale remount restores the focused editor and its text selection', async ({ page }) => {
  await openDesktop(page);
  await page.locator('.app-grid [data-launch="notes"]').click();
  const notes = page.locator('.app-window[data-app="notes"]');
  await notes.getByRole('button', { name: 'New note' }).click();
  const body = notes.getByRole('textbox', { name: 'Note', exact: true });
  await body.fill('Keep this caret position.');
  await body.evaluate(node => node.setSelectionRange(5, 9, 'backward'));

  await page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' }).evaluate(node => node.click());
  const localizedBody = notes.getByRole('textbox', { name: 'Catatan', exact: true });
  await expect(localizedBody).toHaveValue('Keep this caret position.');
  await expect(localizedBody).toBeFocused();
  await expect.poll(() => localizedBody.evaluate(node => ({
    start: node.selectionStart,
    end: node.selectionEnd,
    direction: node.selectionDirection,
  }))).toEqual({ start: 5, end: 9, direction: 'backward' });
});

test('Notes and Journal keep separate selections, and a deleted note does not reopen', async ({ page }) => {
  await openDesktop(page);
  await page.locator('.app-grid [data-launch="notes"]').click();
  const notes = page.locator('.app-window[data-app="notes"]');
  await notes.getByRole('button', { name: 'New note' }).click();
  await notes.getByLabel('Title', { exact: true }).fill('Notes selection');
  await notes.getByLabel('Note', { exact: true }).fill('This note stays selected.');
  await notes.getByRole('button', { name: 'Save now' }).click();
  await expect(notes.getByText('Saved on this device.')).toBeVisible();

  await page.locator('.app-grid [data-launch="journal"]').click();
  const journal = page.locator('.app-window[data-app="journal"]');
  await journal.getByRole('button', { name: 'New entry' }).click();
  await journal.getByLabel('Title', { exact: true }).fill('Journal selection');
  await journal.getByLabel('Entry', { exact: true }).fill('This journal entry stays selected.');
  await journal.getByRole('button', { name: 'Save now' }).click();
  await expect(journal.getByText('Saved on this device.')).toBeVisible();

  await page.getByRole('button', { name: 'Ganti ke Bahasa Indonesia' }).click();
  await expect(journal.getByRole('textbox', { name: 'Judul', exact: true })).toHaveValue('Journal selection');
  await expect(journal.getByRole('textbox', { name: 'Tulisan', exact: true })).toHaveValue('This journal entry stays selected.');
  await journal.getByRole('button', { name: 'Tutup', exact: true }).click();

  await page.locator('.app-grid [data-launch="notes"]').click();
  await expect(notes.getByRole('textbox', { name: 'Judul', exact: true })).toHaveValue('Notes selection');
  await expect(notes.getByRole('textbox', { name: 'Catatan', exact: true })).toHaveValue('This note stays selected.');
  await notes.getByRole('button', { name: 'Hapus', exact: true }).click();
  const confirmation = notes.getByRole('dialog');
  await confirmation.getByRole('button', { name: 'Hapus', exact: true }).click();
  await expect(notes.getByText('Belum ada tulisan.', { exact: true })).toBeVisible();

  await notes.getByRole('button', { name: 'Tutup', exact: true }).click();
  await page.locator('.app-grid [data-launch="notes"]').click();
  await expect(notes.getByText('Belum ada tulisan.', { exact: true })).toBeVisible();
  await expect(notes.getByRole('textbox', { name: 'Catatan', exact: true })).toHaveCount(0);
});

test('letter refresh handles withdrawal and opens only explicitly requested private deliveries', async ({ page }) => {
  const publicLetter = {
    id: 'public-language-fixture', type: 'letter', visibility: 'public', revision: 1,
    locales: { en: { title: 'Public test delivery', blocks: [{ type: 'paragraph', text: 'Public fixture.' }] } },
    publishedAt: '2026-12-06T10:00:00Z',
  };
  const privateLetter = {
    ...publicLetter, id: 'recipient-language-fixture', visibility: 'recipient',
    locales: { id: { title: 'Surat contoh pribadi', blocks: [{ type: 'paragraph', text: 'Contoh surat yang aman.' }] } },
  };
  let publicItems = [publicLetter];
  let privateRequests = 0;
  await page.route((url) => url.pathname === '/api/content/public', (route) => route.fulfill({ json: { items: publicItems, next: null } }));
  await page.route((url) => url.pathname === '/api/content/recipient', (route) => {
    privateRequests++;
    return route.fulfill({ json: { items: [privateLetter], next: null, csrf: 'test-fixture' } });
  });
  await openDesktop(page);
  await page.locator('.app-grid [data-launch="letters"]').click();
  const app = page.locator('[data-app="letters"]');
  const refresh = app.getByRole('button', { name: 'Check for letters' });
  await refresh.click();
  await expect(app.getByRole('button', { name: /Public test delivery/ })).toBeVisible();
  publicItems = [{ ...publicLetter, locales: { en: { title: 42, blocks: [] } } }];
  await refresh.click();
  await expect(app.getByText('Public letters couldn’t be refreshed.', { exact: false })).toBeVisible();
  await expect(app.getByRole('button', { name: /Public test delivery/ })).toBeVisible();
  publicItems = [];
  await refresh.click();
  await expect(app.getByRole('button', { name: /Public test delivery/ })).toHaveCount(0);
  expect(privateRequests).toBe(0);
  await app.getByRole('button', { name: 'Open private letters' }).click();
  await expect(app.getByRole('button', { name: /Surat contoh pribadi/ })).toBeVisible();
  expect(privateRequests).toBe(1);
  await app.getByRole('button', { name: /Surat contoh pribadi/ }).click();
  await app.getByRole('button', { name: 'Unfold letter' }).click();
  await expect(app.getByText('Contoh surat yang aman.')).toBeVisible();
  const storedCopies = () => page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('for-poem');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const values = await new Promise((resolve, reject) => {
      const operation = db.transaction('lettersLocal').objectStore('lettersLocal').getAll();
      operation.onsuccess = () => resolve(operation.result);
      operation.onerror = () => reject(operation.error);
    });
    db.close();
    return values.filter((item) => item.saved).length;
  });
  expect(await storedCopies()).toBe(0);
  await app.getByRole('button', { name: 'Save a copy on this device' }).click();
  await expect(app.getByRole('button', { name: 'Remove saved copy' })).toBeVisible();
  expect(await storedCopies()).toBe(1);
});
