import { queuePetWrite } from '../systems/pet-writes.js';
import { el, button } from '../core/dom.js';
import { petRecord, react, ambientPose } from '../systems/pet-model.js';
import { mountDress, mountRoom } from '../games/shared.js';
import { character } from '../systems/character.js';
import { phaseAt } from '../core/model.js';
import '../styles/pet.css';
import '../styles/arcade.css';

const labels={
  pet:['Pet','Elus'],feed:['Feed','Beri makan'],bath:['Bath','Mandikan'],carry:['Pick up','Gendong'],
  putDown:['Put down','Turunkan'],toy:['Play with a toy','Mainkan mainan'],dance:['Dance','Menari'],
  sit:['Sit','Duduk'],sleep:['Rest','Istirahat'],peek:['Peek','Mengintip'],stretch:['Stretch','Peregangan'],sniff:['Sniff','Mengendus'],
  calm:['Calm','Tenang'],curious:['Curious','Penasaran'],playful:['Playful','Suka bermain']
};
const poses={
  idle:['Keeping you company.','Menemanimu.'],happy:['A little lean into your hand.','Dia merapat ke tanganmu.'],
  eat:['Enjoying a snack.','Sedang menikmati camilan.'],bath:['Bubbles, please.','Main gelembung dulu.'],
  held:['Happy up here.','Nyaman digendong.'],land:['Back on the rug.','Kembali ke karpet.'],
  dance:['Found the rhythm.','Sudah ketemu iramanya.'],sit:['Taking a seat.','Duduk sebentar.'],
  sleep:['Dozing off.','Mulai terlelap.'],play:['A toy on the rug.','Ada mainan di karpet.'],
  peek:['Looking around the corner.','Mengintip dari balik sudut.'],curious:['Ears up.','Telinganya tegak.'],
  run:['Taking a little run.','Lari kecil.'],walk:['Taking a little walk.','Jalan-jalan sebentar.'],
  stretch:['A good little stretch.','Peregangan sebentar.'],sniff:['What is that smell?','Aroma apa itu?'],
  dress:['Trying something on.','Sedang mencoba pakaian.']
};
const rest=()=>({pose:'idle',priority:0});

