import { plainRecord as plain, recordKey as resourceKey, validateBackupRecords } from './backup-schema.js';

export const categories = {
  workspace:['preferences','layout'], play:['pet','catalog','gameSaves','garden','room'],
  notes:['privateNotes'], journal:['privateJournal'], calendar:['privateCalendar'], files:['virtualFiles'],
  media:['privateBlobs','gallery','drawings','music'], focus:['focusSessions']
};
const limit=28*1024*1024;
const applicable=new Set(Object.values(categories).flat());
const mimeAllowed=/^(image\/(png|jpeg|webp|gif|avif)|audio\/[a-z0-9.+-]+|application\/octet-stream)$/i;
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), n=>n.toString(16).padStart(2,'0')).join('');
function base64(bytes) {
  if (typeof bytes.toBase64==='function') return bytes.toBase64();
  let text='';
  for(let i=0;i<bytes.length;i+=4096) text+=String.fromCharCode(...bytes.subarray(i,i+4096));
  return btoa(text);
}
function raw(text) {
  return typeof Uint8Array.fromBase64==='function'?Uint8Array.fromBase64(text):Uint8Array.from(atob(text),char=>char.charCodeAt(0));
}
async function encode(value, depth=0) {
  if (depth>14) throw new Error('Backup record nesting exceeds limit');
  if (value instanceof Blob) {
    if (value.size>limit) throw new Error('Backup media exceeds limit');
    const bytes=new Uint8Array(await value.arrayBuffer());
    const type=mimeAllowed.test(value.type)?value.type:'application/octet-stream';
    return { $asset:true, type, hash:await sha(bytes), content:base64(bytes) };
  }
  if (Array.isArray(value)) {
    if (value.length>100000) throw new Error('Backup array exceeds limit');
    return Promise.all(value.map(item=>encode(item,depth+1)));
  }
  if (plain(value)) {
    const fields=Object.entries(value);
    if (fields.length>300 || fields.some(([key])=>!resourceKey(key))) throw new Error('Backup record exceeds limit');
    return Object.fromEntries(await Promise.all(fields.map(async([key,item])=>[key,await encode(item,depth+1)])));
  }
  if (value===null||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value))||(typeof value==='string'&&value.length<=limit)) return value;
  if(value===undefined) return null;
  throw new Error('Unsupported backup record');
}
async function decode(value, depth=0) {
  if (depth>14) throw new Error('Invalid backup nesting');
  if (Array.isArray(value)) {
    if(value.length>100000) throw new Error('Invalid backup array');
    return Promise.all(value.map(item=>decode(item,depth+1)));
  }
  if (plain(value)) {
    if (value.$asset===true) {
      if (typeof value.content!=='string'||value.content.length>limit||!mimeAllowed.test(value.type)||!/^[0-9a-f]{64}$/.test(value.hash)) throw new Error('Invalid backup asset');
      const bytes=raw(value.content);
      if(await sha(bytes)!==value.hash) throw new Error('Backup asset checksum mismatch');
      return new Blob([bytes],{type:value.type});
    }
    const fields=Object.entries(value);
    if(fields.length>300||fields.some(([key])=>!resourceKey(key))) throw new Error('Invalid backup object');
    return Object.fromEntries(await Promise.all(fields.map(async([key,item])=>[key,await decode(item,depth+1)])));
  }
  if(value===null||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value))||(typeof value==='string'&&value.length<=limit)) return value;
  throw new Error('Invalid backup value');
}
export async function encodeBackup(db,selection) {
  const names=[...new Set(selection.filter(name=>Object.hasOwn(categories,name)))];
  const stores=new Set(names.flatMap(name=>categories[name]));
  const records=Object.fromEntries([...stores].map(store=>[store,[]]));
  const backup={format:'for-poem-backup',version:1,createdAt:new Date().toISOString(),categories:names,records};
  const encoder=new TextEncoder();
  let size=encoder.encode(JSON.stringify(backup)).byteLength;
  for (const [store,serialized] of Object.entries(records)) {
    const entries=await db.entries(store);
    if(entries.length>2000)throw new Error('Backup has too many records');
    for(const [key,item] of entries) {
      const entry=[key,await encode(item)];
      size+=encoder.encode(JSON.stringify(entry)).byteLength;
      if(serialized.length)size++;
      if(size>limit)throw new Error('Backup exceeds size limit');
      serialized.push(entry);
    }
  }
  return backup;
}
export async function openBackup(file) {
  if(!file||file.size>limit) throw new Error('Backup exceeds size limit');
  return decodeBackup(JSON.parse(await file.text()));
}
export async function decodeBackup(backup) {
  if(!plain(backup)||backup.format!=='for-poem-backup'||backup.version!==1||!plain(backup.records))throw new Error('Unsupported backup');
  const stores=Object.entries(backup.records);
  for (const [name,entries] of stores) {
    if(!applicable.has(name)||!Array.isArray(entries)||entries.length>2000)throw new Error('Unknown backup store');
    const keys=new Set();
    for(const entry of entries) {
      if(!Array.isArray(entry)||entry.length!==2||!resourceKey(entry[0])||keys.has(entry[0]))throw new Error('Invalid backup key');
      keys.add(entry[0]);
    }
  }
  const records=Object.fromEntries(await Promise.all(stores.map(async([name,entries])=>{
    const decoded=await Promise.all(entries.map(async([key,value])=>[key,await decode(value)]));
    validateBackupRecords(name,decoded);
    return [name,decoded];
  })));
  return {records,categories:Object.keys(categories).filter(name=>categories[name].some(store=>Object.hasOwn(records,store)))};
}
export async function restoreBackup(db,backup,selection,replace=false) {
  const changes=[];
  for(const store of new Set(selection.filter(name=>Object.hasOwn(categories,name)).flatMap(name=>categories[name]))) {
    if(!Object.hasOwn(backup.records,store))continue;
    validateBackupRecords(store,backup.records[store]);
    if(replace) for(const [key] of await db.entries(store))changes.push({store,key,remove:true});
    for(const [key,value] of backup.records[store])changes.push({store,key,value});
  }
  await db.commit(changes);
}
