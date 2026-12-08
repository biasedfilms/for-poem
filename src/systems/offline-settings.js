import { el, button } from '../core/dom.js';
import { installEvent, startOffline, workerRequest } from './offline.js';
import { readRecipientContent } from '../services/content.js';
import { requestJSON } from '../services/http.js';
import { decode64, random64 } from '../services/sync-crypto.js';

const store='syncLocal';
const key='push';
export async function appendSettings(ctx,target) {
  const {db,t,signal,toast,canUpdate}=ctx;
  const status=el('p',{role:'status'});
  const pushStatus=el('p',{role:'status'});
  const offline=el('section',{className:'settings-group'},el('h3',{},t('Install and offline','Pasang dan luring')),status);
  const push=el('section',{className:'settings-group'},el('h3',{},t('Notifications','Notifikasi')),
    el('p',{},t('Off by default. If you opt in, this device may get a general notice when there is something new to open.','Bawaan nonaktif. Jika diaktifkan, perangkat ini bisa menerima pemberitahuan umum saat ada yang baru dibuka.')),pushStatus);
  target.append(offline,push);
  const act=(en,id,callback)=>button(t(en,id),callback,{className:'action secondary'});
  const registration=await startOffline();
  if(signal.aborted||!target.isConnected)return;
  const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  let busy=false;
  async function doPack(type) {
    if(busy)return;
    busy=true;
    try {
      if(type!=='arcadeStatus')status.textContent=t('Updating the offline pack…','Memperbarui paket luring…');
      const data=await workerRequest(type);
      packControls.hidden=!data.available;
      status.textContent=data.ready?t('The arcade is saved on this device.','Arkade tersimpan di perangkat ini.'):
        data.available?t(`Arcade download: ${Math.ceil(data.bytes/1024)} KB.`,`Unduhan arkade: ${Math.ceil(data.bytes/1024)} KB.`):
        t('The desktop is saved on this device.','Desktop tersimpan di perangkat ini.');
      download.hidden=data.ready;
      remove.hidden=!data.ready;
    }catch{
      status.textContent=t('Offline storage is unavailable right now.','Penyimpanan luring belum tersedia.');
      packControls.hidden=false;
      download.hidden=false;
      remove.hidden=true;
    }finally{busy=false;}
  }
  const download=act('Download arcade','Unduh arkade',()=>doPack('downloadArcade'));
  const remove=act('Remove game download','Hapus unduhan permainan',()=>doPack('removeArcade'));
  const packControls=el('div',{hidden:true},download,remove);
  if(registration) {
    if(!installed)offline.append(act('Install For Poem','Pasang For Poem',async()=>{
      const event=installEvent.current;
      if(event) {
        installEvent.current=null;
        await event.prompt().catch(()=>{});
      } else toast(t('Use your browser’s install or Add to Home Screen command when available.','Gunakan menu pasang atau Tambah ke Layar Utama pada browser jika tersedia.'));
    }));
    else offline.append(el('p',{},t('Opened as an installed app.','Dibuka sebagai aplikasi terpasang.')));
    offline.append(packControls);
    const update=act('Use the new version','Pakai versi baru',()=>{
      if(!canUpdate?.()){toast(t('Close the other windows before updating.','Tutup jendela lain sebelum memperbarui.'));return;}
      if(!registration.waiting)return;
      navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});
      registration.waiting.postMessage({type:'activateUpdate'});
    });
    const checkUpdate=()=>{update.hidden=!registration.waiting;};
    registration.addEventListener('updatefound',()=>{
      registration.installing?.addEventListener('statechange',checkUpdate,{signal});
    },{signal});
    offline.append(update);
    checkUpdate();
    await doPack('arcadeStatus');
  } else status.textContent=t('Install and offline tools are available in the supported production build.','Alat pemasangan dan luring tersedia pada versi produksi yang didukung.');
  if(signal.aborted||!target.isConnected)return;
  if(!registration||!('PushManager' in window)||!('Notification' in window)||!registration.pushManager) {
    pushStatus.textContent=t('This browser cannot receive push here. You can check for new Letters whenever you like.','Browser ini belum bisa menerima push di sini. Kamu bisa cek Surat kapan saja.');
    return;
  }
  const pushConfig=await requestJSON('/api/push/config',{signal}).catch(()=>null);
  const savedRegistration=await db.get(store,key);
  if(signal.aborted||!target.isConnected)return;
  const unavailable=t('Notification setup is unavailable here. You can check for new Letters whenever you like.','Pengaturan notifikasi belum tersedia di sini. Kamu bisa cek Surat kapan saja.');
  if(!pushConfig?.available&&!savedRegistration){
    pushStatus.textContent=unavailable;
    return;
  }
  let knownSubscription;
  function getSubscription(){
    let timer;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('push_lookup_timeout')),2000);});
    return Promise.race([Promise.resolve().then(()=>registration.pushManager.getSubscription()),timeout]).finally(()=>clearTimeout(timer));
  }
  const scope=el('select',{'aria-label':t('Notification source','Sumber notifikasi')},
    el('option',{value:'public'},t('Public updates','Pembaruan publik')),
    el('option',{value:'recipient'},t('Private deliveries','Kiriman pribadi')));
  const enable=act('Turn on notifications','Nyalakan notifikasi',()=>turnOn());
  const disable=act('Turn off notifications','Matikan notifikasi',()=>turnOff());
  const show=async()=>{
    const saved=await db.get(store,key);
    const denied=Notification.permission==='denied';
    scope.hidden=Boolean(saved)||!pushConfig?.available;
    enable.hidden=Boolean(saved)||denied||!pushConfig?.available;
    disable.hidden=!saved;
    pushStatus.textContent=saved?.active&&!denied
      ? knownSubscription?t('Notifications are on for this device.','Notifikasi aktif di perangkat ini.'):
        t('This device has a saved notification registration.','Perangkat ini memiliki pendaftaran notifikasi tersimpan.')
      : saved?t('Finish removing this device’s notification registration.','Selesaikan penghapusan pendaftaran notifikasi perangkat ini.'):
        denied?t('Notifications are blocked in browser settings.','Notifikasi diblokir di pengaturan browser.'):
        pushConfig?.available?t('Notifications are off.','Notifikasi nonaktif.'):unavailable;
  };
  let pushBusy=false;
  async function turnOn() {
    if(pushBusy)return;
    pushBusy=true;
    enable.disabled=true;
    let record;
    let subscription;
    try {
      if(!db.persistent)throw new Error('storage');
      const config=pushConfig;
      if(!config?.available)throw new Error('unavailable');
      const subscriptionRequest=registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode64(config.publicKey,65)});
      const selectedScope=scope.value;
      subscription=await subscriptionRequest;
      const csrf=selectedScope==='recipient'?(await readRecipientContent({signal})).csrf:undefined;
      if(selectedScope==='recipient'&&!csrf)throw new Error('recipient_required');
      record={endpoint:subscription.endpoint,capability:random64(32),scope:selectedScope,active:false};
      await db.set(store,key,record);
      await requestJSON('/api/push/subscribe',{method:'POST',csrf,body:{scope:selectedScope,subscription:subscription.toJSON(),capability:record.capability},signal});
      await db.set(store,key,{...record,active:true});
      knownSubscription=subscription;
      await show();
    } catch(error) {
      if(subscription)await subscription.unsubscribe().catch(()=>{});
      if(record) {
        try{
          await requestJSON('/api/push/unsubscribe',{method:'POST',body:{endpoint:record.endpoint,capability:record.capability}});
          await db.remove(store,key);
        }catch{}
      }
      await show().catch(()=>{});
      toast(error.message==='recipient_required'||error.status===401?t('Open a private delivery in Letters first.','Buka kiriman pribadi di Surat dulu.'):
        t('Notifications could not be turned on.','Notifikasi gagal dinyalakan.'));
    } finally {pushBusy=false;enable.disabled=false;}
  }
  async function turnOff() {
    if(pushBusy)return;
    pushBusy=true;
    disable.disabled=true;
    try {
      const record=await db.get(store,key);
      const subscription=knownSubscription??await getSubscription();
      if(subscription)await subscription.unsubscribe();
      knownSubscription=undefined;
      if(record) {
        await db.set(store,key,{...record,active:false});
        await requestJSON('/api/push/unsubscribe',{method:'POST',body:{endpoint:record.endpoint,capability:record.capability},signal});
        await db.remove(store,key);
      }
    }catch{toast(t('Could not finish removal. Try again while online.','Penghapusan belum selesai. Coba lagi saat daring.'));}
    finally{pushBusy=false;disable.disabled=false;await show();}
  }
  push.append(scope,enable,disable);
  await show();
}
