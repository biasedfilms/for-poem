import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMotion } from '../src/core/motion.js';

function fixture(quality='balanced') {
  const doc=new EventTarget();doc.hidden=false;
  const media=new EventTarget();media.matches=false;
  globalThis.document=doc;globalThis.matchMedia=()=>media;
  const prefs={motion:'auto'};
  const shell={dataset:{rendering:quality}};
  const made=[];
  const node={animate(frames,options){
    let resolve,reject;
    const animation={frames,options,playState:'running',finished:new Promise((yes,no)=>{resolve=yes;reject=no;}),
      cancel(){if(this.playState==='idle')return;this.playState='idle';reject(new Error('cancelled'));},
      finish(){this.playState='finished';resolve();}};
    made.push(animation);return animation;
  }};
  const motion=createMotion({shell,getPrefs:()=>prefs});
  return {doc,media,prefs,shell,node,made,motion};
}
test('low quality caps animation duration and delay',async()=>{
  const f=fixture('low');const done=f.motion.animate(f.node,[{opacity:0},{opacity:1}],{duration:700,delay:100});
  assert.equal(f.made[0].options.duration,180);assert.equal(f.made[0].options.delay,0);
  f.made[0].finish();await done;f.motion.dispose();
});
test('backgrounding settles pending window transitions instead of leaving promises paused',async()=>{
  const f=fixture();const done=f.motion.leave(f.node,true);
  f.doc.hidden=true;f.doc.dispatchEvent(new Event('visibilitychange'));await done;
  assert.equal(f.made[0].playState,'idle');assert.equal(f.shell.dataset.documentHidden,'true');f.motion.dispose();
});
test('reduced motion and interruption cancel safely without cancelling replacement',async()=>{
  const f=fixture();const old=f.motion.enter(f.node);const next=f.motion.enter(f.node);
  await old;assert.equal(f.made[1].playState,'running');
  f.media.matches=true;f.media.dispatchEvent(new Event('change'));await next;
  assert.equal(f.shell.dataset.reducedMotion,'true');await f.motion.enter(f.node);assert.equal(f.made.length,2);f.motion.dispose();
});
test('a failed animation allocation never prevents a transition from settling',async()=>{
  const f=fixture();
  f.node.animate=()=>{throw new Error('animation unavailable');};
  await f.motion.enter(f.node);
  await f.motion.leave(f.node);
  f.motion.dispose();
});
