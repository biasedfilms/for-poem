import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, calendarCells, filePathIncludes, remainingTime, cleanFileName } from '../src/apps/local-model.js';

test('calculator uses arithmetic precedence and decimal formatting', () => {
  assert.equal(calculate('2 × (3 + 4) - 10%'), '13.9');
  assert.equal(calculate('0.1 + 0.2'), '0.3');
  assert.equal(calculate('3 × -2'), '-6');
  assert.throws(() => calculate('1 / 0'), RangeError);
  assert.throws(() => calculate('1;alert(1)'), SyntaxError);
  assert.throws(() => calculate('2..3'), SyntaxError);
});

test('calendar produces consecutive local dates around a leap day', () => {
  const dates = calendarCells(2024, 1);
  assert.equal(dates.length, 42);
  assert.equal(dates[0], '2024-01-29');
  assert.equal(dates[31], '2024-02-29');
  assert.equal(dates[32], '2024-03-01');
});

test('virtual file paths detect descendants and corrupt ancestry', () => {
  const entries = new Map([
    ['a', { parentId: 'root' }],
    ['b', { parentId: 'a' }],
    ['c', { parentId: 'b' }],
    ['corrupt', { parentId: 'corrupt' }],
  ]);
  assert.equal(filePathIncludes(entries, 'c', 'a'), true);
  assert.equal(filePathIncludes(entries, 'a', 'c'), false);
  assert.throws(() => filePathIncludes(entries, 'corrupt', 'a'));
  assert.equal(cleanFileName('  Sheet 1  '), 'Sheet 1');
  assert.equal(cleanFileName('../sheet'), '');
});

test('focus countdown reconciles elapsed and rolled-back clock time', () => {
  const timer = { duration: 60_000, remaining: 60_000, startedAt: 90_000, endsAt: 150_000 };
  assert.equal(remainingTime(timer, 110_000), 40_000);
  assert.equal(remainingTime(timer, 10_000), 60_000);
  assert.equal(remainingTime(timer, 160_000), 0);
  assert.equal(remainingTime({ ...timer, endsAt: null, remaining: 5000 }, 1), 5000);
});

test('local audio reads bounded ID3 title and artist frames', async () => {
  const { readMusicMetadata } = await import('../src/apps/local-music-metadata.js');
  const frame = (id, value) => {
    const text = new TextEncoder().encode(value);
    const data = new Uint8Array(11 + text.length);
    data.set(new TextEncoder().encode(id));
    data[7] = text.length + 1;
    data[10] = 3;
    data.set(text, 11);
    return data;
  };
  const title = frame('TIT2', 'An original phrase');
  const artist = frame('TPE1', 'Fixture artist');
  const header = Uint8Array.of(0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, title.length + artist.length);
  assert.deepEqual(await readMusicMetadata(new Blob([header, title, artist])), {
    title: 'An original phrase', artist: 'Fixture artist',
  });
  assert.deepEqual(await readMusicMetadata(new Blob([header, title.subarray(0, 8)])), {});
});
