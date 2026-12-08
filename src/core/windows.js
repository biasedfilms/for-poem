import { el, button } from './dom.js';
import { icon } from './icons.js';
import { constrain } from './model.js';
import { normalizedBounds, restoreBounds } from './shell-model.js';
import { appName, registry } from './registry.js';

export function createWindows({ layer, shell, db, sharedAudio, prefs, savePrefs, toast, sync, motion, update }) {
  const records = new Map();
  const departing = new Map();
  const mobile = matchMedia('(max-width: 760px), (max-height: 480px) and (pointer: coarse)');
  let active;
  let serial = 0;
  let pendingNavigation;
  let cachedLayout = {};
  let ready = false;
  let layoutWrites=Promise.resolve();
  const t = (en, id) => prefs().locale === 'id' ? id : en;
  const space = () => ({ w: layer.clientWidth, h: layer.clientHeight });
  function persist() {
    if (!ready) return;
    const bounds = { ...cachedLayout };
    const view = space();
    if (!mobile.matches && view.w && view.h) for (const r of records.values()) {
      bounds[r.id] = normalizedBounds(r.bounds,view);
    }
    cachedLayout = bounds;
    const snapshot={bounds,open:[...records.values()].filter(r=>r.descriptor.restore).map(r=>({id:r.id,minimized:r.minimized}))};
    layoutWrites=layoutWrites.then(()=>db.set('layout','windows',snapshot)).catch(()=>toast(t('Window layout could not be saved.','Tata letak jendela gagal disimpan.')));
    return layoutWrites;
  }
  function targetBounds(record) {
    const view = space();
    if (record.mode === 'max') return { x:0, y:0, ...view };
    if (record.mode) return { x:record.mode === 'right' ? Math.ceil(view.w/2) : 0, y:0, w:Math.floor(view.w/2), h:view.h };
    return constrain(record.bounds, view);
  }
  function draw(record) {
    const {x,y,w,h} = targetBounds(record);
    Object.assign(record.frame.style, { left:`${x}px`, top:`${y}px`, width:`${w}px`, height:`${h}px` });
  }
  function refresh(allowMotion = true) {
    const mobileApp=mobile.matches && Boolean(active);
    shell.dataset.appOpen=String(mobileApp);
    const desktop=shell.querySelector('.desktop-home');
    if(desktop)desktop.inert=mobileApp||!shell.querySelector('.setup-panel')?.hidden;
    for (const r of records.values()) {
      const visible = !r.minimized && (!mobile.matches || r.id === active);
      const running = visible && !document.hidden && r.id === active;
      if (running !== r.running) {
        r.running = running;
        if (running) r.instance?.resume?.();
        else { r.instance?.suspend?.(); r.audio.quiet(); }
      }
      if (r.visible !== visible) {
        r.visible = visible;
        const transition=r.transition=(r.transition??0)+1;
        motion.cancel(r.frame);
        if (visible) {
          r.frame.hidden = false;
          if (allowMotion && !r.restoring) motion.enter(r.frame, mobile.matches);
        } else if (allowMotion && !r.frame.hidden) {
          const anchor = [...shell.querySelectorAll('.dock-app')].find(node => node.dataset.launch === r.id);
          motion.leave(r.frame, mobile.matches, anchor).then(() => { if (!r.visible&&r.transition===transition) r.frame.hidden = true; });
        } else r.frame.hidden = true;
      }
      r.frame.dataset.active = String(active === r.id);
      r.title.textContent = appName(r.id, prefs().locale);
      r.body.setAttribute('aria-label', r.title.textContent);
      r.frame.style.zIndex = r.z;
      r.frame.inert = !visible;
      if(visible)r.frame.removeAttribute('aria-hidden');
      else r.frame.setAttribute('aria-hidden','true');
      r.frame.dataset.mode=r.mode??'normal';
      draw(r);
    }
    update();
  }
  function focus(record, moveFocus = true) {
    active = record.id;
    record.minimized = false;
    record.z = ++serial;
    if (serial > 200) {
      [...records.values()].sort((a,b)=>a.z-b.z).forEach((r,i)=>{ r.z=i+1; });
      serial = records.size;
    }
    refresh();
    if (moveFocus) record.body.focus({ preventScroll:true });
  }
  function chooseNext() {
    if (mobile.matches) return undefined;
    return [...records.values()].filter(r=>!r.minimized).sort((a,b)=>b.z-a.z)[0]?.id;
  }
  function scopedAudio(id) {
    const stops = new Set();
    return {
      start: () => sharedAudio.start(),
      get currentTime() { return sharedAudio.currentTime; },
      note(midi, options) {
        const channel=id==='piano'?'instrumentVolume':id==='arcade'?'gameVolume':'musicVolume';
        const physicalStop = sharedAudio.note(midi, {...options,volume:(options?.volume??0.3)*prefs()[channel]});
        const stop = () => { clearTimeout(expiry); stops.delete(stop); physicalStop(); };
        const expiry = setTimeout(() => stops.delete(stop), 4800 + (options?.delay ?? 0) * 1000);
        stops.add(stop);
        return stop;
      },
      quiet() { for (const stop of stops) stop(); }
    };
  }
  async function mount(record) {
    const signal=record.abort.signal;
    try {
      const module = await record.descriptor.load();
      if (signal.aborted) return;
      const instance = await module.mount({
        id:record.id, root:record.body, signal, locale:prefs().locale, t,
        db, audio:record.audio, toast, open, prefs:prefs(), savePrefs, getPrefs:prefs, sync, canUpdate:()=>records.size===1,
        close:() => close(record.id), isActive:() => record.running
      });
      if (signal.aborted) { instance?.dispose?.(); return; }
      record.instance = instance;
      if (!record.restoring) motion.revealApp(record.body);
      if(record.intent){instance?.navigate?.(record.intent);record.intent=undefined;}
      if (record.running) instance?.resume?.();
      else instance?.suspend?.();
    } catch (error) {
      if (signal.aborted) return;
      record.body.replaceChildren(el('p',{className:'app-error',role:'alert'},t('This app could not open.','Aplikasi gagal dibuka.')),button(t('Try again','Coba lagi'),()=>mount(record),{className:'action'}));
      if (import.meta.env.DEV) console.error(error);
    }
  }
  function control(name, en, indonesian, fn) {
    const label = t(en, indonesian);
    return button(icon(name,16),fn,{className:`window-control control-${name}`,'aria-label':label,title:label});
  }
  function setupDrag(record, target, resize = false) {
    target.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || mobile.matches || record.mode || event.target.closest('button,details')) return;
      motion.cancel(record.frame);
      focus(record, false);
      try {target.setPointerCapture(event.pointerId);} catch {return;}
      record.frame.dataset.dragging='true';
      const {clientX,clientY,pointerId} = event;
      const start = targetBounds(record);
      let next = start;
      function move(e) {
        if (e.pointerId !== pointerId) return;
        const dx=e.clientX-clientX, dy=e.clientY-clientY;
        next=constrain(resize ? {...start,w:start.w+dx,h:start.h+dy} : {...start,x:start.x+dx,y:start.y+dy},space());
        if (resize) Object.assign(record.frame.style,{width:`${next.w}px`,height:`${next.h}px`});
        else record.frame.style.transform=`translate(${next.x-start.x}px,${next.y-start.y}px)`;
      }
      function finish(e) {
        if (e.pointerId !== pointerId) return;
        target.removeEventListener('pointermove',move);
        target.removeEventListener('lostpointercapture',finish);
        target.removeEventListener('pointercancel',cancel);
        record.frame.style.transform='';
        delete record.frame.dataset.dragging;
        record.bounds=next;
        draw(record);
        persist();
      }
      function cancel(e){if(e.pointerId!==pointerId)return;next=start;finish(e);}
      target.addEventListener('pointercancel',cancel,{signal:record.abort.signal});
      target.addEventListener('pointermove',move,{signal:record.abort.signal});
      target.addEventListener('lostpointercapture',finish,{signal:record.abort.signal});
    },{signal:record.abort.signal});
  }
  function setMode(record, mode) {
    const before = record.frame.getBoundingClientRect();
    motion.cancel(record.frame);
    record.mode = record.mode === mode ? null : mode;
    record.frame.dataset.mode=record.mode??'normal';
    draw(record);
    motion.bounds(record.frame, before);
  }
  function open(id, { navigation = true, restore = false, minimized = false, intent } = {}) {
    if (!registry.has(id)) return;
    if (mobile.matches && navigation && active !== id) {
      if (history.state?.poemApp) history.replaceState({poemApp:id},'');
      else history.pushState({poemApp:id},'');
    }
    if (records.has(id)) {
      const record=records.get(id);
      record.restoring=false;
      focus(record);
      if(intent){
        if(record.instance)record.instance.navigate?.(intent);
        else record.intent=intent;
      }
      persist();
      return;
    }
    const oldFrame = departing.get(id);
    if (oldFrame) { motion.cancel(oldFrame); oldFrame.remove(); departing.delete(id); }
    const descriptor = registry.get(id);
    const view = mobile.matches ? {w:1180,h:680} : space();
    const saved = cachedLayout[id];
    const w = Math.min(view.w, id === 'piano' ? 850 : 690);
    const h = Math.min(view.h, id === 'music-box' ? 585 : 550);
    const bounds = restoreBounds(saved,view,{x:(view.w-w)/2 + ((records.size%5)-2)*18,y:(view.h-h)/2+((records.size%5)-2)*14,w,h});
    const record = {id, descriptor, bounds, intent, restoring:restore, z:++serial, minimized, running:false, abort:new AbortController(),audio:scopedAudio(id), trigger:document.activeElement};
    record.title = el('h2',{id:'window-title-'+id},appName(id,prefs().locale));
    record.body = el('div',{className:'app-body',tabIndex:-1,role:'region'},el('p',{className:'app-loading',role:'status'},t('Opening…','Membuka…')));
    const menu = el('details',{className:'window-menu'},el('summary',{'aria-label':t('Window options','Opsi jendela')},'⋯'),
      el('div',{},
        button(t('Snap left','Letakkan di kiri'),()=>{menu.open=false;setMode(record,'left');record.body.focus({preventScroll:true});}),
        button(t('Snap right','Letakkan di kanan'),()=>{menu.open=false;setMode(record,'right');record.body.focus({preventScroll:true});}),
        button(t('Reset position','Atur ulang posisi'),()=>{record.mode=null;record.frame.dataset.mode='normal'; record.bounds=constrain({x:30,y:30,w:690,h:550},space());menu.open=false;draw(record);persist();record.body.focus({preventScroll:true});}),
        el('p',{},t('Alt + arrows to move. Shift + Alt + arrows to resize.','Alt + panah untuk geser. Shift + Alt + panah untuk ubah ukuran.'))));
    const titleBar = el('header',{className:'window-bar'},
      control('back','Home','Beranda',home),icon(id,18),record.title,menu,
      control('minimize','Minimize','Minimalkan',()=>minimize(id)),
      control('maximize','Maximize or restore','Maksimalkan atau pulihkan',()=>setMode(record,'max')),
      control('close','Close','Tutup',()=>close(id)));
    const grip = el('div',{className:'window-grip','aria-hidden':'true'});
    record.frame = el('article',{className:'app-window', 'data-app': id,'aria-labelledby':record.title.id},titleBar,record.body,grip);
    record.frame.addEventListener('pointerdown',()=>{if (active!==id) focus(record,false);});
    record.frame.addEventListener('focusin',()=>{if (active!==id) focus(record,false);});
    setupDrag(record,titleBar);
    setupDrag(record,grip,true);
    titleBar.addEventListener('dblclick',event=>{if (!event.target.closest('button,details') && !mobile.matches) setMode(record,'max');});
    records.set(id,record);
    layer.append(record.frame);
    if (!restore) focus(record);
    else refresh();
    mount(record);
    persist();
  }
  function minimize(id) {
    const record = records.get(id);
    if (!record) return;
    record.minimized=true;
    if (active===id) active=chooseNext();
    refresh();
    if (active) records.get(active)?.body.focus();
    else shell.querySelector('.home-control')?.focus();
    persist();
  }
  async function close(id) {
    const record = records.get(id);
    if (!record) return;
    const wasActive=active===id;
    if (wasActive && mobile.matches && history.state?.poemApp) {
      pendingNavigation = id;
      history.back();
    }
    record.abort.abort();
    try { record.instance?.dispose?.(); } catch (error) { if(import.meta.env.DEV)console.error(error); }
    record.audio.quiet();
    record.frame.inert=true;
    departing.set(id,record.frame);
    const exit=motion.leave(record.frame,mobile.matches).then(()=>{record.frame.hidden=true;});
    records.delete(id);
    if (wasActive) active=chooseNext();
    refresh();
    const nextActive=active;
    await Promise.all([persist(),exit]);
    const needsFocus=record.frame.contains(document.activeElement)||document.activeElement===document.body;
    record.frame.remove();
    if(departing.get(id)===record.frame)departing.delete(id);
    if (needsFocus && active===nextActive && wasActive && !mobile.matches) {
      if (active) records.get(active)?.body.focus({preventScroll:true});
      else if (record.trigger?.isConnected && !record.trigger.closest('[hidden],[inert]')) record.trigger.focus({preventScroll:true});
      else shell.querySelector('.home-control')?.focus();
    }
  }
  function home() {
    if (mobile.matches) {
      if (history.state?.poemApp) { history.back(); return; }
      active=undefined;
    } else {
      for (const record of records.values()) record.minimized=true;
      active=undefined;
    }
    refresh();
    shell.querySelector('.home-control')?.focus();
    persist();
  }
  addEventListener('popstate',event=>{
    if (!mobile.matches) return;
    const dialog=active && records.get(active)?.body.querySelector('dialog[open]');
    if(dialog && !pendingNavigation){dialog.close();history.pushState({poemApp:active},'');return;}
    if (event.state?.poemApp && event.state.poemApp !== pendingNavigation) open(event.state.poemApp,{navigation:false});
    else {active=undefined;refresh();shell.querySelector('.home-control')?.focus();}
    pendingNavigation=undefined;
  });
  addEventListener('resize',()=>{for(const r of records.values())motion.cancel(r.frame);refresh(false);});
  mobile.addEventListener('change',()=>{
    if (mobile.matches && active && !history.state?.poemApp) history.pushState({poemApp:active},'');
    if (!mobile.matches && history.state?.poemApp) history.replaceState(null,'');
    refresh(false);
  });
  document.addEventListener('visibilitychange',()=>refresh(false));
  document.addEventListener('keydown',event=>{
    if (!event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented || mobile.matches) return;
    const record=records.get(active);
    if (event.key === 'Tab' || document.querySelector('dialog[open]') || event.target.closest('input,textarea,select,[contenteditable=true]')) return;
    if (event.key.toLowerCase()==='w') {
      event.preventDefault();
      const ordered=[...records.values()].sort((a,b)=>b.z-a.z);
      if (ordered.length>1) focus(ordered[1]);
      return;
    }
    const vectors={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]};
    if (!record || !vectors[event.key]) return;
    event.preventDefault();
    motion.cancel(record.frame);
    const [dx,dy]=vectors[event.key];
    const b=record.bounds;
    record.mode=null;
    record.frame.dataset.mode='normal';
    record.bounds=constrain(event.shiftKey ? {...b,w:b.w+dx,h:b.h+dy} : {...b,x:b.x+dx,y:b.y+dy},space());
    draw(record);
    persist();
  });
  async function restore() {
    try {
      const saved = await db.get('layout','windows');
      cachedLayout=saved?.bounds && typeof saved.bounds === 'object' ? saved.bounds : {};
      const entries=Array.isArray(saved?.open) ? saved.open.slice(0,18) : [];
      for (const item of entries) {
        if (registry.get(item?.id)?.restore) open(item.id,{navigation:false,restore:true,minimized:Boolean(item.minimized)});
      }
      if (!mobile.matches) active=chooseNext();
      else if (history.state?.poemApp && records.has(history.state.poemApp)) {active=history.state.poemApp;records.get(active).minimized=false;}
      else if (history.state?.poemApp) history.replaceState(null,'');
    } finally {
      ready=true;
      refresh();
    }
  }
  return {
    open, close, home, restore, refresh, minimize,
    exteriorAnchor() {
      const record=records.get(active);
      if(!record||record.minimized||mobile.matches)return null;
      const frame=record.frame.getBoundingClientRect();
      const shellBounds=shell.getBoundingClientRect();
      if(frame.left-shellBounds.left<90)return null;
      return {id:record.id,x:frame.left-shellBounds.left-78,y:frame.top-shellBounds.top+56};
    },
    get active() { return active; },
    list: () => [...records.values()].map(({id,minimized})=>({id,minimized})),
    relocalize() {
      for (const r of records.values()) {
        r.abort.abort();
        try {r.instance?.dispose?.();} catch(error){if(import.meta.env.DEV)console.error(error);}
        r.audio.quiet();
        r.abort=new AbortController();
        // Isolate a late async mount from the replacement locale's live DOM.
        const previousBody=r.body;
        r.body=el('div',{className:'app-body',tabIndex:-1,role:'region'},el('p',{className:'app-loading',role:'status'},t('Opening…','Membuka…')));
        const hadFocus=previousBody.contains(document.activeElement);
        previousBody.replaceWith(r.body);
        r.frame.style.transform='';
        delete r.frame.dataset.dragging;
        const menu=r.frame.querySelector('.window-menu');
        menu.open=false;
        menu.querySelector('summary').setAttribute('aria-label',t('Window options','Opsi jendela'));
        const labelsMenu=[['Snap left','Letakkan di kiri'],['Snap right','Letakkan di kanan'],['Reset position','Atur ulang posisi']];
        [...menu.querySelectorAll('button')].forEach((node,i)=>node.textContent=t(...labelsMenu[i]));
        menu.querySelector('p').textContent=t('Alt + arrows to move. Shift + Alt + arrows to resize.','Alt + panah untuk geser. Shift + Alt + panah untuk ubah ukuran.');
        setupDrag(r,r.frame.querySelector('.window-bar'));
        setupDrag(r,r.frame.querySelector('.window-grip'),true);
        const labels={back:['Home','Beranda'],minimize:['Minimize','Minimalkan'],maximize:['Maximize or restore','Maksimalkan atau pulihkan'],close:['Close','Tutup']};
        for(const [key,words] of Object.entries(labels)){const control=r.frame.querySelector('.control-'+key);control.setAttribute('aria-label',t(...words));control.title=t(...words);}
        r.instance=undefined;
        if(hadFocus)r.body.focus({preventScroll:true});
        mount(r);
      }
      refresh();
    }
  };
}
