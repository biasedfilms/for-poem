import { itemById } from '../games/catalog.js';
export const petActions = {
  pet:['happy',2100,2], feed:['eat',2500,2], bath:['bath',3300,2], carry:['held',5000,3],
  putDown:['land',650,3], dance:['dance',3700,2], toy:['play',2400,2], sit:['sit',3200,2],
  sleep:['sleep',7000,2], peek:['peek',1700,2], wander:['walk',3500,0], run:['run',2100,0],
  climb:['climb',1700,1], gift:['gift-delivery',2100,1], celebrate:['celebrate',1900,1],
  curious:['curious',1800,0], stretch:['stretch',1800,2], sniff:['sniff',1500,2], dress:['dress',1900,2], idle:['idle',1200,0]
};
export function react(current, event, intentional=false) {
  const choice=Object.hasOwn(petActions,event)?petActions[event]:undefined;
  if (!choice || (event==='carry'&&current.pose==='held') || (!intentional && current.priority>choice[2])) return current;
  const [pose,duration,priority]=choice;
  return {pose,duration,priority};
}
export function petRecord(data) {
  const source=data && typeof data==='object' ? data : {};
  const traits=['curious','calm','playful'];
  const outfitIds={};
  for (const slot of ['hat','bow','clothing','toy']) {
    const id=source.outfitIds?.[slot];
    if (typeof id==='string'&&itemById.get(id)?.category===slot) outfitIds[slot]=id;
  }
  return {
    ...Object.fromEntries(Object.entries(source).filter(([key])=>key==='version'||key==='schemaVersion')),
    interactions:Number.isSafeInteger(source.interactions)?Math.max(0,Math.min(99999,source.interactions)):0,
    trait:traits.includes(source.trait)?source.trait:'calm',
    outfitIds
  };
}
export function ambientPose(phase, trait, seed) {
  if (phase==='midnight'&&seed>.25) return 'sleep';
  if (trait==='playful'&&seed>.55) return 'run';
  if (trait==='curious'&&seed>.38) return 'curious';
  if (seed>.71) return 'wander';
  return seed>.42?'sit':'idle';
}
