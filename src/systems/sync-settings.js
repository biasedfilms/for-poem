import { el, button } from '../core/dom.js';

export async function appendSettings(ctx,target) {
  if(!ctx.sync)return;
  const {sync,t,signal,toast}=ctx;
  const section=el('section',{className:'settings-group'});
  const info=el('p',{role:'status'});
  const commands=el('div');
  const sessionData=el('div');
  const intro=t('Optional encrypted sync includes supported settings, catalog items and game progress. Your journal, notes, pet name, calendar entries, files and media stay on this device.',
    'Sinkronisasi terenkripsi opsional mencakup pengaturan yang didukung, item katalog dan progres permainan. Jurnal, catatan, nama kapibara, agenda, berkas dan media tetap di perangkat ini.');
  section.append(el('h3',{},t('Encrypted sync','Sinkronisasi terenkripsi')),el('p',{},intro),info,commands,sessionData);
  target.append(section);
  let busy=false;
  function act(en,id,fn) {
    return button(t(en,id),async()=>{
      if(busy)return;
      busy=true;
      try{await fn();}
      catch(error){
        info.textContent=error?.code==='revision_conflict'||error?.message==='device_changed'?
          t('Changes arrived during sync. Try again to review them.','Ada perubahan saat sinkronisasi. Coba lagi untuk meninjaunya.'):
          t('Sync is unavailable or the recovery code could not be used.','Sinkronisasi tidak tersedia atau kode pemulihan tidak bisa dipakai.');
      }finally{busy=false;}
    },{className:'action secondary'});
  }
  async function refresh(newStatus) {
    if(signal.aborted||!target.isConnected)return;
    const {paired,enabled}=await sync.status();
    info.textContent=newStatus??(enabled?t('Sync is on.','Sinkronisasi aktif.'):paired?t('Sync is paused.','Sinkronisasi dijeda.'):t('Sync is off.','Sinkronisasi nonaktif.'));
    if(!paired) {
      commands.replaceChildren(act('Turn on sync','Nyalakan sinkronisasi',async()=>{
        const code=await sync.enable();
        await refresh();
        const recovery=el('textarea',{rows:3,readonly:true,'aria-label':t('Recovery code','Kode pemulihan')});
        recovery.value=code;
        sessionData.replaceChildren(el('p',{},t('Keep this recovery code somewhere safe. It can pair a second device and can be viewed only now.','Simpan kode pemulihan ini di tempat aman. Kode ini bisa menautkan perangkat kedua dan hanya bisa dilihat sekarang.')),
          recovery,act('Hide recovery code','Sembunyikan kode pemulihan',()=>sessionData.replaceChildren()));
        recovery.focus();recovery.select();
      }),act('Pair another device','Tautkan perangkat lain',()=>{
        const code=el('textarea',{rows:3,autocomplete:'off',spellcheck:false,'aria-label':t('Recovery code','Kode pemulihan')});
        sessionData.replaceChildren(code,act('Preview transfer','Pratinjau transfer',async()=>{
          const preview=await sync.pair(code.value);
          code.value='';
          conflictChoices(preview.conflicts,prefer=>sync.acceptPair(preview,{prefer}),true);
        }));
        code.focus();
      }));
    } else {
      commands.replaceChildren(
        enabled?act('Sync now','Sinkronkan sekarang',()=>doSync()):act('Resume sync','Lanjutkan sinkronisasi',async()=>{await sync.resume();await refresh();}),
        enabled?act('Pause sync','Jeda sinkronisasi',async()=>{await sync.disable();sessionData.replaceChildren();await refresh();}):null,
        act('Delete remote copy','Hapus salinan daring',()=>{
          sessionData.replaceChildren(el('p',{},t('Delete the encrypted remote copy and stop sync? The local data will remain.','Hapus salinan daring terenkripsi dan hentikan sinkronisasi? Data lokal tetap ada.')),
            act('Cancel','Batal',()=>sessionData.replaceChildren()),
            act('Delete encrypted copy','Hapus salinan terenkripsi',async()=>{await sync.deleteRemote();sessionData.replaceChildren();await refresh();}));
        }));
    }
  }
  function conflictChoices(conflicts,operation,pairing=false) {
    const finish=async prefer=>{
      const result=await operation(prefer);
      if(result.status==='synced'){sessionData.replaceChildren();await refresh(t('Sync completed.','Sinkronisasi selesai.'));}
      else if(result.status==='conflict')conflictChoices(result.conflicts,operation,pairing);
    };
    sessionData.replaceChildren(el('p',{},conflicts.length?
      t('Both copies have changes. Pick which value to keep where they differ.','Kedua salinan berubah. Pilih nilai yang disimpan untuk data yang berbeda.'):
      t('Ready to merge supported progress from both devices.','Siap menggabungkan progres yang didukung dari kedua perangkat.')),
      conflicts.length?act('Keep device changes','Simpan perubahan perangkat',()=>finish('device')):null,
      conflicts.length?act('Keep cloud changes','Simpan perubahan daring',()=>finish('cloud')):act(pairing?'Pair and merge':'Merge',pairing?'Tautkan dan gabungkan':'Gabungkan',()=>finish('device')),
      act('Cancel','Batal',()=>sessionData.replaceChildren()));
  }
  async function doSync() {
    const result=await sync.sync();
    if(result.status==='conflict')conflictChoices(result.conflicts,prefer=>sync.sync({prefer}));
    else await refresh(t('Sync completed.','Sinkronisasi selesai.'));
  }
  await refresh().catch(()=>toast(t('Sync settings could not be read.','Pengaturan sinkronisasi gagal dibaca.')));
}
