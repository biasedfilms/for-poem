import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeBackup, decodeBackup, openBackup, restoreBackup } from '../src/core/backup.js';

const device = {
  entries: async store=>store==='privateNotes'?[['sample',{text:'demo-note'}]]:[],
  commit: async()=>{}
};
test('explicit backup contains only the selected category and excludes sync credentials',async()=>{
  const backup=await encodeBackup(device,['notes','syncLocal']);
  assert.deepEqual(Object.keys(backup.records),['privateNotes']);
  assert.equal((await decodeBackup(backup)).records.privateNotes[0][1].text,'demo-note');
});
test('backs up media with a checksum and rejects altered media',async()=>{
  const backup=await encodeBackup({entries:async store=>store==='privateBlobs'?[['sample',new Blob(['demo'],{type:'image/png'})]]:[]},['media']);
  assert.equal(await (await decodeBackup(backup)).records.privateBlobs[0][1].text(),'demo');
  backup.records.privateBlobs[0][1].content='AAAAAAAA';
  await assert.rejects(()=>decodeBackup(backup));
});


test('exports respect the same UTF-8 file-size limit as imports', async () => {
  const notes = Array.from({ length: 10 }, (_, index) => [`note-${index}`, { text: '€'.repeat(1024 * 1024) }]);
  const oversized = { entries: async () => notes };
  await assert.rejects(encodeBackup(oversized, ['notes']), /Backup exceeds size limit/);
  const text = '€'.repeat(2048);
  const accepted = await encodeBackup({ entries: async () => [['note', { text }]] }, ['notes']);
  const portable = await openBackup(new Blob([JSON.stringify(accepted)], { type: 'application/json' }));
  assert.equal(portable.records.privateNotes[0][1].text, text);
});


test('backup import rejects malformed gallery, calendar and file records before restore', async () => {
  const data = { format: 'for-poem-backup', version: 1 };
  for (const records of [
    { gallery: [['album', { type: 'album', name: 17 }]] },
    { privateCalendar: [['date', { title: 'Sample event', date: ['2026-12-07'] }]] },
    { privateCalendar: [['date', { title: 'Sample event', date: '2026-02-30' }]] },
    { virtualFiles: [['first', { type: 'folder', name: 'First', parentId: 'second' }], ['second', { type: 'folder', name: 'Second', parentId: 'first' }]] },
  ]) {
    await assert.rejects(decodeBackup({ ...data, records }), /Invalid backup/u);
  }
  const records = {
    gallery: [['album', { schemaVersion: 1, type: 'album', name: 'Family album' }]],
    privateCalendar: [['date', { schemaVersion: 1, title: 'Sample event', date: '2026-12-07', allDay: true, time: null, duration: null, startsAt: null }]],
    virtualFiles: [['folder', { schemaVersion: 1, type: 'folder', name: 'Desktop', parentId: 'root' }]],
  };
  assert.deepEqual((await decodeBackup({ ...data, records })).records, records);
});


test('selected stores restore supported writing, workspace, calendar, media and game records', async () => {
  const image = new Blob(['image fixture'], { type: 'image/png' });
  const audio = new Blob(['audio fixture'], { type: 'audio/wav' });
  const schemaVersion = 1;
  const timestamp = '2026-12-07T10:30:00.000Z';
  const stores = {
    preferences: [['main', { locale: 'id', theme: 'tea', musicVolume: 0.5, dock: ['letters'], petName: 'Fixture' }]],
    layout: [['windows', { bounds: { letters: { x: 0, y: 0, w: 0.7, h: 0.5 } }, open: [{ id: 'letters', minimized: false }] }]],
    pet: [['main', { trait: 'calm', interactions: 5, outfitIds: { hat: 'cap-paper' } }]],
    catalog: [['music-box-gift', 'kept'], ['cap-pond', { unlocked: true, unlockVersion: 1 }]],
    gameSaves: [['fishing:main', { schemaVersion, state: { pond: 0, caught: ['lapis'] }, seed: 5, score: 1 }]],
    garden: [['main', { layout: 0, beds: [{ 0: { flower: 'cosmos', plantedAt: 1, watered: true } }, {}], cuttings: { cosmos: 1 }, arrangement: ['cosmos'] }]],
    room: [['main', { layout: 0, layouts: [{ 0: { id: 'low-table', rotation: 0 } }, {}], floors: ['oak', 'tile'], walls: ['plaster', 'rose'], undo: null }]],
    privateNotes: [['note', { schemaVersion, title: 'Note fixture', text: 'A note', color: 'cream', pinned: false, position: 1, updatedAt: timestamp }]],
    privateJournal: [['entry', { schemaVersion, title: 'Journal fixture', body: 'An entry', mood: 'quiet', date: timestamp }]],
    privateCalendar: [['event', { schemaVersion, title: 'Event fixture', date: '2026-12-07', time: '10:30', duration: 1440, allDay: false, zone: 'UTC', startsAt: Date.parse(timestamp) }]],
    virtualFiles: [['folder', { schemaVersion, type: 'folder', parentId: 'root', name: 'Folder' }], ['file', { schemaVersion, type: 'file', parentId: 'folder', name: 'Sample.png', blob: image }]],
    privateBlobs: [['wallpaper', image]],
    gallery: [['album', { schemaVersion, type: 'album', name: 'Album' }], ['image', { schemaVersion, type: 'image', albumId: 'album', name: 'Image', original: image, preview: image, thumbnail: image }]],
    drawings: [['draft', { schemaVersion, name: 'Sketch', strokes: [{ tool: 'pencil', color: '#102030', width: 2, points: [[12, 20, 0.5]] }] }]],
    music: [['preferences', { schemaVersion, selected: 'audio', queueOrder: ['audio'], volume: 0.4 }], ['audio', { schemaVersion, name: 'Audio.wav', blob: audio, saved: true }]],
    focusSessions: [['active', { schemaVersion, focus: 25, break: 5, timer: { mode: 'focus', duration: 1500000, remaining: 1000000, startedAt: null, endsAt: null } }]],
  };
  const selections = ['workspace', 'play', 'notes', 'journal', 'calendar', 'files', 'media', 'focus'];
  const encoded = await encodeBackup({ entries: async store => stores[store] }, selections);
  const decoded = await openBackup(new Blob([JSON.stringify(encoded)]));
  assert.deepEqual(decoded.records, stores);
  let committed;
  await restoreBackup({ commit: async changes => { committed = changes; } }, decoded, ['notes', 'calendar']);
  assert.deepEqual(committed.map(change => change.store), ['privateNotes', 'privateCalendar']);
  await assert.rejects(restoreBackup({ commit: () => assert.fail('must not commit invalid records') }, {
    records: { gallery: [['bad', { type: 'album', name: false }]] },
  }, ['media']), /Invalid backup record/u);
});
test('binary storage preserves nested media and reads existing Blob records',async()=>{
  const {encodeStored,decodeStored}=await import('../src/core/binary-storage.js');
  const blob=new Blob(['safe binary fixture'],{type:'text/plain'});
  const record={blob,nested:[{media:blob}],title:'Fixture'};
  const encoded=await encodeStored(record);
  assert.ok(encoded.blob.bytes instanceof ArrayBuffer);
  assert.equal(encoded.blob instanceof Blob,false);
  const restored=decodeStored(structuredClone(encoded));
  assert.equal(await restored.blob.text(),'safe binary fixture');
  assert.equal(restored.blob.type,'text/plain');
  assert.equal(await restored.nested[0].media.text(),'safe binary fixture');
  assert.equal(decodeStored(blob),blob);
});
