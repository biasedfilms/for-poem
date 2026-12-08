import { el, button } from '../core/dom.js';
import { character } from './character.js';
import '../styles/opening.css';

export const openingDuration = 7800;
let openingSerial = 0;
const ease = 'cubic-bezier(.22,.8,.25,1)';

export function createOpening({ shell, getPrefs, changeLocale, onFinish }) {
  const controller = new AbortController();
  const {signal} = controller;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Set();
  const titleId = 'opening-title-' + ++openingSerial;
  let finished = false, departing = false, watchdog;
  const t = (en,id) => getPrefs().locale === 'id' ? id : en;
  const reduced = () => media.matches || getPrefs().motion === 'reduced';
  const lowPower = () => shell.dataset.rendering === 'low';
  const image = el('img',{className:'opening-landscape',src:'/art/retro/pond.png',width:320,height:203,alt:'',draggable:false});
  const actor = el('div',{className:'opening-actor'},character({},'gift-delivery'));
  const parcel = el('img',{className:'opening-parcel',src:'/art/wrapped.svg',alt:'',draggable:false});
  const shot = el('div',{className:'opening-shot','aria-hidden':'true'},image,actor,parcel,
    el('span',{className:'opening-ripple opening-ripple-one'}),el('span',{className:'opening-ripple opening-ripple-two'}));
  const heading = el('h2',{id:titleId,className:'opening-title'},'For Poem');
  const signature = el('p',{className:'opening-signature'},'Mikael Kalesaran');
  const subtitle = el('p',{className:'opening-subtitle'});
  const title = el('div',{className:'opening-titles'},el('span',{className:'opening-edition'},'PERSONAL EDITION / 16-BIT'),heading,subtitle,signature);
  const messages = [el('li'),el('li'),el('li')];
  const terminal = el('div',{className:'opening-terminal','aria-hidden':'true'},
    el('div',{className:'opening-terminal-head'},'FP/OS',el('span',{},'PERSONAL SYSTEM  •  01')),
    el('div',{className:'opening-terminal-body'},el('img',{src:'/art/bloom.svg',alt:'',width:48,height:48}),el('ol',{},messages)));
  const meter = el('div',{className:'opening-meter','aria-hidden':'true'},el('i'));
  const footerLabel = el('span',{className:'opening-footer-label'});
  const footer = el('div',{className:'opening-footer'},footerLabel,meter,el('span',{},'FP / 01'));
  const skip = button('',()=>finish(),{className:'opening-skip'});
  const locale = button('',async()=>{
    const focused=document.activeElement===locale;
    locale.disabled=true;
    try { await changeLocale(getPrefs().locale==='id'?'en':'id'); }
    finally { locale.disabled=false; if(!finished){relabel();if(focused&&dialog.open&&!departing)locale.focus({preventScroll:true});} }
  },{className:'opening-locale'});
  const dialog = el('dialog',{className:'opening-overlay','aria-labelledby':titleId},
    el('div',{className:'opening-bezel','aria-hidden':'true'}),shot,terminal,title,footer,
    el('div',{className:'opening-controls'},locale,skip));
  shell.append(dialog);
  relabel();
  dialog.showModal();
  performance.mark('opening-start');

  function relabel(){
    skip.textContent=t('Skip opening','Lewati pembuka');
    locale.textContent=getPrefs().locale==='id'?'ID':'EN';
    locale.setAttribute('aria-label',locale.textContent+'. '+t('Ganti ke Bahasa Indonesia','Switch to English'));
    subtitle.textContent=t('A little world of your own.','Dunia kecil milikmu sendiri.');
    footerLabel.textContent=t('Opening sequence','Urutan pembuka');
    const labels=[t('Desktop initialized','Desktop siap'),t('Personal workspace','Ruang personal'),t('Welcome, Poem','Selamat datang, Poem')];
    messages.forEach((node,index)=>{node.textContent='> '+labels[index];});
  }
  function play(node,frames,options){
    if(!node.animate)return Promise.resolve();
    let animation;
    try {animation=node.animate(frames,{fill:'both',easing:ease,...options});}
    catch {return Promise.resolve();}
    animations.add(animation);
    if(document.hidden)animation.pause();
    return animation.finished.catch(()=>{});
  }
  function cleanup(){
    clearTimeout(watchdog);
    controller.abort();
    for(const animation of animations)animation.cancel();
    animations.clear();
    if(dialog.open)dialog.close();
    dialog.remove();
  }
  function complete(){
    if(finished)return;
    finished=true;
    const wasOpen=dialog.open;
    if(wasOpen)dialog.addEventListener('close',onFinish,{once:true});
    cleanup();
    performance.mark('opening-finished');
    if(!wasOpen)onFinish();
  }
  function finish(){
    if(finished||departing)return;
    departing=true;
    for(const animation of animations)if(animation.playState==='running')animation.pause();
    dialog.dataset.state='leaving';
    if(reduced()||document.hidden){complete();return;}
    play(dialog,[{opacity:1},{opacity:0}],{duration:280}).then(complete);
  }
  function begin(){
    dialog.dataset.reduced=String(reduced());
    if(reduced()||!dialog.animate){finish();return;}
    // Never wait for image decoding or network before enabling dismissal.
    watchdog=setTimeout(complete,openingDuration+1600);
    play(terminal,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none',offset:.15},{opacity:1,offset:.7},{opacity:0,transform:'translateY(-12px)'}],{duration:2850});
    messages.forEach((node,index)=>play(node,[{opacity:0},{opacity:1}],{duration:160,delay:450+index*560,easing:'steps(2,end)'}));
    play(shot,[{opacity:0},{opacity:1}],{duration:650,delay:2250});
    play(title,[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:700,delay:2950});
    if(!lowPower()){
      play(image,[{transform:'scale(1.07)'},{transform:'scale(1)'}],{duration:4800,delay:2600});
      play(actor,[{opacity:0,transform:'translateX(-15vw)'},{opacity:1,offset:.12},{opacity:1,transform:'translateX(17vw)'}],{duration:2400,delay:3600});
      play(parcel,[{opacity:0,transform:'translateY(-12px)'},{opacity:1,transform:'none'}],{duration:500,delay:5900});
    }else{
      play(actor,[{opacity:0},{opacity:1}],{duration:250,delay:3900});
      play(parcel,[{opacity:0},{opacity:1}],{duration:250,delay:5900});
    }
    play(signature,[{opacity:0},{opacity:1}],{duration:500,delay:6200});
    play(meter.firstElementChild,[{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:openingDuration,easing:'steps(24,end)'}).then(()=>{if(!departing&&!finished)finish();});
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish();},{signal});
  document.addEventListener('visibilitychange',()=>{
    // Backgrounding a phone must not strand a modal or resume a stale animation.
    if(document.hidden)complete();
  },{signal});
  media.addEventListener('change',()=>{if(reduced())finish();},{signal});
  image.addEventListener('error',()=>{image.hidden=true;},{signal});
  // Defer one microtask so the caller owns the controller before reduced-motion completion.
  queueMicrotask(()=>{if(!finished&&!departing)begin();});
  return {refresh(){relabel();if(reduced()&&!departing)finish();},dispose(){if(!finished){finished=true;cleanup();}}};
}
