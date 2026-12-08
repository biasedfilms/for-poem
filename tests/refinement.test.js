import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizedBounds,restoreBounds,spatialNeighbor} from '../src/core/shell-model.js';
import {createAudio} from '../src/core/audio.js';

test('saved window bounds are clamped to available geometry and skip zero-size views',()=>{
  const view={w:1000,h:600};
  assert.deepEqual(normalizedBounds({x:900,y:-40,w:400,h:350},view),{x:.6,y:0,w:.4,h:350/600});
  assert.equal(normalizedBounds({}, {w:0,h:600}),null);
  assert.equal(normalizedBounds({}, {w:NaN,h:600}),null);
});
test('invalid saved window bounds restore safe fallback and valid bounds scale across screens',()=>{
  const view={w:1000,h:600},fallback={x:40,y:30,w:500,h:350};
  for(const corrupt of [null,{}, {x:0,y:0,w:'1',h:1},{x:0,y:0,w:-1,h:1}])assert.deepEqual(restoreBounds(corrupt,view,fallback),fallback);
  assert.deepEqual(restoreBounds({x:.1,y:.1,w:.5,h:.5},view,fallback),{x:100,y:60,w:500,h:300});
});
test('spatial navigation follows real desktop and mobile geometry, ignoring hidden tiles',()=>{
  const r=(left,top,width=80,height=80)=>({left,top,width,height});
  const desktop=[r(0,0),r(0,90),r(90,0),r(90,90),r(100,0,0,0)];
  assert.equal(spatialNeighbor(desktop,0,'ArrowDown'),1);
  assert.equal(spatialNeighbor(desktop,0,'ArrowRight'),2);
  assert.equal(spatialNeighbor(desktop,0,'ArrowLeft'),-1);
  const mobile=[r(0,0),r(90,0),r(0,90),r(90,90)];
  assert.equal(spatialNeighbor(mobile,0,'ArrowDown'),2);
  assert.equal(spatialNeighbor(mobile,3,'ArrowUp'),1);
});
test('audio construction denial is handled and a later retry is possible',async()=>{
  const original=globalThis.AudioContext;
  try{
    globalThis.AudioContext=class{constructor(){throw new Error('denied');}};
    const audio=createAudio(()=>({muted:false,volume:.5}));
    assert.equal(await audio.start(),false);
    assert.doesNotThrow(()=>audio.update());
    let oscillators=0;
    globalThis.AudioContext=class{state='running';currentTime=0;destination={};createGain(){return {connect(){},gain:{setTargetAtTime(){}}};}createOscillator(){oscillators++;throw new Error('unexpected oscillator');}};
    assert.equal(await audio.start(),true);
    audio.note(72,{volume:0})();audio.note(72,{volume:NaN})();audio.note(72,{delay:NaN})();
    assert.equal(oscillators,0);
  }finally{if(original===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=original;}
});
