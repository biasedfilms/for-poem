import { el, button } from '../core/dom.js';
import { appName, registry } from '../core/registry.js';
import { defaultPrefs } from '../core/model.js';
import { categories, encodeBackup, openBackup, restoreBackup } from '../core/backup.js';
import '../styles/settings.css';

const options = {
  theme:[['blush','Blush','Merah Muda'],['tea','Milk Tea','Teh Susu'],['lavender','Lavender Night','Malam Lavender'],['garden','Garden','Kebun']],
  wallpaper:[['pond','Pond','Kolam'],['window','Window','Jendela'],['hill','Hillside','Lereng'],['paper','Pressed paper','Kertas cetak'],['plain','Plain','Polos'],['local','Local photo','Foto dari perangkat']],
  phase:[['auto','By local time','Sesuai waktu setempat'],['morning','Morning','Pagi'],['afternoon','Afternoon','Siang'],['evening','Evening','Sore'],['midnight','Midnight','Malam']],
  startup:[['postcard','Cinematic boot','Boot sinematik'],['quick','Quick start','Langsung masuk']],
  locale:[['en','English','English'],['id','Bahasa Indonesia','Bahasa Indonesia']],
  motion:[['auto','Match device','Ikuti perangkat'],['reduced','Reduce motion','Kurangi gerakan']],
  quality:[['auto','Automatic','Otomatis'],['low','Low power','Hemat daya'],['full','Full','Penuh']],
  soundPack:[['keys','Soft keys','Tuts lembut'],['wood','Wood','Kayu']],
  cursor:[['system','System','Sistem'],['crosshair','Crosshair','Bidik']],
  widget:[['clock','Date','Tanggal'],['shelf','Companion shelf','Rak teman'],['pet','Companion','Teman'],['calendar','Calendar','Kalender'],['focus','Focus','Fokus'],['weather','Weather','Cuaca'],['notes','Notes count','Jumlah catatan'],['garden','Garden','Kebun'],['none','None','Tanpa widget']],
  decor:[['none','None','Tanpa hiasan'],['flower','Flower stamp','Cap bunga'],['capybara','Capybara sticker','Stiker kapibara'],['box','Music Box','Kotak Musik']]
};
const categoryText={
  workspace:['Desktop and settings','Desktop dan pengaturan'],play:['Pet, games and garden','Kapibara, permainan dan kebun'],
  notes:['Notes','Catatan'],journal:['Journal','Jurnal'],calendar:['Calendar','Kalender'],files:['File and folder list','Daftar berkas dan folder'],
  media:['Local images, audio and other media','Gambar, audio dan media perangkat'],focus:['Focus sessions','Sesi fokus']
};

