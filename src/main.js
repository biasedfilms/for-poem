import { openStorage } from './core/storage.js';
import { decodePreferences, phaseAt } from './core/model.js';
import { spatialNeighbor } from './core/shell-model.js';
import { el, button } from './core/dom.js';
import { icon } from './core/icons.js';
import { desktopIcon } from './core/desktop-icons.js';
import { appName, registry } from './core/registry.js';
import { createWindows } from './core/windows.js';
import { poses, character } from './systems/character.js';
import './styles/pet.css';
import { createMotion } from './core/motion.js';
import { createOpening } from './systems/opening.js';
import './styles/motion.css';
import { createAudio } from './core/audio.js';
import { monitorQuality } from './core/quality.js';
import { createSync } from './services/sync.js';
import { startOffline } from './systems/offline.js';
import { widgetText } from './systems/widget.js';
import './styles/shell.css';
import './styles/retro.css';
import './styles/classic.css';
import './styles/refinement.css';
import './styles/companion.css';
import { createSystemSounds } from './core/system-sounds.js';

const db = await openStorage();
const stored = await db.get('preferences','main').catch(() => undefined);
let preferenceWrites=Promise.resolve();
let preferenceRevision=0;
let preferences = decodePreferences(stored ?? { locale:navigator.language.startsWith('id') ? 'id' : 'en' });
const prefs = () => preferences;
const reapply = async () => {
  const revision=preferenceRevision;
  await preferenceWrites;
  if(revision!==preferenceRevision)return;
  const before=preferences;
  const next=decodePreferences(await db.get('preferences','main'));
  if(revision!==preferenceRevision)return;
  if(JSON.stringify(next)!==JSON.stringify(before)){
    preferences=next;
    applyPreferences(before);
  }
};
const sync=createSync(db,{onApplied:()=>reapply().catch(()=>{})});
const t = (en,id) => preferences.locale==='id' ? id : en;
const names = {
  morning:['Morning','Pagi'], afternoon:['Afternoon','Siang'],
  evening:['Evening','Sore'], midnight:['Midnight','Malam']
};
const workspace = el('main',{className:'workspace',id:'workspace'});
const status = el('header',{className:'system-bar'});
const desktop = el('section',{className:'desktop-home'});
const scene = el('section',{className:'scene','aria-label':'Illustrated garden'});
const side = el('section',{className:'launcher'});
const layer = el('div',{className:'window-layer'});
const dock = el('nav',{className:'dock'});
const feedback = el('div',{className:'toast',role:'status',hidden:true});
const shell = el('div',{className:'shell'},workspace,dock,feedback);
const audio = createAudio(prefs);
const systemSounds = createSystemSounds(audio,prefs);
const motion = createMotion({shell,getPrefs:prefs});
let opening;
const rendering=monitorQuality({read:()=>prefs().quality,apply:value=>{shell.dataset.rendering=value;motion.preferencesChanged();}});
const art = el('div',{className:'scene-art','aria-hidden':'true'});
const shelf=el('aside',{className:'companion-shelf',hidden:true});
let shelfSignature;
let shelfNodes=[];
const sceneHeader = el('div',{className:'scene-header'});
const decoration = el('div',{className:'scene-decoration'});
const companion = el('div',{className:'companion'});
let toastTimer;
let dockSignature;
let setupPending=false;
let lastCompanionKey;
let wallpaperUrl;
let wallpaperRequest=0;
let companionOutfit={};
let clockNode;
let dateNode;
let widgetRevision=0;
let phaseNode;
let initialFocus;
let petPosition={x:11,y:10};
let petMoodTimer;
let wallpaperGesture;
let roamStep=0;
let climbing;
let climbTimer;
function groundCompanion(){
  clearTimeout(climbTimer);
  if(!climbing)return;
  climbing=undefined;
  for(const key of ['position','left','top','width','height','pointer-events','z-index'])companion.style.removeProperty(key);
  scene.append(companion);
  delete companion.dataset.pose;
  renderCompanion();
}
const launcherSearch = el('input',{type:'search',className:'launcher-search',autocomplete:'off'});
const grid = el('div',{className:'app-grid'});
const startList = el('div',{className:'start-list',id:'start-list'});
const startPanel = el('section',{className:'start-panel',id:'start-panel',hidden:true,'aria-label':'Start'});
const setupPanel = el('section',{className:'setup-panel',hidden:true});
const wordmark = el('div',{className:'scene-wordmark'});
const sceneFooter = el('div',{className:'scene-footer'});
const switcher = el('dialog',{className:'shell-dialog'});
const menu = el('dialog',{className:'shell-dialog'});
scene.append(art,el('div',{className:'scene-water','aria-hidden':'true'},el('i'),el('i'),el('i')),
  el('div',{className:'retro-motes','aria-hidden':'true'},Array.from({length:6},()=>el('i'))),sceneHeader,shelf,wordmark,decoration,companion,sceneFooter);
