import { el, button } from '../core/dom.js';
import { giftNext } from '../core/model.js';
import '../styles/gift.css';

const tune=[
  [0,72],[.36,76],[.72,79],[1.08,77],[1.44,76],[2.16,69],[2.52,72],[2.88,74],
  [3.24,76],[3.96,67],[4.32,71],[4.68,74],[5.04,72],[5.4,71],[6.12,69],[6.48,67],
  [6.84,64],[7.2,67],[7.56,72],[8.28,76],[8.64,74],[9,72],[9.72,67],[10.08,72],
  [0,48],[1.44,55],[2.16,45],[3.24,52],[3.96,43],[5.04,50],[6.12,41],[7.2,48],[8.28,43],[9.72,48]
];
const steps = ['wrapped','open','playing','letter','kept'];

export async function mount({root,db,t,signal,audio,toast,savePrefs,getPrefs}) {
  let state=await db.get('catalog','music-box-gift').catch(()=>null);
  if (!steps.includes(state) || state==='playing') state='wrapped';
  if (signal.aborted) return;
  let ends;
  let writing=false;
  const section=el('section',{className:'gift'});
  root.replaceChildren(section);
  const save=async next=>{
    try {
      await db.set('catalog','music-box-gift',next==='playing'?'open':next);
      return true;
    } catch {
      toast(t('The box could not be saved.','Kotak musik gagal disimpan.'));
      return false;
    }
  };
  function silence() {
    clearTimeout(ends);
    audio.quiet();
  }
  async function act(action) {
    if (writing || signal.aborted) return;
    const next=giftNext(state,action);
    if (next===state) return;
    writing=true;
    if (action==='wind' && !getPrefs().muted) {
      const playing=await audio.start();
      if (!playing) toast(t('Sound is unavailable. You can still open the note.','Suara tidak tersedia. Catatannya tetap bisa dibuka.'));
    }
    const saved=await save(next);
    if (!saved || signal.aborted) { writing=false; return; }
    silence();
    state=next;
    if (action==='keep') await savePrefs({decor:'box'});
    writing=false;
    if (signal.aborted) return;
    render(true);
    if (state==='playing') {
      for (const [delay,midi] of tune) audio.note(midi,{delay,duration:midi<60?1.12:.31,volume:midi<60?.13:.24,timbre:'wood'});
      ends=setTimeout(()=>act('finish'),11200);
    }
  }
  function artButton(src,label,action) {
    const picture=el('img',{src,alt:'',width:420,height:270,draggable:false});
    if (!action) return el('div',{className:'gift-object','aria-hidden':'true'},picture);
    const object=button(picture,()=>act(action),{className:'gift-object','aria-label':label,title:label});
    let x;
    object.addEventListener('pointerdown',event=>{if (event.button===0) {x=event.clientX;object.setPointerCapture(event.pointerId);}});
    object.addEventListener('pointerup',event=>{if (x!==undefined && Math.abs(event.clientX-x)>28) act(action);x=undefined;});
    object.addEventListener('pointercancel',()=>{x=undefined;});
    return object;
  }
  const action=(label,key,secondary=false)=>button(label,()=>act(key),{className:`action${secondary?' secondary':''}`});
  function render(moveFocus=false) {
    section.dataset.step=state;
    const present=state==='wrapped';
    const score=state==='playing';
    const letter=state==='letter'||state==='kept';
    const heading=el('h3',{tabIndex:-1},present?t('A small delivery','Kiriman kecil'):letter?t('A note inside','Catatan di dalam'):t('A tune for the room','Nada untuk ruangan ini'));
    const illustration=artButton(present?'/art/wrapped.svg':'/art/music-box.svg',present?t('Pull the ribbon','Tarik pitanya'):t('Wind the key','Putar kuncinya'),present?'unwrap':state==='open'?'wind':null);
    let details;
    if (present) details=el('div',{className:'gift-actions'},action(t('Untie the ribbon','Lepas pita'),'unwrap'));
    else if (state==='open') details=el('div',{className:'gift-actions'},action(t('Wind and play','Putar dan mainkan'),'wind'),action(t('Open the note','Buka catatan'),'skip',true));
    else if (score) details=el('div',{className:'gift-actions'},action(t('Stop','Berhenti'),'stop'),action(t('Open the note','Buka catatan'),'skip',true));
    else details=el('div',{className:'gift-actions'},state==='letter'&&action(t('Keep on my desktop','Simpan di desktop'),'keep'),action(t('Wrap it again','Bungkus lagi'),'replay',true));
    const paper=letter?el('blockquote',{className:'gift-note'},
      el('p',{},t('I made you a little space for the things you like. Play something, stay for a while, or let the capybara keep you company.','Aku buat tempat kecil ini untuk hal-hal yang kamu suka. Mau main piano, santai sebentar, atau ditemani kapibara juga boleh.')),
      el('footer',{},'Mikael Kalesaran')):null;
    const mute=score?button(getPrefs().muted?t('Unmute','Nyalakan suara'):t('Mute','Bisukan'),async ()=>{
      await savePrefs({muted:!getPrefs().muted});render();
    },{className:'action secondary'}):null;
    if (mute) details.append(mute);
    section.replaceChildren(el('div',{className:'gift-illustration'},illustration,
      score?el('div',{className:'gift-score','aria-hidden':'true'},el('i'),el('i'),el('i')):null),
      el('div',{className:'gift-copy'},heading,paper,details,
        state==='kept'?el('p',{className:'gift-saved',role:'status'},t('On your desktop.','Ada di desktopmu.')):null));
    if (moveFocus) heading.focus({preventScroll:true});
  }
  render();
  return {
    suspend(){if(state==='playing'){silence();state='open';render();}},
    dispose(){silence();}
  };
}
