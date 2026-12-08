import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const mode=process.argv[2];
function files(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    if(entry.name==='.git'||entry.name==='node_modules'||entry.name==='.DS_Store')return [];
    const file=join(dir,entry.name);
    return entry.isDirectory()?files(file):[file];
  });
}
function requireCheck(test,message) {
  if(!test)throw new Error(message);
}
if(mode==='assets'){
  for(const file of files('public').filter(file=>/\.(png|svg|webmanifest)$/.test(file))){
    const size=statSync(file).size;
    requireCheck(size>0&&size<=2*1024*1024,`Invalid asset size: ${file}`);
    if(file.endsWith('.svg')){
      const content=readFileSync(file,'utf8');
      requireCheck(!/<script|\son\w+\s*=|<foreignObject|(?:xlink:)?href\s*=\s*['"](?:https?:|javascript:)/i.test(content),`External or active SVG content: ${file}`);
    }
  }
  requireCheck(existsSync('docs/release/assets.csv'),'Asset provenance register missing');
  console.log('Asset size, SVG boundaries and provenance register passed.');
} else if(mode==='public'){
  requireCheck(existsSync('dist/index.html'),'Build before running the public audit.');
  const roots=['dist','src','public','studio','server','api','migrations'];
  const patterns=[
    /-----BEGIN (?:RSA |OPENSSH |EC |ENCRYPTED )?PRIVATE KEY-----/,
    /postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]+@[^\s]+/,
    /\b(?:ghp_|github_pat_|sk-(?:proj-)?)[A-Za-z0-9_\-]{20,}\b/,
    /\bFP1\.[A-Za-z0-9_\-]{15,}\.[A-Za-z0-9_\-]{30,}\.[A-Za-z0-9_\-]{30,}\b/
  ];
  for(const file of roots.flatMap(files)){
    requireCheck(!/\/(?:\.env(?:\.|$)|.*\.map$)/.test(file),`Environment or sourcemap under source distribution: ${file}`);
    if(!/\.(?:js|mjs|html|css|json|svg|sql|webmanifest|md)$/.test(file))continue;
    const contents=readFileSync(file,'utf8');
    requireCheck(!patterns.some(pattern=>pattern.test(contents)),`Potential credential in ${file}`);
    requireCheck(!contents.includes('\u2014'),`Em dash in authored text or build: ${file}`);
    if(file.startsWith('dist/')) requireCheck(!/DATABASE_URL|ADMIN_PASSWORD_HASH|RATE_LIMIT_KEY/.test(contents),`Server configuration leaked into browser bundle: ${file}`);
  }
  const desktop=readFileSync('dist/index.html','utf8');
  const initialJS=[...desktop.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(match=>match[1]);
  const initialCSS=[...desktop.matchAll(/href="\/(assets\/[^"]+\.css)"/g)].map(match=>match[1]);
  const compressed=list=>[...new Set(list)].reduce((total,path)=>total+gzipSync(readFileSync('dist/'+path)).length,0);
  requireCheck(initialJS.length>0&&compressed(initialJS)<=180*1024,'Initial compressed JS budget exceeded');
  requireCheck(initialCSS.length>0&&compressed(initialCSS)<=60*1024,'Initial compressed CSS budget exceeded');
  console.log(`Public artifacts passed the source pattern audit. Initial gzip bytes: JS ${compressed(initialJS)}, CSS ${compressed(initialCSS)}.`);
} else {
  throw new Error('Use audit mode assets or public.');
}
