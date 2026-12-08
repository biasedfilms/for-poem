import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capyArt, capySticker } from '../src/games/art.js';
import { wardrobe } from '../src/games/catalog.js';
import { character, poses } from '../src/systems/character.js';
import { petActions, petRecord, react } from '../src/systems/pet-model.js';
import { queuePetWrite } from '../src/systems/pet-writes.js';
import { widgetText } from '../src/systems/widget.js';
import { decodePreferences } from '../src/core/model.js';
class Element {
  constructor(tag){this.tag=tag;this.attrs={};this.children=[];this.parent=null;}
  setAttribute(k,v){assert.notEqual(v,undefined);this.attrs[k]=String(v);}
  append(...children){for(const c of children){if(c.parent)c.parent.children.splice(c.parent.children.indexOf(c),1);c.parent=this;this.children.push(c);}}
  get firstChild(){return this.children[0];}
  get nextSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1];}
  querySelector(selector){for(const child of this.children){if(child.attrs.class?.split(' ').includes(selector.slice(1)))return child;const found=child.querySelector(selector);if(found)return found;}return null;}
  replaceChildren(...children){this.children=[];this.append(...children);}
  toString(){return `<${this.tag}${Object.entries(this.attrs).map(([k,v])=>` ${k}="${v}"`).join('')}>${this.children.join('')}</${this.tag}>`;}
}
test('wardrobe renders all twenty valid pieces and rejects mismatched slot IDs',()=>{
  globalThis.document={createElementNS:(_ns,tag)=>new Element(tag)};
  try{
    const naked=String(capyArt());
    for(const item of wardrobe){assert.notEqual(String(capyArt({[item.category]:item.id})),naked,item.id);assert.equal(petRecord({outfitIds:{[item.category]:item.id}}).outfitIds[item.category],item.id);}
    assert.equal(String(capyArt({hat:'coat-rain',toy:'cap-paper',bow:'unknown'})),naked);
    assert.deepEqual(petRecord({outfitIds:{hat:'coat-rain',toy:'missing',bow:'bow-pink'}}).outfitIds,{bow:'bow-pink'});
    const node=capyArt();node.setAttribute('xmlns','http://www.w3.org/2000/svg');
    assert.equal(String(node),readFileSync(new URL('../public/art/capybara.svg',import.meta.url),'utf8').trim());
  }finally{delete globalThis.document;}
});
test('every character pose preserves all equipped layers and a separate ground shadow',()=>{
  globalThis.document={createElementNS:(_ns,tag)=>new Element(tag)};
  try{for(const pose of Object.keys(poses)){
    const art=character({hat:'cap-paper',bow:'bow-pink',clothing:'coat-rain',toy:'toy-kite'},pose);
    assert.equal(art.firstChild.tag,'ellipse');assert.ok(art.querySelector('.character-body'));assert.ok(art.querySelector('.capy-toy'));
    assert.equal(art.attrs['data-character-pose'],pose);assert.ok(!String(art).includes('undefined'));
  }}finally{delete globalThis.document;}
});
test('explicit actions interrupt hold; ambient actions and duplicate carries cannot',()=>{
  const held=react({priority:0},'carry');assert.equal(react(held,'carry',true),held);assert.equal(react(held,'wander'),held);
  assert.equal(react(held,'feed',true).pose,'eat');assert.equal(react(held,'putDown').pose,'land');assert.equal(react(held,'constructor'),held);
  for(const action of Object.keys(petActions)){const next=react({priority:0},action);assert.ok(Object.hasOwn(poses,next.pose));}
});
test('pet writes serialize and a failed write does not block the next operation',async()=>{
  const events=[];let release;const gate=new Promise(resolve=>{release=resolve;});
  const a=queuePetWrite(async()=>{events.push('first');await gate;throw new Error('failed');});
  const b=queuePetWrite(()=>events.push('second'));await Promise.resolve();assert.deepEqual(events,['first']);release();await assert.rejects(a);await b;assert.deepEqual(events,['first','second']);
});
test('new widget choices and sticker preference round trip; notes expose count only',async()=>{
  for(const widget of ['shelf','garden','notes'])assert.equal(decodePreferences({widget}).widget,widget);
  assert.equal(decodePreferences({decor:'capybara'}).decor,'capybara');
  const db={entries:async()=>[['1',{text:'private content'}]],get:async()=>null};
  assert.equal(await widgetText(db,'notes','en'),'1 note');assert.equal(await widgetText(db,'notes','id'),'1 catatan');assert.equal(await widgetText(db,'garden','en'),'Visit the garden');assert.equal(await widgetText(db,'pet','en','sniff'),'Exploring');
});

test('sticker uses the shared mascot and matches the static offline asset',()=>{
  globalThis.document={createElementNS:(_ns,tag)=>new Element(tag)};
  try{
    const sticker=capySticker();sticker.setAttribute('xmlns','http://www.w3.org/2000/svg');
    assert.ok(sticker.querySelector('.capy-head'));
    assert.equal(String(sticker),readFileSync(new URL('../public/art/capybara-sticker.svg',import.meta.url),'utf8').trim());
    assert.equal(sticker.attrs.viewBox,'0 0 120 104');
  }finally{delete globalThis.document;}
});
test('new expressions and props follow the character rig without changing saved outfit IDs',()=>{
  globalThis.document={createElementNS:(_ns,tag)=>new Element(tag)};
  try{
    const outfit={hat:'cap-paper',bow:'bow-pink',clothing:'coat-rain',toy:'toy-pear'};
    const before=JSON.stringify(outfit);
    for(const [pose,prop] of [['eat','.capy-snack'],['gift-delivery','.capy-parcel']]){
      const art=character(outfit,pose);assert.ok(art.querySelector('.character-body').querySelector(prop));
    }
    for(const [pose,prop] of [['dance','.capy-notes'],['dress','.capy-sparkles'],['sniff','.capy-scent'],['happy','.capy-hearts']])assert.ok(character(outfit,pose).querySelector(prop));
    assert.ok(character({},'sleep').querySelector('.capy-expression'));
    assert.ok(character({},'idle').querySelector('.capy-eye'));
    assert.equal(JSON.stringify(outfit),before);
    assert.equal(String(character({toy:'cap-paper'},'play')),String(character({},'play')));
    assert.ok(character(outfit,'walk').querySelector('.capy-near-paw'));
  }finally{delete globalThis.document;}
});

test('concept art uses distinct seated geometry, stable wardrobe layers and an onsen prop',()=>{
  globalThis.document={createElementNS:(_ns,tag)=>new Element(tag)};
  try{
    const outfit={hat:'cap-paper',bow:'bow-pink',clothing:'coat-cardigan',toy:'toy-kite'};
    const idle=character(outfit,'idle');const seated=character(outfit,'sit');
    assert.notEqual(String(idle.querySelector('.character-body')),String(seated.querySelector('.character-body')));
    assert.equal(idle.querySelector('.capy-head').parent.attrs.transform,undefined);
    assert.equal(seated.querySelector('.capy-head').parent.attrs.transform,'translate(7 -6)');
    assert.ok(String(seated).includes('translate(0 4)'));
    assert.ok(character(outfit,'bath').querySelector('.capy-bath-duck'));
    assert.ok(character({},'bath').querySelector('.capy-bath-duck'));
    assert.ok(character(outfit,'eat').querySelector('.capy-snack'));
    assert.notEqual(String(character({},'curious').querySelector('.capy-eye')),String(idle.querySelector('.capy-eye')));
  }finally{delete globalThis.document;}
});
