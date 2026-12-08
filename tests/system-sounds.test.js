import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSystemSounds, signals } from '../src/core/system-sounds.js';
import { decodePreferences } from '../src/core/model.js';
function fixture(preferences={},start=async()=>true){
  const prefs=decodePreferences(preferences), notes=[];
  let starts=0;
  const sounds=createSystemSounds({start:async()=>{starts++;return start();},note:(...args)=>notes.push(args)},()=>prefs);
  return {sounds,prefs,notes,starts:()=>starts};
}
test('system tones respect mute, opt-out and zero volume before audio startup',async()=>{
  for(const prefs of [{muted:true},{systemSound:false},{volume:0},{systemVolume:0}]){
    const f=fixture(prefs);
    assert.equal(await f.sounds.play('open'),false);
    assert.equal(f.starts(),0);assert.deepEqual(f.notes,[]);
  }
});
test('short original tones use the shared mixer and rate limit rapid inputs',async()=>{
  const f=fixture({systemVolume:.4,soundPack:'wood'});
  assert.equal(await f.sounds.play('open'),true);
  assert.equal(f.notes.length,signals.open.length);
  assert.equal(f.notes[0][1].timbre,'wood');
  assert.equal(f.notes[0][1].volume,.11*.4);
  assert.equal(await f.sounds.play('close'),false);
  assert.equal(f.starts(),1);
});
test('audio failures and mute changes during resume do not produce uncaught errors or notes',async()=>{
  const blocked=fixture({},async()=>{throw new Error('blocked');});
  assert.equal(await blocked.sounds.play('ready'),false);
  assert.deepEqual(blocked.notes,[]);
  let release;const pending=new Promise(resolve=>{release=resolve;});
  const f=fixture({},()=>pending);
  const result=f.sounds.play('ready');f.prefs.muted=true;release(true);
  assert.equal(await result,false);assert.deepEqual(f.notes,[]);
});
test('master volume becoming zero while audio resumes suppresses the queued signal',async()=>{
  let release;const pending=new Promise(resolve=>{release=resolve;});
  const f=fixture({},()=>pending);
  const result=f.sounds.play('ready');f.prefs.volume=0;release(true);
  assert.equal(await result,false);assert.deepEqual(f.notes,[]);
});
