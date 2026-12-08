import { appIds } from './model.js';

const files = import.meta.glob('../apps/{organizers,studio,pet,garden,arcade,settings,gift}.js');
const groups = {
  letters:'organizers', gallery:'organizers', notes:'organizers', journal:'organizers', calendar:'organizers', calculator:'organizers', files:'organizers',
  piano:'studio', music:'studio', drawing:'studio', 'photo-booth':'studio', focus:'studio', weather:'studio',
  capybara:'pet', garden:'garden', arcade:'arcade', settings:'settings', 'music-box':'gift'
};
const info = {
  letters:['Letters','Surat','rose'], gallery:['Gallery','Galeri','gold'], piano:['Piano','Piano','mauve'],
  music:['Music','Musik','blue'], capybara:['Capybara','Kapibara','gold'], garden:['Garden','Kebun','green'],
  notes:['Notes','Catatan','gold'], journal:['Journal','Jurnal','rose'], calendar:['Calendar','Kalender','blue'],
  arcade:['Arcade','Arkade','mauve'], drawing:['Drawing','Menggambar','rose'], 'photo-booth':['Photo Booth','Bilik Foto','mauve'],
  focus:['Focus','Fokus','green'], weather:['Weather','Cuaca','blue'], calculator:['Calculator','Kalkulator','mauve'],
  files:['Files','Berkas','gold'], settings:['Settings','Pengaturan','sage'], 'music-box':['Music Box','Kotak Musik','rose']
};
export const registry = new Map(appIds.flatMap(id => {
  const load = files[`../apps/${groups[id]}.js`];
  if (!load) return [];
  const [en, indonesian, color] = info[id];
  return [[id, { id, en, indonesian, color, load, restore: !['journal','photo-booth','music','notes','files','gallery','drawing','calendar'].includes(id) }]];
}));
export const appName = (id, locale) => registry.get(id)?.[locale === 'id' ? 'indonesian' : 'en'] ?? id;