desktop.append(scene,side);
workspace.append(desktop,layer,setupPanel);
shell.append(startPanel,switcher,menu);
document.querySelector('#poem').append(shell);
document.querySelector('#initial-screen')?.remove();
performance.mark('shell-dom-ready');
const windows = createWindows({layer,shell,db,sharedAudio:audio,prefs,savePrefs,toast,sync,motion,update:renderDock});

function toast(message) {
  feedback.textContent=message;
  feedback.hidden=false;
  motion.animate(feedback,[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:180});
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{feedback.hidden=true;},3600);
}
async function savePrefs(partial) {
  const before=preferences;
  const next=decodePreferences({...before,...partial});
  preferences=next;
  preferenceRevision++;
  applyPreferences(before);
  const write=preferenceWrites.then(()=>db.set('preferences','main',next));
  preferenceWrites=write.catch(()=>{});
  try {
    await write;
    return true;
  } catch {
    if (preferences===next) {
      preferences=before;
      applyPreferences(next);
    }
    toast(t('Changes could not be saved.','Perubahan gagal disimpan.'));
    return false;
  }
}
function revealDialog(dialog, ...content) {
  dialog.replaceChildren(...content,button(t('Close','Tutup'),()=>dialog.close(),{className:'action secondary'}));
  if (!dialog.open) dialog.showModal();
}
function openApp(id,options) {
  if(setupPending)return;
  if(!startPanel.hidden)closeStart(false);
  systemSounds.play('open');
  windows.open(id,options);
}
function appTile(id, compact=false, fromMenu=false) {
  const descriptor=registry.get(id);
  const title=appName(id,preferences.locale);
  return button([el('span',{className:`app-glyph tile-${descriptor.color}`},desktopIcon(id,compact?16:fromMenu?20:32)),el('span',{className:'app-label'},title)],()=>{if(compact&&windows.active===id&&!matchMedia('(max-width:760px), (max-height:480px) and (pointer:coarse)').matches){systemSounds.play('switch');windows.minimize(id);}else openApp(id);},{
    className:compact?'dock-app':fromMenu?'start-app':'app-tile', 'aria-label':title, title, 'data-launch':id
  });
}
function renderStartList() {
  const query=launcherSearch.value.trim().toLocaleLowerCase(preferences.locale);
  const ids=preferences.order.filter(id=>registry.has(id)&&appName(id,preferences.locale).toLocaleLowerCase(preferences.locale).includes(query));
  startList.replaceChildren(...ids.map((id,index)=>{const tile=appTile(id,false,true);tile.style.setProperty('--menu-index',String(Math.min(index,8)));return tile;}));
  if (!ids.length) startList.append(el('p',{className:'empty-search',role:'status'},t('No apps match.','Aplikasi tidak ditemukan.')));
}
function renderGrid() {
  grid.replaceChildren(...preferences.order.filter(id=>registry.has(id)).map(id=>appTile(id)));
  renderStartList();
}
function closeStart(restore=true) {
  if(startPanel.hidden)return;
  startPanel.hidden=true;
  const trigger=dock.querySelector('.start-button');
  trigger?.setAttribute('aria-expanded','false');
  if(restore)trigger?.focus({preventScroll:true});
}
function toggleStart(){
  if(!startPanel.hidden){closeStart();return;}
  startPanel.hidden=false;
  dock.querySelector('.start-button')?.setAttribute('aria-expanded','true');
  launcherSearch.value='';
  renderStartList();
  systemSounds.play('menu');
  const first=matchMedia('(pointer:coarse)').matches ? startList.querySelector('button') : launcherSearch;
  first?.focus({preventScroll:true});
}
function showSwitcher() {
  const current=windows.list();
  revealDialog(switcher,el('h2',{},t('Open windows','Jendela terbuka')),
    current.length ? el('div',{className:'switcher-grid'},current.map(({id,minimized})=>button([desktopIcon(id,24),el('span',{className:'switcher-name'},appName(id,preferences.locale)),el('small',{},minimized?t('Minimized','Diminimalkan'):windows.active===id?t('Active','Aktif'):t('Open','Terbuka'))],()=>{switcher.close();openApp(id);},{className:'action secondary switcher-task'}))) : el('p',{},t('No windows open.','Belum ada jendela terbuka.')));
}
function renderDock() {
  if(climbing&&!windows.list().some(item=>item.id===climbing&&!item.minimized))groundCompanion();
  const focusKey=document.activeElement?.dataset?.dockKey;
  const scrollLeft=dock.querySelector('.dock-apps')?.scrollLeft??0;
  const active=windows.active;
  const running=windows.list();
  const signature=JSON.stringify([preferences.locale,preferences.dock,active,running]);
  if(signature===dockSignature)return;
  dockSignature=signature;
  const visibleIds=preferences.dock.filter(id=>registry.has(id));
  for (const {id} of running) if (!visibleIds.includes(id)) visibleIds.push(id);
  const items=visibleIds.map(id=>{
    const item=appTile(id,true);
    item.dataset.running=String(running.some(r=>r.id===id));
    item.dataset.minimized=String(running.some(r=>r.id===id&&r.minimized));
    if(running.some(r=>r.id===id))item.setAttribute('aria-pressed',String(active===id));
    item.dataset.pinned=String(preferences.dock.includes(id));
    item.dataset.selected=String(active===id);
    item.dataset.dockKey=id;
    return item;
  });
  dock.setAttribute('aria-label',t('Taskbar','Bilah tugas'));
  dock.replaceChildren(
    button([el('img',{src:'/art/bloom.svg',width:21,height:21,alt:''}),el('span',{},t('Start','Mulai'))],toggleStart,{className:'dock-control brand-button start-button','data-dock-key':'start','aria-expanded':String(!startPanel.hidden),'aria-controls':'start-panel','aria-label':t('Start','Mulai')}),
    button(icon('home',17),()=>{closeStart(false);windows.home();},{className:'dock-control home-control','data-dock-key':'home','aria-label':t('Show desktop','Tampilkan desktop'),title:t('Show desktop','Tampilkan desktop')}),
    el('div',{className:'dock-apps'},items),
    button(icon('windows',17),()=>{closeStart(false);showSwitcher();},{className:'dock-control windows-control','data-dock-key':'windows','aria-label':t('Open windows','Jendela terbuka'),title:t('Open windows','Jendela terbuka')}),status);
  dock.querySelector('.dock-apps').scrollLeft=scrollLeft;
  if (focusKey) [...dock.querySelectorAll('button')].find(node=>node.dataset.dockKey===focusKey)?.focus({preventScroll:true});
}
function renderSystem() {
  clockNode=el('time',{className:'system-time'});
  const soundLabel=preferences.muted?t('Unmute sound','Nyalakan suara'):t('Mute sound','Bisukan suara');
  const localeLabel=(preferences.locale==='id'?'ID. ':'EN. ')+t('Ganti ke Bahasa Indonesia','Switch to English');
  status.replaceChildren(el('div',{className:'system-tray'},
      button(preferences.locale==='id'?'ID':'EN',()=>savePrefs({locale:preferences.locale==='id'?'en':'id'}),{className:'locale-control','data-dock-key':'locale','aria-label':localeLabel,title:localeLabel}),
      button(icon(preferences.muted?'mute':'sound',16),()=>savePrefs({muted:!preferences.muted}),{'data-dock-key':'sound','aria-label':soundLabel,title:soundLabel}),
      clockNode));

}
function renderHomeCopy() {
  launcherSearch.placeholder=t('Find an app','Cari aplikasi');
  launcherSearch.setAttribute('aria-label',launcherSearch.placeholder);
  side.setAttribute('aria-label',t('Applications','Aplikasi'));
  side.replaceChildren(grid);
  startPanel.setAttribute('aria-label',t('Start menu','Menu Mulai'));
  startPanel.replaceChildren(el('div',{className:'start-rail'},'For Poem ',el('span',{},'OS')),
    el('div',{className:'start-content'},el('header',{className:'start-heading'},el('img',{src:'/art/bloom.svg',alt:'',width:24,height:24}),el('strong',{},t('Programs','Program'))),
      el('div',{className:'search-box'},icon('search',16),launcherSearch),startList,
      el('div',{className:'start-bottom'},
        button([icon('home',16),t('Show desktop','Tampilkan desktop')],()=>{closeStart(false);windows.home();},{className:'start-command'}),
        button([icon('settings',16),t('Replay opening','Putar pembuka')],()=>{closeStart();showBoot(false);},{className:'start-command'}),
        button([el('img',{src:'/art/bloom.svg',alt:'',width:16,height:16}),t('About For Poem','Tentang For Poem')],()=>{closeStart();revealDialog(menu,el('h2',{},'For Poem'),el('p',{},t('A personal desktop by Mikael Kalesaran.','Desktop personal karya Mikael Kalesaran.')));},{className:'start-command'}))));
  scene.setAttribute('aria-label',t('Illustrated garden','Ilustrasi kebun'));
  phaseNode=el('span',{className:'phase-label'});
  dateNode=el('button',{type:'button',className:'scene-date'});
  dateNode.addEventListener('click',()=>{const id=preferences.widget==='pet'?'capybara':preferences.widget;if(registry.has(id))openApp(id);});
  sceneHeader.replaceChildren(phaseNode,dateNode);
  wordmark.replaceChildren(el('p',{},'For Poem'));
  sceneFooter.replaceChildren(
    el('span',{className:'scene-caption'},t('The pond','Kolam')),
    el('span',{className:'scene-credit'},'Mikael Kalesaran'));
  renderGrid();
}
function renderShelf(){
  const signature=JSON.stringify([preferences.locale,preferences.widget]);
  if(signature===shelfSignature)return;
  shelfSignature=signature;
  shelf.hidden=!['clock','shelf'].includes(preferences.widget);
  shelf.setAttribute('aria-label',t('Desktop widgets','Widget desktop'));
  shelfNodes=shelf.hidden?[]:[['pet','capybara'],['focus','focus'],['garden','garden']].map(([id,app])=>{
    const label=appName(app,preferences.locale);
    const value=el('span',{className:'shelf-value'},'…');
    const mark=id==='pet'?el('img',{src:'/art/capybara.svg',alt:'',width:34,height:30}):desktopIcon(app,23);
    const node=button([mark,el('span',{className:'shelf-copy'},el('strong',{},label),value)],()=>openApp(app),{className:'shelf-widget',title:label});
    return {id,value,node};
  });
  shelf.replaceChildren(...shelfNodes.map(item=>item.node));
}
function renderCompanion() {
  companion.hidden=!preferences.companion;
  const title=preferences.petName||t('Capybara','Kapibara');
  const key=JSON.stringify([title,companionOutfit,companion.dataset.pose??'idle']);
  if(key===lastCompanionKey)return;
  lastCompanionKey=key;
  const wasFocused=companion.contains(document.activeElement);
  const art=character(companionOutfit,companion.dataset.pose??'idle');
  const action=button([art,el('span',{className:'companion-name'},title)],()=>openApp('capybara'),{'aria-label':title,title});
  dragObject(action,companion,()=>petPosition,position=>{petPosition=position;},true);
  companion.replaceChildren(action);
  if(wasFocused)action.focus({preventScroll:true});
}
function renderDecoration() {
  decoration.replaceChildren();
  if (preferences.decor==='none') return;
  const box=preferences.decor==='box';
  const capy=preferences.decor==='capybara';
  decoration.style.setProperty('--object-x',`${preferences.decorX}%`);
  decoration.style.setProperty('--object-y',`${preferences.decorY}%`);
  decoration.style.setProperty('--object-angle',`${preferences.decorAngle}deg`);
  decoration.style.setProperty('--object-scale',preferences.decorScale/100);
  const action=button(el('img',{src:box?'/art/music-box.svg':capy?'/art/capybara-sticker.svg':'/art/bloom.svg',alt:'',width:box?110:capy?90:42}),()=>openApp(box?'music-box':capy?'capybara':'garden'),{'aria-label':box?t('Open Music Box','Buka Kotak Musik'):capy?t('Open Capybara','Buka Kapibara'):t('Open Garden','Buka Kebun')});
  dragObject(action,decoration,()=>({x:preferences.decorX,y:preferences.decorY}),position=>savePrefs({decorX:position.x,decorY:position.y}));
  decoration.append(action);
}
function dragObject(handle,object,coordinates,save,pet=false) {
  let drag;
  let suppress=false;
  handle.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    if(pet&&matchMedia('(max-width:760px), (max-height:480px) and (pointer:coarse)').matches)return;
    const {x,y}=coordinates();
    drag={pointerId:event.pointerId,x,y,left:event.clientX,top:event.clientY,moved:false};
    try{handle.setPointerCapture(event.pointerId);}catch{drag=undefined;}
  });
  handle.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointerId||!scene.clientWidth||!scene.clientHeight)return;
    const dx=event.clientX-drag.left;
    const dy=event.clientY-drag.top;
    if(!drag.moved&&Math.hypot(dx,dy)<9)return;
    drag.moved=true;
    const bound=(value,min,max)=>Math.min(max, Math.max(min,value));
    drag.next={x:bound(drag.x+(pet?-dx:dx)*100/scene.clientWidth,5,pet?57:64),y:bound(drag.y-dy*100/scene.clientHeight,8,56)};
    object.style.setProperty('--object-x',`${drag.next.x}%`);
    object.style.setProperty('--object-y',`${drag.next.y}%`);
    if(pet){clearTimeout(petMoodTimer);object.dataset.pose='held';handle.querySelector('svg')?.setAttribute('data-character-pose','held');}
  });
  handle.addEventListener('pointercancel',()=>{
    if(!drag)return;
    object.style.setProperty('--object-x',`${drag.x}%`);
    object.style.setProperty('--object-y',`${drag.y}%`);
    drag=undefined;
    if(pet&&object.dataset.pose==='held'){delete object.dataset.pose;handle.querySelector('svg')?.setAttribute('data-character-pose','idle');lastCompanionKey=undefined;}
  });
  handle.addEventListener('lostpointercapture',()=>{
    if(pet&&object.dataset.pose==='held'){delete object.dataset.pose;handle.querySelector('svg')?.setAttribute('data-character-pose','idle');lastCompanionKey=undefined;}
    if(drag?.moved) {
      suppress=true;
      const position=drag.next;
      setTimeout(()=>{suppress=false;save(position);if(pet)renderCompanion();},0);
    }
    drag=undefined;
  });
  handle.addEventListener('click',event=>{
    if(suppress){event.preventDefault();event.stopImmediatePropagation();}
  },{capture:true});
}
const phaseIcons = {morning:'sun',afternoon:'sun',evening:'sunset',midnight:'moon'};
const captions = {pond:['The pond','Kolam'],window:['View from the window','Pemandangan dari jendela'],hill:['The hillside','Lereng bukit'],paper:['Pressed paper','Kertas cetak'],plain:['Plain wallpaper','Latar polos'],local:['Local wallpaper','Latar dari perangkat']};
function refreshClock() {
  const time=new Date();
  if(clockNode)clockNode.title=new Intl.DateTimeFormat(preferences.locale==='id'?'id-ID':'en-US',{dateStyle:'full'}).format(time);
  const locale=preferences.locale==='id'?'id-ID':'en';
  const phase=preferences.phase==='auto'?phaseAt(time.getHours()):preferences.phase;
  shell.dataset.phase=phase;
  if (clockNode) {
    clockNode.textContent=new Intl.DateTimeFormat(locale,{hour:'numeric',minute:'2-digit'}).format(time);
    clockNode.dateTime=time.toISOString();
  }
  if (phaseNode?.dataset.phase!==phase) {
    phaseNode?.replaceChildren(icon(phaseIcons[phase],16),t(...names[phase]));
    if (phaseNode) phaseNode.dataset.phase=phase;
  }
  if (dateNode) {
    dateNode.hidden=preferences.widget==='none';
    const widget=preferences.widget;
    const revision=++widgetRevision;
    const requestedLocale=preferences.locale;
    widgetText(db,widget,requestedLocale,companion.dataset.pose,time).then(value=>{
      if(revision===widgetRevision && dateNode.textContent!==value)dateNode.textContent=value;
    }).catch(()=>{if(revision===widgetRevision)dateNode.textContent=t('Open widget','Buka widget');});
    dateNode.disabled=!['focus','calendar','weather','pet','notes','garden'].includes(widget);
    const nodes=shelfNodes;
    for(const item of nodes)widgetText(db,item.id,requestedLocale,companion.dataset.pose,time).then(value=>{if(nodes===shelfNodes&&revision===widgetRevision&&item.value.textContent!==value)item.value.textContent=value;}).catch(()=>{if(nodes===shelfNodes&&revision===widgetRevision)item.value.textContent=t('Open','Buka');});
  }
}
async function renderWallpaper() {
  const sequence=++wallpaperRequest;
  const wall=preferences.wallpaper;
  let url;
  if (wall==='local') {
    const blob=await db.get('privateBlobs','wallpaper').catch(()=>null);
    if (sequence!==wallpaperRequest) return;
    if (blob instanceof Blob) url=URL.createObjectURL(blob);
  } else if (wall!=='plain') url=`/art/retro/${wall}.png`;
  scene.dataset.wallpaper=wall;
  if (wallpaperUrl?.startsWith('blob:')) URL.revokeObjectURL(wallpaperUrl);
  wallpaperUrl=url;
  art.style.backgroundImage=url?`url("${url}")`:'none';
  sceneFooter.querySelector('.scene-caption').textContent=t(...captions[wall]);
}
function applyPreferences(previous) {
  const changedLocale=!previous || previous.locale!==preferences.locale;
  document.documentElement.lang=preferences.locale;
  const {theme,motion:motionPreference,quality,cursor,palette} = preferences;
  Object.assign(shell.dataset,{theme,motion:motionPreference,quality,cursor});
  if (palette) {
    const channels = palette.slice(1).match(/../g).map(value=>Number.parseInt(value,16)/255);
    const luminance=channels.map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4)
      .reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
    shell.style.setProperty('--custom-accent',palette);
    shell.style.setProperty('--accent',palette);
    shell.style.setProperty('--accent-ink',luminance>.179?'#000':'#fff');
  }
  else for(const key of ['--custom-accent','--accent','--accent-ink']) shell.style.removeProperty(key);
  if(previous?.quality!==quality)rendering.refresh();
  if (changedLocale || previous?.muted!==preferences.muted) {
    const key=document.activeElement?.dataset?.dockKey;
    renderSystem();
    if(key)status.querySelector(`[data-dock-key="${key}"]`)?.focus({preventScroll:true});
  }
  if (changedLocale) {
    renderHomeCopy();
    if (previous && !preferences.onboarded && !setupPanel.hidden) showSetup();
    if (previous) windows.relocalize();
  } else if (previous?.order.join()!==preferences.order.join()) renderGrid();
  if (changedLocale || previous?.wallpaper!==preferences.wallpaper) renderWallpaper();
  renderShelf();
  if(!preferences.companion)groundCompanion();
  renderCompanion();
  renderDecoration();
  refreshClock();
  renderDock();
  audio.update();
  motion.preferencesChanged();
  opening?.refresh();
}
function showSetup() {
  setupPending=true;
  setupPanel.hidden=false;
  desktop.inert=true;
  dock.inert=true;
  layer.inert=true;
  const name=el('input',{id:'pet-name',name:'petName',maxLength:24,placeholder:t('Optional','Opsional'),value:preferences.petName});
  const form=el('form',{},el('label',{for:'pet-name'},t('Name your capybara','Beri nama kapibaramu')),name,
    el('div',{className:'form-actions'},
      el('button',{className:'action',type:'submit'},t('Open desktop','Buka desktop')),
      button(t('Skip for now','Lewati dulu'),()=>finish(''),{className:'action secondary'})));
  let submitting=false;
  async function finish(value) {
    if(submitting)return;
    submitting=true;
    if (!(await savePrefs({petName:value,onboarded:true}))) {submitting=false;return;}
    setupPanel.hidden=true;
    setupPending=false;
    desktop.inert=false;
    dock.inert=false;
    layer.inert=false;
    (shell.querySelector('.start-button')??initialFocus)?.focus();
    systemSounds.play('ready');
    scene.dataset.delivery='true';
    openApp('music-box');
    setTimeout(()=>{delete scene.dataset.delivery;},1300);
  }
  form.addEventListener('submit',event=>{event.preventDefault();finish(name.value);});
  setupPanel.replaceChildren(el('img',{src:'/art/capybara.svg',alt:'',width:92,height:63}),
    el('div',{},el('h2',{},t('Welcome to For Poem','Selamat datang di For Poem')),form));
  if(document.activeElement===document.body)name.focus();
}
function showBoot(first) {
  closeStart(false);
  opening?.dispose();
  opening=createOpening({
    shell,getPrefs:prefs,
    changeLocale:locale=>savePrefs({locale}),
    onFinish(){
      opening=undefined;
      motion.revealHome();
      if(first&&!preferences.onboarded)showSetup();
    }
  });
}
grid.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  const items=[...grid.querySelectorAll('button')];
  const index=items.indexOf(document.activeElement);
  if(index<0)return;
  const next=event.key==='Home'?0:event.key==='End'?items.length-1:spatialNeighbor(items.map(node=>node.getBoundingClientRect()),index,event.key);
  if(next>=0){event.preventDefault();items[next]?.focus();}
});
launcherSearch.addEventListener('input',renderStartList);
launcherSearch.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();startList.querySelector('button')?.click();}});
startPanel.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();closeStart();return;}
  if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  if(event.target===launcherSearch&&['Home','End'].includes(event.key))return;
  const items=[launcherSearch,...startPanel.querySelectorAll('.start-list button,.start-command')];
  const index=items.indexOf(document.activeElement);
  if(index<0)return;
  event.preventDefault();items[event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();
});
document.addEventListener('pointerdown',event=>{
  if(!startPanel.hidden&&!startPanel.contains(event.target)&&!event.target.closest('.start-button'))closeStart(false);
  for(const details of layer.querySelectorAll('.window-menu[open]'))if(!details.contains(event.target))details.open=false;
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!startPanel.hidden){event.preventDefault();closeStart();return;}
  if(event.key==='Escape'){const details=layer.querySelector('.app-window[data-active=true] .window-menu[open]');if(details){event.preventDefault();details.open=false;details.querySelector('summary')?.focus();}}
});
shell.addEventListener('click',event=>{
  if(event.target.closest('.window-control.control-close,.window-control.control-minimize'))systemSounds.play('close');
  else if(event.target.closest('.window-control.control-maximize,.window-control.control-back,.home-control'))systemSounds.play('switch');
  else if(event.target.closest('.opening-skip'))systemSounds.play('ready');
},{capture:true});
function desktopMenu(){
  revealDialog(menu,el('h2',{},'Desktop'),
    button(t('Change wallpaper','Ganti latar'),()=>{menu.close();openApp('settings');},{className:'action secondary'}),
    button(t('New virtual folder','Folder virtual baru'),()=>{menu.close();openApp('files',{intent:{action:'new-folder'}});},{className:'action secondary'}),
    button(t('Show desktop','Tampilkan desktop'),()=>{menu.close();windows.home();},{className:'action secondary'}));
}
scene.addEventListener('contextmenu',event=>{
  if(event.target.closest('button'))return;
  event.preventDefault();
  desktopMenu();
});
scene.addEventListener('pointerdown',event=>{
  if(event.pointerType==='mouse'||event.target.closest('button'))return;
  clearTimeout(wallpaperGesture?.timer);
  wallpaperGesture={x:event.clientX,y:event.clientY,timer:setTimeout(desktopMenu,650)};
});
scene.addEventListener('pointermove',event=>{
  if(wallpaperGesture&&Math.hypot(event.clientX-wallpaperGesture.x,event.clientY-wallpaperGesture.y)>10)clearTimeout(wallpaperGesture.timer);
});
for(const name of ['pointercancel','pointerup','pointerleave'])scene.addEventListener(name,()=>clearTimeout(wallpaperGesture?.timer));
document.addEventListener('for-poem:outfit',async event=>{
  companionOutfit=event.detail?.outfitIds??{};
  renderCompanion();
  refreshClock();
});
document.addEventListener('for-poem:wallpaper',renderWallpaper);
document.addEventListener('for-poem:boot',()=>showBoot(false));
document.addEventListener('for-poem:pet-pose',event=>{
  const pose=event.detail?.pose;
  if(typeof pose!=='string'||!Object.hasOwn(poses,pose)||companion.dataset.pose==='held'&&pose!=='land'&&!event.detail.intentional)return;
  if(event.detail.intentional&&pose!=='held')systemSounds.play('pet');
  if(climbing)groundCompanion();
  companion.dataset.pose=pose;
  renderCompanion();
  clearTimeout(petMoodTimer);
  refreshClock();
  petMoodTimer=setTimeout(()=>{if(companion.dataset.pose===pose){delete companion.dataset.pose;renderCompanion();refreshClock();}},Math.min(10000,Math.max(100,Number(event.detail.duration)||1000)));
});
document.addEventListener('visibilitychange',()=>{refreshClock();if(document.hidden){groundCompanion();clearTimeout(petMoodTimer);delete companion.dataset.pose;renderCompanion();}});
addEventListener('focus',refreshClock);
addEventListener('resize',groundCompanion);
let clockTick=0;
setInterval(()=>{if(!document.hidden){clockTick++;if(preferences.widget==='focus'||clockTick%(shelf.hidden?10:5)===0)refreshClock();}},1000);
setInterval(()=>{
  if(document.hidden||!preferences.companion||preferences.motion==='reduced'||shell.dataset.rendering==='low'
    ||matchMedia('(prefers-reduced-motion: reduce), (max-width: 760px)').matches
    ||companion.dataset.pose)return;
  if(setupPending||opening||!startPanel.hidden||scene.querySelector(':focus-visible'))return;
  if(windows.active){
    const anchor=windows.exteriorAnchor();
    if(!anchor)return;
    climbing=anchor.id;
    shell.append(companion);
    Object.assign(companion.style,{position:'absolute',left:anchor.x+'px',top:anchor.y+'px',width:'84px',height:'75px',pointerEvents:'none',zIndex:'230'});
    companion.dataset.pose='climb';
    renderCompanion();
    climbTimer=setTimeout(groundCompanion,2400);
    return;
  }
  const phase=shell.dataset.phase;
  if(phase==='midnight'){
    document.dispatchEvent(new CustomEvent('for-poem:pet-pose',{detail:{pose:'sleep',duration:10000}}));
    return;
  }
  if(++roamStep%3===0){document.dispatchEvent(new CustomEvent('for-poem:pet-pose',{detail:{pose:'curious',duration:1800}}));return;}
  const previous=petPosition;
  petPosition={x:[11,18,9,14][roamStep%4],y:10};
  const offset=(petPosition.x-previous.x)*scene.clientWidth/100;
  companion.style.setProperty('--object-x',`${petPosition.x}%`);
  motion.animate(companion,[{transform:`translateX(${offset}px)`},{transform:'translateX(0)'}],{duration:1900,easing:'cubic-bezier(0.77,0,0.175,1)'});
  companion.style.setProperty('--object-y',`${petPosition.y}%`);
  document.dispatchEvent(new CustomEvent('for-poem:pet-pose',{detail:{pose:'walk',duration:1400}}));
},18000);
applyPreferences();
initialFocus=shell.querySelector('.brand-button');
await windows.restore().catch(()=>toast(t('Window layout could not be restored.','Tata letak jendela gagal dipulihkan.')));
const savedPet=await db.get('pet','main').catch(()=>undefined);
if (savedPet?.outfitIds) document.dispatchEvent(new CustomEvent('for-poem:outfit',{detail:savedPet}));
if (!db.persistent) toast(t('This browser is using temporary storage.','Browser memakai penyimpanan sementara.'));
if (!preferences.onboarded) {
  if (preferences.startup==='quick') showSetup();
  else showBoot(true);
}
performance.mark('shell-ready');

db.subscribe(event=>{if(event.data?.includes('preferences'))reapply().catch(()=>{});if(event.data?.includes('pet'))db.get('pet','main').then(value=>{companionOutfit=value?.outfitIds??{};renderCompanion();refreshClock();}).catch(()=>{});});
sync.watch();
startOffline();
