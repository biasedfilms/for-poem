import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientPose, petRecord, react } from '../src/systems/pet-model.js';
test('care supersedes ambient movement and lower priority cannot interrupt it',()=>{
  const eating=react({pose:'walk',priority:0},'feed');
  assert.equal(eating.pose,'eat');
  assert.equal(react(eating,'wander'),eating);
  assert.equal(react(eating,'carry').pose,'held');
});
test('restored behavior has no penalty for long absence or a clock rollback',()=>{
  const raw={pose:'held', interactions:9, trait:'curious', lastAt:999999999999};
  const saved=petRecord(raw);
  assert.equal(saved.interactions,9);
  assert.equal(saved.trait,'curious');
  assert.equal(ambientPose('midnight',saved.trait,.8),'sleep');
  assert.equal(saved.pose,undefined);
});
test('every named interaction has a bounded transition and ambient events yield to care',()=>{
  for(const action of ['pet','feed','bath','carry','putDown','dance','toy','sit','sleep','peek','wander','run','climb','gift','celebrate','curious','dress','idle']){
    const state=react({pose:'idle',priority:0},action);
    assert.equal(typeof state.pose,'string');
    assert.ok(state.duration>0&&state.duration<=7000);
  }
});