export async function mount(ctx) {
  const {root, db, t, signal, toast, savePrefs, getPrefs}=ctx;
  let pet=petRecord(await db.get('pet','main'));
  if (signal.aborted) return;
  let selected='care';
  let current=rest();
  let active=false;
  let timeout;
  let ambient;
  let instance;
  let sectionController;
  let token=0;
  let seed=67123;
  let showBuddy=false;
  const content=el('div',{className:'pet-content'});
  const nav=el('nav',{className:'pet-tabs','aria-label':t('Capybara activities','Aktivitas kapibara')});
  const page=el('section',{className:'pet-page'},nav,content);
  root.replaceChildren(page);
  const petTitle=()=>getPrefs().petName||t('Capybara','Kapibara');
  const save=(derive, complete)=> {
    void queuePetWrite(async()=>{
      const before=petRecord(await db.get('pet','main'));
      const after=derive(before);
      await db.set('pet','main',after);
      pet=after;
      if (!signal.aborted) {complete?.();updatePose();}
    }).catch(()=>toast(t('Changes could not be saved.','Perubahan gagal disimpan.')));
  };
  function setPose(event, intentional=false) {
    if(signal.aborted||!active||document.hidden)return;
    const next=react(current,event,intentional);
    if(next===current) return;
    current=next;
    if (intentional) {
      save(before=>({...before,interactions:Math.min(99999,before.interactions+1)}));
    }
    if(intentional||event==='putDown')document.dispatchEvent(new CustomEvent('for-poem:pet-pose',{detail:{pose:current.pose,duration:current.duration,intentional}}));
    updatePose();
    clearTimeout(timeout);
    timeout=setTimeout(()=>{current=rest();updatePose();},current.duration);
  }
  function updatePose() {
    const habitat=content.querySelector('.pet-habitat');
    if (!habitat) return;
    habitat.dataset.pose=current.pose;
    const animal=habitat.querySelector('.pet-animal');
    const key=JSON.stringify([pet.outfitIds,current.pose]);
    if(animal&&animal.dataset.artKey!==key){animal.dataset.artKey=key;animal.replaceChildren(character(pet.outfitIds,current.pose));}
    habitat.querySelector('.pet-counter').textContent=t('Little moments: ','Momen kecil: ')+pet.interactions;
    const mood=habitat.querySelector('.pet-mood');
    mood.textContent=t(...(poses[current.pose]??poses.idle));
    const carry=content.querySelector('[data-pet-action=carry]');
    if (carry) carry.textContent=t(...labels[current.pose==='held'?'putDown':'carry']);
  }
  function startAmbient() {
    if (!active || ambient || document.hidden) return;
    ambient=setInterval(()=>{
      if(selected!=='care'||current.priority>0) return;
      seed=(1664525*seed+1013904223)>>>0;
      const phase=getPrefs().phase==='auto'?phaseAt(new Date().getHours()):getPrefs().phase;
      setPose(ambientPose(phase,pet.trait,seed/2**32));
    },8500);
  }
  async function show(section) {
    selected=section;
    clearTimeout(timeout);current=rest();
    renderNav();
    const revision=++token;
    sectionController?.abort();
    instance?.dispose?.();
    instance=undefined;
    sectionController=new AbortController();
    content.replaceChildren();
    if (section==='care') {
      try{const saved=petRecord(await queuePetWrite(()=>db.get('pet','main')));if(revision!==token||signal.aborted)return;pet=saved;}catch{/* keep last safe state */}
      if(revision===token&&!signal.aborted)renderCare();return;
    }
    try {
      const sectionRoot=el('div',{className:'pet-section'});
      content.replaceChildren(sectionRoot);
      const next=await (section==='dress'?mountDress:mountRoom)({...ctx,root:sectionRoot,signal:sectionController.signal});
      if(revision!==token||signal.aborted){next?.dispose?.();return;}
      instance=next;
      if (!active) next?.suspend?.();
    } catch {
      if (revision===token) content.replaceChildren(el('p',{role:'alert'},t('The room could not open.','Kamar gagal dibuka.')));
    }
  }
  function renderNav() {
    const tabs=[['care','Care','Perawatan'],['dress','Wardrobe','Lemari'],['room','Room','Kamar']];
    nav.replaceChildren(...tabs.map(([id,en,indonesian])=>button(t(en,indonesian),()=>show(id),{className:`action${selected===id?'':' secondary'}`,'aria-pressed':String(id===selected)})));
  }
  function renderCare() {
    const art=character(pet.outfitIds,current.pose);
    let dragged=false;
    const animal=button(art,event=>{if(!dragged||event.detail===0)setPose('pet',true);dragged=false;},{className:'pet-animal','data-art-key':JSON.stringify([pet.outfitIds,current.pose]),'aria-label':t('Pet your capybara','Elus kapibaramu')});
    let point;
    animal.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0){dragged=false;point={x:e.clientX,y:e.clientY,id:e.pointerId};try{animal.setPointerCapture(e.pointerId);}catch{point=null;}}});
    animal.addEventListener('pointermove',e=>{if(point?.id===e.pointerId&&!dragged&&Math.hypot(point.x-e.clientX,point.y-e.clientY)>12){dragged=true;setPose('carry',true);}});
    const release=e=>{if(point?.id!==e.pointerId)return;point=null;if(dragged&&current.pose==='held')setPose('putDown',false);};
    for(const event of ['pointerup','pointercancel','lostpointercapture'])animal.addEventListener(event,release);
    const bath=el('div',{className:'pet-bubbles','aria-hidden':'true'},el('i'),el('i'),el('i'));
    const buddy=showBuddy?el('img',{className:'pet-buddy',src:'/art/capybara.svg',alt:'',width:95,height:65}):null;
    const habitat=el('div',{className:'pet-habitat'},el('strong',{className:'pet-title'},petTitle()),animal,buddy,bath,
      el('p',{className:'pet-mood'}),el('small',{className:'pet-counter'}));
    const controls=el('div',{className:'pet-controls'},...['pet','feed','bath','carry','toy','dance','sit','sleep','peek','stretch','sniff'].map(id=>button(t(...labels[id]),
      ()=>setPose(id==='carry'&&current.pose==='held'?'putDown':id,true),{className:'action secondary','data-pet-action':id})),
      button(showBuddy?t('Let the visitor go','Antar tamu pulang'):t('Invite a capybara','Undang kapibara'),()=>{showBuddy=!showBuddy;renderCare();},{className:'action secondary'}));
    const name=el('input',{id:'rename-pet',value:getPrefs().petName||'',maxLength:24});
    const form=el('form',{className:'pet-preferences'},el('label',{for:'rename-pet'},t('Name','Nama')),name,
      el('button',{className:'action',type:'submit'},t('Save name','Simpan nama')));
    form.addEventListener('submit',async e=>{e.preventDefault();if(await savePrefs({petName:name.value}))habitat.querySelector('.pet-title').textContent=petTitle();});
    const trait=el('select',{id:'pet-trait'},...['calm','curious','playful'].map(value=>el('option',{value,selected:value===pet.trait},t(...labels[value]))));
    trait.addEventListener('change',()=>save(before=>({...before,trait:trait.value})));
    content.replaceChildren(habitat,controls,form,el('div',{className:'pet-preferences'},el('label',{for:'pet-trait'},t('Personality','Kepribadian')),trait));
    updatePose();
  }
  document.addEventListener('for-poem:outfit',event=>{
    const outfitIds=event.detail?.outfitIds;
    if(!outfitIds)return;
    pet=petRecord({...pet,outfitIds});
    if(selected==='care'){updatePose();setPose('dress');}
  },{signal});
  const unsubscribe=db.subscribe?.(event=>{if(event.data?.includes('pet'))db.get('pet','main').then(value=>{if(!signal.aborted){pet=petRecord(value);updatePose();}}).catch(()=>{});});
  await show('care');
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInterval(ambient);ambient=undefined;clearTimeout(timeout);current=rest();updatePose();}else startAmbient();},{signal});
  function suspend() {active=false;clearInterval(ambient);ambient=undefined;clearTimeout(timeout);current=rest();updatePose();instance?.suspend?.();}
  return {suspend,resume(){active=true;instance?.resume?.();startAmbient();},dispose(){suspend();token++;sectionController?.abort();instance?.dispose?.();unsubscribe?.();}};
}