export async function mount(ctx) {
  const {root,db,locale,t,signal,savePrefs,getPrefs,toast,open}=ctx;
  const page=el('section',{className:'settings-page'});
  root.replaceChildren(page);
  const labels=(en,id)=>t(en,id);
  function group(en,id,...children) {return el('section',{className:'settings-group'},el('h3',{},t(en,id)),children);}
  function line(label, ...fields) {
    return el('div',{className:'setting-line'},el('span',{},label),el('div',{className:'setting-field'},fields));
  }
  function select(key,en,id,available=options[key]) {
    const label=t(en,id);
    const field=el('select',{'aria-label':label},available.map(([value,enText,idText])=>el('option',{value,selected:getPrefs()[key]===value},t(enText,idText))));
    field.addEventListener('change',async()=>{
      const saved=await savePrefs({[key]:field.value});
      if(!saved)field.value=getPrefs()[key];
      if(saved&&key==='locale') render();
    },{signal});
    return line(label,field);
  }
  function check(key,en,id) {
    const label=t(en,id);
    const field=el('input',{type:'checkbox',checked:getPrefs()[key],'aria-label':label});
    field.addEventListener('change',async()=>{if(!(await savePrefs({[key]:field.checked})))field.checked=getPrefs()[key];},{signal});
    return line(label,field);
  }
  function act(en,id,handler) {return button(t(en,id),handler,{className:'action secondary'});}
  function yesNo(message, callback) {
    const dialog=el('dialog',{className:'shell-dialog'},el('p',{},message),
      act('Cancel','Batal',()=>dialog.close()),
      button(t('Confirm','Konfirmasi'),async()=>{dialog.close();await callback();},{className:'action'}));
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    page.append(dialog);dialog.showModal();
  }
  function saveError() {toast(t('Changes could not be saved.','Perubahan gagal disimpan.'));}
  async function reset(keys) {
    if(await savePrefs(Object.fromEntries(keys.map(key=>[key,defaultPrefs[key]]))))render();
  }
  function wallpaperUpload() {
    const field=el('input',{type:'file',accept:'image/png,image/jpeg,image/webp,image/avif','aria-label':t('Choose a local wallpaper','Pilih latar dari perangkat')});
    field.addEventListener('change',async()=>{
      const file=field.files?.[0];
      if(!file)return;
      try {
        if(file.size>8*1024*1024||!/^image\/(jpeg|png|webp|avif)$/.test(file.type))throw new Error();
        const bmp=await createImageBitmap(file);
        const max=1800;
        const scale=Math.min(1,max/Math.max(bmp.width,bmp.height));
        const canvas=el('canvas',{width:Math.max(1,Math.round(bmp.width*scale)),height:Math.max(1,Math.round(bmp.height*scale))});
        canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);bmp.close();
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.86));
        if(!blob)throw new Error();
        await db.set('privateBlobs','wallpaper',blob);
        await savePrefs({wallpaper:'local'});
        document.dispatchEvent(new Event('for-poem:wallpaper'));
        render();
      } catch {toast(t('Choose a supported image under 8 MB.','Pilih gambar yang didukung di bawah 8 MB.'));}
    },{signal});
    return line(t('Local wallpaper','Latar dari perangkat'),field);
  }
  function mixer() {
    return el('details',{},el('summary',{},t('Volume by app','Volume per aplikasi')),
      [['systemVolume','System','Sistem'],['musicVolume','Music','Musik'],['instrumentVolume','Piano','Piano'],['gameVolume','Games','Permainan']].map(([key,en,id])=>{
        const slider=el('input',{type:'range',min:0,max:1,step:.05,value:getPrefs()[key],'aria-label':t(en,id)+' '+t('volume','volume')});
        slider.addEventListener('change',()=>savePrefs({[key]:Number(slider.value)}),{signal});
        return line(t(en,id),slider);
      }));
  }
  function decorationControls() {
    const definitions=[['decorX','Horizontal position','Posisi mendatar',5,64],['decorY','Vertical position','Posisi tegak',8,56],['decorAngle','Rotation','Rotasi',-30,30],['decorScale','Size','Ukuran',70,130]];
    return el('details',{},el('summary',{},t('Arrange decoration','Atur hiasan')),definitions.map(([key,en,id,min,max])=>{
      const field=el('input',{type:'range',min,max,step:1,value:getPrefs()[key],'aria-label':t(en,id)});
      field.addEventListener('change',()=>savePrefs({[key]:Number(field.value)}),{signal});
      return line(t(en,id),field);
    }));
  }
  function arrangement() {
    const section=el('details',{className:'settings-arrangement'},el('summary',{},t('Arrange launcher and dock','Atur peluncur dan dok')));
    const list=el('ol');
    function draw() {
      const {order,dock}=getPrefs();
      list.replaceChildren(...order.filter(id=>registry.has(id)).map(id=>{
        const title=appName(id,getPrefs().locale);
        const i=order.indexOf(id);
        const move=async(dest)=>{
          if (dest===i||dest<0||dest>=order.length)return;
          const next=[...order];
          next.splice(dest,0,next.splice(i,1)[0]);
          if(await savePrefs({order:next})) {
            draw();
            [...list.children].find(child=>child.dataset.app===id)?.querySelector('button')?.focus();
          }
        };
        const pin=el('input',{type:'checkbox',checked:dock.includes(id),'aria-label':t(`Pin ${title} to dock`,`Sematkan ${title} ke dok`)});
        pin.addEventListener('change',async()=>{
          if(pin.checked&&dock.length>=8){pin.checked=false;toast(t('The dock holds up to eight apps.','Dok memuat maksimal delapan aplikasi.'));return;}
          if(await savePrefs({dock:pin.checked?[...dock,id]:dock.filter(entry=>entry!==id)}))draw();
        },{signal});
        const up=button('↑',()=>move(i-1),{'aria-label':t(`Move ${title} up`,`Geser ${title} ke atas`),disabled:i===0});
        const down=button('↓',()=>move(i+1),{'aria-label':t(`Move ${title} down`,`Geser ${title} ke bawah`),disabled:i===order.length-1});
        const dockPos=dock.indexOf(id);
        const shiftDock=async(delta)=>{
          const next=[...dock];
          const target=dockPos+delta;
          if(target<0||target>=dock.length)return;
          [next[dockPos],next[target]]=[next[target],next[dockPos]];
          if(await savePrefs({dock:next}))draw();
        };
        const li=el('li',{draggable:true,'data-app':id},el('span',{},title),up,down,pin,
          dockPos>=0?button('←',()=>shiftDock(-1),{'aria-label':t(`Move ${title} left in dock`,`Geser ${title} ke kiri di dok`),disabled:dockPos===0}):null,
          dockPos>=0?button('→',()=>shiftDock(1),{'aria-label':t(`Move ${title} right in dock`,`Geser ${title} ke kanan di dok`),disabled:dockPos===dock.length-1}):null);
        li.addEventListener('dragstart',e=>e.dataTransfer.setData('text/x-for-poem-app',id));
        li.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('text/x-for-poem-app'))e.preventDefault();});
        li.addEventListener('drop',async e=>{
          const from=e.dataTransfer.getData('text/x-for-poem-app');
          if(from===id||!order.includes(from))return;
          e.preventDefault();
          const next=[...order];
          next.splice(i,0,next.splice(next.indexOf(from),1)[0]);
          if(await savePrefs({order:next}))draw();
        });
        return li;
      }));
    }
    draw();
    section.append(el('p',{},t('Use the arrows or drag an app. Check a box to pin it.','Pakai panah atau geser aplikasi. Centang untuk menyematkan.')),list);
    return section;
  }
  function backupPanel() {
    const details=el('details',{className:'settings-backup'},el('summary',{},t('Device backup','Cadangan perangkat')));
    const pick=(names,prefix)=>el('fieldset',{},el('legend',{},prefix),names.map(name=>el('label',{},el('input',{type:'checkbox',value:name}),t(...categoryText[name]))));
    const exportChoices=pick(Object.keys(categories),t('Include in export','Sertakan dalam ekspor'));
    const selected=container=>[...container.querySelectorAll('input:checked')].map(input=>input.value);
    const upload=el('input',{type:'file',accept:'.json,application/json','aria-label':t('Choose a For Poem backup','Pilih cadangan For Poem')});
    const preview=el('div',{className:'backup-preview'});
    upload.addEventListener('change',async()=>{
      if(!upload.files?.[0])return;
      try {
        const backup=await openBackup(upload.files[0]);
        if(signal.aborted)return;
        const imported=pick(backup.categories,t('Restore from this file','Pulihkan dari berkas ini'));
        const mode=el('select',{'aria-label':t('Restore method','Metode pemulihan')},el('option',{value:'merge'},t('Merge matching records','Gabungkan catatan')),el('option',{value:'replace'},t('Replace selected data','Ganti data terpilih')));
        const restore=act('Restore selected data','Pulihkan data terpilih',()=>{
          const choices=selected(imported);
          if(!choices.length){toast(t('Choose at least one category.','Pilih minimal satu kategori.'));return;}
          yesNo(t('Restore the selected categories from this file? Matching records may be replaced.','Pulihkan kategori terpilih dari berkas ini? Catatan yang cocok dapat ditimpa.'),async()=>{
            try{await restoreBackup(db,backup,choices,mode.value==='replace');location.reload();}
            catch{saveError();}
          });
        });
        preview.replaceChildren(imported,mode,restore);
      } catch {
        preview.replaceChildren(el('p',{role:'alert'},t('This backup could not be opened. Check the file and its size.','Cadangan tidak bisa dibuka. Periksa berkas dan ukurannya.')));
      }
    },{signal});
    details.append(el('p',{},t('Backups can contain private text and media. Store the file somewhere you trust.','Cadangan bisa berisi teks dan media pribadi. Simpan berkas di tempat yang kamu percayai.')),
      exportChoices,act('Export selected data','Ekspor data terpilih',async()=>{
        const chosen=selected(exportChoices);
        if(!chosen.length){toast(t('Choose at least one category.','Pilih minimal satu kategori.'));return;}
        try{
          const data=await encodeBackup(db,chosen);
          const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
          const link=el('a',{href:url,download:'for-poem-backup.json'});
          link.click();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
        }catch{toast(t('The backup is too large or could not be read.','Cadangan terlalu besar atau gagal dibaca.'));}
      }),upload,preview);
    return details;
  }
  async function plugins(target) {
    const modules=import.meta.glob('../systems/{offline-settings,sync-settings}.js');
    for(const load of Object.values(modules)) {
      const module=await load();
      if(signal.aborted||!target.isConnected)return;
      await module.appendSettings(ctx,target);
    }
  }
  async function render() {
    const {volume,palette}=getPrefs();
    const colors=el('input',{type:'color',value:palette||'#853e5a','aria-label':t('Custom accent color','Warna aksen sendiri')});
    colors.addEventListener('change',()=>savePrefs({palette:colors.value}),{signal});
    const gain=el('input',{type:'range',min:0,max:1,step:.05,value:volume,'aria-label':t('Master volume','Volume utama')});
    gain.addEventListener('change',()=>savePrefs({volume:Number(gain.value)}),{signal});
    const storageStatus=el('p',{role:'status'});
    if(navigator.storage?.estimate)navigator.storage.estimate().then(({usage,quota})=>{
      const format=value=>new Intl.NumberFormat(getPrefs().locale,{maximumFractionDigits:1}).format((value??0)/1024/1024);
      storageStatus.textContent=t('Browser storage','Penyimpanan browser')+' '+format(usage)+' / '+format(quota)+' MB';
    }).catch(()=>{});
    const extension=el('div',{className:'settings-extensions'});
    const boxUnlocked=await db.get('catalog','music-box-gift').catch(()=>null)==='kept'||getPrefs().decor==='box';
    if(signal.aborted)return;
    page.replaceChildren(group('Appearance','Tampilan',
      select('theme','Theme','Tema'),line(t('Accent color','Warna aksen'),colors,act('Use theme color','Pakai warna tema',()=>{savePrefs({palette:''});})),
      select('wallpaper','Wallpaper','Latar',options.wallpaper.filter(([id])=>id!=='local'||getPrefs().wallpaper==='local')),wallpaperUpload(),
      select('phase','Day phase','Bagian hari'),select('cursor','Cursor','Kursor'),select('widget','Widget','Widget'),
      select('decor','Decoration','Hiasan',options.decor.filter(([id])=>id!=='box'||boxUnlocked)),decorationControls(),
      act('Reset appearance','Atur ulang tampilan',()=>yesNo(t('Restore the default appearance?','Kembalikan tampilan bawaan?'),()=>reset(['theme','palette','wallpaper','phase','cursor','widget','decor','decorX','decorY','decorAngle','decorScale'])))),
      group('Desktop','Desktop',select('locale','Language','Bahasa'),select('startup','Opening','Pembuka'),
        check('companion','Show companion','Tampilkan teman'),arrangement(),
        act('Replay opening','Putar pembuka lagi',()=>document.dispatchEvent(new Event('for-poem:boot'))),
        act('Reset app order and dock','Atur ulang urutan aplikasi dan dok',()=>yesNo(t('Restore the original order?','Kembalikan urutan semula?'),()=>reset(['order','dock'])))),
      group('Sound and motion','Suara dan gerakan',check('muted','Mute','Bisukan'),check('systemSound','System sounds','Suara sistem'),
        select('soundPack','Sound pack','Paket suara'),line(t('Master volume','Volume utama'),gain),mixer(),
        select('motion','Motion','Gerakan'),select('quality','Rendering quality','Kualitas tampilan')),
      group('Data on this device','Data di perangkat',storageStatus,el('p',{},t('Journal, notes, local calendar and imported media stay in this browser.','Jurnal, catatan, kalender lokal dan media impor tersimpan di browser ini.')),backupPanel(),
        typeof navigator.storage?.persist==='function'?act('Ask browser to retain local data','Minta browser mempertahankan data lokal',async()=>{
          try{const granted=await navigator.storage.persist();toast(granted?t('Storage retention granted.','Penyimpanan akan dipertahankan.'):t('The browser did not grant storage retention.','Browser tidak memberi izin mempertahankan penyimpanan.'));}
          catch{saveError();}
        }):null),
      extension,group('About','Tentang',el('p',{},t('For Poem by Mikael Kalesaran.','For Poem karya Mikael Kalesaran.')),
        act('Open Music Box','Buka Kotak Musik',()=>open('music-box'))));
    plugins(extension).catch(()=>toast(t('Extra settings could not be opened.','Pengaturan tambahan gagal dibuka.')));
  }
  await render();
  return {};
}
