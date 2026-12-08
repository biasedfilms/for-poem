import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const lock=JSON.parse(readFileSync('package-lock.json','utf8'));
const production=Object.entries(lock.packages).filter(([path,record])=>path&&record.dev!==true).map(([path])=>path);
const paths=[...new Set([...production,'node_modules/vite','node_modules/rolldown'])].sort();
const sections=['For Poem third-party notices\n\nThese notices reproduce installed dependency license files verbatim where provided. Packages without a standalone license file retain their declared license identifier and upstream repository reference. Server packages are listed together with build helpers. Original For Poem source and art retain their separate project rights.\n'];
for(const path of paths){
  const pkg=JSON.parse(readFileSync(join(path,'package.json'),'utf8'));
  const files=readdirSync(path).filter(name=>/^(?:licen[cs]e|copying)(?:\.|$)|^third.party.licen[cs]e/i.test(name));
  sections.push('\n'+pkg.name+' '+pkg.version+'\n'+'='.repeat(72)+'\n');
  if(!files.length)sections.push('Declared license '+String(pkg.license??'not specified')+'\nUpstream '+String(pkg.repository?.url??pkg.repository??pkg.homepage??'not specified')+'\nThe installed package does not include a standalone license file.\n');
  for(const file of files.sort())sections.push(file+'\n\n'+readFileSync(join(path,file),'utf8')+'\n');
}
writeFileSync('public/THIRD_PARTY_NOTICES.txt',sections.join('\n'));
console.log('Generated notices for '+paths.length+' installed packages.');
