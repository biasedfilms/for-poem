import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function publicFiles(directory, prefix='') {
  return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    if(entry.name.startsWith('.'))return [];
    const name=prefix+entry.name;
    return entry.isDirectory()?publicFiles(resolve(directory,entry.name),name+'/'):[name];
  });
}

function offlineBuild() {
  return {
    name:'for-poem-offline',
    apply:'build',
    generateBundle(_options,bundle) {
      const publicAssets=publicFiles('public');
      const chunks=Object.values(bundle).filter(item=>item.type==='chunk');
      const main=chunks.find(item=>item.isEntry&&item.facadeModuleId?.endsWith('/index.html')&&!item.facadeModuleId?.includes('/studio/'));
      if(!main) this.error('Desktop entry missing');
      const core=new Set();
      const games=new Set();
      const arcade=chunks.find(item=>item.facadeModuleId?.endsWith('/apps/arcade.js'));
      function visit(file, chosen, traversed=new Set()) {
        if(traversed.has(file))return;
        traversed.add(file);
        const item=bundle[file];
        if(!item)return;
        chosen.add(file);
        if(item.type!=='chunk')return;
        for(const asset of item.viteMetadata?.importedCss??[])chosen.add(asset);
        for(const asset of item.viteMetadata?.importedAssets??[])chosen.add(asset);
        for(const path of [...item.imports,...item.dynamicImports]) {
          if(chosen===core && path===arcade?.fileName) continue;
          visit(path,chosen,traversed);
        }
      }
      visit(main.fileName,core);
      if(arcade)visit(arcade.fileName,games);
      const worker=readFileSync('scripts/sw.js','utf8');
      const hash=createHash('sha256').update(worker).update(readFileSync('index.html'));
      for(const name of [...new Set([...core,...games])]){
        const item=bundle[name];
        if(item)hash.update(item.type==='asset'?item.source:item.code);
      }
      for(const file of publicAssets)hash.update(readFileSync(resolve('public',file)));
      const version=hash.digest('hex').slice(0,16);
      const manifest={
        version,
        core:['/', '/index.html',...publicAssets.map(name=>'/'+name),...Array.from(core,name=>'/'+name)],
        arcade:Array.from(games).filter(name=>!core.has(name)).map(name=>'/'+name),
        arcadeBytes:Array.from(games).filter(name=>!core.has(name)).reduce((total,name)=>{
          const item=bundle[name];return total+(item?Buffer.byteLength(item.type==='asset'?item.source:item.code):0);
        },0)
      };
      this.emitFile({type:'asset',fileName:'sw.js',source:worker.replace('/* BUILD_MANIFEST */ null',JSON.stringify(manifest))});
    }
  };
}
const input={main:resolve('index.html')};
if(existsSync('studio/index.html'))input.studio=resolve('studio/index.html');
export default defineConfig({plugins:[offlineBuild()],build:{rolldownOptions:{input}}});
