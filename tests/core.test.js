import test from 'node:test';
import assert from 'node:assert/strict';
import { phaseAt, constrain, decodePreferences, giftNext } from '../src/core/model.js';
test('phases change at the specified local hours', () => {
  assert.deepEqual([4,5,10,11,16,17,20,21].map(phaseAt), ['midnight','morning','morning','afternoon','afternoon','evening','evening','midnight']);
});
test('saved window bounds remain reachable on a smaller workspace', () => {
  assert.deepEqual(constrain({x:900,y:-30,w:800,h:400}, {w:640,h:380}), {x:0,y:0,w:640,h:380});
});
test('corrupted settings fall back without discarding valid preferences', () => {
  const data = decodePreferences({locale:'id',theme:'<style>',volume:NaN,petName:'  Soya  '});
  assert.equal(data.locale, 'id');
  assert.equal(data.theme, 'blush');
  assert.equal(data.petName, 'Soya');
  assert.equal(data.volume, 0.5);
});
test('the box cannot be kept before the letter and replay has a defined state', () => {
  assert.equal(giftNext('wrapped','keep'), 'wrapped');
  assert.equal(giftNext('letter','keep'), 'kept');
  assert.equal(giftNext('kept','replay'), 'wrapped');
});
